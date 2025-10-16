import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { ChatMessage, ChatSession, TypingIndicator } from '../types/chat';
import { ChatService } from '../services/chatService';
import { websocketService } from '../services/websocket';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

interface ChatContextType {
  messages: ChatMessage[];
  currentSession: ChatSession | null;
  sessions: ChatSession[];
  isTyping: boolean;
  isLoading: boolean;
  sendMessage: (content: string, attachments?: File[]) => Promise<void>;
  createNewSession: () => Promise<void>;
  switchSession: (sessionId: string) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  setTyping: (isTyping: boolean) => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};

interface ChatProviderProps {
  children: React.ReactNode;
}

export const ChatProvider: React.FC<ChatProviderProps> = ({ children }) => {
  const { getAccessTokenSilently, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentSession, setCurrentSession] = useState<ChatSession | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [chatService] = useState(() => new ChatService());

  // Initialize WebSocket connection
  useEffect(() => {
    if (isAuthenticated) {
      const initializeWebSocket = async () => {
        try {
          const token = await getAccessTokenSilently();
          websocketService.connect(token);

          // Set up message listeners
          websocketService.onMessage((message: ChatMessage) => {
            setMessages(prev => [...prev, message]);
          });

          websocketService.onTyping((indicator: TypingIndicator) => {
            setIsTyping(indicator.isTyping);
          });

          // Load initial data
          await loadSessions();
          await createNewSession();

        } catch (error) {
          console.error('Failed to initialize WebSocket:', error);
          toast.error('Failed to connect to chat service');
        }
      };

      initializeWebSocket();
    }

    return () => {
      websocketService.disconnect();
    };
  }, [isAuthenticated, getAccessTokenSilently]);

  const loadSessions = useCallback(async () => {
    try {
      await getAccessTokenSilently();
      const response = await chatService.getActiveSessions();
      
      if (response.success && response.data) {
        setSessions(response.data);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  }, [chatService, getAccessTokenSilently]);

  const loadChatHistory = useCallback(async (sessionId: string) => {
    try {
      setIsLoading(true);
      await getAccessTokenSilently();
      const response = await chatService.getChatHistory(sessionId);
      
      if (response.success && response.data) {
        setMessages(response.data);
      }
    } catch (error) {
      console.error('Failed to load chat history:', error);
      toast.error('Failed to load chat history');
    } finally {
      setIsLoading(false);
    }
  }, [chatService, getAccessTokenSilently]);

  const sendMessage = useCallback(async (content: string, attachments?: File[]) => {
    if (!currentSession) {
      toast.error('No active chat session');
      return;
    }

    // Add user message immediately
    const userMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      content,
      sender: 'user',
      timestamp: new Date().toISOString(),
      status: 'sending',
      attachments: attachments?.map(file => ({
        id: `temp-${Date.now()}-${file.name}`,
        filename: file.name,
        size: file.size,
        type: file.type,
      })),
    };

    setMessages(prev => [...prev, userMessage]);

    try {
      await getAccessTokenSilently();
      
      // Send via WebSocket for real-time experience
      websocketService.sendMessage({
        content,
        sender: 'user',
        attachments: userMessage.attachments,
      });

      // Also send via API for persistence
      const response = await chatService.sendMessage(content, attachments);
      
      if (!response.success) {
        throw new Error(response.error || 'Failed to send message');
      }

      // Update message status
      setMessages(prev => 
        prev.map(msg => 
          msg.id === userMessage.id 
            ? { ...msg, status: 'sent', id: response.data?.id || msg.id }
            : msg
        )
      );

    } catch (error) {
      console.error('Failed to send message:', error);
      toast.error('Failed to send message');
      
      // Update message status to error
      setMessages(prev => 
        prev.map(msg => 
          msg.id === userMessage.id 
            ? { ...msg, status: 'error' }
            : msg
        )
      );
    }
  }, [currentSession, chatService, getAccessTokenSilently]);

  const createNewSession = useCallback(async () => {
    try {
      await getAccessTokenSilently();
      const response = await chatService.createSession();
      
      if (response.success && response.data) {
        setCurrentSession(response.data);
        setMessages([]);
        setSessions(prev => [response.data!, ...prev]);
        
        // Join the new session room
        websocketService.joinRoom(response.data.id);
      }
    } catch (error) {
      console.error('Failed to create session:', error);
      toast.error('Failed to create new chat session');
    }
  }, [chatService, getAccessTokenSilently]);

  const switchSession = useCallback(async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      // Leave current room
      if (currentSession) {
        websocketService.leaveRoom(currentSession.id);
      }
      
      setCurrentSession(session);
      await loadChatHistory(sessionId);
      
      // Join new room
      websocketService.joinRoom(sessionId);
    }
  }, [sessions, currentSession, loadChatHistory]);

  const deleteSession = useCallback(async (sessionId: string) => {
    try {
      await getAccessTokenSilently();
      const response = await chatService.deleteSession(sessionId);
      
      if (response.success) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        
        if (currentSession?.id === sessionId) {
          // Create a new session if we deleted the current one
          await createNewSession();
        }
        
        toast.success('Chat session deleted');
      }
    } catch (error) {
      console.error('Failed to delete session:', error);
      toast.error('Failed to delete chat session');
    }
  }, [chatService, getAccessTokenSilently, currentSession, createNewSession]);

  const setTyping = useCallback((typing: boolean) => {
    websocketService.sendTyping(typing);
  }, []);

  const value: ChatContextType = {
    messages,
    currentSession,
    sessions,
    isTyping,
    isLoading,
    sendMessage,
    createNewSession,
    switchSession,
    deleteSession,
    setTyping,
  };

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
};