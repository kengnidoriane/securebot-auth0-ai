import { v4 as uuidv4 } from 'uuid';
import { Auth0User } from './auth0Service.js';
import { logger } from '../utils/logger.js';

export interface UserSession {
  sessionId: string;
  userId: string;
  userEmail: string;
  userRole: string;
  createdAt: Date;
  lastActivity: Date;
  expiresAt: Date;
  conversationContext?: ConversationContext;
  metadata?: Record<string, any>;
}

export interface ConversationContext {
  messages: ConversationMessage[];
  currentIncident?: string;
  activeTools: string[];
  preferences: UserPreferences;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  toolsUsed?: string[];
  metadata?: Record<string, any>;
}

export interface UserPreferences {
  notificationLevel: 'all' | 'critical' | 'none';
  defaultView: 'dashboard' | 'incidents' | 'chat';
  timezone: string;
  language: string;
}

/**
 * Service for managing user sessions and conversation context
 * Provides session lifecycle management with proper cleanup
 */
export class SessionService {
  private sessions: Map<string, UserSession> = new Map();
  private userSessions: Map<string, Set<string>> = new Map(); // userId -> sessionIds
  private cleanupInterval: NodeJS.Timeout;

  constructor() {
    // Clean up expired sessions every 5 minutes
    this.cleanupInterval = setInterval(() => {
      this.cleanupExpiredSessions();
    }, 5 * 60 * 1000);
  }

  /**
   * Creates a new session for a user
   */
  createSession(user: Auth0User, expirationHours: number = 24): UserSession {
    const sessionId = uuidv4();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expirationHours * 60 * 60 * 1000);

    const session: UserSession = {
      sessionId,
      userId: user.sub,
      userEmail: user.email,
      userRole: user.role.role,
      createdAt: now,
      lastActivity: now,
      expiresAt,
      conversationContext: {
        messages: [],
        activeTools: [],
        preferences: {
          notificationLevel: 'all',
          defaultView: 'dashboard',
          timezone: 'UTC',
          language: 'en'
        }
      }
    };

    // Store session
    this.sessions.set(sessionId, session);

    // Track user sessions
    if (!this.userSessions.has(user.sub)) {
      this.userSessions.set(user.sub, new Set());
    }
    this.userSessions.get(user.sub)!.add(sessionId);

