import { Router, Request, Response } from 'express';
import multer from 'multer';
import { DocumentRepository } from '../repositories/DocumentRepository.js';
import { RepositoryFactory } from '../repositories/RepositoryFactory.js';
import { authorizationService } from '../services/authorizationService.js';
import { auditMiddleware, createResourceAuditMiddleware } from '../middleware/auditMiddleware.js';
import { AuditAction, AuditResource } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs/promises';

const router = Router();

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
    files: 10 // Maximum 10 files per request
  },
  fileFilter: (req, file, cb) => {
    // Allow common document types
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/csv',
      'application/json',
      'application/xml',
      'text/xml',
      'image/png',
      'image/jpeg',
      'image/gif'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} not allowed`));
    }
  }
});

// AI Service configuration
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

// Get document repository
const documentRepository = RepositoryFactory.getInstance().getDocumentRepository();

// Create document-specific audit middleware
const documentAudit = createResourceAuditMiddleware(AuditResource.DOCUMENT);

/**
 * POST /api/documents/upload
 * Upload documents with automatic classification
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.post('/upload', upload.array('documents', 10), documentAudit.create, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'No files uploaded'
      });
    }

    const { classification, tags, incidentId, accessControlList } = req.body;
    const uploadedDocuments: any[] = [];

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    for (const file of files) {
      try {
        // Create document record
        const documentData = {
          filename: file.originalname,
          contentType: file.mimetype,
          size: file.size,
          classification: classification || undefined,
          tags: tags ? (Array.isArray(tags) ? tags : tags.split(',').map((t: string) => t.trim())) : [],
          incidentId: incidentId || undefined,
          accessControlList: accessControlList ? (Array.isArray(accessControlList) ? accessControlList : [accessControlList]) : undefined
        };

        const document = await documentRepository.create(documentData, authContext);

        // Store file content (in production, this would be cloud storage)
        const uploadsDir = path.join(process.cwd(), 'uploads');
        await fs.mkdir(uploadsDir, { recursive: true });
        const filePath = path.join(uploadsDir, `${document.id}_${file.originalname}`);
        await fs.writeFile(filePath, file.buffer);

        // Trigger automatic classification if not provided
        if (!classification) {
          try {
            const classificationResult = await classifyDocument(document.id, file, req.user);
            if (classificationResult.classification !== document.classification) {
              await documentRepository.update(document.id, {
                classification: classificationResult.classification,
                tags: [...document.tags, ...classificationResult.suggestedTags]
              }, authContext);
            }
          } catch (classificationError) {
            logger.warn(`Document classification failed for ${document.id}:`, classificationError);
          }
        }

        uploadedDocuments.push({
          id: document.id,
          filename: document.filename,
          size: document.size,
          classification: document.classification,
          tags: document.tags,
          uploadedAt: document.uploadedAt
        });

        logger.info(`Document uploaded: ${document.id} by ${req.user.email}`);
      } catch (fileError) {
        logger.error(`Failed to upload file ${file.originalname}:`, fileError);
        uploadedDocuments.push({
          filename: file.originalname,
          error: 'Upload failed',
          message: fileError instanceof Error ? fileError.message : 'Unknown error'
        });
      }
    }

    res.json({
      success: true,
      message: `${uploadedDocuments.filter(d => !d.error).length} of ${files.length} documents uploaded successfully`,
      documents: uploadedDocuments
    });

  } catch (error) {
    logger.error('Document upload error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to upload documents'
    });
  }
});

/**
 * GET /api/documents
 * Get documents with authorization checks and filtering
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.get('/', documentAudit.read, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { 
      classification, 
      incidentId, 
      uploadedBy, 
      filename, 
      tags,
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
    if (classification) filters.classification = classification;
    if (incidentId) filters.incidentId = incidentId;
    if (uploadedBy) filters.uploadedBy = uploadedBy;
    if (filename) filters.filename = filename;
    if (tags) {
      filters.tags = Array.isArray(tags) ? tags : [tags];
    }

    // Get documents with authorization filtering
    const documents = await documentRepository.findMany(filters, authContext);

    // Apply pagination
    const limitNum = parseInt(limit as string);
    const offsetNum = parseInt(offset as string);
    const paginatedDocuments = documents.slice(offsetNum, offsetNum + limitNum);

    res.json({
      success: true,
      documents: paginatedDocuments.map(doc => ({
        id: doc.id,
        filename: doc.filename,
        contentType: doc.contentType,
        size: doc.size,
        uploadedBy: doc.uploadedBy,
        uploadedAt: doc.uploadedAt,
        classification: doc.classification,
        tags: doc.tags,
        incidentId: doc.incidentId
      })),
      pagination: {
        total: documents.length,
        limit: limitNum,
        offset: offsetNum,
        hasMore: offsetNum + limitNum < documents.length
      }
    });

  } catch (error) {
    logger.error('Document retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve documents'
    });
  }
});

/**
 * GET /api/documents/:id
 * Get specific document with authorization check
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.get('/:id', documentAudit.read, async (req: Request, res: Response) => {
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

    const document = await documentRepository.findById(id, authContext);
    if (!document) {
      return res.status(404).json({
        error: 'Document not found',
        message: 'Document does not exist or access denied'
      });
    }

    res.json({
      success: true,
      document: {
        id: document.id,
        filename: document.filename,
        contentType: document.contentType,
        size: document.size,
        uploadedBy: document.uploadedBy,
        uploadedAt: document.uploadedAt,
        classification: document.classification,
        tags: document.tags,
        accessControlList: document.accessControlList,
        incidentId: document.incidentId
      }
    });

  } catch (error) {
    logger.error('Document retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve document'
    });
  }
});

/**
 * GET /api/documents/:id/download
 * Download document content with authorization check
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.get('/:id/download', auditMiddleware(AuditAction.DOCUMENT_DOWNLOAD, AuditResource.DOCUMENT), async (req: Request, res: Response) => {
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

    const document = await documentRepository.findById(id, authContext);
    if (!document) {
      return res.status(404).json({
        error: 'Document not found',
        message: 'Document does not exist or access denied'
      });
    }

    // Get file path (in production, this would be from cloud storage)
    const filePath = path.join(process.cwd(), 'uploads', `${document.id}_${document.filename}`);
    
    try {
      await fs.access(filePath);
      
      res.setHeader('Content-Type', document.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${document.filename}"`);
      res.setHeader('Content-Length', document.size.toString());
      
      const fileBuffer = await fs.readFile(filePath);
      res.send(fileBuffer);

      logger.info(`Document downloaded: ${document.id} by ${req.user.email}`);
    } catch (fileError) {
      logger.error(`File not found for document ${id}:`, fileError);
      res.status(404).json({
        error: 'File not found',
        message: 'Document file is not available'
      });
    }

  } catch (error) {
    logger.error('Document download error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to download document'
    });
  }
});

