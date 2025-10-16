import React from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { Shield, Bot, Lock, Users } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { loginWithRedirect, isLoading } = useAuth0();

  const handleLogin = () => {
    loginWithRedirect();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-primary-600 p-3 rounded-full">
              <Bot className="w-8 h-8 text-white" />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-gray-900">SecureBot</h2>
          <p className="mt-2 text-gray-600">
            AI-Powered Incident Response Platform
          </p>
        </div>

        <div className="card p-8">
          <div className="space-y-6">
            <div className="text-center">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Secure Authentication Required
              </h3>
              <p className="text-sm text-gray-600 mb-6">
                Access your personalized AI assistant with role-based security controls
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 text-sm">
              <div className="flex items-center space-x-3">
                <Shield className="w-5 h-5 text-primary-600" />
                <span>Role-based access control</span>
              </div>
              <div className="flex items-center space-x-3">
                <Lock className="w-5 h-5 text-primary-600" />
                <span>Secure tool authorization</span>
              </div>
              <div className="flex items-center space-x-3">
                <Users className="w-5 h-5 text-primary-600" />
                <span>Team collaboration features</span>
              </div>
            </div>

            <button
              onClick={handleLogin}
              disabled={isLoading}
              className="w-full btn btn-primary py-3 text-base font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="w-4 h-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Connecting...</span>
                </div>
              ) : (
                'Sign In with Auth0'
              )}
            </button>

            <div className="text-xs text-gray-500 text-center">
              Powered by Auth0 for AI Agents
            </div>
          </div>
        </div>

        <div className="text-center text-sm text-gray-500">
          <p>Demo roles available:</p>
          <div className="mt-2 space-x-4">
            <span className="inline-block bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs">
              Security Analyst
            </span>
            <span className="inline-block bg-green-100 text-green-800 px-2 py-1 rounded text-xs">
              Incident Manager
            </span>
            <span className="inline-block bg-purple-100 text-purple-800 px-2 py-1 rounded text-xs">
              Security Admin
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};