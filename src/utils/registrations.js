// Utility functions for managing registrations

const REGISTRATIONS_KEY = 'registrations';

export const getRegistrations = () => {
  const stored = localStorage.getItem(REGISTRATIONS_KEY);
  return stored ? JSON.parse(stored) : [];
};

export const addRegistration = (registration) => {
  const registrations = getRegistrations();
  const newRegistration = {
    ...registration,
    id: Date.now(),
    registeredAt: new Date().toISOString()
  };
  registrations.push(newRegistration);
  localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(registrations));
  return newRegistration;
};

export const deleteRegistration = (id) => {
  const registrations = getRegistrations();
  const filtered = registrations.filter(reg => reg.id !== id);
  localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(filtered));
  return filtered;
};

export const getRegistrationCount = () => {
  return getRegistrations().length;
};

export const updateRegistration = (id, updatedData) => {
  const registrations = getRegistrations();
  const index = registrations.findIndex(reg => reg.id === id);
  if (index !== -1) {
    registrations[index] = { ...registrations[index], ...updatedData };
    localStorage.setItem(REGISTRATIONS_KEY, JSON.stringify(registrations));
    return registrations[index];
  }
  return null;
};

