import { BaseRepositoryImpl, AuthorizationContext } from './base/BaseRepository.js';
import { prisma } from '../utils/database.js';
import { logger } from '../utils/logger.js';

export interface Document {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: Date;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  tags: string[];
  accessControlList: string[];
  incidentId?: string;
}

export class DocumentRepository extends BaseRepositoryImpl<Document> {
  protected checkReadPermission(document: Document, context: AuthorizationContext): boolean {
    // Check if user is in access control list
    if (document.accessControlList.includes(context.userId)) {
      return true;
    }

    // Check classification-based access
    switch (document.classification) {
      case 'public':
        return true;
      
      case 'internal':
        return true; // All authenticated users can access internal docs
      
      case 'confidential':
        return context.userRole.role === 'security_admin' || 
               context.userRole.role === 'incident_manager';
      
      case 'restricted':
        return context.userRole.role === 'security_admin';
      
      default:
        return false;
    }
  }

  protected checkWritePermission(document: Document | null, context: AuthorizationContext): boolean {
    // Security admins can create/update all documents
    if (context.userRole.role === 'security_admin') {
      return true;
    }

    // Users can update documents they uploaded (limited fields)
    if (document && document.uploadedBy === context.userId) {
      return true;
    }

    // Incident managers can create/update non-restricted documents
    if (context.userRole.role === 'incident_manager') {
      return !document || document.classification !== 'restricted';
    }

    // Analysts can create public/internal documents
    if (!document) {
      return true;
    }

    return false;
  }

  protected checkDeletePermission(document: Document, context: AuthorizationContext): boolean {
    // Security admins can delete all documents
    if (context.userRole.role === 'security_admin') {
      return true;
    }

    // Users can delete documents they uploaded (non-restricted)
    if (document.uploadedBy === context.userId && document.classification !== 'restricted') {
      return true;
    }

    // Incident managers can delete non-restricted documents
    if (context.userRole.role === 'incident_manager' && document.classification !== 'restricted') {
      return true;
    }

    return false;
  }

  async findById(id: string, context: AuthorizationContext): Promise<Document | null> {
    try {
      const document = await prisma.document.findUnique({
        where: { id }
      });

      if (!document) {
        return null;
      }

      const mappedDocument = this.mapPrismaToDocument(document);
      
      if (!this.checkReadPermission(mappedDocument, context)) {
        logger.warn(`User ${context.userId} attempted to access document ${id} without permission`);
        return null;
      }

      return mappedDocument;
    } catch (error) {
      logger.error(`Error finding document by id ${id}:`, error);
      throw new Error(`Failed to find document: ${error.message}`);
    }
  }

  async findMany(filters: any, context: AuthorizationContext): Promise<Document[]> {
    try {
      const whereClause = this.buildWhereClause(filters, context);
      
      const documents = await prisma.document.findMany({
        where: whereClause,
        orderBy: { uploadedAt: 'desc' }
      });

      const mappedDocuments = documents.map(doc => this.mapPrismaToDocument(doc));
      return this.filterByAuthorization(mappedDocuments, context);
    } catch (error) {
      logger.error('Error finding documents:', error);
      throw new Error(`Failed to find documents: ${error.message}`);
    }
  }

  async create(data: Partial<Document>, context: AuthorizationContext): Promise<Document> {
    try {
      this.validateWriteAccess(null, context);

      // Determine classification based on user role and request
      const classification = this.determineClassification(data.classification, context);

      // Set initial access control list
      const accessControlList = this.buildInitialAccessControlList(data, context);

      const document = await prisma.document.create({
        data: {
          filename: data.filename!,
          contentType: data.contentType!,
          size: data.size!,
          uploadedBy: context.userId,
          uploadedAt: data.uploadedAt || new Date(),
          classification,
          tags: data.tags || [],
          accessControlList,
          incidentId: data.incidentId
        }
      });

      logger.info(`Document created: ${document.id} by ${context.userId}`);
      return this.mapPrismaToDocument(document);
    } catch (error) {
      logger.error('Error creating document:', error);
      throw new Error(`Failed to create document: ${error.message}`);
    }
  }

  async update(id: string, data: Partial<Document>, context: AuthorizationContext): Promise<Document> {
    try {
      const existingDocument = await prisma.document.findUnique({ where: { id } });
      if (!existingDocument) {
        throw new Error('Document not found');
      }

      const mappedExistingDocument = this.mapPrismaToDocument(existingDocument);
      this.validateWriteAccess(mappedExistingDocument, context);

      // Filter allowed fields based on user role
      const allowedFields = this.getAllowedUpdateFields(context, mappedExistingDocument);
      const filteredData = this.filterUpdateData(data, allowedFields);

      const updatedDocument = await prisma.document.update({
        where: { id },
        data: filteredData
      });

      logger.info(`Document updated: ${id} by ${context.userId}`);
      return this.mapPrismaToDocument(updatedDocument);
    } catch (error) {
      logger.error(`Error updating document ${id}:`, error);
      throw new Error(`Failed to update document: ${error.message}`);
    }
  }

  async delete(id: string, context: AuthorizationContext): Promise<boolean> {
    try {
      const existingDocument = await prisma.document.findUnique({ where: { id } });
      if (!existingDocument) {
        return false;
      }

      const mappedDocument = this.mapPrismaToDocument(existingDocument);
      this.validateDeleteAccess(mappedDocument, context);

      await prisma.document.delete({ where: { id } });
      
      logger.info(`Document deleted: ${id} by ${context.userId}`);
      return true;
    } catch (error) {
      logger.error(`Error deleting document ${id}:`, error);
      throw new Error(`Failed to delete document: ${error.message}`);
    }
  }

