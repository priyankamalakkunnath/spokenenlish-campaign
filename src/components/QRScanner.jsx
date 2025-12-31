import { useLayoutEffect, useRef, useState, useEffect } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { getRegistrations } from '../utils/registrations';
import { getCollegeSession } from '../utils/collegeAuth';
import { getVerificationSettings } from '../utils/verificationSettings';
import './QRScanner.css';

function QRScanner({ onClose, onScanSuccess, title = 'QR Code Scanner' }) {
  const scannerRef = useRef(null);
  const html5QrCodeRef = useRef(null);
  const isScanningRef = useRef(false);
  const scannerIdRef = useRef(`qr-reader-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
  const placeholderRenderedRef = useRef(false); // Track if placeholder was rendered
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [error, setError] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [isMarkingAttendance, setIsMarkingAttendance] = useState(false);
const [showNotification, setShowNotification] = useState(false);
const [notificationMessage, setNotificationMessage] = useState('');
const [notificationType, setNotificationType] = useState('success'); // 'success' or 'error'
const [attendanceMode, setAttendanceMode] = useState('qr');
const continuousMarkingIntervalRef = useRef(null);
const markedAttendancesRef = useRef(new Set()); // Track marked attendances to avoid duplicates
const lastMarkTimeRef = useRef(0);
const lastSuccessfulMarkTimeRef = useRef(0);
const autoStopTimeoutRef = useRef(null);
const isMarkingAttendanceRef = useRef(false); // Track marking status with ref to avoid closure issues
const faceVideoRef = useRef(null); // Direct video element ref for face mode
const faceStreamRef = useRef(null); // Direct camera stream ref for face mode

  // Use useLayoutEffect to cleanup before React tries to remove DOM nodes
  useLayoutEffect(() => {
    return () => {
      // Cleanup on unmount - prevent React from trying to remove DOM nodes
      // that html5-qrcode may have already removed
      if (html5QrCodeRef.current) {
        const scanner = html5QrCodeRef.current;
        const element = scannerRef.current;
        
        try {
          // First, stop all video streams to prevent AbortError
          if (element) {
            const videos = element.querySelectorAll('video');
            videos.forEach(video => {
              try {
                // Stop all tracks
                if (video.srcObject) {
                  const stream = video.srcObject;
                  if (stream instanceof MediaStream) {
                    stream.getTracks().forEach(track => {
                      track.stop();
                    });
                  }
                  video.srcObject = null;
                }
                // Pause and remove src
                video.pause();
                video.src = '';
                video.load();
              } catch (videoErr) {
                // Ignore video cleanup errors
              }
            });
          }
          
          // Stop scanner if running (don't await in cleanup)
          if (isScanningRef.current) {
            try {
              scanner.stop().catch(() => {
                // Ignore stop errors
              });
            } catch (stopErr) {
              // Ignore stop errors
            }
            isScanningRef.current = false;
          }
          
          // Clear the scanner's DOM - do it synchronously
          // This removes html5-qrcode's DOM nodes before React tries to
          if (element && element.parentNode) {
            try {
              // First, stop all media tracks in any remaining elements
              const allVideos = element.getElementsByTagName('video');
              Array.from(allVideos).forEach(video => {
                try {
                  if (video.srcObject) {
                    video.srcObject.getTracks().forEach(track => track.stop());
                    video.srcObject = null;
                  }
                } catch (e) {}
              });
              
              // Clear all children that html5-qrcode created
              // Use a copy of children to avoid issues during iteration
              const children = Array.from(element.children);
              children.forEach(child => {
                try {
                  // Stop any media in child
                  const videos = child.querySelectorAll('video');
                  videos.forEach(video => {
                    try {
                      if (video.srcObject) {
                        video.srcObject.getTracks().forEach(track => track.stop());
                        video.srcObject = null;
                      }
                    } catch (e) {}
                  });
                  // Remove child
                  if (child.parentNode === element) {
                    element.removeChild(child);
                  }
                } catch (removeErr) {
                  // If removeChild fails, try remove() as fallback
                  try {
                    if (child.parentNode) {
                      child.remove();
                    }
                  } catch (fallbackErr) {
                    // If both fail, continue with next child
                  }
                }
              });
              
              // Also call scanner.clear() if available
              try {
                scanner.clear();
              } catch (clearErr) {
                // Ignore clear errors
              }
            } catch (err) {
              // Ignore all DOM errors - expected when React manages DOM
            }
          }
        } catch (err) {
          // Ignore all errors during cleanup
        }
      }
      // Reset refs immediately
      html5QrCodeRef.current = null;
      isScanningRef.current = false;
    };
  }, []);

useEffect(() => {
  const session = getCollegeSession();
  if (session && session.id) {
    const settings = getVerificationSettings(session.id);
    setAttendanceMode(settings.attendanceMode || 'qr');
  } else {
    const settings = getVerificationSettings(null);
    setAttendanceMode(settings.attendanceMode || 'qr');
  }
}, []);

  // Auto-start scanner when component mounts (only for QR mode)
  useEffect(() => {
    // Auto-start the scanner when the component is mounted (only for QR mode)
    if (attendanceMode !== 'face' && !isScanningRef.current && !html5QrCodeRef.current) {
      // Use a flag to prevent multiple starts
      let hasStarted = false;
      
      // Wait for scannerRef to be available
      const checkAndStart = () => {
        if (hasStarted) {
          return; // Already started or starting
        }
        
        if (scannerRef.current && !isScanningRef.current && !html5QrCodeRef.current) {
          hasStarted = true;
          console.log('🚀 Auto-starting QR scanner...');
          startScanning();
        } else if (scannerRef.current) {
          // Ref is ready but scanner is already starting/started, don't retry
          return;
        } else {
          // Retry after a short delay if ref is not ready
          setTimeout(checkAndStart, 100);
        }
      };
      
      // Start checking after a small delay to ensure DOM is ready
      const timer = setTimeout(checkAndStart, 200);
      return () => {
        clearTimeout(timer);
        hasStarted = true; // Prevent any pending starts
      };
    }
    
    // Cleanup on unmount
    return () => {
      if (html5QrCodeRef.current) {
        cleanupScanner();
      }
      // Clear continuous marking interval
      if (continuousMarkingIntervalRef.current) {
        clearInterval(continuousMarkingIntervalRef.current);
        continuousMarkingIntervalRef.current = null;
      }
    };
  }, [attendanceMode]);

  // Don't manually remove React children - let React handle it
  // html5-qrcode will manage its own DOM, and React will handle the placeholder

  const cleanupScanner = async () => {
    try {
      if (html5QrCodeRef.current) {
        const scanner = html5QrCodeRef.current;
        
        // First, stop the scanner if it's running
        if (isScanningRef.current) {
          try {
            await scanner.stop();
            isScanningRef.current = false;
            setIsScanning(false);
          } catch (stopErr) {
            // Ignore errors if scanner is already stopped or not running
            const errorMsg = stopErr?.message || String(stopErr);
            if (!errorMsg.includes('not running') && 
                !errorMsg.includes('not started') &&
                !errorMsg.includes('not a child') &&
                !errorMsg.includes('removeChild')) {
              // Only log non-expected errors
            }
            isScanningRef.current = false;
            setIsScanning(false);
          }
        }
        
        // Wait a bit before clearing to ensure stop is complete
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Then clear the scanner - only if element still exists in DOM
        try {
          // Only clear if scanner is stopped and element exists
          if (!isScanningRef.current && scannerRef.current && scannerRef.current.parentNode) {
            const element = scannerRef.current;
            // First try to clear html5-qrcode's internal state
            try {
              scanner.clear();
            } catch (clearErr) {
              // If clear() fails, manually remove children to prevent React conflicts
              try {
                // Remove all children that html5-qrcode created
                while (element.firstChild) {
                  try {
                    element.removeChild(element.firstChild);
                  } catch (removeErr) {
                    // If removeChild fails, try remove() as fallback
                    try {
                      element.firstChild.remove();
                    } catch (fallbackErr) {
                      // If both fail, break to avoid infinite loop
                      break;
                    }
                  }
                }
              } catch (manualErr) {
                // Ignore manual cleanup errors
              }
            }
          }
        } catch (clearErr) {
          // Ignore all clear errors - they're often due to React DOM conflicts
          // These are harmless and expected when React is managing the DOM
        }
        
        html5QrCodeRef.current = null;
        isScanningRef.current = false;
        setIsScanning(false);
      }
    } catch (err) {
      console.warn('Error during cleanup:', err);
      // Reset refs even if cleanup fails
      html5QrCodeRef.current = null;
      isScanningRef.current = false;
      setIsScanning(false);
    }
  };

  const startScanning = async () => {
    try {
      // Prevent multiple simultaneous starts
      if (isScanningRef.current) {
        return;
      }

      // Clean up any existing scanner first
      if (html5QrCodeRef.current) {
        await cleanupScanner();
        // Wait a bit after cleanup to ensure it's complete
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      
      setError('');
      setCameraError('');
      setScanResult(null);
      setIsMarkingAttendance(false);

      if (!scannerRef.current) {
        setError('Scanner element not found');
        return;
      }

      // Ensure element has the correct ID - use the ref's ID consistently
      const elementId = scannerIdRef.current;
      scannerRef.current.id = elementId;

      // Wait a moment to ensure DOM is ready
      await new Promise(resolve => setTimeout(resolve, 100));

      // Verify element still exists and has dimensions
      const element = document.getElementById(elementId);
      if (!element) {
        setError('Scanner element not found after initialization');
        return;
      }

      // Ensure element has proper dimensions before starting
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        console.warn('Element has no dimensions, waiting...');
        // Wait a bit more and check again
        await new Promise(resolve => setTimeout(resolve, 200));
        const rect2 = element.getBoundingClientRect();
        if (rect2.width === 0 || rect2.height === 0) {
          setError('Scanner element has no dimensions. Please ensure the scanner view is visible.');
          return;
        }
      }

      console.log('Element dimensions:', rect.width, 'x', rect.height);

      // For face mode, use direct camera access instead of html5-qrcode
      if (attendanceMode === 'face') {
        isScanningRef.current = true;
        setIsScanning(true);
        await startFaceCamera();
        return;
      }

      // For QR mode, use html5-qrcode
      const html5QrCode = new Html5Qrcode(elementId);
      html5QrCodeRef.current = html5QrCode;

      // Get available cameras
      const devices = await Html5Qrcode.getCameras();
      
      if (devices && devices.length > 0) {
        const cameraId = devices[0].id; // Use first available camera
        
        // Don't manually remove children - React will handle the placeholder
        // html5-qrcode will manage its own DOM structure
        
        await html5QrCode.start(
          cameraId,
          {
            fps: 10,
            verbose: true, // Enable verbose for debugging
            disableFlip: false,
            rememberLastUsedCamera: true,
            qrbox: function(viewfinderWidth, viewfinderHeight) {
              // For face mode, return full viewfinder size (no QR box overlay)
              if (attendanceMode === 'face') {
                let width = viewfinderWidth || 400;
                let height = viewfinderHeight || 400;
                return {
                  width: width,
                  height: height
                };
              }
              
              // For QR mode, calculate QR box size
              // Ensure we have valid dimensions - handle 0 or undefined values
              let width = viewfinderWidth || 0;
              let height = viewfinderHeight || 0;
              
              // If dimensions are 0, try to get from element
              if (width === 0 || height === 0) {
                const element = scannerRef.current;
                if (element) {
                  const rect = element.getBoundingClientRect();
                  width = rect.width || 400;
                  height = rect.height || 400;
                } else {
                  width = 400;
                  height = 400;
                }
              }
              
              // Ensure minimum dimensions
              width = Math.max(width, 300);
              height = Math.max(height, 300);
              
              const minEdgeSize = Math.min(width, height);
              
              // Calculate QR box size (75% of smallest dimension for better visibility)
              let qrboxSize = Math.floor(minEdgeSize * 0.75);
              
              // Ensure minimum size of 200px (html5-qrcode requires at least 50px, but we use 200px for better scanning)
              qrboxSize = Math.max(qrboxSize, 200);
              
              // Ensure it doesn't exceed 80% of the viewfinder size
              const maxSize = Math.floor(minEdgeSize * 0.8);
              qrboxSize = Math.min(qrboxSize, maxSize);
              
              // Final safety check - ensure it's at least 200px and not larger than viewfinder
              qrboxSize = Math.max(qrboxSize, 200);
              qrboxSize = Math.min(qrboxSize, minEdgeSize - 20); // Leave some margin
              
              console.log('QR box size calculated:', qrboxSize, 'from viewfinder:', width, 'x', height);
              
              return {
                width: qrboxSize,
                height: qrboxSize
              };
            },
            aspectRatio: 1.0,
            videoConstraints: {
              facingMode: attendanceMode === 'face' ? "user" : "environment" // Use front camera for face mode, back camera for QR
            }
          },
          (decodedText, decodedResult) => {
            // Success callback - QR code detected
            console.log('✅ QR Code detected:', decodedText);
            console.log('Decoded result:', decodedResult);
            if (decodedText && decodedText.trim()) {
              console.log('Calling handleScanSuccess...');
              handleScanSuccess(decodedText, decodedResult);
            } else {
              console.warn('QR code text is empty or invalid:', decodedText);
            }
          },
          (errorMessage) => {
            // Error callback - suppress expected scanning errors
            if (errorMessage) {
              // Suppress common scanning errors that are normal during scanning
              if (
                errorMessage.includes('video surface') ||
                errorMessage.includes('onerror') ||
                errorMessage.includes('RenderedCameraImpl') ||
                errorMessage.includes('getImageData') ||
                errorMessage.includes('source width is 0') ||
                errorMessage.includes('IndexSizeError') ||
                errorMessage.includes('QR code parse error') ||
                errorMessage.includes('NotFoundException') ||
                errorMessage.includes('No QR code found')
              ) {
                // Silently ignore expected scanning errors - these are normal while scanning
                return;
              }
              // Log unexpected errors for debugging
              console.warn('Unexpected scanner error:', errorMessage);
            }
          }
        );

        // Add error handlers to video elements to prevent errors
        // Set up error handlers for video elements (html5-qrcode creates them asynchronously)
        // Use a retry mechanism to find video elements
        let retryCount = 0;
        const maxRetries = 5;
        
        const findAndSetupVideos = () => {
          if (!scannerRef.current) {
            return;
          }
          
          // html5-qrcode creates video elements inside divs with id containing 'qr-reader'
          // Search in the entire scannerRef and its children
          const videos = scannerRef.current.querySelectorAll('video');
          
          // Also try searching by the element ID that html5-qrcode uses
          const qrReaderDiv = scannerRef.current.querySelector(`div[id*="qr-reader"]`);
          let allVideos = Array.from(videos);
          
          if (qrReaderDiv) {
            const nestedVideos = qrReaderDiv.querySelectorAll('video');
            allVideos = Array.from(new Set([...allVideos, ...Array.from(nestedVideos)]));
          }
          
          if (allVideos.length > 0) {
            // Found video elements, set up error handlers
            allVideos.forEach(video => {
              try {
                video.onerror = () => {
                  // Suppress video errors
                };
                video.addEventListener('error', (e) => {
                  e.stopPropagation();
                  e.preventDefault();
                }, true);
              } catch (e) {
                // Ignore error handler setup errors
              }
            });
            
            console.log('✅ Video element found and configured:', {
              count: allVideos.length,
              videoWidth: allVideos[0].videoWidth,
              videoHeight: allVideos[0].videoHeight
            });
            
            // Force video to be visible
            allVideos.forEach(video => {
              video.style.display = 'block';
              video.style.visibility = 'visible';
              video.style.opacity = '1';
              video.style.zIndex = '3';
              video.style.position = 'relative';
              video.style.width = '100%';
              video.style.height = '100%';
              video.style.objectFit = 'cover';
            });
          } else if (retryCount < maxRetries) {
            // Retry finding video elements (html5-qrcode creates them asynchronously)
            retryCount++;
            setTimeout(findAndSetupVideos, 300);
          }
          // If max retries reached and no video found, that's okay - scanner still works
        };
        
        // Start looking for video elements after a short delay
        setTimeout(findAndSetupVideos, 500);

        isScanningRef.current = true;
        setIsScanning(true);
        console.log('✅ Scanner started successfully');
      } else {
        setCameraError('No camera found. Please ensure your device has a camera.');
        console.error('❌ No camera found');
      }
    } catch (err) {
      console.error('❌ Error starting scanner:', err);
      setError('Failed to start camera. Please check permissions.');
      setCameraError(err.message || 'Unknown error');
      // Clean up on error
      html5QrCodeRef.current = null;
      isScanningRef.current = false;
      setIsScanning(false);
    }
  };

  const stopFaceCamera = async () => {
    // Stop continuous marking
    stopContinuousFaceAttendance();
    
    // Stop camera stream
    if (faceStreamRef.current) {
      const tracks = faceStreamRef.current.getTracks();
      tracks.forEach(track => track.stop());
      faceStreamRef.current = null;
    }
    
    // Clear video element
    if (faceVideoRef.current) {
      faceVideoRef.current.srcObject = null;
      faceVideoRef.current = null;
    }
  };

  const startFaceCamera = async () => {
    try {
      console.log('📷 Starting face camera directly...');
      
      // Stop any existing camera
      await stopFaceCamera();
      
      if (!scannerRef.current) {
        console.error('❌ Scanner ref not available');
        return;
      }
      
      // Get camera stream directly
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
      
      faceStreamRef.current = stream;
      
      // Create video element if it doesn't exist
      let video = scannerRef.current.querySelector('video');
      if (!video) {
        video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'cover';
        video.style.borderRadius = '12px';
        scannerRef.current.appendChild(video);
      }
      
      faceVideoRef.current = video;
      video.srcObject = stream;
      
      // Wait for video to be ready
      await new Promise((resolve) => {
        video.onloadedmetadata = () => {
          video.play().then(() => {
            setTimeout(resolve, 500);
          }).catch(() => resolve());
        };
      });
      
      console.log('✅ Face camera started successfully');
      
      // Start continuous face attendance marking
      startContinuousFaceAttendance();
    } catch (err) {
      console.error('❌ Error starting face camera:', err);
      setCameraError('Failed to start camera. Please check permissions.');
      isScanningRef.current = false;
      setIsScanning(false);
    }
  };

  const stopContinuousFaceAttendance = () => {
    if (continuousMarkingIntervalRef.current) {
      clearInterval(continuousMarkingIntervalRef.current);
      continuousMarkingIntervalRef.current = null;
    }
    if (autoStopTimeoutRef.current) {
      clearTimeout(autoStopTimeoutRef.current);
      autoStopTimeoutRef.current = null;
    }
    markedAttendancesRef.current.clear();
    lastMarkTimeRef.current = 0;
    lastSuccessfulMarkTimeRef.current = 0;
  };

  const checkAndAutoStop = () => {
    // Only check if we've had at least one successful mark
    if (lastSuccessfulMarkTimeRef.current === 0) {
      // No marks yet, check again in 5 seconds
      autoStopTimeoutRef.current = setTimeout(checkAndAutoStop, 5000);
      return;
    }
    
    // Check if no new attendance has been marked for 30 seconds
    const now = Date.now();
    if (now - lastSuccessfulMarkTimeRef.current > 30000) {
      // No new marks for 30 seconds, assume all attendance is done
      stopContinuousFaceAttendance();
      setNotificationMessage('All attendance marked! Stopping camera...');
      setNotificationType('success');
      setShowNotification(true);
      setTimeout(() => {
        setShowNotification(false);
        stopScanning();
      }, 2000);
    } else {
      // Schedule next check
      autoStopTimeoutRef.current = setTimeout(checkAndAutoStop, 5000);
    }
  };

  const startContinuousFaceAttendance = () => {
    // Clear any existing interval
    stopContinuousFaceAttendance();
    
    // Reset tracking
    lastSuccessfulMarkTimeRef.current = 0; // Will be set when first successful mark happens
    
    console.log('🚀 Starting continuous face attendance marking...');
    
    // Check if video is ready (using direct video ref)
    const checkVideoAndStart = () => {
      const video = faceVideoRef.current;
      
      if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        console.log('✅ Video element is ready, starting continuous marking', {
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight,
          readyState: video.readyState
        });
        // Start continuous marking every 3 seconds
        continuousMarkingIntervalRef.current = setInterval(() => {
          // Prevent too frequent calls (minimum 2 seconds between marks)
          const now = Date.now();
          if (now - lastMarkTimeRef.current < 2000) {
            return;
          }
          
          // Only mark if camera is scanning and not currently marking (use ref for current state)
          if (isScanningRef.current && !isMarkingAttendanceRef.current) {
            console.log('📸 Attempting to capture and mark face attendance...');
            handleFaceAttendance(true); // Pass true to indicate continuous mode
          }
        }, 3000); // Check every 3 seconds
        
        // Start auto-stop checking (check every 5 seconds, but only after first successful mark)
        autoStopTimeoutRef.current = setTimeout(checkAndAutoStop, 5000);
      } else {
        console.log('⏳ Video element not ready yet, retrying in 500ms...', {
          hasVideo: !!video,
          videoWidth: video?.videoWidth,
          videoHeight: video?.videoHeight,
          readyState: video?.readyState
        });
        // Retry after 500ms if video not ready
        setTimeout(checkVideoAndStart, 500);
      }
    };
    
    // Start checking after 1 second (video should be ready by then)
    setTimeout(checkVideoAndStart, 1000);
  };

  const stopScanning = async () => {
    try {
      // Stop continuous face attendance marking and face camera
      if (attendanceMode === 'face') {
        stopContinuousFaceAttendance();
        await stopFaceCamera();
      }
      
      if (html5QrCodeRef.current && isScanningRef.current) {
        try {
          await html5QrCodeRef.current.stop();
          isScanningRef.current = false;
          setIsScanning(false);
        } catch (stopErr) {
          // Ignore stop errors
          isScanningRef.current = false;
          setIsScanning(false);
        }
      }
      // Wait before clearing to avoid DOM conflicts
      await new Promise(resolve => setTimeout(resolve, 150));
      if (html5QrCodeRef.current && scannerRef.current) {
        const element = scannerRef.current;
        try {
          // Stop all video streams first to prevent AbortError
          const videos = element.querySelectorAll('video');
          videos.forEach(video => {
            try {
              if (video.srcObject) {
                video.srcObject.getTracks().forEach(track => track.stop());
                video.srcObject = null;
              }
              video.pause();
            } catch (e) {}
          });
          
          // Then clear the scanner
          html5QrCodeRef.current.clear();
        } catch (clearErr) {
          // Ignore clear errors
        }
        html5QrCodeRef.current = null;
      }
      setScanResult(null);
    } catch (err) {
      console.warn('Error stopping scanner:', err);
      html5QrCodeRef.current = null;
      isScanningRef.current = false;
      setIsScanning(false);
    }
  };

const captureFaceFromScanner = () => {
    try {
      if (attendanceMode !== 'face') {
        console.log('❌ Capture failed: attendanceMode is not face');
        return null;
      }
      
      // Use direct video ref if available (face mode)
      let video = faceVideoRef.current;
      
      // Fallback: try to find video in scannerRef
      if (!video && scannerRef.current) {
        video = scannerRef.current.querySelector('video');
      }
      
      if (!video) {
        console.log('❌ Capture failed: No video element found');
        return null;
      }
      
      // Check if video is ready and has dimensions
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        if (video.readyState < 2) {
          console.log('❌ Capture failed: Video not ready, readyState:', video.readyState);
          return null;
        }
        if (video.naturalWidth === 0 || video.naturalHeight === 0) {
          console.log('❌ Capture failed: Video has no dimensions');
          return null;
        }
      }
      
      const canvas = document.createElement('canvas');
      const width = video.videoWidth || video.naturalWidth || 640;
      const height = video.videoHeight || video.naturalHeight || 480;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      
      // Draw the video frame to canvas
      ctx.drawImage(video, 0, 0, width, height);
      
      // Convert to data URL
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      console.log('✅ Face image captured successfully, size:', dataUrl.length, 'bytes', {
        dimensions: `${width}x${height}`
      });
      return dataUrl;
    } catch (err) {
      console.error('❌ Failed to capture face from scanner video:', err);
      return null;
    }
  };

  const handleScanSuccess = async (decodedText, decodedResult) => {
    console.log('🔵 handleScanSuccess called with:', decodedText);
    
    // Prevent multiple simultaneous calls
    if (isMarkingAttendance || scanResult?.isMarkingAttendance) {
      console.log('⚠️ Already processing, ignoring duplicate scan');
      return;
    }

    // In face-attendance mode we don't use QR decoding; ignore this callback
    if (attendanceMode === 'face') {
      console.log('Ignoring QR decode callback in face attendance mode');
      return;
    }

    console.log('✅ QR Code detected and processing:', decodedText);
    
    // Show immediate visual feedback
    if (scannerRef.current) {
      const scannerElement = scannerRef.current;
      scannerElement.style.border = '3px solid #4caf50';
      scannerElement.style.boxShadow = '0 0 20px #4caf50';
      setTimeout(() => {
        if (scannerElement) {
          scannerElement.style.border = '2px solid rgba(255, 20, 147, 0.3)';
          scannerElement.style.boxShadow = 'none';
        }
      }, 500);
    }
    
    // Optionally capture face image from the scanner video feed before stopping it
    const faceImage = captureFaceFromScanner();

    // Stop scanning after successful scan
    // Stop first, then wait before cleanup to avoid DOM conflicts
    try {
      if (html5QrCodeRef.current && isScanningRef.current) {
        try {
          await html5QrCodeRef.current.stop();
          isScanningRef.current = false;
          setIsScanning(false);
        } catch (stopErr) {
          // Ignore stop errors
          isScanningRef.current = false;
          setIsScanning(false);
        }
      }
      // Wait before clearing to avoid React DOM conflicts
      await new Promise(resolve => setTimeout(resolve, 200));
      // Now clear
      if (html5QrCodeRef.current && scannerRef.current) {
        const element = scannerRef.current;
        try {
          // Stop all video streams first
          const videos = element.querySelectorAll('video');
          videos.forEach(video => {
            try {
              if (video.srcObject) {
                video.srcObject.getTracks().forEach(track => track.stop());
                video.srcObject = null;
              }
              video.pause();
            } catch (e) {}
          });
          
          // Then clear the scanner
          html5QrCodeRef.current.clear();
        } catch (clearErr) {
          // Ignore clear errors
        }
        html5QrCodeRef.current = null;
      }
    } catch (err) {
      // If cleanup fails, just reset state
      html5QrCodeRef.current = null;
      isScanningRef.current = false;
      setIsScanning(false);
    }
    
    // Try to parse the QR code data
    let parsedData = null;
    try {
      parsedData = JSON.parse(decodedText);
    } catch (e) {
      // If not JSON, treat as plain text (could be registration ID)
      parsedData = { id: decodedText, text: decodedText };
    }

    // Show immediate feedback that QR code was detected
    setIsMarkingAttendance(true);
    setScanResult({
      raw: decodedText,
      parsed: parsedData,
      timestamp: new Date().toISOString(),
      isMarkingAttendance: true,
      scanned: true
    });

    // Show immediate notification
    setNotificationMessage('QR code detected! Processing attendance...');
    setNotificationType('success');
    setShowNotification(true);
    setTimeout(() => setShowNotification(false), 2000);

    // Mark attendance via API
    console.log('📡 Sending attendance request to API...');
    try {
      // QR-based attendance (existing flow)
      const requestBody = {
        qr_data: decodedText,
        location: 'Seminar Hall A',
        notes: 'Morning session'
      };
      console.log('Request body:', JSON.stringify(requestBody, null, 2));
      
      const response = await fetch('http://127.0.0.1:8000/api/mark-attendance/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      console.log('Response status:', response.status);
      const data = await response.json();
      console.log('Response data:', JSON.stringify(data, null, 2));

      if (response.ok) {
        setIsMarkingAttendance(false);
        
        const studentName = data.attendance?.registration_name || 
                          data.attendance?.name || 
                          data.registration?.name || 
                          data.student_name || 
                          null;
        
        // Use the message from API response
        let successMsg = data.message || (data.already_marked 
          ? 'Attendance was already marked for today' 
          : 'Attendance marked successfully!');
        
        // Add student name to message if available
        if (studentName) {
          successMsg = `${studentName} - ${successMsg}`;
        }
        
        // Show success notification
        setNotificationMessage(successMsg);
        setNotificationType('success');
        setShowNotification(true);
        setTimeout(() => setShowNotification(false), 3000);
        
        // Update scan result with attendance data
        setScanResult(prev => ({
          ...prev,
          attendance: data.attendance,
          isMarkingAttendance: false,
          verified: true,
          success: true,
          already_marked: data.already_marked || false,
          message: successMsg
        }));
      } else {
        setIsMarkingAttendance(false);
        const errorMessage = data.message || data.error || 'Failed to mark attendance';
        
        console.error('❌ API Error:', errorMessage);
        
        // Show error notification
        setNotificationMessage(errorMessage);
        setNotificationType('error');
        setShowNotification(true);
        setTimeout(() => setShowNotification(false), 4000);
        
        setScanResult(prev => ({
          ...prev,
          isMarkingAttendance: false,
          verified: false,
          success: false,
          error: errorMessage,
          message: errorMessage
        }));
      }
    } catch (err) {
      console.error('Error marking attendance:', err);
      setIsMarkingAttendance(false);
      const errorMsg = err.message?.includes('fetch') || err.message?.includes('network')
        ? 'Network error: Unable to connect to server. Please check your internet connection.'
        : 'Failed to connect to server. Please try again.';
      
      // Show error notification
      setNotificationMessage(errorMsg);
      setNotificationType('error');
      setShowNotification(true);
      setTimeout(() => setShowNotification(false), 4000);
      
      setScanResult(prev => ({
        ...prev,
        isMarkingAttendance: false,
        verified: false,
        success: false,
        error: errorMsg,
        message: errorMsg
      }));
    }

    // Call parent callback if provided
    if (onScanSuccess) {
      onScanSuccess(decodedText, null);
    }
  };

  const handleFaceAttendance = async (isContinuous = false) => {
    // Prevent multiple simultaneous calls (use ref to check current state)
    if (isMarkingAttendanceRef.current) {
      console.log('⚠️ Already marking attendance, skipping...');
      return;
    }

    console.log('📷 Capturing face image...');
    const faceImage = captureFaceFromScanner();
    if (!faceImage) {
      console.log('❌ Failed to capture face image');
      // In continuous mode, silently skip if no face detected
      // But make sure to reset the flag if it was set
      if (isContinuous) {
        // Flag wasn't set yet, so no need to reset
        return;
      }
      const msg = 'Unable to capture face. Please ensure the camera is active and your face is clearly visible.';
      setNotificationMessage(msg);
      setNotificationType('error');
      setShowNotification(true);
      setTimeout(() => setShowNotification(false), 3000);
      return;
    }

    console.log('✅ Face image captured, marking attendance...');
    isMarkingAttendanceRef.current = true;
    setIsMarkingAttendance(true);
    lastMarkTimeRef.current = Date.now();

    // Show immediate notification for face capture (only if not continuous or first time)
    if (!isContinuous) {
      setNotificationMessage('Face captured! Processing attendance...');
      setNotificationType('success');
      setShowNotification(true);
      setTimeout(() => setShowNotification(false), 2000);
    }

    console.log('📡 Sending face attendance request to API...');
    try {
      const requestBody = {
        face_image: faceImage,
        location: 'Seminar Hall A',
        notes: 'Morning session'
      };
      console.log('Request body:', JSON.stringify(requestBody, null, 2));
      
      const response = await fetch('http://127.0.0.1:8000/api/mark-attendance/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      console.log('Response status:', response.status);
      const data = await response.json();
      console.log('Response data:', JSON.stringify(data, null, 2));

      if (response.ok) {
        console.log('✅ Attendance marked successfully!');
        
        const attendanceId = data.attendance?.id || data.attendance?.registration_id || null;
        // Use registration_id to track students (same student = same registration_id)
        // This allows different students to be marked continuously
        const registrationId = data.attendance?.registration_id || 
                              data.registration?.id || 
                              data.registration_id ||
                              null;
        const studentName = data.attendance?.registration_name || 
                          data.attendance?.name || 
                          data.registration?.name || 
                          data.student_name || 
                          null;
        
        // Use registrationId to track unique students (not attendanceId which is unique per record)
        // This prevents marking the same student twice but allows different students
        const trackingId = registrationId || attendanceId || studentName || null;
        
        console.log('🔍 Tracking info:', {
          attendanceId,
          registrationId,
          studentName,
          trackingId,
          alreadyMarked: trackingId ? markedAttendancesRef.current.has(trackingId) : false
        });
        
        // Check if this student was already marked (to avoid duplicate popups for same student)
        if (trackingId && markedAttendancesRef.current.has(trackingId)) {
          // Same student already marked, skip showing notification
          console.log('ℹ️ Student already marked (ID:', trackingId, '), skipping duplicate notification');
          // Reset marking flag to allow next student to be marked
          isMarkingAttendanceRef.current = false;
          setIsMarkingAttendance(false);
          return;
        }
        
        // Reset marking flag to allow next student to be marked
        isMarkingAttendanceRef.current = false;
        setIsMarkingAttendance(false);
        
        // Add to marked set to track this student (use registrationId, not attendanceId)
        if (trackingId) {
          markedAttendancesRef.current.add(trackingId);
          console.log('✅ Added student to marked set:', studentName || trackingId, 'Total marked:', markedAttendancesRef.current.size);
        } else {
          console.warn('⚠️ No tracking ID available for student:', studentName);
        }
        
        // Update last successful mark time
        lastSuccessfulMarkTimeRef.current = Date.now();
        
        // Reset auto-stop timer since we just got a successful mark
        if (isContinuous && autoStopTimeoutRef.current) {
          clearTimeout(autoStopTimeoutRef.current);
          autoStopTimeoutRef.current = setTimeout(checkAndAutoStop, 5000);
        }

        // Create success message with student name
        let successMsg = data.message || 'Face attendance marked successfully!';
        if (studentName) {
          // Format: "Student Name - Attendance marked successfully!"
          successMsg = `${studentName} - ${successMsg}`;
        }

        // Show success message popup with student name
        setNotificationMessage(successMsg);
        setNotificationType('success');
        setShowNotification(true);
        setTimeout(() => setShowNotification(false), 3000);
      } else {
        console.error('❌ Failed to mark attendance:', data);
        isMarkingAttendanceRef.current = false;
        setIsMarkingAttendance(false);
        let errorMessage = data.message || data.error || 'Failed to mark attendance';
        
        console.error('❌ API Error (face):', errorMessage);

        // In continuous mode, only show critical errors, skip "no face detected" errors
        if (isContinuous && errorMessage.toLowerCase().includes('no face detected')) {
          console.log('ℹ️ No face detected, skipping in continuous mode');
          return; // Silently skip in continuous mode
        }
        
        setNotificationMessage(errorMessage);
        setNotificationType('error');
        setShowNotification(true);
        setTimeout(() => setShowNotification(false), 3000);
      }
    } catch (err) {
      console.error('❌ Error marking face attendance:', err);
      isMarkingAttendanceRef.current = false;
      setIsMarkingAttendance(false);
      const errorMsg = err.message?.includes('fetch') || err.message?.includes('network')
        ? 'Network error: Unable to connect to server. Please check your internet connection.'
        : 'Failed to connect to server. Please try again.';
      
      // In continuous mode, skip network errors silently
      if (isContinuous) {
        console.log('ℹ️ Network error in continuous mode, will retry on next interval');
        return;
      }
      
      setNotificationMessage(errorMsg);
      setNotificationType('error');
      setShowNotification(true);
      setTimeout(() => setShowNotification(false), 3000);
    }
  };

  const handleClose = async () => {
    try {
      // Stop continuous face attendance marking and face camera
      if (attendanceMode === 'face') {
        stopContinuousFaceAttendance();
        await stopFaceCamera();
      }
      
      // Stop scanner first
      if (html5QrCodeRef.current && isScanningRef.current) {
        try {
          await html5QrCodeRef.current.stop();
          isScanningRef.current = false;
          setIsScanning(false);
        } catch (stopErr) {
          // Ignore stop errors
          isScanningRef.current = false;
          setIsScanning(false);
        }
      }
      // Wait before clearing
      await new Promise(resolve => setTimeout(resolve, 150));
      // Clear scanner
      if (html5QrCodeRef.current && scannerRef.current) {
        const element = scannerRef.current;
        try {
          // Stop all video streams first to prevent AbortError
          const videos = element.querySelectorAll('video');
          videos.forEach(video => {
            try {
              if (video.srcObject) {
                video.srcObject.getTracks().forEach(track => track.stop());
                video.srcObject = null;
              }
              video.pause();
            } catch (e) {}
          });
          
          // Then clear the scanner
          html5QrCodeRef.current.clear();
        } catch (clearErr) {
          // Ignore clear errors
        }
        html5QrCodeRef.current = null;
      }
    } catch (err) {
      // Reset state even if cleanup fails
      html5QrCodeRef.current = null;
      isScanningRef.current = false;
      setIsScanning(false);
    }
    
    if (onClose) {
      onClose();
    }
  };

  const handleScanAgain = async () => {
    setScanResult(null);
    setError('');
    setCameraError('');
    setIsMarkingAttendance(false);
    // Wait a moment before restarting to ensure state is cleared
    await new Promise(resolve => setTimeout(resolve, 100));
    startScanning();
  };

  return (
    <div className="qr-scanner-overlay" onClick={handleClose}>
      <div className="qr-scanner-modal" onClick={(e) => e.stopPropagation()}>
        <button className="qr-close-btn" onClick={handleClose}>
          ×
        </button>

        {/* Notification Toast */}
        {showNotification && (
          <div className={`qr-notification qr-notification-${notificationType}`}>
            <div className="qr-notification-icon">
              {notificationType === 'success' ? '✓' : '✕'}
            </div>
            <div className="qr-notification-message">{notificationMessage}</div>
            <button 
              className="qr-notification-close" 
              onClick={() => setShowNotification(false)}
            >
              ×
            </button>
          </div>
        )}

        <div className="qr-scanner-header">
          <h2>{title}</h2>
          <p className="qr-scanner-subtitle">
            {title === 'Face Attendance'
              ? 'Use the camera to record face attendance for students.'
              : 'Scan student registration QR code'}
          </p>
        </div>

        {isMarkingAttendance || scanResult?.isMarkingAttendance ? (
          <div className="qr-loading">
            <div className="qr-loading-spinner"></div>
            <p>{attendanceMode === 'face' ? 'Processing face recognition...' : 'Marking attendance...'}</p>
          </div>
        ) : scanResult ? (
          <div className="qr-scan-result">
            {scanResult.success !== false && scanResult.attendance ? (
              <div className="qr-success">
                <div className="qr-success-icon">
                  {scanResult.already_marked ? 'ℹ️' : '✓'}
                </div>
                <h3>{scanResult.message || 'Attendance Marked Successfully!'}</h3>
                {scanResult.already_marked && (
                  <p className="qr-info-message">This attendance was previously recorded.</p>
                )}
                <div className="qr-student-info">
                  <div className="qr-info-item">
                    <span className="qr-info-label">👤 Name:</span>
                    <span className="qr-info-value">{scanResult.attendance.registration_name}</span>
                  </div>
                  <div className="qr-info-item">
                    <span className="qr-info-label">📧 Email:</span>
                    <span className="qr-info-value">{scanResult.attendance.registration_email}</span>
                  </div>
                  <div className="qr-info-item">
                    <span className="qr-info-label">🆔 Registration ID:</span>
                    <span className="qr-info-value">{scanResult.attendance.registration_id}</span>
                  </div>
                  <div className="qr-info-item">
                    <span className="qr-info-label">📍 Location:</span>
                    <span className="qr-info-value">{scanResult.attendance.location}</span>
                  </div>
                  {scanResult.attendance.notes && (
                    <div className="qr-info-item">
                      <span className="qr-info-label">📝 Notes:</span>
                      <span className="qr-info-value">{scanResult.attendance.notes}</span>
                    </div>
                  )}
                  <div className="qr-info-item">
                    <span className="qr-info-label">🕐 Marked At:</span>
                    <span className="qr-info-value">{new Date(scanResult.attendance.marked_at).toLocaleString()}</span>
                  </div>
                </div>
                <div className="qr-actions">
                  <button onClick={handleScanAgain} className="qr-scan-again-btn">
                    Scan Another
                  </button>
                  <button onClick={handleClose} className="qr-close-modal-btn">
                    Close
                  </button>
                </div>
              </div>
            ) : scanResult.success !== false && scanResult.verified ? (
              <div className="qr-success">
                <div className="qr-success-icon">✓</div>
                <h3>Registration Verified!</h3>
                <p className="qr-info-message">QR code scanned successfully</p>
                <div className="qr-student-info">
                  <div className="qr-info-item">
                    <span className="qr-info-label">👤 Name:</span>
                    <span className="qr-info-value">{scanResult.registration?.name || 'N/A'}</span>
                  </div>
                  <div className="qr-info-item">
                    <span className="qr-info-label">📧 Email:</span>
                    <span className="qr-info-value">{scanResult.registration?.email || 'N/A'}</span>
                  </div>
                </div>
                <div className="qr-actions">
                  <button onClick={handleScanAgain} className="qr-scan-again-btn">
                    Scan Another
                  </button>
                  <button onClick={handleClose} className="qr-close-modal-btn">
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <div className="qr-error-result">
                <div className="qr-error-icon">❌</div>
                <h3>{scanResult.error ? 'Error' : (attendanceMode === 'face' ? 'Face Recognition Failed' : 'Registration Not Found')}</h3>
                <p className="qr-error-message">
                  {scanResult.message || scanResult.error || (attendanceMode === 'face' 
                    ? 'Face recognition failed. Please try again with a clear face photo.' 
                    : 'The scanned QR code does not match any registered student.')}
                </p>
                {scanResult.raw && attendanceMode !== 'face' && (
                  <div className="qr-scanned-data">
                    <strong>Scanned Data:</strong> {scanResult.raw.substring(0, 100)}{scanResult.raw.length > 100 ? '...' : ''}
                  </div>
                )}
                <div className="qr-actions">
                  <button onClick={handleScanAgain} className="qr-scan-again-btn">
                    Try Again
                  </button>
                  <button onClick={handleClose} className="qr-close-modal-btn">
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="qr-scanner-content">
            <div className="qr-scanner-wrapper">
              <div 
                className={`qr-scanner-view ${attendanceMode === 'face' ? 'face-mode' : 'qr-mode'}`}
                id={scannerIdRef.current} 
                ref={scannerRef}
                suppressHydrationWarning
              >
                {/* Always render placeholder, but hide with CSS when scanner is active */}
                <div 
                  className={`qr-scanner-placeholder ${isScanning || html5QrCodeRef.current ? 'hidden' : ''}`}
                  style={{ 
                    display: (isScanning || html5QrCodeRef.current || isScanningRef.current) ? 'none' : 'flex'
                  }}
                >
                  <div className="qr-loading-spinner"></div>
                  <p>Starting camera...</p>
                </div>
              </div>
            </div>

            {cameraError && (
              <div className="qr-error-message">
                {cameraError}
                <button 
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    startScanning(e);
                  }}
                  className="qr-retry-camera-btn"
                >
                  Retry Camera
                </button>
              </div>
            )}

            {error && (
              <div className="qr-error-message">
                {error}
              </div>
            )}

            <div className="qr-scanner-controls">
              {attendanceMode === 'face' ? (
                <>
                  {!isScanning ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        startScanning();
                      }}
                      className="qr-stop-btn"
                      disabled={isMarkingAttendance}
                    >
                      Start Camera
                    </button>
                  ) : (
                    <button 
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        stopScanning(e);
                      }} 
                      className="qr-stop-btn"
                    >
                      Stop Camera
                    </button>
                  )}
                </>
              ) : (
                <>
                  {!isScanning ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        startScanning();
                      }}
                      className="qr-start-btn"
                      disabled={isMarkingAttendance}
                    >
                      {error || cameraError ? 'Retry Scanner' : 'Start Scanner'}
                    </button>
                  ) : (
                    <button 
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        stopScanning(e);
                      }} 
                      className="qr-stop-btn"
                      disabled={isMarkingAttendance}
                    >
                      Stop Scanner
                    </button>
                  )}
                </>
              )}
              <button 
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleClose(e);
                }} 
                className="qr-cancel-btn"
              >
                Close
              </button>
            </div>

            <div className="qr-scanner-instructions">
              {attendanceMode === 'face' ? (
                <>
                  <p>📷 Position your face in the camera frame</p>
                  <p>✨ Make sure your face is clearly visible and well-lit</p>
                  <p>👤 Look directly at the camera for best recognition</p>
                </>
              ) : (
                <>
                  <p>📱 Point your camera at a QR code</p>
                  <p>✨ Make sure the QR code is well-lit and in focus</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default QRScanner;

