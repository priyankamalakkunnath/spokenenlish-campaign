import { useState, useEffect, useRef } from 'react';
import { addRegistration } from '../utils/registrations';
import { getCollegeSession } from '../utils/collegeAuth';
import { getVerificationSettings } from '../utils/verificationSettings';
import './RegistrationForm.css';

function RegistrationForm({ isOpen, onClose, onSubmit, isRegistrationClosed = false }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: ''
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [registrationData, setRegistrationData] = useState(null);
  const [apiError, setApiError] = useState('');
  const [faceImage, setFaceImage] = useState(null);
  const [isCapturingFace, setIsCapturingFace] = useState(false);
  const [faceError, setFaceError] = useState('');
  const [cameraStream, setCameraStream] = useState(null);
  const [showCameraPreview, setShowCameraPreview] = useState(false);
  const videoRef = useRef(null);

  // Cleanup camera stream on unmount or when modal closes
  useEffect(() => {
    return () => {
      if (cameraStream) {
        const tracks = cameraStream.getTracks();
        tracks.forEach((track) => track.stop());
      }
    };
  }, [cameraStream]);

  // Setup video element when camera stream is available
  useEffect(() => {
    if (videoRef.current && cameraStream) {
      videoRef.current.srcObject = cameraStream;
      videoRef.current.playsInline = true;
      videoRef.current.play().catch(err => {
        console.error('Error playing video:', err);
      });
    }
    return () => {
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [cameraStream]);

  // Derive college/program info for heading
  const session = getCollegeSession();
  let collegeName = 'St. Thomas College';
  let programHeading = 'Spoken English Campaign';
  let registrationMode = 'qr';

  if (session && session.id) {
    collegeName = session.name || collegeName;
    const programKey = `collegeSelectedProgram_${session.id}`;
    const storedProgram = localStorage.getItem(programKey);

    if (storedProgram === 'college_day') {
      programHeading = 'College Day';
    } else if (storedProgram === 'arts_day') {
      programHeading = 'Arts Day';
    } else if (storedProgram === 'english_day') {
      programHeading = 'English Day';
    }

    // Load verification settings for this college
    const settings = getVerificationSettings(session.id);
    registrationMode = settings.registrationMode || 'qr';
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const handleStartFaceCapture = async () => {
    setFaceError('');
    setIsSubmitting(false);
    setIsCapturingFace(true);
    setShowCameraPreview(true);

    try {
      const constraints = {
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          focusMode: 'continuous', // Enable autofocus
          advanced: [
            { focusMode: 'continuous' },
            { focusMode: 'single-shot' }
          ]
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setCameraStream(stream);

      // Apply focus mode to video track
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && videoTrack.getCapabilities) {
        const capabilities = videoTrack.getCapabilities();
        if (capabilities.focusMode && capabilities.focusMode.includes('continuous')) {
          try {
            await videoTrack.applyConstraints({
              advanced: [{ focusMode: 'continuous' }]
            });
          } catch (focusErr) {
            console.warn('Focus mode not supported:', focusErr);
          }
        }
      }

      // Wait a bit for the video element to be set up
      await new Promise(resolve => setTimeout(resolve, 100));
    } catch (err) {
      console.error('Face capture error:', err);
      setFaceError('Unable to access camera. Please ensure camera permissions are granted and try again.');
      setShowCameraPreview(false);
      setIsCapturingFace(false);
    }
  };

  const handleCapturePhoto = () => {
    if (!videoRef.current || !cameraStream) return;

    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      // Draw full frame from camera
      ctx.drawImage(video, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setFaceImage(dataUrl);

      // Stop camera cleanly
      handleStopCamera();
    } catch (err) {
      console.error('Photo capture error:', err);
      setFaceError('Failed to capture photo. Please try again.');
    }
  };

  const handleStopCamera = () => {
    if (cameraStream) {
      const tracks = cameraStream.getTracks();
      tracks.forEach((track) => track.stop());
      setCameraStream(null);
    }
    setShowCameraPreview(false);
    setIsCapturingFace(false);
  };


  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.phone.trim()) {
      newErrors.phone = 'Phone number is required';
    } else if (!/^\+?[1-9]\d{1,14}$/.test(formData.phone.replace(/\s/g, ''))) {
      newErrors.phone = 'Please enter a valid phone number (e.g., +1234567890)';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Prevent submission if registration is closed
    if (isRegistrationClosed) {
      setApiError('Registration is closed. Please contact your college administrator.');
      return;
    }

    if (!validateForm()) {
      return;
    }

    // If admin selected face mode, ensure we have a captured face image
    if (registrationMode === 'face' && !faceImage) {
      setApiError('Please capture a face image before submitting registration.');
      return;
    }

    setIsSubmitting(true);
    setApiError('');

    try {
      // Build request body - only include face_image if in face mode and image exists
      const requestBody = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim()
      };

      // Only add face_image if we're in face mode and have an image
      if (registrationMode === 'face' && faceImage) {
        requestBody.face_image = faceImage;
      }

      // Log request for debugging (remove in production)
      const logBody = { 
        ...requestBody, 
        face_image: requestBody.face_image ? `${requestBody.face_image.substring(0, 50)}... (${requestBody.face_image.length} chars)` : 'not included' 
      };
      console.log('Registration request body:', JSON.stringify(logBody, null, 2));
      console.log('Full request body (without face_image):', {
        name: requestBody.name,
        email: requestBody.email,
        phone: requestBody.phone,
        has_face_image: !!requestBody.face_image
      });

      // Make API call to backend
      const response = await fetch('http://127.0.0.1:8000/api/register/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      // Check if response is ok before parsing
      if (!response.ok) {
        // Clone response to read it multiple times if needed
        const responseClone = response.clone();
        // Try to parse error response
        let errorMessage = 'Registration failed. Please try again.';
        let errorDetails = null;
        
        try {
          const errorData = await response.json();
          
          // Handle different error response formats
          if (errorData.message) {
            errorMessage = errorData.message;
          } else if (errorData.error) {
            errorMessage = errorData.error;
          } else if (errorData.detail) {
            errorMessage = errorData.detail;
          } else if (typeof errorData === 'string') {
            errorMessage = errorData;
          }
          
          // Handle validation errors (Django REST framework format)
          if (errorData.errors) {
            errorDetails = errorData.errors;
            // Format errors object into readable message
            const errorMessages = Object.entries(errorData.errors).map(([field, messages]) => {
              const msg = Array.isArray(messages) ? messages.join(', ') : messages;
              return `${field}: ${msg}`;
            });
            if (errorMessages.length > 0) {
              errorMessage = errorMessages.join('; ');
            }
          } else if (errorData.non_field_errors) {
            errorMessage = Array.isArray(errorData.non_field_errors) 
              ? errorData.non_field_errors.join(', ') 
              : errorData.non_field_errors;
          } else {
            // Check for field-specific errors (Django format)
            const fieldErrors = [];
            if (errorData.name) {
              fieldErrors.push(`Name: ${Array.isArray(errorData.name) ? errorData.name.join(', ') : errorData.name}`);
            }
            if (errorData.email) {
              fieldErrors.push(`Email: ${Array.isArray(errorData.email) ? errorData.email.join(', ') : errorData.email}`);
            }
            if (errorData.phone) {
              fieldErrors.push(`Phone: ${Array.isArray(errorData.phone) ? errorData.phone.join(', ') : errorData.phone}`);
            }
            if (errorData.face_image) {
              fieldErrors.push(`Face Image: ${Array.isArray(errorData.face_image) ? errorData.face_image.join(', ') : errorData.face_image}`);
            }
            if (fieldErrors.length > 0) {
              errorMessage = fieldErrors.join('; ');
            }
          }
          
          console.error('Registration error details (full):', JSON.stringify(errorData, null, 2));
          console.error('Registration error details (object):', errorData);
          
          // Also log response status
          console.error('Response status:', response.status, response.statusText);
        } catch (parseError) {
          // If response is not JSON, try to read as text using cloned response
          console.error('Failed to parse error response as JSON:', parseError);
          try {
            const textResponse = await responseClone.text();
            console.error('Error response as text:', textResponse);
            // Try to parse as JSON if it looks like JSON
            if (textResponse.trim().startsWith('{') || textResponse.trim().startsWith('[')) {
              try {
                const parsedText = JSON.parse(textResponse);
                console.error('Parsed text response as JSON:', parsedText);
                if (parsedText.message || parsedText.error || parsedText.detail) {
                  errorMessage = parsedText.message || parsedText.error || parsedText.detail;
                } else {
                  errorMessage = textResponse;
                }
              } catch (e) {
                errorMessage = textResponse || `Server error: ${response.status} ${response.statusText || 'Bad Request'}`;
              }
            } else {
              errorMessage = textResponse || `Server error: ${response.status} ${response.statusText || 'Bad Request'}`;
            }
          } catch (textError) {
            console.error('Failed to read error response as text:', textError);
            errorMessage = `Server error: ${response.status} ${response.statusText || 'Bad Request'}. Please check the browser console for details.`;
          }
        }
        
        // If backend reports that no face is detected or face-related error, show it near face capture
        if (errorMessage.toLowerCase().includes('no face detected') || 
            errorMessage.toLowerCase().includes('face') ||
            errorMessage.toLowerCase().includes('face_image')) {
          setFaceError(errorMessage);
          setApiError('');
        } else {
          setApiError(errorMessage);
        }

        setIsSubmitting(false);
        return;
      }

      // Parse successful response
      const data = await response.json();

      // Get college info from session to store with registration
      const collegeSession = getCollegeSession();
      const collegeId = collegeSession?.id || null;
      const collegeName = collegeSession?.name || 'St. Thomas College';

      // Success - save to local storage for admin panel
      const localRegistration = {
        id: data.registration.id,
        name: data.registration.name,
        email: data.registration.email,
        phone: data.registration.phone,
        token: data.registration.token,
        status: data.registration.status,
        registeredAt: data.registration.created_at,
        college_id: collegeId,
        college_name: collegeName
      };
      
      addRegistration(localRegistration);

      setIsSubmitting(false);
      setSubmitSuccess(true);
      setRegistrationData(data);
      setFaceImage(null);

      // Call parent onSubmit callback if provided
      if (onSubmit) {
        onSubmit(localRegistration);
      }

      // Dispatch event to notify admin panel of new registration
      window.dispatchEvent(new Event('newRegistration'));

      // Reset form and close after 10 seconds (longer to show QR code)
      setTimeout(() => {
        setFormData({ name: '', email: '', phone: '' });
        setSubmitSuccess(false);
        setRegistrationData(null);
        onClose();
      }, 10000); // 10 seconds to allow QR code viewing
    } catch (error) {
      // Handle network errors and other exceptions
      const errorMessage = error.message || String(error);
      
      if (errorMessage.includes('Failed to fetch') || 
          errorMessage.includes('ERR_CONNECTION_REFUSED') ||
          errorMessage.includes('NetworkError') ||
          errorMessage.includes('Network request failed')) {
        setApiError('Server is not running. Please start the backend server at http://127.0.0.1:8000');
      } else if (errorMessage.includes('timeout') || errorMessage.includes('TIMEOUT')) {
        setApiError('Request timed out. Please check your connection and try again.');
      } else {
        setApiError(`Network error: ${errorMessage}. Please check your connection and try again.`);
      }
      
      setIsSubmitting(false);
      
      // Only log unexpected errors
      if (!errorMessage.includes('ERR_CONNECTION_REFUSED') && !errorMessage.includes('Failed to fetch')) {
        console.error('Registration error:', error);
      }
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      // Stop camera if it's running
      handleStopCamera();
      setFormData({ name: '', email: '', phone: '' });
      setErrors({});
      setSubmitSuccess(false);
      setRegistrationData(null);
      setApiError('');
      setFaceImage(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="registration-overlay" onClick={handleClose}>
      <div className="registration-modal" onClick={(e) => e.stopPropagation()}>
        <button className="close-btn" onClick={handleClose} disabled={isSubmitting}>
          ×
        </button>

        <div className="registration-header">
          <h2>Register for {programHeading}</h2>
          <p className="registration-subtitle">{collegeName}</p>
        </div>

        {submitSuccess && registrationData ? (
          <div className="success-message">
            <div className="success-icon">✓</div>
            <h3>Registration Successful!</h3>
            <p>{registrationData.message || 'Thank you for registering. Please check your email to complete registration.'}</p>
            {registrationData.registration && (
              <div className="registration-details">
                <p><strong>Registration ID:</strong> {registrationData.registration.id}</p>
                <p><strong>Status:</strong> {registrationData.registration.status}</p>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="registration-form">
            <div className="form-group">
              <label htmlFor="name">
                <span className="label-icon">👤</span>
                Full Name
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter your full name"
                required
                disabled={isRegistrationClosed}
                className={errors.name ? 'error' : ''}
              />
              {errors.name && <span className="error-text">{errors.name}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="email">
                <span className="label-icon">📧</span>
                Email ID
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email address"
                required
                disabled={isRegistrationClosed}
                className={errors.email ? 'error' : ''}
              />
              {errors.email && <span className="error-text">{errors.email}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="phone">
                <span className="label-icon">📱</span>
                Phone Number
              </label>
              <input
                type="tel"
                id="phone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="Enter your phone number (e.g., +1234567890)"
                required
                disabled={isRegistrationClosed}
                className={errors.phone ? 'error' : ''}
              />
              {errors.phone && <span className="error-text">{errors.phone}</span>}
            </div>

            {registrationMode === 'face' && (
              <div className="form-group">
                <label>
                  <span className="label-icon">📷</span>
                  Face Capture
                </label>
                <p className="helper-text">
                  Capture the student's face to help the college verify identity. This college is
                  using face-based registration instead of QR-based registration.
                </p>
                
                {showCameraPreview && cameraStream ? (
                  <div className="camera-preview-container">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="camera-preview-video"
                    />
                    <div className="camera-controls">
                      <button
                        type="button"
                        className="capture-photo-btn"
                        onClick={handleCapturePhoto}
                      >
                        📸 Capture Photo
                      </button>
                      <button
                        type="button"
                        className="cancel-camera-btn"
                        onClick={handleStopCamera}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="face-capture-actions">
                    <button
                      type="button"
                      className="capture-face-btn"
                      onClick={handleStartFaceCapture}
                      disabled={isCapturingFace}
                    >
                      {isCapturingFace ? 'Starting Camera...' : (faceImage ? 'Retake Photo' : 'Start Camera')}
                    </button>
                  </div>
                )}
                
                {faceError && <span className="error-text">{faceError}</span>}
                {faceImage && !showCameraPreview && (
                  <div className="face-preview">
                    <p className="helper-text">Captured image preview:</p>
                    <img src={faceImage} alt="Captured face" className="face-preview-image" />
                  </div>
                )}
              </div>
            )}

            {apiError && (
              <div className="error-message">
                {apiError}
              </div>
            )}

            <div className="form-actions">
              <button type="submit" className="submit-btn" disabled={isSubmitting || isRegistrationClosed}>
                {isSubmitting ? 'Submitting...' : isRegistrationClosed ? 'Registration Closed' : 'Submit Registration'}
              </button>
              <button type="button" onClick={handleClose} className="cancel-btn" disabled={isSubmitting}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default RegistrationForm;

