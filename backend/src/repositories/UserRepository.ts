import { User } from '../models/User.js';
import { BaseRepositoryImpl, AuthorizationContext } from './base/BaseRepository.js';
import { prisma } from '../utils/database.js';
import { logger } from '../utils/logger.js';

export class UserRepository extends BaseRepositoryImpl<User> {
  protected checkReadPermission(user: User, context: AuthorizationContext): boolean {
    // Users can read their own profile
    if (user.id === context.userId) {
      return true;
    }

    // Security admins can read all users
    if (context.userRole.role === 'security_admin') {
      return true;
    }

    // Incident managers can read users in their department
    if (context.userRole.role === 'incident_manager' && user.department === this.getUserDepartment(context.userId)) {
      return true;
    }

    return false;
  }

  protected checkWritePermission(user: User | null, context: AuthorizationContext): boolean {
    // Users can update their own profile (limited fields)
    if (user && user.id === context.userId) {
      return true;
    }

    // Only security admins can create/update other users
    return context.userRole.role === 'security_admin';
  }

  protected checkDeletePermission(user: User, context: AuthorizationContext): boolean {
    // Only security admins can delete users
    return context.userRole.role === 'security_admin';
  }

  async findById(id: string, context: AuthorizationContext): Promise<User | null> {
    try {
      const user = await prisma.user.findUnique({
        where: { id }
      });

      if (!user) {
        return null;
      }

      const mappedUser = this.mapPrismaToUser(user);
      
      if (!this.checkReadPermission(mappedUser, context)) {
        logger.warn(`User ${context.userId} attempted to access user ${id} without permission`);
        return null;
      }

      return mappedUser;
    } catch (error) {
      logger.error(`Error finding user by id ${id}:`, error);
      throw new Error(`Failed to find user: ${error.message}`);
    }
  }

  async findMany(filters: any, context: AuthorizationContext): Promise<User[]> {
    try {
      const whereClause = this.buildWhereClause(filters, context);
      
      const users = await prisma.user.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' }
      });

