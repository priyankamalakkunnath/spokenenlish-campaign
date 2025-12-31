// Authentication utility functions

const ADMIN_CREDENTIALS = {
  username: 'admin',
  password: 'admin123' // In production, this should be hashed and stored securely
};

const STAFF_CREDENTIALS = {
  username: 'staff',
  password: 'staff123' // In production, this should be hashed and stored securely
};

const SUPER_ADMIN_CREDENTIALS = {
  username: 'superadmin',
  password: 'superadmin123' // In production, this should be hashed and stored securely
};

const AUTH_KEY = 'authToken';
const USER_TYPE_KEY = 'userType';

export const login = (username, password, userType) => {
  let isValid = false;
  
  if (userType === 'admin') {
    isValid = username === ADMIN_CREDENTIALS.username && password === ADMIN_CREDENTIALS.password;
  } else if (userType === 'staff') {
    isValid = username === STAFF_CREDENTIALS.username && password === STAFF_CREDENTIALS.password;
  } else if (userType === 'superadmin') {
    isValid = username === SUPER_ADMIN_CREDENTIALS.username && password === SUPER_ADMIN_CREDENTIALS.password;
  }
  
  if (isValid) {
    const token = btoa(`${username}:${Date.now()}`); // Simple token generation
    localStorage.setItem(AUTH_KEY, token);
    localStorage.setItem(USER_TYPE_KEY, userType);
    return true;
  }
  
  return false;
};

export const logout = () => {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(USER_TYPE_KEY);
};

export const isAuthenticated = () => {
  return !!localStorage.getItem(AUTH_KEY);
};

export const getUserType = () => {
  return localStorage.getItem(USER_TYPE_KEY);
};

export const isAdmin = () => {
  return isAuthenticated() && getUserType() === 'admin';
};

export const isStaff = () => {
  return isAuthenticated() && getUserType() === 'staff';
};

export const isSuperAdmin = () => {
  return isAuthenticated() && getUserType() === 'superadmin';
};

