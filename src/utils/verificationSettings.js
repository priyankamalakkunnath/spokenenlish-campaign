// Per-college verification mode settings (stored in localStorage)
// Admin chooses ONE mode for registration and ONE mode for attendance:
//   - 'qr'   : QR based
//   - 'face' : Face based

const PREFIX = 'collegeVerificationSettings_';

const getKey = (collegeId) => {
  return `${PREFIX}${collegeId || 'default'}`;
};

// Get settings for a given college ID
export const getVerificationSettings = (collegeId) => {
  const raw = localStorage.getItem(getKey(collegeId));
  let stored = {};

  if (raw) {
    try {
      stored = JSON.parse(raw);
    } catch {
      stored = {};
    }
  }

  // Backward compatibility with old boolean flags:
  // If old flags exist but no explicit mode, map them to modes.
  let registrationMode = stored.registrationMode;
  let attendanceMode = stored.attendanceMode;

  if (!registrationMode && typeof stored.registrationFaceEnabled === 'boolean') {
    registrationMode = stored.registrationFaceEnabled ? 'face' : 'qr';
  }
  if (!attendanceMode && typeof stored.attendanceFaceEnabled === 'boolean') {
    attendanceMode = stored.attendanceFaceEnabled ? 'face' : 'qr';
  }

  return {
    registrationMode: registrationMode || 'qr',
    attendanceMode: attendanceMode || 'qr'
  };
};

// Save/merge settings for a given college ID
export const saveVerificationSettings = (collegeId, updates) => {
  const current = getVerificationSettings(collegeId);
  const next = { ...current, ...updates };
  localStorage.setItem(getKey(collegeId), JSON.stringify(next));
  return next;
};



