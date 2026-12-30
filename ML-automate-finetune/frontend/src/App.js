import React, { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import "bootstrap/dist/css/bootstrap.min.css";
import "./App.css";

import StudioNavbar from "./Component/Navbar";
import Upload from "./Component/Upload";
import Analysis from "./Component/Analysis";
import Preprocess from "./Component/Preprocess";
import Train from "./Component/Train";
import Finetune from "./Component/Finetune";
import Predict from "./Component/Predict";
import Server from "./Component/Server/Server";
import useBackendConnection from "./hooks/useBackendConnection";
import ServerError from "./Component/Sub_component/ServerError";

const server = new Server();

function App() {
  const [status, setStatus] = useState(null);
  const { connectionStatus, checkConnection } = useBackendConnection();

  const refreshStatus = useCallback(async () => {
    try {
      const data = await server.getStatus();
      setStatus(data);
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (connectionStatus === "online") {
      refreshStatus();
    } else if (connectionStatus === "offline") {
      setStatus(null);
    }
  }, [connectionStatus, refreshStatus]);

  return (
    <BrowserRouter>
      <div className="app-shell">
        <StudioNavbar
          status={status}
          onRefreshStatus={refreshStatus}
          connectionStatus={connectionStatus}
          onRetryConnection={checkConnection}
        />
        <main className="flex-grow-1 d-flex flex-column">
          {connectionStatus === "online" ? (
            <Routes>
              <Route path="/" element={<Navigate to="/upload" replace />} />
              <Route path="/upload" element={<Upload onStatusChange={refreshStatus} connectionStatus={connectionStatus} />} />
              <Route path="/analysis" element={<Analysis onStatusChange={refreshStatus} connectionStatus={connectionStatus} />} />
              <Route path="/preprocess" element={<Preprocess onStatusChange={refreshStatus} connectionStatus={connectionStatus} />} />
              <Route path="/model_train" element={<Train onStatusChange={refreshStatus} connectionStatus={connectionStatus} />} />
              <Route path="/fine_tune" element={<Finetune onStatusChange={refreshStatus} connectionStatus={connectionStatus} />} />
              <Route path="/prediction" element={<Predict onStatusChange={refreshStatus} connectionStatus={connectionStatus} />} />
            </Routes>
          ) : (
            <ServerError
              onRetry={checkConnection}
              isChecking={connectionStatus === "checking"}
            />
          )}
        </main>
        <Toaster position="top-right" />
      </div>
    </BrowserRouter>
  );
}

export default App;
