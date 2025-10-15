import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { beforeEach } from 'node:test';
import { describe } from 'node:test';
import { DocumentRepository } from '../repositories/DocumentRepository.js';
import { createMockAuthContext, createMockDocument, createMockPrismaClient } from './testUtils.js';

import { vi } from 'vitest';

// Mock the database utility
vi.mock('../utils/database.js', () => ({
  prisma: createMockPrismaClient()
}));

// Mock the logger
vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}));

describe('DocumentRepository', () => {
  let documentRepository: DocumentRepository;
  let mockPrisma: any;

  beforeEach(() => {
    documentRepository = new DocumentRepository();
    mockPrisma = require('../utils/database.js').prisma;
    mockPrisma._clearMocks();
    vi.clearAllMocks();
  });

  describe('checkReadPermission', () => {
    it('should allow access to public documents', () => {
      const document = createMockDocument({ classification: 'public' });
      const context = createMockAuthContext('user1', 'security_analyst');

      const hasPermission = (documentRepository as any).checkReadPermission(document, context);

      expect(hasPermission).toBe(true);
    });

    it('should allow access to internal documents for all authenticated users', () => {
      const document = createMockDocument({ classification: 'internal' });
      const context = createMockAuthContext('user1', 'security_analyst');

      const hasPermission = (documentRepository as any).checkReadPermission(document, context);

      expect(hasPermission).toBe(true);
    });

    it('should allow security admins to access restricted documents', () => {
      const document = createMockDocument({ classification: 'restricted' });
      const context = createMockAuthContext('admin', 'security_admin');

      const hasPermission = (documentRepository as any).checkReadPermission(document, context);

      expect(hasPermission).toBe(true);
    });

    it('should deny security analysts access to restricted documents', () => {
      const document = createMockDocument({ classification: 'restricted' });
      const context = createMockAuthContext('analyst', 'security_analyst');

      const hasPermission = (documentRepository as any).checkReadPermission(document, context);

      expect(hasPermission).toBe(false);
    });

    it('should allow access if user is in access control list', () => {
      const document = createMockDocument({ 
        classification: 'confidential',
        accessControlList: ['user1', 'user2']
      });
      const context = createMockAuthContext('user1', 'security_analyst');

      const hasPermission = (documentRepository as any).checkReadPermission(document, context);

      expect(hasPermission).toBe(true);
    });

    it('should allow incident managers to access confidential documents', () => {
      const document = createMockDocument({ classification: 'confidential' });
      const context = createMockAuthContext('manager', 'incident_manager');

      const hasPermission = (documentRepository as any).checkReadPermission(document, context);

      expect(hasPermission).toBe(true);
    });
  });

  describe('findById', () => {
    it('should return document when user has permission', async () => {
      const mockDocument = createMockDocument({ classification: 'public' });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockDocument(mockDocument);

      const result = await documentRepository.findById(mockDocument.id, context);

      expect(result).toEqual(mockDocument);
      expect(mockPrisma.document.findUnique).toHaveBeenCalledWith({
        where: { id: mockDocument.id }
      });
    });

    it('should return null when user lacks permission', async () => {
      const mockDocument = createMockDocument({ 
        classification: 'restricted',
        accessControlList: ['other-user']
      });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockDocument(mockDocument);

      const result = await documentRepository.findById(mockDocument.id, context);

      expect(result).toBeNull();
    });

    it('should return null when document does not exist', async () => {
      const context = createMockAuthContext('user1', 'security_admin');

      const result = await documentRepository.findById('non-existent-id', context);

      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create document with appropriate classification for security admin', async () => {
      const documentData = {
        filename: 'test.pdf',
        contentType: 'application/pdf',
        size: 1024,
        classification: 'restricted' as const,
        tags: ['test']
      };
      const context = createMockAuthContext('admin', 'security_admin');

      const result = await documentRepository.create(documentData, context);

      expect(result.filename).toBe(documentData.filename);
      expect(result.classification).toBe('restricted');
      expect(result.uploadedBy).toBe(context.userId);
      expect(result.accessControlList).toContain(context.userId);
      expect(mockPrisma.document.create).toHaveBeenCalled();
    });

    it('should limit classification for incident managers', async () => {
      const documentData = {
        filename: 'test.pdf',
        contentType: 'application/pdf',
        size: 1024,
        classification: 'restricted' as const // Should be downgraded
      };
      const context = createMockAuthContext('manager', 'incident_manager');

      const result = await documentRepository.create(documentData, context);

      expect(result.classification).toBe('internal'); // Should be downgraded from restricted
    });

    it('should set public classification for security analysts', async () => {
      const documentData = {
        filename: 'test.pdf',
        contentType: 'application/pdf',
        size: 1024,
        classification: 'confidential' as const // Should be downgraded
      };
      const context = createMockAuthContext('analyst', 'security_analyst');

      const result = await documentRepository.create(documentData, context);

      expect(result.classification).toBe('public'); // Should be downgraded to public
    });
  });

  describe('update', () => {
    it('should allow security admins to update any field', async () => {
      const mockDocument = createMockDocument();
      const context = createMockAuthContext('admin', 'security_admin');
      
      mockPrisma._addMockDocument(mockDocument);

      const updateData = {
        filename: 'updated.pdf',
        classification: 'confidential' as const,
        tags: ['updated']
      };

      const result = await documentRepository.update(mockDocument.id, updateData, context);

      expect(result.filename).toBe('updated.pdf');
      expect(mockPrisma.document.update).toHaveBeenCalled();
    });

    it('should allow users to update documents they uploaded', async () => {
      const mockDocument = createMockDocument({ 
        uploadedBy: 'user1',
        classification: 'public'
      });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockDocument(mockDocument);

      const updateData = {
        filename: 'updated.pdf',
        tags: ['updated']
      };

      const result = await documentRepository.update(mockDocument.id, updateData, context);

      expect(mockPrisma.document.update).toHaveBeenCalled();
    });

    it('should restrict fields that regular users can update', async () => {
      const mockDocument = createMockDocument({ 
        uploadedBy: 'user1',
        classification: 'public'
      });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockDocument(mockDocument);

      const updateData = {
        filename: 'updated.pdf',
        classification: 'restricted' as const, // Should be filtered out
        tags: ['updated']
      };

      await documentRepository.update(mockDocument.id, updateData, context);

      // Should only update allowed fields (filename, tags), not classification
      expect(mockPrisma.document.update).toHaveBeenCalledWith({
        where: { id: mockDocument.id },
        data: { filename: 'updated.pdf', tags: ['updated'] }
      });
    });
  });

  describe('findByClassification', () => {
    it('should return documents filtered by classification and authorization', async () => {
      const doc1 = createMockDocument({ 
        id: 'doc1',
        classification: 'confidential'
      });
      const doc2 = createMockDocument({ 
        id: 'doc2',
        classification: 'confidential'
      });
      
      const context = createMockAuthContext('manager', 'incident_manager');

      mockPrisma._addMockDocument(doc1);
      mockPrisma._addMockDocument(doc2);

      const result = await documentRepository.findByClassification('confidential', context);

      // Should return both documents since incident manager can access confidential
      expect(result).toHaveLength(2);
    });
  });

  describe('findByIncident', () => {
    it('should return documents for incident with proper authorization', async () => {
      const doc1 = createMockDocument({ 
        id: 'doc1',
        incidentId: 'incident1',
        classification: 'internal'
      });
      const doc2 = createMockDocument({ 
        id: 'doc2',
        incidentId: 'incident1',
        classification: 'restricted'
      });
      
      const context = createMockAuthContext('analyst', 'security_analyst');

      mockPrisma._addMockDocument(doc1);
      mockPrisma._addMockDocument(doc2);

      const result = await documentRepository.findByIncident('incident1', context);

      // Should only return doc1 since analyst can't access restricted documents
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('doc1');
    });
  });

  describe('searchByTags', () => {
    it('should return documents matching tags with proper authorization', async () => {
      const doc1 = createMockDocument({ 
        id: 'doc1',
        tags: ['security', 'incident'],
        classification: 'public'
      });
      const doc2 = createMockDocument({ 
        id: 'doc2',
        tags: ['security', 'policy'],
        classification: 'restricted'
      });
      
      const context = createMockAuthContext('analyst', 'security_analyst');

      mockPrisma._addMockDocument(doc1);
      mockPrisma._addMockDocument(doc2);

      const result = await documentRepository.searchByTags(['security'], context);

      // Should only return doc1 since analyst can't access restricted documents
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('doc1');
    });
  });

  describe('delete', () => {
    it('should allow security admins to delete any document', async () => {
      const mockDocument = createMockDocument();
      const context = createMockAuthContext('admin', 'security_admin');
      
      mockPrisma._addMockDocument(mockDocument);

      const result = await documentRepository.delete(mockDocument.id, context);

      expect(result).toBe(true);
      expect(mockPrisma.document.delete).toHaveBeenCalledWith({
        where: { id: mockDocument.id }
      });
    });

    it('should allow users to delete non-restricted documents they uploaded', async () => {
      const mockDocument = createMockDocument({ 
        uploadedBy: 'user1',
        classification: 'public'
      });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockDocument(mockDocument);

      const result = await documentRepository.delete(mockDocument.id, context);

      expect(result).toBe(true);
    });

    it('should deny deletion of restricted documents by regular users', async () => {
      const mockDocument = createMockDocument({ 
        uploadedBy: 'user1',
        classification: 'restricted'
      });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockDocument(mockDocument);

      await expect(documentRepository.delete(mockDocument.id, context))
        .rejects.toThrow('Insufficient permissions for delete operation');
    });

    it('should return false when document does not exist', async () => {
      const context = createMockAuthContext('admin', 'security_admin');

      const result = await documentRepository.delete('non-existent-id', context);

      expect(result).toBe(false);
    });
  });
});