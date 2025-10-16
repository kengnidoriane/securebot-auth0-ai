import { WebSocketService } from './websocketService.js';
import { logger } from '../utils/logger.js';
import { AuthorizationService } from './authorizationService.js';
import nodemailer from 'nodemailer';

export interface NotificationPreferences {
  email: boolean;
  inApp: boolean;
  criticalOnly: boolean;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'incident_created' | 'incident_updated' | 'critical_alert' | 'task_assigned' | 'comment_added';
  title: string;
  message: string;
  data?: any;
  priority: 'low' | 'medium' | 'high' | 'critical';
  read: boolean;
  createdAt: Date;
  expiresAt?: Date;
}

export interface EmailNotification {
  to: string;
  subject: string;
  html: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export class NotificationService {
  private websocketService: WebSocketService;
  private authorizationService: AuthorizationService;
  private emailTransporter: nodemailer.Transporter | null = null;
  private notifications: Map<string, Notification[]> = new Map();

  constructor(websocketService: WebSocketService, authorizationService: AuthorizationService) {
    this.websocketService = websocketService;
    this.authorizationService = authorizationService;
    this.initializeEmailService();
  }

  private initializeEmailService() {
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      this.emailTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      logger.info('Email notification service initialized');
    } else {
      logger.warn('Email configuration not found, email notifications disabled');
    }
  }

  // Create and send notifications with authorization checks
  async sendNotification(
    userId: string,
    type: Notification['type'],
    title: string,
    message: string,
    data?: any,
    priority: Notification['priority'] = 'medium',
    requiredRole?: string
  ): Promise<void> {
    // Check if user is authorized to receive this notification
    if (requiredRole && !await this.isUserAuthorizedForNotification(userId, requiredRole, data)) {
      logger.warn(`User ${userId} not authorized for notification type ${type}`);
      return;
    }

    // Filter sensitive data based on user role
    const filteredData = await this.filterNotificationData(userId, data);

    const notification: Notification = {
      id: this.generateId(),
      userId,
      type,
      title,
      message,
      data: filteredData,
      priority,
      read: false,
      createdAt: new Date(),
      expiresAt: this.getExpirationDate(priority),
    };

    // Store notification
    this.storeNotification(notification);

    // Send in-app notification via WebSocket
    this.websocketService.broadcastToUser(userId, 'notification', notification);

    // Send email notification for critical alerts
    if (priority === 'critical') {
      await this.sendEmailNotification(userId, notification);
    }

    logger.info(`Notification sent to user ${userId}: ${title}`);
  }

  // Role-based notifications
  async sendRoleNotification(
    role: string,
    type: Notification['type'],
    title: string,
    message: string,
    data?: any,
    priority: Notification['priority'] = 'medium'
  ): Promise<void> {
    const connectedUsers = this.websocketService.getUsersByRole(role);
    
    for (const user of connectedUsers) {
      await this.sendNotification(user.userId, type, title, message, data, priority);
    }

    // Also broadcast to role room for immediate delivery
    this.websocketService.broadcastToRole(role, 'notification', {
      type,
      title,
      message,
      data,
      priority,
      timestamp: new Date().toISOString(),
    });

    logger.info(`Role notification sent to ${role}: ${title}`);
  }

  // Incident-specific notifications
  async sendIncidentNotification(
    incidentId: string,
    type: Notification['type'],
    title: string,
    message: string,
    data?: any,
    priority: Notification['priority'] = 'medium'
  ): Promise<void> {
    // Broadcast to incident room
    this.websocketService.broadcastToIncident(incidentId, 'notification', {
      type,
      title,
      message,
      data,
      priority,
      incidentId,
      timestamp: new Date().toISOString(),
    });

    logger.info(`Incident notification sent for ${incidentId}: ${title}`);
  }

