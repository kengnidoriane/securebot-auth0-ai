import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import authRoutes from '../routes/auth.js';
import { auth0Service } from '../services/auth0Service.js';
import { authorizationService } from '../services/authorizationService.js';

// Mock services
vi.mock('../services/auth0Service.js');
vi.mock('../services/authorizationService.js');
vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn()
  }
}));

const app = express();
app.use(express.json());

// Mock auth middleware
app.use((req, res, next) => {
  if (req.headers.authorization) {
    req.user = {
      sub: 'auth0|test-user-id',
      email: 'test@example.com',
      name: 'Test User',
      role: {
        role: 'security_analyst',
        permissions: {
          tools: [
            { toolId: 'siem_query', actions: ['read'], restrictions: {} }
          ],
          knowledge: [
            { classification: 'public', categories: ['general'] }
          ],
          incidents: [
            { level: 'read', severityLevels: ['low', 'medium'] }
          ]
        }
      },
      department: 'Security',
      'https://securebot.com/roles': ['security_analyst'],
      'https://securebot.com/permissions': {}
    };
  }
  next();
});

app.use('/api/auth', authRoutes);

describe('Auth Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /api/auth/me', () => {
    it('should return user profile when authenticated', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.user).toMatchObject({
        id: 'auth0|test-user-id',
        email: 'test@example.com',
        name: 'Test User',
        role: 'security_analyst',
        department: 'Security'
      });
      expect(response.body.user.permissions).toBeDefined();
    });

    it('should return 401 when not authenticated', async () => {
      const response = await request(app)
        .get('/api/auth/me');

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Authentication required');
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should refresh token successfully', async () => {
      const mockTokenData = {
        accessToken: 'new-access-token',
        expiresIn: 3600
      };

      vi.mocked(auth0Service.instance.refreshToken).mockResolvedValue(mockTokenData);

      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'valid-refresh-token' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.accessToken).toBe('new-access-token');
      expect(response.body.expiresIn).toBe(3600);
    });

    it('should return 400 when refresh token is missing', async () => {
      const response = await request(app)
        .post('/api/auth/refresh')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad request');
    });

    it('should return 401 when refresh fails', async () => {
      vi.mocked(auth0Service.instance.refreshToken).mockRejectedValue(
        new Error('Invalid refresh token')
      );

      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'invalid-refresh-token' });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Token refresh failed');
    });
  });

  describe('GET /api/auth/permissions', () => {
    it('should return user permissions with tool authorization', async () => {
      const mockToolsWithTokens = {
        siem_query: {
          authorized: true,
          token: {
            accessToken: 'tool-token',
            expiresAt: new Date(),
            scopes: ['read']
          },
          restrictions: {}
        }
      };

      vi.mocked(authorizationService.instance.getUserToolsWithTokens).mockResolvedValue(mockToolsWithTokens);

      const response = await request(app)
        .get('/api/auth/permissions')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.permissions.role).toBe('security_analyst');
      expect(response.body.permissions.tools).toHaveLength(1);
      expect(response.body.permissions.tools[0]).toMatchObject({
        toolId: 'siem_query',
        authorized: true,
        actions: ['read'],
        hasValidToken: true
      });
    });

    it('should return 401 when not authenticated', async () => {
      const response = await request(app)
        .get('/api/auth/permissions');

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Authentication required');
    });
  });

  describe('GET /api/auth/roles', () => {
    it('should return role capabilities', async () => {
      const response = await request(app)
        .get('/api/auth/roles')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.currentRole).toBe('security_analyst');
      expect(response.body.roleCapabilities).toBeDefined();
      expect(response.body.roleCapabilities.security_analyst).toBeDefined();
      expect(response.body.roleCapabilities.incident_manager).toBeDefined();
      expect(response.body.roleCapabilities.security_admin).toBeDefined();
    });
  });

  describe('POST /api/auth/tokens/refresh', () => {
    it('should refresh user tokens successfully', async () => {
      const mockRefreshedTokens = {
        siem_query: {
          accessToken: 'new-siem-token',
          expiresAt: new Date(),
          scopes: ['read']
        }
      };

      vi.mocked(authorizationService.instance.refreshUserTokens).mockResolvedValue(mockRefreshedTokens);

      const response = await request(app)
        .post('/api/auth/tokens/refresh')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Tokens refreshed successfully');
      expect(response.body.tokens).toHaveLength(1);
      expect(response.body.tokens[0]).toMatchObject({
        toolId: 'siem_query',
        hasToken: true
      });
    });

    it('should handle token refresh failure', async () => {
      vi.mocked(authorizationService.instance.refreshUserTokens).mockRejectedValue(
        new Error('Token refresh failed')
      );

      const response = await request(app)
        .post('/api/auth/tokens/refresh')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Internal server error');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout user successfully', async () => {
      vi.mocked(authorizationService.instance.revokeUserTokens).mockResolvedValue();

      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Logged out successfully');
      expect(authorizationService.instance.revokeUserTokens).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: 'auth0|test-user-id',
          email: 'test@example.com'
        })
      );
    });

    it('should handle logout failure gracefully', async () => {
      vi.mocked(authorizationService.instance.revokeUserTokens).mockRejectedValue(
        new Error('Token revocation failed')
      );

      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Internal server error');
    });
  });
});