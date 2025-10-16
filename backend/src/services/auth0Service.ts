import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-client';
import axios from 'axios';
import { logger } from '../utils/logger.js';

export interface UserRole {
  role: 'security_analyst' | 'incident_manager' | 'security_admin';
  permissions: {
    tools: ToolPermission[];
    knowledge: KnowledgeScope[];
    incidents: IncidentAccess[];
  };
}

export interface ToolPermission {
  toolId: string;
  actions: string[];
  restrictions?: Record<string, any>;
}

export interface KnowledgeScope {
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  categories: string[];
}

export interface IncidentAccess {
  level: 'read' | 'write' | 'admin';
  severityLevels: string[];
}

export interface Auth0User {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  department?: string;
  'https://securebot.com/roles': string[];
  'https://securebot.com/permissions': Record<string, any>;
}

export class Auth0Service {
  private jwksClient: jwksClient.JwksClient;
  private domain: string;
  private audience: string;

  constructor() {
    this.domain = process.env.AUTH0_DOMAIN!;
    this.audience = process.env.AUTH0_AUDIENCE!;
    
    // In test environment, use default values if not configured
    if (process.env.NODE_ENV === 'test') {
      this.domain = this.domain || 'test.auth0.com';
      this.audience = this.audience || 'test-audience';
    } else if (!this.domain || !this.audience) {
      throw new Error('AUTH0_DOMAIN and AUTH0_AUDIENCE must be configured');
    }

    this.jwksClient = jwksClient({
      jwksUri: `https://${this.domain}/.well-known/jwks.json`,
      requestHeaders: {},
      timeout: 30000,
      cache: true,
      rateLimit: true,
      jwksRequestsPerMinute: 5
    });
  }

  /**
   * Validates JWT token and extracts user information
   */
  async validateToken(token: string): Promise<Auth0User> {
    try {
      // Get the signing key
      const decoded = jwt.decode(token, { complete: true });
      if (!decoded || !decoded.header.kid) {
        throw new Error('Invalid token format');
      }

      const key = await this.getSigningKey(decoded.header.kid);
      
      // Verify the token
      const payload = jwt.verify(token, key, {
        audience: this.audience,
        issuer: `https://${this.domain}/`,
        algorithms: ['RS256']
      }) as any;

      // Extract user information and roles
      const user: Auth0User = {
        sub: payload.sub,
        email: payload.email,
        name: payload.name,
        role: this.extractUserRole(payload),
        department: payload['https://securebot.com/department'],
        'https://securebot.com/roles': payload['https://securebot.com/roles'] || [],
        'https://securebot.com/permissions': payload['https://securebot.com/permissions'] || {}
      };

      logger.info(`Token validated for user: ${user.email}`);
      return user;
    } catch (error) {
      logger.error('Token validation failed:', error);
      throw new Error('Invalid or expired token');
    }
  }

  /**
   * Extracts user role and permissions from Auth0 custom claims
   */
  private extractUserRole(payload: any): UserRole {
    const roles = payload['https://securebot.com/roles'] || [];
    const permissions = payload['https://securebot.com/permissions'] || {};
    
    // Determine primary role
    let primaryRole: UserRole['role'] = 'security_analyst';
    if (roles.includes('security_admin')) {
      primaryRole = 'security_admin';
    } else if (roles.includes('incident_manager')) {
      primaryRole = 'incident_manager';
    }

    // Map role to permissions
    const rolePermissions = this.getRolePermissions(primaryRole, permissions);
    
    return {
      role: primaryRole,
      permissions: rolePermissions
    };
  }