  // Critical alert notifications
  async sendCriticalAlert(
    title: string,
    message: string,
    data?: any
  ): Promise<void> {
    const alertData = {
      type: 'critical_alert' as const,
      title,
      message,
      data,
      priority: 'critical' as const,
      timestamp: new Date().toISOString(),
    };

    // Send to security admins and incident managers
    await this.sendRoleNotification('security_admin', 'critical_alert', title, message, data, 'critical');
    await this.sendRoleNotification('incident_manager', 'critical_alert', title, message, data, 'critical');

    // Also use WebSocket service's critical alert method
    this.websocketService.broadcastCriticalAlert(alertData);

    logger.info(`Critical alert sent: ${title}`);
  }

  // Email notifications
  private async sendEmailNotification(userId: string, notification: Notification): Promise<void> {
    if (!this.emailTransporter) {
      logger.warn('Email transporter not configured, skipping email notification');
      return;
    }

    try {
      // In a real implementation, you would fetch user email from database
      // For now, we'll use a placeholder
      const userEmail = `user-${userId}@example.com`;

      const emailContent = this.generateEmailContent(notification);

      await this.emailTransporter.sendMail({
        from: process.env.SMTP_FROM || 'SecureBot <noreply@securebot.com>',
        to: userEmail,
        subject: `[SecureBot] ${notification.title}`,
        html: emailContent,
        priority: notification.priority === 'critical' ? 'high' : 'normal',
      });

      logger.info(`Email notification sent to ${userEmail}`);
    } catch (error) {
      logger.error('Failed to send email notification:', error);
    }
  }

