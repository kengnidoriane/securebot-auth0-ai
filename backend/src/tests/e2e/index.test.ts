import { describe, beforeAll, afterAll } from 'vitest';

// Import all end-to-end test suites
import './userJourneys.test';
import './multiUserCollaboration.test';
import './performance.test';
import './systemIntegration.test';

describe('End-to-End Test Suite', () => {
  beforeAll(async () => {
    // Global setup for all E2E tests
    console.log('Starting End-to-End Test Suite...');
    
    // Initialize test database
    // Set up test environment
    // Configure mock services
  });

  afterAll(async () => {
    // Global cleanup for all E2E tests
    console.log('End-to-End Test Suite completed.');
    
    // Clean up test database
    // Reset test environment
    // Cleanup mock services
  });
});

export default {
  testTimeout: 30000, // 30 seconds timeout for E2E tests
  setupFilesAfterEnv: ['<rootDir>/src/tests/e2e/setup.ts']
};