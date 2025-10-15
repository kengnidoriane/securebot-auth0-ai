import { UserRole } from '../services/auth0Service.js';

export interface User {
  id: string;
  auth0Id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  createdAt: Date;
  lastLogin: Date;
}

export interface Session {
  sessionId: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  conversationContext: Record<string, any>;
}