  private generateEmailContent(notification: Notification): string {
    const priorityColor = {
      low: '#10b981',
      medium: '#f59e0b',
      high: '#ef4444',
      critical: '#dc2626',
    }[notification.priority];

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>SecureBot Notification</title>
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
              <h1 style="color: #1f2937; margin: 0;">SecureBot</h1>
              <p style="color: #6b7280; margin: 5px 0 0 0;">Security Incident Response System</p>
            </div>
            
            <div style="background: white; padding: 20px; border-radius: 8px; border-left: 4px solid ${priorityColor};">
              <div style="display: flex; align-items: center; margin-bottom: 15px;">
                <span style="background: ${priorityColor}; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; text-transform: uppercase; font-weight: bold;">
                  ${notification.priority}
                </span>
              </div>
              
              <h2 style="color: #1f2937; margin: 0 0 10px 0;">${notification.title}</h2>
              <p style="color: #4b5563; margin: 0 0 15px 0;">${notification.message}</p>
              
              ${notification.data ? `
                <div style="background: #f3f4f6; padding: 15px; border-radius: 6px; margin: 15px 0;">
                  <h3 style="color: #374151; margin: 0 0 10px 0; font-size: 14px;">Additional Details:</h3>
                  <pre style="color: #6b7280; font-size: 12px; margin: 0; white-space: pre-wrap;">${JSON.stringify(notification.data, null, 2)}</pre>
                </div>
              ` : ''}
              
              <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
                <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                  Sent at: ${notification.createdAt.toLocaleString()}<br>
                  Type: ${notification.type}
                </p>
              </div>
            </div>
            
            <div style="text-align: center; margin-top: 20px;">
              <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" 
                 style="background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
                Open SecureBot Dashboard
              </a>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  // Notification management
  private storeNotification(notification: Notification): void {
    const userNotifications = this.notifications.get(notification.userId) || [];
    userNotifications.push(notification);
    
    // Keep only last 100 notifications per user
    if (userNotifications.length > 100) {
      userNotifications.splice(0, userNotifications.length - 100);
    }
    
    this.notifications.set(notification.userId, userNotifications);
  }

  getUserNotifications(userId: string, unreadOnly: boolean = false): Notification[] {
    const userNotifications = this.notifications.get(userId) || [];
    
    if (unreadOnly) {
      return userNotifications.filter(n => !n.read);
    }
    
    return userNotifications.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  markNotificationAsRead(userId: string, notificationId: string): boolean {
    const userNotifications = this.notifications.get(userId) || [];
    const notification = userNotifications.find(n => n.id === notificationId);
    
    if (notification) {
      notification.read = true;
      return true;
    }
    
    return false;
  }

  markAllNotificationsAsRead(userId: string): void {
    const userNotifications = this.notifications.get(userId) || [];
    userNotifications.forEach(n => n.read = true);
  }

  deleteNotification(userId: string, notificationId: string): boolean {
    const userNotifications = this.notifications.get(userId) || [];
    const index = userNotifications.findIndex(n => n.id === notificationId);
    
    if (index !== -1) {
      userNotifications.splice(index, 1);
      return true;
    }
    
    return false;
  }

  // Utility methods
  private generateId(): string {
    return `notif_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }

  private getExpirationDate(priority: Notification['priority']): Date {
    const now = new Date();
    const days = {
      low: 7,
      medium: 14,
      high: 30,
      critical: 90,
    }[priority];
    
    return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  }

  // Authorization helpers
  private async isUserAuthorizedForNotification(
    userId: string,
    requiredRole: string,
    data?: any
  ): Promise<boolean> {
    try {
      // Check if user has the required role
      const hasRole = await this.authorizationService.hasRole(userId, requiredRole);
      if (!hasRole) {
        return false;
      }

      // Additional authorization checks based on notification data
      if (data?.incidentId) {
        return await this.authorizationService.canAccessIncident(userId, data.incidentId);
      }

      if (data?.documentId) {
        return await this.authorizationService.canAccessDocument(userId, data.documentId);
      }

      return true;
    } catch (error) {
      logger.error('Error checking notification authorization:', error);
      return false;
    }
  }

  private async filterNotificationData(userId: string, data?: any): Promise<any> {
    if (!data) {
      return data;
    }

    try {
      // Filter sensitive fields based on user role
      const userRole = await this.authorizationService.getUserRole(userId);
      
      // Security analysts can't see admin-only fields
      if (userRole === 'security_analyst') {
        const filtered = { ...data };
        delete filtered.adminNotes;
        delete filtered.internalComments;
        delete filtered.sensitiveDetails;
        return filtered;
      }

      return data;
    } catch (error) {
      logger.error('Error filtering notification data:', error);
      return data;
    }
  }

  // Enhanced notification retrieval with authorization
  async getUserNotificationsAuthorized(
    userId: string,
    unreadOnly: boolean = false
  ): Promise<Notification[]> {
    const userNotifications = this.notifications.get(userId) || [];
    
    // Filter notifications based on current user authorization
    const authorizedNotifications: Notification[] = [];
    
    for (const notification of userNotifications) {
      // Re-check authorization for each notification
      const isAuthorized = await this.isUserAuthorizedForNotification(
        userId,
        'security_analyst', // Minimum role
        notification.data
      );
      
      if (isAuthorized) {
        // Re-filter data in case permissions have changed
        const filteredData = await this.filterNotificationData(userId, notification.data);
        authorizedNotifications.push({
          ...notification,
          data: filteredData,
        });
      }
    }
    
    const filteredNotifications = unreadOnly 
      ? authorizedNotifications.filter((n: Notification) => !n.read)
      : authorizedNotifications;
    
    return filteredNotifications.sort((a: Notification, b: Notification) => 
      b.createdAt.getTime() - a.createdAt.getTime()
    );
  }

  // Cleanup expired notifications
  cleanupExpiredNotifications(): void {
    const now = new Date();
    
    for (const [userId, notifications] of this.notifications.entries()) {
      const validNotifications = notifications.filter(n => 
        !n.expiresAt || n.expiresAt > now
      );
      
      if (validNotifications.length !== notifications.length) {
        this.notifications.set(userId, validNotifications);
        logger.info(`Cleaned up expired notifications for user ${userId}`);
      }
    }
  }
}