    logger.info(`Session created for user ${user.email}: ${sessionId}`);
    return session;
  }

  /**
   * Retrieves a session by ID
   */
  getSession(sessionId: string): UserSession | null {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      return null;
    }

    // Check if session is expired
    if (session.expiresAt < new Date()) {
      this.removeSession(sessionId);
      return null;
    }

    // Update last activity
    session.lastActivity = new Date();
    return session;
  }

  /**
   * Updates session with new conversation context
   */
  updateSession(sessionId: string, updates: Partial<UserSession>): boolean {
    const session = this.sessions.get(sessionId);
    
    if (!session || session.expiresAt < new Date()) {
      return false;
    }

    // Update session properties
    Object.assign(session, updates);
    session.lastActivity = new Date();

    logger.debug(`Session updated: ${sessionId}`);
    return true;
  }

  /**
   * Adds a message to the conversation context
   */
  addMessage(sessionId: string, message: Omit<ConversationMessage, 'id' | 'timestamp'>): boolean {
    const session = this.getSession(sessionId);
    
    if (!session || !session.conversationContext) {
      return false;
    }

    const conversationMessage: ConversationMessage = {
      id: uuidv4(),
      timestamp: new Date(),
      ...message
    };

    session.conversationContext.messages.push(conversationMessage);

    // Keep only last 50 messages to prevent memory issues
    if (session.conversationContext.messages.length > 50) {
      session.conversationContext.messages = session.conversationContext.messages.slice(-50);
    }

    session.lastActivity = new Date();
    logger.debug(`Message added to session ${sessionId}: ${message.role}`);
    return true;
  }

  /**
   * Gets conversation history for a session
   */
  getConversationHistory(sessionId: string, limit?: number): ConversationMessage[] {
    const session = this.getSession(sessionId);
    
    if (!session || !session.conversationContext) {
      return [];
    }

    const messages = session.conversationContext.messages;
    return limit ? messages.slice(-limit) : messages;
  }

  /**
   * Updates user preferences
   */
  updatePreferences(sessionId: string, preferences: Partial<UserPreferences>): boolean {
    const session = this.getSession(sessionId);
    
    if (!session || !session.conversationContext) {
      return false;
    }

    Object.assign(session.conversationContext.preferences, preferences);
    session.lastActivity = new Date();

    logger.info(`Preferences updated for session ${sessionId}`);
    return true;
  }

  /**
   * Sets the current incident context for a session
   */
  setCurrentIncident(sessionId: string, incidentId: string): boolean {
    const session = this.getSession(sessionId);
    
    if (!session || !session.conversationContext) {
      return false;
    }

    session.conversationContext.currentIncident = incidentId;
    session.lastActivity = new Date();

    logger.info(`Current incident set for session ${sessionId}: ${incidentId}`);
    return true;
  }

  /**
   * Adds an active tool to the session context
   */
  addActiveTool(sessionId: string, toolId: string): boolean {
    const session = this.getSession(sessionId);
    
    if (!session || !session.conversationContext) {
      return false;
    }

    if (!session.conversationContext.activeTools.includes(toolId)) {
      session.conversationContext.activeTools.push(toolId);
      session.lastActivity = new Date();
      logger.debug(`Tool ${toolId} added to session ${sessionId}`);
    }

    return true;
  }

  /**
   * Removes an active tool from the session context
   */
  removeActiveTool(sessionId: string, toolId: string): boolean {
    const session = this.getSession(sessionId);
    
    if (!session || !session.conversationContext) {
      return false;
    }

    const index = session.conversationContext.activeTools.indexOf(toolId);
    if (index > -1) {
      session.conversationContext.activeTools.splice(index, 1);
      session.lastActivity = new Date();
      logger.debug(`Tool ${toolId} removed from session ${sessionId}`);
    }

    return true;
  }

  /**
   * Gets all sessions for a user
   */
  getUserSessions(userId: string): UserSession[] {
    const sessionIds = this.userSessions.get(userId);
    
    if (!sessionIds) {
      return [];
    }

    const sessions: UserSession[] = [];
    for (const sessionId of sessionIds) {
      const session = this.getSession(sessionId);
      if (session) {
        sessions.push(session);
      }
    }

    return sessions;
  }

  /**
   * Extends session expiration
   */
  extendSession(sessionId: string, additionalHours: number = 24): boolean {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      return false;
    }

    const newExpiration = new Date(session.expiresAt.getTime() + additionalHours * 60 * 60 * 1000);
    session.expiresAt = newExpiration;
    session.lastActivity = new Date();

    logger.info(`Session ${sessionId} extended until ${newExpiration.toISOString()}`);
    return true;
  }

  /**
   * Removes a specific session
   */
  removeSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      return false;
    }

    // Remove from user sessions tracking
    const userSessionIds = this.userSessions.get(session.userId);
    if (userSessionIds) {
      userSessionIds.delete(sessionId);
      if (userSessionIds.size === 0) {
        this.userSessions.delete(session.userId);
      }
    }

    // Remove the session
    this.sessions.delete(sessionId);
    
    logger.info(`Session removed: ${sessionId} for user ${session.userEmail}`);
    return true;
  }

  /**
   * Removes all sessions for a user
   */
  removeUserSessions(userId: string): number {
    const sessionIds = this.userSessions.get(userId);
    
    if (!sessionIds) {
      return 0;
    }

    let removedCount = 0;
    for (const sessionId of sessionIds) {
      if (this.sessions.delete(sessionId)) {
        removedCount++;
      }
    }

    this.userSessions.delete(userId);
    
    logger.info(`Removed ${removedCount} sessions for user ${userId}`);
    return removedCount;
  }

  /**
   * Gets session statistics
   */
  getSessionStats(): {
    totalSessions: number;
    activeUsers: number;
    averageSessionDuration: number;
    expiringSoon: number;
  } {
    const now = new Date();
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);
    
    let totalDuration = 0;
    let expiringSoon = 0;

    for (const session of this.sessions.values()) {
      // Calculate session duration
      const duration = session.lastActivity.getTime() - session.createdAt.getTime();
      totalDuration += duration;

      // Check if expiring soon
      if (session.expiresAt <= oneHourFromNow) {
        expiringSoon++;
      }
    }

    return {
      totalSessions: this.sessions.size,
      activeUsers: this.userSessions.size,
      averageSessionDuration: this.sessions.size > 0 ? totalDuration / this.sessions.size : 0,
      expiringSoon
    };
  }

  /**
   * Cleans up expired sessions
   */
  private cleanupExpiredSessions(): void {
    const now = new Date();
    let cleanedCount = 0;

    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.expiresAt < now) {
        this.removeSession(sessionId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      logger.info(`Cleaned up ${cleanedCount} expired sessions`);
    }
  }

  /**
   * Cleanup method for graceful shutdown
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.sessions.clear();
    this.userSessions.clear();
    logger.info('SessionService destroyed');
  }
}

// Export singleton instance
let _sessionServiceInstance: SessionService | null = null;
export const sessionService = {
  get instance(): SessionService {
    if (!_sessionServiceInstance) {
      _sessionServiceInstance = new SessionService();
    }
    return _sessionServiceInstance;
  }
};

export const createSessionService = () => new SessionService();