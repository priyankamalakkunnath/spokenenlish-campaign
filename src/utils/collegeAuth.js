// Simple college authentication utilities using localStorage.
// This does NOT affect the main admin/staff/superadmin auth flow.

const COLLEGE_SESSION_KEY = 'collegeSession';
const COLLEGE_CREDENTIALS_KEY = 'collegeCredentials';

// Save or update credentials for a college (used by SuperAdmin after create/update)
export const saveCollegeCredentials = (collegeId, { name, username, password }) => {
  if (!collegeId || !username) return;

  const raw = localStorage.getItem(COLLEGE_CREDENTIALS_KEY) || '{}';
  let map;
  try {
    map = JSON.parse(raw);
  } catch {
    map = {};
  }

  const existing = map[collegeId] || {};
  map[collegeId] = {
    name: name || existing.name || '',
    username: username || existing.username || '',
    // If no password provided (e.g. editing without changing), keep existing password
    password: password || existing.password || ''
  };

  localStorage.setItem(COLLEGE_CREDENTIALS_KEY, JSON.stringify(map));
};

// College login using locally stored credentials (fallback)
export const collegeLoginLocal = (username, password) => {
  const raw = localStorage.getItem(COLLEGE_CREDENTIALS_KEY) || '{}';
  let map;
  try {
    map = JSON.parse(raw);
  } catch {
    map = {};
  }

  const entry = Object.entries(map).find(
    ([, creds]) => creds.username === username && creds.password === password
  );

  if (!entry) {
    return { success: false, error: 'Invalid username or password' };
  }

  const [collegeId, creds] = entry;

  const session = {
    id: collegeId,
    name: creds.name,
    username: creds.username
  };

  localStorage.setItem(COLLEGE_SESSION_KEY, JSON.stringify(session));
  return { success: true, college: session };
};

// Set college session from API login response
export const setCollegeSessionFromApi = (college) => {
  if (!college) return;
  const session = {
    id: college.id,
    name: college.collagename || college.name || '',
    username: college.username || ''
  };
  localStorage.setItem(COLLEGE_SESSION_KEY, JSON.stringify(session));
  return session;
};

export const collegeLogout = () => {
  localStorage.removeItem(COLLEGE_SESSION_KEY);
};

export const isCollegeAuthenticated = () => {
  return !!localStorage.getItem(COLLEGE_SESSION_KEY);
};

export const getCollegeSession = () => {
  const raw = localStorage.getItem(COLLEGE_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};


