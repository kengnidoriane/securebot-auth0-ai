import { describe, it, beforeEach, expect } from 'vitest';
import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, createTestUser, cleanupTestData } from '../testUtils';
import { UserRole } from '../../services/auth0Service';
import WebSocket from 'ws';

describe('Multi-User Collaboration Tests', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  describe('Real-time Incident Collaboration', () => {
    it('should handle concurrent incident updates from multiple users', async () => {
      const analyst1Token = generateMockJWT({
        sub: 'analyst-concurrent-001',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['read:incidents', 'update:incidents', 'chat:ai'],
        clearanceLevel: 'internal'
      });

      const analyst2Token = generateMockJWT({
        sub: 'analyst-concurrent-002',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['read:incidents', 'update:incidents', 'chat:ai'],
        clearanceLevel: 'internal'
      });

      const managerToken = generateMockJWT({
        sub: 'manager-concurrent-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['read:incidents', 'update:incidents', 'assign:incidents'],
        clearanceLevel: 'confidential'
      });

      // Manager creates incident
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'Concurrent Investigation Test',
          description: 'Testing concurrent user updates',
          severity: 'high',
          status: 'open'
        })
        .expect(201);

      const incidentId = createResponse.body.incident.id;

      // Simulate concurrent updates from both analysts
      const [update1, update2] = await Promise.all([
        request(app)
          .put(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${analyst1Token}`)
          .send({
            status: 'investigating',
            notes: 'Analyst 1: Starting network analysis'
          }),
        request(app)
          .put(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${analyst2Token}`)
          .send({
            status: 'investigating',
            notes: 'Analyst 2: Checking system logs'
          })
      ]);

      // Both updates should succeed
      expect(update1.status).toBe(200);
      expect(update2.status).toBe(200);

      // Verify final state includes both updates
      const finalState = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      expect(finalState.body.incident.status).toBe('investigating');
      expect(finalState.body.incident.notes).toBeDefined();
    });

    it('should handle role-based access during collaboration', async () => {
      const analystToken = generateMockJWT({
        sub: 'analyst-role-001',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['read:incidents', 'update:incidents'],
        clearanceLevel: 'internal'
      });

      const managerToken = generateMockJWT({
        sub: 'manager-role-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['read:incidents', 'update:incidents', 'assign:incidents', 'escalate:incidents'],
        clearanceLevel: 'confidential'
      });

      const adminToken = generateMockJWT({
        sub: 'admin-role-001',
        role: 'security_admin' as UserRole['role'],
        permissions: ['admin:all'],
        clearanceLevel: 'restricted'
      });

      // Admin creates high-clearance incident
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Classified Security Breach',
          description: 'High-level security incident',
          severity: 'critical',
          accessLevel: 'confidential'
        })
        .expect(201);

      const incidentId = createResponse.body.incident.id;

      // Manager should be able to access confidential incident
      const managerAccess = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      expect(managerAccess.body.incident.title).toBe('Classified Security Breach');

      // Analyst with lower clearance should get filtered view
      const analystAccess = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);

      // Should get incident but with limited details
      expect(analystAccess.body.incident.title).toBeDefined();
      expect(analystAccess.body.incident.description).not.toBe('High-level security incident');

      // Manager assigns incident to analyst
      const assignResponse = await request(app)
        .post(`/api/incidents/${incidentId}/assign`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          assignedTo: ['analyst-role-001'],
          clearanceOverride: 'confidential'
        })
        .expect(200);

      // Now analyst should have elevated access to this specific incident
      const elevatedAccess = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);

      expect(elevatedAccess.body.incident.description).toBe('High-level security incident');
    });
  });

  describe('AI Agent Collaboration', () => {
    it('should handle multiple users chatting with AI simultaneously', async () => {
      const user1Token = generateMockJWT({
        sub: 'user-ai-001',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['chat:ai', 'read:incidents'],
        clearanceLevel: 'internal'
      });

      const user2Token = generateMockJWT({
        sub: 'user-ai-002',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['chat:ai', 'read:incidents', 'use:external_tools'],
        clearanceLevel: 'confidential'
      });

      // Create test incident for context
      const incidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${user2Token}`)
        .send({
          title: 'AI Collaboration Test',
          description: 'Testing AI multi-user support',
          severity: 'medium'
        })
        .expect(201);

      const incidentId = incidentResponse.body.incident.id;

      // Both users chat about the same incident simultaneously
      const [chat1, chat2] = await Promise.all([
        request(app)
          .post('/api/ai/chat')
          .set('Authorization', `Bearer ${user1Token}`)
          .send({
            message: `Analyze incident ${incidentId} from a technical perspective`,
            context: { incidentId }
          }),
        request(app)
          .post('/api/ai/chat')
          .set('Authorization', `Bearer ${user2Token}`)
          .send({
            message: `What management actions should we take for incident ${incidentId}?`,
            context: { incidentId, useTools: true }
          })
      ]);

      // Both should get appropriate responses
      expect(chat1.status).toBe(200);
      expect(chat2.status).toBe(200);

      // User 1 (analyst) should get technical response
      expect(chat1.body.response).toContain('technical');

      // User 2 (manager) should get management-focused response and may have used tools
      expect(chat2.body.response).toContain('management');
      if (chat2.body.toolsUsed) {
        expect(Array.isArray(chat2.body.toolsUsed)).toBe(true);
      }

      // Verify conversation histories are separate
      const history1 = await request(app)
        .get('/api/ai/chat/history')
        .set('Authorization', `Bearer ${user1Token}`)
        .expect(200);

      const history2 = await request(app)
        .get('/api/ai/chat/history')
        .set('Authorization', `Bearer ${user2Token}`)
        .expect(200);

      expect(history1.body.messages).not.toEqual(history2.body.messages);
    });

    it('should maintain context isolation between user sessions', async () => {
      const user1Token = generateMockJWT({
        sub: 'user-context-001',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['chat:ai', 'read:documents'],
        clearanceLevel: 'internal'
      });

      const user2Token = generateMockJWT({
        sub: 'user-context-002',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['chat:ai', 'read:documents'],
        clearanceLevel: 'internal'
      });

      // User 1 uploads and discusses a document
      const uploadResponse = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${user1Token}`)
        .field('description', 'Sensitive analysis report')
        .field('classification', 'internal')
        .attach('file', Buffer.from('sensitive data'), 'report.txt')
        .expect(201);

      const documentId = uploadResponse.body.document.id;

      // User 1 chats about the document
      const user1Chat = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({
          message: `Analyze the document ${documentId}`,
          context: { documentId }
        })
        .expect(200);

      expect(user1Chat.body.response).toBeDefined();

      // User 2 tries to reference the same document in their chat
      const user2Chat = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${user2Token}`)
        .send({
          message: `What did you learn from document ${documentId}?`
        })
        .expect(200);

      // User 2 should not have access to User 1's document context
      expect(user2Chat.body.response).not.toContain('sensitive data');
      expect(user2Chat.body.response).toContain('access');
    });
  });

  describe('Document Collaboration', () => {
    it('should handle concurrent document uploads and analysis', async () => {
      const user1Token = generateMockJWT({
        sub: 'user-doc-001',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['upload:documents', 'read:documents', 'analyze:documents'],
        clearanceLevel: 'internal'
      });

      const user2Token = generateMockJWT({
        sub: 'user-doc-002',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['upload:documents', 'read:documents', 'analyze:documents'],
        clearanceLevel: 'confidential'
      });

      // Create incident for document context
      const incidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${user2Token}`)
        .send({
          title: 'Document Analysis Test',
          description: 'Testing concurrent document handling',
          severity: 'medium'
        })
        .expect(201);

      const incidentId = incidentResponse.body.incident.id;

      // Both users upload documents simultaneously
      const [upload1, upload2] = await Promise.all([
        request(app)
          .post('/api/documents/upload')
          .set('Authorization', `Bearer ${user1Token}`)
          .field('incidentId', incidentId)
          .field('description', 'Network logs from User 1')
          .field('classification', 'internal')
          .attach('file', Buffer.from('network log data 1'), 'network1.log'),
        request(app)
          .post('/api/documents/upload')
          .set('Authorization', `Bearer ${user2Token}`)
          .field('incidentId', incidentId)
          .field('description', 'System logs from User 2')
          .field('classification', 'confidential')
          .attach('file', Buffer.from('system log data 2'), 'system2.log')
      ]);

      expect(upload1.status).toBe(201);
      expect(upload2.status).toBe(201);

      const doc1Id = upload1.body.document.id;
      const doc2Id = upload2.body.document.id;

      // Both users analyze their documents simultaneously
      const [analysis1, analysis2] = await Promise.all([
        request(app)
          .post('/api/ai/analyze-document')
          .set('Authorization', `Bearer ${user1Token}`)
          .send({
            documentId: doc1Id,
            analysisType: 'network_analysis'
          }),
        request(app)
          .post('/api/ai/analyze-document')
          .set('Authorization', `Bearer ${user2Token}`)
          .send({
            documentId: doc2Id,
            analysisType: 'system_analysis'
          })
      ]);

      expect(analysis1.status).toBe(200);
      expect(analysis2.status).toBe(200);

      // User 1 should not be able to access User 2's confidential document
      const unauthorizedAccess = await request(app)
        .get(`/api/documents/${doc2Id}`)
        .set('Authorization', `Bearer ${user1Token}`)
        .expect(403);

      expect(unauthorizedAccess.body.error).toContain('clearance');

      // User 2 should be able to access both documents
      const authorizedAccess1 = await request(app)
        .get(`/api/documents/${doc1Id}`)
        .set('Authorization', `Bearer ${user2Token}`)
        .expect(200);

      const authorizedAccess2 = await request(app)
        .get(`/api/documents/${doc2Id}`)
        .set('Authorization', `Bearer ${user2Token}`)
        .expect(200);

      expect(authorizedAccess1.body.document.description).toBe('Network logs from User 1');
      expect(authorizedAccess2.body.document.description).toBe('System logs from User 2');
    });
  });

  describe('Performance and Load Testing', () => {
    it('should handle multiple concurrent AI requests without degradation', async () => {
      const tokens = Array.from({ length: 5 }, (_, i) => 
        generateMockJWT({
          sub: `load-test-user-${i}`,
          role: 'security_analyst' as UserRole['role'],
          permissions: ['chat:ai'],
          clearanceLevel: 'internal'
        })
      );

      const startTime = Date.now();

      // Send 5 concurrent AI requests
      const requests = tokens.map((token, i) =>
        request(app)
          .post('/api/ai/chat')
          .set('Authorization', `Bearer ${token}`)
          .send({
            message: `Performance test query ${i + 1}: What are the current security threats?`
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

      // Performance should be reasonable (under 10 seconds for 5 concurrent requests)
      expect(totalTime).toBeLessThan(10000);

      // Average response time should be under 2 seconds
      const avgResponseTime = totalTime / responses.length;
      expect(avgResponseTime).toBeLessThan(2000);
    });

    it('should handle high-frequency incident updates', async () => {
      const managerToken = generateMockJWT({
        sub: 'load-manager-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['read:incidents', 'update:incidents', 'create:incidents'],
        clearanceLevel: 'confidential'
      });

      // Create base incident
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'Load Test Incident',
          description: 'Testing high-frequency updates',
          severity: 'medium'
        })
        .expect(201);

      const incidentId = createResponse.body.incident.id;

      const startTime = Date.now();

      // Perform 10 rapid updates
      const updatePromises = Array.from({ length: 10 }, (_, i) =>
        request(app)
          .put(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({
            notes: `Update ${i + 1}: Status check at ${new Date().toISOString()}`
          })
      );

      const updateResponses = await Promise.all(updatePromises);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // All updates should succeed
      updateResponses.forEach((response, i) => {
        expect(response.status).toBe(200);
      });

      // Should complete within reasonable time (under 5 seconds)
      expect(totalTime).toBeLessThan(5000);

      // Verify final state
      const finalState = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      expect(finalState.body.incident.notes).toContain('Update');
    });
  });
});