      const mappedUsers = users.map(user => this.mapPrismaToUser(user));
      return this.filterByAuthorization(mappedUsers, context);
    } catch (error) {
      logger.error('Error finding users:', error);
      throw new Error(`Failed to find users: ${error.message}`);
    }
  }

  async create(data: Partial<User>, context: AuthorizationContext): Promise<User> {
    try {
      this.validateWriteAccess(null, context);

      const user = await prisma.user.create({
        data: {
          auth0Id: data.auth0Id!,
          email: data.email!,
          name: data.name!,
          role: data.role!,
          department: data.department!,
          createdAt: data.createdAt || new Date(),
          lastLogin: data.lastLogin || new Date()
        }
      });

      logger.info(`User created: ${user.id} by ${context.userId}`);
      return this.mapPrismaToUser(user);
    } catch (error) {
      logger.error('Error creating user:', error);
      throw new Error(`Failed to create user: ${error.message}`);
    }
  }

  async update(id: string, data: Partial<User>, context: AuthorizationContext): Promise<User> {
    try {
      const existingUser = await prisma.user.findUnique({ where: { id } });
      if (!existingUser) {
        throw new Error('User not found');
      }

      const mappedExistingUser = this.mapPrismaToUser(existingUser);
      this.validateWriteAccess(mappedExistingUser, context);

      // Restrict fields that can be updated based on user role
      const allowedFields = this.getAllowedUpdateFields(context, mappedExistingUser);
      const filteredData = this.filterUpdateData(data, allowedFields);

      const updatedUser = await prisma.user.update({
        where: { id },
        data: filteredData
      });

      logger.info(`User updated: ${id} by ${context.userId}`);
      return this.mapPrismaToUser(updatedUser);
    } catch (error) {
      logger.error(`Error updating user ${id}:`, error);
      throw new Error(`Failed to update user: ${error.message}`);
    }
  }

  async delete(id: string, context: AuthorizationContext): Promise<boolean> {
    try {
      const existingUser = await prisma.user.findUnique({ where: { id } });
      if (!existingUser) {
        return false;
      }

      const mappedUser = this.mapPrismaToUser(existingUser);
      this.validateDeleteAccess(mappedUser, context);

      await prisma.user.delete({ where: { id } });
      
      logger.info(`User deleted: ${id} by ${context.userId}`);
      return true;
    } catch (error) {
      logger.error(`Error deleting user ${id}:`, error);
      throw new Error(`Failed to delete user: ${error.message}`);
    }
  }

  async findByAuth0Id(auth0Id: string, context: AuthorizationContext): Promise<User | null> {
    try {
      const user = await prisma.user.findUnique({
        where: { auth0Id }
      });

      if (!user) {
        return null;
      }

      const mappedUser = this.mapPrismaToUser(user);
      
      if (!this.checkReadPermission(mappedUser, context)) {
        logger.warn(`User ${context.userId} attempted to access user with auth0Id ${auth0Id} without permission`);
        return null;
      }

      return mappedUser;
    } catch (error) {
      logger.error(`Error finding user by auth0Id ${auth0Id}:`, error);
      throw new Error(`Failed to find user: ${error.message}`);
    }
  }

  async findByEmail(email: string, context: AuthorizationContext): Promise<User | null> {
    try {
      const user = await prisma.user.findUnique({
        where: { email }
      });

      if (!user) {
        return null;
      }

      const mappedUser = this.mapPrismaToUser(user);
      
      if (!this.checkReadPermission(mappedUser, context)) {
        logger.warn(`User ${context.userId} attempted to access user with email ${email} without permission`);
        return null;
      }

      return mappedUser;
    } catch (error) {
      logger.error(`Error finding user by email ${email}:`, error);
      throw new Error(`Failed to find user: ${error.message}`);
    }
  }

  private buildWhereClause(filters: any, context: AuthorizationContext): any {
    const where: any = {};

    // Apply role-based filtering
    if (context.userRole.role === 'security_analyst') {
      // Analysts can only see users in their department
      where.department = this.getUserDepartment(context.userId);
    } else if (context.userRole.role === 'incident_manager') {
      // Managers can see users in their department
      where.department = this.getUserDepartment(context.userId);
    }
    // Security admins can see all users (no additional filtering)

    // Apply additional filters
    if (filters.department) {
      where.department = filters.department;
    }
    if (filters.role) {
      where.role = filters.role;
    }
    if (filters.email) {
      where.email = { contains: filters.email, mode: 'insensitive' };
    }
    if (filters.name) {
      where.name = { contains: filters.name, mode: 'insensitive' };
    }

    return where;
  }

  private getAllowedUpdateFields(context: AuthorizationContext, targetUser: User): string[] {
    if (context.userRole.role === 'security_admin') {
      return ['name', 'email', 'role', 'department', 'lastLogin'];
    }

    // Users can only update their own limited fields
    if (targetUser.id === context.userId) {
      return ['name', 'lastLogin'];
    }

    return [];
  }

  private filterUpdateData(data: Partial<User>, allowedFields: string[]): any {
    const filtered: any = {};
    
    allowedFields.forEach(field => {
      if (data[field as keyof User] !== undefined) {
        filtered[field] = data[field as keyof User];
      }
    });

    return filtered;
  }

  private getUserDepartment(userId: string): string {
    // This would typically be cached or retrieved from the user context
    // For now, we'll implement a simple lookup
    // In a real implementation, this should be optimized
    return 'security'; // Default department
  }

  private mapPrismaToUser(prismaUser: any): User {
    return {
      id: prismaUser.id,
      auth0Id: prismaUser.auth0Id,
      email: prismaUser.email,
      name: prismaUser.name,
      role: JSON.parse(prismaUser.role), // Assuming role is stored as JSON string
      department: prismaUser.department,
      createdAt: prismaUser.createdAt,
      lastLogin: prismaUser.lastLogin
    };
  }
}