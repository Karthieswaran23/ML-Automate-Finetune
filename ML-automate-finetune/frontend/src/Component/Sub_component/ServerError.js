import React from "react";
import { Button } from "react-bootstrap";

function ServerError({ onRetry, isChecking = false }) {
  return (
    <div className="server-error-page">
      <div className="server-error-card">
        <svg className="server-warning-icon" viewBox="0 0 64 64" role="img" aria-label="Warning">
          <path d="M32 7L58 55H6L32 7Z" fill="#FFD84D" stroke="#F5C400" strokeWidth="3" strokeLinejoin="round" />
          <rect x="29" y="25" width="6" height="17" rx="3" fill="#0F172A" />
          <circle cx="32" cy="48" r="3.5" fill="#0F172A" />
        </svg>
        <h4 className="fw-bold mb-2">Backend Server Offline</h4>
        <p className="text-muted mb-4">
          Could not connect to the FastAPI backend at <code>http://localhost:8000</code>. Make sure the backend server is running and try again.
        </p>
        {onRetry && (
          <Button variant="primary" onClick={onRetry} disabled={isChecking}>
            {isChecking ? "Checking Connection..." : "Retry Connection"}
          </Button>
        )}
      </div>
    </div>
  );
}

export default ServerError;
