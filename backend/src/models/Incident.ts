export interface Incident {
  id: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  assignedTo: string[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  accessLevel: 'public' | 'restricted' | 'confidential';
}

export interface IncidentTask {
  id: string;
  incidentId: string;
  title: string;
  description: string;
  assignedTo: string;
  status: 'pending' | 'in_progress' | 'completed';
  priority: number;
  dueDate?: Date;
}