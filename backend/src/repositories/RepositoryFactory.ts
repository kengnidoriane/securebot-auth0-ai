import { UserRepository } from './UserRepository.js';
import { IncidentRepository } from './IncidentRepository.js';
import { DocumentRepository } from './DocumentRepository.js';
import { AuditLogRepository } from './AuditLogRepository.js';
import { logger } from '../utils/logger.js';

/**
 * Factory class for creating and managing repository instances
 * Provides centralized access to all data repositories with proper authorization
 */
export class RepositoryFactory {
  private static instance: RepositoryFactory;
  private userRepository: UserRepository;
  private incidentRepository: IncidentRepository;
  private documentRepository: DocumentRepository;
  private auditLogRepository: AuditLogRepository;

  private constructor() {
    this.userRepository = new UserRepository();
    this.incidentRepository = new IncidentRepository();
    this.documentRepository = new DocumentRepository();
    this.auditLogRepository = new AuditLogRepository();
    
    logger.info('Repository factory initialized');
  }

  public static getInstance(): RepositoryFactory {
    if (!RepositoryFactory.instance) {
      RepositoryFactory.instance = new RepositoryFactory();
    }
    return RepositoryFactory.instance;
  }

  public getUserRepository(): UserRepository {
    return this.userRepository;
  }

  public getIncidentRepository(): IncidentRepository {
    return this.incidentRepository;
  }

  public getDocumentRepository(): DocumentRepository {
    return this.documentRepository;
  }

  public getAuditLogRepository(): AuditLogRepository {
    return this.auditLogRepository;
  }

  /**
   * Reinitialize all repositories (useful for testing)
   */
  public reinitialize(): void {
    this.userRepository = new UserRepository();
    this.incidentRepository = new IncidentRepository();
    this.documentRepository = new DocumentRepository();
    this.auditLogRepository = new AuditLogRepository();
    
    logger.info('Repository factory reinitialized');
  }
}

// Export singleton instance
export const repositoryFactory = RepositoryFactory.getInstance();