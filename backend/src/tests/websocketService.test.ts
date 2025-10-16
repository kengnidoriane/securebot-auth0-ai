import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Server } from 'socket.io';
import { createServer } from 'http';
import { WebSocketService } from '../services/websocketService.js';

// Mock dependencies
vi.mock('jsonwebtoken');
vi.mock('jwks-client');
vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe('WebSocketService', () => {
  let httpServer: any;
  let io: Server;
  let websocketService: WebSocketService;

  beforeEach(() => {
    httpServer = createServer();
    io = new Server(httpServer);
    websocketService = new WebSocketService(io);
  });

  afterEach(() => {
    io.close();
    httpServer.close();
  });

  describe('initialization', () => {
    it('should initialize with Socket.IO server', () => {
      expect(websocketService).toBeDefined();
      expect(websocketService.getConnectedUsers()).toEqual([]);
    });
  });

  describe('broadcasting methods', () => {
    it('should have broadcast methods', () => {
      expect(typeof websocketService.broadcastToRole).toBe('function');
      expect(typeof websocketService.broadcastToIncident).toBe('function');
      expect(typeof websocketService.broadcastToUser).toBe('function');
      expect(typeof websocketService.broadcastIncidentUpdate).toBe('function');
      expect(typeof websocketService.broadcastCriticalAlert).toBe('function');
    });

    it('should broadcast to role', () => {
      const toSpy = vi.fn().mockReturnValue({ emit: vi.fn() });
      io.to = toSpy;

      websocketService.broadcastToRole('security_admin', 'test_event', { data: 'test' });

      expect(toSpy).toHaveBeenCalledWith('role:security_admin');
    });

    it('should broadcast to incident', () => {
      const toSpy = vi.fn().mockReturnValue({ emit: vi.fn() });
      io.to = toSpy;

      websocketService.broadcastToIncident('incident-123', 'incident_update', { data: 'test' });

      expect(toSpy).toHaveBeenCalledWith('incident:incident-123');
    });

    it('should broadcast critical alert to admins and managers', () => {
      const toSpy = vi.fn().mockReturnValue({ emit: vi.fn() });
      io.to = toSpy;

      websocketService.broadcastCriticalAlert({ alert: 'critical' });

      expect(toSpy).toHaveBeenCalledWith('role:security_admin');
      expect(toSpy).toHaveBeenCalledWith('role:incident_manager');
    });
  });

  describe('user management', () => {
    it('should get users by role', () => {
      const users = websocketService.getUsersByRole('security_admin');
      expect(Array.isArray(users)).toBe(true);
    });

    it('should get connected users', () => {
      const users = websocketService.getConnectedUsers();
      expect(Array.isArray(users)).toBe(true);
    });
  });
});