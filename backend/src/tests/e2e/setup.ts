import { beforeAll, afterAll, beforeEach } from 'vitest';
import { cleanupTestData } from '../testUtils';

// Mock Prisma client for testing
function mockPrismaClient() {
  const mockData = {
    incidents: new Map(),
    documents: new Map(),
    users: new Map(),
    auditLogs: new Map()
  };

  const mockPrisma = {
    incident: {
      create: async (params: any) => {
        const incident = {
          id: `incident-${Date.now()}`,
          ...params.data,
          createdAt: new Date(),
          updatedAt: new Date()
        };
        mockData.incidents.set(incident.id, incident);
        return incident;
      },
      findUnique: async (params: any) => {
        return mockData.incidents.get(params.where.id) || null;
      },
      findMany: async (params: any) => {
        return Array.from(mockData.incidents.values());
      },
      update: async (params: any) => {
        const existing = mockData.incidents.get(params.where.id);
        if (existing) {
          const updated = { ...existing, ...params.data, updatedAt: new Date() };
          mockData.incidents.set(params.where.id, updated);
          return updated;
        }
        throw new Error('Incident not found');
      }
    },
    document: {
      create: async (params: any) => {
        const document = {
          id: `document-${Date.now()}`,
          ...params.data,
          uploadedAt: new Date()
        };
        mockData.documents.set(document.id, document);
        return document;
      },
      findUnique: async (params: any) => {
        return mockData.documents.get(params.where.id) || null;
      },
      findMany: async (params: any) => {
        return Array.from(mockData.documents.values());
      }
    },
    user: {
      create: async (params: any) => {
        const user = {
          id: `user-${Date.now()}`,
          ...params.data,
          createdAt: new Date(),
          lastLogin: new Date()
        };
        mockData.users.set(user.id, user);
        return user;
      },
      findUnique: async (params: any) => {
        if (params.where.id) return mockData.users.get(params.where.id) || null;
        if (params.where.auth0Id) {
          return Array.from(mockData.users.values()).find((u: any) => u.auth0Id === params.where.auth0Id) || null;
        }
        return null;
      }
    },
    auditLog: {
      create: async (params: any) => {
        const log = {
          id: `audit-${Date.now()}`,
          ...params.data,
          timestamp: new Date()
        };
        mockData.auditLogs.set(log.id, log);
        return log;
      },
      findMany: async (params: any) => {
        return Array.from(mockData.auditLogs.values());
      }
    },
    $disconnect: async () => {}
  };

  // Replace the global prisma client
  global.mockPrisma = mockPrisma;
  return mockPrisma;
}

// Initialize test environment immediately
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key';
process.env.AUTH0_DOMAIN = 'test.auth0.com';
process.env.AUTH0_AUDIENCE = 'test-audience';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/securebot_test';
process.env.SKIP_WEBSOCKET_INIT = 'true'; // Skip WebSocket initialization in tests

// Initialize mock services immediately
mockPrismaClient();

// Global test setup
beforeAll(async () => {
  // Initialize test database
  console.log('Setting up test environment...');
  
  // Mock external services
  mockExternalServices();
});

// Clean up before each test
beforeEach(async () => {
  await cleanupTestData();
});

// Global test cleanup
afterAll(async () => {
  console.log('Cleaning up test environment...');
  
  // Close database connections
  // Clean up any remaining test data
  // Reset environment
});

// Mock external services for testing
function mockExternalServices() {
  // Mock Auth0 Token Vault
  global.mockTokenVault = {
    getToken: async (toolId: string, userId: string) => {
      return {
        access_token: `mock-token-${toolId}-${userId}`,
        token_type: 'Bearer',
        expires_in: 3600
      };
    }
  };

  // Mock SIEM API
  global.mockSIEM = {
    query: async (query: string) => {
      return {
        results: [
          {
            timestamp: new Date().toISOString(),
            event_type: 'failed_login',
            source_ip: '192.168.1.100',
            user: 'test_user',
            details: 'Mock SIEM alert'
          }
        ],
        total: 1
      };
    }
  };

  // Mock Ticketing System
  global.mockTicketing = {
    createTicket: async (title: string, description: string) => {
      return {
        id: `TICKET-${Date.now()}`,
        title,
        description,
        status: 'open',
        created_at: new Date().toISOString()
      };
    }
  };

  // Mock Threat Intelligence API
  global.mockThreatIntel = {
    lookupIP: async (ip: string) => {
      return {
        ip,
        reputation: 'malicious',
        categories: ['botnet', 'malware'],
        confidence: 0.85,
        last_seen: new Date().toISOString()
      };
    }
  };

  // Mock Email Service
  global.mockEmailService = {
    sendEmail: async (to: string[], subject: string, body: string) => {
      return {
        messageId: `mock-email-${Date.now()}`,
        sent: true,
        recipients: to
      };
    }
  };

  // Mock Vector Database (Pinecone)
  global.mockVectorDB = {
    query: async (vector: number[], filter: any) => {
      return {
        matches: [
          {
            id: 'doc-1',
            score: 0.95,
            metadata: {
              content: 'Mock knowledge base content',
              classification: 'internal',
              source: 'security_policy'
            }
          }
        ]
      };
    },
    upsert: async (vectors: any[]) => {
      return { upsertedCount: vectors.length };
    }
  };

  // Mock OpenAI API
  global.mockOpenAI = {
    chat: {
      completions: {
        create: async (params: any) => {
          return {
            choices: [{
              message: {
                content: `Mock AI response to: ${params.messages[params.messages.length - 1].content}`,
                role: 'assistant'
              },
              finish_reason: 'stop'
            }],
            usage: {
              prompt_tokens: 100,
              completion_tokens: 50,
              total_tokens: 150
            }
          };
        }
      }
    },
    embeddings: {
      create: async (params: any) => {
        return {
          data: [{
            embedding: Array.from({ length: 1536 }, () => Math.random()),
            index: 0
          }]
        };
      }
    }
  };

  console.log('Mock services initialized for testing');
}

// Test utilities for E2E tests
export const testUtils = {
  waitForCondition: async (condition: () => boolean | Promise<boolean>, timeout = 5000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await condition()) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Condition not met within ${timeout}ms`);
  },

  generateLargeDataset: (size: number) => {
    return Array.from({ length: size }, (_, i) => ({
      id: `test-item-${i}`,
      data: `Test data item ${i}`,
      timestamp: new Date(Date.now() - i * 1000).toISOString()
    }));
  },

  simulateNetworkDelay: (ms: number) => {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
};

// Export mock services for use in tests
export const mockServices = {
  tokenVault: global.mockTokenVault,
  siem: global.mockSIEM,
  ticketing: global.mockTicketing,
  threatIntel: global.mockThreatIntel,
  email: global.mockEmailService,
  vectorDB: global.mockVectorDB,
  openai: global.mockOpenAI
};