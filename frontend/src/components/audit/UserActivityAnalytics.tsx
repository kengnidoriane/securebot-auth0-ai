import React, { useState, useEffect } from 'react';
import { auditService } from '../../services/auditService';
import { UserActivityStats } from '../../types/audit';
import { LoadingSpinner } from '../common/LoadingSpinner';

export const UserActivityAnalytics: React.FC = () => {
  const [userActivity, setUserActivity] = useState<UserActivityStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [timeRange, setTimeRange] = useState(30);

  const loadUserActivity = async () => {
    if (!selectedUserId.trim()) {
      setError('Please enter a user ID');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const activity = await auditService.getUserActivity(selectedUserId.trim(), timeRange);
      setUserActivity(activity);
    } catch (err) {
      setError('Failed to load user activity data');
      console.error('Error loading user activity:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadUserActivity();
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">User Activity Analytics</h2>
        
        {/* User Selection Form */}
        <form onSubmit={handleSubmit} className="bg-gray-50 p-4 rounded-lg">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                User ID
              </label>
              <input
                type="text"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter user ID or email"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Time Range (Days)
              </label>
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(parseInt(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
              </select>
            </div>
            <div>
              <button
                type="submit"
                disabled={loading}
                className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Loading...' : 'Analyze Activity'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex justify-center py-8">
          <LoadingSpinner />
        </div>
      )}

      {userActivity && (
        <div className="space-y-6">
          {/* Activity Summary */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">
              Activity Summary for User: {selectedUserId}
            </h3>
            <div className="text-sm text-gray-600 mb-4">
              Analysis Period: {userActivity.period}
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Audit Actions */}
              <div>
                <h4 className="text-md font-medium text-gray-800 mb-3">Audit Actions</h4>
                {userActivity.auditActions && userActivity.auditActions.length > 0 ? (
                  <div className="space-y-2">
                    {userActivity.auditActions.map((action, index) => (
                      <div key={index} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                        <span className="text-sm text-gray-700">
                          {auditService.formatActionName(action.action)}
                        </span>
                        <span className="text-sm font-semibold text-gray-900">
                          {action._count.action}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">No audit actions recorded</p>
                )}
              </div>

              {/* AI Interactions */}
              <div>
                <h4 className="text-md font-medium text-gray-800 mb-3">AI Tool Usage</h4>
                {userActivity.aiInteractions && userActivity.aiInteractions.length > 0 ? (
                  <div className="space-y-2">
                    {userActivity.aiInteractions.map((interaction, index) => (
                      <div key={index} className="p-2 bg-gray-50 rounded">
                        <div className="text-sm text-gray-700 mb-1">
                          Tools Used: {interaction.toolsUsed.join(', ') || 'None'}
                        </div>
                        <div className="text-xs text-gray-500">
                          Interactions: {interaction._count.toolsUsed}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">No AI interactions recorded</p>
                )}
              </div>
            </div>
          </div>

          {/* Activity Patterns */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Activity Patterns</h3>
            
            {userActivity.auditActions && userActivity.auditActions.length > 0 && (
              <div className="mb-6">
                <h4 className="text-md font-medium text-gray-800 mb-3">Most Frequent Actions</h4>
                <div className="space-y-2">
                  {userActivity.auditActions
                    .sort((a, b) => b._count.action - a._count.action)
                    .slice(0, 5)
                    .map((action, index) => {
                      const totalActions = userActivity.auditActions.reduce((sum, a) => sum + a._count.action, 0);
                      const percentage = (action._count.action / totalActions) * 100;
                      return (
                        <div key={index} className="flex items-center">
                          <div className="w-40 text-sm text-gray-600 truncate">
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
            )}

            {/* Risk Assessment */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <h4 className="text-md font-medium text-yellow-800 mb-2">Risk Assessment</h4>
              <div className="text-sm text-yellow-700">
                {(() => {
                  const totalActions = userActivity.auditActions?.reduce((sum, a) => sum + a._count.action, 0) || 0;
                  const failedActions = userActivity.auditActions?.filter(a => 
                    ['UNAUTHORIZED_ACCESS_ATTEMPT', 'PERMISSION_DENIED', 'SUSPICIOUS_ACTIVITY'].includes(a.action)
                  ).reduce((sum, a) => sum + a._count.action, 0) || 0;
                  
                  const riskPercentage = totalActions > 0 ? (failedActions / totalActions) * 100 : 0;
                  
                  if (riskPercentage > 20) {
                    return '🔴 High Risk: Significant number of failed/suspicious activities detected';
                  } else if (riskPercentage > 5) {
                    return '🟡 Medium Risk: Some failed activities detected, monitor closely';
                  } else {
                    return '🟢 Low Risk: Normal activity patterns observed';
                  }
                })()}
              </div>
            </div>
          </div>

          {/* Recommendations */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Recommendations</h3>
            <div className="space-y-2">
              {(() => {
                const recommendations = [];
                const totalActions = userActivity.auditActions?.reduce((sum, a) => sum + a._count.action, 0) || 0;
                const failedActions = userActivity.auditActions?.filter(a => 
                  ['UNAUTHORIZED_ACCESS_ATTEMPT', 'PERMISSION_DENIED'].includes(a.action)
                ).reduce((sum, a) => sum + a._count.action, 0) || 0;
                
                if (failedActions > 5) {
                  recommendations.push('Consider reviewing user permissions and access patterns');
                  recommendations.push('Implement additional security training for this user');
                }
                
                if (totalActions > 1000) {
                  recommendations.push('High activity user - ensure proper monitoring is in place');
                }
                
                const aiInteractions = userActivity.aiInteractions?.reduce((sum, i) => sum + i._count.toolsUsed, 0) || 0;
                if (aiInteractions > 100) {
                  recommendations.push('Heavy AI tool usage - verify all interactions are legitimate');
                }
                
                if (recommendations.length === 0) {
                  recommendations.push('No specific recommendations - user activity appears normal');
                }
                
                return recommendations;
              })().map((recommendation, index) => (
                <div key={index} className="flex items-start">
                  <span className="text-blue-500 mr-2">•</span>
                  <span className="text-sm text-gray-700">{recommendation}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};