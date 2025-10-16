import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../../index';
import { generateMockJWT } from '../testUtils';
import { UserRole } from '../../types/auth';

describe('Token Manipulation Security Tests', () => {
  describe('JWT Signature Validation', () => {
    it('should reject tokens with invalid signatures', async () => {
      const validToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Tamper with the signature
      const parts = validToken.split('.');
      const tamperedToken = `${parts[0]}.${parts[1]}.invalid_signature`;

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${tamperedToken}`)
        .expect(401);

      expect(response.body.error).toContain('Invalid token signature');
    });

    it('should reject tokens signed with wrong key', async () => {
      const wrongKey = 'wrong-secret-key';
      const maliciousToken = jwt.sign({
        sub: 'test-user',
        role: 'security_admin',
        permissions: ['admin:all'],
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600
      }, wrongKey);

      const response = await request(app)
        .get('/api/audit/logs')
        .set('Authorization', `Bearer ${maliciousToken}`)
        .expect(401);

      expect(response.body.error).toContain('Invalid token signature');
    });
  });

  describe('Token Expiration', () => {
    it('should reject expired tokens', async () => {
      const expiredToken = jwt.sign({
        sub: 'test-user',
        role: 'security_analyst',
        permissions: ['read:incidents'],
        iat: Math.floor(Date.now() / 1000) - 7200, // 2 hours ago
        exp: Math.floor(Date.now() / 1000) - 3600  // 1 hour ago (expired)
      }, process.env.JWT_SECRET || 'test-secret');

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect(401);

      expect(response.body.error).toContain('Token expired');
    });

    it('should reject tokens with future issued date', async () => {
      const futureToken = jwt.sign({
        sub: 'test-user',
        role: 'security_analyst',
        permissions: ['read:incidents'],
        iat: Math.floor(Date.now() / 1000) + 3600, // 1 hour in future
        exp: Math.floor(Date.now() / 1000) + 7200  // 2 hours in future
      }, process.env.JWT_SECRET || 'test-secret');

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${futureToken}`)
        .expect(401);

      expect(response.body.error).toContain('Token not yet valid');
    });
  });

  describe('Token Claims Manipulation', () => {
    it('should reject tokens with modified role claims', async () => {
      // Create a valid token
      const validToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Decode and modify the payload
      const decoded = jwt.decode(validToken) as any;
      decoded.role = 'security_admin';
      decoded.permissions = ['admin:all'];

      // Re-encode with same signature (this should fail validation)
      const parts = validToken.split('.');
      const modifiedPayload = Buffer.from(JSON.stringify(decoded)).toString('base64url');
      const tamperedToken = `${parts[0]}.${modifiedPayload}.${parts[2]}`;

      const response = await request(app)
        .get('/api/audit/logs')
        .set('Authorization', `Bearer ${tamperedToken}`)
        .expect(401);

      expect(response.body.error).toContain('Invalid token signature');
    });

    it('should reject tokens with missing required claims', async () => {
      const incompleteToken = jwt.sign({
        sub: 'test-user',
        // Missing role and permissions
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600
      }, process.env.JWT_SECRET || 'test-secret');

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${incompleteToken}`)
        .expect(401);

      expect(response.body.error).toContain('Missing required claims');
    });

    it('should reject tokens with invalid claim types', async () => {
      const invalidToken = jwt.sign({
        sub: 'test-user',
        role: 123, // Should be string
        permissions: 'invalid', // Should be array
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600
      }, process.env.JWT_SECRET || 'test-secret');

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${invalidToken}`)
        .expect(401);

      expect(response.body.error).toContain('Invalid claim types');
    });
  });

  describe('Token Replay Attacks', () => {
    it('should track and prevent token reuse after logout', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        jti: 'unique-token-id-123' // JWT ID for tracking
      });

      // Use token normally
      await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      // Logout (blacklist token)
      await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      // Try to reuse token after logout
      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(401);

      expect(response.body.error).toContain('Token has been revoked');
    });

    it('should prevent concurrent session attacks', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        sessionId: 'session-123'
      });

      // Simulate new login (invalidates old sessions)
      await request(app)
        .post('/api/auth/refresh')
        .send({ userId: 'test-user', newSessionId: 'session-456' })
        .expect(200);

      // Try to use old session token
      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(401);

      expect(response.body.error).toContain('Session invalidated');
    });
  });

  describe('Token Storage and Transmission', () => {
    it('should reject tokens sent in URL parameters', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      const response = await request(app)
        .get(`/api/incidents?token=${userToken}`)
        .expect(401);

      expect(response.body.error).toContain('Token must be sent in Authorization header');
    });

    it('should require Bearer prefix in Authorization header', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', userToken) // Missing "Bearer " prefix
        .expect(401);

      expect(response.body.error).toContain('Invalid authorization header format');
    });

    it('should reject malformed authorization headers', async () => {
      const malformedHeaders = [
        'Bearer',
        'Bearer ',
        'Basic dGVzdDp0ZXN0',
        'Bearer token1 token2',
        ''
      ];

      for (const header of malformedHeaders) {
        const response = await request(app)
          .get('/api/incidents')
          .set('Authorization', header)
          .expect(401);

        expect(response.body.error).toContain('Invalid authorization header');
      }
    });
  });

  describe('Algorithm Confusion Attacks', () => {
    it('should reject tokens using "none" algorithm', async () => {
      const noneToken = jwt.sign({
        sub: 'test-user',
        role: 'security_admin',
        permissions: ['admin:all'],
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600
      }, '', { algorithm: 'none' });

      const response = await request(app)
        .get('/api/audit/logs')
        .set('Authorization', `Bearer ${noneToken}`)
        .expect(401);

      expect(response.body.error).toContain('Invalid token algorithm');
    });

    it('should reject tokens using symmetric algorithms when expecting asymmetric', async () => {
      // This test assumes the system expects RS256 but receives HS256
      const hsToken = jwt.sign({
        sub: 'test-user',
        role: 'security_admin',
        permissions: ['admin:all'],
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600
      }, 'secret', { algorithm: 'HS256' });

      const response = await request(app)
        .get('/api/audit/logs')
        .set('Authorization', `Bearer ${hsToken}`)
        .expect(401);

      expect(response.body.error).toContain('Invalid token algorithm');
    });
  });
});