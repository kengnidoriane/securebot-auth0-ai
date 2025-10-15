import { Router, Request, Response } from 'express';
import { sessionService, UserPreferences } from '../services/sessionService.js';
import { requireRole } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

/**
 * POST /api/sessions
 * Creates a new session for the authenticated user
 * Requirements: 1.1, 1.2, 1.3
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { expirationHours = 24 } = req.body;

    // Create new session
    const session = sessionService.instance.createSession(req.user, expirationHours);

    res.status(201).json({
      success: true,
      session: {
        sessionId: session.sessionId,
        userId: session.userId,
        userEmail: session.userEmail,
        userRole: session.userRole,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        preferences: session.conversationContext?.preferences
      }
    });
  } catch (error) {
    logger.error('Error creating session:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to create session'
    });
  }
});

/**
 * GET /api/sessions/:sessionId
 * Retrieves session information
 * Requirements: 1.1, 1.2, 1.3
 */
router.get('/:sessionId', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { sessionId } = req.params;
    const session = sessionService.instance.getSession(sessionId);

    if (!session) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'Session does not exist or has expired'
      });
    }

    // Ensure user can only access their own sessions
    if (session.userId !== req.user.sub) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You can only access your own sessions'
      });
    }

    res.json({
      success: true,
      session: {
        sessionId: session.sessionId,
        userId: session.userId,
        userEmail: session.userEmail,
        userRole: session.userRole,
        createdAt: session.createdAt,
        lastActivity: session.lastActivity,
        expiresAt: session.expiresAt,
        currentIncident: session.conversationContext?.currentIncident,
        activeTools: session.conversationContext?.activeTools || [],
        preferences: session.conversationContext?.preferences,
        messageCount: session.conversationContext?.messages.length || 0
      }
    });
  } catch (error) {
    logger.error('Error retrieving session:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve session'
    });
  }
});

/**
 * PUT /api/sessions/:sessionId/preferences
 * Updates user preferences for a session
 * Requirements: 1.2, 1.3
 */
router.put('/:sessionId/preferences', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { sessionId } = req.params;
    const preferences: Partial<UserPreferences> = req.body;

    // Validate session ownership
    const session = sessionService.instance.getSession(sessionId);
    if (!session || session.userId !== req.user.sub) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'Session does not exist or access denied'
      });
    }

    // Update preferences
    const success = sessionService.instance.updatePreferences(sessionId, preferences);

    if (!success) {
      return res.status(400).json({
        error: 'Update failed',
        message: 'Failed to update preferences'
      });
    }

    res.json({
      success: true,
      message: 'Preferences updated successfully',
      preferences: session.conversationContext?.preferences
    });
  } catch (error) {
    logger.error('Error updating preferences:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update preferences'
    });
  }
});

/**
 * PUT /api/sessions/:sessionId/extend
 * Extends session expiration
 * Requirements: 1.1, 1.2, 1.3
 */
router.put('/:sessionId/extend', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { sessionId } = req.params;
    const { additionalHours = 24 } = req.body;

    // Validate session ownership
    const session = sessionService.instance.getSession(sessionId);
    if (!session || session.userId !== req.user.sub) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'Session does not exist or access denied'
      });
    }

    // Extend session
    const success = sessionService.instance.extendSession(sessionId, additionalHours);

    if (!success) {
      return res.status(400).json({
        error: 'Extension failed',
        message: 'Failed to extend session'
      });
    }

    const updatedSession = sessionService.instance.getSession(sessionId);
    res.json({
      success: true,
      message: 'Session extended successfully',
      expiresAt: updatedSession?.expiresAt
    });
  } catch (error) {
    logger.error('Error extending session:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to extend session'
    });
  }
});

/**
 * GET /api/sessions
 * Gets all sessions for the current user
 * Requirements: 1.1, 1.2, 1.3
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const sessions = sessionService.instance.getUserSessions(req.user.sub);

    const sessionSummaries = sessions.map(session => ({
      sessionId: session.sessionId,
      createdAt: session.createdAt,
      lastActivity: session.lastActivity,
      expiresAt: session.expiresAt,
      currentIncident: session.conversationContext?.currentIncident,
      activeTools: session.conversationContext?.activeTools || [],
      messageCount: session.conversationContext?.messages.length || 0
    }));

    res.json({
      success: true,
      sessions: sessionSummaries,
      totalSessions: sessionSummaries.length
    });
  } catch (error) {
    logger.error('Error retrieving user sessions:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve sessions'
    });
  }
});

/**
 * DELETE /api/sessions/:sessionId
 * Removes a specific session
 * Requirements: 1.1, 1.2, 1.3
 */
router.delete('/:sessionId', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { sessionId } = req.params;

    // Validate session ownership
    const session = sessionService.instance.getSession(sessionId);
    if (!session || session.userId !== req.user.sub) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'Session does not exist or access denied'
      });
    }

    // Remove session
    const success = sessionService.instance.removeSession(sessionId);

    if (!success) {
      return res.status(400).json({
        error: 'Removal failed',
        message: 'Failed to remove session'
      });
    }

    res.json({
      success: true,
      message: 'Session removed successfully'
    });
  } catch (error) {
    logger.error('Error removing session:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to remove session'
    });
  }
});

/**
 * DELETE /api/sessions
 * Removes all sessions for the current user
 * Requirements: 1.1, 1.2, 1.3
 */
router.delete('/', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const removedCount = sessionService.instance.removeUserSessions(req.user.sub);

    res.json({
      success: true,
      message: `${removedCount} sessions removed successfully`,
      removedCount
    });
  } catch (error) {
    logger.error('Error removing user sessions:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to remove sessions'
    });
  }
});

/**
 * GET /api/sessions/stats
 * Gets session statistics (admin only)
 * Requirements: 1.2, 1.3
 */
router.get('/stats', requireRole(['security_admin']), async (req: Request, res: Response) => {
  try {
    const stats = sessionService.instance.getSessionStats();

    res.json({
      success: true,
      stats: {
        totalSessions: stats.totalSessions,
        activeUsers: stats.activeUsers,
        averageSessionDurationHours: Math.round(stats.averageSessionDuration / (1000 * 60 * 60) * 100) / 100,
        expiringSoon: stats.expiringSoon
      }
    });
  } catch (error) {
    logger.error('Error retrieving session stats:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve session statistics'
    });
  }
});

export default router;