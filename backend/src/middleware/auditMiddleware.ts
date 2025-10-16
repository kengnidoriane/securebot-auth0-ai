import { Request, Response, NextFunction } from 'express';
import { auditService } from '../services/auditService.js';
import { AuditAction, AuditResource } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';

// Extend Request interface to include audit context
declare global {
  namespace Express {
    interface Request {
      auditContext?: {
        action: AuditAction;
        resource: AuditResource;
        resourceId?: string;
        details?: Record<string, any>;
      };
    }
  }
}

/**
 * Middleware to automatically log audit events
 */
export const auditMiddleware = (
  action: AuditAction,
  resource: AuditResource,
  options?: {
    extractResourceId?: (req: Request) => string;
    extractDetails?: (req: Request, res: Response) => Record<string, any>;
    skipSuccessLog?: boolean;
  }
) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Set audit context for the request
    req.auditContext = {
      action,
      resource,
      resourceId: options?.extractResourceId?.(req),
      details: options?.extractDetails?.(req, res)
    };

    // Store original res.json to intercept response
    const originalJson = res.json;
    let responseLogged = false;

    res.json = function(body: any) {
      // Log the audit event when response is sent
      if (!responseLogged && req.user?.sub) {
        responseLogged = true;
        
        const success = res.statusCode >= 200 && res.statusCode < 400;
        const details = {
          ...req.auditContext?.details,
          statusCode: res.statusCode,
          method: req.method,
          path: req.path,
          resourceId: req.auditContext?.resourceId
        };

        // Don't wait for audit logging to complete
        auditService.logAction(
          req.user.sub,
          action,
          resource,
          req,
          success,
          details
        ).catch(error => {
          logger.error('Failed to log audit event', {
            userId: req.user?.sub,
            action,
            resource,
            error: error.message
          });
        });
      }

      return originalJson.call(this, body);
    };

    next();
  };
};

/**
 * Middleware to log authentication events
 */
export const auditAuthMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  // Store original res.json to intercept response
  const originalJson = res.json;
  let responseLogged = false;

  res.json = function(body: any) {
    if (!responseLogged && req.user?.sub) {
      responseLogged = true;
      
      const success = res.statusCode >= 200 && res.statusCode < 400;
      const action = req.path.includes('login') ? AuditAction.LOGIN : 
                    req.path.includes('logout') ? AuditAction.LOGOUT : 
                    AuditAction.TOKEN_REFRESH;

      // Don't wait for audit logging to complete
      auditService.logAction(
        req.user.sub,
        action,
        AuditResource.USER,
        req,
        success,
        {
          statusCode: res.statusCode,
          method: req.method,
          path: req.path
        }
      ).catch(error => {
        logger.error('Failed to log auth audit event', {
          userId: req.user?.sub,
          action,
          error: error.message
        });
      });
    }

    return originalJson.call(this, body);
  };

  next();
};

/**
 * Middleware to log unauthorized access attempts
 */
export const auditUnauthorizedMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  // This middleware should be used in error handlers for 401/403 responses
  if (res.statusCode === 401 || res.statusCode === 403) {
    const userId = req.user?.sub || 'anonymous';
    const action = res.statusCode === 401 ? 
      AuditAction.UNAUTHORIZED_ACCESS_ATTEMPT : 
      AuditAction.PERMISSION_DENIED;

    // Don't wait for audit logging to complete
    auditService.logAction(
      userId,
      action,
      AuditResource.SYSTEM,
      req,
      false,
      {
        statusCode: res.statusCode,
        method: req.method,
        path: req.path,
        reason: res.statusCode === 401 ? 'Unauthorized' : 'Forbidden'
      }
    ).catch(error => {
      logger.error('Failed to log unauthorized access audit event', {
        userId,
        action,
        error: error.message
      });
    });
  }

  next();
};

/**
 * Helper function to create resource-specific audit middleware
 */
export const createResourceAuditMiddleware = (resource: AuditResource) => {
  return {
    create: auditMiddleware(
      resource === AuditResource.INCIDENT ? AuditAction.INCIDENT_CREATE :
      resource === AuditResource.DOCUMENT ? AuditAction.DOCUMENT_UPLOAD :
      resource === AuditResource.TASK ? AuditAction.TASK_CREATE :
      AuditAction.USER_CREATE,
      resource,
      {
        extractResourceId: (req) => req.body?.id || req.params?.id,
        extractDetails: (req) => ({
          title: req.body?.title,
          name: req.body?.name,
          filename: req.body?.filename
        })
      }
    ),

    read: auditMiddleware(
      resource === AuditResource.INCIDENT ? AuditAction.INCIDENT_VIEW :
      resource === AuditResource.DOCUMENT ? AuditAction.DOCUMENT_VIEW :
      resource === AuditResource.TASK ? AuditAction.TASK_VIEW :
      AuditAction.USER_VIEW,
      resource,
      {
        extractResourceId: (req) => req.params?.id,
        skipSuccessLog: true // Don't log successful read operations to reduce noise
      }
    ),

    update: auditMiddleware(
      resource === AuditResource.INCIDENT ? AuditAction.INCIDENT_UPDATE :
      resource === AuditResource.TASK ? AuditAction.TASK_UPDATE :
      AuditAction.USER_UPDATE,
      resource,
      {
        extractResourceId: (req) => req.params?.id,
        extractDetails: (req) => ({
          changes: Object.keys(req.body || {})
        })
      }
    ),

    delete: auditMiddleware(
      resource === AuditResource.INCIDENT ? AuditAction.INCIDENT_DELETE :
      resource === AuditResource.DOCUMENT ? AuditAction.DOCUMENT_DELETE :
      resource === AuditResource.TASK ? AuditAction.TASK_DELETE :
      AuditAction.USER_DELETE,
      resource,
      {
        extractResourceId: (req) => req.params?.id
      }
    )
  };
};