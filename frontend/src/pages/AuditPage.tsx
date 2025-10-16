import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import { AuditLogViewer } from '../components/audit/AuditLogViewer';
import { AIInteractionViewer } from '../components/audit/AIInteractionViewer';
import { SecurityDashboard } from '../components/audit/SecurityDashboard';
import { ComplianceReports } from '../components/audit/ComplianceReports';
import { UserActivityAnalytics } from '../components/audit/UserActivityAnalytics';
import { SystemActivitySummary } from '../components/audit/SystemActivitySummary';

type TabType = 'audit-logs' | 'ai-interactions' | 'security' | 'compliance' | 'user-activity' | 'system-activity';

export const AuditPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('audit-logs');

  // Only security admins can access the audit page
  if (!user || user.role !== 'security_admin') {
    return <Navigate to="/unauthorized" replace />;
  }

  const tabs = [
    { id: 'audit-logs' as TabType, name: 'Audit Logs', icon: '📋' },
    { id: 'ai-interactions' as TabType, name: 'AI Interactions', icon: '🤖' },
    { id: 'security' as TabType, name: 'Security Dashboard', icon: '🔒' },
    { id: 'compliance' as TabType, name: 'Compliance Reports', icon: '📊' },
    { id: 'user-activity' as TabType, name: 'User Activity', icon: '👥' },
    { id: 'system-activity' as TabType, name: 'System Activity', icon: '⚙️' }
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'audit-logs':
        return <AuditLogViewer />;
      case 'ai-interactions':
        return <AIInteractionViewer />;
      case 'security':
        return <SecurityDashboard />;
      case 'compliance':
        return <ComplianceReports />;
      case 'user-activity':
        return <UserActivityAnalytics />;
      case 'system-activity':
        return <SystemActivitySummary />;
      default:
        return <AuditLogViewer />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-6">
            <h1 className="text-3xl font-bold text-gray-900">Audit Dashboard</h1>
            <p className="mt-2 text-gray-600">
              Monitor system activity, security events, and compliance metrics
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Tab Navigation */}
        <div className="border-b border-gray-200 mb-8">
          <nav className="-mb-px flex space-x-8" aria-label="Tabs">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm flex items-center space-x-2
                  ${activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                <span>{tab.icon}</span>
                <span>{tab.name}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="bg-white rounded-lg shadow">
          {renderTabContent()}
        </div>
      </div>
    </div>
  );
};