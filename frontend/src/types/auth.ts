export interface UserRole {
  role: 'security_analyst' | 'incident_manager' | 'security_admin';
  permissions: {
    tools: ToolPermission[];
    knowledge: KnowledgeScope[];
    incidents: IncidentAccess[];
  };
}

export interface ToolPermission {
  toolId: string;
  actions: string[];
  restrictions?: Record<string, any>;
}

export interface KnowledgeScope {
  classification: string;
  departments: string[];
}

export interface IncidentAccess {
  level: 'read' | 'write' | 'admin';
  severityLevels: string[];
}

export interface User {
  id: string;
  auth0Id: string;
  email: string;
  name: string;
  picture?: string;
  role: UserRole;
  department: string;
  createdAt: string;
  lastLogin: string;
}

export interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  loginWithRedirect: () => Promise<void>;
  logout: () => void;
  getAccessTokenSilently: () => Promise<string>;
  hasPermission: (permission: string) => boolean;
}