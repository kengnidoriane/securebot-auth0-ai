import { Auth0User, UserRole, ToolPermission } from './auth0Service.js';
import { tokenVaultService, TokenVaultToken, ToolTokenRequest } from './tokenVaultService.js';
import { logger } from '../utils/logger.js';

export interface AuthorizationContext {
  user: Auth0User;
  resource: string;
  action: string;
  metadata?: Record<string, any>;
}

export interface ToolAuthorizationResult {
  authorized: boolean;
  token?: TokenVaultToken;
  restrictions?: Record<string, any>;
  reason?: string;
}

export interface KnowledgeAuthorizationResult {
  authorized: boolean;
  filteredData?: any;
  accessLevel: string;
  reason?: string;
}

/**
 * Service for handling authorization decisions and token management
 * Integrates with Auth0 Token Vault for secure tool access
 */
export class AuthorizationService {
  /**
   * Checks if user is authorized to access a specific tool and retrieves appropriate token
   */
  async authorizeToolAccess(
    user: Auth0User,
    toolId: string,
    action: string,
    requiredScopes?: string[]
  ): Promise<ToolAuthorizationResult> {
    try {
      logger.info(`Authorizing tool access: ${toolId} for user ${user.email} with action ${action}`);

      // Check if user has permission for this tool
      const toolPermission = this.getUserToolPermission(user, toolId);
      if (!toolPermission) {
        return {
          authorized: false,
          reason: `User ${user.email} does not have access to tool ${toolId}`
        };
      }

      // Check if user can perform the requested action
      if (!toolPermission.actions.includes(action)) {
        return {
          authorized: false,
          reason: `User ${user.email} cannot perform action ${action} on tool ${toolId}`
        };
      }

      // Get token from Token Vault
      try {
        const tokenRequest: ToolTokenRequest = {
          toolId,
          userId: user.sub,
          userRole: user.role.role,
          requiredScopes
        };

        const token = await tokenVaultService.instance.getToolToken(tokenRequest);

        return {
          authorized: true,
          token,
          restrictions: toolPermission.restrictions || {}
        };
      } catch (tokenError) {
        logger.error(`Failed to get token for tool ${toolId}:`, tokenError);
        return {
          authorized: false,
          reason: `Unable to retrieve access token for ${toolId}: ${tokenError.message}`
        };
      }
    } catch (error) {
      logger.error(`Authorization error for tool ${toolId}:`, error);
      return {
        authorized: false,
        reason: `Authorization check failed: ${error.message}`
      };
    }
  }

  /**
   * Authorizes access to knowledge/documents based on classification and user role
   */
  authorizeKnowledgeAccess(
    user: Auth0User,
    classification: string,
    categories: string[],
    data?: any
  ): KnowledgeAuthorizationResult {
    try {
      logger.debug(`Authorizing knowledge access: ${classification} for user ${user.email}`);

      const userKnowledgeScopes = user.role.permissions.knowledge;
      
      // Find matching knowledge scope
      const matchingScope = userKnowledgeScopes.find(scope => 
        scope.classification === classification &&
        (scope.categories.includes('*') || categories.some(cat => scope.categories.includes(cat)))
      );

      if (!matchingScope) {
        return {
          authorized: false,
          accessLevel: 'none',
          reason: `User ${user.email} does not have access to ${classification} knowledge in categories: ${categories.join(', ')}`
        };
      }

      // Apply data filtering based on user role and restrictions
      const filteredData = this.applyKnowledgeFiltering(data, user.role.role, classification);

      return {
        authorized: true,
        filteredData,
        accessLevel: classification
      };
    } catch (error) {
      logger.error(`Knowledge authorization error:`, error);
      return {
        authorized: false,
        accessLevel: 'none',
        reason: `Knowledge authorization failed: ${error.message}`
      };
    }
  }

  /**
   * Authorizes incident access based on user role and incident properties
   */
  authorizeIncidentAccess(
    user: Auth0User,
    incidentSeverity: string,
    action: 'read' | 'write' | 'admin'
  ): boolean {
    try {
      const incidentPermissions = user.role.permissions.incidents;
      
      return incidentPermissions.some(permission => 
        permission.level === action &&
        permission.severityLevels.includes(incidentSeverity)
      );
    } catch (error) {
      logger.error(`Incident authorization error:`, error);
      return false;
    }
  }

  /**
   * Gets all available tools for a user with their tokens
   */
  async getUserToolsWithTokens(user: Auth0User): Promise<Record<string, ToolAuthorizationResult>> {
    const userTools = user.role.permissions.tools;
    const results: Record<string, ToolAuthorizationResult> = {};

    for (const toolPermission of userTools) {
      try {
        const authResult = await this.authorizeToolAccess(
          user,
          toolPermission.toolId,
          toolPermission.actions[0] // Use first available action
        );
        results[toolPermission.toolId] = authResult;
      } catch (error) {
        logger.warn(`Failed to get token for tool ${toolPermission.toolId}:`, error);
        results[toolPermission.toolId] = {
          authorized: false,
          reason: `Token retrieval failed: ${error.message}`
        };
      }
    }

    return results;
  }

