import { Router, Request, Response } from 'express';
import axios from 'axios';
import { sessionService } from '../services/sessionService.js';
import { authorizationService } from '../services/authorizationService.js';
import { auditService } from '../services/auditService.js';
import { AuditAction, AuditResource } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';

const router = Router();

// AI Service configuration
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

/**
 * POST /api/ai/chat
 * Chat with the AI agent with role-based context and tool access
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */
router.post('/chat', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { message, sessionId, context } = req.body;

    if (!message || !sessionId) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'Message and sessionId are required'
      });
    }

    // Validate session ownership
    const session = sessionService.instance.getSession(sessionId);
    if (!session || session.userId !== req.user.sub) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'Invalid session or access denied'
      });
    }

    // Add user message to session history
    sessionService.instance.addMessage(sessionId, {
      role: 'user',
      content: message,
      metadata: context
    });

    // Prepare request for AI service
    const aiRequest = {
      message,
      session_id: sessionId,
      context: {
        ...context,
        user_id: req.user.sub,
        user_role: req.user.role.role,
        user_permissions: req.user.role.permissions,
        current_incident: session.conversationContext?.currentIncident,
        active_tools: session.conversationContext?.activeTools || []
      }
    };

    // Forward request to AI service
    const aiResponse = await axios.post(
      `${AI_SERVICE_URL}/api/ai/chat`,
      aiRequest,
      {
        headers: {
          'Authorization': req.headers.authorization,
          'Content-Type': 'application/json'
        },
        timeout: 30000 // 30 second timeout
      }
    );

    const response = aiResponse.data;

    // Add AI response to session history
    sessionService.instance.addMessage(sessionId, {
      role: 'assistant',
      content: response.message,
      toolsUsed: response.tools_used?.map((tool: any) => tool.tool_name) || [],
      metadata: {
        tools_used: response.tools_used,
        knowledge_accessed: response.knowledge_accessed,
        suggested_actions: response.suggested_actions,
        response_time: response.response_time
      }
    });

    // Update active tools in session
    if (response.tools_used && response.tools_used.length > 0) {
      for (const tool of response.tools_used) {
        sessionService.instance.addActiveTool(sessionId, tool.tool_name);
      }
    }

    logger.info(`Chat response generated for user ${req.user.email} in session ${sessionId}`);

    // Log AI interaction for audit
    try {
      await auditService.logAIInteraction({
        userId: req.user.sub,
        sessionId,
        query: message,
        response: response.message,
        toolsUsed: response.tools_used?.map((tool: any) => tool.tool_name) || [],
        knowledgeAccessed: response.knowledge_accessed || [],
        responseTime: response.response_time || 0
      });

      // Also log the AI chat action
      await auditService.logAction(
        req.user.sub,
        AuditAction.AI_CHAT,
        AuditResource.AI_AGENT,
        req,
        true,
        {
          sessionId,
          toolsUsed: response.tools_used?.length || 0,
          knowledgeAccessed: response.knowledge_accessed?.length || 0,
          responseTime: response.response_time
        }
      );
    } catch (auditError) {
      logger.error('Failed to log AI interaction audit:', auditError);
      // Don't fail the request if audit logging fails
    }

    res.json({
      success: true,
      message: response.message,
      sessionId,
      toolsUsed: response.tools_used || [],
      knowledgeAccessed: response.knowledge_accessed || [],
      suggestedActions: response.suggested_actions || [],
      responseTime: response.response_time,
      timestamp: response.timestamp
    });

  } catch (error) {
    logger.error('Chat endpoint error:', error);

    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNREFUSED') {
        return res.status(503).json({
          error: 'Service unavailable',
          message: 'AI service is currently unavailable'
        });
      }
      
      if (error.response?.status === 401) {
        return res.status(401).json({
          error: 'Authentication failed',
          message: 'AI service authentication failed'
        });
      }

      if (error.response?.status === 403) {
        return res.status(403).json({
          error: 'Access denied',
          message: 'Insufficient permissions for AI service'
        });
      }
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to process chat request'
    });
  }
});

