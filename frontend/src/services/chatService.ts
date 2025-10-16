import { apiClient } from './api';
import { ChatMessage, ChatSession } from '../types/chat';
import { ApiResponse } from '../types';

export class ChatService {
  async sendMessage(content: string, attachments?: File[]): Promise<ApiResponse<ChatMessage>> {
    const formData = new FormData();
    formData.append('content', content);
    
    if (attachments) {
      attachments.forEach((file, index) => {
        formData.append(`attachment_${index}`, file);
      });
    }

    const response = await apiClient.post('/ai/chat', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    
    return response.data;
  }

  async getChatHistory(sessionId?: string): Promise<ApiResponse<ChatMessage[]>> {
    const params = sessionId ? { sessionId } : {};
    const response = await apiClient.get('/ai/chat/history', { params });
    return response.data;
  }

  async createSession(): Promise<ApiResponse<ChatSession>> {
    const response = await apiClient.post('/ai/chat/session');
    return response.data;
  }

  async getActiveSessions(): Promise<ApiResponse<ChatSession[]>> {
    const response = await apiClient.get('/ai/chat/sessions');
    return response.data;
  }

  async deleteSession(sessionId: string): Promise<ApiResponse<void>> {
    const response = await apiClient.delete(`/ai/chat/session/${sessionId}`);
    return response.data;
  }

  async queryAI(query: string, context?: Record<string, any>): Promise<ApiResponse<any>> {
    const response = await apiClient.post('/ai/query', {
      query,
      context,
    });
    return response.data;
  }
}