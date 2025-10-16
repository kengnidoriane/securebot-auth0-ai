import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

let prisma: PrismaClient;

declare global {
  var __prisma: PrismaClient | undefined;
  var mockPrisma: any;
}

if (process.env.NODE_ENV === 'test') {
  // Use mock Prisma client for testing
  prisma = global.mockPrisma || {} as PrismaClient;
} else if (process.env.NODE_ENV === 'production') {
  prisma = new PrismaClient();
} else {
  if (!global.__prisma) {
    global.__prisma = new PrismaClient({
      log: ['query', 'info', 'warn', 'error'],
    });
  }
  prisma = global.__prisma;
}

// Handle graceful shutdown
process.on('beforeExit', async () => {
  await prisma.$disconnect();
});

export { prisma };

export const connectDatabase = async (): Promise<void> => {
  if (process.env.NODE_ENV === 'test') {
    logger.info('Using mock database for testing');
    return;
  }
  
  try {
    await prisma.$connect();
    logger.info('Database connected successfully');
  } catch (error) {
    logger.error('Failed to connect to database:', error);
    throw error;
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  if (process.env.NODE_ENV === 'test') {
    logger.info('Mock database disconnected');
    return;
  }
  
  try {
    await prisma.$disconnect();
    logger.info('Database disconnected successfully');
  } catch (error) {
    logger.error('Failed to disconnect from database:', error);
    throw error;
  }
};