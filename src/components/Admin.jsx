import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCampaignData, updateCampaignData } from '../utils/campaignData';
import { logout, isAdmin } from '../utils/auth';
import { getRegistrations, deleteRegistration, updateRegistration } from '../utils/registrations';
import { getCollegeSession } from '../utils/collegeAuth';
import { getVerificationSettings, saveVerificationSettings } from '../utils/verificationSettings';
import './Admin.css';

function Admin() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    place: '',
    date: '',
    time: '',
    registration_start: '',
    registration_end: ''
  });
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [campaignId, setCampaignId] = useState(10); // Default campaign ID
  const [registrations, setRegistrations] = useState([]);
  const [attendances, setAttendances] = useState([]);
  const [currentCollege, setCurrentCollege] = useState(null);
  const [totalAttendances, setTotalAttendances] = useState(0);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState('');
  const [activeTab, setActiveTab] = useState('campaign'); // 'campaign', 'registrations', 'attendance', 'certificates', or 'settings'
  const [excludedStudents, setExcludedStudents] = useState(new Set());
  const [selectedStudents, setSelectedStudents] = useState(new Set());
  const [isSendingCertificates, setIsSendingCertificates] = useState(false);
  const [certificateMessage, setCertificateMessage] = useState('');
  const [isLoadingCertificates, setIsLoadingCertificates] = useState(false);
  const [certificateError, setCertificateError] = useState('');
  const [editingCertificate, setEditingCertificate] = useState(null);
  const [editingCertificateToken, setEditingCertificateToken] = useState(null);
  const [isSavingCertificate, setIsSavingCertificate] = useState(false);
  const [editFormData, setEditFormData] = useState({
    name: '',
    email: '',
    phone: '',
    attendedDate: '',
    attendanceId: null
  });
  const [verificationSettings, setVerificationSettings] = useState({
    registrationMode: 'qr',
    attendanceMode: 'qr'
  });
  const [modeMessage, setModeMessage] = useState('');
  const [isSavingMode, setIsSavingMode] = useState(false);

  const loadRegistrations = useCallback(() => {
    const allRegs = getRegistrations();
    
    // Get college info to filter registrations
    // Check if there's a college session (college logged in before admin)
    const collegeSession = getCollegeSession();
    let filterCollegeId = null;
    let filterCollegeName = 'St. Thomas College'; // Default
    
    if (collegeSession && collegeSession.id) {
      filterCollegeId = collegeSession.id;
      filterCollegeName = collegeSession.name || filterCollegeName;
      // Load verification settings for this college and keep registration/attendance in sync
      const settings = getVerificationSettings(collegeSession.id);
      const mode = settings.registrationMode || settings.attendanceMode || 'qr';
      const unified = { registrationMode: mode, attendanceMode: mode };
      setVerificationSettings(unified);
      saveVerificationSettings(collegeSession.id, unified);
    } else {
      // If no college session, default to St. Thomas College
      // Try to find St. Thomas College by name
      const stThomasRegs = allRegs.filter(reg => 
        reg.college_name === 'St. Thomas College' || 
        reg.college_name === 'stthomas' ||
        !reg.college_id // Legacy registrations without college_id default to St. Thomas
      );
      if (stThomasRegs.length > 0) {
        filterCollegeName = 'St. Thomas College';
      }
      // Load default verification settings when no specific college
      const settings = getVerificationSettings(null);
      const mode = settings.registrationMode || settings.attendanceMode || 'qr';
      const unified = { registrationMode: mode, attendanceMode: mode };
      setVerificationSettings(unified);
      saveVerificationSettings(null, unified);
    }
    
    // Filter registrations by college
    let filteredRegs = allRegs;
    if (filterCollegeId) {
      // Filter by college_id if available
      filteredRegs = allRegs.filter(reg => 
        reg.college_id === filterCollegeId || 
        reg.college_id?.toString() === filterCollegeId.toString()
      );
      setCurrentCollege({ id: filterCollegeId, name: filterCollegeName });
    } else {
      // Filter by college name (for St. Thomas College or legacy registrations)
      filteredRegs = allRegs.filter(reg => 
        reg.college_name === filterCollegeName ||
        !reg.college_id // Include legacy registrations without college_id
      );
      setCurrentCollege({ id: null, name: filterCollegeName });
    }
    
    // Sort by registration date (newest first)
    filteredRegs.sort((a, b) => new Date(b.registeredAt) - new Date(a.registeredAt));
    setRegistrations(filteredRegs);
  }, []);

  const loadAttendances = useCallback(async () => {
    setIsLoadingAttendance(true);
    setAttendanceError('');
    try {
      const response = await fetch('http://127.0.0.1:8000/api/attendance/', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (response.ok) {
        const data = await response.json();
        const allAttendances = data.attendances || [];
        
        // Get college filter (same logic as registrations)
        const collegeSession = getCollegeSession();
        let filterCollegeId = null;
        let filterCollegeName = 'St. Thomas College'; // Default
        
        if (collegeSession && collegeSession.id) {
          filterCollegeId = collegeSession.id;
          filterCollegeName = collegeSession.name || filterCollegeName;
        }
        
        // Get all registrations to match with attendance
        const allRegs = getRegistrations();
        
        // Filter registrations by college
        let filteredRegs = allRegs;
        if (filterCollegeId) {
          filteredRegs = allRegs.filter(reg => 
            reg.college_id === filterCollegeId || 
            reg.college_id?.toString() === filterCollegeId.toString()
          );
        } else {
          filteredRegs = allRegs.filter(reg => 
            reg.college_name === filterCollegeName ||
            !reg.college_id // Include legacy registrations without college_id
          );
        }
        
        // Create sets of registration IDs and emails for quick lookup
        const collegeRegistrationIds = new Set(
          filteredRegs.map(reg => reg.id?.toString()).filter(Boolean)
        );
        const collegeRegistrationEmails = new Set(
          filteredRegs.map(reg => reg.email?.toLowerCase()).filter(Boolean)
        );
        
        // Filter attendance records to only include those matching college registrations
        // This ensures that students who registered via face scan and marked attendance via face recognition
        // will have their attendance records properly linked and displayed
        const filteredAttendances = allAttendances.filter(att => {
          // Handle different possible field names and types for registration_id
          const attRegId = att.registration_id?.toString() || 
                          att.registration?.toString() || 
                          (att.registration_id !== null && att.registration_id !== undefined ? String(att.registration_id) : '') ||
                          '';
          const attEmail = att.registration_email?.toLowerCase() || 
                         att.email?.toLowerCase() || 
                         '';
          
          // Match by registration ID (exact match after converting to string)
          if (attRegId && collegeRegistrationIds.has(attRegId)) {
            return true;
          }
          
          // Match by email (case-insensitive)
          if (attEmail && collegeRegistrationEmails.has(attEmail)) {
            return true;
          }
          
          return false;
        });
        
        setAttendances(filteredAttendances);
        setTotalAttendances(filteredAttendances.length);
        setAttendanceError(''); // Clear any previous errors
      } else {
        try {
          const errorData = await response.json();
          setAttendanceError(errorData.message || 'Failed to load attendance data');
        } catch (parseErr) {
          setAttendanceError(`Server error: ${response.status} ${response.statusText}`);
        }
        setAttendances([]);
        setTotalAttendances(0);
      }
    } catch (err) {
      // Handle different types of errors
      const errorMessage = err.message || String(err);
      
      if (errorMessage.includes('Failed to fetch') || 
          errorMessage.includes('ERR_CONNECTION_REFUSED') ||
          errorMessage.includes('NetworkError') ||
          errorMessage.includes('Network request failed')) {
        setAttendanceError('Server is not running. Please start the backend server at http://127.0.0.1:8000');
      } else if (errorMessage.includes('timeout') || errorMessage.includes('TIMEOUT')) {
        setAttendanceError('Request timed out. Please check your connection and try again.');
      } else {
        setAttendanceError('Failed to connect to server. Please check if the backend server is running.');
      }
      
      setAttendances([]);
      setTotalAttendances(0);
      
      // Only log unexpected errors, not connection refused
      if (!errorMessage.includes('ERR_CONNECTION_REFUSED') && !errorMessage.includes('Failed to fetch')) {
        console.warn('Error loading attendance:', err);
      }
    } finally {
      setIsLoadingAttendance(false);
    }
  }, []);

  useEffect(() => {
    // Check if user is authenticated as admin
    if (!isAdmin()) {
      navigate('/admin/login');
      return;
    }

    const data = getCampaignData();
    // Load campaign ID if available
    if (data.id) {
      setCampaignId(data.id);
    }
    // Convert ISO dates to datetime-local format for inputs
    const formattedData = { ...data };
    if (data.registration_start) {
      try {
        const date = new Date(data.registration_start);
        formattedData.registration_start = date.toISOString().slice(0, 16); // Convert to datetime-local format
      } catch (e) {
        formattedData.registration_start = '';
      }
    } else {
      formattedData.registration_start = '';
    }
    if (data.registration_end) {
      try {
        const date = new Date(data.registration_end);
        formattedData.registration_end = date.toISOString().slice(0, 16); // Convert to datetime-local format
      } catch (e) {
        formattedData.registration_end = '';
      }
    } else {
      formattedData.registration_end = '';
    }
    setFormData(formattedData);
    loadRegistrations();
    // Load excluded students from localStorage
    const savedExcluded = localStorage.getItem('excludedStudents');
    if (savedExcluded) {
      try {
        setExcludedStudents(new Set(JSON.parse(savedExcluded)));
      } catch (e) {
        console.warn('Error loading excluded students:', e);
      }
    }
    // Don't auto-load attendance on mount to avoid errors if server is down
    // User can click the Attendance tab to load it
    setIsLoading(false);

    // Listen for new registrations
    const handleStorageChange = () => {
      loadRegistrations();
    };

    const handleNewRegistration = () => {
      loadRegistrations();
    };
    
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('newRegistration', handleNewRegistration);
    
    // Check for new registrations periodically
    const interval = setInterval(() => {
      loadRegistrations();
    }, 2000);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('newRegistration', handleNewRegistration);
      clearInterval(interval);
    };
  }, [navigate, loadRegistrations, loadAttendances]);

  const handleDeleteRegistration = (id) => {
    if (window.confirm('Are you sure you want to delete this registration?')) {
      deleteRegistration(id);
      loadRegistrations();
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    setMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.place || !formData.date || !formData.time) {
      setMessage('Please fill in all fields');
      return;
    }

    // Validate registration dates are provided
    if (!formData.registration_start || !formData.registration_end) {
      setMessage('Please fill in both Registration Start and End dates');
      return;
    }

    // Convert registration dates to ISO format
    let registrationStartISO = '';
    let registrationEndISO = '';
    
    try {
      // Convert date and time to ISO format
      const startDate = new Date(formData.registration_start);
      if (isNaN(startDate.getTime())) {
        setMessage('Invalid registration start date');
        return;
      }
      registrationStartISO = startDate.toISOString();
    } catch (err) {
      setMessage('Invalid registration start date format');
      return;
    }

    try {
      const endDate = new Date(formData.registration_end);
      if (isNaN(endDate.getTime())) {
        setMessage('Invalid registration end date');
        return;
      }
      registrationEndISO = endDate.toISOString();
    } catch (err) {
      setMessage('Invalid registration end date format');
      return;
    }

    // Prepare API request body
    const apiBody = {
      name: "Spring 2025 Registration",
      registration_start: registrationStartISO,
      registration_end: registrationEndISO
    };

    // Save to localStorage first
    const localData = {
      ...formData,
      registration_start: registrationStartISO,
      registration_end: registrationEndISO
    };
    updateCampaignData(localData);

    // Make PUT request to API
    setMessage('Saving campaign details...');
    try {
      const response = await fetch(`http://127.0.0.1:8000/api/campaign/${campaignId}/update/`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(apiBody)
      });

      if (response.ok) {
        const data = await response.json();
        // Update local storage with API response
        if (data.campaign) {
          const updatedLocalData = {
            ...localData,
            ...data.campaign
          };
          updateCampaignData(updatedLocalData);
          // Update campaign ID if needed
          if (data.campaign.id) {
            setCampaignId(data.campaign.id);
          }
        }
        setMessage(data.message || 'Campaign details updated successfully!');
      } else {
        const errorData = await response.json().catch(() => ({}));
        setMessage(errorData.message || errorData.error || 'Failed to update campaign. Data saved locally only.');
      }
    } catch (err) {
      setMessage('Campaign details saved locally. Failed to sync with server.');
      console.error('Error updating campaign:', err);
    }
    
    // Clear message after 3 seconds
    setTimeout(() => {
      setMessage('');
    }, 3000);
  };

  const handleBack = () => {
    navigate('/college/admin');
  };

  const handleRecognitionModeChange = async (value) => {
    // Update local state and localStorage immediately for responsive UI
    const collegeSession = getCollegeSession();
    const collegeId = collegeSession?.id || null;
    const next = { registrationMode: value, attendanceMode: value };
    setVerificationSettings(next);
    saveVerificationSettings(collegeId, next);

    // Sync with backend mode-settings API
    setIsSavingMode(true);
    setModeMessage('');
    try {
      const response = await fetch('http://127.0.0.1:8000/api/mode-settings/', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          registration_mode: value,
          attendance_mode: value,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const serverRegistrationMode = data.registration_mode || value;
        const serverAttendanceMode = data.attendance_mode || value;
        const unified = {
          registrationMode: serverRegistrationMode,
          attendanceMode: serverAttendanceMode,
        };
        setVerificationSettings(unified);
        saveVerificationSettings(collegeId, unified);
        setModeMessage(data.message || 'Modes updated successfully');
      } else {
        let errorMessage = 'Failed to update recognition mode on server';
        try {
          const errData = await response.json();
          errorMessage = errData.message || errData.error || errorMessage;
        } catch {
          errorMessage = `Server error: ${response.status} ${response.statusText}`;
        }
        setModeMessage(errorMessage);
      }
    } catch (err) {
      const msg = err.message || String(err);
      if (
        msg.includes('Failed to fetch') ||
        msg.includes('ERR_CONNECTION_REFUSED') ||
        msg.includes('NetworkError') ||
        msg.includes('Network request failed')
      ) {
        setModeMessage('Mode saved locally. Could not reach server at http://127.0.0.1:8000/api/mode-settings/.');
      } else {
        setModeMessage(`Error updating mode: ${msg}`);
      }
    } finally {
      setIsSavingMode(false);
      // Auto-clear message after a short delay
      setTimeout(() => setModeMessage(''), 4000);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  // Certificate management functions
  const toggleStudentExclusion = (studentId) => {
    setExcludedStudents(prev => {
      const newSet = new Set(prev);
      if (newSet.has(studentId)) {
        newSet.delete(studentId);
      } else {
        newSet.add(studentId);
        // Remove from selected if excluded
        setSelectedStudents(prevSelected => {
          const newSelected = new Set(prevSelected);
          newSelected.delete(studentId);
          return newSelected;
        });
      }
      // Save to localStorage
      localStorage.setItem('excludedStudents', JSON.stringify(Array.from(newSet)));
      return newSet;
    });
  };

  const toggleStudentSelection = (studentId) => {
    // Don't allow selecting excluded students
    if (excludedStudents.has(studentId)) {
      return;
    }
    setSelectedStudents(prev => {
      const newSet = new Set(prev);
      if (newSet.has(studentId)) {
        newSet.delete(studentId);
      } else {
        newSet.add(studentId);
      }
      return newSet;
    });
  };

  // Get attended students (students who have attendance records)
  // Note: This already uses filtered registrations and attendances, so college filtering is automatic
  const getAttendedStudents = useCallback(() => {
    if (!attendances || attendances.length === 0) {
      return [];
    }
    
    // Filter registrations to only include those who attended
    // registrations are already filtered by college in loadRegistrations
    return registrations.filter(reg => {
      // Match by registration ID or email (handle both string and number types)
      const regId = reg.id?.toString() || '';
      const regEmail = reg.email?.toLowerCase() || '';
      
      return attendances.some(att => {
        // Handle different possible field names and types for registration_id
        const attRegId = att.registration_id?.toString() || 
                        att.registration?.toString() || 
                        (att.registration_id !== null && att.registration_id !== undefined ? String(att.registration_id) : '') ||
                        '';
        const attEmail = att.registration_email?.toLowerCase() || 
                        att.email?.toLowerCase() || 
                        '';
        
        // Match by registration ID (exact match after converting to string)
        if (regId && attRegId && regId === attRegId) {
          return true;
        }
        
        // Match by email (case-insensitive)
        if (regEmail && attEmail && regEmail === attEmail) {
          return true;
        }
        
        return false;
      });
    });
  }, [registrations, attendances]);

  const selectAllStudents = () => {
    const attendedStudents = getAttendedStudents();
    const allEligible = attendedStudents
      .filter(reg => !excludedStudents.has(reg.id))
      .map(reg => reg.id);
    setSelectedStudents(new Set(allEligible));
  };

  const deselectAllStudents = () => {
    setSelectedStudents(new Set());
  };

  const handleEditCertificate = (registration, attendanceRecord) => {
    if (!registration.token) {
      setCertificateMessage('❌ Cannot edit: Registration token is missing. This registration may need to be re-registered.');
      setTimeout(() => setCertificateMessage(''), 5000);
      return;
    }

    setEditFormData({
      name: registration.name || '',
      email: registration.email || '',
      phone: registration.phone || '',
      attendedDate: attendanceRecord 
        ? (attendanceRecord.date || attendanceRecord.marked_at || '').split('T')[0]
        : '',
      attendanceId: attendanceRecord?.id || null
    });
    setEditingCertificate(registration.id);
    setEditingCertificateToken(registration.token);
  };

  const handleCancelEdit = () => {
    setEditingCertificate(null);
    setEditingCertificateToken(null);
    setIsSavingCertificate(false);
    setEditFormData({
      name: '',
      email: '',
      phone: '',
      attendedDate: '',
      attendanceId: null
    });
  };

  const handleSaveEdit = async () => {
    if (!editingCertificate || !editingCertificateToken) {
      setCertificateMessage('❌ Missing certificate information. Cannot save.');
      setTimeout(() => setCertificateMessage(''), 3000);
      return;
    }

    if (!editFormData.name || !editFormData.email) {
      setCertificateMessage('❌ Name and Email are required fields.');
      setTimeout(() => setCertificateMessage(''), 3000);
      return;
    }

    setIsSavingCertificate(true);
    setCertificateMessage('');

    try {
      // Prepare request body
      const requestBody = {
        name: editFormData.name,
        email: editFormData.email,
        phone: editFormData.phone || '',
        attended_date: editFormData.attendedDate || null
      };

      // Add attendance_id if available
      if (editFormData.attendanceId) {
        requestBody.attendance_id = editFormData.attendanceId;
      }

      // Make API call to update certificate
      const response = await fetch(`http://127.0.0.1:8000/api/edit-certificate/${editingCertificateToken}/`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      if (response.ok) {
        const data = await response.json();
        
        // Update local registration data
        const updated = updateRegistration(editingCertificate, {
          name: data.registration.name,
          email: data.registration.email,
          phone: data.registration.phone,
          token: data.registration.token,
          status: data.registration.status
        });

        if (updated) {
          // Reload registrations and attendances
          loadRegistrations();
          await loadAttendances();
          
          // Show success message with details
          const updatedFields = data.updated_fields || [];
          const fieldsText = updatedFields.length > 0 
            ? ` (Updated: ${updatedFields.join(', ')})` 
            : '';
          setCertificateMessage(`✅ ${data.message || 'Certificate information updated successfully!'}${fieldsText}`);
          setTimeout(() => setCertificateMessage(''), 5000);
          handleCancelEdit();
        } else {
          setCertificateMessage('✅ Certificate updated on server, but local update failed. Please refresh.');
          setTimeout(() => setCertificateMessage(''), 5000);
          handleCancelEdit();
        }
      } else {
        // Handle error response
        let errorMessage = 'Failed to update certificate information';
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || errorData.detail || errorMessage;
          
          // Handle field-specific errors
          if (errorData.errors) {
            const fieldErrors = Object.entries(errorData.errors)
              .map(([field, errors]) => `${field}: ${Array.isArray(errors) ? errors.join(', ') : errors}`)
              .join('; ');
            if (fieldErrors) {
              errorMessage = fieldErrors;
            }
          }
        } catch (parseErr) {
          errorMessage = `Server error: ${response.status} ${response.statusText || 'Bad Request'}`;
        }
        setCertificateMessage(`❌ Error: ${errorMessage}`);
        setTimeout(() => setCertificateMessage(''), 7000);
      }
    } catch (err) {
      // Handle network errors
      const errorMessage = err.message || String(err);
      
      if (errorMessage.includes('Failed to fetch') || 
          errorMessage.includes('ERR_CONNECTION_REFUSED') ||
          errorMessage.includes('NetworkError') ||
          errorMessage.includes('Network request failed')) {
        setCertificateMessage('❌ Server is not running. Please start the backend server at http://127.0.0.1:8000');
        setTimeout(() => setCertificateMessage(''), 7000);
      } else if (errorMessage.includes('timeout') || errorMessage.includes('TIMEOUT')) {
        setCertificateMessage('❌ Request timed out. Please check your connection and try again.');
        setTimeout(() => setCertificateMessage(''), 7000);
      } else {
        setCertificateMessage(`❌ Error: ${errorMessage}. Please check your connection and try again.`);
        setTimeout(() => setCertificateMessage(''), 7000);
      }
      
      // Only log unexpected errors
      if (!errorMessage.includes('ERR_CONNECTION_REFUSED') && !errorMessage.includes('Failed to fetch')) {
        console.error('Error updating certificate:', err);
      }
    } finally {
      setIsSavingCertificate(false);
    }
  };

  const handleEditFormChange = (e) => {
    const { name, value } = e.target;
    setEditFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const sendCertificates = async () => {
    if (selectedStudents.size === 0) {
      setCertificateMessage('Please select at least one student to send certificates.');
      setTimeout(() => setCertificateMessage(''), 3000);
      return;
    }

    setIsSendingCertificates(true);
    setCertificateMessage('');

    try {
      // Only get attended students who are selected
      const attendedStudents = getAttendedStudents();
      const selectedRegistrations = attendedStudents.filter(reg => selectedStudents.has(reg.id));
      
      if (selectedRegistrations.length === 0) {
        setCertificateMessage('No attended students selected. Please select students who have attended.');
        setTimeout(() => setCertificateMessage(''), 3000);
        setIsSendingCertificates(false);
        return;
      }
      
      // API call to send certificates
      const response = await fetch('http://127.0.0.1:8000/api/send-certificates/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          student_ids: Array.from(selectedStudents),
          registrations: selectedRegistrations.map(reg => ({
            id: reg.id,
            name: reg.name,
            email: reg.email,
            phone: reg.phone
          }))
        })
      });

      if (response.ok) {
        const data = await response.json();
        // Handle the API response format
        const sentCount = data.sent_count || 0;
        const failedCount = data.failed_count || 0;
        const totalStudents = data.total_students || selectedStudents.size;
        const message = data.message || `Certificates sent successfully!`;
        
        if (failedCount === 0) {
          setCertificateMessage(`✅ ${message} (${sentCount} sent, ${failedCount} failed)`);
        } else {
          setCertificateMessage(`⚠️ ${message} (${sentCount} sent, ${failedCount} failed)`);
        }
        
        // Clear selection after sending
        setSelectedStudents(new Set());
        setTimeout(() => setCertificateMessage(''), 7000);
      } else {
        // Handle error response
        let errorMessage = 'Failed to send certificates';
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || errorData.detail || errorMessage;
        } catch (parseErr) {
          errorMessage = `Server error: ${response.status} ${response.statusText || 'Bad Request'}`;
        }
        setCertificateMessage(`❌ Error: ${errorMessage}`);
        setTimeout(() => setCertificateMessage(''), 7000);
      }
    } catch (err) {
      // Handle network errors
      const errorMessage = err.message || String(err);
      
      if (errorMessage.includes('Failed to fetch') || 
          errorMessage.includes('ERR_CONNECTION_REFUSED') ||
          errorMessage.includes('NetworkError') ||
          errorMessage.includes('Network request failed')) {
        setCertificateMessage('❌ Server is not running. Please start the backend server at http://127.0.0.1:8000');
        setTimeout(() => setCertificateMessage(''), 7000);
      } else if (errorMessage.includes('timeout') || errorMessage.includes('TIMEOUT')) {
        setCertificateMessage('❌ Request timed out. Please check your connection and try again.');
        setTimeout(() => setCertificateMessage(''), 7000);
      } else {
        setCertificateMessage(`❌ Error: ${errorMessage}. Please check your connection and try again.`);
        setTimeout(() => setCertificateMessage(''), 7000);
      }
      
      // Only log unexpected errors
      if (!errorMessage.includes('ERR_CONNECTION_REFUSED') && !errorMessage.includes('Failed to fetch')) {
        console.error('Error sending certificates:', err);
      }
    } finally {
      setIsSendingCertificates(false);
    }
  };

  if (isLoading) {
    return <div className="admin-loading">Loading...</div>;
  }

  return (
    <div className="admin-container">
      <div className="admin-card">
        <div className="admin-header">
          <div>
            <h1>Admin Panel</h1>
            <p className="admin-subtitle">Manage Campaign & Registrations</p>
          </div>
          <button onClick={handleLogout} className="logout-btn">
            Logout
          </button>
        </div>

        <div className="admin-tabs">
          <button 
            className={`tab-btn ${activeTab === 'campaign' ? 'active' : ''}`}
            onClick={() => setActiveTab('campaign')}
          >
            Campaign Details
          </button>
          <button 
            className={`tab-btn ${activeTab === 'registrations' ? 'active' : ''}`}
            onClick={() => setActiveTab('registrations')}
          >
            Registered Students ({registrations.length})
          </button>
          <button 
            className={`tab-btn ${activeTab === 'attendance' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('attendance');
              loadAttendances();
            }}
          >
            Attendance ({totalAttendances})
          </button>
          <button 
            className={`tab-btn ${activeTab === 'certificates' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('certificates');
              // Load attendances when opening certificates tab
              if (attendances.length === 0) {
                loadAttendances();
              }
            }}
          >
            Certificates ({attendances.length > 0 ? attendances.length - excludedStudents.size : 0})
          </button>
          <button 
            className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            Settings
          </button>
        </div>

        {activeTab === 'campaign' && (
          <>
            <form onSubmit={handleSubmit} className="admin-form">
          <div className="form-group">
            <label htmlFor="place">
              <span className="label-icon">📍</span>
              Venue / Place
            </label>
            <input
              type="text"
              id="place"
              name="place"
              value={formData.place}
              onChange={handleChange}
              placeholder="Enter venue name"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="date">
              <span className="label-icon">📅</span>
              Date
            </label>
            <input
              type="date"
              id="date"
              name="date"
              value={formData.date}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="time">
              <span className="label-icon">🕐</span>
              Time
            </label>
            <input
              type="text"
              id="time"
              name="time"
              value={formData.time}
              onChange={handleChange}
              placeholder="e.g., 10:00 AM"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="registration_start">
              <span className="label-icon">📅</span>
              Registration Start Date & Time
            </label>
            <input
              type="datetime-local"
              id="registration_start"
              name="registration_start"
              value={formData.registration_start || ''}
              onChange={handleChange}
            />
            <small style={{ color: '#ffc0cb', fontSize: '0.85rem', marginTop: '0.25rem', display: 'block' }}>
              When registration opens
            </small>
          </div>

          <div className="form-group">
            <label htmlFor="registration_end">
              <span className="label-icon">📅</span>
              Registration End Date & Time
            </label>
            <input
              type="datetime-local"
              id="registration_end"
              name="registration_end"
              value={formData.registration_end || ''}
              onChange={handleChange}
            />
            <small style={{ color: '#ffc0cb', fontSize: '0.85rem', marginTop: '0.25rem', display: 'block' }}>
              When registration closes
            </small>
          </div>

          {message && (
            <div className={`message ${message.includes('success') ? 'success' : 'error'}`}>
              {message}
            </div>
          )}

          <div className="form-actions">
            <button type="submit" className="save-btn">
              Save Changes
            </button>
            <button type="button" onClick={handleBack} className="back-btn">
              Back to Home
            </button>
          </div>
        </form>

        <div className="preview-section">
          <h3>Preview</h3>
          <div className="preview-card">
            <div className="preview-item">
              <strong>Venue:</strong> {formData.place || 'Not set'}
            </div>
            <div className="preview-item">
              <strong>Event Date:</strong> {formData.date ? new Date(formData.date).toLocaleDateString('en-US', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }) : 'Not set'}
            </div>
            <div className="preview-item">
              <strong>Event Time:</strong> {formData.time || 'Not set'}
            </div>
            <div className="preview-item">
              <strong>Registration Starts:</strong> {formData.registration_start ? (() => {
                try {
                  const date = new Date(formData.registration_start);
                  if (!isNaN(date.getTime())) {
                    return date.toLocaleString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    });
                  }
                } catch (e) {}
                return 'Invalid date';
              })() : 'Not set'}
            </div>
            <div className="preview-item">
              <strong>Registration Ends:</strong> {formData.registration_end ? (() => {
                try {
                  const date = new Date(formData.registration_end);
                  if (!isNaN(date.getTime())) {
                    return date.toLocaleString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    });
                  }
                } catch (e) {}
                return 'Invalid date';
              })() : 'Not set'}
            </div>
          </div>
        </div>
          </>
        )}

        {activeTab === 'settings' && (
          <div className="settings-section">
            <h3>Verification Settings</h3>
            <p className="verification-description">
              Choose one recognition mode for this college. The same mode will be used
              for both registration and attendance.
            </p>
            <div className="verification-options">
              <div className="verification-option">
                <label htmlFor="recognitionMode">
                  Recognition mode
                </label>
                <select
                  id="recognitionMode"
                  value={verificationSettings.registrationMode}
                  onChange={(e) => handleRecognitionModeChange(e.target.value)}
                  disabled={isSavingMode}
                >
                  <option value="qr">QR code based recognition</option>
                  <option value="face">Face recognition</option>
                </select>
              </div>
            </div>
            {modeMessage && (
              <div className="mode-message">
                {modeMessage}
              </div>
            )}
          </div>
        )}

        {activeTab === 'registrations' && (
          <div className="registrations-section">
            <div className="registrations-header">
              <h3>Registered Students</h3>
              {currentCollege && (
                <p className="college-filter-info" style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.5rem' }}>
                  Showing registrations for: <strong>{currentCollege.name}</strong>
                </p>
              )}
              <p className="registrations-count">Total: {registrations.length} registration(s)</p>
            </div>

            {registrations.length === 0 ? (
              <div className="no-registrations">
                <p>No registrations yet.</p>
                <p className="hint">Students will appear here when they register.</p>
              </div>
            ) : (
              <div className="registrations-list">
                {registrations.map((registration) => (
                  <div key={registration.id} className="registration-card">
                    <div className="registration-info">
                      <div className="registration-field">
                        <span className="field-label">👤 Name:</span>
                        <span className="field-value">{registration.name}</span>
                      </div>
                      <div className="registration-field">
                        <span className="field-label">📧 Email:</span>
                        <span className="field-value">{registration.email}</span>
                      </div>
                      <div className="registration-field">
                        <span className="field-label">📱 Phone:</span>
                        <span className="field-value">{registration.phone || 'N/A'}</span>
                      </div>
                      {registration.status && (
                        <div className="registration-field">
                          <span className="field-label">📊 Status:</span>
                          <span className="field-value">{registration.status}</span>
                        </div>
                      )}
                      <div className="registration-field">
                        <span className="field-label">📅 Registered:</span>
                        <span className="field-value">
                          {new Date(registration.registeredAt).toLocaleString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>
                    <button 
                      className="delete-btn"
                      onClick={() => handleDeleteRegistration(registration.id)}
                      title="Delete registration"
                    >
                      🗑️
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'attendance' && (
          <div className="attendance-section">
            <div className="attendance-header">
              <h3>Attendance Records</h3>
              {currentCollege && (
                <p className="college-filter-info" style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.5rem' }}>
                  Showing attendance for: <strong>{currentCollege.name}</strong>
                </p>
              )}
              <div className="attendance-header-actions">
                <p className="attendance-count">Total: {totalAttendances} record(s)</p>
                <button onClick={loadAttendances} className="refresh-btn" disabled={isLoadingAttendance}>
                  {isLoadingAttendance ? '🔄 Loading...' : '🔄 Refresh'}
                </button>
              </div>
            </div>

            {isLoadingAttendance ? (
              <div className="loading-attendance">
                <div className="loading-spinner"></div>
                <p>Loading attendance data...</p>
              </div>
            ) : attendanceError ? (
              <div className="attendance-error">
                <p>⚠️ {attendanceError}</p>
                <p className="attendance-error-hint">
                  Make sure the backend server is running at http://127.0.0.1:8000
                </p>
                <button onClick={loadAttendances} className="retry-btn">
                  Retry
                </button>
              </div>
            ) : attendances.length === 0 && !attendanceError ? (
              <div className="no-attendance">
                <p>No attendance records yet.</p>
                <p className="hint">Attendance will appear here when students are scanned.</p>
              </div>
            ) : (
              <div className="attendances-list">
                {attendances.map((attendance) => (
                  <div key={attendance.id} className="attendance-card">
                    <div className="attendance-info">
                      <div className="attendance-field">
                        <span className="field-label">👤 Name:</span>
                        <span className="field-value">{attendance.registration_name}</span>
                      </div>
                      <div className="attendance-field">
                        <span className="field-label">📧 Email:</span>
                        <span className="field-value">{attendance.registration_email}</span>
                      </div>
                      <div className="attendance-field">
                        <span className="field-label">🆔 Registration ID:</span>
                        <span className="field-value">{attendance.registration_id}</span>
                      </div>
                      <div className="attendance-field">
                        <span className="field-label">📍 Location:</span>
                        <span className="field-value">{attendance.location || 'N/A'}</span>
                      </div>
                      {attendance.notes && (
                        <div className="attendance-field">
                          <span className="field-label">📝 Notes:</span>
                          <span className="field-value">{attendance.notes}</span>
                        </div>
                      )}
                      <div className="attendance-field">
                        <span className="field-label">📅 Date:</span>
                        <span className="field-value">
                          {new Date(attendance.date).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric'
                          })}
                        </span>
                      </div>
                      <div className="attendance-field">
                        <span className="field-label">🕐 Marked At:</span>
                        <span className="field-value">
                          {new Date(attendance.marked_at).toLocaleString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'certificates' && (
          <div className="certificates-section">
            <div className="certificates-header">
              <h3>Certificate Management</h3>
              <div className="certificates-header-actions">
                <button 
                  onClick={loadAttendances} 
                  className="refresh-btn" 
                  disabled={isLoadingAttendance}
                >
                  {isLoadingAttendance ? '🔄 Loading...' : '🔄 Refresh Attendance'}
                </button>
              </div>
            </div>

            {isLoadingAttendance ? (
              <div className="loading-attendance">
                <div className="loading-spinner"></div>
                <p>Loading attendance data...</p>
              </div>
            ) : attendanceError ? (
              <div className="attendance-error">
                <p>⚠️ {attendanceError}</p>
                <p className="attendance-error-hint">
                  Make sure the backend server is running at http://127.0.0.1:8000
                </p>
                <button onClick={loadAttendances} className="retry-btn">
                  Retry
                </button>
              </div>
            ) : (
              <>
                {(() => {
                  const attendedStudents = getAttendedStudents();
                  const eligibleCount = attendedStudents.length - Array.from(excludedStudents).filter(id => 
                    attendedStudents.some(s => s.id === id)
                  ).length;
                  
                  return (
                    <div className="certificates-stats">
                      <span className="stat-item">
                        Total Attended: {attendances.length} students
                      </span>
                      <span className="stat-item">
                        Eligible: {eligibleCount} students
                      </span>
                      <span className="stat-item">
                        Excluded: {Array.from(excludedStudents).filter(id => 
                          attendedStudents.some(s => s.id === id)
                        ).length} students
                      </span>
                      <span className="stat-item selected">
                        Selected: {selectedStudents.size} students
                      </span>
                    </div>
                  );
                })()}
              </>
            )}

            {certificateMessage && (
              <div className={`certificate-message ${
                certificateMessage.includes('✅') ? 'success' : 
                certificateMessage.includes('⚠️') ? 'warning' : 
                'error'
              }`}>
                {certificateMessage}
              </div>
            )}

            {!isLoadingAttendance && !attendanceError && (
              <>
                {(() => {
                  const attendedStudents = getAttendedStudents();
                  
                  if (attendances.length === 0) {
                    return (
                      <div className="no-attendance">
                        <p>No attendance records yet.</p>
                        <p className="hint">Only students who have attended will be eligible for certificates.</p>
                      </div>
                    );
                  }
                  
                  if (attendedStudents.length === 0) {
                    return (
                      <div className="no-attendance">
                        <p>No matching students found.</p>
                        <p className="hint">Attendance records don't match registered students. Please check the data.</p>
                      </div>
                    );
                  }
                  
                  return (
                    <>
                      <div className="certificates-actions">
                        <button 
                          onClick={selectAllStudents} 
                          className="select-all-btn"
                          disabled={attendedStudents.length === 0 || attendedStudents.length === Array.from(excludedStudents).filter(id => 
                            attendedStudents.some(s => s.id === id)
                          ).length}
                        >
                          Select All Eligible
                        </button>
                        <button 
                          onClick={deselectAllStudents} 
                          className="deselect-all-btn"
                          disabled={selectedStudents.size === 0}
                        >
                          Deselect All
                        </button>
                        <button 
                          onClick={sendCertificates} 
                          className="send-certificates-btn"
                          disabled={selectedStudents.size === 0 || isSendingCertificates}
                        >
                          {isSendingCertificates ? '⏳ Sending...' : `📧 Send Certificates (${selectedStudents.size})`}
                        </button>
                      </div>

                      <div className="certificates-list">
                        {attendedStudents.map((registration) => {
                          const isExcluded = excludedStudents.has(registration.id);
                          const isSelected = selectedStudents.has(registration.id);
                          const attendanceRecord = attendances.find(att => {
                            // Handle different possible field names and types for registration_id
                            const attRegId = att.registration_id?.toString() || 
                                            att.registration?.toString() || 
                                            (att.registration_id !== null && att.registration_id !== undefined ? String(att.registration_id) : '') ||
                                            '';
                            const attEmail = att.registration_email?.toLowerCase() || 
                                           att.email?.toLowerCase() || 
                                           '';
                            const regId = registration.id?.toString() || '';
                            const regEmail = registration.email?.toLowerCase() || '';
                            
                            // Match by registration ID (exact match after converting to string)
                            if (regId && attRegId && regId === attRegId) {
                              return true;
                            }
                            
                            // Match by email (case-insensitive)
                            if (regEmail && attEmail && regEmail === attEmail) {
                              return true;
                            }
                            
                            return false;
                          });
                          
                          return (
                            <div 
                              key={registration.id} 
                              className={`certificate-card ${isExcluded ? 'excluded' : ''} ${isSelected ? 'selected' : ''}`}
                            >
                              <div className="certificate-checkbox">
                                <input
                                  type="checkbox"
                                  id={`cert-${registration.id}`}
                                  checked={isSelected}
                                  onChange={() => toggleStudentSelection(registration.id)}
                                  disabled={isExcluded}
                                />
                                <label htmlFor={`cert-${registration.id}`}></label>
                              </div>
                              <div className="certificate-info">
                                <div className="certificate-field">
                                  <span className="field-label">👤 Name:</span>
                                  <span className="field-value">{registration.name}</span>
                                </div>
                                <div className="certificate-field">
                                  <span className="field-label">📧 Email:</span>
                                  <span className="field-value">{registration.email}</span>
                                </div>
                                <div className="certificate-field">
                                  <span className="field-label">📱 Phone:</span>
                                  <span className="field-value">{registration.phone || 'N/A'}</span>
                                </div>
                                {attendanceRecord && (
                                  <div className="certificate-field">
                                    <span className="field-label">📅 Attended:</span>
                                    <span className="field-value">
                                      {new Date(attendanceRecord.date || attendanceRecord.marked_at).toLocaleDateString('en-US', {
                                        year: 'numeric',
                                        month: 'short',
                                        day: 'numeric'
                                      })}
                                    </span>
                                  </div>
                                )}
                                {isExcluded && (
                                  <div className="excluded-badge">
                                    ⚠️ Excluded due to bad behavior
                                  </div>
                                )}
                                {isSelected && !isExcluded && (
                                  <div className="selected-badge">
                                    ✓ Selected for certificate
                                  </div>
                                )}
                              </div>
                              <div className="certificate-actions">
                                <button 
                                  className="edit-btn"
                                  onClick={() => handleEditCertificate(registration, attendanceRecord)}
                                  title="Edit certificate information"
                                >
                                  ✏️ Edit
                                </button>
                                <button 
                                  className={`exclude-btn ${isExcluded ? 'included' : ''}`}
                                  onClick={() => toggleStudentExclusion(registration.id)}
                                  title={isExcluded ? 'Include student (remove exclusion)' : 'Exclude student (bad behavior)'}
                                >
                                  {isExcluded ? '✅ Include' : '❌ Exclude'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Certificate Editor Modal */}
                      {editingCertificate && (
                        <div className="certificate-editor-modal">
                          <div className="certificate-editor-content">
                            <div className="certificate-editor-header">
                              <h3>Edit Certificate Information</h3>
                              <button 
                                className="close-editor-btn"
                                onClick={handleCancelEdit}
                                title="Close editor"
                                disabled={isSavingCertificate}
                              >
                                ✕
                              </button>
                            </div>
                            <div className="certificate-editor-form">
                              <div className="form-group">
                                <label htmlFor="edit-name">
                                  <span className="label-icon">👤</span>
                                  Name:
                                </label>
                                <input
                                  type="text"
                                  id="edit-name"
                                  name="name"
                                  value={editFormData.name}
                                  onChange={handleEditFormChange}
                                  placeholder="Enter name"
                                  required
                                  disabled={isSavingCertificate}
                                />
                              </div>
                              <div className="form-group">
                                <label htmlFor="edit-email">
                                  <span className="label-icon">📧</span>
                                  Email:
                                </label>
                                <input
                                  type="email"
                                  id="edit-email"
                                  name="email"
                                  value={editFormData.email}
                                  onChange={handleEditFormChange}
                                  placeholder="Enter email"
                                  required
                                  disabled={isSavingCertificate}
                                />
                              </div>
                              <div className="form-group">
                                <label htmlFor="edit-phone">
                                  <span className="label-icon">📱</span>
                                  Phone:
                                </label>
                                <input
                                  type="tel"
                                  id="edit-phone"
                                  name="phone"
                                  value={editFormData.phone}
                                  onChange={handleEditFormChange}
                                  placeholder="Enter phone number"
                                  disabled={isSavingCertificate}
                                />
                              </div>
                              <div className="form-group">
                                <label htmlFor="edit-attendedDate">
                                  <span className="label-icon">📅</span>
                                  Attended Date:
                                </label>
                                <input
                                  type="date"
                                  id="edit-attendedDate"
                                  name="attendedDate"
                                  value={editFormData.attendedDate}
                                  onChange={handleEditFormChange}
                                  disabled={isSavingCertificate}
                                />
                              </div>
                              <div className="certificate-editor-actions">
                                <button 
                                  className="save-edit-btn"
                                  onClick={handleSaveEdit}
                                  disabled={isSavingCertificate}
                                >
                                  {isSavingCertificate ? '⏳ Saving...' : '💾 Save Changes'}
                                </button>
                                <button 
                                  className="cancel-edit-btn"
                                  onClick={handleCancelEdit}
                                  disabled={isSavingCertificate}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default Admin;

