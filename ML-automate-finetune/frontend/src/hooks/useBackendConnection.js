import { useCallback, useEffect, useRef, useState } from "react";
import Server from "../Component/Server/Server";

const server = new Server();

export default function useBackendConnection(checkInterval = 10000) {
  const [connectionStatus, setConnectionStatus] = useState("checking");
  const inFlightRef = useRef(false);

  const checkConnection = useCallback(async () => {
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    setConnectionStatus("checking");

    try {
      const isOnline = await server.checkHealth();
      setConnectionStatus(isOnline ? "online" : "offline");
      return isOnline;
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    checkConnection();
    const intervalId = window.setInterval(checkConnection, checkInterval);

    return () => window.clearInterval(intervalId);
  }, [checkConnection, checkInterval]);

  return { connectionStatus, checkConnection };
}
