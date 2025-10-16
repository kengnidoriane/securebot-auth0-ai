import { Request } from 'express';
import { AuditLogRepository } from '../repositories/AuditLogRepository';
import { RepositoryFactory } from '../repositories/RepositoryFactory';
import { 
  AuditLog, 
  CreateAuditLogData, 
  AuditLogFilter,
  AIInteractionLog,
  CreateAIInteractionLogData,
  AIInteractionLogFilter,
  AuditAction,
  AuditResource
} from '../models/AuditLog';
import { logger } from '../utils/logger';

export class AuditService {
  private auditLogRepository: AuditLogRepository;

  constructor() {
    this.auditLogRepository = RepositoryFactory.getInstance().getAuditLogRepository();
  }

  // Core audit logging methods
  async logAction(
    userId: string,
    action: AuditAction,
    resource: AuditResource,
    req: Request,
    success: boolean = true,
    details?: Record<string, any>
  ): Promise<AuditLog> {
    try {
      const auditData: CreateAuditLogData = {
        userId,
        action,
        resource,
        ipAddress: this.getClientIP(req),
        userAgent: req.get('User-Agent') || 'Unknown',
        success,
        details: details || {}
      };

      const auditLog = await this.auditLogRepository.createAuditLog(auditData);
      
      // Log to application logger as well for immediate visibility
      logger.info('Audit log created', {
        auditLogId: auditLog.id,
        userId,
        action,
        resource,
        success
      });

      return auditLog;
    } catch (error) {
      logger.error('Failed to create audit log', {
        userId,
        action,
        resource,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  async logAIInteraction(data: CreateAIInteractionLogData): Promise<AIInteractionLog> {
    try {
      const aiLog = await this.auditLogRepository.createAIInteractionLog(data);
      
      logger.info('AI interaction logged', {
        aiLogId: aiLog.id,
        userId: data.userId,
        sessionId: data.sessionId,
        toolsUsed: data.toolsUsed,
        responseTime: data.responseTime
      });

      return aiLog;
    } catch (error) {
      logger.error('Failed to log AI interaction', {
        userId: data.userId,
        sessionId: data.sessionId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  // Convenience methods for common audit actions
  async logLogin(userId: string, req: Request, success: boolean = true): Promise<AuditLog> {
    return this.logAction(userId, AuditAction.LOGIN, AuditResource.USER, req, success);
  }

  async logLogout(userId: string, req: Request): Promise<AuditLog> {
    return this.logAction(userId, AuditAction.LOGOUT, AuditResource.USER, req, true);
  }

  async logUnauthorizedAccess(userId: string, req: Request, resource: AuditResource, details?: Record<string, any>): Promise<AuditLog> {
    return this.logAction(userId, AuditAction.UNAUTHORIZED_ACCESS_ATTEMPT, resource, req, false, details);
  }

  async logPermissionDenied(userId: string, req: Request, resource: AuditResource, details?: Record<string, any>): Promise<AuditLog> {
    return this.logAction(userId, AuditAction.PERMISSION_DENIED, resource, req, false, details);
  }

  async logIncidentAction(userId: string, action: AuditAction, req: Request, incidentId: string, success: boolean = true): Promise<AuditLog> {
    return this.logAction(userId, action, AuditResource.INCIDENT, req, success, { incidentId });
  }

  async logDocumentAction(userId: string, action: AuditAction, req: Request, documentId: string, success: boolean = true): Promise<AuditLog> {
    return this.logAction(userId, action, AuditResource.DOCUMENT, req, success, { documentId });
  }

  // Query methods
  async getAuditLogs(filter: AuditLogFilter): Promise<{ logs: AuditLog[]; total: number }> {
    const [logs, total] = await Promise.all([
      this.auditLogRepository.getAuditLogs(filter),
      this.auditLogRepository.getAuditLogCount(filter)
    ]);

    return { logs, total };
  }

  async getAIInteractionLogs(filter: AIInteractionLogFilter): Promise<{ logs: AIInteractionLog[]; total: number }> {
    const [logs, total] = await Promise.all([
      this.auditLogRepository.getAIInteractionLogs(filter),
      this.auditLogRepository.getAIInteractionLogCount(filter)
    ]);

    return { logs, total };
  }

  async getUserActivity(userId: string, days: number = 30): Promise<any> {
    return this.auditLogRepository.getUserActivityStats(userId, days);
  }

  async getSecurityIncidents(days: number = 7): Promise<AuditLog[]> {
    return this.auditLogRepository.getSecurityIncidents(days);
  }

  async getSystemActivitySummary(days: number = 7): Promise<any> {
    return this.auditLogRepository.getSystemActivitySummary(days);
  }

  // Security analysis methods
  async detectSuspiciousActivity(userId?: string, hours: number = 24): Promise<any> {
    const startDate = new Date();
    startDate.setHours(startDate.getHours() - hours);

    const filter: AuditLogFilter = {
      startDate,
      success: false
    };

    if (userId) {
      filter.userId = userId;
    }

    const failedAttempts = await this.auditLogRepository.getAuditLogs(filter);

    // Group by user and IP to detect patterns
    const suspiciousPatterns = this.analyzeSuspiciousPatterns(failedAttempts);

    return {
      period: `${hours} hours`,
      totalFailedAttempts: failedAttempts.length,
      suspiciousPatterns,
      recommendations: this.generateSecurityRecommendations(suspiciousPatterns)
    };
  }

  async generateComplianceReport(startDate: Date, endDate: Date): Promise<any> {
    const filter: AuditLogFilter = {
      startDate,
      endDate
    };

    const [auditLogs, aiLogs] = await Promise.all([
      this.auditLogRepository.getAuditLogs({ ...filter, limit: 10000 }),
      this.auditLogRepository.getAIInteractionLogs({ ...filter, limit: 10000 })
    ]);

    return {
      period: {
        start: startDate,
        end: endDate
      },
      summary: {
        totalAuditEvents: auditLogs.length,
        totalAIInteractions: aiLogs.length,
        uniqueUsers: new Set(auditLogs.map(log => log.userId)).size,
        failedActions: auditLogs.filter(log => !log.success).length
      },
      actionBreakdown: this.groupByAction(auditLogs),
      userActivity: this.groupByUser(auditLogs),
      aiToolUsage: this.analyzeAIToolUsage(aiLogs),
      securityEvents: auditLogs.filter(log => 
        !log.success || 
        [AuditAction.UNAUTHORIZED_ACCESS_ATTEMPT, AuditAction.PERMISSION_DENIED, AuditAction.SUSPICIOUS_ACTIVITY]
          .includes(log.action as AuditAction)
      )
    };
  }

  // Retention management
  async cleanupOldLogs(retentionDays: number = 90): Promise<{ auditLogsDeleted: number; aiLogsDeleted: number }> {
    logger.info(`Starting audit log cleanup for logs older than ${retentionDays} days`);
    
    const result = await this.auditLogRepository.cleanupOldLogs(retentionDays);
    
    logger.info('Audit log cleanup completed', result);
    
    return result;
  }

  // Helper methods
  private getClientIP(req: Request): string {
    return (
      req.ip ||
      req.connection.remoteAddress ||
      req.socket.remoteAddress ||
      (req.connection as any)?.socket?.remoteAddress ||
      'Unknown'
    );
  }

  private analyzeSuspiciousPatterns(failedAttempts: AuditLog[]): any[] {
    const patterns: Map<string, any> = new Map();

    failedAttempts.forEach(attempt => {
      const key = `${attempt.userId}-${attempt.ipAddress}`;
      
      if (!patterns.has(key)) {
        patterns.set(key, {
          userId: attempt.userId,
          ipAddress: attempt.ipAddress,
          attempts: [],
          count: 0
        });
      }

      const pattern = patterns.get(key)!;
      pattern.attempts.push(attempt);
      pattern.count++;
    });

    // Filter patterns that might be suspicious (more than 5 failed attempts)
    return Array.from(patterns.values())
      .filter(pattern => pattern.count >= 5)
      .sort((a, b) => b.count - a.count);
  }

  private generateSecurityRecommendations(suspiciousPatterns: any[]): string[] {
    const recommendations: string[] = [];

    if (suspiciousPatterns.length > 0) {
      recommendations.push('Consider implementing account lockout policies');
      recommendations.push('Review and potentially block suspicious IP addresses');
      recommendations.push('Enable additional monitoring for affected user accounts');
    }

    if (suspiciousPatterns.some(p => p.count > 10)) {
      recommendations.push('Investigate potential brute force attacks');
      recommendations.push('Consider implementing CAPTCHA for repeated failed attempts');
    }

    return recommendations;
  }

  private groupByAction(logs: AuditLog[]): Record<string, number> {
    return logs.reduce((acc, log) => {
      acc[log.action] = (acc[log.action] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  }

  private groupByUser(logs: AuditLog[]): Record<string, number> {
    return logs.reduce((acc, log) => {
      acc[log.userId] = (acc[log.userId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  }

  private analyzeAIToolUsage(logs: AIInteractionLog[]): Record<string, number> {
    const toolUsage: Record<string, number> = {};
    
    logs.forEach(log => {
      log.toolsUsed.forEach(tool => {
        toolUsage[tool] = (toolUsage[tool] || 0) + 1;
      });
    });

    return toolUsage;
  }
}

// Singleton instance
export const auditService = new AuditService();