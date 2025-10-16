import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { User, AuthContextType } from '../types/auth';
import { apiClient } from '../services/api';
import { websocketService } from '../services/websocket';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const {
    isLoading: auth0Loading,
    isAuthenticated: auth0Authenticated,
    user: auth0User,
    loginWithRedirect,
    logout: auth0Logout,
    getAccessTokenSilently,
  } = useAuth0();

  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchUserProfile = async () => {
      if (auth0Authenticated && auth0User) {
        try {
          const token = await getAccessTokenSilently();
          const response = await apiClient.get('/auth/me', {
            headers: { Authorization: `Bearer ${token}` }
          });
          
          if (response.data.success) {
            setUser(response.data.data);
            
            // Initialize WebSocket connection with JWT token
            websocketService.connect(token);
            
            // Set up connection event handlers
            websocketService.onConnected((data) => {
              console.log('WebSocket connected:', data);
            });
          }
        } catch (error) {
          console.error('Failed to fetch user profile:', error);
        }
      } else {
        // Disconnect WebSocket when user is not authenticated
        websocketService.disconnect();
      }
      setIsLoading(false);
    };

    if (!auth0Loading) {
      fetchUserProfile();
    }
  }, [auth0Authenticated, auth0User, auth0Loading, getAccessTokenSilently]);

  const logout = () => {
    setUser(null);
    websocketService.disconnect();
    auth0Logout({ 
      logoutParams: { 
        returnTo: window.location.origin 
      } 
    });
  };

  const hasPermission = (permission: string): boolean => {
    if (!user) return false;
    
    // Parse permission string (e.g., "incidents:create", "incidents:update")
    const [resource, action] = permission.split(':');
    
    switch (resource) {
      case 'incidents':
        const incidentAccess = user.role.permissions.incidents[0];
        if (!incidentAccess) return false;
        
        switch (action) {
          case 'create':
          case 'update':
          case 'delete':
            return incidentAccess.level === 'write' || incidentAccess.level === 'admin';
          case 'read':
          case 'comment':
            return ['read', 'write', 'admin'].includes(incidentAccess.level);
          default:
            return false;
        }
      default:
        return false;
    }
  };

  const value: AuthContextType = {
    user,
    isLoading: auth0Loading || isLoading,
    isAuthenticated: auth0Authenticated && !!user,
    loginWithRedirect,
    logout,
    getAccessTokenSilently,
    hasPermission,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};