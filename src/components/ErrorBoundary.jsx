import React from 'react';

// Add global error handler to suppress DOM manipulation errors
if (typeof window !== 'undefined') {
  const originalErrorHandler = window.onerror;
  window.onerror = (message, source, lineno, colno, error) => {
    if (
      (typeof message === 'string' && (
        message.includes('removeChild') ||
        message.includes('not a child') ||
        message.includes('NotFoundError')
      )) ||
      (error && (
        error.message?.includes('removeChild') ||
        error.message?.includes('not a child') ||
        error.name === 'NotFoundError'
      ))
    ) {
      // Suppress these errors - they're expected with html5-qrcode
      return true; // Prevent default error handling
    }
    if (originalErrorHandler) {
      return originalErrorHandler(message, source, lineno, colno, error);
    }
    return false;
  };

  // Also handle unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    if (
      event.reason?.message?.includes('removeChild') ||
      event.reason?.message?.includes('not a child') ||
      event.reason?.name === 'NotFoundError'
    ) {
      event.preventDefault(); // Suppress the error
    }
  });
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    // Don't set error state for DOM manipulation errors
    if (error.message && (
      error.message.includes('removeChild') ||
      error.message.includes('not a child') ||
      error.name === 'NotFoundError'
    )) {
      return { hasError: false, error: null };
    }
    // Update state so the next render will show the fallback UI
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Completely suppress DOM manipulation errors from html5-qrcode
    if (error.message && (
      error.message.includes('removeChild') ||
      error.message.includes('not a child') ||
      error.name === 'NotFoundError'
    )) {
      // Silently ignore - these are expected when html5-qrcode manages DOM
      return;
    }
    console.error('Error caught by boundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError && this.state.error && !this.state.error.message?.includes('removeChild')) {
      return (
        <div style={{ padding: '20px', color: '#ff1493', textAlign: 'center' }}>
          <h2>Something went wrong</h2>
          <p>{this.state.error.message}</p>
          <button onClick={() => this.setState({ hasError: false, error: null })}>
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

