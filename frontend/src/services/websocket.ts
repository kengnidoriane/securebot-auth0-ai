import React, { useContext, createContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { ChatMessage, TypingIndicator } from '../types/chat';
import { useAuth } from '../contexts/AuthContext';

class WebSocketService {
  private socket: Socket | null = null;
  connect(token: string) {
    
    this.socket = io(import.meta.env.VITE_WS_URL || 'http://localhost:3001', {
      auth: {
        token: token,
      },
      transports: ['websocket'],
    });

    this.socket.on('connect', () => {
      console.log('Connected to WebSocket server');
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from WebSocket server');
    });

    this.socket.on('error', (error) => {
      console.error('WebSocket error:', error);
    });

    return this.socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  // Chat message events
  sendMessage(message: Omit<ChatMessage, 'id' | 'timestamp'>) {
    if (this.socket) {
      this.socket.emit('chat:message', message);
    }
  }

  onMessage(callback: (message: ChatMessage) => void) {
    if (this.socket) {
      this.socket.on('chat:message', callback);
    }
  }

  // Typing indicator events
  sendTyping(isTyping: boolean) {
    if (this.socket) {
      this.socket.emit('chat:typing', { isTyping });
    }
  }

  onTyping(callback: (indicator: TypingIndicator) => void) {
    if (this.socket) {
      this.socket.on('chat:typing', callback);
    }
  }

  // File upload events
  uploadFile(file: File, messageId: string) {
    if (this.socket) {
      const reader = new FileReader();
      reader.onload = () => {
        this.socket!.emit('chat:file_upload', {
          messageId,
          filename: file.name,
          size: file.size,
          type: file.type,
          data: reader.result,
        });
      };
      reader.readAsArrayBuffer(file);
    }
  }

  onFileUploadProgress(callback: (progress: { messageId: string; progress: number }) => void) {
    if (this.socket) {
      this.socket.on('chat:file_upload_progress', callback);
    }
  }

  onFileUploadComplete(callback: (result: { messageId: string; fileId: string; url: string }) => void) {
    if (this.socket) {
      this.socket.on('chat:file_upload_complete', callback);
    }
  }

  // Join/leave chat rooms
  joinRoom(roomId: string) {
    if (this.socket) {
      this.socket.emit('chat:join_room', { roomId });
    }
  }

  leaveRoom(roomId: string) {
    if (this.socket) {
      this.socket.emit('chat:leave_room', { roomId });
    }
  }

  // Generic room management for incidents
  joinIncidentRoom(incidentId: string) {
    if (this.socket) {
      this.socket.emit('join_incident', incidentId);
    }
  }

  leaveIncidentRoom(incidentId: string) {
    if (this.socket) {
      this.socket.emit('leave_incident', incidentId);
    }
  }

  // Connection events
  onConnected(callback: (data: any) => void) {
    if (this.socket) {
      this.socket.on('connected', callback);
    }
  }

  onJoinedIncident(callback: (data: { incidentId: string }) => void) {
    if (this.socket) {
      this.socket.on('joined_incident', callback);
    }
  }

  onLeftIncident(callback: (data: { incidentId: string }) => void) {
    if (this.socket) {
      this.socket.on('left_incident', callback);
    }
  }

  // Chat message events for incidents
  sendChatMessage(message: string, incidentId: string) {
    if (this.socket) {
      this.socket.emit('chat_message', { message, incidentId });
    }
  }

  onChatMessage(callback: (data: any) => void) {
    if (this.socket) {
      this.socket.on('chat_message', callback);
    }
  }

  // Incident event listeners
  onIncidentUpdate(callback: (incident: any) => void) {
    if (this.socket) {
      this.socket.on('incident_updated', callback);
    }
  }

  onIncidentCreate(callback: (incident: any) => void) {
    if (this.socket) {
      this.socket.on('incident:created', callback);
    }
  }

  onIncidentTaskUpdate(callback: (task: any) => void) {
    if (this.socket) {
      this.socket.on('incident:task:updated', callback);
    }
  }

  onIncidentTaskCreate(callback: (task: any) => void) {
    if (this.socket) {
      this.socket.on('incident:task:created', callback);
    }
  }

  onIncidentCommentCreate(callback: (comment: any) => void) {
    if (this.socket) {
      this.socket.on('incident:comment:created', callback);
    }
  }

  // Critical alerts
  onCriticalAlert(callback: (alert: any) => void) {
    if (this.socket) {
      this.socket.on('critical_alert', callback);
    }
  }

  // Remove event listeners
  offIncidentUpdate(callback?: (incident: any) => void) {
    if (this.socket) {
      this.socket.off('incident_updated', callback);
    }
  }

  offIncidentCreate(callback?: (incident: any) => void) {
    if (this.socket) {
      this.socket.off('incident:created', callback);
    }
  }

  offIncidentTaskUpdate(callback?: (task: any) => void) {
    if (this.socket) {
      this.socket.off('incident:task:updated', callback);
    }
  }

  offIncidentTaskCreate(callback?: (task: any) => void) {
    if (this.socket) {
      this.socket.off('incident:task:created', callback);
    }
  }

  offIncidentCommentCreate(callback?: (comment: any) => void) {
    if (this.socket) {
      this.socket.off('incident:comment:created', callback);
    }
  }

  offCriticalAlert(callback?: (alert: any) => void) {
    if (this.socket) {
      this.socket.off('critical_alert', callback);
    }
  }
}

export const websocketService = new WebSocketService();

// WebSocket Context
interface WebSocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  connect: (token: string) => void;
  disconnect: () => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

// WebSocket Provider Component
interface WebSocketProviderProps {
  children: ReactNode;
}

export const WebSocketProvider = ({ children }: WebSocketProviderProps) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { getAccessTokenSilently, isAuthenticated } = useAuth();

  const connect = async (token?: string) => {
    try {
      const accessToken = token || await getAccessTokenSilently();
      const newSocket = websocketService.connect(accessToken);
      
      newSocket.on('connect', () => {
        setIsConnected(true);
      });

      newSocket.on('disconnect', () => {
        setIsConnected(false);
      });

      setSocket(newSocket);
    } catch (error) {
      console.error('Failed to connect to WebSocket:', error);
    }
  };

  const disconnect = () => {
    websocketService.disconnect();
    setSocket(null);
    setIsConnected(false);
  };

  useEffect(() => {
    if (isAuthenticated) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [isAuthenticated]);

  const value: WebSocketContextType = {
    socket,
    isConnected,
    connect,
    disconnect,
  };

  return React.createElement(
    WebSocketContext.Provider,
    { value },
    children
  );
};

// WebSocket Hook
export const useWebSocket = (): WebSocketContextType => {
  const context = useContext(WebSocketContext);
  if (context === undefined) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
};