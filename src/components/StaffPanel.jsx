import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { logout, isStaff } from '../utils/auth';
import { getCollegeSession } from '../utils/collegeAuth';
import { getVerificationSettings } from '../utils/verificationSettings';
import QRScanner from './QRScanner';
import FaceAttendance from './FaceAttendance';
import ErrorBoundary from './ErrorBoundary';
import './StaffPanel.css';

function StaffPanel() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [showScanner, setShowScanner] = useState(false);
  const [attendanceMode, setAttendanceMode] = useState('qr'); // 'qr' or 'face'

  useEffect(() => {
    // Check if user is authenticated as staff
    if (!isStaff()) {
      navigate('/staff/login');
      return;
    }

    // Load attendance mode for current college
    const session = getCollegeSession();
    if (session && session.id) {
      const settings = getVerificationSettings(session.id);
      setAttendanceMode(settings.attendanceMode || 'qr');
    } else {
      const settings = getVerificationSettings(null);
      setAttendanceMode(settings.attendanceMode || 'qr');
    }

    setIsLoading(false);
  }, [navigate]);

  const handleLogout = () => {
    logout();
    navigate('/college/admin');
  };

  if (isLoading) {
    return <div className="staff-loading">Loading...</div>;
  }

  return (
    <div className="staff-container">
      <div className="staff-card">
        <div className="staff-header">
          <h1>Staff Panel</h1>
          <button onClick={handleLogout} className="logout-btn">
            Logout
          </button>
        </div>

        <div className="staff-content">
          <div className="staff-actions">
            {attendanceMode === 'qr' ? (
              <button onClick={() => setShowScanner(true)} className="qr-scanner-btn">
                📷 Scan Student QR Code
              </button>
            ) : (
              <button onClick={() => setShowScanner(true)} className="qr-scanner-btn">
                📷 Start Face Attendance
              </button>
            )}
          </div>
        </div>
      </div>

      {showScanner && (
        <ErrorBoundary>
          {attendanceMode === 'face' ? (
            <FaceAttendance
              onClose={() => setShowScanner(false)}
            />
          ) : (
            <QRScanner
              onClose={() => setShowScanner(false)}
              title="QR Code Scanner"
              onScanSuccess={(decodedText, registration) => {
                console.log('QR Code scanned:', decodedText, registration);
              }}
            />
          )}
        </ErrorBoundary>
      )}
    </div>
  );
}

export default StaffPanel;

