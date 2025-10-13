import { Incident, IncidentTask } from '../models/Incident.js';
import { BaseRepositoryImpl, AuthorizationContext } from './base/BaseRepository.js';
import { prisma } from '../utils/database.js';
import { logger } from '../utils/logger.js';

export class IncidentRepository extends BaseRepositoryImpl<Incident> {
  protected checkReadPermission(incident: Incident, context: AuthorizationContext): boolean {
    // Check access level permissions
    if (incident.accessLevel === 'public') {
      return true;
    }

    // Security admins can read all incidents
    if (context.userRole.role === 'security_admin') {
      return true;
    }

    // Incident managers can read restricted incidents
    if (context.userRole.role === 'incident_manager' && incident.accessLevel !== 'confidential') {
      return true;
    }

    // Users can read incidents they created or are assigned to
    if (incident.createdBy === context.userId || incident.assignedTo.includes(context.userId)) {
      return incident.accessLevel !== 'confidential' || context.userRole.role !== 'security_analyst';
    }

    return false;
  }

  protected checkWritePermission(incident: Incident | null, context: AuthorizationContext): boolean {
    // Security admins can create/update all incidents
    if (context.userRole.role === 'security_admin') {
      return true;
    }

    // Incident managers can create/update non-confidential incidents
    if (context.userRole.role === 'incident_manager') {
      return !incident || incident.accessLevel !== 'confidential';
    }

    // Users can update incidents they created (limited fields)
    if (incident && incident.createdBy === context.userId) {
      return true;
    }

    return false;
  }

  protected checkDeletePermission(incident: Incident, context: AuthorizationContext): boolean {
    // Only security admins can delete incidents
    if (context.userRole.role === 'security_admin') {
      return true;
    }

    // Incident managers can delete non-confidential incidents they created
    if (context.userRole.role === 'incident_manager' && 
        incident.createdBy === context.userId && 
        incident.accessLevel !== 'confidential') {
      return true;
    }

    return false;
  }

  async findById(id: string, context: AuthorizationContext): Promise<Incident | null> {
    try {
      const incident = await prisma.incident.findUnique({
        where: { id },
        include: {
          assignments: {
            include: {
              user: true
            }
          },
          tasks: true
        }
      });

      if (!incident) {
        return null;
      }

      const mappedIncident = this.mapPrismaToIncident(incident);
      
      if (!this.checkReadPermission(mappedIncident, context)) {
        logger.warn(`User ${context.userId} attempted to access incident ${id} without permission`);
        return null;
      }

      return mappedIncident;
    } catch (error) {
      logger.error(`Error finding incident by id ${id}:`, error);
      throw new Error(`Failed to find incident: ${error.message}`);
    }
  }

  async findMany(filters: any, context: AuthorizationContext): Promise<Incident[]> {
    try {
      const whereClause = this.buildWhereClause(filters, context);
      
      const incidents = await prisma.incident.findMany({
        where: whereClause,
        include: {
          assignments: {
            include: {
              user: true
            }
          },
          tasks: true
        },
        orderBy: [
          { severity: 'desc' },
          { createdAt: 'desc' }
        ]
      });

      const mappedIncidents = incidents.map(incident => this.mapPrismaToIncident(incident));
      return this.filterByAuthorization(mappedIncidents, context);
    } catch (error) {
      logger.error('Error finding incidents:', error);
      throw new Error(`Failed to find incidents: ${error.message}`);
    }
  }

