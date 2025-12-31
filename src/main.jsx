import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Suppress React error reporting for DOM manipulation errors from html5-qrcode
const originalOnUncaughtError = window.onerror;
window.onerror = (message, source, lineno, colno, error) => {
  if (
    (typeof message === 'string' && (
      message.includes('removeChild') ||
      message.includes('not a child') ||
      message.includes('NotFoundError') ||
      message.includes('video surface') ||
      message.includes('RenderedCameraImpl') ||
      message.includes('onerror')
    )) ||
    (error && (
      error.message?.includes('removeChild') ||
      error.message?.includes('not a child') ||
      error.name === 'NotFoundError' ||
      error.message?.includes('video surface') ||
      error.message?.includes('RenderedCameraImpl')
    ))
  ) {
    // Suppress these errors - they're expected with html5-qrcode
    return true;
  }
  if (originalOnUncaughtError) {
    return originalOnUncaughtError(message, source, lineno, colno, error);
  }
  return false;
};

// Suppress unhandled promise rejections for DOM errors
window.addEventListener('unhandledrejection', (event) => {
  if (
    event.reason?.message?.includes('removeChild') ||
    event.reason?.message?.includes('not a child') ||
    event.reason?.name === 'NotFoundError' ||
    event.reason?.message?.includes('AbortError') ||
    event.reason?.name === 'AbortError' ||
    event.reason?.message?.includes('video surface') ||
    event.reason?.message?.includes('RenderedCameraImpl')
  ) {
    event.preventDefault(); // Suppress the error
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
