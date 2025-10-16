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
  tags?: string[];
  priority?: number;
  dueDate?: string;
}

export interface IncidentTask {
  id: string;
  incidentId: string;
  title: string;
  description: string;
  assignedTo: string;
  status: 'pending' | 'in_progress' | 'completed';
  priority: number;
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentComment {
  id: string;
  incidentId: string;
  authorId: string;
  authorName?: string;
  content: string;
  createdAt: string;
  attachments?: string[];
}

export interface IncidentFilter {
  status?: string[];
  severity?: string[];
  assignedTo?: string[];
  createdBy?: string;
  dateRange?: {
    start: string;
    end: string;
  };
  search?: string;
}

export interface CreateIncidentRequest {
  title: string;
  description: string;
  severity: Incident['severity'];
  assignedTo?: string[];
  tags?: string[];
  priority?: number;
  dueDate?: string;
}

export interface UpdateIncidentRequest extends Partial<CreateIncidentRequest> {
  status?: Incident['status'];
}