import { describe, it, expect, beforeEach, vi, Mock } from 'vitest';
import { NotificationService } from '../services/notificationService.js';
import { WebSocketService } from '../services/websocketService.js';
import { AuthorizationService } from '../services/authorizationService.js';
import nodemailer from 'nodemailer';

// Mock dependencies
vi.mock('../services/websocketService.js');
vi.mock('../services/authorizationService.js');
vi.mock('nodemailer');
vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('NotificationService', () => {
  let notificationService: NotificationService;
  let mockWebSocketService: vi.Mocked<WebSocketService>;
  let mockAuthorizationService: vi.Mocked<AuthorizationService>;
  let mockEmailTransporter: any;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    // Create mock instances
    mockWebSocketService = {
      broadcastToUser: vi.fn(),
      broadcastToRole: vi.fn(),
      broadcastToIncident: vi.fn(),
      broadcastCriticalAlert: vi.fn(),
      getUsersByRole: vi.fn(),
    } as any;

    mockAuthorizationService = {
      hasRole: vi.fn(),
      canAccessIncident: vi.fn(),
      canAccessDocument: vi.fn(),
      getUserRole: vi.fn(),
    } as any;

    mockEmailTransporter = {
      sendMail: vi.fn(),
    };

    // Mock nodemailer
    (nodemailer.createTransport as Mock).mockReturnValue(mockEmailTransporter);

    // Set up environment variables for email
    process.env.SMTP_HOST = 'smtp.test.com';
    process.env.SMTP_USER = 'test@test.com';
    process.env.SMTP_PASS = 'password';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'false';

    notificationService = new NotificationService(mockWebSocketService, mockAuthorizationService);
  });

  describe('sendNotification', () => {
    it('should send notification to user with proper authorization', async () => {
      const userId = 'user123';
      const type = 'incident_created';
      const title = 'New Incident';
      const message = 'A new incident has been created';
      const data = { incidentId: 'inc123' };

      mockAuthorizationService.hasRole.mockResolvedValue(true);
      mockAuthorizationService.canAccessIncident.mockResolvedValue(true);
      mockAuthorizationService.getUserRole.mockResolvedValue('security_analyst');

      await notificationService.sendNotification(
        userId,
        type,
        title,
        message,
        data,
        'medium',
        'security_analyst'
      );

      expect(mockWebSocketService.broadcastToUser).toHaveBeenCalledWith(
        userId,
        'notification',
        expect.objectContaining({
          userId,
          type,
          title,
          message,
          data,
          priority: 'medium',
          read: false,
        })
      );
    });

    it('should not send notification if user is not authorized', async () => {
      const userId = 'user123';
      mockAuthorizationService.hasRole.mockResolvedValue(false);

      await notificationService.sendNotification(
        userId,
        'critical_alert',
        'Critical Alert',
        'Test message',
        undefined,
        'critical',
        'security_admin'
      );

      expect(mockWebSocketService.broadcastToUser).not.toHaveBeenCalled();
    });

    it('should send email notification for critical alerts', async () => {
      const userId = 'user123';
      mockAuthorizationService.getUserRole.mockResolvedValue('security_analyst');

      await notificationService.sendNotification(
        userId,
        'critical_alert',
        'Critical Alert',
        'Test critical message',
        undefined,
        'critical'
      );

      expect(mockEmailTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: `user-${userId}@example.com`,
          subject: '[SecureBot] Critical Alert',
          priority: 'high',
        })
      );
    });

    it('should filter sensitive data for security analysts', async () => {
      const userId = 'user123';
      const sensitiveData = {
        incidentId: 'inc123',
        adminNotes: 'Secret admin notes',
        internalComments: 'Internal comments',
        publicInfo: 'Public information',
      };

      mockAuthorizationService.hasRole.mockResolvedValue(true);
      mockAuthorizationService.canAccessIncident.mockResolvedValue(true);
      mockAuthorizationService.getUserRole.mockResolvedValue('security_analyst');

      await notificationService.sendNotification(
        userId,
        'incident_updated',
        'Incident Updated',
        'Test message',
        sensitiveData,
        'medium'
      );

      expect(mockWebSocketService.broadcastToUser).toHaveBeenCalledWith(
        userId,
        'notification',
        expect.objectContaining({
          data: expect.not.objectContaining({
            adminNotes: expect.anything(),
            internalComments: expect.anything(),
          }),
        })
      );
    });
  });

  describe('sendRoleNotification', () => {
    it('should send notifications to all users with specified role', async () => {
      const mockUsers = [
        { userId: 'user1', role: 'security_admin' },
        { userId: 'user2', role: 'security_admin' },
      ];

      mockWebSocketService.getUsersByRole.mockReturnValue(mockUsers);
      mockAuthorizationService.getUserRole.mockResolvedValue('security_admin');

      await notificationService.sendRoleNotification(
        'security_admin',
        'critical_alert',
        'System Alert',
        'Test role notification'
      );

      expect(mockWebSocketService.broadcastToRole).toHaveBeenCalledWith(
        'security_admin',
        'notification',
        expect.objectContaining({
          type: 'critical_alert',
          title: 'System Alert',
          message: 'Test role notification',
        })
      );
    });
  });

  describe('sendIncidentNotification', () => {
    it('should broadcast notification to incident room', async () => {
      const incidentId = 'inc123';

      await notificationService.sendIncidentNotification(
        incidentId,
        'incident_updated',
        'Incident Updated',
        'Status changed to resolved'
      );

      expect(mockWebSocketService.broadcastToIncident).toHaveBeenCalledWith(
        incidentId,
        'notification',
        expect.objectContaining({
          type: 'incident_updated',
          title: 'Incident Updated',
          message: 'Status changed to resolved',
          incidentId,
        })
      );
    });
  });

  describe('sendCriticalAlert', () => {
    it('should send critical alert to security admins and incident managers', async () => {
      const mockAdmins = [{ userId: 'admin1', role: 'security_admin' }];
      const mockManagers = [{ userId: 'manager1', role: 'incident_manager' }];

      mockWebSocketService.getUsersByRole
        .mockReturnValueOnce(mockAdmins)
        .mockReturnValueOnce(mockManagers);
      mockAuthorizationService.getUserRole.mockResolvedValue('security_admin');

      await notificationService.sendCriticalAlert(
        'Security Breach',
        'Unauthorized access detected'
      );

      expect(mockWebSocketService.broadcastCriticalAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'critical_alert',
          title: 'Security Breach',
          message: 'Unauthorized access detected',
          priority: 'critical',
        })
      );
    });
  });

  describe('notification management', () => {
    beforeEach(async () => {
      // Add some test notifications
      mockAuthorizationService.hasRole.mockResolvedValue(true);
      mockAuthorizationService.getUserRole.mockResolvedValue('security_analyst');
      
      await notificationService.sendNotification(
        'user123',
        'incident_created',
        'Test Notification 1',
        'Message 1'
      );
      
      await notificationService.sendNotification(
        'user123',
        'task_assigned',
        'Test Notification 2',
        'Message 2'
      );
    });

    it('should retrieve user notifications with authorization', async () => {
      mockAuthorizationService.hasRole.mockResolvedValue(true);
      mockAuthorizationService.canAccessIncident.mockResolvedValue(true);
      mockAuthorizationService.getUserRole.mockResolvedValue('security_analyst');

      const notifications = await notificationService.getUserNotificationsAuthorized('user123');

      expect(notifications).toHaveLength(2);
      expect(notifications[0].title).toBe('Test Notification 1'); // Most recent first
      expect(notifications[1].title).toBe('Test Notification 2');
    });

    it('should filter out unauthorized notifications', async () => {
      // Add notification with incident data
      mockAuthorizationService.hasRole.mockResolvedValue(true);
      mockAuthorizationService.canAccessIncident.mockResolvedValue(true);
      mockAuthorizationService.getUserRole.mockResolvedValue('security_analyst');
      
      await notificationService.sendNotification(
        'user123',
        'incident_updated',
        'Restricted Notification',
        'Message',
        { incidentId: 'restricted-inc' }
      );

      // Now mock that user can't access this specific incident
      mockAuthorizationService.canAccessIncident.mockImplementation((userId, incidentId) => {
        return Promise.resolve(incidentId !== 'restricted-inc');
      });

      const notifications = await notificationService.getUserNotificationsAuthorized('user123');

      // Should only return the 2 original notifications, not the restricted one
      expect(notifications).toHaveLength(2);
      expect(notifications.find(n => n.title === 'Restricted Notification')).toBeUndefined();
    });

    it('should mark notification as read', () => {
      const notifications = notificationService.getUserNotifications('user123');
      const notificationId = notifications[0].id;

      const success = notificationService.markNotificationAsRead('user123', notificationId);

      expect(success).toBe(true);
      
      const updatedNotifications = notificationService.getUserNotifications('user123');
      const updatedNotification = updatedNotifications.find(n => n.id === notificationId);
      expect(updatedNotification?.read).toBe(true);
    });

    it('should mark all notifications as read', () => {
      notificationService.markAllNotificationsAsRead('user123');

      const notifications = notificationService.getUserNotifications('user123');
      expect(notifications.every(n => n.read)).toBe(true);
    });

    it('should delete notification', () => {
      const notifications = notificationService.getUserNotifications('user123');
      const notificationId = notifications[0].id;

      const success = notificationService.deleteNotification('user123', notificationId);

      expect(success).toBe(true);
      
      const updatedNotifications = notificationService.getUserNotifications('user123');
      expect(updatedNotifications).toHaveLength(1);
      expect(updatedNotifications.find(n => n.id === notificationId)).toBeUndefined();
    });

    it('should return only unread notifications when requested', () => {
      const notifications = notificationService.getUserNotifications('user123');
      notificationService.markNotificationAsRead('user123', notifications[0].id);

      const unreadNotifications = notificationService.getUserNotifications('user123', true);

      expect(unreadNotifications).toHaveLength(1);
      expect(unreadNotifications[0].read).toBe(false);
    });
  });

  describe('cleanup', () => {
    it('should remove expired notifications', async () => {
      // Create notification with short expiration
      mockAuthorizationService.getUserRole.mockResolvedValue('security_analyst');
      
      await notificationService.sendNotification(
        'user123',
        'incident_created',
        'Test Notification',
        'Message',
        undefined,
        'low' // Low priority has 7 days expiration
      );

      // Mock expired date
      const notifications = notificationService.getUserNotifications('user123');
      const notification = notifications[0];
      notification.expiresAt = new Date(Date.now() - 1000); // Expired 1 second ago

      notificationService.cleanupExpiredNotifications();

      const remainingNotifications = notificationService.getUserNotifications('user123');
      expect(remainingNotifications).toHaveLength(0);
    });
  });

  describe('email service initialization', () => {
    it('should initialize email service when SMTP config is provided', () => {
      expect(nodemailer.createTransport).toHaveBeenCalledWith({
        host: 'smtp.test.com',
        port: 587,
        secure: false,
        auth: {
          user: 'test@test.com',
          pass: 'password',
        },
      });
    });

    it('should handle missing email configuration gracefully', () => {
      delete process.env.SMTP_HOST;
      
      // Create new service instance without email config
      const serviceWithoutEmail = new NotificationService(mockWebSocketService, mockAuthorizationService);
      
      // Should not throw error and should log warning
      expect(serviceWithoutEmail).toBeDefined();
    });
  });
});