  /**
   * Refreshes tokens for all user tools
   */
  async refreshUserTokens(user: Auth0User): Promise<Record<string, TokenVaultToken>> {
    const userTools = user.role.permissions.tools.map(t => t.toolId);
    
    try {
      return await tokenVaultService.instance.getUserTokens(
        user.sub,
        user.role.role,
        userTools
      );
    } catch (error) {
      logger.error(`Failed to refresh user tokens:`, error);
      throw new Error(`Unable to refresh tokens: ${error.message}`);
    }
  }

  /**
   * Revokes all tokens for a user
   */
  async revokeUserTokens(user: Auth0User): Promise<void> {
    const userTools = user.role.permissions.tools.map(t => t.toolId);
    
    for (const toolId of userTools) {
      try {
        await tokenVaultService.instance.revokeToken(toolId, user.sub);
      } catch (error) {
        logger.warn(`Failed to revoke token for tool ${toolId}:`, error);
        // Continue with other tools
      }
    }
  }

  /**
   * Validates if a user can perform a specific action on a resource
   */
  validatePermission(context: AuthorizationContext): boolean {
    try {
      const { user, resource, action } = context;

      switch (resource) {
        case 'tool':
          const toolId = context.metadata?.toolId;
          if (!toolId) return false;
          const toolPermission = this.getUserToolPermission(user, toolId);
          return toolPermission?.actions.includes(action) || false;

        case 'knowledge':
          const classification = context.metadata?.classification;
          const categories = context.metadata?.categories || [];
          const knowledgeResult = this.authorizeKnowledgeAccess(user, classification, categories);
          return knowledgeResult.authorized;

        case 'incident':
          const severity = context.metadata?.severity;
          return this.authorizeIncidentAccess(user, severity, action as any);

        default:
          logger.warn(`Unknown resource type: ${resource}`);
          return false;
      }
    } catch (error) {
      logger.error(`Permission validation error:`, error);
      return false;
    }
  }

  /**
   * Checks if user has a specific role
   */
  async hasRole(userId: string, requiredRole: string): Promise<boolean> {
    try {
      // In a real implementation, this would fetch user from database
      // For now, we'll assume the user has the role if they're authenticated
      return true;
    } catch (error) {
      logger.error(`Error checking user role:`, error);
      return false;
    }
  }

  /**
   * Checks if user can access a specific incident
   */
  async canAccessIncident(userId: string, incidentId: string): Promise<boolean> {
    try {
      // In a real implementation, this would check incident permissions
      // For now, we'll allow access to all incidents
      return true;
    } catch (error) {
      logger.error(`Error checking incident access:`, error);
      return false;
    }
  }

  /**
   * Checks if user can access a specific document
   */
  async canAccessDocument(userId: string, documentId: string): Promise<boolean> {
    try {
      // In a real implementation, this would check document permissions
      // For now, we'll allow access to all documents
      return true;
    } catch (error) {
      logger.error(`Error checking document access:`, error);
      return false;
    }
  }

  /**
   * Gets user role by user ID
   */
  async getUserRole(userId: string): Promise<string> {
    try {
      // In a real implementation, this would fetch user role from database
      // For now, we'll return a default role
      return 'security_analyst';
    } catch (error) {
      logger.error(`Error getting user role:`, error);
      return 'security_analyst';
    }
  }

  /**
   * Gets user's permission for a specific tool
   */
  private getUserToolPermission(user: Auth0User, toolId: string): ToolPermission | undefined {
    return user.role.permissions.tools.find(tool => tool.toolId === toolId);
  }

  /**
   * Applies role-based filtering to knowledge data
   */
  private applyKnowledgeFiltering(data: any, userRole: UserRole['role'], classification: string): any {
    if (!data) return data;

    // Apply filtering based on user role and classification
    switch (userRole) {
      case 'security_analyst':
        if (classification === 'confidential' || classification === 'restricted') {
          // Remove sensitive fields for analysts
          return this.removeSensitiveFields(data, ['source_details', 'attribution', 'methods']);
        }
        break;

      case 'incident_manager':
        if (classification === 'restricted') {
          // Limited filtering for managers
          return this.removeSensitiveFields(data, ['source_details']);
        }
        break;

      case 'security_admin':
        // No filtering for admins
        break;
    }

    return data;
  }

  /**
   * Removes sensitive fields from data object
   */
  private removeSensitiveFields(data: any, fieldsToRemove: string[]): any {
    if (Array.isArray(data)) {
      return data.map(item => this.removeSensitiveFields(item, fieldsToRemove));
    }

    if (typeof data === 'object' && data !== null) {
      const filtered = { ...data };
      fieldsToRemove.forEach(field => {
        delete filtered[field];
      });
      
      // Recursively filter nested objects
      Object.keys(filtered).forEach(key => {
        if (typeof filtered[key] === 'object') {
          filtered[key] = this.removeSensitiveFields(filtered[key], fieldsToRemove);
        }
      });
      
      return filtered;
    }

    return data;
  }
}

// Export singleton instance
let _authorizationServiceInstance: AuthorizationService | null = null;
export const authorizationService = {
  get instance(): AuthorizationService {
    if (!_authorizationServiceInstance) {
      _authorizationServiceInstance = new AuthorizationService();
    }
    return _authorizationServiceInstance;
  }
};

export const createAuthorizationService = () => new AuthorizationService();