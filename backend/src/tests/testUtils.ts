import { vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { AuthorizationContext } from '../repositories/base/BaseRepository.js';
import { UserRole } from '../services/auth0Service.js';

export const createMockAuthContext = (
  userId: string = 'test-user-id',
  role: 'security_analyst' | 'incident_manager' | 'security_admin' = 'security_analyst',
  permissions: string[] = []
): AuthorizationContext => {
  const userRole: UserRole = {
    role,
    permissions: {
      tools: [
        {
          toolId: 'siem',
          actions: ['read', 'query'],
          restrictions: {}
        }
      ],
      knowledge: [
        {
          classification: 'public',
          categories: ['*']
        },
        {
          classification: 'internal',
          categories: ['security', 'incidents']
        }
      ],
      incidents: [
        {
          level: 'read',
          severityLevels: ['low', 'medium', 'high', 'critical']
        }
      ]
    }
  };

  // Adjust permissions based on role
  if (role === 'incident_manager') {
    userRole.permissions.incidents.push({
      level: 'write',
      severityLevels: ['low', 'medium', 'high', 'critical']
    });
    userRole.permissions.knowledge.push({
      classification: 'confidential',
      categories: ['security', 'incidents']
    });
  }

  if (role === 'security_admin') {
    userRole.permissions.incidents.push(
      {
        level: 'write',
        severityLevels: ['low', 'medium', 'high', 'critical']
      },
      {
        level: 'admin',
        severityLevels: ['low', 'medium', 'high', 'critical']
      }
    );
    userRole.permissions.knowledge.push(
      {
        classification: 'confidential',
        categories: ['*']
      },
      {
        classification: 'restricted',
        categories: ['*']
      }
    );
  }

  return {
    userId,
    userRole,
    permissions: permissions.length > 0 ? permissions : ['read', 'write']
  };
};

export const createMockUser = (overrides: any = {}) => ({
  id: 'test-user-id',
  auth0Id: 'auth0|test-user',
  email: 'test@example.com',
  name: 'Test User',
  role: createMockAuthContext().userRole,
  department: 'security',
  createdAt: new Date(),
  lastLogin: new Date(),
  ...overrides
});

export const createMockIncident = (overrides: any = {}) => ({
  id: 'test-incident-id',
  title: 'Test Incident',
  description: 'Test incident description',
  severity: 'medium',
  status: 'open',
  accessLevel: 'public',
  assignedTo: [],
  createdBy: 'test-user-id',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides
});

export const createMockDocument = (overrides: any = {}) => ({
  id: 'test-document-id',
  filename: 'test-document.pdf',
  contentType: 'application/pdf',
  size: 1024,
  uploadedBy: 'test-user-id',
  uploadedAt: new Date(),
  classification: 'public' as const,
  tags: ['test'],
  accessControlList: ['test-user-id'],
  ...overrides
});

// JWT token generation for testing
export const generateMockJWT = (payload: any): string => {
  const secret = process.env.JWT_SECRET || 'test-secret';
  return jwt.sign(payload, secret, { expiresIn: '1h' });
};

// Test user creation
export const createTestUser = async (overrides: any = {}) => {
  const user = createMockUser(overrides);
  // In a real test, this would create the user in the test database
  return user;
};

// Test data cleanup
export const cleanupTestData = async () => {
  // In a real test, this would clean up the test database
  // For now, we'll just clear any in-memory mocks
  vi.clearAllMocks();
};

// Mock Prisma client for testing

export const createMockPrismaClient = () => {
  const mockUsers = new Map();
  const mockIncidents = new Map();
  const mockDocuments = new Map();
  const mockAssignments = new Map();

  return {
    user: {
      findUnique: vi.fn().mockImplementation(({ where }) => {
        if (where.id) return mockUsers.get(where.id);
        if (where.auth0Id) return Array.from(mockUsers.values()).find((u: any) => u.auth0Id === where.auth0Id);
        if (where.email) return Array.from(mockUsers.values()).find((u: any) => u.email === where.email);
        return null;
      }),
      findMany: vi.fn().mockImplementation(() => Array.from(mockUsers.values())),
      create: vi.fn().mockImplementation(({ data }) => {
        const user = { id: `user-${Date.now()}`, ...data };
        mockUsers.set(user.id, user);
        return user;
      }),
      update: vi.fn().mockImplementation(({ where, data }) => {
        const user = mockUsers.get(where.id);
        if (user) {
          const updated = { ...user, ...data };
          mockUsers.set(where.id, updated);
          return updated;
        }
        throw new Error('User not found');
      }),
      delete: vi.fn().mockImplementation(({ where }) => {
        const deleted = mockUsers.delete(where.id);
        if (!deleted) throw new Error('User not found');
        return { id: where.id };
      })
    },
    incident: {
      findUnique: vi.fn().mockImplementation(({ where, include }) => {
        const incident = mockIncidents.get(where.id);
        if (incident && include) {
          return {
            ...incident,
            assignments: include.assignments ? [] : undefined,
            tasks: include.tasks ? [] : undefined
          };
        }
        return incident;
      }),
      findMany: vi.fn().mockImplementation(({ include }) => {
        const incidents = Array.from(mockIncidents.values());
        if (include) {
          return incidents.map(incident => ({
            ...incident,
            assignments: include.assignments ? [] : undefined,
            tasks: include.tasks ? [] : undefined
          }));
        }
        return incidents;
      }),
      create: vi.fn().mockImplementation(({ data, include }) => {
        const incident = { id: `incident-${Date.now()}`, ...data };
        mockIncidents.set(incident.id, incident);
        if (include) {
          return {
            ...incident,
            assignments: include.assignments ? [] : undefined,
            tasks: include.tasks ? [] : undefined
          };
        }
        return incident;
      }),
      update: vi.fn().mockImplementation(({ where, data, include }) => {
        const incident = mockIncidents.get(where.id);
        if (incident) {
          const updated = { ...incident, ...data };
          mockIncidents.set(where.id, updated);
          if (include) {
            return {
              ...updated,
              assignments: include.assignments ? [] : undefined,
              tasks: include.tasks ? [] : undefined
            };
          }
          return updated;
        }
        throw new Error('Incident not found');
      }),
      delete: vi.fn().mockImplementation(({ where }) => {
        const deleted = mockIncidents.delete(where.id);
        if (!deleted) throw new Error('Incident not found');
        return { id: where.id };
      })
    },
    document: {
      findUnique: vi.fn().mockImplementation(({ where }) => mockDocuments.get(where.id)),
      findMany: vi.fn().mockImplementation(() => Array.from(mockDocuments.values())),
      create: vi.fn().mockImplementation(({ data }) => {
        const document = { id: `document-${Date.now()}`, ...data };
        mockDocuments.set(document.id, document);
        return document;
      }),
      update: vi.fn().mockImplementation(({ where, data }) => {
        const document = mockDocuments.get(where.id);
        if (document) {
          const updated = { ...document, ...data };
          mockDocuments.set(where.id, updated);
          return updated;
        }
        throw new Error('Document not found');
      }),
      delete: vi.fn().mockImplementation(({ where }) => {
        const deleted = mockDocuments.delete(where.id);
        if (!deleted) throw new Error('Document not found');
        return { id: where.id };
      })
    },
    incidentAssignment: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 })
    },
    // Helper methods for testing
    _addMockUser: (user: any) => mockUsers.set(user.id, user),
    _addMockIncident: (incident: any) => mockIncidents.set(incident.id, incident),
    _addMockDocument: (document: any) => mockDocuments.set(document.id, document),
    _clearMocks: () => {
      mockUsers.clear();
      mockIncidents.clear();
      mockDocuments.clear();
      mockAssignments.clear();
    }
  };
};