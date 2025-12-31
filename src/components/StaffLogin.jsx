import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../utils/auth';
import { getCollegeSession } from '../utils/collegeAuth';
import './StaffLogin.css';

function StaffLogin() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [collegeName, setCollegeName] = useState('St. Thomas College');

  useEffect(() => {
    const session = getCollegeSession();
    if (session && session.name) {
      setCollegeName(session.name);
    }
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    setError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    if (!formData.username || !formData.password) {
      setError('Please enter both username and password');
      setIsLoading(false);
      return;
    }

    // Simulate a small delay for better UX
    setTimeout(() => {
      const success = login(formData.username, formData.password, 'staff');
      
      if (success) {
        navigate('/staff');
      } else {
        setError('Invalid username or password');
        setIsLoading(false);
      }
    }, 300);
  };

  const handleBack = () => {
    navigate('/college/admin');
  };

  return (
    <div className="login-container staff-login">
      <div className="login-card">
        <div className="login-header">
          <h1>Staff Login</h1>
          <p className="login-subtitle">{collegeName}</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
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
              placeholder="Enter staff username"
              required
              autoComplete="username"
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
              placeholder="Enter password"
              required
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          <div className="form-actions">
            <button type="submit" className="login-btn" disabled={isLoading}>
              {isLoading ? 'Logging in...' : 'Login'}
            </button>
            <button type="button" onClick={handleBack} className="back-btn">
              Back to Home
            </button>
          </div>
        </form>

        <div className="login-info">
          <p>Default credentials:</p>
          <p><strong>Username:</strong> staff</p>
          <p><strong>Password:</strong> staff123</p>
        </div>
      </div>
    </div>
  );
}

export default StaffLogin;

