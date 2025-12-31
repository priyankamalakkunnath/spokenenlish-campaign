import { useState, useRef, useEffect } from 'react';
import './FaceAttendance.css';

function FaceAttendance({ onClose }) {
  const [isScanning, setIsScanning] = useState(false);
  const [isMarkingAttendance, setIsMarkingAttendance] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [notificationType, setNotificationType] = useState('success');
  const [showNotification, setShowNotification] = useState(false);
  const [error, setError] = useState('');
  const [markedCount, setMarkedCount] = useState(0);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const captureIntervalRef = useRef(null);
  const isMarkingRef = useRef(false); // Prevent concurrent API calls
  const markedStudentsRef = useRef(new Set()); // Track marked students to avoid duplicates

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    try {
      setError('');
      setIsScanning(true);

      // Get camera stream
      const constraints = {
        video: {
          facingMode: 'user', // Front camera
          width: { ideal: 1280 },
          height: { ideal: 720 },
          focusMode: 'continuous'
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Set video source
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Start continuous frame capture
      startContinuousCapture();
    } catch (err) {
      console.error('Error starting camera:', err);
      setError('Failed to access camera. Please check permissions and try again.');
      setIsScanning(false);
    }
  };

  const stopCamera = () => {
    // Stop capture interval
    if (captureIntervalRef.current) {
      clearInterval(captureIntervalRef.current);
      captureIntervalRef.current = null;
    }

    // Stop video stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    // Clear video element
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setIsScanning(false);
    isMarkingRef.current = false;
  };

  const startContinuousCapture = () => {
    // Clear any existing interval
    if (captureIntervalRef.current) {
      clearInterval(captureIntervalRef.current);
    }

    // Capture frame every 1 second
    captureIntervalRef.current = setInterval(() => {
      captureAndSendFrame();
    }, 1000); // 1 second interval
  };

  const captureAndSendFrame = async () => {
    // Prevent concurrent API calls
    if (isMarkingRef.current) {
      console.log('⏸️ Already processing, skipping frame...');
      return;
    }

    // Check if video is ready
    if (!videoRef.current || !canvasRef.current) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    // Check if video has valid dimensions
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    // Set canvas dimensions to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Draw video frame to canvas
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Convert canvas to base64 data URL (same format as QRScanner uses)
    const imageDataUrl = canvas.toDataURL('image/jpeg', 0.8);
    
    console.log('📸 Captured frame, size:', imageDataUrl.length, 'bytes');
    
    // Send frame to backend
    await sendFrameToBackend(imageDataUrl);
  };

  const sendFrameToBackend = async (imageDataUrl) => {
    if (isMarkingRef.current) {
      return;
    }

    isMarkingRef.current = true;
    setIsMarkingAttendance(true);

    try {
      // Create JSON request body (same format as QRScanner uses)
      // The backend expects the full data URL string (data:image/jpeg;base64,...)
      const requestBody = {
        face_image: imageDataUrl, // Base64 data URL string
        location: 'Seminar Hall A',
        notes: 'Continuous face attendance'
      };

      console.log('📡 Sending frame to backend...', {
        imageSize: imageDataUrl.length,
        imagePrefix: imageDataUrl.substring(0, 30) + '...'
      });

      const response = await fetch('http://127.0.0.1:8000/api/mark-attendance/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      let data;
      try {
        data = await response.json();
        console.log('Response:', data);
      } catch (parseError) {
        console.error('Failed to parse response:', parseError);
        const text = await response.text();
        console.error('Response text:', text);
        throw new Error('Invalid response from server');
      }

      if (response.ok) {
        // Extract student information
        const registrationId = data.attendance?.registration_id || 
                              data.registration?.id || 
                              data.registration_id ||
                              null;
        const studentName = data.attendance?.registration_name || 
                          data.attendance?.name || 
                          data.registration?.name || 
                          data.student_name || 
                          null;

        // Check if this student was already marked (avoid duplicate notifications)
        if (registrationId && markedStudentsRef.current.has(registrationId)) {
          console.log('ℹ️ Student already marked, skipping notification');
          isMarkingRef.current = false;
          setIsMarkingAttendance(false);
          return;
        }

        // Add to marked set
        if (registrationId) {
          markedStudentsRef.current.add(registrationId);
        }

        // Update marked count
        setMarkedCount(prev => prev + 1);

        // Create success message
        let successMsg = data.message || 'Attendance marked successfully!';
        if (studentName) {
          successMsg = `${studentName} - ${successMsg}`;
        }

        // Show success notification
        setNotificationMessage(successMsg);
        setNotificationType('success');
        setShowNotification(true);
        setTimeout(() => setShowNotification(false), 3000);

        console.log('✅ Attendance marked:', studentName || registrationId);
      } else {
        // Handle errors
        const errorMessage = data.message || data.error || data.face_image?.[0] || 'Failed to mark attendance';
        
        console.error('❌ API Error:', {
          status: response.status,
          statusText: response.statusText,
          error: errorMessage,
          fullResponse: data
        });
        
        // Only show critical errors, skip "no face detected" silently
        if (!errorMessage.toLowerCase().includes('no face detected') && 
            !errorMessage.toLowerCase().includes('face not found') &&
            !errorMessage.toLowerCase().includes('required')) {
          setNotificationMessage(errorMessage);
          setNotificationType('error');
          setShowNotification(true);
          setTimeout(() => setShowNotification(false), 3000);
        }
      }
    } catch (err) {
      console.error('Error sending frame:', err);
      // Silently handle network errors in continuous mode
    } finally {
      isMarkingRef.current = false;
      setIsMarkingAttendance(false);
    }
  };

  const handleStop = () => {
    stopCamera();
    if (onClose) {
      onClose();
    }
  };

  return (
    <div className="face-attendance-overlay" onClick={handleStop}>
      <div className="face-attendance-modal" onClick={(e) => e.stopPropagation()}>
        <button className="face-attendance-close-btn" onClick={handleStop}>
          ×
        </button>

        {/* Notification Toast */}
        {showNotification && (
          <div className={`face-attendance-notification face-attendance-notification-${notificationType}`}>
            <div className="face-attendance-notification-icon">
              {notificationType === 'success' ? '✓' : '✕'}
            </div>
            <div className="face-attendance-notification-message">{notificationMessage}</div>
            <button 
              className="face-attendance-notification-close" 
              onClick={() => setShowNotification(false)}
            >
              ×
            </button>
          </div>
        )}

        <div className="face-attendance-header">
          <h2>Face Attendance</h2>
          <p>Use the camera to record face attendance for students</p>
        </div>

        <div className="face-attendance-content">
          <div className="face-attendance-video-container">
            {!isScanning ? (
              <div className="face-attendance-placeholder">
                <div className="face-attendance-placeholder-icon">📷</div>
                <p>Camera not started</p>
                <button 
                  className="face-attendance-start-btn"
                  onClick={startCamera}
                  disabled={isMarkingAttendance}
                >
                  Start Camera
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="face-attendance-video"
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                {isMarkingAttendance && (
                  <div className="face-attendance-processing">
                    <div className="face-attendance-spinner"></div>
                    <p>Processing...</p>
                  </div>
                )}
              </>
            )}
          </div>

          {error && (
            <div className="face-attendance-error">
              {error}
              <button 
                onClick={startCamera}
                className="face-attendance-retry-btn"
              >
                Retry
              </button>
            </div>
          )}

          <div className="face-attendance-stats">
            <div className="face-attendance-stat-item">
              <span className="face-attendance-stat-label">Marked:</span>
              <span className="face-attendance-stat-value">{markedCount}</span>
            </div>
            <div className="face-attendance-stat-item">
              <span className="face-attendance-stat-label">Status:</span>
              <span className="face-attendance-stat-value">
                {isScanning ? 'Active' : 'Stopped'}
              </span>
            </div>
          </div>

          <div className="face-attendance-controls">
            {isScanning ? (
              <button
                className="face-attendance-stop-btn"
                onClick={handleStop}
                disabled={isMarkingAttendance}
              >
                Stop Attendance
              </button>
            ) : (
              <button
                className="face-attendance-start-btn"
                onClick={startCamera}
                disabled={isMarkingAttendance}
              >
                Start Camera
              </button>
            )}
          </div>

          <div className="face-attendance-info">
            <p>• Camera will capture frames every 1 second</p>
            <p>• Attendance will be marked automatically when faces are recognized</p>
            <p>• Click "Stop Attendance" to close the camera</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FaceAttendance;

