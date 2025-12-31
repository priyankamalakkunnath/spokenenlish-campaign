// College management utility functions

const API_BASE_URL = 'http://127.0.0.1:8000/api';

// Get all colleges from API
export const getColleges = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/college/list/`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      }
    });

    if (response.ok) {
      const data = await response.json();
      const rawColleges = data.colleges || data || [];

      // Normalize field names for frontend
      const colleges = rawColleges.map(college => ({
        ...college,
        name: college.collagename || college.name || '',
      }));

      return { success: true, colleges, total: data.total_colleges ?? colleges.length };
    } else {
      const errorData = await response.json().catch(() => ({}));
      return { 
        success: false, 
        error: errorData.message || errorData.error || 'Failed to fetch colleges' 
      };
    }
  } catch (err) {
    const errorMessage = err.message || String(err);
    if (errorMessage.includes('Failed to fetch') || 
        errorMessage.includes('ERR_CONNECTION_REFUSED') ||
        errorMessage.includes('NetworkError')) {
      return { 
        success: false, 
        error: 'Server is not running. Please start the backend server at http://127.0.0.1:8000' 
      };
    }
    return { success: false, error: errorMessage };
  }
};

// Create a new college
export const createCollege = async (collegeData) => {
  try {
    // Transform frontend field names to API field names
    const apiData = {
      collagename: collegeData.name || collegeData.collagename,
      username: collegeData.username,
      password: collegeData.password,
      phone: collegeData.phone || '',
      email: collegeData.email || ''
    };

    const response = await fetch(`${API_BASE_URL}/college/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(apiData)
    });

    if (response.ok) {
      const data = await response.json();
      // Store the password in the college object for login purposes
      const collegeWithPassword = {
        ...data.college,
        password: collegeData.password, // Include password for local storage
        name: data.college.collagename // Add name alias for frontend compatibility
      };
      return { success: true, college: collegeWithPassword, message: data.message || 'College created successfully!' };
    } else {
      const errorData = await response.json().catch(() => ({}));
      let errorMessage = errorData.message || errorData.error || 'Failed to create college';
      
      // Handle validation errors
      if (errorData.errors) {
        const fieldErrors = Object.entries(errorData.errors)
          .map(([field, errors]) => `${field}: ${Array.isArray(errors) ? errors.join(', ') : errors}`)
          .join('; ');
        if (fieldErrors) {
          errorMessage = fieldErrors;
        }
      }
      
      return { success: false, error: errorMessage, errors: errorData.errors };
    }
  } catch (err) {
    const errorMessage = err.message || String(err);
    if (errorMessage.includes('Failed to fetch') || 
        errorMessage.includes('ERR_CONNECTION_REFUSED') ||
        errorMessage.includes('NetworkError')) {
      return { 
        success: false, 
        error: 'Server is not running. Please start the backend server at http://127.0.0.1:8000' 
      };
    }
    return { success: false, error: errorMessage };
  }
};

// Update a college
export const updateCollege = async (collegeId, collegeData) => {
  try {
    // Transform frontend field names to API field names
    const apiData = {
      collagename: collegeData.name || collegeData.collagename,
      username: collegeData.username,
      phone: collegeData.phone || '',
      email: collegeData.email || ''
    };
    
    // Only include password if it's being updated (not empty)
    if (collegeData.password) {
      apiData.password = collegeData.password;
    }

    const response = await fetch(`${API_BASE_URL}/college/${collegeId}/`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(apiData)
    });

    if (response.ok) {
      const data = await response.json();
      const updatedCollege = {
        ...data.college,
        name: data.college.collagename, // Add name alias
        password: collegeData.password || data.college.password // Preserve password if provided
      };
      return { success: true, college: updatedCollege, message: data.message || 'College updated successfully!' };
    } else {
      const errorData = await response.json().catch(() => ({}));
      let errorMessage = errorData.message || errorData.error || 'Failed to update college';
      
      if (errorData.errors) {
        const fieldErrors = Object.entries(errorData.errors)
          .map(([field, errors]) => `${field}: ${Array.isArray(errors) ? errors.join(', ') : errors}`)
          .join('; ');
        if (fieldErrors) {
          errorMessage = fieldErrors;
        }
      }
      
      return { success: false, error: errorMessage, errors: errorData.errors };
    }
  } catch (err) {
    const errorMessage = err.message || String(err);
    if (errorMessage.includes('Failed to fetch') || 
        errorMessage.includes('ERR_CONNECTION_REFUSED') ||
        errorMessage.includes('NetworkError')) {
      return { 
        success: false, 
        error: 'Server is not running. Please start the backend server at http://127.0.0.1:8000' 
      };
    }
    return { success: false, error: errorMessage };
  }
};

// Delete a college
export const deleteCollege = async (collegeId) => {
  try {
    const response = await fetch(`${API_BASE_URL}/college/${collegeId}/`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      }
    });

    if (response.ok) {
      return { success: true, message: 'College deleted successfully!' };
    } else {
      const errorData = await response.json().catch(() => ({}));
      return { 
        success: false, 
        error: errorData.message || errorData.error || 'Failed to delete college' 
      };
    }
  } catch (err) {
    const errorMessage = err.message || String(err);
    if (errorMessage.includes('Failed to fetch') || 
        errorMessage.includes('ERR_CONNECTION_REFUSED') ||
        errorMessage.includes('NetworkError')) {
      return { 
        success: false, 
        error: 'Server is not running. Please start the backend server at http://127.0.0.1:8000' 
      };
    }
    return { success: false, error: errorMessage };
  }
};

