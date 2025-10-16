import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { NotificationService } from '../services/notificationService.js';
import { WebSocketService } from '../services/websocketService.js';
import { AuthorizationService } from '../services/authorizationService.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

// Initialize services (these would typically be injected via DI)
const authorizationService = new AuthorizationService();

// Create a mock WebSocket service for testing
const createMockWebSocketService = () => ({
  sendNotification: async () => ({ sent: true }),
  broadcastToRole: async () => ({ sent: true }),
  sendToUser: async () => ({ sent: true })
});

// Use mock WebSocket service in test environment
const websocketService = process.env.NODE_ENV === 'test' 
  ? createMockWebSocketService() as any
  : null; // Will be set by dependency injection in production

const notificationService = new NotificationService(websocketService, authorizationService);

// Get user notifications
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const unreadOnly = req.query.unread === 'true';
    const notifications = await notificationService.getUserNotificationsAuthorized(userId, unreadOnly);

    res.json({
      notifications,
      total: notifications.length,
      unread: notifications.filter(n => !n.read).length,
    });
  } catch (error) {
    logger.error('Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// Mark notification as read
router.patch('/:notificationId/read', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.sub;
    const { notificationId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const success = notificationService.markNotificationAsRead(userId, notificationId);
    
    if (success) {
      res.json({ message: 'Notification marked as read' });
    } else {
      res.status(404).json({ error: 'Notification not found' });
    }
  } catch (error) {
    logger.error('Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Mark all notifications as read
router.patch('/read-all', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    notificationService.markAllNotificationsAsRead(userId);
    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    logger.error('Error marking all notifications as read:', error);
    res.status(500).json({ error: 'Failed to mark notifications as read' });
  }
});

// Delete notification
router.delete('/:notificationId', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.sub;
    const { notificationId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const success = notificationService.deleteNotification(userId, notificationId);
    
    if (success) {
      res.json({ message: 'Notification deleted' });
    } else {
      res.status(404).json({ error: 'Notification not found' });
    }
  } catch (error) {
    logger.error('Error deleting notification:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Send test notification (admin only)
router.post('/test', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.sub;
    const userRole = req.user?.role;

    if (!userId || userRole?.role !== 'security_admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { targetUserId, type, title, message, priority } = req.body;

    await notificationService.sendNotification(
      targetUserId || userId,
      type || 'critical_alert',
      title || 'Test Notification',
      message || 'This is a test notification from SecureBot',
      { test: true },
      priority || 'medium'
    );

    res.json({ message: 'Test notification sent' });
  } catch (error) {
    logger.error('Error sending test notification:', error);
    res.status(500).json({ error: 'Failed to send test notification' });
  }
});

// Get notification preferences
router.get('/preferences', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    // In a real implementation, this would be stored in the database
    const preferences = {
      email: true,
      inApp: true,
      criticalOnly: false,
    };

    res.json(preferences);
  } catch (error) {
    logger.error('Error fetching notification preferences:', error);
    res.status(500).json({ error: 'Failed to fetch preferences' });
  }
});

// Update notification preferences
router.put('/preferences', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { email, inApp, criticalOnly } = req.body;

    // In a real implementation, this would be stored in the database
    const preferences = {
      email: email ?? true,
      inApp: inApp ?? true,
      criticalOnly: criticalOnly ?? false,
    };

    logger.info(`Updated notification preferences for user ${userId}:`, preferences);
    res.json({ message: 'Preferences updated', preferences });
  } catch (error) {
    logger.error('Error updating notification preferences:', error);
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

export default router;