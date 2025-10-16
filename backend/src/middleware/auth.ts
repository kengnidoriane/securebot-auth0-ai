import { Request, Response, NextFunction } from 'express';
import { auth0Service, Auth0User } from '../services/auth0Service.js';
import { logger } from '../utils/logger.js';

// Extend Express Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: Auth0User;
    }
  }
}

/**
 * JWT validation middleware for Express
 */
export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Skip authentication for health check and public endpoints
    if (req.path === '/health' || req.path.startsWith('/public')) {
      return next();
    }

    // Extract token from Authorization header
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      logger.warn(`Authentication failed: Missing or invalid authorization header for ${req.path}`);
      return res.status(401).json({
        error: 'Authentication required',
        message: 'Please provide a valid Bearer token'
      });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    // In test environment, decode token without validation
    let user: Auth0User;
    if (process.env.NODE_ENV === 'test') {
      // For testing, decode JWT without validation
      try {
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
        user = {
          sub: payload.sub,
          email: payload.email || `${payload.sub}@test.com`,
          name: payload.name || `Test User ${payload.sub}`,
          role: {
            role: payload.role,
            permissions: {
              tools: payload.permissions?.includes('use:external_tools') ? [
                { toolId: 'siem', actions: ['read', 'query'], restrictions: {} },
                { toolId: 'ticketing', actions: ['read', 'create'], restrictions: {} }
              ] : [
                { toolId: 'siem', actions: ['read'], restrictions: {} }
              ],
              knowledge: [
                { classification: 'public', categories: ['*'] },
                { classification: payload.clearanceLevel || 'internal', categories: ['*'] }
              ],
              incidents: [
                { level: 'read', severityLevels: ['low', 'medium', 'high', 'critical'] },
                ...(payload.permissions?.includes('create:incidents') ? [{ level: 'write', severityLevels: ['low', 'medium', 'high', 'critical'] }] : [])
              ]
            }
          },
          department: 'security',
          'https://securebot.com/roles': [payload.role],
          'https://securebot.com/permissions': payload.permissions || {}
        };
      } catch (error) {
        throw new Error('Invalid test token format');
      }
    } else {
      // Validate token and extract user information
      user = await auth0Service.instance.validateToken(token);
    }
    
    // Attach user to request object
    req.user = user;
    
    // Log successful authentication
    logger.info(`User authenticated: ${user.email} (${user.role.role}) accessing ${req.path}`);
    
    next();
  } catch (error) {
    logger.error('Authentication middleware error:', error);
    
    // Determine appropriate error response
    let statusCode = 401;
    let message = 'Authentication failed';
    
    if (error instanceof Error) {
      if (error.message.includes('expired')) {
        statusCode = 401;
        message = 'Token has expired';
      } else if (error.message.includes('Invalid')) {
        statusCode = 401;
        message = 'Invalid token';
      } else {
        statusCode = 500;
        message = 'Authentication service error';
      }
    }

    res.status(statusCode).json({
      error: 'Authentication failed',
      message
    });
  }
};

/**
 * Middleware to require specific roles
 */
export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const userRole = req.user.role.role;
    if (!allowedRoles.includes(userRole)) {
      logger.warn(`Access denied: User ${req.user.email} with role ${userRole} attempted to access ${req.path}`);
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: `This endpoint requires one of the following roles: ${allowedRoles.join(', ')}`,
        userRole,
        requiredRoles: allowedRoles
      });
    }

    next();
  };
};

/**
 * Middleware to require specific permissions
 */
export const requirePermission = (toolId: string, action: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const userPermissions = req.user.role.permissions.tools;
    const toolPermission = userPermissions.find(p => p.toolId === toolId);
    
    if (!toolPermission || !toolPermission.actions.includes(action)) {
      logger.warn(`Permission denied: User ${req.user.email} lacks ${action} permission for ${toolId}`);
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: `You don't have permission to ${action} on ${toolId}`,
        required: { toolId, action },
        userPermissions: userPermissions.map(p => ({ toolId: p.toolId, actions: p.actions }))
      });
    }

    next();
  };
};

/**
 * Optional authentication middleware - doesn't fail if no token provided
 */
export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const user = await auth0Service.instance.validateToken(token);
      req.user = user;
      logger.info(`Optional auth: User ${user.email} authenticated for ${req.path}`);
    }
    next();
  } catch (error) {
    // For optional auth, we don't fail on invalid tokens, just proceed without user
    logger.debug('Optional auth failed, proceeding without user:', error);
    next();
  }
};