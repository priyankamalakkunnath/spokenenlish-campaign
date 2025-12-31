import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { logout, isSuperAdmin } from '../utils/auth';
import { getColleges, createCollege, updateCollege, deleteCollege } from '../utils/colleges';
import './SuperAdmin.css';

function SuperAdmin() {
  const navigate = useNavigate();
  const [colleges, setColleges] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingColleges, setIsLoadingColleges] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [activeTab, setActiveTab] = useState('colleges'); // 'colleges' or 'create'
  const [editingCollege, setEditingCollege] = useState(null);
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    website: '',
    username: '',
    password: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadColleges = useCallback(async () => {
    setIsLoadingColleges(true);
    setError('');
    
    const result = await getColleges();
    
    if (result.success) {
      setColleges(result.colleges || []);
      setError('');
    } else {
      setError(result.error || 'Failed to load colleges');
      setColleges([]);
    }
    
    setIsLoadingColleges(false);
  }, []);

  useEffect(() => {
    // Check if user is authenticated as super admin
    if (!isSuperAdmin()) {
      navigate('/superadmin/login');
      return;
    }

    loadColleges();
    setIsLoading(false);
  }, [navigate, loadColleges]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    setError('');
    setSuccessMessage('');
  };

  const resetForm = () => {
    setFormData({
      name: '',
      phone: '',
      email: '',
      website: '',
      username: '',
      password: ''
    });
    setEditingCollege(null);
    setError('');
    setSuccessMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Validation
    if (!formData.name) {
      setError('College name is required');
      return;
    }

    if (!editingCollege) {
      if (!formData.username) {
        setError('Username is required for new colleges');
        return;
      }
      if (!formData.password) {
        setError('Password is required for new colleges');
        return;
      }
    }

    setIsSubmitting(true);
    setError('');
    setSuccessMessage('');

    try {
      let result;
      
      if (editingCollege) {
        // Update existing college
        result = await updateCollege(editingCollege.id, formData);
      } else {
        // Create new college
        result = await createCollege(formData);
      }

      if (result.success) {
        setSuccessMessage(result.message || (editingCollege ? 'College updated successfully!' : 'College created successfully!'));

        // Store college credentials locally for login purposes
        if (result.college) {
          try {
            const colleges = JSON.parse(localStorage.getItem('colleges') || '[]');
            const collegeToStore = {
              id: result.college.id,
              name: result.college.collagename || result.college.name,
              collagename: result.college.collagename,
              username: result.college.username || formData.username,
              password: formData.password, // Store password for login
              phone: result.college.phone || formData.phone,
              email: result.college.email || formData.email
            };

            if (editingCollege) {
              // Update existing college in localStorage
              const index = colleges.findIndex(c => c.id === result.college.id);
              if (index !== -1) {
                colleges[index] = { ...colleges[index], ...collegeToStore };
              } else {
                colleges.push(collegeToStore);
              }
            } else {
              // Add new college to localStorage
              colleges.push(collegeToStore);
            }
            localStorage.setItem('colleges', JSON.stringify(colleges));
          } catch (err) {
            console.warn('Unable to save college credentials locally:', err);
          }
        }

        resetForm();
        await loadColleges();
        setActiveTab('colleges');
        
        // Clear success message after 5 seconds
        setTimeout(() => {
          setSuccessMessage('');
        }, 5000);
      } else {
        setError(result.error || 'Failed to save college');
      }
    } catch (err) {
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (college) => {
    setEditingCollege(college);
    setFormData({
      name: college.name || '',
      phone: college.phone || '',
      email: college.email || '',
      website: college.website || '',
      username: '',
      password: ''
    });
    setActiveTab('create');
    setError('');
    setSuccessMessage('');
  };

  const handleDelete = async (collegeId, collegeName) => {
    if (!window.confirm(`Are you sure you want to delete "${collegeName}"? This action cannot be undone.`)) {
      return;
    }

    setError('');
    const result = await deleteCollege(collegeId);

    if (result.success) {
      setSuccessMessage(result.message || 'College deleted successfully!');
      await loadColleges();
      setTimeout(() => {
        setSuccessMessage('');
      }, 5000);
    } else {
      setError(result.error || 'Failed to delete college');
    }
  };

  const handleCancel = () => {
    resetForm();
    setActiveTab('colleges');
  };

  const handleLogout = () => {
    logout();
    navigate('/superadmin/login');
  };

  if (isLoading) {
    return <div className="superadmin-loading">Loading...</div>;
  }

  return (
    <div className="superadmin-container">
      <div className="superadmin-card">
        <div className="superadmin-header">
          <div>
            <h1>Super Admin Dashboard</h1>
            <p className="superadmin-subtitle">Manage Colleges & Institutions</p>
          </div>
          <button onClick={handleLogout} className="logout-btn">
            Logout
          </button>
        </div>

        <div className="superadmin-tabs">
          <button 
            className={`tab-btn ${activeTab === 'colleges' ? 'active' : ''}`}
            onClick={async () => {
              setActiveTab('colleges');
              resetForm();
              await loadColleges();
            }}
          >
            All Colleges ({colleges.length})
          </button>
          <button 
            className={`tab-btn ${activeTab === 'create' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('create');
              resetForm();
            }}
          >
            {editingCollege ? 'Edit College' : 'Create New College'}
          </button>
        </div>

        {successMessage && (
          <div className="message success">
            {successMessage}
          </div>
        )}

        {error && (
          <div className="message error">
            {error}
          </div>
        )}

        {activeTab === 'create' && (
          <form onSubmit={handleSubmit} className="college-form">
            <div className="form-section">
              <h3 className="section-title">Basic Information</h3>
              <div className="form-group">
                <label htmlFor="name">
                  <span className="label-icon">🏫</span>
                  College Name <span className="required">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Enter college name"
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="form-section">
              <h3 className="section-title">Login Credentials</h3>
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="username">
                    <span className="label-icon">👤</span>
                    Username
                  </label>
                  <input
                    type="text"
                    id="username"
                    name="username"
                    value={formData.username}
                    onChange={handleChange}
                    placeholder="Enter unique username for this college"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="password">
                    <span className="label-icon">🔒</span>
                    Password
                  </label>
                  <input
                    type="password"
                    id="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder={editingCollege ? 'Leave blank to keep current password' : 'Enter password'}
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            </div>

            <div className="form-section">
              <h3 className="section-title">Contact Information</h3>
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="phone">
                    <span className="label-icon">📱</span>
                    Phone
                  </label>
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="Enter phone number"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="email">
                    <span className="label-icon">📧</span>
                    Email
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="Enter email address"
                    disabled={isSubmitting}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="website">
                    <span className="label-icon">🌐</span>
                    Website
                  </label>
                  <input
                    type="url"
                    id="website"
                    name="website"
                    value={formData.website}
                    onChange={handleChange}
                    placeholder="https://example.com"
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            </div>

            <div className="form-actions">
              <button 
                type="submit" 
                className="save-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? '⏳ Saving...' : editingCollege ? '💾 Update College' : '✨ Create College'}
              </button>
              <button 
                type="button" 
                onClick={handleCancel} 
                className="cancel-btn"
                disabled={isSubmitting}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {activeTab === 'colleges' && (
          <div className="colleges-section">
            <div className="colleges-header">
              <h3>All Colleges</h3>
              <button 
                onClick={loadColleges} 
                className="refresh-btn" 
                disabled={isLoadingColleges}
              >
                {isLoadingColleges ? '🔄 Loading...' : '🔄 Refresh'}
              </button>
            </div>

            {isLoadingColleges ? (
              <div className="loading-colleges">
                <div className="loading-spinner"></div>
                <p>Loading colleges...</p>
              </div>
            ) : colleges.length === 0 ? (
              <div className="no-colleges">
                <p>No colleges found.</p>
                <p className="hint">Click "Create New College" to add your first college.</p>
              </div>
            ) : (
              <div className="colleges-list">
                {colleges.map((college) => (
                  <div key={college.id} className="college-card">
                    <div className="college-info">
                      <div className="college-header-info">
                        <h4 className="college-name">{college.name}</h4>
                      </div>
                      
                      {college.phone && (
                        <div className="college-field">
                          <span className="field-label">📱 Phone:</span>
                          <span className="field-value">{college.phone}</span>
                        </div>
                      )}

                      {college.email && (
                        <div className="college-field">
                          <span className="field-label">📧 Email:</span>
                          <span className="field-value">{college.email}</span>
                        </div>
                      )}

                      {college.website && (
                        <div className="college-field">
                          <span className="field-label">🌐 Website:</span>
                          <span className="field-value">{college.website}</span>
                        </div>
                      )}

                      <div className="college-field">
                        <span className="field-label">👤 Login Username:</span>
                        <span className="field-value">Set when creating college</span>
                      </div>
                    </div>
                    <div className="college-actions">
                      <button 
                        className="edit-btn"
                        onClick={() => handleEdit(college)}
                        title="Edit college"
                      >
                        ✏️ Edit
                      </button>
                      <button 
                        className="delete-btn"
                        onClick={() => handleDelete(college.id, college.name)}
                        title="Delete college"
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default SuperAdmin;

