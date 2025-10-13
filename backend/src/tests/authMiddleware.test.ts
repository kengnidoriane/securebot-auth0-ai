import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { authMiddleware, requireRole, requirePermission, optionalAuth } from '../middleware/auth.js';
import { auth0Service } from '../services/auth0Service.js';

// Mock the auth0Service
vi.mock('../services/auth0Service.js', () => ({
  auth0Service: {
    instance: {
      validateToken: vi.fn()
    }
  }
}));

vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn()
  }
}));

describe('Authentication Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
      user: undefined
    };
    Object.defineProperty(mockRequest, 'path', {
      value: '/api/test',
      writable: true
    });
    
    mockResponse = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis()
    };
    
    mockNext = vi.fn() as NextFunction;
    
    vi.clearAllMocks();
  });

  describe('authMiddleware', () => {
    it('should skip authentication for health check endpoint', async () => {
      Object.defineProperty(mockRequest, 'path', { value: '/health', writable: true });

      await authMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should skip authentication for public endpoints', async () => {
      Object.defineProperty(mockRequest, 'path', { value: '/public/info', writable: true });

      await authMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should return 401 for missing authorization header', async () => {
      await authMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Authentication required',
        message: 'Please provide a valid Bearer token'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 for invalid authorization header format', async () => {
      mockRequest.headers!.authorization = 'Invalid token';

      await authMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Authentication required',
        message: 'Please provide a valid Bearer token'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should authenticate user with valid token', async () => {
      const mockUser = {
        sub: 'auth0|123',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_analyst' as const,
          permissions: {
            tools: [],
            knowledge: [],
            incidents: []
          }
        },
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      };

      mockRequest.headers!.authorization = 'Bearer valid-token';
      vi.mocked(auth0Service.instance.validateToken).mockResolvedValue(mockUser);

      await authMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(auth0Service.instance.validateToken).toHaveBeenCalledWith('valid-token');
      expect(mockRequest.user).toEqual(mockUser);
      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should return 401 for invalid token', async () => {
      mockRequest.headers!.authorization = 'Bearer invalid-token';
      vi.mocked(auth0Service.instance.validateToken).mockRejectedValue(new Error('Invalid token'));

      await authMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Authentication failed',
        message: 'Invalid token'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 for expired token', async () => {
      mockRequest.headers!.authorization = 'Bearer expired-token';
      vi.mocked(auth0Service.instance.validateToken).mockRejectedValue(new Error('Token has expired'));

      await authMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Authentication failed',
        message: 'Token has expired'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requireRole', () => {
    it('should allow access for users with required role', () => {
      mockRequest.user = {
        sub: 'auth0|123',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_admin',
          permissions: { tools: [], knowledge: [], incidents: [] }
        },
        'https://securebot.com/roles': ['security_admin'],
        'https://securebot.com/permissions': {}
      };

      const middleware = requireRole(['security_admin', 'incident_manager']);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should deny access for users without required role', () => {
      mockRequest.user = {
        sub: 'auth0|123',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_analyst',
          permissions: { tools: [], knowledge: [], incidents: [] }
        },
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      };

      const middleware = requireRole(['security_admin']);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(403);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Insufficient permissions',
        message: 'This endpoint requires one of the following roles: security_admin',
        userRole: 'security_analyst',
        requiredRoles: ['security_admin']
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 for unauthenticated users', () => {
      const middleware = requireRole(['security_admin']);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requirePermission', () => {
    it('should allow access for users with required permission', () => {
      mockRequest.user = {
        sub: 'auth0|123',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_analyst',
          permissions: {
            tools: [
              { toolId: 'siem_query', actions: ['read', 'write'] }
            ],
            knowledge: [],
            incidents: []
          }
        },
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      };

      const middleware = requirePermission('siem_query', 'read');
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should deny access for users without required permission', () => {
      mockRequest.user = {
        sub: 'auth0|123',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_analyst',
          permissions: {
            tools: [
              { toolId: 'siem_query', actions: ['read'] }
            ],
            knowledge: [],
            incidents: []
          }
        },
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      };

      const middleware = requirePermission('siem_query', 'admin');
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(403);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Insufficient permissions',
        message: "You don't have permission to admin on siem_query",
        required: { toolId: 'siem_query', action: 'admin' },
        userPermissions: [{ toolId: 'siem_query', actions: ['read'] }]
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should deny access for users without the tool permission', () => {
      mockRequest.user = {
        sub: 'auth0|123',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_analyst',
          permissions: {
            tools: [
              { toolId: 'other_tool', actions: ['read'] }
            ],
            knowledge: [],
            incidents: []
          }
        },
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      };

      const middleware = requirePermission('siem_query', 'read');
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(403);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('optionalAuth', () => {
    it('should authenticate user when valid token is provided', async () => {
      const mockUser = {
        sub: 'auth0|123',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_analyst' as const,
          permissions: { tools: [], knowledge: [], incidents: [] }
        },
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      };

      mockRequest.headers!.authorization = 'Bearer valid-token';
      vi.mocked(auth0Service.instance.validateToken).mockResolvedValue(mockUser);

      await optionalAuth(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.user).toEqual(mockUser);
      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should proceed without user when no token is provided', async () => {
      await optionalAuth(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.user).toBeUndefined();
      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should proceed without user when invalid token is provided', async () => {
      mockRequest.headers!.authorization = 'Bearer invalid-token';
      vi.mocked(auth0Service.instance.validateToken).mockRejectedValue(new Error('Invalid token'));

      await optionalAuth(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.user).toBeUndefined();
      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });
  });
});