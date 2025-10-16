import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Request } from 'express';
import { AuditService } from '../services/auditService.js';
import { AuditAction, AuditResource } from '../models/AuditLog.js';
import { RepositoryFactory } from '../repositories/RepositoryFactory.js';

// Mock the repository factory
vi.mock('../repositories/RepositoryFactory.js');
vi.mock('../utils/logger.js');

describe('AuditService', () => {
  let auditService: AuditService;
  let mockAuditLogRepository: any;
  let mockRequest: Partial<Request>;

  beforeEach(() => {
    // Create mock repository
    mockAuditLogRepository = {
      createAuditLog: vi.fn(),
      createAIInteractionLog: vi.fn(),
      getAuditLogs: vi.fn(),
      getAuditLogCount: vi.fn(),
      getAIInteractionLogs: vi.fn(),
      getAIInteractionLogCount: vi.fn(),
      getUserActivityStats: vi.fn(),
      getSecurityIncidents: vi.fn(),
      getSystemActivitySummary: vi.fn(),
      cleanupOldLogs: vi.fn()
    };

    // Mock RepositoryFactory
    vi.mocked(RepositoryFactory.getAuditLogRepository).mockReturnValue(mockAuditLogRepository);

    auditService = new AuditService();

    // Mock request object
    mockRequest = {
      ip: '192.168.1.1',
      get: vi.fn().mockReturnValue('Mozilla/5.0'),
      connection: { remoteAddress: '192.168.1.1' }
    } as any;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('logAction', () => {
    it('should create audit log successfully', async () => {
      const mockAuditLog = {
        id: 'audit-1',
        userId: 'user-1',
        action: AuditAction.LOGIN,
        resource: AuditResource.USER,
        timestamp: new Date(),
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        success: true,
        details: {}
      };

      mockAuditLogRepository.createAuditLog.mockResolvedValue(mockAuditLog);

      const result = await auditService.logAction(
        'user-1',
        AuditAction.LOGIN,
        AuditResource.USER,
        mockRequest as Request,
        true,
        { sessionId: 'session-1' }
      );

      expect(mockAuditLogRepository.createAuditLog).toHaveBeenCalledWith({
        userId: 'user-1',
        action: AuditAction.LOGIN,
        resource: AuditResource.USER,
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        success: true,
        details: { sessionId: 'session-1' }
      });

      expect(result).toEqual(mockAuditLog);
    });

    it('should handle missing user agent gracefully', async () => {
      const mockRequestNoUA = {
        ...mockRequest,
        get: vi.fn().mockReturnValue(undefined)
      } as any;

      const mockAuditLog = {
        id: 'audit-1',
        userId: 'user-1',
        action: AuditAction.LOGIN,
        resource: AuditResource.USER,
        timestamp: new Date(),
        ipAddress: '192.168.1.1',
        userAgent: 'Unknown',
        success: true,
        details: {}
      };

      mockAuditLogRepository.createAuditLog.mockResolvedValue(mockAuditLog);

      await auditService.logAction(
        'user-1',
        AuditAction.LOGIN,
        AuditResource.USER,
        mockRequestNoUA,
        true
      );

      expect(mockAuditLogRepository.createAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userAgent: 'Unknown'
        })
      );
    });

    it('should throw error when repository fails', async () => {
      mockAuditLogRepository.createAuditLog.mockRejectedValue(new Error('Database error'));

      await expect(
        auditService.logAction(
          'user-1',
          AuditAction.LOGIN,
          AuditResource.USER,
          mockRequest as Request
        )
      ).rejects.toThrow('Database error');
    });
  });

  describe('logAIInteraction', () => {
    it('should create AI interaction log successfully', async () => {
      const mockAILog = {
        id: 'ai-1',
        userId: 'user-1',
        sessionId: 'session-1',
        query: 'What are the recent incidents?',
        response: 'Here are the recent incidents...',
        toolsUsed: ['siem', 'ticketing'],
        knowledgeAccessed: ['incident-kb'],
        timestamp: new Date(),
        responseTime: 1500
      };

      mockAuditLogRepository.createAIInteractionLog.mockResolvedValue(mockAILog);

      const result = await auditService.logAIInteraction({
        userId: 'user-1',
        sessionId: 'session-1',
        query: 'What are the recent incidents?',
        response: 'Here are the recent incidents...',
        toolsUsed: ['siem', 'ticketing'],
        knowledgeAccessed: ['incident-kb'],
        responseTime: 1500
      });

      expect(mockAuditLogRepository.createAIInteractionLog).toHaveBeenCalledWith({
        userId: 'user-1',
        sessionId: 'session-1',
        query: 'What are the recent incidents?',
        response: 'Here are the recent incidents...',
        toolsUsed: ['siem', 'ticketing'],
        knowledgeAccessed: ['incident-kb'],
        responseTime: 1500
      });

      expect(result).toEqual(mockAILog);
    });
  });

  describe('convenience methods', () => {
    it('should log login successfully', async () => {
      const mockAuditLog = { id: 'audit-1' };
      mockAuditLogRepository.createAuditLog.mockResolvedValue(mockAuditLog);

      const result = await auditService.logLogin('user-1', mockRequest as Request, true);

      expect(mockAuditLogRepository.createAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          action: AuditAction.LOGIN,
          resource: AuditResource.USER,
          success: true
        })
      );

      expect(result).toEqual(mockAuditLog);
    });

    it('should log unauthorized access', async () => {
      const mockAuditLog = { id: 'audit-1' };
      mockAuditLogRepository.createAuditLog.mockResolvedValue(mockAuditLog);

      const result = await auditService.logUnauthorizedAccess(
        'user-1',
        mockRequest as Request,
        AuditResource.INCIDENT,
        { attemptedAction: 'view_confidential' }
      );

      expect(mockAuditLogRepository.createAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          action: AuditAction.UNAUTHORIZED_ACCESS_ATTEMPT,
          resource: AuditResource.INCIDENT,
          success: false,
          details: { attemptedAction: 'view_confidential' }
        })
      );

      expect(result).toEqual(mockAuditLog);
    });

    it('should log incident action', async () => {
      const mockAuditLog = { id: 'audit-1' };
      mockAuditLogRepository.createAuditLog.mockResolvedValue(mockAuditLog);

      const result = await auditService.logIncidentAction(
        'user-1',
        AuditAction.INCIDENT_CREATE,
        mockRequest as Request,
        'incident-1'
      );

      expect(mockAuditLogRepository.createAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          action: AuditAction.INCIDENT_CREATE,
          resource: AuditResource.INCIDENT,
          success: true,
          details: { incidentId: 'incident-1' }
        })
      );

      expect(result).toEqual(mockAuditLog);
    });
  });

  describe('query methods', () => {
    it('should get audit logs with pagination', async () => {
      const mockLogs = [{ id: 'audit-1' }, { id: 'audit-2' }];
      const mockTotal = 10;

      mockAuditLogRepository.getAuditLogs.mockResolvedValue(mockLogs);
      mockAuditLogRepository.getAuditLogCount.mockResolvedValue(mockTotal);

      const result = await auditService.getAuditLogs({
        userId: 'user-1',
        limit: 5,
        offset: 0
      });

      expect(result).toEqual({
        logs: mockLogs,
        total: mockTotal
      });

      expect(mockAuditLogRepository.getAuditLogs).toHaveBeenCalledWith({
        userId: 'user-1',
        limit: 5,
        offset: 0
      });
    });

    it('should get AI interaction logs', async () => {
      const mockLogs = [{ id: 'ai-1' }, { id: 'ai-2' }];
      const mockTotal = 5;

      mockAuditLogRepository.getAIInteractionLogs.mockResolvedValue(mockLogs);
      mockAuditLogRepository.getAIInteractionLogCount.mockResolvedValue(mockTotal);

      const result = await auditService.getAIInteractionLogs({
        sessionId: 'session-1',
        limit: 10
      });

      expect(result).toEqual({
        logs: mockLogs,
        total: mockTotal
      });
    });

    it('should get user activity stats', async () => {
      const mockStats = {
        auditActions: [{ action: 'LOGIN', _count: { action: 5 } }],
        aiInteractions: [{ toolsUsed: ['siem'], _count: { toolsUsed: 3 } }],
        period: '30 days'
      };

      mockAuditLogRepository.getUserActivityStats.mockResolvedValue(mockStats);

      const result = await auditService.getUserActivity('user-1', 30);

      expect(result).toEqual(mockStats);
      expect(mockAuditLogRepository.getUserActivityStats).toHaveBeenCalledWith('user-1', 30);
    });
  });

  describe('security analysis', () => {
    it('should detect suspicious activity patterns', async () => {
      const mockFailedAttempts = [
        {
          id: 'audit-1',
          userId: 'user-1',
          ipAddress: '192.168.1.100',
          action: AuditAction.LOGIN,
          success: false,
          timestamp: new Date()
        },
        {
          id: 'audit-2',
          userId: 'user-1',
          ipAddress: '192.168.1.100',
          action: AuditAction.LOGIN,
          success: false,
          timestamp: new Date()
        }
      ];

      mockAuditLogRepository.getAuditLogs.mockResolvedValue(mockFailedAttempts);

      const result = await auditService.detectSuspiciousActivity('user-1', 24);

      expect(result).toHaveProperty('period', '24 hours');
      expect(result).toHaveProperty('totalFailedAttempts', 2);
      expect(result).toHaveProperty('suspiciousPatterns');
      expect(result).toHaveProperty('recommendations');

      expect(mockAuditLogRepository.getAuditLogs).toHaveBeenCalledWith({
        startDate: expect.any(Date),
        success: false,
        userId: 'user-1'
      });
    });

    it('should generate compliance report', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');
      
      const mockAuditLogs = [
        { id: 'audit-1', userId: 'user-1', action: AuditAction.LOGIN, success: true },
        { id: 'audit-2', userId: 'user-2', action: AuditAction.INCIDENT_VIEW, success: false }
      ];
      
      const mockAILogs = [
        { id: 'ai-1', userId: 'user-1', toolsUsed: ['siem'] }
      ];

      mockAuditLogRepository.getAuditLogs.mockResolvedValue(mockAuditLogs);
      mockAuditLogRepository.getAIInteractionLogs.mockResolvedValue(mockAILogs);

      const result = await auditService.generateComplianceReport(startDate, endDate);

      expect(result).toHaveProperty('period');
      expect(result).toHaveProperty('summary');
      expect(result).toHaveProperty('actionBreakdown');
      expect(result).toHaveProperty('userActivity');
      expect(result).toHaveProperty('aiToolUsage');
      expect(result).toHaveProperty('securityEvents');

      expect(result.summary.totalAuditEvents).toBe(2);
      expect(result.summary.totalAIInteractions).toBe(1);
      expect(result.summary.uniqueUsers).toBe(2);
      expect(result.summary.failedActions).toBe(1);
    });
  });

  describe('cleanup', () => {
    it('should cleanup old logs successfully', async () => {
      const mockResult = {
        auditLogsDeleted: 100,
        aiLogsDeleted: 50
      };

      mockAuditLogRepository.cleanupOldLogs.mockResolvedValue(mockResult);

      const result = await auditService.cleanupOldLogs(90);

      expect(result).toEqual(mockResult);
      expect(mockAuditLogRepository.cleanupOldLogs).toHaveBeenCalledWith(90);
    });
  });
});