import axios, { AxiosInstance } from 'axios';
import { logger } from '../utils/logger.js';
import { Auth0User, UserRole } from './auth0Service.js';

export interface TokenVaultToken {
  token: string;
  expiresAt: Date;
  scope?: string[];
  metadata?: Record<string, any>;
}

export interface ToolTokenRequest {
  toolId: string;
  userId: string;
  userRole: UserRole['role'];
  requiredScopes?: string[];
}

export interface TokenVaultConfig {
  domain: string;
  clientId: string;
  clientSecret: string;
  audience: string;
}

/**
 * Service for managing external API tokens through Auth0 Token Vault
 * Provides role-based token retrieval for secure tool access
 */
export class TokenVaultService {
  private axiosInstance: AxiosInstance;
  private config: TokenVaultConfig;
  private managementToken: string | null = null;
  private managementTokenExpiry: Date | null = null;

  constructor() {
    this.config = {
      domain: process.env.AUTH0_DOMAIN!,
      clientId: process.env.AUTH0_CLIENT_ID!,
      clientSecret: process.env.AUTH0_CLIENT_SECRET!,
      audience: process.env.AUTH0_AUDIENCE!
    };

    if (!this.config.domain || !this.config.clientId || !this.config.clientSecret) {
      throw new Error('Auth0 Token Vault configuration is incomplete');
    }

    this.axiosInstance = axios.create({
      baseURL: `https://${this.config.domain}/api/v2`,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    // Add request interceptor for authentication
    this.axiosInstance.interceptors.request.use(async (config) => {
      const token = await this.getManagementToken();
      config.headers.Authorization = `Bearer ${token}`;
      return config;
    });

    // Add response interceptor for error handling
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error) => {
        logger.error('Token Vault API error:', {
          status: error.response?.status,
          data: error.response?.data,
          url: error.config?.url
        });
        throw error;
      }
    );
  }

  /**
   * Retrieves a token for a specific tool based on user role and permissions
   */
  async getToolToken(request: ToolTokenRequest): Promise<TokenVaultToken> {
    try {
      logger.info(`Requesting token for tool: ${request.toolId}, user role: ${request.userRole}`);

      // Validate user has permission for this tool
      if (!this.validateToolAccess(request.toolId, request.userRole)) {
        throw new Error(`User role ${request.userRole} does not have access to tool ${request.toolId}`);
      }

      // Get role-specific token configuration
      const tokenConfig = this.getTokenConfigForTool(request.toolId, request.userRole);
      
      // Retrieve token from Token Vault
      const response = await this.axiosInstance.post('/token-vault/tokens', {
        tool_id: request.toolId,
        user_id: request.userId,
        scopes: tokenConfig.scopes,
        restrictions: tokenConfig.restrictions,
        expires_in: tokenConfig.expiresIn
      });

      const tokenData = response.data;
      
      return {
        token: tokenData.access_token,
        expiresAt: new Date(Date.now() + (tokenData.expires_in * 1000)),
        scope: tokenData.scope?.split(' ') || [],
        metadata: {
          toolId: request.toolId,
          userRole: request.userRole,
          restrictions: tokenConfig.restrictions
        }
      };
    } catch (error) {
      logger.error(`Failed to get token for tool ${request.toolId}:`, error);
      throw new Error(`Unable to retrieve token for ${request.toolId}: ${error.message}`);
    }
  }

  /**
   * Retrieves multiple tokens for a user based on their role
   */
  async getUserTokens(userId: string, userRole: UserRole['role'], toolIds: string[]): Promise<Record<string, TokenVaultToken>> {
    const tokens: Record<string, TokenVaultToken> = {};
    
    for (const toolId of toolIds) {
      try {
        const token = await this.getToolToken({
          toolId,
          userId,
          userRole
        });
        tokens[toolId] = token;
      } catch (error) {
        logger.warn(`Failed to get token for tool ${toolId}:`, error.message);
        // Continue with other tools even if one fails
      }
    }

    return tokens;
  }

  /**
   * Refreshes an expired token
   */
  async refreshToken(toolId: string, userId: string, userRole: UserRole['role']): Promise<TokenVaultToken> {
    try {
      logger.info(`Refreshing token for tool: ${toolId}, user: ${userId}`);

      const response = await this.axiosInstance.post(`/token-vault/tokens/${toolId}/refresh`, {
        user_id: userId,
        role: userRole
      });

      const tokenData = response.data;
      
      return {
        token: tokenData.access_token,
        expiresAt: new Date(Date.now() + (tokenData.expires_in * 1000)),
        scope: tokenData.scope?.split(' ') || [],
        metadata: {
          toolId,
          userRole,
          refreshed: true
        }
      };
    } catch (error) {
      logger.error(`Failed to refresh token for tool ${toolId}:`, error);
      throw new Error(`Unable to refresh token for ${toolId}: ${error.message}`);
    }
  }

