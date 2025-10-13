import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import { Auth0Service } from '../services/auth0Service.js';

// Mock dependencies
vi.mock('jwks-client');
vi.mock('axios');
vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn()
  }
}));

describe('Auth0Service', () => {
  let auth0Service: Auth0Service;
  
  beforeEach(() => {
    // Set up environment variables
    process.env.AUTH0_DOMAIN = 'test-tenant.auth0.com';
    process.env.AUTH0_AUDIENCE = 'https://securebot-api';
    process.env.AUTH0_CLIENT_ID = 'test-client-id';
    process.env.AUTH0_CLIENT_SECRET = 'test-client-secret';
  });

  describe('constructor', () => {
    it('should initialize with required environment variables', () => {
      auth0Service = new Auth0Service();
      expect(auth0Service).toBeInstanceOf(Auth0Service);
    });

    it('should throw error if AUTH0_DOMAIN is missing', () => {
      delete process.env.AUTH0_DOMAIN;
      expect(() => new Auth0Service()).toThrow('AUTH0_DOMAIN and AUTH0_AUDIENCE must be configured');
      // Restore for other tests
      process.env.AUTH0_DOMAIN = 'test-tenant.auth0.com';
    });

    it('should throw error if AUTH0_AUDIENCE is missing', () => {
      delete process.env.AUTH0_AUDIENCE;
      expect(() => new Auth0Service()).toThrow('AUTH0_DOMAIN and AUTH0_AUDIENCE must be configured');
      // Restore for other tests
      process.env.AUTH0_AUDIENCE = 'https://securebot-api';
    });
  });

  describe('validateToken', () => {
    beforeEach(() => {
      auth0Service = new Auth0Service();
    });

    it('should validate a valid JWT token and extract user information', async () => {
      // Mock JWT decode and verify
      const mockPayload = {
        sub: 'auth0|123456789',
        email: 'test@example.com',
        name: 'Test User',
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {},
        'https://securebot.com/department': 'Security'
      };

      vi.spyOn(jwt, 'decode').mockReturnValue({
        header: { kid: 'test-kid' },
        payload: mockPayload
      } as any);

      vi.spyOn(jwt, 'verify').mockReturnValue(mockPayload as any);

      // Mock getSigningKey
      const mockGetSigningKey = vi.fn().mockResolvedValue('mock-public-key');
      (auth0Service as any).getSigningKey = mockGetSigningKey;

      const result = await auth0Service.validateToken('valid-jwt-token');

      expect(result).toEqual({
        sub: 'auth0|123456789',
        email: 'test@example.com',
        name: 'Test User',
        role: {
          role: 'security_analyst',
          permissions: expect.any(Object)
        },
        department: 'Security',
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      });
    });

    it('should throw error for invalid token format', async () => {
      vi.spyOn(jwt, 'decode').mockReturnValue(null);

      await expect(auth0Service.validateToken('invalid-token'))
        .rejects.toThrow('Invalid or expired token');
    });

    it('should throw error for token without kid', async () => {
      vi.spyOn(jwt, 'decode').mockReturnValue({
        header: {},
        payload: {}
      } as any);

      await expect(auth0Service.validateToken('token-without-kid'))
        .rejects.toThrow('Invalid or expired token');
    });
  });

  describe('extractUserRole', () => {
    beforeEach(() => {
      auth0Service = new Auth0Service();
    });

    it('should extract security_analyst role correctly', () => {
      const payload = {
        'https://securebot.com/roles': ['security_analyst'],
        'https://securebot.com/permissions': {}
      };

      const result = (auth0Service as any).extractUserRole(payload);

      expect(result.role).toBe('security_analyst');
      expect(result.permissions.tools).toHaveLength(3);
      expect(result.permissions.tools[0].toolId).toBe('siem_query');
      expect(result.permissions.tools[0].actions).toEqual(['read']);
    });

    it('should extract incident_manager role correctly', () => {
      const payload = {
        'https://securebot.com/roles': ['incident_manager'],
        'https://securebot.com/permissions': {}
      };

      const result = (auth0Service as any).extractUserRole(payload);

      expect(result.role).toBe('incident_manager');
      expect(result.permissions.tools).toHaveLength(4);
      expect(result.permissions.knowledge).toHaveLength(3);
    });

    it('should extract security_admin role correctly', () => {
      const payload = {
        'https://securebot.com/roles': ['security_admin'],
        'https://securebot.com/permissions': {}
      };

      const result = (auth0Service as any).extractUserRole(payload);

      expect(result.role).toBe('security_admin');
      expect(result.permissions.tools).toHaveLength(5);
      expect(result.permissions.knowledge).toHaveLength(4);
      expect(result.permissions.incidents).toHaveLength(3);
    });

    it('should default to security_analyst for unknown roles', () => {
      const payload = {
        'https://securebot.com/roles': ['unknown_role'],
        'https://securebot.com/permissions': {}
      };

      const result = (auth0Service as any).extractUserRole(payload);

      expect(result.role).toBe('security_analyst');
    });

    it('should prioritize security_admin over other roles', () => {
      const payload = {
        'https://securebot.com/roles': ['security_analyst', 'incident_manager', 'security_admin'],
        'https://securebot.com/permissions': {}
      };

      const result = (auth0Service as any).extractUserRole(payload);

      expect(result.role).toBe('security_admin');
    });
  });

  describe('getRolePermissions', () => {
    beforeEach(() => {
      auth0Service = new Auth0Service();
    });

    it('should return correct permissions for security_analyst', () => {
      const permissions = (auth0Service as any).getRolePermissions('security_analyst', {});

      expect(permissions.tools).toHaveLength(3);
      expect(permissions.knowledge).toHaveLength(2);
      expect(permissions.incidents).toHaveLength(2);
      
      // Check specific tool permissions
      const siemPermission = permissions.tools.find((t: any) => t.toolId === 'siem_query');
      expect(siemPermission.actions).toEqual(['read']);
      expect(siemPermission.restrictions).toEqual({ severity: ['low', 'medium'] });
    });

    it('should return correct permissions for incident_manager', () => {
      const permissions = (auth0Service as any).getRolePermissions('incident_manager', {});

      expect(permissions.tools).toHaveLength(4);
      expect(permissions.knowledge).toHaveLength(3);
      expect(permissions.incidents).toHaveLength(2);
      
      // Check ticketing tool permission
      const ticketingPermission = permissions.tools.find((t: any) => t.toolId === 'ticketing');
      expect(ticketingPermission.actions).toEqual(['read', 'write', 'assign']);
    });

    it('should return correct permissions for security_admin', () => {
      const permissions = (auth0Service as any).getRolePermissions('security_admin', {});

      expect(permissions.tools).toHaveLength(5);
      expect(permissions.knowledge).toHaveLength(4);
      expect(permissions.incidents).toHaveLength(3);
      
      // Check audit logs permission
      const auditPermission = permissions.tools.find((t: any) => t.toolId === 'audit_logs');
      expect(auditPermission.actions).toEqual(['read', 'analyze']);
    });

    it('should merge custom permissions when provided', () => {
      const customPermissions = {
        security_analyst: {
          tools: [{ toolId: 'custom_tool', actions: ['read'] }]
        }
      };

      const permissions = (auth0Service as any).getRolePermissions('security_analyst', customPermissions);

      expect(permissions.tools).toContainEqual({ toolId: 'custom_tool', actions: ['read'] });
    });
  });
});