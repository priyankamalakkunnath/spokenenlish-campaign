import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { getCampaignData } from '../utils/campaignData';
import { getCollegeSession } from '../utils/collegeAuth';
import RegistrationForm from './RegistrationForm';
import './Home.css';

function Home() {
  const [campaignData, setCampaignData] = useState(null);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(false);
  const [collegeInfo, setCollegeInfo] = useState(null);
  const dataRef = useRef(null);

  useEffect(() => {
    // Load campaign data
    const data = getCampaignData();
    setCampaignData(data);
    dataRef.current = data;

    // Load selected college and program (if any)
    const session = getCollegeSession();
    if (session && session.id) {
      const programKey = `collegeSelectedProgram_${session.id}`;
      const storedProgram = localStorage.getItem(programKey);

      let programLabel = null;
      if (storedProgram === 'college_day') {
        programLabel = 'College Day';
      } else if (storedProgram === 'arts_day') {
        programLabel = 'Arts Day';
      } else if (storedProgram === 'english_day') {
        programLabel = 'English Day';
      }

      setCollegeInfo({
        name: session.name || 'College',
        programId: storedProgram || null,
        programLabel
      });
    } else {
      setCollegeInfo(null);
    }
    
    // Listen for storage changes (for real-time updates across tabs)
    const handleStorageChange = () => {
      const updatedData = getCampaignData();
      setCampaignData(updatedData);
      dataRef.current = updatedData;
    };
    
    // Listen for custom event (for same-tab updates)
    const handleCampaignUpdate = () => {
      const updatedData = getCampaignData();
      setCampaignData(updatedData);
      dataRef.current = updatedData;
    };
    
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('campaignDataUpdated', handleCampaignUpdate);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('campaignDataUpdated', handleCampaignUpdate);
    };
  }, []);

  if (!campaignData) {
    return <div className="loading">Loading...</div>;
  }

  // Format date for display
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  };

  const collegeName = collegeInfo?.name || 'St. Thomas College';
  const programLabel = collegeInfo?.programLabel || null;
  const mainTitle = programLabel || 'Spoken English Campaign';

  let subtitleText = 'Enhance Your Communication Skills';
  // Remove subtitle for College Day and Arts Day
  if (programLabel === 'College Day' || programLabel === 'Arts Day') {
    subtitleText = '';
  }

  // About section text switches based on program
  let aboutText =
    'Join us for a focused English enrichment programme designed to build confidence, fluency, and real-world communication skills through interactive activities and practical sessions.';

  if (programLabel === 'College Day') {
    aboutText =
      'Celebrate College Day with a vibrant mix of cultural programs, student performances, award ceremonies, and special addresses that highlight the achievements and spirit of your institution.';
  } else if (programLabel === 'Arts Day') {
    aboutText =
      'Experience Arts Day with colourful performances, creative exhibitions, music, dance, drama, and other cultural events that showcase the artistic talents of your students and staff.';
  }

  return (
    <div className="home-container">
      <div className="hero-section">
        <div className="college-badge">
          <h2>{collegeName}</h2>
        </div>
        <h1 className="main-title">{mainTitle}</h1>
        {subtitleText && (
          <p className="subtitle">
            {subtitleText}
          </p>
        )}
      </div>

      <div className="event-details">
        <div className="details-card">
          <div className="detail-item">
            <div className="detail-icon">📍</div>
            <div className="detail-content">
              <h3>Venue</h3>
              <p>{campaignData.place}</p>
            </div>
          </div>

          <div className="detail-item">
            <div className="detail-icon">📅</div>
            <div className="detail-content">
              <h3>Date</h3>
              <p>{formatDate(campaignData.date)}</p>
            </div>
          </div>

          <div className="detail-item">
            <div className="detail-icon">🕐</div>
            <div className="detail-content">
              <h3>Time</h3>
              <p>{campaignData.time}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="info-section">
        <h2>
          {programLabel === 'College Day'
            ? 'About College Day'
            : programLabel === 'Arts Day'
              ? 'Celebrate. Perform. Shine.'
              : 'About the Campaign'}
        </h2>
        <p>{aboutText}</p>
      </div>

      <div className="cta-section">
        <button className="register-btn" onClick={() => setIsRegistrationOpen(true)}>
          Register Now
        </button>
        <div className="login-links">
          <Link to="/admin/login" className="admin-link">Admin Login</Link>
          <span className="link-separator">|</span>
          <Link to="/staff/login" className="staff-link">Staff Login</Link>
        </div>
      </div>

      <RegistrationForm
        isOpen={isRegistrationOpen}
        onClose={() => setIsRegistrationOpen(false)}
        onSubmit={(data) => {
          console.log('Registration submitted:', data);
        }}
      />

      <footer className="footer">
        <p>&copy; 2024 St. Thomas College. All rights reserved.</p>
      </footer>
    </div>
  );
}

export default Home;

