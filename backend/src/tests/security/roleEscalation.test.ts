import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, createTestUser } from '../testUtils';
import { UserRole } from '../../types/auth';

describe('Role Escalation Prevention Tests', () => {
  describe('Horizontal Privilege Escalation', () => {
    it('should prevent analysts from accessing other analysts data', async () => {
      const analyst1Token = generateMockJWT({
        sub: 'analyst-1',
        role: 'security_analyst' as UserRole,
        permissions: ['read:own_incidents'],
        userId: 'analyst-1'
      });

      // Try to access another analyst's incidents
      const response = await request(app)
        .get('/api/incidents/user/analyst-2')
        .set('Authorization', `Bearer ${analyst1Token}`)
        .expect(403);

      expect(response.body.error).toContain('Cannot access other user data');
    });

    it('should prevent users from modifying other users profiles', async () => {
      const user1Token = generateMockJWT({
        sub: 'user-1',
        role: 'security_analyst' as UserRole,
        permissions: ['update:own_profile'],
        userId: 'user-1'
      });

      const response = await request(app)
        .put('/api/auth/profile/user-2')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({
          name: 'Modified Name',
          email: 'modified@example.com'
        })
        .expect(403);

      expect(response.body.error).toContain('Cannot modify other user profiles');
    });

    it('should prevent cross-department data access', async () => {
      const hrAnalystToken = generateMockJWT({
        sub: 'hr-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        department: 'HR',
        userId: 'hr-analyst'
      });

      // Try to access IT department incidents
      const response = await request(app)
        .get('/api/incidents?department=IT')
        .set('Authorization', `Bearer ${hrAnalystToken}`)
        .expect(200);

      // Should only return HR incidents, not IT incidents
      expect(response.body.incidents.every((incident: any) => 
        incident.department === 'HR' || incident.department === null
      )).toBe(true);
    });
  });

  describe('Vertical Privilege Escalation', () => {
    it('should prevent analysts from accessing admin functions', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents', 'create:incidents']
      });

      const adminEndpoints = [
        '/api/admin/users',
        '/api/admin/system-config',
        '/api/audit/logs',
        '/api/admin/roles'
      ];

      for (const endpoint of adminEndpoints) {
        const response = await request(app)
          .get(endpoint)
          .set('Authorization', `Bearer ${analystToken}`)
          .expect(403);

        expect(response.body.error).toContain('Insufficient permissions');
      }
    });

    it('should prevent managers from accessing admin-only functions', async () => {
      const managerToken = generateMockJWT({
        sub: 'test-manager',
        role: 'incident_manager' as UserRole,
        permissions: ['read:incidents', 'create:incidents', 'assign:incidents']
      });

      const response = await request(app)
        .delete('/api/admin/users/test-user')
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(403);

      expect(response.body.error).toContain('Admin privileges required');
    });

    it('should prevent role modification through API calls', async () => {
      const managerToken = generateMockJWT({
        sub: 'test-manager',
        role: 'incident_manager' as UserRole,
        permissions: ['update:own_profile']
      });

      const response = await request(app)
        .put('/api/auth/profile')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          name: 'Updated Name',
          role: 'security_admin', // Attempt to escalate role
          permissions: ['admin:all']
        })
        .expect(400);

      expect(response.body.error).toContain('Cannot modify role or permissions');
    });
  });

  describe('Permission Boundary Enforcement', () => {
    it('should enforce granular permissions within roles', async () => {
      const limitedAnalystToken = generateMockJWT({
        sub: 'limited-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'] // No create permission
      });

      const response = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${limitedAnalystToken}`)
        .send({
          title: 'New Incident',
          description: 'Test incident',
          severity: 'medium'
        })
        .expect(403);

      expect(response.body.error).toContain('Missing required permission: create:incidents');
    });

    it('should prevent permission expansion through request manipulation', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Try to add permissions in request headers
      const response = await request(app)
        .get('/api/audit/logs')
        .set('Authorization', `Bearer ${analystToken}`)
        .set('X-Additional-Permissions', 'admin:audit')
        .expect(403);

      expect(response.body.error).toContain('Insufficient permissions');
    });

    it('should validate permissions for each operation in batch requests', async () => {
      const mixedPermissionToken = generateMockJWT({
        sub: 'mixed-user',
        role: 'incident_manager' as UserRole,
        permissions: ['read:incidents', 'update:incidents'] // No delete permission
      });

      const response = await request(app)
        .post('/api/incidents/batch')
        .set('Authorization', `Bearer ${mixedPermissionToken}`)
        .send({
          operations: [
            { action: 'read', incidentId: 'incident-1' },
            { action: 'update', incidentId: 'incident-2', data: { status: 'resolved' } },
            { action: 'delete', incidentId: 'incident-3' } // Should fail
          ]
        })
        .expect(207); // Partial success

      expect(response.body.results[2].error).toContain('Missing required permission: delete:incidents');
    });
  });

  describe('Context-Based Access Control', () => {
    it('should enforce time-based access restrictions', async () => {
      const timeRestrictedToken = generateMockJWT({
        sub: 'time-restricted-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        accessHours: '09:00-17:00',
        timezone: 'UTC'
      });

      // Mock current time to be outside allowed hours
      const originalDate = Date;
      const mockDate = new Date('2023-01-01T20:00:00Z'); // 8 PM UTC
      global.Date = jest.fn(() => mockDate) as any;
      global.Date.now = jest.fn(() => mockDate.getTime());

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${timeRestrictedToken}`)
        .expect(403);

      expect(response.body.error).toContain('Access denied outside allowed hours');

      // Restore original Date
      global.Date = originalDate;
    });

    it('should enforce IP-based access restrictions', async () => {
      const ipRestrictedToken = generateMockJWT({
        sub: 'ip-restricted-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        allowedIPs: ['192.168.1.0/24', '10.0.0.100']
      });

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${ipRestrictedToken}`)
        .set('X-Forwarded-For', '203.0.113.1') // Outside allowed range
        .expect(403);

      expect(response.body.error).toContain('Access denied from this IP address');
    });

    it('should enforce device-based access restrictions', async () => {
      const deviceRestrictedToken = generateMockJWT({
        sub: 'device-restricted-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        allowedDevices: ['device-fingerprint-123']
      });

      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${deviceRestrictedToken}`)
        .set('X-Device-Fingerprint', 'unknown-device-456')
        .expect(403);

      expect(response.body.error).toContain('Access denied from unregistered device');
    });
  });

  describe('Session and State Management', () => {
    it('should prevent session hijacking through concurrent logins', async () => {
      const user1Token = generateMockJWT({
        sub: 'test-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        sessionId: 'session-1'
      });

      // Simulate new login creating session-2
      await request(app)
        .post('/api/auth/login')
        .send({
          userId: 'test-user',
          sessionId: 'session-2'
        });

      // Original session should be invalidated
      const response = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${user1Token}`)
        .expect(401);

      expect(response.body.error).toContain('Session invalidated by new login');
    });

    it('should prevent privilege escalation through session state manipulation', async () => {
      const analystToken = generateMockJWT({
        sub: 'test-analyst',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'],
        sessionId: 'session-123'
      });

      // Try to modify session state to gain admin privileges
      const response = await request(app)
        .post('/api/auth/session/update')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          sessionId: 'session-123',
          role: 'security_admin',
          permissions: ['admin:all']
        })
        .expect(403);

      expect(response.body.error).toContain('Cannot modify session privileges');
    });
  });

  describe('API Endpoint Security', () => {
    it('should prevent method override attacks', async () => {
      const readOnlyToken = generateMockJWT({
        sub: 'readonly-user',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents']
      });

      // Try to use POST with method override to DELETE
      const response = await request(app)
        .post('/api/incidents/incident-123')
        .set('Authorization', `Bearer ${readOnlyToken}`)
        .set('X-HTTP-Method-Override', 'DELETE')
        .expect(405);

      expect(response.body.error).toContain('Method override not allowed');
    });

    it('should validate resource ownership before operations', async () => {
      const user1Token = generateMockJWT({
        sub: 'user-1',
        role: 'incident_manager' as UserRole,
        permissions: ['update:own_incidents'],
        userId: 'user-1'
      });

      // Try to update incident created by different user
      const response = await request(app)
        .put('/api/incidents/incident-owned-by-user-2')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({
          status: 'resolved'
        })
        .expect(403);

      expect(response.body.error).toContain('Cannot modify incidents not owned by you');
    });
  });
});