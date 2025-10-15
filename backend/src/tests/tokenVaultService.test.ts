import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import axios from 'axios';
import { TokenVaultService, createTokenVaultService } from '../services/tokenVaultService.js';
import { UserRole } from '../services/auth0Service.js';

// Mock axios
vi.mock('axios');
const mockedAxios = vi.mocked(axios);

// Mock environment variables
const mockEnv = {
  AUTH0_DOMAIN: 'test-tenant.auth0.com',
  AUTH0_CLIENT_ID: 'test-client-id',
  AUTH0_CLIENT_SECRET: 'test-client-secret',
  AUTH0_AUDIENCE: 'https://test-api'
};

describe('TokenVaultService', () => {
  let tokenVaultService: TokenVaultService;
  let mockAxiosInstance: any;

  beforeEach(() => {
    // Set up environment variables
    Object.entries(mockEnv).forEach(([key, value]) => {
      process.env[key] = value;
    });

    // Mock axios.create
    mockAxiosInstance = {
      post: vi.fn(),
      delete: vi.fn(),
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() }
      }
    };
    mockedAxios.create.mockReturnValue(mockAxiosInstance);

    // Mock direct axios.post for management token
    mockedAxios.post.mockResolvedValue({
      data: {
        access_token: 'mock-management-token',
        expires_in: 3600
      }
    });

    tokenVaultService = createTokenVaultService();
  });

  afterEach(() => {
    vi.clearAllMocks();
    // Clean up environment variables
    Object.keys(mockEnv).forEach(key => {
      delete process.env[key];
    });
  });

  describe('constructor', () => {
    it('should initialize with correct configuration', () => {
      expect(mockedAxios.create).toHaveBeenCalledWith({
        baseURL: 'https://test-tenant.auth0.com/api/v2',
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    });

    it('should throw error if configuration is incomplete', () => {
      delete process.env.AUTH0_DOMAIN;
      
      expect(() => createTokenVaultService()).toThrow('Auth0 Token Vault configuration is incomplete');
    });
  });

  describe('getToolToken', () => {
    it('should successfully retrieve token for authorized tool', async () => {
      const mockTokenResponse = {
        data: {
          access_token: 'mock-siem-token',
          expires_in: 3600,
          scope: 'read:events read:alerts'
        }
      };

      mockAxiosInstance.post.mockResolvedValue(mockTokenResponse);

      const request = {
        toolId: 'siem_query',
        userId: 'user123',
        userRole: 'security_analyst' as UserRole['role']
      };

      const result = await tokenVaultService.getToolToken(request);

      expect(result).toEqual({
        token: 'mock-siem-token',
        expiresAt: expe