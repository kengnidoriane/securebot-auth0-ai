import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Auth0Provider } from '@auth0/auth0-react';
import App from './App';

// Mock Auth0
vi.mock('@auth0/auth0-react', () => ({
  Auth0Provider: ({ children }: { children: React.ReactNode }) => children,
  useAuth0: () => ({
    isLoading: false,
    isAuthenticated: false,
    user: null,
    loginWithRedirect: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe('App', () => {
  it('renders login page when not authenticated', () => {
    render(
      <Auth0Provider
        domain="test-domain"
        clientId="test-client-id"
        authorizationParams={{
          redirect_uri: window.location.origin,
        }}
      >
        <App />
      </Auth0Provider>
    );

    expect(screen.getByText('SecureBot')).toBeInTheDocument();
    expect(screen.getByText('AI-Powered Incident Response Platform')).toBeInTheDocument();
  });
});