import { BaseRepositoryImpl, AuthorizationContext } from './base/BaseRepository.js';
import { prisma } from '../utils/database.js';
import { logger } from '../utils/logger.js';
import { 
  AuditLog, 
  CreateAuditLogData, 
  AuditLogFilter,
  AIInteractionLog,
  CreateAIInteractionLogData,
  AIInteractionLogFilter
} from '../models/AuditLog.js';

export class AuditLogRepository extends BaseRepositoryImpl<AuditLog> {
  protected checkReadPermission(auditLog: AuditLog, context: AuthorizationContext): boolean {
    // Security admins can read all audit logs
    if (context.userRole.role === 'security_admin') {
      return true;
    }

    // Users can read their own audit logs
    if (auditLog.userId === context.userId) {
      return true;
    }

    // Incident managers can read audit logs for their team members
    if (context.userRole.role === 'incident_manager') {
      // This would require additional logic to check if the user is in the same department
      // For now, we'll allow incident managers to read audit logs
      return true;
    }

    return false;
  }

  protected checkWritePermission(auditLog: AuditLog | null, context: AuthorizationContext): boolean {
    // Only the system can create audit logs, but we'll allow it for service operations
    return true;
  }

  protected checkDeletePermission(auditLog: AuditLog, context: AuthorizationContext): boolean {
    // Only security admins can delete audit logs
    return context.userRole.role === 'security_admin';
  }

  // Override base methods since audit logs have special handling
  async findById(id: string, context: AuthorizationContext): Promise<AuditLog | null> {
    const auditLog = await this.getAuditLogById(id);
    if (!auditLog || !this.checkReadPermission(auditLog, context)) {
      return null;
    }
    return auditLog;
  }

  async findMany(filters: any, context: AuthorizationContext): Promise<AuditLog[]> {
    const result = await this.getAuditLogs(filters);
    return this.filterByAuthorization(result, context);
  }

  async create(data: Partial<AuditLog>, context: AuthorizationContext): Promise<AuditLog> {
    throw new Error('Use createAuditLog method instead');
  }

  async update(id: string, data: Partial<AuditLog>, context: AuthorizationContext): Promise<AuditLog> {
    throw new Error('Audit logs cannot be updated');
  }

  async delete(id: string, context: AuthorizationContext): Promise<boolean> {
    const auditLog = await this.getAuditLogById(id);
    if (!auditLog || !this.checkDeletePermission(auditLog, context)) {
      return false;
    }
    
    await prisma.auditLog.delete({ where: { id } });
    return true;
  }

  async createAuditLog(data: CreateAuditLogData): Promise<AuditLog> {
    const auditLog = await prisma.auditLog.create({
      data: {
        userId: data.userId,
        action: data.action,
        resource: data.resource,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        success: data.success,
        details: data.details || {},
        timestamp: new Date()
      }
    });

    return {
      ...auditLog,
      details: (auditLog.details as Record<string, any>) || {}
    };
  }