  /**
   * Gets role-based permissions configuration
   */
  private getRolePermissions(role: UserRole['role'], customPermissions: any): UserRole['permissions'] {
    const basePermissions = {
      security_analyst: {
        tools: [
          { toolId: 'siem_query', actions: ['read'], restrictions: { severity: ['low', 'medium'] } },
          { toolId: 'threat_intel', actions: ['read'] },
          { toolId: 'document_analysis', actions: ['read', 'analyze'] }
        ],
        knowledge: [
          { classification: 'public' as const, categories: ['general', 'procedures'] },
          { classification: 'internal' as const, categories: ['incidents', 'analysis'] }
        ],
        incidents: [
          { level: 'read' as const, severityLevels: ['low', 'medium'] },
          { level: 'write' as const, severityLevels: ['low'] }
        ]
      },
      incident_manager: {
        tools: [
          { toolId: 'siem_query', actions: ['read', 'write'] },
          { toolId: 'threat_intel', actions: ['read', 'write'] },
          { toolId: 'ticketing', actions: ['read', 'write', 'assign'] },
          { toolId: 'document_analysis', actions: ['read', 'analyze', 'classify'] }
        ],
        knowledge: [
          { classification: 'public' as const, categories: ['*'] },
          { classification: 'internal' as const, categories: ['*'] },
          { classification: 'confidential' as const, categories: ['incidents', 'procedures'] }
        ],
        incidents: [
          { level: 'read' as const, severityLevels: ['low', 'medium', 'high'] },
          { level: 'write' as const, severityLevels: ['low', 'medium', 'high'] }
        ]
      },
      security_admin: {
        tools: [
          { toolId: 'siem_query', actions: ['read', 'write', 'admin'] },
          { toolId: 'threat_intel', actions: ['read', 'write', 'admin'] },
          { toolId: 'ticketing', actions: ['read', 'write', 'assign', 'admin'] },
          { toolId: 'document_analysis', actions: ['read', 'analyze', 'classify', 'admin'] },
          { toolId: 'audit_logs', actions: ['read', 'analyze'] }
        ],
        knowledge: [
          { classification: 'public' as const, categories: ['*'] },
          { classification: 'internal' as const, categories: ['*'] },
          { classification: 'confidential' as const, categories: ['*'] },
          { classification: 'restricted' as const, categories: ['*'] }
        ],
        incidents: [
          { level: 'read' as const, severityLevels: ['low', 'medium', 'high', 'critical'] },
          { level: 'write' as const, severityLevels: ['low', 'medium', 'high', 'critical'] },
          { level: 'admin' as const, severityLevels: ['low', 'medium', 'high', 'critical'] }
        ]
      }
    };

    // Merge with custom permissions if provided
    const base = basePermissions[role];
    if (customPermissions && customPermissions[role]) {
      // Custom permission merging logic can be added here
      return { ...base, ...customPermissions[role] };
    }

    return base;
  }

  /**
   * Gets signing key for JWT verification
   */
  private async getSigningKey(kid: string): Promise<string> {
    try {
      const key = await this.jwksClient.getSigningKey(kid);
      return key.getPublicKey();
    } catch (error) {
      logger.error('Failed to get signing key:', error);
      throw new Error('Unable to verify token signature');
    }
  }

  /**
   * Gets management API token for Auth0 operations
   */
  async getManagementToken(): Promise<string> {
    try {
      const response = await axios.post(`https://${this.domain}/oauth/token`, {
        client_id: process.env.AUTH0_CLIENT_ID,
        client_secret: process.env.AUTH0_CLIENT_SECRET,
        audience: `https://${this.domain}/api/v2/`,
        grant_type: 'client_credentials'
      });

      return response.data.access_token;
    } catch (error) {
      logger.error('Failed to get management token:', error);
      throw new Error('Unable to authenticate with Auth0 Management API');
    }
  }

  /**
   * Refreshes user token if needed
   */
  async refreshToken(refreshToken: string): Promise<{ accessToken: string; expiresIn: number }> {
    try {
      const response = await axios.post(`https://${this.domain}/oauth/token`, {
        grant_type: 'refresh_token',
        client_id: process.env.AUTH0_CLIENT_ID,
        client_secret: process.env.AUTH0_CLIENT_SECRET,
        refresh_token: refreshToken
      });

      return {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in
      };
    } catch (error) {
      logger.error('Token refresh failed:', error);
      throw new Error('Unable to refresh token');
    }
  }
}

// Export a function to create the service instance
export const createAuth0Service = () => new Auth0Service();

// Export a singleton instance for convenience (will be created when first accessed)
let _auth0ServiceInstance: Auth0Service | null = null;
export const auth0Service = {
  get instance(): Auth0Service {
    if (!_auth0ServiceInstance) {
      _auth0ServiceInstance = new Auth0Service();
    }
    return _auth0ServiceInstance;
  }
};