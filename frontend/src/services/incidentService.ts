import { apiClient } from './api';
import { 
  Incident, 
  IncidentTask, 
  IncidentComment, 
  IncidentFilter,
  CreateIncidentRequest,
  UpdateIncidentRequest 
} from '../types/incident';
import { ApiResponse } from '../types';

export class IncidentService {
  async getIncidents(filter?: IncidentFilter): Promise<ApiResponse<Incident[]>> {
    const response = await apiClient.get('/incidents', { params: filter });
    return response.data;
  }

  async getIncident(id: string): Promise<ApiResponse<Incident>> {
    const response = await apiClient.get(`/incidents/${id}`);
    return response.data;
  }

  async createIncident(data: CreateIncidentRequest): Promise<ApiResponse<Incident>> {
    const response = await apiClient.post('/incidents', data);
    return response.data;
  }

  async updateIncident(id: string, data: UpdateIncidentRequest): Promise<ApiResponse<Incident>> {
    const response = await apiClient.put(`/incidents/${id}`, data);
    return response.data;
  }

  async deleteIncident(id: string): Promise<ApiResponse<void>> {
    const response = await apiClient.delete(`/incidents/${id}`);
    return response.data;
  }

  // Tasks
  async getIncidentTasks(incidentId: string): Promise<ApiResponse<IncidentTask[]>> {
    const response = await apiClient.get(`/incidents/${incidentId}/tasks`);
    return response.data;
  }

  async createIncidentTask(incidentId: string, task: Omit<IncidentTask, 'id' | 'incidentId' | 'createdAt' | 'updatedAt'>): Promise<ApiResponse<IncidentTask>> {
    const response = await apiClient.post(`/incidents/${incidentId}/tasks`, task);
    return response.data;
  }

  async updateIncidentTask(incidentId: string, taskId: string, data: Partial<IncidentTask>): Promise<ApiResponse<IncidentTask>> {
    const response = await apiClient.put(`/incidents/${incidentId}/tasks/${taskId}`, data);
    return response.data;
  }

  async deleteIncidentTask(incidentId: string, taskId: string): Promise<ApiResponse<void>> {
    const response = await apiClient.delete(`/incidents/${incidentId}/tasks/${taskId}`);
    return response.data;
  }

  // Comments
  async getIncidentComments(incidentId: string): Promise<ApiResponse<IncidentComment[]>> {
    const response = await apiClient.get(`/incidents/${incidentId}/comments`);
    return response.data;
  }

  async addIncidentComment(incidentId: string, content: string, attachments?: File[]): Promise<ApiResponse<IncidentComment>> {
    const formData = new FormData();
    formData.append('content', content);
    
    if (attachments) {
      attachments.forEach((file, index) => {
        formData.append(`attachment_${index}`, file);
      });
    }

    const response = await apiClient.post(`/incidents/${incidentId}/comments`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  }

  // Statistics
  async getIncidentStats(): Promise<ApiResponse<{
    total: number;
    byStatus: Record<string, number>;
    bySeverity: Record<string, number>;
    recentActivity: number;
  }>> {
    const response = await apiClient.get('/incidents/stats');
    return response.data;
  }
}