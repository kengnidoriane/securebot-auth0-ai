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
import { IncidentRepository } from '../repositories/IncidentRepository.js';
import { createMockAuthContext, createMockIncident, createMockPrismaClient } from './testUtils.js';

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

describe('IncidentRepository', () => {
  let incidentRepository: IncidentRepository;
  let mockPrisma: any;

  beforeEach(() => {
    incidentRepository = new IncidentRepository();
    mockPrisma = require('../utils/database.js').prisma;
    mockPrisma._clearMocks();
    vi.clearAllMocks();
  });

  describe('checkReadPermission', () => {
    it('should allow access to public incidents', () => {
      const incident = createMockIncident({ accessLevel: 'public' });
      const context = createMockAuthContext('user1', 'security_analyst');

      const hasPermission = (incidentRepository as any).checkReadPermission(incident, context);

      expect(hasPermission).toBe(true);
    });

    it('should allow security admins to read all incidents', () => {
      const incident = createMockIncident({ accessLevel: 'confidential' });
      const context = createMockAuthContext('admin', 'security_admin');

      const hasPermission = (incidentRepository as any).checkReadPermission(incident, context);

      expect(hasPermission).toBe(true);
    });

    it('should allow incident managers to read non-confidential incidents', () => {
      const incident = createMockIncident({ accessLevel: 'restricted' });
      const context = createMockAuthContext('manager', 'incident_manager');

      const hasPermission = (incidentRepository as any).checkReadPermission(incident, context);

      expect(hasPermission).toBe(true);
    });

    it('should deny incident managers access to confidential incidents', () => {
      const incident = createMockIncident({ accessLevel: 'confidential' });
      const context = createMockAuthContext('manager', 'incident_manager');

      const hasPermission = (incidentRepository as any).checkReadPermission(incident, context);

      expect(hasPermission).toBe(false);
    });

    it('should allow users to read incidents they created', () => {
      const incident = createMockIncident({ 
        accessLevel: 'restricted',
        createdBy: 'user1'
      });
      const context = createMockAuthContext('user1', 'security_analyst');

      const hasPermission = (incidentRepository as any).checkReadPermission(incident, context);

      expect(hasPermission).toBe(true);
    });

    it('should allow users to read incidents they are assigned to', () => {
      const incident = createMockIncident({ 
        accessLevel: 'restricted',
        assignedTo: ['user1', 'user2']
      });
      const context = createMockAuthContext('user1', 'security_analyst');

      const hasPermission = (incidentRepository as any).checkReadPermission(incident, context);

      expect(hasPermission).toBe(true);
    });
  });

  describe('findById', () => {
    it('should return incident when user has permission', async () => {
      const mockIncident = createMockIncident({ accessLevel: 'public' });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockIncident(mockIncident);

      const result = await incidentRepository.findById(mockIncident.id, context);

      expect(result).toEqual(mockIncident);
      expect(mockPrisma.incident.findUnique).toHaveBeenCalledWith({
        where: { id: mockIncident.id },
        include: {
          assignments: {
            include: {
              user: true
            }
          },
          tasks: true
        }
      });
    });

    it('should return null when user lacks permission', async () => {
      const mockIncident = createMockIncident({ 
        accessLevel: 'confidential',
        createdBy: 'other-user'
      });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockIncident(mockIncident);

      const result = await incidentRepository.findById(mockIncident.id, context);

      expect(result).toBeNull();
    });

    it('should return null when incident does not exist', async () => {
      const context = createMockAuthContext('user1', 'security_admin');

      const result = await incidentRepository.findById('non-existent-id', context);

      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create incident with appropriate access level for security admin', async () => {
      const incidentData = {
        title: 'Test Incident',
        description: 'Test description',
        severity: 'high',
        accessLevel: 'confidential'
      };
      const context = createMockAuthContext('admin', 'security_admin');

      const result = await incidentRepository.create(incidentData, context);

      expect(result.title).toBe(incidentData.title);
      expect(result.accessLevel).toBe('confidential');
      expect(result.createdBy).toBe(context.userId);
      expect(mockPrisma.incident.create).toHaveBeenCalled();
    });

    it('should limit access level for incident managers', async () => {
      const incidentData = {
        title: 'Test Incident',
        description: 'Test description',
        severity: 'medium',
        accessLevel: 'confidential' // Should be downgraded
      };
      const context = createMockAuthContext('manager', 'incident_manager');

      const result = await incidentRepository.create(incidentData, context);

      expect(result.accessLevel).toBe('restricted'); // Should be downgraded from confidential
    });

    it('should set public access level for security analysts', async () => {
      const incidentData = {
        title: 'Test Incident',
        description: 'Test description',
        severity: 'low',
        accessLevel: 'restricted' // Should be downgraded
      };
      const context = createMockAuthContext('analyst', 'security_analyst');

      const result = await incidentRepository.create(incidentData, context);

      expect(result.accessLevel).toBe('public'); // Should be downgraded to public
    });
  });

  describe('update', () => {
    it('should allow security admins to update any field', async () => {
      const mockIncident = createMockIncident();
      const context = createMockAuthContext('admin', 'security_admin');
      
      mockPrisma._addMockIncident(mockIncident);

      const updateData = {
        title: 'Updated Title',
        severity: 'critical',
        accessLevel: 'confidential'
      };

      const result = await incidentRepository.update(mockIncident.id, updateData, context);

      expect(result.title).toBe('Updated Title');
      expect(mockPrisma.incident.update).toHaveBeenCalled();
    });

    it('should restrict fields that incident managers can update', async () => {
      const mockIncident = createMockIncident({ 
        accessLevel: 'confidential',
        createdBy: 'other-user'
      });
      const context = createMockAuthContext('manager', 'incident_manager');
      
      mockPrisma._addMockIncident(mockIncident);

      const updateData = {
        title: 'Updated Title',
        accessLevel: 'restricted' // Should not be allowed for confidential incidents
      };

      await expect(incidentRepository.update(mockIncident.id, updateData, context))
        .rejects.toThrow('Insufficient permissions for write operation');
    });

    it('should allow users to update incidents they created', async () => {
      const mockIncident = createMockIncident({ 
        createdBy: 'user1',
        accessLevel: 'public'
      });
      const context = createMockAuthContext('user1', 'security_analyst');
      
      mockPrisma._addMockIncident(mockIncident);

      const updateData = {
        description: 'Updated description',
        status: 'investigating'
      };

      const result = await incidentRepository.update(mockIncident.id, updateData, context);

      expect(mockPrisma.incident.update).toHaveBeenCalled();
    });
  });

  describe('findBySeverity', () => {
    it('should return incidents filtered by severity and authorization', async () => {
      const incident1 = createMockIncident({ 
        id: 'inc1',
        severity: 'high',
        accessLevel: 'public'
      });
      const incident2 = createMockIncident({ 
        id: 'inc2',
        severity: 'high',
        accessLevel: 'confidential'
      });
      
      const context = createMockAuthContext('user1', 'security_analyst');

      mockPrisma._addMockIncident(incident1);
      mockPrisma._addMockIncident(incident2);

      const result = await incidentRepository.findBySeverity('high', context);

      // Should only return the public incident for security analyst
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('inc1');
    });
  });

  describe('findByAssignee', () => {
    it('should return incidents assigned to user with proper authorization', async () => {
      const incident1 = createMockIncident({ 
        id: 'inc1',
        assignedTo: ['user1'],
        accessLevel: 'restricted'
      });
      const incident2 = createMockIncident({ 
        id: 'inc2',
        assignedTo: ['user2'],
        accessLevel: 'public'
      });
      
      const context = createMockAuthContext('user1', 'security_analyst');

      mockPrisma._addMockIncident(incident1);
      mockPrisma._addMockIncident(incident2);

      const result = await incidentRepository.findByAssignee('user1', context);

      // Should return incident1 since user1 is assigned and has access
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('inc1');
    });
  });

  describe('delete', () => {
    it('should allow security admins to delete any incident', async () => {
      const mockIncident = createMockIncident();
      const context = createMockAuthContext('admin', 'security_admin');
      
      mockPrisma._addMockIncident(mockIncident);

      const result = await incidentRepository.delete(mockIncident.id, context);

      expect(result).toBe(true);
      expect(mockPrisma.incident.delete).toHaveBeenCalledWith({
        where: { id: mockIncident.id }
      });
    });

    it('should allow incident managers to delete non-confidential incidents they created', async () => {
      const mockIncident = createMockIncident({ 
        createdBy: 'manager1',
        accessLevel: 'restricted'
      });
      const context = createMockAuthContext('manager1', 'incident_manager');
      
      mockPrisma._addMockIncident(mockIncident);

      const result = await incidentRepository.delete(mockIncident.id, context);

      expect(result).toBe(true);
    });

    it('should deny deletion of confidential incidents by incident managers', async () => {
      const mockIncident = createMockIncident({ 
        createdBy: 'manager1',
        accessLevel: 'confidential'
      });
      const context = createMockAuthContext('manager1', 'incident_manager');
      
      mockPrisma._addMockIncident(mockIncident);

      await expect(incidentRepository.delete(mockIncident.id, context))
        .rejects.toThrow('Insufficient permissions for delete operation');
    });

    it('should return false when incident does not exist', async () => {
      const context = createMockAuthContext('admin', 'security_admin');

      const result = await incidentRepository.delete('non-existent-id', context);

      expect(result).toBe(false);
    });
  });
});