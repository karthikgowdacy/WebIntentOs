import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setConnected(false);
      }
      return undefined;
    }

    const configuredSocketUrl = String(import.meta.env.VITE_SOCKET_URL || '').trim();
    const isProductionHost = !['localhost', '127.0.0.1'].includes(window.location.hostname);
    const socketUrl = configuredSocketUrl || (isProductionHost ? 'https://webintentos-6h0h.onrender.com' : '/');

    const client = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    client.on('connect', () => {
      setConnected(true);
      client.emit('presence:heartbeat');
    });
    client.on('disconnect', () => setConnected(false));

    setSocket(client);

    const heartbeat = window.setInterval(() => {
      if (client.connected) client.emit('presence:heartbeat');
    }, 30000);

    return () => {
      window.clearInterval(heartbeat);
      client.disconnect();
    };
  }, [isAuthenticated, token]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext) || { socket: null, connected: false };
}
