export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  resource: string;
  timestamp: Date;
  ipAddress: string;
  userAgent: string;
  success: boolean;
  details: Record<string, any>;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export interface CreateAuditLogData {
  userId: string;
  action: string;
  resource: string;
  ipAddress: string;
  userAgent: string;
  success: boolean;
  details?: Record<string, any>;
}

export interface AuditLogFilter {
  userId?: string;
  action?: string;
  resource?: string;
  success?: boolean;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

export interface AIInteractionLog {
  id: string;
  userId: string;
  sessionId: string;
  query: string;
  response: string;
  toolsUsed: string[];
  knowledgeAccessed: string[];
  timestamp: Date;
  responseTime: number;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export interface CreateAIInteractionLogData {
  userId: string;
  sessionId: string;
  query: string;
  response: string;
  toolsUsed: string[];
  knowledgeAccessed: string[];
  responseTime: number;
}

export interface AIInteractionLogFilter {
  userId?: string;
  sessionId?: string;
  toolsUsed?: string[];
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

// Audit action types
export enum AuditAction {
  // Authentication actions
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  TOKEN_REFRESH = 'TOKEN_REFRESH',
  
  // User actions
  USER_CREATE = 'USER_CREATE',
  USER_UPDATE = 'USER_UPDATE',
  USER_DELETE = 'USER_DELETE',
  USER_VIEW = 'USER_VIEW',
  
  // Incident actions
  INCIDENT_CREATE = 'INCIDENT_CREATE',
  INCIDENT_UPDATE = 'INCIDENT_UPDATE',
  INCIDENT_DELETE = 'INCIDENT_DELETE',
  INCIDENT_VIEW = 'INCIDENT_VIEW',
  INCIDENT_ASSIGN = 'INCIDENT_ASSIGN',
  
  // Task actions
  TASK_CREATE = 'TASK_CREATE',
  TASK_UPDATE = 'TASK_UPDATE',
  TASK_DELETE = 'TASK_DELETE',
  TASK_VIEW = 'TASK_VIEW',
  
  // Document actions
  DOCUMENT_UPLOAD = 'DOCUMENT_UPLOAD',
  DOCUMENT_VIEW = 'DOCUMENT_VIEW',
  DOCUMENT_DOWNLOAD = 'DOCUMENT_DOWNLOAD',
  DOCUMENT_DELETE = 'DOCUMENT_DELETE',
  
  // AI actions
  AI_CHAT = 'AI_CHAT',
  AI_TOOL_CALL = 'AI_TOOL_CALL',
  AI_KNOWLEDGE_ACCESS = 'AI_KNOWLEDGE_ACCESS',
  
  // Admin actions
  ADMIN_USER_ROLE_CHANGE = 'ADMIN_USER_ROLE_CHANGE',
  ADMIN_AUDIT_VIEW = 'ADMIN_AUDIT_VIEW',
  ADMIN_SYSTEM_CONFIG = 'ADMIN_SYSTEM_CONFIG',
  
  // Security actions
  UNAUTHORIZED_ACCESS_ATTEMPT = 'UNAUTHORIZED_ACCESS_ATTEMPT',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  SUSPICIOUS_ACTIVITY = 'SUSPICIOUS_ACTIVITY'
}

// Resource types
export enum AuditResource {
  USER = 'USER',
  INCIDENT = 'INCIDENT',
  TASK = 'TASK',
  DOCUMENT = 'DOCUMENT',
  SESSION = 'SESSION',
  AI_AGENT = 'AI_AGENT',
  SYSTEM = 'SYSTEM',
  AUDIT_LOG = 'AUDIT_LOG'
}