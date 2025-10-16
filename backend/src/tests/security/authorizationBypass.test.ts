import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, createTestUser } from '../testUtils';
import { UserRole } from '../../types/auth';

describe('Authorization Bypass Security Tests', () => {
  describe('Endpoint Access Control', () => {
    it('should deny access to admin endpoints with analyst token', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents', 'read:documents']
      });

      const response = await request(app)
        .get('/api/audit/logs')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(403);

      expect(response.body.error).toContain('Insufficient permissions');
    });

    it('should deny access to incident management with read-only permissions', async () => {
      const readOnlyToken = generateMockJWT({
        sub: 'test-readonly',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      const response = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${readOnlyToken}`)
        .send({
          title: 'Test Incident',
          description: 'Test Description',
          severity: 'medium'
        })
        .expect(403);

      expect(response.body.error).toContain('Insufficient permissions');
    });

    it('should deny access to confidential documents without proper clearance', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:documents'],
        clearanceLevel: 'internal'
      });

      const response = await request(app)
        .get('/api/documents/confidential-doc-id')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(403);

      expect(response.body.error).toContain('Insufficient clearance level');
    });

    it('should prevent cross-tenant data access', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        tenantId: 'tenant-a'
      });

      // Try to access incident from different tenant
      const response = await request(app)
        .get('/api/incidents/tenant-b-incident-id')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(404); // Should not reveal existence

      expect(response.body.error).toContain('Incident not found');
    });
  });

  describe('Parameter Manipulation', () => {
    it('should prevent user ID manipulation in requests', async () => {
      const userToken = generateMockJWT({
        sub: 'user-123',
        role: 'security_analyst' as UserRole,
        permissions: ['read:profile']
      });

      // Try to access another user's profile
      const response = await request(app)
        .get('/api/auth/profile/user-456')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      expect(response.body.error).toContain('Cannot access other user profiles');
    });

    it('should prevent role manipulation in request body', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['create:incidents']
      });

      const response = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          title: 'Test Incident',
          description: 'Test Description',
          severity: 'critical',
          assignedTo: ['admin-user'], // Try to assign to admin
          accessLevel: 'confidential' // Try to set high access level
        })
        .expect(400);

      expect(response.body.error).toContain('Invalid assignment or access level');
    });
  });

  describe('SQL Injection Prevention', () => {
    it('should prevent SQL injection in search parameters', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      const maliciousQuery = "'; DROP TABLE incidents; --";
      
      const response = await request(app)
        .get(`/api/incidents/search?query=${encodeURIComponent(maliciousQuery)}`)
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      // Should return empty results, not cause database error
      expect(response.body.incidents).toEqual([]);
    });

    it('should sanitize user input in document uploads', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'incident_manager' as UserRole,
        permissions: ['upload:documents']
      });

      const response = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${userToken}`)
        .field('filename', '<script>alert("xss")</script>')
        .field('description', 'SELECT * FROM users')
        .expect(400);

      expect(response.body.error).toContain('Invalid filename or description');
    });
  });

  describe('Rate Limiting Bypass Attempts', () => {
    it('should enforce rate limits even with different user agents', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Make multiple rapid requests with different user agents
      const requests = Array.from({ length: 15 }, (_, i) => 
        request(app)
          .get('/api/incidents')
          .set('Authorization', `Bearer ${userToken}`)
          .set('User-Agent', `TestAgent-${i}`)
      );

      const responses = await Promise.all(requests);
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });

    it('should enforce rate limits across different endpoints for same user', async () => {
      const userToken = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents', 'read:documents']
      });

      // Exhaust rate limit on one endpoint
      await Promise.all(Array.from({ length: 10 }, () => 
        request(app)
          .get('/api/incidents')
          .set('Authorization', `Bearer ${userToken}`)
      ));

      // Try different endpoint - should still be rate limited
      const response = await request(app)
        .get('/api/documents')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(429);

      expect(response.body.error).toContain('Rate limit exceeded');
    });
  });
});