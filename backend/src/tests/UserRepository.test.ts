import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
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
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { it } from 'node:test';
import { describe } from 'node:test';
import { beforeEach } from 'node:test';
import { describe } from 'node:test';
import { UserRepository } from '../repositories/UserRepository.js';
import { createMockAuthContext, createMockUser, createMockPrismaClient } from './testUtils.js';

import { vi } from 'vitest';

// Mock the database utility
vi.mock('../utils/database.js');

// Mock the logger
vi.mock('../utils/logger.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}));

describe('UserRepository', () => {
  let userRepository: UserRepository;
  let mockPrisma: any;

  beforeEach(async () => {
    const { createMockPrismaClient } = await import('./testUtils.js');
    mockPrisma = createMockPrismaClient();
    
    // Mock the database module
    vi.mocked(await import('../utils/database.js')).prisma = mockPrisma;
    
    userRepository = new UserRepository();
    mockPrisma._clearMocks();
    vi.clearAllMocks();
  });

  describe('findById', () => {
    it('should return user when user has permission to read', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext(mockUser.id, 'security_admin');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.findById(mockUser.id, context);

      expect(result).toEqual(mockUser);
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: mockUser.id }
      });
    });

    it('should return null when user lacks permission to read', async () => {
      const mockUser = createMockUser({ id: 'other-user-id' });
      const context = createMockAuthContext('test-user-id', 'security_analyst');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.findById(mockUser.id, context);

      expect(result).toBeNull();
    });

    it('should allow users to read their own profile', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext(mockUser.id, 'security_analyst');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.findById(mockUser.id, context);

      expect(result).toEqual(mockUser);
    });

    it('should return null when user does not exist', async () => {
      const context = createMockAuthContext('test-user-id', 'security_admin');

      const result = await userRepository.findById('non-existent-id', context);

      expect(result).toBeNull();
    });
  });

  describe('findMany', () => {
    it('should return filtered users based on role permissions', async () => {
      const user1 = createMockUser({ id: 'user1', department: 'security' });
      const user2 = createMockUser({ id: 'user2', department: 'security' });
      const user3 = createMockUser({ id: 'user3', department: 'finance' });
      
      const context = createMockAuthContext('user1', 'incident_manager');

      mockPrisma._addMockUser({ ...user1, role: JSON.stringify(user1.role) });
      mockPrisma._addMockUser({ ...user2, role: JSON.stringify(user2.role) });
      mockPrisma._addMockUser({ ...user3, role: JSON.stringify(user3.role) });

      const result = await userRepository.findMany({}, context);

      expect(result).toHaveLength(2); // Should only return users from security department
      expect(result.map(u => u.id)).toContain('user1');
      expect(result.map(u => u.id)).toContain('user2');
    });

    it('should allow security admins to see all users', async () => {
      const user1 = createMockUser({ id: 'user1' });
      const user2 = createMockUser({ id: 'user2' });
      
      const context = createMockAuthContext('admin-user', 'security_admin');

      mockPrisma._addMockUser({ ...user1, role: JSON.stringify(user1.role) });
      mockPrisma._addMockUser({ ...user2, role: JSON.stringify(user2.role) });

      const result = await userRepository.findMany({}, context);

      expect(result).toHaveLength(2);
    });
  });

  describe('create', () => {
    it('should create user when user has admin permissions', async () => {
      const newUserData = {
        auth0Id: 'auth0|new-user',
        email: 'new@example.com',
        name: 'New User',
        role: 'security_analyst',
        department: 'security'
      };
      
      const context = createMockAuthContext('admin-user', 'security_admin');

      const result = await userRepository.create(newUserData, context);

      expect(result).toMatchObject({
        auth0Id: newUserData.auth0Id,
        email: newUserData.email,
        name: newUserData.name
      });
      expect(mockPrisma.user.create).toHaveBeenCalled();
    });

    it('should throw error when user lacks create permissions', async () => {
      const newUserData = {
        auth0Id: 'auth0|new-user',
        email: 'new@example.com',
        name: 'New User',
        role: 'security_analyst',
        department: 'security'
      };
      
      const context = createMockAuthContext('regular-user', 'security_analyst');

      await expect(userRepository.create(newUserData, context))
        .rejects.toThrow('Insufficient permissions for write operation');
    });
  });

  describe('update', () => {
    it('should allow users to update their own profile', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext(mockUser.id, 'security_analyst');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const updateData = { name: 'Updated Name' };
      const result = await userRepository.update(mockUser.id, updateData, context);

      expect(result.name).toBe('Updated Name');
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { name: 'Updated Name' }
      });
    });

    it('should allow admins to update any user', async () => {
      const mockUser = createMockUser({ id: 'other-user' });
      const context = createMockAuthContext('admin-user', 'security_admin');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const updateData = { name: 'Admin Updated Name', role: 'incident_manager' };
      const result = await userRepository.update(mockUser.id, updateData, context);

      expect(result.name).toBe('Admin Updated Name');
    });

    it('should restrict fields that regular users can update', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext(mockUser.id, 'security_analyst');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const updateData = { name: 'Updated Name', role: 'security_admin' }; // Try to escalate role
      await userRepository.update(mockUser.id, updateData, context);

      // Should only update allowed fields (name), not role
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { name: 'Updated Name' } // role should be filtered out
      });
    });

    it('should throw error when user not found', async () => {
      const context = createMockAuthContext('test-user', 'security_admin');

      await expect(userRepository.update('non-existent-id', { name: 'Test' }, context))
        .rejects.toThrow('User not found');
    });
  });

  describe('delete', () => {
    it('should allow admins to delete users', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext('admin-user', 'security_admin');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.delete(mockUser.id, context);

      expect(result).toBe(true);
      expect(mockPrisma.user.delete).toHaveBeenCalledWith({
        where: { id: mockUser.id }
      });
    });

    it('should deny delete for non-admin users', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext('regular-user', 'security_analyst');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      await expect(userRepository.delete(mockUser.id, context))
        .rejects.toThrow('Insufficient permissions for delete operation');
    });

    it('should return false when user not found', async () => {
      const context = createMockAuthContext('admin-user', 'security_admin');

      const result = await userRepository.delete('non-existent-id', context);

      expect(result).toBe(false);
    });
  });

  describe('findByAuth0Id', () => {
    it('should find user by Auth0 ID when authorized', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext(mockUser.id, 'security_admin');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.findByAuth0Id(mockUser.auth0Id, context);

      expect(result).toEqual(mockUser);
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { auth0Id: mockUser.auth0Id }
      });
    });

    it('should return null when unauthorized', async () => {
      const mockUser = createMockUser({ id: 'other-user' });
      const context = createMockAuthContext('test-user', 'security_analyst');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.findByAuth0Id(mockUser.auth0Id, context);

      expect(result).toBeNull();
    });
  });

  describe('findByEmail', () => {
    it('should find user by email when authorized', async () => {
      const mockUser = createMockUser();
      const context = createMockAuthContext(mockUser.id, 'security_admin');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.findByEmail(mockUser.email, context);

      expect(result).toEqual(mockUser);
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: mockUser.email }
      });
    });

    it('should return null when unauthorized', async () => {
      const mockUser = createMockUser({ id: 'other-user' });
      const context = createMockAuthContext('test-user', 'security_analyst');
      
      mockPrisma._addMockUser({
        ...mockUser,
        role: JSON.stringify(mockUser.role)
      });

      const result = await userRepository.findByEmail(mockUser.email, context);

      expect(result).toBeNull();
    });
  });
});