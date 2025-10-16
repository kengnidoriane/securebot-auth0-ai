import { Document, ApiResponse } from '../types';

export interface DocumentFilter {
  classification?: string;
  incidentId?: string;
  uploadedBy?: string;
  filename?: string;
  tags?: string[];
  limit?: number;
  offset?: number;
}

export interface DocumentUploadData {
  classification?: string;
  tags?: string[];
  incidentId?: string;
  accessControlList?: string[];
}

export interface DocumentAnalysis {
  summary: string;
  keyFindings: string[];
  securityRelevance: string;
  recommendedActions: string[];
  confidence: number;
  toolsUsed: string[];
  filteredContent: boolean;
}

export class DocumentService {
  private baseUrl = '/api/documents';

  async uploadDocuments(files: File[], metadata: DocumentUploadData = {}): Promise<ApiResponse<Document[]>> {
    try {
      const formData = new FormData();
      
      files.forEach((file) => {
        formData.append('documents', file);
      });

      if (metadata.classification) {
        formData.append('classification', metadata.classification);
      }
      if (metadata.tags && metadata.tags.length > 0) {
        metadata.tags.forEach(tag => formData.append('tags', tag));
      }
      if (metadata.incidentId) {
        formData.append('incidentId', metadata.incidentId);
      }
      if (metadata.accessControlList && metadata.accessControlList.length > 0) {
        metadata.accessControlList.forEach(acl => formData.append('accessControlList', acl));
      }

      const response = await fetch(`${this.baseUrl}/upload`, {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      const result = await response.json();
      return result;
    } catch (error) {
      console.error('Error uploading documents:', error);
      return {
        success: false,
        error: 'Failed to upload documents'
      };
    }
  }

  async getDocuments(filter: DocumentFilter = {}): Promise<ApiResponse<Document[]>> {
    try {
      const params = new URLSearchParams();
      
      Object.entries(filter).forEach(([key, value]) => {
        if (value !== undefined) {
          if (Array.isArray(value)) {
            value.forEach(v => params.append(key, v.toString()));
          } else {
            params.append(key, value.toString());
          }
        }
      });

      const response = await fetch(`${this.baseUrl}?${params.toString()}`, {
        credentials: 'include',
      });

      const result = await response.json();
      return result;
    } catch (error) {
      console.error('Error fetching documents:', error);
      return {
        success: false,
        error: 'Failed to fetch documents'
      };
    }
  }

  async getDocument(id: string): Promise<ApiResponse<Document>> {
    try {
      const response = await fetch(`${this.baseUrl}/${id}`, {
        credentials: 'include',
      });

      const result = await response.json();
      return result;
    } catch (error) {
      console.error('Error fetching document:', error);
      return {
        success: false,
        error: 'Failed to fetch document'
      };
    }
  }

  async downloadDocument(id: string): Promise<Blob | null> {
    try {
      const response = await fetch(`${this.baseUrl}/${id}/download`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to download document');
      }

      return await response.blob();
    } catch (error) {
      console.error('Error downloading document:', error);
      return null;
    }
  }

  async analyzeDocument(id: string): Promise<ApiResponse<DocumentAnalysis>> {
    try {
      const response = await fetch(`${this.baseUrl}/${id}/analyze`, {
        method: 'POST',
        credentials: 'include',
      });

      const result = await response.json();
      return result;
    } catch (error) {
      console.error('Error analyzing document:', error);
      return {
        success: false,
        error: 'Failed to analyze document'
      };
    }
  }

  async deleteDocument(id: string): Promise<ApiResponse<void>> {
    try {
      const response = await fetch(`${this.baseUrl}/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      const result = await response.json();
      return result;
    } catch (error) {
      console.error('Error deleting document:', error);
      return {
        success: false,
        error: 'Failed to delete document'
      };
    }
  }
}