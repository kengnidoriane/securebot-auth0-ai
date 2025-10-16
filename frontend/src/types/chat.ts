export interface ChatMessage {
  id: string;
  content: string;
  sender: 'user' | 'ai';
  timestamp: string;
  toolsUsed?: ToolUsage[];
  attachments?: FileAttachment[];
  status?: 'sending' | 'sent' | 'error';
}

export interface ToolUsage {
  toolId: string;
  toolName: string;
  action: string;
  result?: string;
  timestamp: string;
}

export interface FileAttachment {
  id: string;
  filename: string;
  size: number;
  type: string;
  url?: string;
}

export interface ChatSession {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface TypingIndicator {
  isTyping: boolean;
  userId?: string;
}