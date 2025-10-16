import express from 'express';
import { auditService } from '../services/auditService.js';
import { authMiddleware } from '../middleware/auth.js';
import { auditMiddleware, createResourceAuditMiddleware } from '../middleware/auditMiddleware.js';
import { AuditAction, AuditResource, AuditLogFilter, AIInteractionLogFilter } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Audit middleware for audit log access
const auditLogAudit = createResourceAuditMiddleware(AuditResource.AUDIT_LOG);

/**
 * GET /api/audit/logs
 * Get audit logs with filtering and pagination
 */
router.get('/logs', auditLogAudit.read, async (req, res) => {
    try {
        // Only security admins can access audit logs
        if (req.user?.role.role !== 'security_admin') {
            return res.status(403).json({
                error: 'Insufficient permissions to access audit logs'
            });
        }

        const {
            userId,
            action,
            resource,
            success,
            startDate,
            endDate,
            limit = 50,
            offset = 0
        } = req.query;

        const filter: AuditLogFilter = {
            userId: userId as string,
            action: action as string,
            resource: resource as string,
            success: success === 'true' ? true : success === 'false' ? false : undefined,
            startDate: startDate ? new Date(startDate as string) : undefined,
            endDate: endDate ? new Date(endDate as string) : undefined,
            limit: parseInt(limit as string),
            offset: parseInt(offset as string)
        };

        const result = await auditService.getAuditLogs(filter);

        res.json({
            logs: result.logs,
            total: result.total,
            pagination: {
                limit: filter.limit,
                offset: filter.offset,
                hasMore: result.total > (filter.offset || 0) + result.logs.length
            }
        });
    } catch (error) {
        logger.error('Error fetching audit logs', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to fetch audit logs' });
    }
});

/**
 * GET /api/audit/ai-interactions
 * Get AI interaction logs with filtering and pagination
 */
router.get('/ai-interactions', auditLogAudit.read, async (req, res) => {
    try {
        // Only security admins and incident managers can access AI interaction logs
        if (!['security_admin', 'incident_manager'].includes(req.user?.role.role || '')) {
            return res.status(403).json({
                error: 'Insufficient permissions to access AI interaction logs'
            });
        }

        const {
            userId,
            sessionId,
            toolsUsed,
            startDate,
            endDate,
            limit = 50,
            offset = 0
        } = req.query;

        const filter: AIInteractionLogFilter = {
            userId: userId as string,
            sessionId: sessionId as string,
            toolsUsed: toolsUsed ? (toolsUsed as string).split(',') : undefined,
            startDate: startDate ? new Date(startDate as string) : undefined,
            endDate: endDate ? new Date(endDate as string) : undefined,
            limit: parseInt(limit as string),
            offset: parseInt(offset as string)
        };

        const result = await auditService.getAIInteractionLogs(filter);

        res.json({
            logs: result.logs,
            total: result.total,
            pagination: {
                limit: filter.limit,
                offset: filter.offset,
                hasMore: result.total > (filter.offset || 0) + result.logs.length
            }
        });
    } catch (error) {
        logger.error('Error fetching AI interaction logs', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to fetch AI interaction logs' });
    }
});

/**
 * GET /api/audit/user-activity/:userId
 * Get user activity statistics
 */
router.get('/user-activity/:userId', auditLogAudit.read, async (req, res) => {
    try {
        const { userId } = req.params;
        const { days = 30 } = req.query;

        // Users can only view their own activity unless they're admins
        if (req.user?.sub !== userId && req.user?.role.role !== 'security_admin') {
            return res.status(403).json({
                error: 'Insufficient permissions to view user activity'
            });
        }

        const activity = await auditService.getUserActivity(userId, parseInt(days as string));

        res.json(activity);
    } catch (error) {
        logger.error('Error fetching user activity', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to fetch user activity' });
    }
});

/**
 * GET /api/audit/security-incidents
 * Get security incidents and suspicious activities
 */
router.get('/security-incidents', auditLogAudit.read, async (req, res) => {
    try {
        // Only security admins can access security incidents
        if (req.user?.role.role !== 'security_admin') {
            return res.status(403).json({
                error: 'Insufficient permissions to access security incidents'
            });
        }

        const { days = 7 } = req.query;
        const incidents = await auditService.getSecurityIncidents(parseInt(days as string));

        res.json({
            incidents,
            count: incidents.length,
            period: `${days} days`
        });
    } catch (error) {
        logger.error('Error fetching security incidents', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to fetch security incidents' });
    }
});

/**
 * GET /api/audit/system-activity
 * Get system activity summary
 */
router.get('/system-activity', auditLogAudit.read, async (req, res) => {
    try {
        // Only security admins can access system activity summary
        if (req.user?.role.role !== 'security_admin') {
            return res.status(403).json({
                error: 'Insufficient permissions to access system activity'
            });
        }

        const { days = 7 } = req.query;
        const summary = await auditService.getSystemActivitySummary(parseInt(days as string));

        res.json(summary);
    } catch (error) {
        logger.error('Error fetching system activity summary', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to fetch system activity summary' });
    }
});

/**
 * GET /api/audit/suspicious-activity
 * Detect and analyze suspicious activity patterns
 */
router.get('/suspicious-activity', auditLogAudit.read, async (req, res) => {
    try {
        // Only security admins can access suspicious activity analysis
        if (req.user?.role.role !== 'security_admin') {
            return res.status(403).json({
                error: 'Insufficient permissions to access suspicious activity analysis'
            });
        }

        const { userId, hours = 24 } = req.query;
        const analysis = await auditService.detectSuspiciousActivity(
            userId as string,
            parseInt(hours as string)
        );

        res.json(analysis);
    } catch (error) {
        logger.error('Error analyzing suspicious activity', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to analyze suspicious activity' });
    }
});

/**
 * GET /api/audit/compliance-report
 * Generate compliance report for a date range
 */
router.get('/compliance-report', auditLogAudit.read, async (req, res) => {
    try {
        // Only security admins can generate compliance reports
        if (req.user?.role.role !== 'security_admin') {
            return res.status(403).json({
                error: 'Insufficient permissions to generate compliance reports'
            });
        }

        const { startDate, endDate } = req.query;

        if (!startDate || !endDate) {
            return res.status(400).json({
                error: 'Start date and end date are required'
            });
        }

        const report = await auditService.generateComplianceReport(
            new Date(startDate as string),
            new Date(endDate as string)
        );

        res.json(report);
    } catch (error) {
        logger.error('Error generating compliance report', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to generate compliance report' });
    }
});

/**
 * POST /api/audit/cleanup
 * Clean up old audit logs based on retention policy
 */
router.post('/cleanup', auditMiddleware(AuditAction.ADMIN_SYSTEM_CONFIG, AuditResource.AUDIT_LOG), async (req, res) => {
    try {
        // Only security admins can perform cleanup
        if (req.user?.role.role !== 'security_admin') {
            return res.status(403).json({
                error: 'Insufficient permissions to perform audit log cleanup'
            });
        }

        const { retentionDays = 90 } = req.body;

        if (retentionDays < 30) {
            return res.status(400).json({
                error: 'Retention period must be at least 30 days'
            });
        }

        const result = await auditService.cleanupOldLogs(retentionDays);

        res.json({
            message: 'Audit log cleanup completed successfully',
            ...result
        });
    } catch (error) {
        logger.error('Error during audit log cleanup', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to cleanup audit logs' });
    }
});

/**
 * GET /api/audit/actions
 * Get list of available audit actions for filtering
 */
router.get('/actions', async (req, res) => {
    try {
        const actions = Object.values(AuditAction);
        res.json({ actions });
    } catch (error) {
        logger.error('Error fetching audit actions', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to fetch audit actions' });
    }
});

/**
 * GET /api/audit/resources
 * Get list of available audit resources for filtering
 */
router.get('/resources', async (req, res) => {
    try {
        const resources = Object.values(AuditResource);
        res.json({ resources });
    } catch (error) {
        logger.error('Error fetching audit resources', { error: error instanceof Error ? error.message : 'Unknown error' });
        res.status(500).json({ error: 'Failed to fetch audit resources' });
    }
});

export default router;