  async create(data: Partial<Incident>, context: AuthorizationContext): Promise<Incident> {
    try {
      this.validateWriteAccess(null, context);

      // Set default access level based on user role
      const accessLevel = this.determineAccessLevel(data.accessLevel, context);

      const incident = await prisma.incident.create({
        data: {
          title: data.title!,
          description: data.description!,
          severity: data.severity!,
          status: data.status || 'open',
          accessLevel,
          createdBy: context.userId,
          createdAt: data.createdAt || new Date(),
          updatedAt: new Date()
        },
        include: {
          assignments: {
            include: {
              user: true
            }
          },
          tasks: true
        }
      });

      // Create assignments if provided
      if (data.assignedTo && data.assignedTo.length > 0) {
        await this.updateAssignments(incident.id, data.assignedTo, context);
      }

      logger.info(`Incident created: ${incident.id} by ${context.userId}`);
      return this.mapPrismaToIncident(incident);
    } catch (error) {
      logger.error('Error creating incident:', error);
      throw new Error(`Failed to create incident: ${error.message}`);
    }
  }

  async update(id: string, data: Partial<Incident>, context: AuthorizationContext): Promise<Incident> {
    try {
      const existingIncident = await prisma.incident.findUnique({
        where: { id },
        include: {
          assignments: {
            include: {
              user: true
            }
          }
        }
      });

      if (!existingIncident) {
        throw new Error('Incident not found');
      }

      const mappedExistingIncident = this.mapPrismaToIncident(existingIncident);
      this.validateWriteAccess(mappedExistingIncident, context);

      // Filter allowed fields based on user role
      const allowedFields = this.getAllowedUpdateFields(context, mappedExistingIncident);
      const filteredData = this.filterUpdateData(data, allowedFields);

      const updatedIncident = await prisma.incident.update({
        where: { id },
        data: {
          ...filteredData,
          updatedAt: new Date()
        },
        include: {
          assignments: {
            include: {
              user: true
            }
          },
          tasks: true
        }
      });

      // Update assignments if provided
      if (data.assignedTo !== undefined) {
        await this.updateAssignments(id, data.assignedTo, context);
      }

      logger.info(`Incident updated: ${id} by ${context.userId}`);
      return this.mapPrismaToIncident(updatedIncident);
    } catch (error) {
      logger.error(`Error updating incident ${id}:`, error);
      throw new Error(`Failed to update incident: ${error.message}`);
    }
  }

  async delete(id: string, context: AuthorizationContext): Promise<boolean> {
    try {
      const existingIncident = await prisma.incident.findUnique({
        where: { id },
        include: {
          assignments: true
        }
      });

      if (!existingIncident) {
        return false;
      }

      const mappedIncident = this.mapPrismaToIncident(existingIncident);
      this.validateDeleteAccess(mappedIncident, context);

      await prisma.incident.delete({ where: { id } });
      
      logger.info(`Incident deleted: ${id} by ${context.userId}`);
      return true;
    } catch (error) {
      logger.error(`Error deleting incident ${id}:`, error);
      throw new Error(`Failed to delete incident: ${error.message}`);
    }
  }

  async findByAssignee(userId: string, context: AuthorizationContext): Promise<Incident[]> {
    try {
      const incidents = await prisma.incident.findMany({
        where: {
          assignments: {
            some: {
              userId: userId
            }
          }
        },
        include: {
          assignments: {
            include: {
              user: true
            }
          },
          tasks: true
        },
        orderBy: [
          { severity: 'desc' },
          { createdAt: 'desc' }
        ]
      });

      const mappedIncidents = incidents.map(incident => this.mapPrismaToIncident(incident));
      return this.filterByAuthorization(mappedIncidents, context);
    } catch (error) {
      logger.error(`Error finding incidents for assignee ${userId}:`, error);
      throw new Error(`Failed to find incidents: ${error.message}`);
    }
  }

  async findBySeverity(severity: string, context: AuthorizationContext): Promise<Incident[]> {
    try {
      const whereClause = this.buildWhereClause({ severity }, context);
      
      const incidents = await prisma.incident.findMany({
        where: whereClause,
        include: {
          assignments: {
            include: {
              user: true
            }
          },
          tasks: true
        },
        orderBy: { createdAt: 'desc' }
      });

      const mappedIncidents = incidents.map(incident => this.mapPrismaToIncident(incident));
      return this.filterByAuthorization(mappedIncidents, context);
    } catch (error) {
      logger.error(`Error finding incidents by severity ${severity}:`, error);
      throw new Error(`Failed to find incidents: ${error.message}`);
    }
  }

