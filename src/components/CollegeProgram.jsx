import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isCollegeAuthenticated, getCollegeSession, collegeLogout } from '../utils/collegeAuth';
import { getCampaignData } from '../utils/campaignData';
import './CollegeProgram.css';

function CollegeProgram() {
  const navigate = useNavigate();
  const [college, setCollege] = useState(null);
  const [selectedProgram, setSelectedProgram] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const programs = [
    { id: 'college_day', name: 'College Day', description: 'Celebrate your college with various activities and events.' },
    { id: 'arts_day', name: 'Arts Day', description: 'Showcase artistic talents and creative expressions.' },
    { id: 'english_day', name: 'English Day', description: 'Focus on English language learning and communication skills.' }
  ];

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

    // Load previously selected program if any
    const saved = localStorage.getItem(`collegeSelectedProgram_${session.id}`);
    if (saved) {
      setSelectedProgram(saved);
    }
  }, [navigate]);

  const handleSelect = (programId) => {
    setSelectedProgram(programId);
  };

  const handleConfirm = async () => {
    if (!selectedProgram || !college) return;
    
    setIsSaving(true);
    setError('');
    setSuccessMessage('');

    try {
      // Get campaign date to use for the selected program
      const campaignData = getCampaignData();
      const baseDate = new Date(campaignData.date || '2024-12-15');
      
      // Format date as YYYY-MM-DD
      const formatDate = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      // Calculate dates for all three programs
      // Use the campaign date for the selected program
      // Add offsets for the other programs (e.g., +2 days, +5 days)
      const selectedDate = formatDate(baseDate);
      const date2 = formatDate(new Date(baseDate.getTime() + 2 * 24 * 60 * 60 * 1000)); // +2 days
      const date3 = formatDate(new Date(baseDate.getTime() + 5 * 24 * 60 * 60 * 1000)); // +5 days

      // Build request body based on selected program
      let requestBody = {};
      
      if (selectedProgram === 'college_day') {
        requestBody = {
          collageday: selectedDate,
          arts_day: date2,
          english_day: date3
        };
      } else if (selectedProgram === 'arts_day') {
        requestBody = {
          collageday: date2,
          arts_day: selectedDate,
          english_day: date3
        };
      } else if (selectedProgram === 'english_day') {
        requestBody = {
          collageday: date2,
          arts_day: date3,
          english_day: selectedDate
        };
      }

      // Make API call to save program selection
      const response = await fetch('http://127.0.0.1:8000/api/program/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      if (response.ok) {
        const data = await response.json();
        setSuccessMessage(data.message || 'Program selected successfully!');

        // Save selection locally
        localStorage.setItem(`collegeSelectedProgram_${college.id}`, selectedProgram);

        // Navigate to college admin page after a short delay
        setTimeout(() => {
          setIsSaving(false);
          navigate('/college/admin');
        }, 1500);
      } else {
        const errorData = await response.json().catch(() => ({}));
        const errorMsg = errorData.message || errorData.error || 'Failed to save program selection';
        setError(errorMsg);
        setIsSaving(false);
      }
    } catch (err) {
      // If API fails, still save locally and show warning
      console.warn('API call failed, saving locally:', err);
      localStorage.setItem(`collegeSelectedProgram_${college.id}`, selectedProgram);
      setSuccessMessage('Program selected successfully! (Saved locally - API unavailable)');
      
      setTimeout(() => {
        setIsSaving(false);
        navigate('/college/admin');
      }, 1500);
    }
  };

  const handleLogout = () => {
    collegeLogout();
    navigate('/');
  };

  if (!college) {
    return null;
  }

  return (
    <div className="college-program-container">
      <div className="college-program-card">
        <div className="college-program-header">
          <div>
            <h1>Select Program</h1>
            <p className="college-program-subtitle">{college.name || 'College'}</p>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>

        <p className="college-program-intro">
          Choose which program your college is participating in. After you confirm, you will see the campaign details page.
        </p>

        <div className="program-grid">
          {programs.map(program => (
            <button
              key={program.id}
              type="button"
              className={`program-option ${selectedProgram === program.id ? 'selected' : ''}`}
              onClick={() => handleSelect(program.id)}
            >
              <h3>{program.name}</h3>
              <p>{program.description}</p>
            </button>
          ))}
        </div>

        {error && (
          <div className="error-message" style={{ marginTop: '1rem', padding: '0.75rem', backgroundColor: '#fee', color: '#c33', borderRadius: '4px' }}>
            {error}
          </div>
        )}

        {successMessage && (
          <div className="success-message" style={{ marginTop: '1rem', padding: '0.75rem', backgroundColor: '#efe', color: '#3c3', borderRadius: '4px' }}>
            {successMessage}
          </div>
        )}

        <div className="program-actions">
          <button
            type="button"
            className="save-btn"
            disabled={!selectedProgram || isSaving}
            onClick={handleConfirm}
          >
            {isSaving ? 'Saving...' : 'Confirm Program'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CollegeProgram;


