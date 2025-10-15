import { Router, Request, Response } from 'express';
import { auth0Service } from '../services/auth0Service.js';
import { authorizationService } from '../services/authorizationService.js';
import { logger } from '../utils/logger.js';

const router = Router();

/**
 * GET /api/auth/me
 * Retrieves the current user's profile information
 * Requirements: 1.1, 1.2, 1.3
 */
router.get('/me', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    // Return user profile with role and permissions
    const userProfile = {
      id: req.user.sub,
      email: req.user.email,
      name: req.user.name,
      role: req.user.role.role,
      department: req.user.department,
      permissions: {
        tools: req.user.role.permissions.tools.map(tool => ({
          toolId: tool.toolId,
          actions: tool.actions,
          restrictions: tool.restrictions
        })),
        knowledge: req.user.role.permissions.knowledge,
        incidents: req.user.role.permissions.incidents
      },
      customClaims: {
        roles: req.user['https://securebot.com/roles'],
        permissions: req.user['https://securebot.com/permissions']
      }
    };

    logger.info(`User profile retrieved for: ${req.user.email}`);
    res.json({
      success: true,
      user: userProfile
    });
  } catch (error) {
    logger.error('Error retrieving user profile:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve user profile'
    });
  }
});

/**
 * POST /api/auth/refresh
 * Refreshes the user's JWT token using refresh token
 * Requirements: 1.1, 1.2, 1.3
 */
router.post('/refresh', async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'Refresh token is required'
      });
    }

    // Refresh the token using Auth0 service
    const tokenData = await auth0Service.instance.refreshToken(refreshToken);

    logger.info('Token refreshed successfully');
    res.json({
      success: true,
      accessToken: tokenData.accessToken,
      expiresIn: tokenData.expiresIn,
      tokenType: 'Bearer'
    });
  } catch (error) {
    logger.error('Token refresh failed:', error);
    res.status(401).json({
      error: 'Token refresh failed',
      message: error instanceof Error ? error.message : 'Unable to refresh token'
    });
  }
});

/**
 * GET /api/auth/permissions
 * Retrieves detailed permissions for the current user
 * Requirements: 1.2, 1.3
 */
router.get('/permissions', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    // Get user's tool tokens and authorization status
    const toolsWithTokens = await authorizationService.instance.getUserToolsWithTokens(req.user);

    const permissions = {
      role: req.user.role.role,
      tools: Object.entries(toolsWithTokens).map(([toolId, authResult]) => ({
        toolId,
        authorized: authResult.authorized,
        actions: req.user!.role.permissions.tools.find(t => t.toolId === toolId)?.actions || [],
        restrictions: authResult.restrictions,
        hasValidToken: !!authResult.token,
        tokenExpiry: authResult.token?.expiresAt,
        reason: authResult.reason
      })),
      knowledge: req.user.role.permissions.knowledge,
      incidents: req.user.role.permissions.incidents
    };

    logger.info(`Permissions retrieved for user: ${req.user.email}`);
    res.json({
      success: true,
      permissions
    });
  } catch (error) {
    logger.error('Error retrieving permissions:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve permissions'
    });
  }
});

/**
 * GET /api/auth/roles
 * Retrieves available roles and their capabilities
 * Requirements: 1.2, 1.3
 */
router.get('/roles', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    // Define role capabilities for reference
    const roleCapabilities = {
      security_analyst: {
        description: 'Can analyze security incidents and access basic tools',
        tools: ['siem_query', 'threat_intel', 'document_analysis'],
        knowledgeAccess: ['public', 'internal'],
        incidentAccess: ['low', 'medium']
      },
      incident_manager: {
        description: 'Can manage incidents and coordinate response efforts',
        tools: ['siem_query', 'threat_intel', 'ticketing', 'document_analysis'],
        knowledgeAccess: ['public', 'internal', 'confidential'],
        incidentAccess: ['low', 'medium', 'high']
      },
      security_admin: {
        description: 'Full administrative access to all security tools and data',
        tools: ['siem_query', 'threat_intel', 'ticketing', 'document_analysis', 'audit_logs'],
        knowledgeAccess: ['public', 'internal', 'confidential', 'restricted'],
        incidentAccess: ['low', 'medium', 'high', 'critical']
      }
    };

    res.json({
      success: true,
      currentRole: req.user.role.role,
      roleCapabilities
    });
  } catch (error) {
    logger.error('Error retrieving roles:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve roles'
    });
  }
});

/**
 * POST /api/auth/tokens/refresh
 * Refreshes all tool tokens for the current user
 * Requirements: 1.2, 1.3
 */
router.post('/tokens/refresh', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    // Refresh all user tokens
    const refreshedTokens = await authorizationService.instance.refreshUserTokens(req.user);

    const tokenStatus = Object.entries(refreshedTokens).map(([toolId, token]) => ({
      toolId,
      hasToken: !!token,
      expiresAt: token?.expiresAt,
      scopes: token?.scopes
    }));

    logger.info(`Tokens refreshed for user: ${req.user.email}`);
    res.json({
      success: true,
      message: 'Tokens refreshed successfully',
      tokens: tokenStatus
    });
  } catch (error) {
    logger.error('Error refreshing tokens:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to refresh tokens'
    });
  }
});

/**
 * POST /api/auth/logout
 * Revokes user tokens and clears session
 * Requirements: 1.1, 1.2, 1.3
 */
router.post('/logout', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    // Revoke all user tokens
    await authorizationService.instance.revokeUserTokens(req.user);

    logger.info(`User logged out: ${req.user.email}`);
    res.json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    logger.error('Error during logout:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to complete logout'
    });
  }
});

export default router;