  private buildWhereClause(filters: any, context: AuthorizationContext): any {
    const where: any = {};

    // Apply role-based access level filtering
    if (context.userRole.role === 'security_analyst') {
      where.OR = [
        { accessLevel: 'public' },
        { accessLevel: 'restricted' },
        { createdBy: context.userId },
        { assignments: { some: { userId: context.userId } } }
      ];
    } else if (context.userRole.role === 'incident_manager') {
      where.OR = [
        { accessLevel: { not: 'confidential' } },
        { createdBy: context.userId },
        { assignments: { some: { userId: context.userId } } }
      ];
    }
    // Security admins can see all incidents (no additional filtering)

    // Apply additional filters
    if (filters.severity) {
      where.severity = filters.severity;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.accessLevel) {
      where.accessLevel = filters.accessLevel;
    }
    if (filters.createdBy) {
      where.createdBy = filters.createdBy;
    }
    if (filters.title) {
      where.title = { contains: filters.title, mode: 'insensitive' };
    }

    return where;
  }

  private determineAccessLevel(requestedLevel: string | undefined, context: AuthorizationContext): string {
    if (context.userRole.role === 'security_admin') {
      return requestedLevel || 'restricted';
    }

    if (context.userRole.role === 'incident_manager') {
      // Managers cannot create confidential incidents
      if (requestedLevel === 'confidential') {
        return 'restricted';
      }
      return requestedLevel || 'restricted';
    }

    // Analysts can only create public incidents
    return 'public';
  }

  private getAllowedUpdateFields(context: AuthorizationContext, incident: Incident): string[] {
    if (context.userRole.role === 'security_admin') {
      return ['title', 'description', 'severity', 'status', 'accessLevel'];
    }

    if (context.userRole.role === 'incident_manager') {
      const fields = ['title', 'description', 'severity', 'status'];
      // Managers can't change access level to confidential
      if (incident.accessLevel !== 'confidential') {
        fields.push('accessLevel');
      }
      return fields;
    }

    // Analysts can only update basic fields of incidents they created
    if (incident.createdBy === context.userId) {
      return ['description', 'status'];
    }

    return [];
  }

  private filterUpdateData(data: Partial<Incident>, allowedFields: string[]): any {
    const filtered: any = {};
    
    allowedFields.forEach(field => {
      if (data[field as keyof Incident] !== undefined) {
        filtered[field] = data[field as keyof Incident];
      }
    });

    return filtered;
  }

  private async updateAssignments(incidentId: string, assignedUserIds: string[], context: AuthorizationContext): Promise<void> {
    try {
      // Remove existing assignments
      await prisma.incidentAssignment.deleteMany({
        where: { incidentId }
      });

      // Create new assignments
      if (assignedUserIds.length > 0) {
        await prisma.incidentAssignment.createMany({
          data: assignedUserIds.map(userId => ({
            incidentId,
            userId,
            assignedAt: new Date()
          }))
        });
      }
    } catch (error) {
      logger.error(`Error updating assignments for incident ${incidentId}:`, error);
      throw new Error(`Failed to update assignments: ${error.message}`);
    }
  }

  private mapPrismaToIncident(prismaIncident: any): Incident {
    return {
      id: prismaIncident.id,
      title: prismaIncident.title,
      description: prismaIncident.description,
      severity: prismaIncident.severity,
      status: prismaIncident.status,
      accessLevel: prismaIncident.accessLevel,
      assignedTo: prismaIncident.assignments?.map((a: any) => a.userId) || [],
      createdBy: prismaIncident.createdBy,
      createdAt: prismaIncident.createdAt,
      updatedAt: prismaIncident.updatedAt
    };
  }
}