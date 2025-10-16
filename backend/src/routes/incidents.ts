import { Router, Request, Response } from 'express';
import { RepositoryFactory } from '../repositories/RepositoryFactory.js';
import { authorizationService } from '../services/authorizationService.js';
import { auditMiddleware, createResourceAuditMiddleware } from '../middleware/auditMiddleware.js';
import { AuditAction, AuditResource } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';
import axios from 'axios';

const router = Router();

// AI Service configuration
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

// Get incident repository
const incidentRepository = RepositoryFactory.getInstance().getIncidentRepository();

// Create incident-specific audit middleware
const incidentAudit = createResourceAuditMiddleware(AuditResource.INCIDENT);

/**
 * GET /api/incidents
 * Get incidents with role-based access control
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.get('/', incidentAudit.read, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { 
      severity, 
      status, 
      assignedTo, 
      createdBy, 
      accessLevel,
      limit = '50',
      offset = '0'
    } = req.query;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // Build filters
    const filters: any = {};
    if (severity) filters.severity = severity;
    if (status) filters.status = status;
    if (assignedTo) filters.assignedTo = assignedTo;
    if (createdBy) filters.createdBy = createdBy;
    if (accessLevel) filters.accessLevel = accessLevel;

    // Get incidents with authorization filtering
    const incidents = await incidentRepository.findMany(filters, authContext);

    // Apply pagination
    const limitNum = parseInt(limit as string);
    const offsetNum = parseInt(offset as string);
    const paginatedIncidents = incidents.slice(offsetNum, offsetNum + limitNum);

    res.json({
      success: true,
      incidents: paginatedIncidents.map(incident => ({
        id: incident.id,
        title: incident.title,
        description: incident.description,
        severity: incident.severity,
        status: incident.status,
        assignedTo: incident.assignedTo,
        createdBy: incident.createdBy,
        createdAt: incident.createdAt,
        updatedAt: incident.updatedAt,
        accessLevel: incident.accessLevel
      })),
      pagination: {
        total: incidents.length,
        limit: limitNum,
        offset: offsetNum,
        hasMore: offsetNum + limitNum < incidents.length
      }
    });

  } catch (error) {
    logger.error('Incident retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve incidents'
    });
  }
});

/**
 * GET /api/incidents/:id
 * Get specific incident with authorization check
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.get('/:id', incidentAudit.read, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    const incident = await incidentRepository.findById(id, authContext);
    if (!incident) {
      return res.status(404).json({
        error: 'Incident not found',
        message: 'Incident does not exist or access denied'
      });
    }

    res.json({
      success: true,
      incident: {
        id: incident.id,
        title: incident.title,
        description: incident.description,
        severity: incident.severity,
        status: incident.status,
        assignedTo: incident.assignedTo,
        createdBy: incident.createdBy,
        createdAt: incident.createdAt,
        updatedAt: incident.updatedAt,
        accessLevel: incident.accessLevel
      }
    });

  } catch (error) {
    logger.error('Incident retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve incident'
    });
  }
});

/**
 * POST /api/incidents
 * Create new incident with role-based access control
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.post('/', incidentAudit.create, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { title, description, severity, status, assignedTo, accessLevel } = req.body;

    if (!title || !description || !severity) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'Title, description, and severity are required'
      });
    }

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    const incidentData = {
      title,
      description,
      severity,
      status: status || 'open',
      assignedTo: assignedTo ? (Array.isArray(assignedTo) ? assignedTo : [assignedTo]) : [],
      accessLevel: accessLevel || undefined
    };

    const incident = await incidentRepository.create(incidentData, authContext);

    // Trigger notifications for critical incidents
    if (incident.severity === 'critical') {
      try {
        await triggerIncidentNotifications(incident, req.user, 'created');
      } catch (notificationError) {
        logger.warn(`Failed to send notifications for incident ${incident.id}:`, notificationError);
      }
    }

    logger.info(`Incident created: ${incident.id} by ${req.user.email}`);

    res.status(201).json({
      success: true,
      message: 'Incident created successfully',
      incident: {
        id: incident.id,
        title: incident.title,
        description: incident.description,
        severity: incident.severity,
        status: incident.status,
        assignedTo: incident.assignedTo,
        createdBy: incident.createdBy,
        createdAt: incident.createdAt,
        updatedAt: incident.updatedAt,
        accessLevel: incident.accessLevel
      }
    });

  } catch (error) {
    logger.error('Incident creation error:', error);
    
    if (error instanceof Error && error.message.includes('Insufficient permissions')) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to create incidents with this access level'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to create incident'
    });
  }
});

/**
 * PUT /api/incidents/:id
 * Update incident with authorization check
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.put('/:id', incidentAudit.update, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;
    const { title, description, severity, status, assignedTo, accessLevel } = req.body;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    const updateData: any = {};
    if (title) updateData.title = title;
    if (description) updateData.description = description;
    if (severity) updateData.severity = severity;
    if (status) updateData.status = status;
    if (assignedTo !== undefined) updateData.assignedTo = Array.isArray(assignedTo) ? assignedTo : [assignedTo];
    if (accessLevel) updateData.accessLevel = accessLevel;

    const updatedIncident = await incidentRepository.update(id, updateData, authContext);

    // Trigger notifications for status changes or critical incidents
    if (status && status !== updatedIncident.status || updatedIncident.severity === 'critical') {
      try {
        await triggerIncidentNotifications(updatedIncident, req.user, 'updated');
      } catch (notificationError) {
        logger.warn(`Failed to send notifications for incident ${id}:`, notificationError);
      }
    }

    logger.info(`Incident updated: ${id} by ${req.user.email}`);

    res.json({
      success: true,
      message: 'Incident updated successfully',
      incident: {
        id: updatedIncident.id,
        title: updatedIncident.title,
        description: updatedIncident.description,
        severity: updatedIncident.severity,
        status: updatedIncident.status,
        assignedTo: updatedIncident.assignedTo,
        createdBy: updatedIncident.createdBy,
        createdAt: updatedIncident.createdAt,
        updatedAt: updatedIncident.updatedAt,
        accessLevel: updatedIncident.accessLevel
      }
    });

  } catch (error) {
    logger.error('Incident update error:', error);
    
    if (error instanceof Error && error.message.includes('not found')) {
      return res.status(404).json({
        error: 'Incident not found',
        message: 'Incident does not exist or access denied'
      });
    }

    if (error instanceof Error && error.message.includes('Insufficient permissions')) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to update this incident'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update incident'
    });
  }
});

/**
 * DELETE /api/incidents/:id
 * Delete incident with authorization check
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.delete('/:id', incidentAudit.delete, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    const deleted = await incidentRepository.delete(id, authContext);
    if (!deleted) {
      return res.status(404).json({
        error: 'Incident not found',
        message: 'Incident does not exist or access denied'
      });
    }

    logger.info(`Incident deleted: ${id} by ${req.user.email}`);

    res.json({
      success: true,
      message: 'Incident deleted successfully'
    });

  } catch (error) {
    logger.error('Incident deletion error:', error);
    
    if (error instanceof Error && error.message.includes('Insufficient permissions')) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to delete this incident'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to delete incident'
    });
  }
});

/**
 * GET /api/incidents/:id/tasks
 * Get tasks for a specific incident
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.get('/:id/tasks', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // First verify access to the incident
    const incident = await incidentRepository.findById(id, authContext);
    if (!incident) {
      return res.status(404).json({
        error: 'Incident not found',
        message: 'Incident does not exist or access denied'
      });
    }

    // Get tasks for the incident (this would be implemented in the repository)
    // For now, we'll return a placeholder response
    const tasks = await getIncidentTasks(id, authContext);

    res.json({
      success: true,
      incidentId: id,
      tasks: tasks.map(task => ({
        id: task.id,
        title: task.title,
        description: task.description,
        assignedTo: task.assignedTo,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate
      }))
    });

  } catch (error) {
    logger.error('Incident tasks retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve incident tasks'
    });
  }
});

/**
 * POST /api/incidents/:id/tasks
 * Create task for an incident
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.post('/:id/tasks', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;
    const { title, description, assignedTo, priority, dueDate } = req.body;

    if (!title || !description) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'Title and description are required'
      });
    }

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // Verify access to the incident
    const incident = await incidentRepository.findById(id, authContext);
    if (!incident) {
      return res.status(404).json({
        error: 'Incident not found',
        message: 'Incident does not exist or access denied'
      });
    }

    // Check if user can assign tasks
    if (req.user.role.role === 'security_analyst' && assignedTo && assignedTo !== req.user.sub) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'Security analysts can only create tasks assigned to themselves'
      });
    }

    const taskData = {
      incidentId: id,
      title,
      description,
      assignedTo: assignedTo || req.user.sub,
      priority: priority || 1,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      status: 'pending'
    };

    const task = await createIncidentTask(taskData, authContext);

    // Send notification to assigned user
    if (task.assignedTo !== req.user.sub) {
      try {
        await sendTaskNotification(task, req.user, 'assigned');
      } catch (notificationError) {
        logger.warn(`Failed to send task notification:`, notificationError);
      }
    }

    logger.info(`Task created for incident ${id}: ${task.id} by ${req.user.email}`);

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      task: {
        id: task.id,
        incidentId: task.incidentId,
        title: task.title,
        description: task.description,
        assignedTo: task.assignedTo,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate
      }
    });

  } catch (error) {
    logger.error('Task creation error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to create task'
    });
  }
});

/**
 * PUT /api/incidents/:id/tasks/:taskId
 * Update incident task
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.put('/:id/tasks/:taskId', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id, taskId } = req.params;
    const { title, description, assignedTo, status, priority, dueDate } = req.body;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // Verify access to the incident
    const incident = await incidentRepository.findById(id, authContext);
    if (!incident) {
      return res.status(404).json({
        error: 'Incident not found',
        message: 'Incident does not exist or access denied'
      });
    }

    const updateData: any = {};
    if (title) updateData.title = title;
    if (description) updateData.description = description;
    if (assignedTo) updateData.assignedTo = assignedTo;
    if (status) updateData.status = status;
    if (priority !== undefined) updateData.priority = priority;
    if (dueDate) updateData.dueDate = new Date(dueDate);

    const updatedTask = await updateIncidentTask(taskId, updateData, authContext);

    // Send notification for status changes
    if (status && status !== updatedTask.status) {
      try {
        await sendTaskNotification(updatedTask, req.user, 'updated');
      } catch (notificationError) {
        logger.warn(`Failed to send task notification:`, notificationError);
      }
    }

    logger.info(`Task updated: ${taskId} by ${req.user.email}`);

    res.json({
      success: true,
      message: 'Task updated successfully',
      task: {
        id: updatedTask.id,
        incidentId: updatedTask.incidentId,
        title: updatedTask.title,
        description: updatedTask.description,
        assignedTo: updatedTask.assignedTo,
        status: updatedTask.status,
        priority: updatedTask.priority,
        dueDate: updatedTask.dueDate
      }
    });

  } catch (error) {
    logger.error('Task update error:', error);
    
    if (error instanceof Error && error.message.includes('not found')) {
      return res.status(404).json({
        error: 'Task not found',
        message: 'Task does not exist or access denied'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update task'
    });
  }
});

/**
 * GET /api/incidents/analytics
 * Get incident analytics for authorized users
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.get('/analytics', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    // Check if user has analytics permissions
    if (req.user.role.role === 'security_analyst') {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'Analytics access requires incident manager or admin role'
      });
    }

    const { timeRange = '30d', groupBy = 'severity' } = req.query;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // Get analytics data
    const analytics = await getIncidentAnalytics(timeRange as string, groupBy as string, authContext);

    res.json({
      success: true,
      timeRange,
      groupBy,
      analytics: {
        totalIncidents: analytics.totalIncidents,
        openIncidents: analytics.openIncidents,
        criticalIncidents: analytics.criticalIncidents,
        averageResolutionTime: analytics.averageResolutionTime,
        incidentsByStatus: analytics.incidentsByStatus,
        incidentsBySeverity: analytics.incidentsBySeverity,
        trendsOverTime: analytics.trendsOverTime
      }
    });

  } catch (error) {
    logger.error('Analytics retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve analytics'
    });
  }
});

/**
 * POST /api/incidents/:id/notifications
 * Send notifications for incident updates
 * Requirements: 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4
 */
