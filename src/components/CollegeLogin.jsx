import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { isCollegeAuthenticated, setCollegeSessionFromApi } from '../utils/collegeAuth';
import './AdminLogin.css';

function CollegeLogin() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    captchaAnswer: ''
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [captchaQuestion, setCaptchaQuestion] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState(0);

  // Generate CAPTCHA on component mount
  useEffect(() => {
    generateCaptcha();
  }, []);

  const generateCaptcha = () => {
    const num1 = Math.floor(Math.random() * 10) + 1;
    const num2 = Math.floor(Math.random() * 10) + 1;
    const operators = ['+', '-', '*'];
    const operator = operators[Math.floor(Math.random() * operators.length)];
    
    let answer;
    let question;
    
    switch(operator) {
      case '+':
        answer = num1 + num2;
        question = `${num1} + ${num2} = ?`;
        break;
      case '-':
        // Ensure positive result
        const larger = Math.max(num1, num2);
        const smaller = Math.min(num1, num2);
        answer = larger - smaller;
        question = `${larger} - ${smaller} = ?`;
        break;
      case '*':
        answer = num1 * num2;
        question = `${num1} × ${num2} = ?`;
        break;
      default:
        answer = num1 + num2;
        question = `${num1} + ${num2} = ?`;
    }
    
    setCaptchaQuestion(question);
    setCaptchaAnswer(answer);
    setFormData(prev => ({ ...prev, captchaAnswer: '' }));
  };

  // If already logged in as college, go directly to program selection
  if (isCollegeAuthenticated()) {
    navigate('/college/program');
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    if (!formData.username || !formData.password) {
      setError('Please enter both username and password');
      setIsLoading(false);
      return;
    }

    // Validate CAPTCHA
    const userAnswer = parseInt(formData.captchaAnswer, 10);
    if (isNaN(userAnswer) || userAnswer !== captchaAnswer) {
      setError('Invalid CAPTCHA answer. Please try again.');
      setIsLoading(false);
      generateCaptcha(); // Generate new CAPTCHA on wrong answer
      return;
    }

    try {
      const response = await fetch('http://127.0.0.1:8000/api/college/login/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: formData.username,
          password: formData.password
        })
      });

      if (response.ok) {
        const data = await response.json();
        const college = data.college || data;
        setCollegeSessionFromApi(college);
        navigate('/college/program');
      } else {
        let msg = 'Login failed. Please check username and password.';
        try {
          const errData = await response.json();
          msg = errData.message || errData.error || msg;
        } catch {
          // ignore parse error, keep default message
        }
        setError(msg);
        setIsLoading(false);
        generateCaptcha(); // Generate new CAPTCHA on failed login
      }
    } catch (err) {
      setError('Unable to connect to server. Please make sure the backend is running.');
      setIsLoading(false);
      generateCaptcha(); // Generate new CAPTCHA on error
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <h1>College Login</h1>
          <p className="login-subtitle">Select Program & Join the Campaign</p>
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
              placeholder="Enter college username"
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

          <div className="form-group">
            <label htmlFor="captchaAnswer">
              <span className="label-icon">🔢</span>
              CAPTCHA
            </label>
            <div className="captcha-container">
              <div className="captcha-question">{captchaQuestion}</div>
              <button 
                type="button" 
                onClick={generateCaptcha} 
                className="refresh-captcha-btn"
                title="Refresh CAPTCHA"
              >
                🔄
              </button>
            </div>
            <input
              type="text"
              id="captchaAnswer"
              name="captchaAnswer"
              value={formData.captchaAnswer}
              onChange={handleChange}
              placeholder="Enter answer"
              required
              autoComplete="off"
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
          </div>
        </form>

        <div className="login-info">
          <p>Ask Super Admin to create a college and share your username & password.</p>
        </div>
      </div>
    </div>
  );
}

export default CollegeLogin;


