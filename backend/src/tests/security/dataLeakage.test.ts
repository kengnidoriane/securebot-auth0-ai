import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, createTestUser } from '../testUtils';
import { UserRole } from '../../types/auth';

describe('Data Leakage Prevention Tests', () => {
  describe('Response Filtering', () => {
    it('should filter sensitive fields from incident responses based on clearance', async () => {
      const lowClearanceToken = generateMockJWT({
        sub: 'low-clearance-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        clearanceLevel: 'internal'
      });

      const response = await request(app)
        .get('/api/incidents/confidential-incident-123')
        .set('Authorization', `Bearer ${lowClearanceToken}`)
        .expect(200);

      // Should not contain sensitive fields
      expect(response.body.incident).not.toHaveProperty('internalNotes');
      expect(response.body.incident).not.toHaveProperty('sensitiveDetails');
      expect(response.body.incident).not.toHaveProperty('affectedSystems');
      expect(response.body.incident.description).toBe('[REDACTED - Insufficient Clearance]');
    });

    it('should filter user PII from responses for non-admin users', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:users']
      });

      const response = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);

      response.body.users.forEach((user: any) => {
        expect(user).not.toHaveProperty('email');
        expect(user).not.toHaveProperty('phoneNumber');
        expect(user).not.toHaveProperty('address');
        expect(user).not.toHaveProperty('socialSecurityNumber');
        expect(user.name).toMatch(/^[A-Z]\. [A-Z]+$/); // Should be redacted to "J. DOE"
      });
    });

    it('should filter document content based on classification level', async () => {
      const publicClearanceToken = generateMockJWT({
        sub: 'public-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:documents'],
        clearanceLevel: 'public'
      });

      const response = await request(app)
        .get('/api/documents/classified-doc-456/content')
        .set('Authorization', `Bearer ${publicClearanceToken}`)
        .expect(200);

      expect(response.body.content).toBe('[CLASSIFIED - Content Redacted]');
      expect(response.body.metadata).not.toHaveProperty('classification');
      expect(response.body.metadata).not.toHaveProperty('accessControlList');
    });
  });

  describe('Error Message Information Disclosure', () => {
    it('should not reveal system information in error messages', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Try to access non-existent resource
      const response = await request(app)
        .get('/api/incidents/non-existent-id')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(404);

      // Should not reveal database details or internal paths
      expect(response.body.error).toBe('Resource not found');
      expect(response.body.error).not.toContain('database');
      expect(response.body.error).not.toContain('SQL');
      expect(response.body.error).not.toContain('/var/');
      expect(response.body.error).not.toContain('C:\\');
    });

    it('should not reveal user existence through error messages', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:users']
      });

      // Try to access non-existent user
      const response1 = await request(app)
        .get('/api/users/non-existent-user')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(404);

      // Try to access existing user without permission
      const response2 = await request(app)
        .get('/api/users/admin-user')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(404);

      // Both should return same generic message
      expect(response1.body.error).toBe(response2.body.error);
      expect(response1.body.error).toBe('User not found');
    });

    it('should not leak validation details in error responses', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['create:incidents']
      });

      const response = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          title: '', // Invalid
          severity: 'invalid-severity', // Invalid
          assignedTo: ['non-existent-user'] // Invalid
        })
        .expect(400);

      // Should not reveal internal validation logic or user existence
      expect(response.body.error).toBe('Invalid input data');
      expect(response.body.error).not.toContain('non-existent-user');
      expect(response.body.error).not.toContain('validation failed');
      expect(response.body.error).not.toContain('schema');
    });
  });

  describe('Timing Attack Prevention', () => {
    it('should have consistent response times for valid and invalid users', async () => {
      const startTime1 = Date.now();
      await request(app)
        .post('/api/auth/login')
        .send({
          username: 'valid-user@example.com',
          password: 'wrong-password'
        })
        .expect(401);
      const time1 = Date.now() - startTime1;

      const startTime2 = Date.now();
      await request(app)
        .post('/api/auth/login')
        .send({
          username: 'non-existent-user@example.com',
          password: 'any-password'
        })
        .expect(401);
      const time2 = Date.now() - startTime2;

      // Response times should be similar (within 100ms)
      expect(Math.abs(time1 - time2)).toBeLessThan(100);
    });

    it('should have consistent response times for authorized and unauthorized access', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Authorized access
      const startTime1 = Date.now();
      await request(app)
        .get('/api/incidents/public-incident')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);
      const time1 = Date.now() - startTime1;

      // Unauthorized access (different incident)
      const startTime2 = Date.now();
      await request(app)
        .get('/api/incidents/classified-incident')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(404); // Should appear as not found
      const time2 = Date.now() - startTime2;

      // Response times should be similar
      expect(Math.abs(time1 - time2)).toBeLessThan(100);
    });
  });

  describe('Data Aggregation and Inference Prevention', () => {
    it('should prevent user enumeration through search functionality', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:users']
      });

      // Search for users with different patterns
      const searches = ['admin', 'test', 'user', 'manager'];
      
      for (const search of searches) {
        const response = await request(app)
          .get(`/api/users/search?query=${search}`)
          .set('Authorization', `Bearer ${analystToken}`)
          .expect(200);

        // Should not return more than authorized users
        expect(response.body.users.length).toBeLessThanOrEqual(10);
        
        // Should not reveal total count
        expect(response.body).not.toHaveProperty('totalCount');
        expect(response.body).not.toHaveProperty('hasMore');
      }
    });

    it('should prevent statistical inference through incident queries', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        department: 'IT'
      });

      // Try to get statistics that might reveal other departments data
      const response = await request(app)
        .get('/api/incidents/statistics')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);

      // Should only contain statistics for authorized data
      expect(response.body.statistics.totalIncidents).toBeDefined();
      expect(response.body.statistics.byDepartment).toEqual({ 'IT': expect.any(Number) });
      expect(response.body.statistics).not.toHaveProperty('bySeverity');
      expect(response.body.statistics).not.toHaveProperty('byClassification');
    });

    it('should prevent data correlation through batch queries', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      const response = await request(app)
        .post('/api/incidents/batch-query')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          queries: [
            { field: 'severity', value: 'high' },
            { field: 'department', value: 'HR' },
            { field: 'classification', value: 'confidential' }
          ]
        })
        .expect(200);

      // Should only return results for authorized queries
      expect(response.body.results).toHaveLength(1); // Only severity query allowed
      expect(response.body.results[0].field).toBe('severity');
    });
  });

  describe('Memory and Cache Leakage', () => {
    it('should not cache sensitive data in response headers', async () => {
      const adminToken = generateMockJWT({
        sub: 'test-admin',
        role: 'security_admin' as UserRole,
        permissions: ['admin:all']
      });

      const response = await request(app)
        .get('/api/audit/logs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Should not have caching headers for sensitive data
      expect(response.headers['cache-control']).toContain('no-cache');
      expect(response.headers['cache-control']).toContain('no-store');
      expect(response.headers['pragma']).toBe('no-cache');
      expect(response.headers['expires']).toBe('0');
    });

    it('should clear sensitive data from error stack traces', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Trigger an internal server error
      const response = await request(app)
        .get('/api/incidents/trigger-error')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(500);

      // Should not contain stack traces or sensitive paths
      expect(response.body.error).toBe('Internal server error');
      expect(response.body).not.toHaveProperty('stack');
      expect(response.body).not.toHaveProperty('details');
      expect(JSON.stringify(response.body)).not.toContain('/var/');
      expect(JSON.stringify(response.body)).not.toContain('node_modules');
    });
  });

  describe('Cross-Service Data Leakage', () => {
    it('should not leak AI service internal data in responses', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['chat:ai']
      });

      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          message: 'What incidents are currently open?'
        })
        .expect(200);

      // Should not contain AI service internals
      expect(response.body.response).toBeDefined();
      expect(response.body).not.toHaveProperty('internalPrompt');
      expect(response.body).not.toHaveProperty('modelParameters');
      expect(response.body).not.toHaveProperty('tokenUsage');
      expect(response.body).not.toHaveProperty('processingTime');
    });

    it('should not leak database connection details in responses', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Trigger a database error
      const response = await request(app)
        .get('/api/incidents?invalidParam=true')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(400);

      // Should not contain database details
      expect(JSON.stringify(response.body)).not.toContain('postgresql');
      expect(JSON.stringify(response.body)).not.toContain('connection');
      expect(JSON.stringify(response.body)).not.toContain('localhost');
      expect(JSON.stringify(response.body)).not.toContain('5432');
    });

    it('should not leak external API credentials in error responses', async () => {
      const managerToken = generateMockJWT({
        sub: 'test-manager',
        role: 'incident_manager' as UserRole,
        permissions: ['use:external_tools']
      });

      const response = await request(app)
        .post('/api/ai/tools/siem-query')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          query: 'invalid query format'
        })
        .expect(400);

      // Should not contain API keys or tokens
      expect(JSON.stringify(response.body)).not.toMatch(/[A-Za-z0-9]{32,}/); // No long tokens
      expect(JSON.stringify(response.body)).not.toContain('Bearer');
      expect(JSON.stringify(response.body)).not.toContain('api_key');
      expect(JSON.stringify(response.body)).not.toContain('token');
    });
  });
});