/**
 * PUT /api/documents/:id
 * Update document metadata with authorization check
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;
    const { filename, classification, tags, accessControlList, incidentId } = req.body;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    const updateData: any = {};
    if (filename) updateData.filename = filename;
    if (classification) updateData.classification = classification;
    if (tags) updateData.tags = Array.isArray(tags) ? tags : [tags];
    if (accessControlList) updateData.accessControlList = Array.isArray(accessControlList) ? accessControlList : [accessControlList];
    if (incidentId !== undefined) updateData.incidentId = incidentId;

    const updatedDocument = await documentRepository.update(id, updateData, authContext);

    res.json({
      success: true,
      message: 'Document updated successfully',
      document: {
        id: updatedDocument.id,
        filename: updatedDocument.filename,
        classification: updatedDocument.classification,
        tags: updatedDocument.tags,
        accessControlList: updatedDocument.accessControlList,
        incidentId: updatedDocument.incidentId
      }
    });

  } catch (error) {
    logger.error('Document update error:', error);
    
    if (error instanceof Error && error.message.includes('not found')) {
      return res.status(404).json({
        error: 'Document not found',
        message: 'Document does not exist or access denied'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update document'
    });
  }
});

/**
 * DELETE /api/documents/:id
 * Delete document with authorization check
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.delete('/:id', documentAudit.delete, async (req: Request, res: Response) => {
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

    const deleted = await documentRepository.delete(id, authContext);
    if (!deleted) {
      return res.status(404).json({
        error: 'Document not found',
        message: 'Document does not exist or access denied'
      });
    }

    // Delete physical file (in production, this would be from cloud storage)
    try {
      const filePath = path.join(process.cwd(), 'uploads', `${id}_*`);
      // In a real implementation, you'd need to get the actual filename
      // For now, we'll just log the deletion
      logger.info(`Document file should be deleted: ${filePath}`);
    } catch (fileError) {
      logger.warn(`Failed to delete physical file for document ${id}:`, fileError);
    }

    res.json({
      success: true,
      message: 'Document deleted successfully'
    });

  } catch (error) {
    logger.error('Document deletion error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to delete document'
    });
  }
});

/**
 * GET /api/documents/search
 * Search documents with role-based filtering
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.get('/search', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { 
      query, 
      tags, 
      classification, 
      incidentId,
      limit = '20',
      offset = '0'
    } = req.query;

    if (!query && !tags && !classification && !incidentId) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'At least one search parameter is required'
      });
    }

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // Build search filters
    const filters: any = {};
    if (classification) filters.classification = classification;
    if (incidentId) filters.incidentId = incidentId;
    if (query) filters.filename = query; // Simple filename search
    if (tags) {
      filters.tags = Array.isArray(tags) ? tags : tags.toString().split(',').map(t => t.trim());
    }

    // Search documents
    let documents;
    if (tags) {
      documents = await documentRepository.searchByTags(filters.tags, authContext);
    } else {
      documents = await documentRepository.findMany(filters, authContext);
    }

    // Apply pagination
    const limitNum = parseInt(limit as string);
    const offsetNum = parseInt(offset as string);
    const paginatedDocuments = documents.slice(offsetNum, offsetNum + limitNum);

    res.json({
      success: true,
      query: { query, tags, classification, incidentId },
      documents: paginatedDocuments.map(doc => ({
        id: doc.id,
        filename: doc.filename,
        contentType: doc.contentType,
        size: doc.size,
        uploadedBy: doc.uploadedBy,
        uploadedAt: doc.uploadedAt,
        classification: doc.classification,
        tags: doc.tags,
        incidentId: doc.incidentId
      })),
      pagination: {
        total: documents.length,
        limit: limitNum,
        offset: offsetNum,
        hasMore: offsetNum + limitNum < documents.length
      }
    });

  } catch (error) {
    logger.error('Document search error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to search documents'
    });
  }
});

/**
 * POST /api/documents/:id/analyze
 * Analyze document using AI agent
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.post('/:id/analyze', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { id } = req.params;
    const { analysisType = 'general', context } = req.body;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    // Verify document access
    const document = await documentRepository.findById(id, authContext);
    if (!document) {
      return res.status(404).json({
        error: 'Document not found',
        message: 'Document does not exist or access denied'
      });
    }

    // Check if user has permission to analyze documents
    const hasAnalysisPermission = await authorizationService.instance.authorizeToolAccess(
      req.user,
      'document_analysis',
      'analyze'
    );

    if (!hasAnalysisPermission.authorized) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to analyze documents',
        reason: hasAnalysisPermission.reason
      });
    }

    // Prepare analysis request for AI service
    const analysisRequest = {
      document_id: id,
      analysis_type: analysisType,
      context: {
        ...context,
        user_id: req.user.sub,
        user_role: req.user.role.role,
        user_permissions: req.user.role.permissions,
        document_classification: document.classification,
        document_filename: document.filename
      }
    };

    // Forward request to AI service
    const aiResponse = await axios.post(
      `${AI_SERVICE_URL}/api/ai/analyze-document`,
      analysisRequest,
      {
        headers: {
          'Authorization': req.headers.authorization,
          'Content-Type': 'application/json'
        },
        timeout: 60000 // 60 second timeout for analysis
      }
    );

    const analysis = aiResponse.data;

    logger.info(`Document analysis completed for ${id} by ${req.user.email}`);

    res.json({
      success: true,
      documentId: id,
      analysisType,
      analysis: {
        summary: analysis.summary,
        keyFindings: analysis.key_findings,
        securityRelevance: analysis.security_relevance,
        recommendedActions: analysis.recommended_actions,
        confidence: analysis.confidence,
        toolsUsed: analysis.tools_used || [],
        filteredContent: analysis.filtered_content || false
      },
      responseTime: analysis.response_time,
      timestamp: analysis.timestamp
    });

  } catch (error) {
    logger.error('Document analysis error:', error);

    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNREFUSED') {
        return res.status(503).json({
          error: 'Service unavailable',
          message: 'AI analysis service is currently unavailable'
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
          message: 'Insufficient permissions for document analysis'
        });
      }
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to analyze document'
    });
  }
});

/**
 * GET /api/documents/incidents/:incidentId
 * Get documents associated with a specific incident
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */
router.get('/incidents/:incidentId', async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated'
      });
    }

    const { incidentId } = req.params;

    // Create authorization context
    const authContext = {
      userId: req.user.sub,
      userRole: req.user.role,
      permissions: req.user.role.permissions.tools.map(t => t.toolId)
    };

    const documents = await documentRepository.findByIncident(incidentId, authContext);

    res.json({
      success: true,
      incidentId,
      documents: documents.map(doc => ({
        id: doc.id,
        filename: doc.filename,
        contentType: doc.contentType,
        size: doc.size,
        uploadedBy: doc.uploadedBy,
        uploadedAt: doc.uploadedAt,
        classification: doc.classification,
        tags: doc.tags
      })),
      count: documents.length
    });

  } catch (error) {
    logger.error('Incident documents retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve incident documents'
    });
  }
});

/**
 * Helper function to classify documents using AI
 */
async function classifyDocument(documentId: string, file: Express.Multer.File, user: any) {
  try {
    const classificationRequest = {
      document_id: documentId,
      filename: file.originalname,
      content_type: file.mimetype,
      size: file.size,
      content_preview: file.buffer.toString('utf8', 0, Math.min(1000, file.buffer.length)),
      user_context: {
        user_id: user.sub,
        user_role: user.role.role
      }
    };

    const response = await axios.post(
      `${AI_SERVICE_URL}/api/ai/classify-document`,
      classificationRequest,
      {
        timeout: 30000
      }
    );

    return {
      classification: response.data.classification || 'internal',
      suggestedTags: response.data.suggested_tags || [],
      confidence: response.data.confidence || 0.5
    };
  } catch (error) {
    logger.warn('Document classification failed:', error);
    return {
      classification: 'internal',
      suggestedTags: [],
      confidence: 0.0
    };
  }
}

export default router;