router.post('/:id/notifications', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;
    const { message, recipients, urgency = 'normal' } = req.body;

    if (!message) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'Notification message is required'
      });
    }

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // Verify access to the incident
    const incident = await incidentRepository.findById(id, authContext);
    if (!incident) {
      return res.status(404).json({
        error: 'Incident not found',
        message: 'Incident does not exist or access denied'
      });
    }

    // Check notification permissions
    if (req.user.role.role === 'security_analyst' && urgency === 'critical') {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'Security analysts cannot send critical notifications'
      });
    }

    const notificationData = {
      incidentId: id,
      message,
      recipients: recipients || incident.assignedTo,
      urgency,
      sentBy: req.user.sub
    };

    await sendIncidentNotification(notificationData);

    logger.info(`Notification sent for incident ${id} by ${req.user.email}`);

    res.json({
      success: true,
      message: 'Notification sent successfully'
    });

  } catch (error) {
    logger.error('Notification sending error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to send notification'
    });
  }
});

/**
 * Helper functions for incident management
 */

async function triggerIncidentNotifications(incident: any, user: any, action: string) {
  // In a real implementation, this would integrate with notification services
  logger.info(`Triggering notifications for incident ${incident.id} - ${action} by ${user.email}`);
  
  // Mock notification logic
  const notificationData = {
    incidentId: incident.id,
    action,
    severity: incident.severity,
    title: incident.title,
    assignedTo: incident.assignedTo,
    triggeredBy: user.sub
  };

  // This would send to WebSocket, email, SMS, etc.
  return Promise.resolve(notificationData);
}

