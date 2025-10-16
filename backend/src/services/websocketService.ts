import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-client';
import { logger } from '../utils/logger.js';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
  userEmail?: string;
}

interface SocketUser {
  userId: string;
  userRole: string;
  userEmail: string;
  socketId: string;
}

export class WebSocketService {
  private io: Server;
  private connectedUsers: Map<string, SocketUser> = new Map();
  private jwksClientInstance: jwksClient.JwksClient;

  constructor(io: Server) {
    this.io = io;
    this.jwksClientInstance = jwksClient({
      jwksUri: `https://${process.env.AUTH0_DOMAIN}/.well-known/jwks.json`,
      cache: true,
      cacheMaxAge: 86400000, // 24 hours
    });
    
    this.setupSocketAuthentication();
  }

  private setupSocketAuthentication() {
    this.io.use(async (socket: AuthenticatedSocket, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
          return next(new Error('Authentication token required'));
        }

        const decoded = await this.verifyToken(token);
        
        socket.userId = decoded.sub;
        socket.userRole = decoded['https://securebot.com/role'];
        socket.userEmail = decoded.email;
        
        logger.info(`WebSocket authenticated user: ${socket.userEmail} with role: ${socket.userRole}`);
        next();
      } catch (error) {
        logger.error('WebSocket authentication failed:', error);
        next(new Error('Authentication failed'));
      }
    });

    this.io.on('connection', (socket: AuthenticatedSocket) => {
      this.handleConnection(socket);
    });
  }

  private async verifyToken(token: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const decoded = jwt.decode(token, { complete: true });
      if (!decoded || !decoded.header.kid) {
        return reject(new Error('Invalid token'));
      }

      this.jwksClientInstance.getSigningKey(decoded.header.kid, (err, key) => {
        if (err) {
          return reject(err);
        }

        const signingKey = key?.getPublicKey();
        if (!signingKey) {
          return reject(new Error('Unable to get signing key'));
        }

        jwt.verify(token, signingKey, {
          audience: process.env.AUTH0_AUDIENCE,
          issuer: `https://${process.env.AUTH0_DOMAIN}/`,
          algorithms: ['RS256']
        }, (verifyErr, payload) => {
          if (verifyErr) {
            return reject(verifyErr);
          }
          resolve(payload);
        });
      });
    });
  }

  private handleConnection(socket: AuthenticatedSocket) {
    const { userId, userRole, userEmail } = socket;
    
    if (!userId || !userRole || !userEmail) {
      socket.disconnect();
      return;
    }

    // Store connected user
    this.connectedUsers.set(socket.id, {
      userId,
      userRole,
      userEmail,
      socketId: socket.id
    });

    // Join role-based rooms
    this.joinRoleBasedRooms(socket, userRole);

    logger.info(`User ${userEmail} connected to WebSocket with role ${userRole}`);

    // Handle disconnection
    socket.on('disconnect', () => {
      this.handleDisconnection(socket);
    });

    // Handle joining specific incident rooms
    socket.on('join_incident', (incidentId: string) => {
      this.joinIncidentRoom(socket, incidentId);
    });

    // Handle leaving incident rooms
    socket.on('leave_incident', (incidentId: string) => {
      this.leaveIncidentRoom(socket, incidentId);
    });

    // Handle real-time chat messages
    socket.on('chat_message', (data) => {
      this.handleChatMessage(socket, data);
    });

    // Send welcome message
    socket.emit('connected', {
      message: 'Connected to SecureBot real-time service',
      userId,
      userRole
    });
  }

  private joinRoleBasedRooms(socket: AuthenticatedSocket, userRole: string) {
    // Join general role room
    socket.join(`role:${userRole}`);
    
    // Join hierarchical rooms based on role permissions
    switch (userRole) {
      case 'security_admin':
        socket.join('role:security_admin');
        socket.join('role:incident_manager');
        socket.join('role:security_analyst');
        break;
      case 'incident_manager':
        socket.join('role:incident_manager');
        socket.join('role:security_analyst');
        break;
      case 'security_analyst':
        socket.join('role:security_analyst');
        break;
    }

    logger.info(`User ${socket.userEmail} joined role-based rooms for ${userRole}`);
  }

  private joinIncidentRoom(socket: AuthenticatedSocket, incidentId: string) {
    // TODO: Add authorization check to ensure user can access this incident
    socket.join(`incident:${incidentId}`);
    logger.info(`User ${socket.userEmail} joined incident room: ${incidentId}`);
    
    socket.emit('joined_incident', { incidentId });
  }

  private leaveIncidentRoom(socket: AuthenticatedSocket, incidentId: string) {
    socket.leave(`incident:${incidentId}`);
    logger.info(`User ${socket.userEmail} left incident room: ${incidentId}`);
    
    socket.emit('left_incident', { incidentId });
  }

  private handleChatMessage(socket: AuthenticatedSocket, data: any) {
    const { message, incidentId } = data;
    
    if (!message || !incidentId) {
      socket.emit('error', { message: 'Invalid chat message data' });
      return;
    }

    // Broadcast to incident room
    socket.to(`incident:${incidentId}`).emit('chat_message', {
      message,
      incidentId,
      userId: socket.userId,
      userEmail: socket.userEmail,
      userRole: socket.userRole,
      timestamp: new Date().toISOString()
    });

    logger.info(`Chat message from ${socket.userEmail} in incident ${incidentId}`);
  }

  private handleDisconnection(socket: AuthenticatedSocket) {
    this.connectedUsers.delete(socket.id);
    logger.info(`User ${socket.userEmail} disconnected from WebSocket`);
  }

  // Public methods for broadcasting notifications
  public broadcastToRole(role: string, event: string, data: any) {
    this.io.to(`role:${role}`).emit(event, data);
    logger.info(`Broadcasted ${event} to role: ${role}`);
  }

  public broadcastToIncident(incidentId: string, event: string, data: any) {
    this.io.to(`incident:${incidentId}`).emit(event, data);
    logger.info(`Broadcasted ${event} to incident: ${incidentId}`);
  }

  public broadcastToUser(userId: string, event: string, data: any) {
    // Find user's socket and send direct message
    for (const [socketId, user] of this.connectedUsers.entries()) {
      if (user.userId === userId) {
        this.io.to(socketId).emit(event, data);
        logger.info(`Sent ${event} to user: ${user.userEmail}`);
        break;
      }
    }
  }

  public broadcastIncidentUpdate(incidentId: string, updateData: any) {
    this.broadcastToIncident(incidentId, 'incident_updated', {
      incidentId,
      ...updateData,
      timestamp: new Date().toISOString()
    });
  }

  public broadcastCriticalAlert(alertData: any) {
    // Send to all security admins and incident managers
    this.broadcastToRole('security_admin', 'critical_alert', alertData);
    this.broadcastToRole('incident_manager', 'critical_alert', alertData);
  }

  public getConnectedUsers(): SocketUser[] {
    return Array.from(this.connectedUsers.values());
  }

  public getUsersByRole(role: string): SocketUser[] {
    return Array.from(this.connectedUsers.values()).filter(user => user.userRole === role);
  }
}