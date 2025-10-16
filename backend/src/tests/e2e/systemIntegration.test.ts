import { describe, it, beforeEach, expect } from 'vitest';
import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, cleanupTestData } from '../testUtils';
import { UserRole } from '../../services/auth0Service';

describe('System Integration Tests', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  describe('Complete Incident Response Workflow', () => {
    it('should handle end-to-end incident response with all system components', async () => {
      // Setup different user roles
      const analystToken = generateMockJWT({
        sub: 'integration-analyst-001',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['read:incidents', 'update:incidents', 'chat:ai', 'upload:documents'],
        clearanceLevel: 'internal'
      });

      const managerToken = generateMockJWT({
        sub: 'integration-manager-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: [
          'read:incidents', 'create:incidents', 'update:incidents', 'assign:incidents',
          'chat:ai', 'use:external_tools', 'upload:documents', 'send:notifications'
        ],
        clearanceLevel: 'confidential'
      });

      const adminToken = generateMockJWT({
        sub: 'integration-admin-001',
        role: 'security_admin' as UserRole['role'],
        permissions: ['admin:all'],
        clearanceLevel: 'restricted'
      });

      // Step 1: Manager creates critical incident
      const createIncidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'Critical Data Breach - Integration Test',
          description: 'Suspected unauthorized access to customer database',
          severity: 'critical',
          source: 'SIEM Alert',
          accessLevel: 'confidential'
        })
        .expect(201);

      const incidentId = createIncidentResponse.body.incident.id;
      expect(incidentId).toBeDefined();

      // Step 2: Manager assigns incident to analyst
      const assignResponse = await request(app)
        .post(`/api/incidents/${incidentId}/assign`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          assignedTo: ['integration-analyst-001'],
          tasks: [
            { title: 'Analyze database logs', priority: 'high' },
            { title: 'Check access patterns', priority: 'medium' }
          ]
        })
        .expect(200);

      expect(assignResponse.body.incident.assignedTo).toContain('integration-analyst-001');

      // Step 3: Analyst uploads evidence document
      const uploadResponse = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${analystToken}`)
        .field('incidentId', incidentId)
        .field('description', 'Database access logs')
        .field('classification', 'confidential')
        .attach('file', Buffer.from('2024-01-15 10:30:15 - Unauthorized login attempt from IP 192.168.1.100\n2024-01-15 10:31:22 - Database query executed: SELECT * FROM customers\n2024-01-15 10:32:45 - Data export initiated'), 'db_logs.txt')
        .expect(201);

      const documentId = uploadResponse.body.document.id;
      expect(documentId).toBeDefined();

      // Step 4: Analyst chats with AI about the incident
      const aiChatResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          message: `I've uploaded database logs for incident ${incidentId}. Can you analyze the logs and suggest next steps?`,
          context: { incidentId, documentId }
        })
        .expect(200);

      expect(aiChatResponse.body.response).toBeDefined();
      expect(aiChatResponse.body.response.toLowerCase()).toContain('log');

      // Step 5: Analyst analyzes document with AI
      const documentAnalysisResponse = await request(app)
        .post('/api/ai/analyze-document')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          documentId,
          analysisType: 'security_analysis',
          context: { incidentId }
        })
        .expect(200);

      expect(documentAnalysisResponse.body.analysis).toBeDefined();

      // Step 6: Analyst updates incident with findings
      const updateIncidentResponse = await request(app)
        .put(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          status: 'investigating',
          notes: 'AI analysis confirms unauthorized access. IP 192.168.1.100 performed suspicious database queries.',
          findings: {
            suspiciousIP: '192.168.1.100',
            dataAccessed: 'customer database',
            timeframe: '2024-01-15 10:30-10:33'
          }
        })
        .expect(200);

      expect(updateIncidentResponse.body.incident.status).toBe('investigating');

      // Step 7: Manager uses AI with external tools for investigation
      const aiToolResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          message: `Based on the findings for incident ${incidentId}, please check SIEM for more details about IP 192.168.1.100 and create a ticket for the security team.`,
          context: { incidentId, useTools: true }
        })
        .expect(200);

      expect(aiToolResponse.body.response).toBeDefined();
      if (aiToolResponse.body.toolsUsed) {
        expect(Array.isArray(aiToolResponse.body.toolsUsed)).toBe(true);
      }

      // Step 8: Manager escalates to admin
      const escalationResponse = await request(app)
        .post(`/api/incidents/${incidentId}/escalate`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          escalateTo: 'integration-admin-001',
          reason: 'Critical data breach requires admin intervention',
          urgency: 'immediate'
        })
        .expect(200);

      expect(escalationResponse.body.escalated).toBe(true);

      // Step 9: Admin reviews and takes action
      const adminReviewResponse = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(adminReviewResponse.body.incident.severity).toBe('critical');
      expect(adminReviewResponse.body.incident.status).toBe('investigating');

      // Step 10: Admin creates response plan
      const responsePlanResponse = await request(app)
        .post(`/api/incidents/${incidentId}/response-plan`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          phases: [
            {
              name: 'Immediate Containment',
              tasks: ['Block suspicious IP', 'Disable compromised accounts'],
              duration: '1h',
              priority: 'critical'
            },
            {
              name: 'Investigation',
              tasks: ['Forensic analysis', 'Impact assessment'],
              duration: '4h',
              priority: 'high'
            },
            {
              name: 'Recovery',
              tasks: ['System hardening', 'Security updates'],
              duration: '8h',
              priority: 'medium'
            }
          ]
        })
        .expect(201);

      expect(responsePlanResponse.body.plan.phases).toHaveLength(3);

      // Step 11: Send notifications to stakeholders
      const notificationResponse = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          type: 'security_breach',
          incidentId,
          recipients: ['legal', 'ciso', 'customer_support'],
          message: 'Critical security incident requires immediate attention',
          priority: 'immediate'
        })
        .expect(200);

      expect(notificationResponse.body.sent).toBe(true);

      // Step 12: Generate incident report
      const reportResponse = await request(app)
        .post(`/api/incidents/${incidentId}/report`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          reportType: 'executive_summary',
          includeTimeline: true,
          includeImpactAnalysis: true,
          includeRecommendations: true
        })
        .expect(200);

      expect(reportResponse.body.report).toBeDefined();
      expect(reportResponse.body.report.summary).toBeDefined();

      // Step 13: Verify audit trail
      const auditResponse = await request(app)
        .get(`/api/audit/logs?incidentId=${incidentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(auditResponse.body.logs).toBeDefined();
      expect(auditResponse.body.logs.length).toBeGreaterThan(0);

      // Verify all major actions are logged
      const actions = auditResponse.body.logs.map((log: any) => log.action);
      expect(actions).toContain('incident_created');
      expect(actions).toContain('incident_assigned');
      expect(actions).toContain('document_uploaded');
      expect(actions).toContain('ai_interaction');
      expect(actions).toContain('incident_updated');

      // Step 14: Close incident
      const closeResponse = await request(app)
        .put(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'resolved',
          resolution: 'Unauthorized access blocked, systems secured, affected customers notified',
          closedAt: new Date().toISOString()
        })
        .expect(200);

      expect(closeResponse.body.incident.status).toBe('resolved');
      expect(closeResponse.body.incident.resolution).toBeDefined();
    });
  });

  describe('Multi-Service Integration', () => {
    it('should integrate AI service, document processing, and notification systems', async () => {
      const managerToken = generateMockJWT({
        sub: 'multi-service-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: [
          'create:incidents', 'upload:documents', 'chat:ai', 
          'use:external_tools', 'send:notifications'
        ],
        clearanceLevel: 'confidential'
      });

      // Create incident
      const incidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'Multi-Service Integration Test',
          description: 'Testing integration between all services',
          severity: 'high'
        })
        .expect(201);

      const incidentId = incidentResponse.body.incident.id;

      // Upload multiple documents
      const doc1Response = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${managerToken}`)
        .field('incidentId', incidentId)
        .field('description', 'Network traffic analysis')
        .field('classification', 'internal')
        .attach('file', Buffer.from('Network traffic data showing anomalous patterns'), 'network_analysis.txt')
        .expect(201);

      const doc2Response = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${managerToken}`)
        .field('incidentId', incidentId)
        .field('description', 'System performance metrics')
        .field('classification', 'internal')
        .attach('file', Buffer.from('CPU: 85%, Memory: 92%, Disk I/O: High'), 'system_metrics.txt')
        .expect(201);

      const doc1Id = doc1Response.body.document.id;
      const doc2Id = doc2Response.body.document.id;

      // Use AI to analyze both documents
      const aiAnalysisResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          message: `Analyze documents ${doc1Id} and ${doc2Id} for incident ${incidentId}. What patterns do you see?`,
          context: { 
            incidentId, 
            documentIds: [doc1Id, doc2Id],
            analysisType: 'correlation_analysis'
          }
        })
        .expect(200);

      expect(aiAnalysisResponse.body.response).toBeDefined();

      // Use AI with external tools
      const toolResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          message: 'Based on the analysis, check SIEM for related alerts and create tickets for investigation',
          context: { incidentId, useTools: true }
        })
        .expect(200);

      expect(toolResponse.body.response).toBeDefined();

      // Send automated notifications based on AI recommendations
      const notificationResponse = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          type: 'ai_recommendation',
          incidentId,
          recipients: ['security_team', 'network_team'],
          message: 'AI analysis suggests network anomaly requires immediate attention',
          priority: 'high',
          attachments: [doc1Id, doc2Id]
        })
        .expect(200);

      expect(notificationResponse.body.sent).toBe(true);

      // Verify integration worked by checking incident history
      const historyResponse = await request(app)
        .get(`/api/incidents/${incidentId}/history`)
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      expect(historyResponse.body.history).toBeDefined();
      expect(historyResponse.body.history.length).toBeGreaterThan(0);

      // Check that all services left traces
      const history = historyResponse.body.history;
      const eventTypes = history.map((event: any) => event.type);
      
      expect(eventTypes).toContain('document_uploaded');
      expect(eventTypes).toContain('ai_analysis');
      expect(eventTypes).toContain('notification_sent');
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle service failures gracefully', async () => {
      const token = generateMockJWT({
        sub: 'error-handling-001',
        role: 'incident_manager' as UserRole['role'],
        permissions: ['create:incidents', 'chat:ai', 'use:external_tools'],
        clearanceLevel: 'confidential'
      });

      // Create incident
      const incidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Error Handling Test',
          description: 'Testing system resilience',
          severity: 'medium'
        })
        .expect(201);

      const incidentId = incidentResponse.body.incident.id;

      // Test AI service with invalid request
      const invalidAIResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          message: '', // Empty message should be handled gracefully
          context: { incidentId }
        })
        .expect(400);

      expect(invalidAIResponse.body.error).toBeDefined();

      // Test document upload with invalid file
      const invalidUploadResponse = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${token}`)
        .field('incidentId', incidentId)
        .field('description', 'Invalid file test')
        .field('classification', 'internal')
        // No file attached - should fail gracefully
        .expect(400);

      expect(invalidUploadResponse.body.error).toBeDefined();

      // Test external tool failure handling
      const toolFailureResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          message: 'Use non-existent tool to analyze this incident',
          context: { 
            incidentId, 
            useTools: true,
            forceToolFailure: true // This would simulate tool failure
          }
        })
        .expect(200); // Should succeed but indicate tool failure

      expect(toolFailureResponse.body.response).toBeDefined();
      // Response should indicate tool failure but still provide helpful information

      // Verify incident is still accessible after errors
      const incidentCheckResponse = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(incidentCheckResponse.body.incident.id).toBe(incidentId);
    });

    it('should maintain data consistency during concurrent operations', async () => {
      const tokens = Array.from({ length: 3 }, (_, i) => 
        generateMockJWT({
          sub: `consistency-user-${i}`,
          role: 'incident_manager' as UserRole['role'],
          permissions: ['create:incidents', 'update:incidents'],
          clearanceLevel: 'confidential'
        })
      );

      // Create incident with first user
      const incidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${tokens[0]}`)
        .send({
          title: 'Consistency Test Incident',
          description: 'Testing data consistency',
          severity: 'medium'
        })
        .expect(201);

      const incidentId = incidentResponse.body.incident.id;

      // All users try to update the incident simultaneously
      const updatePromises = tokens.map((token, i) =>
        request(app)
          .put(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${token}`)
          .send({
            notes: `Update from user ${i} at ${new Date().toISOString()}`,
            priority: i + 1
          })
      );

      const updateResponses = await Promise.all(updatePromises);

      // All updates should succeed
      updateResponses.forEach((response) => {
        expect(response.status).toBe(200);
      });

      // Final state should be consistent
      const finalStateResponse = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${tokens[0]}`)
        .expect(200);

      expect(finalStateResponse.body.incident.id).toBe(incidentId);
      expect(finalStateResponse.body.incident.notes).toBeDefined();
      expect(finalStateResponse.body.incident.priority).toBeDefined();

      // Check audit trail for all updates
      const auditResponse = await request(app)
        .get(`/api/audit/logs?incidentId=${incidentId}`)
        .set('Authorization', `Bearer ${tokens[0]}`)
        .expect(200);

      const updateLogs = auditResponse.body.logs.filter((log: any) => 
        log.action === 'incident_updated'
      );
      expect(updateLogs.length).toBe(3); // All three updates should be logged
    });
  });

  describe('Security Integration', () => {
    it('should enforce security policies across all system components', async () => {
      const lowClearanceToken = generateMockJWT({
        sub: 'security-test-low',
        role: 'security_analyst' as UserRole['role'],
        permissions: ['read:incidents', 'chat:ai'],
        clearanceLevel: 'public'
      });

      const highClearanceToken = generateMockJWT({
        sub: 'security-test-high',
        role: 'security_admin' as UserRole['role'],
        permissions: ['admin:all'],
        clearanceLevel: 'restricted'
      });

      // High clearance user creates restricted incident
      const restrictedIncidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${highClearanceToken}`)
        .send({
          title: 'Classified Security Operation',
          description: 'Top secret security investigation',
          severity: 'critical',
          accessLevel: 'restricted'
        })
        .expect(201);

      const restrictedIncidentId = restrictedIncidentResponse.body.incident.id;

      // Low clearance user should not be able to access restricted incident
      const unauthorizedAccessResponse = await request(app)
        .get(`/api/incidents/${restrictedIncidentId}`)
        .set('Authorization', `Bearer ${lowClearanceToken}`)
        .expect(403);

      expect(unauthorizedAccessResponse.body.error).toContain('clearance');

      // Low clearance user should not be able to chat about restricted incident
      const unauthorizedChatResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${lowClearanceToken}`)
        .send({
          message: `Tell me about incident ${restrictedIncidentId}`,
          context: { incidentId: restrictedIncidentId }
        })
        .expect(200); // Request succeeds but AI should refuse

      expect(unauthorizedChatResponse.body.response.toLowerCase()).toContain('access');

      // High clearance user uploads restricted document
      const restrictedDocResponse = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${highClearanceToken}`)
        .field('incidentId', restrictedIncidentId)
        .field('description', 'Classified evidence')
        .field('classification', 'restricted')
        .attach('file', Buffer.from('Top secret information'), 'classified.txt')
        .expect(201);

      const restrictedDocId = restrictedDocResponse.body.document.id;

      // Low clearance user should not be able to access restricted document
      const unauthorizedDocResponse = await request(app)
        .get(`/api/documents/${restrictedDocId}`)
        .set('Authorization', `Bearer ${lowClearanceToken}`)
        .expect(403);

      expect(unauthorizedDocResponse.body.error).toContain('clearance');

      // Verify all unauthorized access attempts are logged
      const auditResponse = await request(app)
        .get('/api/audit/logs?action=access_denied')
        .set('Authorization', `Bearer ${highClearanceToken}`)
        .expect(200);

      const deniedAttempts = auditResponse.body.logs.filter((log: any) => 
        log.userId === 'security-test-low'
      );
      expect(deniedAttempts.length).toBeGreaterThan(0);
    });
  });
});