  /**
   * Revokes a token for a specific tool
   */
  async revokeToken(toolId: string, userId: string): Promise<void> {
    try {
      await this.axiosInstance.delete(`/token-vault/tokens/${toolId}`, {
        data: { user_id: userId }
      });
      
      logger.info(`Token revoked for tool: ${toolId}, user: ${userId}`);
    } catch (error) {
      logger.error(`Failed to revoke token for tool ${toolId}:`, error);
      throw new Error(`Unable to revoke token for ${toolId}: ${error.message}`);
    }
  }

  /**
   * Lists available tools for a user based on their role
   */
  getAvailableTools(userRole: UserRole['role']): string[] {
    const toolsByRole = {
      security_analyst: ['siem_query', 'threat_intel', 'document_analysis'],
      incident_manager: ['siem_query', 'threat_intel', 'ticketing', 'document_analysis'],
      security_admin: ['siem_query', 'threat_intel', 'ticketing', 'document_analysis', 'audit_logs']
    };

    return toolsByRole[userRole] || [];
  }

  /**
   * Validates if a user role has access to a specific tool
   */
  private validateToolAccess(toolId: string, userRole: UserRole['role']): boolean {
    const availableTools = this.getAvailableTools(userRole);
    return availableTools.includes(toolId);
  }

  /**
   * Gets token configuration for a specific tool and role
   */
  private getTokenConfigForTool(toolId: string, userRole: UserRole['role']) {
    const configs = {
      siem_query: {
        security_analyst: {
          scopes: ['read:events', 'read:alerts'],
          restrictions: { severity: ['low', 'medium'] },
          expiresIn: 3600 // 1 hour
        },
        incident_manager: {
          scopes: ['read:events', 'read:alerts', 'write:queries'],
          restrictions: { severity: ['low', 'medium', 'high'] },
          expiresIn: 7200 // 2 hours
        },
        security_admin: {
          scopes: ['read:events', 'read:alerts', 'write:queries', 'admin:config'],
          restrictions: {},
          expiresIn: 14400 // 4 hours
        }
      },
      threat_intel: {
        security_analyst: {
          scopes: ['read:indicators', 'read:reports'],
          restrictions: { classification: ['public', 'internal'] },
          expiresIn: 3600
        },
        incident_manager: {
          scopes: ['read:indicators', 'read:reports', 'write:queries'],
          restrictions: { classification: ['public', 'internal', 'confidential'] },
          expiresIn: 7200
        },
        security_admin: {
          scopes: ['read:indicators', 'read:reports', 'write:queries', 'admin:feeds'],
          restrictions: {},
          expiresIn: 14400
        }
      },
      ticketing: {
        incident_manager: {
          scopes: ['read:tickets', 'write:tickets', 'assign:tickets'],
          restrictions: { priority: ['low', 'medium', 'high'] },
          expiresIn: 7200
        },
        security_admin: {
          scopes: ['read:tickets', 'write:tickets', 'assign:tickets', 'admin:tickets'],
          restrictions: {},
          expiresIn: 14400
        }
      },
      document_analysis: {
        security_analyst: {
          scopes: ['read:documents', 'analyze:documents'],
          restrictions: { classification: ['public', 'internal'] },
          expiresIn: 3600
        },
        incident_manager: {
          scopes: ['read:documents', 'analyze:documents', 'classify:documents'],
          restrictions: { classification: ['public', 'internal', 'confidential'] },
          expiresIn: 7200
        },
        security_admin: {
          scopes: ['read:documents', 'analyze:documents', 'classify:documents', 'admin:documents'],
          restrictions: {},
          expiresIn: 14400
        }
      },
      audit_logs: {
        security_admin: {
          scopes: ['read:audit', 'analyze:audit'],
          restrictions: {},
          expiresIn: 14400
        }
      }
    };

    const toolConfig = configs[toolId];
    if (!toolConfig || !toolConfig[userRole]) {
      throw new Error(`No token configuration found for tool ${toolId} and role ${userRole}`);
    }

    return toolConfig[userRole];
  }

  /**
   * Gets management API token for Auth0 operations
   */
  private async getManagementToken(): Promise<string> {
    // Return cached token if still valid
    if (this.managementToken && this.managementTokenExpiry && this.managementTokenExpiry > new Date()) {
      return this.managementToken;
    }

    try {
      const response = await axios.post(`https://${this.config.domain}/oauth/token`, {
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        audience: `https://${this.config.domain}/api/v2/`,
        grant_type: 'client_credentials'
      });

      this.managementToken = response.data.access_token;
      this.managementTokenExpiry = new Date(Date.now() + (response.data.expires_in * 1000) - 60000); // 1 minute buffer

      logger.debug('Management token refreshed');
      return this.managementToken;
    } catch (error) {
      logger.error('Failed to get management token:', error);
      throw new Error('Unable to authenticate with Auth0 Management API');
    }
  }
}

// Export singleton instance
let _tokenVaultServiceInstance: TokenVaultService | null = null;
export const tokenVaultService = {
  get instance(): TokenVaultService {
    if (!_tokenVaultServiceInstance) {
      _tokenVaultServiceInstance = new TokenVaultService();
    }
    return _tokenVaultServiceInstance;
  }
};

export const createTokenVaultService = () => new TokenVaultService();