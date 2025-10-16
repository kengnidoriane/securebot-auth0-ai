import { describe, it, expect } from 'vitest';
import { generateMockJWT, createMockAuthContext, createMockUser, createMockIncident } from './testUtils';

describe('Test Utilities', () => {
  describe('generateMockJWT', () => {
    it('should generate a valid JWT token', () => {
      const payload = {
        sub: 'test-user-001',
        role: 'security_analyst',
        permissions: ['read:incidents']
      };

      const token = generateMockJWT(payload);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });
  });

  describe('createMockAuthContext', () => {
    it('should create a valid authorization context', () => {
      const context = createMockAuthContext('test-user', 'security_analyst');
      
      expect(context.userId).toBe('test-user');
      expect(context.userRole.role).toBe('security_analyst');
      expect(context.userRole.permissions).toBeDefined();
      expect(context.permissions).toBeDefined();
    });

    it('should create different permissions for different roles', () => {
      const analystContext = createMockAuthContext('analyst', 'security_analyst');
      const managerContext = createMockAuthContext('manager', 'incident_manager');
      const adminContext = createMockAuthContext('admin', 'security_admin');

      expect(analystContext.userRole.permissions.incidents).toHaveLength(1);
      expect(managerContext.userRole.permissions.incidents.length).toBeGreaterThan(1);
      expect(adminContext.userRole.permissions.incidents.length).toBeGreaterThan(2);
    });
  });

  describe('createMockUser', () => {
    it('should create a valid user object', () => {
      const user = createMockUser();
      
      expect(user.id).toBeDefined();
      expect(user.email).toBeDefined();
      expect(user.name).toBeDefined();
      expect(user.role).toBeDefined();
    });

    it('should allow overrides', () => {
      const user = createMockUser({ 
        email: 'custom@example.com',
        name: 'Custom User'
      });
      
      expect(user.email).toBe('custom@example.com');
      expect(user.name).toBe('Custom User');
    });
  });

  describe('createMockIncident', () => {
    it('should create a valid incident object', () => {
      const incident = createMockIncident();
      
      expect(incident.id).toBeDefined();
      expect(incident.title).toBeDefined();
      expect(incident.severity).toBeDefined();
      expect(incident.status).toBeDefined();
    });

    it('should allow overrides', () => {
      const incident = createMockIncident({
        title: 'Custom Incident',
        severity: 'critical'
      });
      
      expect(incident.title).toBe('Custom Incident');
      expect(incident.severity).toBe('critical');
    });
  });
});