import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import axios from 'axios';
import aiRoutes from '../routes/ai.js';
import { sessionService } from '../services/sessionService.js';
import { authorizationService } from '../services/authorizationService.js';

// Mock dependencies
vi.mock('axios');
vi.mock('../services/sessionService.js');
vi.mock('../services/authorizationService.js');
vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn()
  }
}));

const mockedAxios = vi.mocked(axios);
const app = express();
app.use(express.json());

// Mock auth middleware
app.use((req, res, next) => {
  if (req.headers.authorization) {
    req.user = {
      sub: 'auth0|test-user-id',
      email: 'test@example.com',
      name: 'Test User',
      role: {
        role: 'security_analyst',
        permissions: {
          tools: [
            { toolId: 'siem_query', actions: ['read'], restrictions: {} }
          ],
          knowledge: [
            { classification: 'public', categories: ['general'] }
          ],
          incidents: [
            { level: 'read', severityLevels: ['low', 'medium'] }
          ]
        }
      },
      department: 'Security',
      'https://securebot.com/roles': ['security_analyst'],
      'https://securebot.com/permissions': {}
    };
  }
  next();
});

app.use('/api/ai', aiRoutes);

describe('AI Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /api/ai/chat', () => {
    it('should process chat request successfully', async () => {
      const mockSession = {
        sessionId: 'test-session',
        userId: 'auth0|test-user-id',
        conversationContext: {
          messages: [],
          activeTools: [],
          currentIncident: undefined
        }
      };

      const mockAiResponse = {
        data: {
          message: 'Hello! How can I help you with security incidents?',
          tools_used: [
            {
              tool_name: 'siem_query',
              action: 'get_incidents',
              success: true,
              execution_time: 1.2
            }
          ],
          knowledge_accessed: [],
          suggested_actions: ['Review recent incidents'],
          response_time: 2.1,
          timestamp: new Date().toISOString()
        }
      };

      vi.mocked(sessionService.instance.getSession).mockReturnValue(mockSession);
      vi.mocked(sessionService.instance.addMessage).mockReturnValue(true);
      vi.mocked(sessionService.instance.addActiveTool).mockReturnValue(true);
      mockedAxios.post.mockResolvedValue(mockAiResponse);

      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', 'Bearer valid-token')
        .send({
          message: 'What are the current incidents?',
          sessionId: 'test-session',
          context: { priority: 'high' }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Hello! How can I help you with security incidents?');
      expect(response.body.toolsUsed).toHaveLength(1);
      expect(response.body.suggestedActions).toContain('Review recent incidents');
    });

    it('should return 400 when message is missing', async () => {
      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', 'Bearer valid-token')
        .send({
          sessionId: 'test-session'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad request');
    });

    it('should return 403 when session access is denied', async () => {
      vi.mocked(sessionService.instance.getSession).mockReturnValue(null);

      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', 'Bearer valid-token')
        .send({
          message: 'Test message',
          sessionId: 'invalid-session'
        });

      expect(response.status).toBe(403);
      expect(response.body.error).toBe('Access denied');
    });

    it('should handle AI service unavailable', async () => {
      const mockSession = {
        sessionId: 'test-session',
        userId: 'auth0|test-user-id',
        conversationContext: { messages: [], activeTools: [] }
      };

      vi.mocked(sessionService.instance.getSession).mockReturnValue(mockSession);
      vi.mocked(sessionService.instance.addMessage).mockReturnValue(true);
      mockedAxios.post.mockRejectedValue({ code: 'ECONNREFUSED' });

      const response = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', 'Bearer valid-token')
        .send({
          message: 'Test message',
          sessionId: 'test-session'
        });

      expect(response.status).toBe(503);
      expect(response.body.error).toBe('Service unavailable');
    });
  });

  describe('POST /api/ai/query', () => {
    it('should process query request successfully', async () => {
      const mockAiResponse = {
        data: {
          query_type: 'incident_analysis',
          result: 'Analysis complete: 3 incidents found',
          tools_used: [],
          knowledge_accessed: [],
          filtered_fields: [],
          access_level: 'internal',
          response_time: 1.5,
          timestamp: new Date().toISOString()
        }
      };

      mockedAxios.post.mockResolvedValue(mockAiResponse);

      const response = await request(app)
        .post('/api/ai/query')
        .set('Authorization', 'Bearer valid-token')
        .send({
          queryType: 'incident_analysis',
          parameters: { severity: 'high' }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.queryType).toBe('incident_analysis');
      expect(response.body.result).toBe('Analysis complete: 3 incidents found');
    });

    it('should return 400 when query type is missing', async () => {
      const response = await request(app)
        .post('/api/ai/query')
        .set('Authorization', 'Bearer valid-token')
        .send({
          parameters: { severity: 'high' }
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad request');
    });
  });

  describe('GET /api/ai/sessions/:sessionId/history', () => {
    it('should return conversation history successfully', async () => {
      const mockSession = {
        sessionId: 'test-session',
        userId: 'auth0|test-user-id',
        conversationContext: { messages: [] }
      };

      const mockMessages = [
        {
          id: 'msg1',
          role: 'user',
          content: 'Hello',
          timestamp: new Date(),
          toolsUsed: [],
          metadata: {}
        },
        {
          id: 'msg2',
          role: 'assistant',
          content: 'Hi there!',
          timestamp: new Date(),
          toolsUsed: ['siem_query'],
          metadata: { response_time: 1.2 }
        }
      ];

      vi.mocked(sessionService.instance.getSession).mockReturnValue(mockSession);
      vi.mocked(sessionService.instance.getConversationHistory).mockReturnValue(mockMessages);
      mockedAxios.get.mockRejectedValue(new Error('AI service unavailable'));

      const response = await request(app)
        .get('/api/ai/sessions/test-session/history')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.messages).toHaveLength(2);
      expect(response.body.source).toBe('session_service_only');
    });

    it('should return 404 for invalid session', async () => {
      vi.mocked(sessionService.instance.getSession).mockReturnValue(null);

      const response = await request(app)
        .get('/api/ai/sessions/invalid-session/history')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Session not found');
    });
  });

  describe('GET /api/ai/tools', () => {
    it('should return available tools for user', async () => {
      const mockToolsWithTokens = {
        siem_query: {
          authorized: true,
          token: {
            accessToken: 'token123',
            expiresAt: new Date(),
            scopes: ['read']
          },
          restrictions: {}
        }
      };

      vi.mocked(authorizationService.instance.getUserToolsWithTokens).mockResolvedValue(mockToolsWithTokens);

      const response = await request(app)
        .get('/api/ai/tools')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.tools).toHaveLength(1);
      expect(response.body.tools[0]).toMatchObject({
        toolId: 'siem_query',
        authorized: true,
        hasValidToken: true,
        actions: ['read']
      });
    });

    it('should return 401 when not authenticated', async () => {
      const response = await request(app)
        .get('/api/ai/tools');

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Authentication required');
    });
  });

  describe('GET /api/ai/sessions/:sessionId/context', () => {
    it('should return session context successfully', async () => {
      const mockSession = {
        sessionId: 'test-session',
        userId: 'auth0|test-user-id',
        lastActivity: new Date(),
        conversationContext: {
          currentIncident: 'INC-001',
          activeTools: ['siem_query'],
          preferences: {
            notificationLevel: 'all',
            defaultView: 'dashboard',
            timezone: 'UTC',
            language: 'en'
          },
          messages: [{ id: '1' }, { id: '2' }]
        }
      };

      vi.mocked(sessionService.instance.getSession).mockReturnValue(mockSession);

      const response = await request(app)
        .get('/api/ai/sessions/test-session/context')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.context.currentIncident).toBe('INC-001');
      expect(response.body.context.activeTools).toContain('siem_query');
      expect(response.body.context.messageCount).toBe(2);
    });
  });

  describe('PUT /api/ai/sessions/:sessionId/context', () => {
    it('should update session context successfully', async () => {
      const mockSession = {
        sessionId: 'test-session',
        userId: 'auth0|test-user-id',
        conversationContext: {
          currentIncident: undefined,
          activeTools: [],
          preferences: {
            notificationLevel: 'all',
            defaultView: 'dashboard',
            timezone: 'UTC',
            language: 'en'
          },
          messages: []
        }
      };

      vi.mocked(sessionService.instance.getSession).mockReturnValue(mockSession);
      vi.mocked(sessionService.instance.setCurrentIncident).mockReturnValue(true);
      vi.mocked(sessionService.instance.addActiveTool).mockReturnValue(true);

      const response = await request(app)
        .put('/api/ai/sessions/test-session/context')
        .set('Authorization', 'Bearer valid-token')
        .send({
          currentIncident: 'INC-002',
          activeTools: ['siem_query', 'threat_intel']
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Context updated successfully');
    });
  });
});