  async findByIncident(incidentId: string, context: AuthorizationContext): Promise<Document[]> {
    try {
      const documents = await prisma.document.findMany({
        where: { incidentId },
        orderBy: { uploadedAt: 'desc' }
      });

      const mappedDocuments = documents.map(doc => this.mapPrismaToDocument(doc));
      return this.filterByAuthorization(mappedDocuments, context);
    } catch (error) {
      logger.error(`Error finding documents for incident ${incidentId}:`, error);
      throw new Error(`Failed to find documents: ${error.message}`);
    }
  }

  async findByClassification(classification: string, context: AuthorizationContext): Promise<Document[]> {
    try {
      const whereClause = this.buildWhereClause({ classification }, context);
      
      const documents = await prisma.document.findMany({
        where: whereClause,
        orderBy: { uploadedAt: 'desc' }
      });

      const mappedDocuments = documents.map(doc => this.mapPrismaToDocument(doc));
      return this.filterByAuthorization(mappedDocuments, context);
    } catch (error) {
      logger.error(`Error finding documents by classification ${classification}:`, error);
      throw new Error(`Failed to find documents: ${error.message}`);
    }
  }

  async searchByTags(tags: string[], context: AuthorizationContext): Promise<Document[]> {
    try {
      const whereClause = this.buildWhereClause({ tags }, context);
      
      const documents = await prisma.document.findMany({
        where: whereClause,
        orderBy: { uploadedAt: 'desc' }
      });

      const mappedDocuments = documents.map(doc => this.mapPrismaToDocument(doc));
      return this.filterByAuthorization(mappedDocuments, context);
    } catch (error) {
      logger.error(`Error searching documents by tags:`, error);
      throw new Error(`Failed to search documents: ${error.message}`);
    }
  }

  private buildWhereClause(filters: any, context: AuthorizationContext): any {
    const where: any = {};

    // Apply role-based classification filtering
    const allowedClassifications = this.getAllowedClassifications(context);
    where.OR = [
      { classification: { in: allowedClassifications } },
      { uploadedBy: context.userId },
      { accessControlList: { has: context.userId } }
    ];

    // Apply additional filters
    if (filters.classification) {
      where.classification = filters.classification;
    }
    if (filters.incidentId) {
      where.incidentId = filters.incidentId;
    }
    if (filters.uploadedBy) {
      where.uploadedBy = filters.uploadedBy;
    }
    if (filters.filename) {
      where.filename = { contains: filters.filename, mode: 'insensitive' };
    }
    if (filters.tags && filters.tags.length > 0) {
      where.tags = { hasSome: filters.tags };
    }

    return where;
  }

  private getAllowedClassifications(context: AuthorizationContext): string[] {
    switch (context.userRole.role) {
      case 'security_admin':
        return ['public', 'internal', 'confidential', 'restricted'];
      case 'incident_manager':
        return ['public', 'internal', 'confidential'];
      case 'security_analyst':
        return ['public', 'internal'];
      default:
        return ['public'];
    }
  }

  private determineClassification(
    requestedClassification: string | undefined, 
    context: AuthorizationContext
  ): string {
    const allowedClassifications = this.getAllowedClassifications(context);
    
    if (requestedClassification && allowedClassifications.includes(requestedClassification)) {
      return requestedClassification;
    }

    // Default classification based on user role
    switch (context.userRole.role) {
      case 'security_admin':
        return 'internal';
      case 'incident_manager':
        return 'internal';
      case 'security_analyst':
        return 'public';
      default:
        return 'public';
    }
  }

  private buildInitialAccessControlList(data: Partial<Document>, context: AuthorizationContext): string[] {
    const acl = new Set<string>();
    
    // Always include the uploader
    acl.add(context.userId);
    
    // Include any specified users
    if (data.accessControlList) {
      data.accessControlList.forEach(userId => acl.add(userId));
    }
    
    return Array.from(acl);
  }

  private getAllowedUpdateFields(context: AuthorizationContext, document: Document): string[] {
    if (context.userRole.role === 'security_admin') {
      return ['filename', 'classification', 'tags', 'accessControlList', 'incidentId'];
    }

    if (context.userRole.role === 'incident_manager') {
      const fields = ['filename', 'tags', 'accessControlList', 'incidentId'];
      // Managers can't change classification to restricted
      if (document.classification !== 'restricted') {
        fields.push('classification');
      }
      return fields;
    }

    // Users can only update basic fields of documents they uploaded
    if (document.uploadedBy === context.userId) {
      return ['filename', 'tags'];
    }

    return [];
  }

  private filterUpdateData(data: Partial<Document>, allowedFields: string[]): any {
    const filtered: any = {};
    
    allowedFields.forEach(field => {
      if (data[field as keyof Document] !== undefined) {
        filtered[field] = data[field as keyof Document];
      }
    });

    return filtered;
  }

  private mapPrismaToDocument(prismaDocument: any): Document {
    return {
      id: prismaDocument.id,
      filename: prismaDocument.filename,
      contentType: prismaDocument.contentType,
      size: prismaDocument.size,
      uploadedBy: prismaDocument.uploadedBy,
      uploadedAt: prismaDocument.uploadedAt,
      classification: prismaDocument.classification,
      tags: prismaDocument.tags,
      accessControlList: prismaDocument.accessControlList,
      incidentId: prismaDocument.incidentId
    };
  }
}