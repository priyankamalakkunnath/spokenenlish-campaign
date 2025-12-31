// Utility functions for managing campaign data
const STORAGE_KEY = 'campaignData';

export const getCampaignData = () => {
  const defaultData = {
    place: 'St. Thomas College Auditorium',
    date: '2024-12-15',
    time: '10:00 AM'
  };
  
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    return JSON.parse(stored);
  }
  
  // Set default data if not exists
  localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultData));
  return defaultData;
};

export const updateCampaignData = (data) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  // Dispatch custom event for same-tab updates
  window.dispatchEvent(new Event('campaignDataUpdated'));
};

