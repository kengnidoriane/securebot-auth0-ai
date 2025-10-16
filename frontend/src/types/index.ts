export * from './auth';
export * from './chat';

export interface Incident {
  id: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  assignedTo: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  accessLevel: 'public' | 'restricted' | 'confidential';
}

export interface Document {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  tags: string[];
  accessControlList: string[];
}

export interface ChatMessage {
  id: string;
  content: string;
  sender: 'user' | 'ai';
  timestamp: string;
  toolsUsed?: string[];
  attachments?: string[];
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}