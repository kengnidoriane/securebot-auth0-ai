import { describe, it, beforeEach, expect } from 'vitest';
import './setup'; // Import setup first to initialize mocks
import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, cleanupTestData } from '../testUtils';
import { UserRole } from '../../services/auth0Service';

describe('Simple End-to-End Tests', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  describe('Basic API Functionality', () => {
    it('should respond to health check', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('ok');
      expect(response.body.timestamp).toBeDefined();
    });

    it('should create and retrieve an incident', async () => {
      const token = generateMockJWT({
        sub: 'test-user-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['create:incidents', 'read:incidents'],
        clearanceLevel: 'confidential'
      });

      // Create incident
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Simple Test Incident',
          description: 'Testing basic incident creation',
          severity: 'medium'
        })
        .expect(201);

      expect(createResponse.body.incident).toBeDefined();
      expect(createResponse.body.incident.title).toBe('Simple Test Incident');

      const incidentId = createResponse.body.incident.id;

      // Retrieve incident
      const getResponse = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(getResponse.body.incident.id).toBe(incidentId);
      expect(getResponse.body.incident.title).toBe('Simple Test Incident');
    });

    it('should handle unauthorized access', async () => {
      const response = await request(app)
        .get('/api/incidents')
        .expect(401);

      expect(response.body.error).toBeDefined();
    });

    it('should handle AI chat request', async () => {
      const token = generateMockJWT({
        sub: 'test-user-002',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['chat:ai'],
        clearanceLevel: 'internal'
      });

      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          message: 'What are the current security best practices?'
        })
        .expect(200);

      expect(response.body.response).toBeDefined();
      expect(typeof response.body.response).toBe('string');
    });
  });
});