async function getIncidentTasks(incidentId: string, context: any) {
  // Mock implementation - in real app, this would query the database
  return [
    {
      id: 'task-1',
      incidentId,
      title: 'Initial investigation',
      description: 'Perform initial triage and assessment',
      assignedTo: context.userId,
      status: 'pending',
      priority: 1,
      dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours from now
    }
  ];
}

async function createIncidentTask(taskData: any, context: any) {
  // Mock implementation - in real app, this would create in database
  return {
    id: `task-${Date.now()}`,
    ...taskData
  };
}

async function updateIncidentTask(taskId: string, updateData: any, context: any) {
  // Mock implementation - in real app, this would update in database
  return {
    id: taskId,
    incidentId: 'incident-1',
    title: 'Updated task',
    description: 'Updated description',
    assignedTo: context.userId,
    status: updateData.status || 'pending',
    priority: updateData.priority || 1,
    dueDate: updateData.dueDate,
    ...updateData
  };
}

async function sendTaskNotification(task: any, user: any, action: string) {
  // Mock implementation - in real app, this would send notifications
  logger.info(`Sending task notification: ${task.id} - ${action} by ${user.email}`);
  return Promise.resolve();
}

async function getIncidentAnalytics(timeRange: string, groupBy: string, context: any) {
  // Mock implementation - in real app, this would query analytics data
  return {
    totalIncidents: 45,
    openIncidents: 12,
    criticalIncidents: 3,
    averageResolutionTime: '4.2 hours',
    incidentsByStatus: {
      open: 12,
      investigating: 8,
      resolved: 20,
      closed: 5
    },
    incidentsBySeverity: {
      low: 15,
      medium: 18,
      high: 9,
      critical: 3
    },
    trendsOverTime: [
      { date: '2024-01-01', count: 5 },
      { date: '2024-01-02', count: 8 },
      { date: '2024-01-03', count: 3 }
    ]
  };
}

async function sendIncidentNotification(notificationData: any) {
  // Mock implementation - in real app, this would send via various channels
  logger.info(`Sending incident notification: ${notificationData.incidentId}`);
  return Promise.resolve();
}

export default router;