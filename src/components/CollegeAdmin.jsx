import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { isCollegeAuthenticated, getCollegeSession, collegeLogout } from '../utils/collegeAuth';
import './CollegeAdmin.css';

function CollegeAdmin() {
  const navigate = useNavigate();
  const [college, setCollege] = useState(null);
  const [selectedProgram, setSelectedProgram] = useState(null);

  useEffect(() => {
    if (!isCollegeAuthenticated()) {
      navigate('/');
      return;
    }

    const session = getCollegeSession();
    if (!session) {
      navigate('/');
      return;
    }

    setCollege(session);

    // Load selected program
    const programKey = `collegeSelectedProgram_${session.id}`;
    const storedProgram = localStorage.getItem(programKey);

    if (storedProgram) {
      const programs = {
        'college_day': { id: 'college_day', name: 'College Day' },
        'arts_day': { id: 'arts_day', name: 'Arts Day' },
        'english_day': { id: 'english_day', name: 'English Day' }
      };
      setSelectedProgram(programs[storedProgram] || null);
    }
  }, [navigate]);

  const handleLogout = () => {
    collegeLogout();
    navigate('/');
  };

  if (!college) {
    return <div className="college-admin-loading">Loading...</div>;
  }

  return (
    <div className="college-admin-container">
      <div className="college-admin-card">
        <div className="college-admin-header">
          <div>
            <h1>College Admin Dashboard</h1>
            <p className="college-admin-subtitle">{college.name || 'College'}</p>
            {selectedProgram && (
              <p className="college-admin-program">Program: {selectedProgram.name}</p>
            )}
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>

        <div className="college-admin-content">
          <div className="admin-buttons-section">
            <h2>Access Panel</h2>
            <p className="section-description">Choose your login option:</p>
            
            <div className="admin-buttons-grid">
              <Link to="/admin/login" className="admin-button admin-login-btn">
                <div className="button-icon">👤</div>
                <div className="button-content">
                  <h3>Admin Login</h3>
                  <p>Access admin panel for managing registrations and settings</p>
                </div>
              </Link>

              <Link to="/staff/login" className="admin-button staff-login-btn">
                <div className="button-icon">👥</div>
                <div className="button-content">
                  <h3>Staff Login</h3>
                  <p>Access staff panel for registration and attendance management</p>
                </div>
              </Link>
            </div>
          </div>

          <div className="public-registration-link">
            <h3>Student Registration</h3>
            <p>Share this link for public student registration:</p>
            <Link to="/student/register" className="registration-link-btn">
              Go to Student Registration Page
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CollegeAdmin;

