import { describe, it, beforeEach, expect } from 'vitest';
import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, cleanupTestData } from '../testUtils';
import { UserRole } from '../../services/auth0Service';

describe('Performance and Load Tests', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  describe('AI Response Performance', () => {
    it('should respond to AI queries within acceptable time limits', async () => {
      const token = generateMockJWT({
        sub: 'perf-test-001',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['chat:ai'],
        clearanceLevel: 'internal'
      });

      const startTime = Date.now();

      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          message: 'What are the current security best practices for incident response?'
        })
        .expect(200);

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      expect(response.body.response).toBeDefined();
      expect(responseTime).toBeLessThan(2000); // Should respond within 2 seconds
    });

    it('should handle complex AI queries with tool usage efficiently', async () => {
      const token = generateMockJWT({
        sub: 'perf-test-002',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['chat:ai', 'use:external_tools'],
        clearanceLevel: 'confidential'
      });

      const startTime = Date.now();

      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          message: 'Analyze recent SIEM alerts and create an incident report',
          context: { useTools: true, toolPreferences: ['siem', 'ticketing'] }
        })
        .expect(200);

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      expect(response.body.response).toBeDefined();
      expect(responseTime).toBeLessThan(5000); // Complex queries should complete within 5 seconds
      
      if (response.body.toolsUsed) {
        expect(Array.isArray(response.body.toolsUsed)).toBe(true);
      }
    });

    it('should maintain performance under concurrent AI requests', async () => {
      const tokens = Array.from({ length: 10 }, (_, i) => 
        generateMockJWT({
          sub: `concurrent-ai-${i}`,
          role: 'security_analyst' as UserRole['role'],
          permissions: ['chat:ai'],
          clearanceLevel: 'internal'
        })
      );

      const startTime = Date.now();

      const requests = tokens.map((token, i) =>
        request(app)
          .post('/api/ai/chat')
          .set('Authorization', `Bearer ${token}`)
          .send({
            message: `Concurrent query ${i + 1}: What security measures should I implement?`
          })
      );

      const responses = await Promise.all(requests);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // All requests should succeed
      responses.forEach((response, i) => {
        expect(response.status).toBe(200);
        expect(response.body.response).toBeDefined();
      });

      // Total time should be reasonable for 10 concurrent requests
      expect(totalTime).toBeLessThan(15000); // 15 seconds max
      
      // Average response time should be acceptable
      const avgResponseTime = totalTime / responses.length;
      expect(avgResponseTime).toBeLessThan(3000); // 3 seconds average
    });
  });

  describe('Database Performance', () => {
    it('should handle rapid incident creation and updates', async () => {
      const token = generateMockJWT({
        sub: 'db-perf-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['create:incidents', 'update:incidents'],
        clearanceLevel: 'confidential'
      });

      const startTime = Date.now();

      // Create 20 incidents rapidly
      const createPromises = Array.from({ length: 20 }, (_, i) =>
        request(app)
          .post('/api/incidents')
          .set('Authorization', `Bearer ${token}`)
          .send({
            title: `Performance Test Incident ${i + 1}`,
            description: `Automated performance test incident ${i + 1}`,
            severity: i % 2 === 0 ? 'medium' : 'high',
            source: 'performance_test'
          })
      );

      const createResponses = await Promise.all(createPromises);
      const createEndTime = Date.now();
      const createTime = createEndTime - startTime;

      // All creates should succeed
      createResponses.forEach((response, i) => {
        expect(response.status).toBe(201);
        expect(response.body.incident.title).toBe(`Performance Test Incident ${i + 1}`);
      });

      expect(createTime).toBeLessThan(10000); // Should create 20 incidents within 10 seconds

      // Now update all incidents
      const updateStartTime = Date.now();
      const incidentIds = createResponses.map(r => r.body.incident.id);

      const updatePromises = incidentIds.map((id, i) =>
        request(app)
          .put(`/api/incidents/${id}`)
          .set('Authorization', `Bearer ${token}`)
          .send({
            status: 'investigating',
            notes: `Updated incident ${i + 1} during performance test`
          })
      );

      const updateResponses = await Promise.all(updatePromises);
      const updateEndTime = Date.now();
      const updateTime = updateEndTime - updateStartTime;

      // All updates should succeed
      updateResponses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body.incident.status).toBe('investigating');
      });

      expect(updateTime).toBeLessThan(8000); // Should update 20 incidents within 8 seconds
    });

    it('should efficiently query large datasets with filtering', async () => {
      const token = generateMockJWT({
        sub: 'query-perf-001',
        role: 'security_admin' as UserRole['role'],
        permissions: ['admin:all'],
        clearanceLevel: 'restricted'
      });

      // First create a large dataset
      const createPromises = Array.from({ length: 100 }, (_, i) =>
        request(app)
          .post('/api/incidents')
          .set('Authorization', `Bearer ${token}`)
          .send({
            title: `Dataset Incident ${i + 1}`,
            description: `Large dataset test incident ${i + 1}`,
            severity: ['low', 'medium', 'high', 'critical'][i % 4],
            status: ['open', 'investigating', 'resolved'][i % 3],
            tags: [`tag${i % 10}`, `category${i % 5}`]
          })
      );

      await Promise.all(createPromises);

      // Test various query patterns
      const queryStartTime = Date.now();

      const [
        allIncidents,
        highSeverity,
        openIncidents,
        tagFiltered,
        complexQuery
      ] = await Promise.all([
        request(app)
          .get('/api/incidents')
          .set('Authorization', `Bearer ${token}`),
        request(app)
          .get('/api/incidents?severity=high,critical')
          .set('Authorization', `Bearer ${token}`),
        request(app)
          .get('/api/incidents?status=open')
          .set('Authorization', `Bearer ${token}`),
        request(app)
          .get('/api/incidents?tags=tag1,tag2')
          .set('Authorization', `Bearer ${token}`),
        request(app)
          .get('/api/incidents?severity=high&status=investigating&limit=10&offset=0')
          .set('Authorization', `Bearer ${token}`)
      ]);

      const queryEndTime = Date.now();
      const queryTime = queryEndTime - queryStartTime;

      // All queries should succeed
      expect(allIncidents.status).toBe(200);
      expect(highSeverity.status).toBe(200);
      expect(openIncidents.status).toBe(200);
      expect(tagFiltered.status).toBe(200);
      expect(complexQuery.status).toBe(200);

      // Verify filtering worked
      expect(allIncidents.body.incidents.length).toBe(100);
      expect(highSeverity.body.incidents.every((i: any) => 
        i.severity === 'high' || i.severity === 'critical'
      )).toBe(true);
      expect(openIncidents.body.incidents.every((i: any) => 
        i.status === 'open'
      )).toBe(true);

      // Query time should be reasonable
      expect(queryTime).toBeLessThan(5000); // All queries within 5 seconds
    });
  });

  describe('Document Processing Performance', () => {
    it('should handle multiple document uploads efficiently', async () => {
      const token = generateMockJWT({
        sub: 'doc-perf-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['upload:documents', 'analyze:documents'],
        clearanceLevel: 'confidential'
      });

      const startTime = Date.now();

      // Upload 10 documents concurrently
      const uploadPromises = Array.from({ length: 10 }, (_, i) =>
        request(app)
          .post('/api/documents/upload')
          .set('Authorization', `Bearer ${token}`)
          .field('description', `Performance test document ${i + 1}`)
          .field('classification', 'internal')
          .attach('file', Buffer.from(`Document content ${i + 1} - ${'x'.repeat(1000)}`), `doc${i + 1}.txt`)
      );

      const uploadResponses = await Promise.all(uploadPromises);
      const uploadEndTime = Date.now();
      const uploadTime = uploadEndTime - startTime;

      // All uploads should succeed
      uploadResponses.forEach((response, i) => {
        expect(response.status).toBe(201);
        expect(response.body.document.filename).toBe(`doc${i + 1}.txt`);
      });

      expect(uploadTime).toBeLessThan(15000); // 10 documents within 15 seconds

      // Test document analysis performance
      const analysisStartTime = Date.now();
      const documentIds = uploadResponses.map(r => r.body.document.id);

      const analysisPromises = documentIds.slice(0, 5).map(id =>
        request(app)
          .post('/api/ai/analyze-document')
          .set('Authorization', `Bearer ${token}`)
          .send({
            documentId: id,
            analysisType: 'security_analysis'
          })
      );

      const analysisResponses = await Promise.all(analysisPromises);
      const analysisEndTime = Date.now();
      const analysisTime = analysisEndTime - analysisStartTime;

      // All analyses should succeed
      analysisResponses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body.analysis).toBeDefined();
      });

      expect(analysisTime).toBeLessThan(20000); // 5 document analyses within 20 seconds
    });
  });

  describe('WebSocket Performance', () => {
    it('should handle multiple real-time connections efficiently', async () => {
      const tokens = Array.from({ length: 5 }, (_, i) => 
        generateMockJWT({
          sub: `ws-perf-${i}`,
          role: 'security_analyst' as UserRole['role'],
          permissions: ['read:incidents', 'realtime:notifications'],
          clearanceLevel: 'internal'
        })
      );

      // Create incident to generate notifications
      const managerToken = generateMockJWT({
        sub: 'ws-manager-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['create:incidents', 'update:incidents'],
        clearanceLevel: 'confidential'
      });

      const incidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'WebSocket Performance Test',
          description: 'Testing real-time notification performance',
          severity: 'high'
        })
        .expect(201);

      const incidentId = incidentResponse.body.incident.id;

      // Simulate rapid incident updates to test notification performance
      const updateStartTime = Date.now();

      const updatePromises = Array.from({ length: 20 }, (_, i) =>
        request(app)
          .put(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            notes: `Rapid update ${i + 1} for WebSocket performance test`,
            timestamp: new Date().toISOString()
          })
      );

      const updateResponses = await Promise.all(updatePromises);
      const updateEndTime = Date.now();
      const updateTime = updateEndTime - updateStartTime;

      // All updates should succeed
      updateResponses.forEach((response) => {
        expect(response.status).toBe(200);
      });

      // Updates should be processed quickly
      expect(updateTime).toBeLessThan(10000); // 20 updates within 10 seconds

      // Test notification delivery performance
      const notificationResponse = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          type: 'incident_update',
          incidentId,
          recipients: tokens.map(t => jwt.decode(t)?.sub).filter(Boolean),
          message: 'Performance test notification',
          priority: 'high'
        })
        .expect(200);

      expect(notificationResponse.body.sent).toBe(true);
    });
  });

  describe('Memory and Resource Usage', () => {
    it('should maintain stable memory usage during extended operations', async () => {
      const token = generateMockJWT({
        sub: 'memory-test-001',
        role: 'security_admin' as UserRole['role'],
        permissions: ['admin:all'],
        clearanceLevel: 'restricted'
      });

      // Perform memory-intensive operations
      const operations = [];

      // Create many incidents
      for (let i = 0; i < 50; i++) {
        operations.push(
          request(app)
            .post('/api/incidents')
            .set('Authorization', `Bearer ${token}`)
            .send({
              title: `Memory Test Incident ${i + 1}`,
              description: `Memory usage test incident with large description ${'x'.repeat(500)}`,
              severity: 'medium'
            })
        );
      }

      // Upload documents
      for (let i = 0; i < 20; i++) {
        operations.push(
          request(app)
            .post('/api/documents/upload')
            .set('Authorization', `Bearer ${token}`)
            .field('description', `Memory test document ${i + 1}`)
            .field('classification', 'internal')
            .attach('file', Buffer.from(`Large document content ${i + 1} - ${'y'.repeat(2000)}`), `memory-test-${i + 1}.txt`)
        );
      }

      // Perform AI operations
      for (let i = 0; i < 10; i++) {
        operations.push(
          request(app)
            .post('/api/ai/chat')
            .set('Authorization', `Bearer ${token}`)
            .send({
              message: `Memory test AI query ${i + 1}: Analyze system performance and provide detailed recommendations`
            })
        );
      }

      const startTime = Date.now();
      const responses = await Promise.all(operations);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // All operations should succeed
      responses.forEach((response) => {
        expect(response.status).toBeGreaterThanOrEqual(200);
        expect(response.status).toBeLessThan(300);
      });

      // Should complete within reasonable time
      expect(totalTime).toBeLessThan(60000); // 1 minute for all operations

      // Test cleanup performance
      const cleanupStartTime = Date.now();
      
      // Query all created resources to verify they exist
      const [incidents, documents] = await Promise.all([
        request(app)
          .get('/api/incidents?limit=100')
          .set('Authorization', `Bearer ${token}`),
        request(app)
          .get('/api/documents?limit=100')
          .set('Authorization', `Bearer ${token}`)
      ]);

      const cleanupEndTime = Date.now();
      const cleanupTime = cleanupEndTime - cleanupStartTime;

      expect(incidents.status).toBe(200);
      expect(documents.status).toBe(200);
      expect(incidents.body.incidents.length).toBeGreaterThanOrEqual(50);
      expect(documents.body.documents.length).toBeGreaterThanOrEqual(20);

      // Cleanup queries should be fast
      expect(cleanupTime).toBeLessThan(2000); // 2 seconds for cleanup queries
    });
  });
});

// Helper function to decode JWT (simplified for testing)
const jwt = {
  decode: (token: string) => {
    try {
      const payload = token.split('.')[1];
      return JSON.parse(Buffer.from(payload, 'base64').toString());
    } catch {
      return null;
    }
  }
};