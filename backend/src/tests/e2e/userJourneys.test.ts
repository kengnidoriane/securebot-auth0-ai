import { describe, it, beforeEach, expect } from 'vitest';
import request from 'supertest';
import { app } from '../../index';
import { generateMockJWT, createTestUser, cleanupTestData } from '../testUtils';
import { UserRole } from '../../services/auth0Service';

describe('End-to-End User Journey Tests', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  describe('Security Analyst Journey', () => {
    it('should complete full incident investigation workflow', async () => {
      const analystToken = generateMockJWT({
        sub: 'analyst-001',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents', 'create:incidents', 'chat:ai', 'read:documents'],
        clearanceLevel: 'internal'
      });

      // Step 1: Login and access dashboard
      const dashboardResponse = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);

      expect(dashboardResponse.body.incidents).toBeDefined();

      // Step 2: Create new incident
      const createIncidentResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          title: 'Suspicious Network Activity',
          description: 'Unusual traffic patterns detected',
          severity: 'medium',
          source: 'SIEM Alert'
        })
        .expect(201);

      const incidentId = createIncidentResponse.body.incident.id;

      // Step 3: Chat with AI about the incident
      const aiChatResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          message: `Analyze incident ${incidentId} and suggest investigation steps`,
          context: { incidentId }
        })
        .expect(200);

      expect(aiChatResponse.body.response).toContain('investigation');

      // Step 4: Upload related document
      const uploadResponse = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${analystToken}`)
        .field('incidentId', incidentId)
        .field('description', 'Network logs')
        .attach('file', Buffer.from('sample log data'), 'network.log')
        .expect(201);

      const documentId = uploadResponse.body.document.id;

      // Step 5: Analyze document with AI
      const documentAnalysisResponse = await request(app)
        .post('/api/ai/analyze-document')
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          documentId,
          analysisType: 'security_analysis'
        })
        .expect(200);

      expect(documentAnalysisResponse.body.analysis).toBeDefined();

      // Step 6: Update incident with findings
      const updateIncidentResponse = await request(app)
        .put(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          status: 'investigating',
          notes: 'AI analysis suggests potential data exfiltration attempt'
        })
        .expect(200);

      expect(updateIncidentResponse.body.incident.status).toBe('investigating');

      // Step 7: View incident history
      const historyResponse = await request(app)
        .get(`/api/incidents/${incidentId}/history`)
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);

      expect(historyResponse.body.history.length).toBeGreaterThan(0);
    });

    it('should handle restricted access gracefully', async () => {
      const limitedAnalystToken = generateMockJWT({
        sub: 'limited-analyst-001',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents'], // Limited permissions
        clearanceLevel: 'public'
      });

      // Step 1: Access allowed resources
      const incidentsResponse = await request(app)
        .get('/api/incidents')
        .set('Authorization', `Bearer ${limitedAnalystToken}`)
        .expect(200);

      expect(incidentsResponse.body.incidents).toBeDefined();

      // Step 2: Try to create incident (should fail)
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${limitedAnalystToken}`)
        .send({
          title: 'Test Incident',
          description: 'Test Description',
          severity: 'low'
        })
        .expect(403);

      expect(createResponse.body.error).toContain('Insufficient permissions');

      // Step 3: Try to access confidential document (should fail)
      const documentResponse = await request(app)
        .get('/api/documents/confidential-doc-123')
        .set('Authorization', `Bearer ${limitedAnalystToken}`)
        .expect(403);

      expect(documentResponse.body.error).toContain('Insufficient clearance');

      // Step 4: Chat with AI (should work but with limited context)
      const aiResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${limitedAnalystToken}`)
        .send({
          message: 'What security incidents should I be aware of?'
        })
        .expect(200);

      expect(aiResponse.body.response).toContain('based on your access level');
    });
  });

  describe('Incident Manager Journey', () => {
    it('should complete full incident management workflow', async () => {
      const managerToken = generateMockJWT({
        sub: 'manager-001',
        role: 'incident_manager' as UserRole,
        permissions: [
          'read:incidents', 'create:incidents', 'update:incidents', 'assign:incidents',
          'read:documents', 'upload:documents', 'chat:ai', 'use:external_tools'
        ],
        clearanceLevel: 'confidential'
      });

      // Step 1: Review dashboard and incident queue
      const dashboardResponse = await request(app)
        .get('/api/incidents?status=open&assignedTo=unassigned')
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      // Step 2: Create high-priority incident
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'Critical Security Breach',
          description: 'Unauthorized access detected in production systems',
          severity: 'critical',
          priority: 'high',
          accessLevel: 'confidential'
        })
        .expect(201);

      const incidentId = createResponse.body.incident.id;

      // Step 3: Assign incident to team members
      const assignResponse = await request(app)
        .post(`/api/incidents/${incidentId}/assign`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          assignedTo: ['analyst-001', 'analyst-002'],
          tasks: [
            { title: 'Investigate network logs', assignedTo: 'analyst-001' },
            { title: 'Check system integrity', assignedTo: 'analyst-002' }
          ]
        })
        .expect(200);

      // Step 4: Use AI to get external tool recommendations
      const aiToolResponse = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          message: 'What external tools should we use to investigate this breach?',
          context: { incidentId, useTools: true }
        })
        .expect(200);

      expect(aiToolResponse.body.toolsUsed).toBeDefined();

      // Step 5: Execute SIEM query through AI
      const siemResponse = await request(app)
        .post('/api/ai/tools/siem-query')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          query: 'failed_logins AND source_ip:external',
          timeRange: '24h',
          incidentId
        })
        .expect(200);

      expect(siemResponse.body.results).toBeDefined();

      // Step 6: Create incident response plan
      const planResponse = await request(app)
        .post(`/api/incidents/${incidentId}/response-plan`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          phases: [
            { name: 'Containment', tasks: ['Isolate affected systems'], duration: '2h' },
            { name: 'Investigation', tasks: ['Analyze logs', 'Interview users'], duration: '8h' },
            { name: 'Recovery', tasks: ['Restore systems', 'Update security'], duration: '4h' }
          ]
        })
        .expect(201);

      // Step 7: Monitor incident progress
      const progressResponse = await request(app)
        .get(`/api/incidents/${incidentId}/progress`)
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      expect(progressResponse.body.progress).toBeDefined();

      // Step 8: Generate incident report
      const reportResponse = await request(app)
        .post(`/api/incidents/${incidentId}/report`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          reportType: 'executive_summary',
          includeTimeline: true,
          includeImpactAnalysis: true
        })
        .expect(200);

      expect(reportResponse.body.report).toBeDefined();
    });

    it('should handle team coordination and notifications', async () => {
      const managerToken = generateMockJWT({
        sub: 'manager-002',
        role: 'incident_manager' as UserRole,
        permissions: [
          'read:incidents', 'update:incidents', 'assign:incidents',
          'send:notifications', 'read:team_activity'
        ]
      });

      // Step 1: Create incident requiring team coordination
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'Multi-System Outage',
          description: 'Critical systems experiencing widespread issues',
          severity: 'critical',
          requiresCoordination: true
        })
        .expect(201);

      const incidentId = createResponse.body.incident.id;

      // Step 2: Set up incident war room
      const warRoomResponse = await request(app)
        .post(`/api/incidents/${incidentId}/war-room`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          participants: ['manager-001', 'analyst-001', 'analyst-002', 'admin-001'],
          channels: ['voice', 'chat', 'screen_share']
        })
        .expect(201);

      // Step 3: Send escalation notifications
      const notificationResponse = await request(app)
        .post('/api/notifications/send')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          type: 'incident_escalation',
          incidentId,
          recipients: ['security_admin', 'ciso'],
          urgency: 'immediate',
          message: 'Critical incident requires immediate attention'
        })
        .expect(200);

      // Step 4: Monitor team activity
      const activityResponse = await request(app)
        .get(`/api/incidents/${incidentId}/team-activity`)
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      expect(activityResponse.body.activities).toBeDefined();

      // Step 5: Coordinate with external teams
      const externalResponse = await request(app)
        .post(`/api/incidents/${incidentId}/external-coordination`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          teams: ['legal', 'pr', 'customer_support'],
          coordinationType: 'notification',
          message: 'Security incident may impact customer data'
        })
        .expect(200);
    });
  });

  describe('Security Admin Journey', () => {
    it('should complete full system administration workflow', async () => {
      const adminToken = generateMockJWT({
        sub: 'admin-001',
        role: 'security_admin' as UserRole,
        permissions: ['admin:all'],
        clearanceLevel: 'top_secret'
      });

      // Step 1: Review system health and security metrics
      const metricsResponse = await request(app)
        .get('/api/admin/security-metrics')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(metricsResponse.body.metrics).toBeDefined();

      // Step 2: Review audit logs
      const auditResponse = await request(app)
        .get('/api/audit/logs?timeRange=24h&severity=high')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(auditResponse.body.logs).toBeDefined();

      // Step 3: Investigate suspicious activity
      const suspiciousActivity = auditResponse.body.logs.find((log: any) => 
        log.action.includes('failed_login') && log.attempts > 5
      );

      if (suspiciousActivity) {
        const investigationResponse = await request(app)
          .post('/api/admin/investigate-user')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            userId: suspiciousActivity.userId,
            investigationType: 'security_breach',
            timeRange: '7d'
          })
          .expect(200);

        expect(investigationResponse.body.investigation).toBeDefined();
      }

      // Step 4: Update security policies
      const policyResponse = await request(app)
        .put('/api/admin/security-policies')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          policies: {
            maxFailedLogins: 3,
            sessionTimeout: 1800,
            requireMFA: true,
            passwordComplexity: 'high'
          }
        })
        .expect(200);

      // Step 5: Generate compliance report
      const complianceResponse = await request(app)
        .post('/api/admin/compliance-report')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          framework: 'SOC2',
          period: 'quarterly',
          includeRemediation: true
        })
        .expect(200);

      expect(complianceResponse.body.report).toBeDefined();

      // Step 6: Configure AI agent security settings
      const aiConfigResponse = await request(app)
        .put('/api/admin/ai-security-config')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          maxTokensPerRequest: 4000,
          allowedTools: ['siem', 'ticketing', 'threat_intel'],
          knowledgeFiltering: 'strict',
          auditAllInteractions: true
        })
        .expect(200);

      // Step 7: Test security controls
      const securityTestResponse = await request(app)
        .post('/api/admin/security-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          tests: ['authorization', 'token_validation', 'data_leakage', 'rate_limiting'],
          scope: 'full_system'
        })
        .expect(200);

      expect(securityTestResponse.body.results).toBeDefined();
    });
  });

  describe('Cross-Role Collaboration', () => {
    it('should handle multi-user incident collaboration', async () => {
      const analystToken = generateMockJWT({
        sub: 'analyst-collab-001',
        role: 'security_analyst' as UserRole,
        permissions: ['read:incidents', 'update:incidents', 'chat:ai']
      });

      const managerToken = generateMockJWT({
        sub: 'manager-collab-001',
        role: 'incident_manager' as UserRole,
        permissions: ['read:incidents', 'update:incidents', 'assign:incidents']
      });

      const adminToken = generateMockJWT({
        sub: 'admin-collab-001',
        role: 'security_admin' as UserRole,
        permissions: ['admin:all']
      });

      // Manager creates incident
      const createResponse = await request(app)
        .post('/api/incidents')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          title: 'Collaborative Investigation',
          description: 'Multi-team investigation required',
          severity: 'high'
        })
        .expect(201);

      const incidentId = createResponse.body.incident.id;

      // Manager assigns to analyst
      await request(app)
        .post(`/api/incidents/${incidentId}/assign`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ assignedTo: ['analyst-collab-001'] })
        .expect(200);

      // Analyst updates incident
      await request(app)
        .put(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .send({
          status: 'investigating',
          notes: 'Initial analysis complete, escalation needed'
        })
        .expect(200);

      // Admin reviews and provides guidance
      await request(app)
        .post(`/api/incidents/${incidentId}/comments`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          comment: 'Approved for advanced investigation tools',
          visibility: 'team'
        })
        .expect(201);

      // Verify all users can see appropriate updates
      const analystView = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${analystToken}`)
        .expect(200);

      const managerView = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .expect(200);

      const adminView = await request(app)
        .get(`/api/incidents/${incidentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Each should see appropriate level of detail
      expect(analystView.body.incident.status).toBe('investigating');
      expect(managerView.body.incident.assignedTo).toContain('analyst-collab-001');
      expect(adminView.body.incident.comments).toBeDefined();
    });
  });
});