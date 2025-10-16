import { api } from './api';
import {
  AuditLog,
  AIInteractionLog,
  AuditLogFilter,
  AIInteractionLogFilter,
  UserActivityStats,
  SecurityIncident,
  SystemActivitySummary,
  SuspiciousActivityAnalysis,
  ComplianceReport,
  PaginatedResponse,
  AuditAction,
  AuditResource
} from '../types/audit';

class AuditService {
  /**
   * Get audit logs with filtering and pagination
   */
  async getAuditLogs(filter: AuditLogFilter): Promise<PaginatedResponse<AuditLog>> {
    const params = new URLSearchParams();
    
    if (filter.userId) params.append('userId', filter.userId);
    if (filter.action) params.append('action', filter.action);
    if (filter.resource) params.append('resource', filter.resource);
    if (filter.success !== undefined) params.append('success', filter.success.toString());
    if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
    if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
    if (filter.limit) params.append('limit', filter.limit.toString());
    if (filter.offset) params.append('offset', filter.offset.toString());

    const response = await api.get(`/audit/logs?${params.toString()}`);
    
    // Convert timestamp strings to Date objects
    const logs = response.data.logs.map((log: any) => ({
      ...log,
      timestamp: new Date(log.timestamp)
    }));

    return {
      ...response.data,
      logs
    };
  }

  /**
   * Get AI interaction logs with filtering and pagination
   */
  async getAIInteractionLogs(filter: AIInteractionLogFilter): Promise<PaginatedResponse<AIInteractionLog>> {
    const params = new URLSearchParams();
    
    if (filter.userId) params.append('userId', filter.userId);
    if (filter.sessionId) params.append('sessionId', filter.sessionId);
    if (filter.toolsUsed) params.append('toolsUsed', filter.toolsUsed.join(','));
    if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
    if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
    if (filter.limit) params.append('limit', filter.limit.toString());
    if (filter.offset) params.append('offset', filter.offset.toString());

    const response = await api.get(`/audit/ai-interactions?${params.toString()}`);
    
    // Convert timestamp strings to Date objects
    const logs = response.data.logs.map((log: any) => ({
      ...log,
      timestamp: new Date(log.timestamp)
    }));

    return {
      ...response.data,
      logs
    };
  }

  /**
   * Get user activity statistics
   */
  async getUserActivity(userId: string, days: number = 30): Promise<UserActivityStats> {
    const response = await api.get(`/audit/user-activity/${userId}?days=${days}`);
    return response.data;
  }

  /**
   * Get security incidents and suspicious activities
   */
  async getSecurityIncidents(days: number = 7): Promise<{ incidents: SecurityIncident[]; count: number; period: string }> {
    const response = await api.get(`/audit/security-incidents?days=${days}`);
    
    // Convert timestamp strings to Date objects
    const incidents = response.data.incidents.map((incident: any) => ({
      ...incident,
      timestamp: new Date(incident.timestamp)
    }));

    return {
      ...response.data,
      incidents
    };
  }

  /**
   * Get system activity summary
   */
  async getSystemActivitySummary(days: number = 7): Promise<SystemActivitySummary> {
    const response = await api.get(`/audit/system-activity?days=${days}`);
    return response.data;
  }

  /**
   * Detect and analyze suspicious activity patterns
   */
  async getSuspiciousActivity(userId?: string, hours: number = 24): Promise<SuspiciousActivityAnalysis> {
    const params = new URLSearchParams();
    if (userId) params.append('userId', userId);
    params.append('hours', hours.toString());

    const response = await api.get(`/audit/suspicious-activity?${params.toString()}`);
    
    // Convert timestamp strings to Date objects in suspicious patterns
    const suspiciousPatterns = response.data.suspiciousPatterns.map((pattern: any) => ({
      ...pattern,
      attempts: pattern.attempts.map((attempt: any) => ({
        ...attempt,
        timestamp: new Date(attempt.timestamp)
      }))
    }));

    return {
      ...response.data,
      suspiciousPatterns
    };
  }

  /**
   * Generate compliance report for a date range
   */
  async generateComplianceReport(startDate: Date, endDate: Date): Promise<ComplianceReport> {
    const params = new URLSearchParams();
    params.append('startDate', startDate.toISOString());
    params.append('endDate', endDate.toISOString());

    const response = await api.get(`/audit/compliance-report?${params.toString()}`);
    
    // Convert date strings to Date objects
    const report = {
      ...response.data,
      period: {
        start: new Date(response.data.period.start),
        end: new Date(response.data.period.end)
      },
      securityEvents: response.data.securityEvents.map((event: any) => ({
        ...event,
        timestamp: new Date(event.timestamp)
      }))
    };

    return report;
  }

  /**
   * Clean up old audit logs based on retention policy
   */
  async cleanupOldLogs(retentionDays: number): Promise<{ message: string; auditLogsDeleted: number; aiLogsDeleted: number }> {
    const response = await api.post('/audit/cleanup', { retentionDays });
    return response.data;
  }

  /**
   * Get list of available audit actions for filtering
   */
  async getAuditActions(): Promise<{ actions: AuditAction[] }> {
    const response = await api.get('/audit/actions');
    return response.data;
  }

  /**
   * Get list of available audit resources for filtering
   */
  async getAuditResources(): Promise<{ resources: AuditResource[] }> {
    const response = await api.get('/audit/resources');
    return response.data;
  }

  /**
   * Export audit logs as CSV
   */
  async exportAuditLogs(filter: AuditLogFilter): Promise<Blob> {
    const params = new URLSearchParams();
    
    if (filter.userId) params.append('userId', filter.userId);
    if (filter.action) params.append('action', filter.action);
    if (filter.resource) params.append('resource', filter.resource);
    if (filter.success !== undefined) params.append('success', filter.success.toString());
    if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
    if (filter.endDate) params.append('endDate', filter.endDate.toISOString());

    const response = await api.get(`/audit/export?${params.toString()}`, {
      responseType: 'blob'
    });

    return response.data;
  }

  /**
   * Format action name for display
   */
  formatActionName(action: string): string {
    return action.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
  }

  /**
   * Format resource name for display
   */
  formatResourceName(resource: string): string {
    return resource.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
  }

  /**
   * Get action color for UI display
   */
  getActionColor(action: string): string {
    const securityActions = ['UNAUTHORIZED_ACCESS_ATTEMPT', 'PERMISSION_DENIED', 'SUSPICIOUS_ACTIVITY'];
    const authActions = ['LOGIN', 'LOGOUT', 'TOKEN_REFRESH'];
    const createActions = ['USER_CREATE', 'INCIDENT_CREATE', 'TASK_CREATE', 'DOCUMENT_UPLOAD'];
    const deleteActions = ['USER_DELETE', 'INCIDENT_DELETE', 'TASK_DELETE', 'DOCUMENT_DELETE'];

    if (securityActions.includes(action)) return 'text-red-600 bg-red-50';
    if (authActions.includes(action)) return 'text-blue-600 bg-blue-50';
    if (createActions.includes(action)) return 'text-green-600 bg-green-50';
    if (deleteActions.includes(action)) return 'text-orange-600 bg-orange-50';
    
    return 'text-gray-600 bg-gray-50';
  }

  /**
   * Get success status color for UI display
   */
  getSuccessColor(success: boolean): string {
    return success ? 'text-green-600 bg-green-50' : 'text-red-600 bg-red-50';
  }
}

export const auditService = new AuditService();