  async getAuditLogs(filter: AuditLogFilter): Promise<AuditLog[]> {
    const where: any = {};

    if (filter.userId) where.userId = filter.userId;
    if (filter.action) where.action = filter.action;
    if (filter.resource) where.resource = filter.resource;
    if (filter.success !== undefined) where.success = filter.success;
    
    if (filter.startDate || filter.endDate) {
      where.timestamp = {};
      if (filter.startDate) where.timestamp.gte = filter.startDate;
      if (filter.endDate) where.timestamp.lte = filter.endDate;
    }

    const auditLogs = await prisma.auditLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: filter.limit || 100,
      skip: filter.offset || 0,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true
          }
        }
      }
    });

    return auditLogs.map(log => ({
      ...log,
      details: (log.details as Record<string, any>) || {}
    }));
  }

  async getAuditLogById(id: string): Promise<AuditLog | null> {
    const auditLog = await prisma.auditLog.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true
          }
        }
      }
    });

    if (!auditLog) return null;

    return {
      ...auditLog,
      details: (auditLog.details as Record<string, any>) || {}
    };
  }

  async getAuditLogCount(filter: AuditLogFilter): Promise<number> {
    const where: any = {};

    if (filter.userId) where.userId = filter.userId;
    if (filter.action) where.action = filter.action;
    if (filter.resource) where.resource = filter.resource;
    if (filter.success !== undefined) where.success = filter.success;
    
    if (filter.startDate || filter.endDate) {
      where.timestamp = {};
      if (filter.startDate) where.timestamp.gte = filter.startDate;
      if (filter.endDate) where.timestamp.lte = filter.endDate;
    }

    return await prisma.auditLog.count({ where });
  }

  async createAIInteractionLog(data: CreateAIInteractionLogData): Promise<AIInteractionLog> {
    const aiLog = await prisma.aIInteractionLog.create({
      data: {
        userId: data.userId,
        sessionId: data.sessionId,
        query: data.query,
        response: data.response,
        toolsUsed: data.toolsUsed,
        knowledgeAccessed: data.knowledgeAccessed,
        responseTime: data.responseTime,
        timestamp: new Date()
      }
    });

    return aiLog;
  }

  async getAIInteractionLogs(filter: AIInteractionLogFilter): Promise<AIInteractionLog[]> {
    const where: any = {};

    if (filter.userId) where.userId = filter.userId;
    if (filter.sessionId) where.sessionId = filter.sessionId;
    if (filter.toolsUsed && filter.toolsUsed.length > 0) {
      where.toolsUsed = {
        hasSome: filter.toolsUsed
      };
    }
    
    if (filter.startDate || filter.endDate) {
      where.timestamp = {};
      if (filter.startDate) where.timestamp.gte = filter.startDate;
      if (filter.endDate) where.timestamp.lte = filter.endDate;
    }

    const aiLogs = await prisma.aIInteractionLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: filter.limit || 100,
      skip: filter.offset || 0,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true
          }
        }
      }
    });

    return aiLogs;
  }

  async getAIInteractionLogCount(filter: AIInteractionLogFilter): Promise<number> {
    const where: any = {};

    if (filter.userId) where.userId = filter.userId;
    if (filter.sessionId) where.sessionId = filter.sessionId;
    if (filter.toolsUsed && filter.toolsUsed.length > 0) {
      where.toolsUsed = {
        hasSome: filter.toolsUsed
      };
    }
    
    if (filter.startDate || filter.endDate) {
      where.timestamp = {};
      if (filter.startDate) where.timestamp.gte = filter.startDate;
      if (filter.endDate) where.timestamp.lte = filter.endDate;
    }

    return await prisma.aIInteractionLog.count({ where });
  }

  // Analytics methods
  async getUserActivityStats(userId: string, days: number = 30): Promise<any> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [auditStats, aiStats] = await Promise.all([
      prisma.auditLog.groupBy({
        by: ['action'],
        where: {
          userId,
          timestamp: { gte: startDate }
        },
        _count: { action: true }
      }),
      prisma.aIInteractionLog.groupBy({
        by: ['toolsUsed'],
        where: {
          userId,
          timestamp: { gte: startDate }
        },
        _count: { toolsUsed: true }
      })
    ]);

    return {
      auditActions: auditStats,
      aiInteractions: aiStats,
      period: `${days} days`
    };
  }

  async getSecurityIncidents(days: number = 7): Promise<AuditLog[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const logs = await prisma.auditLog.findMany({
      where: {
        timestamp: { gte: startDate },
        OR: [
          { success: false },
          { action: { in: ['UNAUTHORIZED_ACCESS_ATTEMPT', 'PERMISSION_DENIED', 'SUSPICIOUS_ACTIVITY'] } }
        ]
      },
      orderBy: { timestamp: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true
          }
        }
      }
    });

    return logs.map(log => ({
      ...log,
      details: (log.details as Record<string, any>) || {}
    }));
  }

  async getSystemActivitySummary(days: number = 7): Promise<any> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [totalActions, failedActions, uniqueUsers, topActions] = await Promise.all([
      prisma.auditLog.count({
        where: { timestamp: { gte: startDate } }
      }),
      prisma.auditLog.count({
        where: { 
          timestamp: { gte: startDate },
          success: false 
        }
      }),
      prisma.auditLog.findMany({
        where: { timestamp: { gte: startDate } },
        select: { userId: true },
        distinct: ['userId']
      }),
      prisma.auditLog.groupBy({
        by: ['action'],
        where: { timestamp: { gte: startDate } },
        _count: { action: true },
        orderBy: { _count: { action: 'desc' } },
        take: 10
      })
    ]);

    return {
      totalActions,
      failedActions,
      uniqueUsers: uniqueUsers.length,
      topActions,
      period: `${days} days`
    };
  }

  // Retention policy methods
  async cleanupOldLogs(retentionDays: number = 90): Promise<{ auditLogsDeleted: number; aiLogsDeleted: number }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const [auditResult, aiResult] = await Promise.all([
      prisma.auditLog.deleteMany({
        where: { timestamp: { lt: cutoffDate } }
      }),
      prisma.aIInteractionLog.deleteMany({
        where: { timestamp: { lt: cutoffDate } }
      })
    ]);

    return {
      auditLogsDeleted: auditResult.count,
      aiLogsDeleted: aiResult.count
    };
  }
}