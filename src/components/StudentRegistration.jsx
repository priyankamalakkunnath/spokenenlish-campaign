import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { getCollegeSession } from '../utils/collegeAuth';
import RegistrationForm from './RegistrationForm';
import './StudentRegistration.css';

function StudentRegistration() {
  const navigate = useNavigate();
  const location = useLocation();
  const [college, setCollege] = useState(null);
  const [selectedProgram, setSelectedProgram] = useState(null);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(false);
  const [campaignData, setCampaignData] = useState(null);
  const [isRegistrationClosed, setIsRegistrationClosed] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(null);
  const [isLoadingCampaign, setIsLoadingCampaign] = useState(true);
  const qrCodeRef = useRef(null);

  // Fetch campaign details from localStorage (set by admin) or API
  const fetchCampaignData = useCallback(async () => {
    setIsLoadingCampaign(true);
    try {
      // Try to get from localStorage first (set by admin)
      const localData = localStorage.getItem('campaignData');
      if (localData) {
        try {
          const parsed = JSON.parse(localData);
          if (parsed.registration_end) {
            setCampaignData(parsed);
            setIsLoadingCampaign(false);
            return;
          }
        } catch (parseErr) {
          console.warn('Failed to parse campaign data from localStorage:', parseErr);
        }
      }

      // Fallback: Try to fetch from API (GET request to get campaign details)
      // Try to get campaign ID from localStorage first, otherwise use default 10
      let campaignId = 10;
      if (localData) {
        try {
          const parsed = JSON.parse(localData);
          if (parsed.id) {
            campaignId = parsed.id;
          }
        } catch (e) {
          // Use default ID
        }
      }

      try {
        const response = await fetch(`http://127.0.0.1:8000/api/campaign/${campaignId}/`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          }
        });

        if (response.ok) {
          const data = await response.json();
          // Handle response - could be campaign object directly or nested
          const campaign = data.campaign || data;
          if (campaign && campaign.registration_end) {
            // Save to localStorage for future use
            const localDataToSave = {
              ...campaign,
              place: campaign.place || '',
              date: campaign.date || '',
              time: campaign.time || ''
            };
            localStorage.setItem('campaignData', JSON.stringify(localDataToSave));
            setCampaignData(campaign);
            setIsLoadingCampaign(false);
            return;
          }
        }
      } catch (apiErr) {
        // API fetch failed, continue with null
        console.warn('Failed to fetch campaign from API:', apiErr);
      }
      
      // If no data found, set to null (registration will be open)
      setCampaignData(null);
    } catch (err) {
      console.warn('Failed to fetch campaign data:', err);
      setCampaignData(null);
    } finally {
      setIsLoadingCampaign(false);
    }
  }, []);

  // Check registration status based on registration_end time
  const checkRegistrationStatus = useCallback(() => {
    if (!campaignData || !campaignData.registration_end) {
      // If no registration_end, assume registration is open
      setIsRegistrationClosed(false);
      setTimeRemaining(null);
      return;
    }

    const now = new Date();
    const registrationEnd = new Date(campaignData.registration_end);

    if (now > registrationEnd) {
      setIsRegistrationClosed(true);
      setTimeRemaining(null);
    } else {
      setIsRegistrationClosed(false);
      // Calculate remaining time
      const diff = registrationEnd - now;
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      
      setTimeRemaining({ days, hours, minutes, seconds });
    }
  }, [campaignData]);

  useEffect(() => {
    fetchCampaignData();
  }, [fetchCampaignData]);

  useEffect(() => {
    if (campaignData) {
      checkRegistrationStatus();
      
      // Update countdown every second if registration is still open
      if (!isRegistrationClosed && campaignData.registration_end) {
        const interval = setInterval(() => {
          checkRegistrationStatus();
        }, 1000);
        
        return () => clearInterval(interval);
      }
    }
  }, [campaignData, checkRegistrationStatus, isRegistrationClosed]);

  useEffect(() => {
    // Get college session - try to get from URL params or localStorage
    const session = getCollegeSession();
    
    if (session && session.id) {
      setCollege(session);
      
      // Load selected program
      const programKey = `collegeSelectedProgram_${session.id}`;
      const storedProgram = localStorage.getItem(programKey);

      if (storedProgram) {
        const programs = {
          'college_day': { 
            id: 'college_day', 
            name: 'College Day',
            description: 'Celebrate your college with various activities and events.'
          },
          'arts_day': { 
            id: 'arts_day', 
            name: 'Arts Day',
            description: 'Showcase artistic talents and creative expressions.'
          },
          'english_day': { 
            id: 'english_day', 
            name: 'English Day',
            description: 'Focus on English language learning and communication skills.'
          }
        };
        setSelectedProgram(programs[storedProgram] || null);
      }
    } else {
      // If no college session, try to get from URL params
      const urlParams = new URLSearchParams(location.search);
      const collegeId = urlParams.get('college_id');
      const programId = urlParams.get('program');
      
      // For now, redirect to home if no college info available
      // In a real scenario, you might want to fetch college data from API
      if (!collegeId) {
        // Optionally redirect to home or show a message
        console.warn('No college information available');
      }
    }
  }, [location]);

  const handleRegister = () => {
    // Prevent opening registration form if registration is closed
    if (isRegistrationClosed) {
      return;
    }
    setIsRegistrationOpen(true);
  };

  const formatTimeRemaining = () => {
    if (!timeRemaining) return '';
    const { days, hours, minutes, seconds } = timeRemaining;
    const parts = [];
    if (days > 0) parts.push(`${days} day${days !== 1 ? 's' : ''}`);
    if (hours > 0) parts.push(`${hours} hour${hours !== 1 ? 's' : ''}`);
    if (minutes > 0) parts.push(`${minutes} minute${minutes !== 1 ? 's' : ''}`);
    if (seconds > 0 && days === 0 && hours === 0) parts.push(`${seconds} second${seconds !== 1 ? 's' : ''}`);
    return parts.join(', ') || 'Less than a minute';
  };

  // Generate registration URL for QR code
  const registrationUrl = `${window.location.origin}/student/register`;

  // Download QR code as PNG
  const downloadQRCode = useCallback(() => {
    if (!qrCodeRef.current) return;

    try {
      // Find the SVG element inside the ref container
      const svgElement = qrCodeRef.current.querySelector('svg');
      if (!svgElement) {
        alert('QR code not found. Please try again.');
        return;
      }

      const svgData = new XMLSerializer().serializeToString(svgElement);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        // Set canvas size with padding
        canvas.width = img.width + 40;
        canvas.height = img.height + 40;
        
        // Fill white background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // Draw QR code image
        ctx.drawImage(img, 20, 20);
        
        // Convert to blob and download
        canvas.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'registration-qrcode.png';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
          }
        }, 'image/png');
      };

      img.onerror = () => {
        console.error('Failed to load SVG image');
        alert('Failed to download QR code. Please try again.');
      };

      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      img.src = url;
    } catch (error) {
      console.error('Error downloading QR code:', error);
      alert('Failed to download QR code. Please try again.');
    }
  }, []);

  if (!college && !selectedProgram) {
    return (
      <div className="student-registration-container">
        <div className="student-registration-card">
          <div className="error-message">
            <h2>Registration Not Available</h2>
            <p>College information or program selection is missing. Please contact your college administrator.</p>
            <button onClick={() => navigate('/college/admin')} className="back-btn">
              Go to College Admin Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="student-registration-container">
      <div className="student-registration-card">
        <div className="registration-header">
          <h1>Student Registration</h1>
          <p className="registration-subtitle">Register for the program</p>
        </div>

        <div className="college-info-section">
          <div className="info-card">
            <div className="info-icon">🏫</div>
            <div className="info-content">
              <h3>College Details</h3>
              <div className="info-details">
                <p><strong>College Name:</strong> {college?.name || 'N/A'}</p>
                {college?.username && (
                  <p><strong>College ID:</strong> {college.username}</p>
                )}
              </div>
            </div>
          </div>

          {selectedProgram && (
            <div className="info-card">
              <div className="info-icon">📚</div>
              <div className="info-content">
                <h3>Program Details</h3>
                <div className="info-details">
                  <p><strong>Program Name:</strong> {selectedProgram.name}</p>
                  <p><strong>Description:</strong> {selectedProgram.description}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {isRegistrationClosed ? (
          <div className="registration-closed-section">
            <div className="closed-message">
              <div className="closed-icon">🔒</div>
              <h3>Registration Closed</h3>
              <p>Registration for this program has ended. Please contact your college administrator for more information.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="registration-action">
              {timeRemaining && (
                <div className="time-remaining">
                  <p className="time-remaining-label">⏰ Registration ends in:</p>
                  <p className="time-remaining-value">{formatTimeRemaining()}</p>
                </div>
              )}
              <button 
                onClick={handleRegister} 
                className="register-button"
                disabled={isRegistrationClosed || isLoadingCampaign}
              >
                Register Now
              </button>
              <p className="registration-note">
                Click the button above to open the registration form and provide your details.
              </p>
            </div>

            <div className="qr-code-section">
              <div className="qr-code-card">
                <div className="qr-code-header">
                  <div className="qr-code-icon">📱</div>
                  <h3>Scan to Register</h3>
                </div>
                <div className="qr-code-container" ref={qrCodeRef}>
                  <QRCodeSVG 
                    value={registrationUrl}
                    size={200}
                    level="H"
                    includeMargin={true}
                    fgColor="#da70d6"
                    bgColor="#000000"
                  />
                </div>
                <div className="qr-code-actions">
                  <button onClick={downloadQRCode} className="download-qr-btn">
                    <span className="download-icon">⬇️</span>
                    Download QR Code
                  </button>
                </div>
                <p className="qr-code-url">{registrationUrl}</p>
                <p className="qr-code-hint">Scan this QR code with your phone to access the registration page</p>
              </div>
            </div>
          </>
        )}

        <div className="back-section">
          <button onClick={() => navigate('/college/admin')} className="back-btn">
            ← Back to College Admin Dashboard
          </button>
        </div>
      </div>

      <RegistrationForm
        isOpen={isRegistrationOpen}
        onClose={() => setIsRegistrationOpen(false)}
        onSubmit={(data) => {
          console.log('Registration submitted:', data);
        }}
        isRegistrationClosed={isRegistrationClosed}
      />
    </div>
  );
}

export default StudentRegistration;