/**
 * POST /api/ai/query
 * Query the AI agent for specific information with role-based filtering
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */
router.post('/query', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { queryType, parameters } = req.body;

    if (!queryType) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'Query type is required'
      });
    }

    // Prepare request for AI service
    const aiRequest = {
      query_type: queryType,
      parameters: {
        ...parameters,
        user_id: req.user.sub,
        user_role: req.user.role.role,
        user_permissions: req.user.role.permissions
      }
    };

    // Forward request to AI service
    const aiResponse = await axios.post(
      `${AI_SERVICE_URL}/api/ai/query`,
      aiRequest,
      {
        headers: {
          'Authorization': req.headers.authorization,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      }
    );

    const response = aiResponse.data;

    logger.info(`Query response generated for user ${req.user.email}: ${queryType}`);

    res.json({
      success: true,
      queryType: response.query_type,
      result: response.result,
      toolsUsed: response.tools_used || [],
      knowledgeAccessed: response.knowledge_accessed || [],
      filteredFields: response.filtered_fields || [],
      accessLevel: response.access_level,
      responseTime: response.response_time,
      timestamp: response.timestamp
    });

  } catch (error) {
    logger.error('Query endpoint error:', error);

    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNREFUSED') {
        return res.status(503).json({
          error: 'Service unavailable',
          message: 'AI service is currently unavailable'
        });
      }
      
      if (error.response?.status === 401) {
        return res.status(401).json({
          error: 'Authentication failed',
          message: 'AI service authentication failed'
        });
      }

      if (error.response?.status === 403) {
        return res.status(403).json({
          error: 'Access denied',
          message: 'Insufficient permissions for AI service'
        });
      }
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to process query request'
    });
  }
});

/**
 * GET /api/ai/sessions/:sessionId/history
 * Get conversation history for a session with role-based filtering
 * Requirements: 4.1, 4.2, 4.4
 */
router.get('/sessions/:sessionId/history', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { sessionId } = req.params;
    const { limit } = req.query;

    // Validate session ownership
    const session = sessionService.instance.getSession(sessionId);
    if (!session || session.userId !== req.user.sub) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'Session does not exist or access denied'
      });
    }

    // Get conversation history from session service
    const messages = sessionService.instance.getConversationHistory(
      sessionId,
      limit ? parseInt(limit as string) : undefined
    );

    // Apply role-based filtering to messages
    const filteredMessages = messages.map(message => {
      // Filter sensitive information based on user role
      const filteredMessage = { ...message };

      // Security analysts can't see admin-level tool usage details
      if (req.user!.role.role === 'security_analyst' && message.toolsUsed) {
        filteredMessage.toolsUsed = message.toolsUsed.filter(tool => 
          !tool.includes('admin') && !tool.includes('audit')
        );
      }

      // Remove sensitive metadata for lower privilege users
      if (req.user!.role.role !== 'security_admin' && message.metadata) {
        const { tools_used, knowledge_accessed, ...safeMetadata } = message.metadata;
        filteredMessage.metadata = safeMetadata;
      }

      return filteredMessage;
    });

    // Try to get additional history from AI service if available
    try {
      const aiResponse = await axios.get(
        `${AI_SERVICE_URL}/api/ai/sessions/${sessionId}/history`,
        {
          headers: {
            'Authorization': req.headers.authorization
          },
          timeout: 10000
        }
      );

      // Merge AI service history with session service history
      const aiHistory = aiResponse.data.history || [];
      
      res.json({
        success: true,
        sessionId,
        messages: filteredMessages,
        aiServiceHistory: aiHistory,
        totalMessages: filteredMessages.length,
        source: 'session_service'
      });

    } catch (aiError) {
      // If AI service is unavailable, return session service history only
      logger.warn('AI service unavailable for history retrieval, using session service only');
      
      res.json({
        success: true,
        sessionId,
        messages: filteredMessages,
        totalMessages: filteredMessages.length,
        source: 'session_service_only'
      });
    }

  } catch (error) {
    logger.error('History endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve conversation history'
    });
  }
});

/**
 * GET /api/ai/sessions/:sessionId/context
 * Get current conversation context for a session
 * Requirements: 4.1, 4.2, 4.4
 */
