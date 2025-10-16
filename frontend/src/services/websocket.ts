import { io, Socket } from 'socket.io-client';
import { ChatMessage, TypingIndicator } from '../types/chat';

class WebSocketService {
  private socket: Socket | null = null;
  connect(token: string) {
    
    this.socket = io(import.meta.env.VITE_WS_URL || 'http://localhost:5000', {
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
  joinIncidentRoom(roomId: string) {
    if (this.socket) {
      this.socket.emit('join_room', roomId);
    }
  }

  leaveIncidentRoom(roomId: string) {
    if (this.socket) {
      this.socket.emit('leave_room', roomId);
    }
  }

  // Incident event listeners
  onIncidentUpdate(callback: (incident: any) => void) {
    if (this.socket) {
      this.socket.on('incident:updated', callback);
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

  // Remove event listeners
  offIncidentUpdate(callback?: (incident: any) => void) {
    if (this.socket) {
      this.socket.off('incident:updated', callback);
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
}

export const websocketService = new WebSocketService();