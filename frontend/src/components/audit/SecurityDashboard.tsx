import React, { useState, useEffect } from 'react';
import { auditService } from '../../services/auditService';
import { SecurityIncident, SuspiciousActivityAnalysis, SystemActivitySummary } from '../../types/audit';
import { LoadingSpinner } from '../common/LoadingSpinner';

export const SecurityDashboard: React.FC = () => {
  const [securityIncidents, setSecurityIncidents] = useState<SecurityIncident[]>([]);
  const [suspiciousActivity, setSuspiciousActivity] = useState<SuspiciousActivityAnalysis | null>(null);
  const [systemActivity, setSystemActivity] = useState<SystemActivitySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState(7);

  useEffect(() => {
    loadSecurityData();
  }, [timeRange]);

  const loadSecurityData = async () => {
    try {
      setLoading(true);
      const [incidentsResponse, suspiciousResponse, systemResponse] = await Promise.all([
        auditService.getSecurityIncidents(timeRange),
        auditService.getSuspiciousActivity(undefined, timeRange * 24),
        auditService.getSystemActivitySummary(timeRange)
      ]);

      setSecurityIncidents(incidentsResponse.incidents);
      setSuspiciousActivity(suspiciousResponse);
      setSystemActivity(systemResponse);
      setError(null);
    } catch (err) {
      setError('Failed to load security data');
      console.error('Error loading security data:', err);
    } finally {
      setLoading(false);
    }
  };

  const getSeverityColor = (action: string): string => {
    const highSeverity = ['UNAUTHORIZED_ACCESS_ATTEMPT', 'SUSPICIOUS_ACTIVITY'];
    const mediumSeverity = ['PERMISSION_DENIED'];
    
    if (highSeverity.includes(action)) return 'bg-red-100 text-red-800';
    if (mediumSeverity.includes(action)) return 'bg-yellow-100 text-yellow-800';
    return 'bg-gray-100 text-gray-800';
  };

  const getThreatLevel = (count: number): { level: string; color: string } => {
    if (count >= 10) return { level: 'High', color: 'text-red-600' };
    if (count >= 5) return { level: 'Medium', color: 'text-yellow-600' };
    return { level: 'Low', color: 'text-green-600' };
  };

  if (loading) {
    return (
      <div className="p-6">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold text-gray-900">Security Dashboard</h2>
        <div className="flex items-center space-x-4">
          <label className="text-sm font-medium text-gray-700">Time Range:</label>
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(parseInt(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={1}>Last 24 hours</option>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
          {error}
        </div>
      )}

      {/* Security Metrics Overview */}
      {systemActivity && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow border">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="text-blue-600 text-sm font-semibold">📊</span>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Total Actions</p>
                <p className="text-2xl font-semibold text-gray-900">{systemActivity.totalActions.toLocaleString()}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow border">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                  <span className="text-red-600 text-sm font-semibold">⚠️</span>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Failed Actions</p>
                <p className="text-2xl font-semibold text-gray-900">{systemActivity.failedActions.toLocaleString()}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow border">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                  <span className="text-green-600 text-sm font-semibold">👥</span>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Active Users</p>
                <p className="text-2xl font-semibold text-gray-900">{systemActivity.uniqueUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow border">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-yellow-100 rounded-full flex items-center justify-center">
                  <span className="text-yellow-600 text-sm font-semibold">🔍</span>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Security Events</p>
                <p className="text-2xl font-semibold text-gray-900">{securityIncidents.length}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Security Incidents */}
        <div className="bg-white rounded-lg shadow border">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">Recent Security Incidents</h3>
          </div>
          <div className="p-6">
            {securityIncidents.length > 0 ? (
              <div className="space-y-4">
                {securityIncidents.slice(0, 10).map((incident) => (
                  <div key={incident.id} className="flex items-start space-x-3 p-3 bg-gray-50 rounded-lg">
                    <div className="flex-shrink-0">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getSeverityColor(incident.action)}`}>
                        {auditService.formatActionName(incident.action)}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-gray-900">
                        <span className="font-medium">{incident.user?.name || 'Unknown User'}</span>
                        <span className="text-gray-500 ml-1">attempted {auditService.formatResourceName(incident.resource)} access</span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {new Date(incident.timestamp).toLocaleString()} • IP: {incident.ipAddress}
                      </div>
                      {Object.keys(incident.details).length > 0 && (
                        <div className="text-xs text-gray-600 mt-1">
                          {JSON.stringify(incident.details)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">No security incidents in the selected time range</p>
            )}
          </div>
        </div>

        {/* Suspicious Activity Patterns */}
        <div className="bg-white rounded-lg shadow border">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">Suspicious Activity Analysis</h3>
          </div>
          <div className="p-6">
            {suspiciousActivity && (
              <>
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Total Failed Attempts</span>
                    <span className="text-lg font-semibold text-gray-900">
                      {suspiciousActivity.totalFailedAttempts}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700">Threat Level</span>
                    <span className={`text-sm font-semibold ${getThreatLevel(suspiciousActivity.totalFailedAttempts).color}`}>
                      {getThreatLevel(suspiciousActivity.totalFailedAttempts).level}
                    </span>
                  </div>
                </div>

                {suspiciousActivity.suspiciousPatterns.length > 0 && (
                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-gray-900 mb-2">Suspicious Patterns</h4>
                    <div className="space-y-2">
                      {suspiciousActivity.suspiciousPatterns.slice(0, 5).map((pattern, index) => (
                        <div key={index} className="flex items-center justify-between p-2 bg-red-50 rounded">
                          <div className="text-sm">
                            <div className="font-medium text-gray-900">IP: {pattern.ipAddress}</div>
                            <div className="text-gray-600">User: {pattern.userId}</div>
                          </div>
                          <div className="text-sm font-semibold text-red-600">
                            {pattern.count} attempts
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {suspiciousActivity.recommendations.length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-2">Recommendations</h4>
                    <ul className="text-sm text-gray-600 space-y-1">
                      {suspiciousActivity.recommendations.map((recommendation, index) => (
                        <li key={index} className="flex items-start">
                          <span className="text-blue-500 mr-2">•</span>
                          {recommendation}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Top Actions Chart */}
      {systemActivity && systemActivity.topActions.length > 0 && (
        <div className="mt-8 bg-white rounded-lg shadow border">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-medium text-gray-900">Most Frequent Actions</h3>
          </div>
          <div className="p-6">
            <div className="space-y-3">
              {systemActivity.topActions.slice(0, 10).map((action, index) => {
                const percentage = (action._count.action / systemActivity.totalActions) * 100;
                return (
                  <div key={action.action} className="flex items-center">
                    <div className="w-32 text-sm text-gray-600 truncate">
                      {auditService.formatActionName(action.action)}
                    </div>
                    <div className="flex-1 mx-4">
                      <div className="bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                    </div>
                    <div className="w-16 text-sm text-gray-900 text-right">
                      {action._count.action}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};