router.get('/sessions/:sessionId/context', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { sessionId } = req.params;

    // Validate session ownership
    const session = sessionService.instance.getSession(sessionId);
    if (!session || session.userId !== req.user.sub) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'Session does not exist or access denied'
      });
    }

    const context = session.conversationContext;
    if (!context) {
      return res.status(404).json({
        error: 'Context not found',
        message: 'No conversation context available'
      });
    }

    res.json({
      success: true,
      sessionId,
      context: {
        currentIncident: context.currentIncident,
        activeTools: context.activeTools,
        preferences: context.preferences,
        messageCount: context.messages.length,
        lastActivity: session.lastActivity
      }
    });

  } catch (error) {
    logger.error('Context endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve conversation context'
    });
  }
});

/**
 * PUT /api/ai/sessions/:sessionId/context
 * Update conversation context for a session
 * Requirements: 4.1, 4.2, 4.4
 */
router.put('/sessions/:sessionId/context', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { sessionId } = req.params;
    const { currentIncident, activeTools, preferences } = req.body;

    // Validate session ownership
    const session = sessionService.instance.getSession(sessionId);
    if (!session || session.userId !== req.user.sub) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'Session does not exist or access denied'
      });
    }

    // Update context elements
    let updated = false;

    if (currentIncident !== undefined) {
      if (currentIncident) {
        sessionService.instance.setCurrentIncident(sessionId, currentIncident);
      } else {
        // Clear current incident
        sessionService.instance.updateSession(sessionId, {
          conversationContext: {
            ...session.conversationContext!,
            currentIncident: undefined
          }
        });
      }
      updated = true;
    }

    if (activeTools && Array.isArray(activeTools)) {
      // Clear existing active tools and add new ones
      if (session.conversationContext) {
        session.conversationContext.activeTools = [];
        for (const tool of activeTools) {
          sessionService.instance.addActiveTool(sessionId, tool);
        }
      }
      updated = true;
    }

    if (preferences) {
      sessionService.instance.updatePreferences(sessionId, preferences);
      updated = true;
    }

    if (!updated) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'No valid context updates provided'
      });
    }

    const updatedSession = sessionService.instance.getSession(sessionId);
    res.json({
      success: true,
      message: 'Context updated successfully',
      context: {
        currentIncident: updatedSession?.conversationContext?.currentIncident,
        activeTools: updatedSession?.conversationContext?.activeTools || [],
        preferences: updatedSession?.conversationContext?.preferences
      }
    });

  } catch (error) {
    logger.error('Context update endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update conversation context'
    });
  }
});

/**
 * GET /api/ai/tools
 * Get available AI tools for the current user
 * Requirements: 4.2, 4.3
 */
router.get('/tools', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    // Get user's authorized tools with tokens
    const toolsWithTokens = await authorizationService.instance.getUserToolsWithTokens(req.user);

    const availableTools = Object.entries(toolsWithTokens).map(([toolId, authResult]) => ({
      toolId,
      name: toolId.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase()),
      authorized: authResult.authorized,
      actions: req.user!.role.permissions.tools.find(t => t.toolId === toolId)?.actions || [],
      restrictions: authResult.restrictions,
      hasValidToken: !!authResult.token,
      tokenExpiry: authResult.token?.expiresAt,
      reason: authResult.reason,
      description: getToolDescription(toolId)
    }));

    res.json({
      success: true,
      tools: availableTools,
      userRole: req.user.role.role
    });

  } catch (error) {
    logger.error('Tools endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve available tools'
    });
  }
});

/**
 * Helper function to get tool descriptions
 */
function getToolDescription(toolId: string): string {
  const descriptions: Record<string, string> = {
    'siem_query': 'Query SIEM systems for security events and logs',
    'threat_intel': 'Access threat intelligence feeds and indicators',
    'ticketing': 'Create and manage incident tickets',
    'document_analysis': 'Analyze security documents and reports',
    'audit_logs': 'Review system and user audit logs'
  };

  return descriptions[toolId] || 'Security tool for incident response';
}

export default router;