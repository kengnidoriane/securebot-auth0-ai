import React, { useState } from 'react';
import { auditService } from '../../services/auditService';
import { ComplianceReport } from '../../types/audit';
import { LoadingSpinner } from '../common/LoadingSpinner';

export const ComplianceReports: React.FC = () => {
  const [report, setReport] = useState<ComplianceReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });

  const generateReport = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const startDate = new Date(dateRange.startDate);
      const endDate = new Date(dateRange.endDate);
      
      if (startDate >= endDate) {
        setError('Start date must be before end date');
        return;
      }

      const complianceReport = await auditService.generateComplianceReport(startDate, endDate);
      setReport(complianceReport);
    } catch (err) {
      setError('Failed to generate compliance report');
      console.error('Error generating compliance report:', err);
    } finally {
      setLoading(false);
    }
  };

  const exportReport = () => {
    if (!report) return;

    const reportData = {
      generatedAt: new Date().toISOString(),
      period: report.period,
      summary: report.summary,
      actionBreakdown: report.actionBreakdown,
      userActivity: report.userActivity,
      aiToolUsage: report.aiToolUsage,
      securityEvents: report.securityEvents.map(event => ({
        timestamp: event.timestamp,
        user: event.user?.email || event.userId,
        action: event.action,
        resource: event.resource,
        success: event.success,
        ipAddress: event.ipAddress
      }))
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = `compliance-report-${report.period.start.toISOString().split('T')[0]}-to-${report.period.end.toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Compliance Reports</h2>
        
        {/* Date Range Selection */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={dateRange.startDate}
                onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={dateRange.endDate}
                onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex space-x-2">
              <button
                onClick={generateReport}
                disabled={loading}
                className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Generating...' : 'Generate Report'}
              </button>
              {report && (
                <button
                  onClick={exportReport}
                  className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 transition-colors"
                >
                  Export JSON
                </button>
              )}
            </div>
          </div>
        </div>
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

      {report && (
        <div className="space-y-6">
          {/* Report Summary */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Report Summary</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-blue-50 p-4 rounded-lg">
                <div className="text-2xl font-bold text-blue-600">{report.summary.totalAuditEvents.toLocaleString()}</div>
                <div className="text-sm text-blue-800">Total Audit Events</div>
              </div>
              <div className="bg-green-50 p-4 rounded-lg">
                <div className="text-2xl font-bold text-green-600">{report.summary.totalAIInteractions.toLocaleString()}</div>
                <div className="text-sm text-green-800">AI Interactions</div>
              </div>
              <div className="bg-purple-50 p-4 rounded-lg">
                <div className="text-2xl font-bold text-purple-600">{report.summary.uniqueUsers}</div>
                <div className="text-sm text-purple-800">Unique Users</div>
              </div>
              <div className="bg-red-50 p-4 rounded-lg">
                <div className="text-2xl font-bold text-red-600">{report.summary.failedActions}</div>
                <div className="text-sm text-red-800">Failed Actions</div>
              </div>
            </div>
            <div className="mt-4 text-sm text-gray-600">
              Report Period: {new Date(report.period.start).toLocaleDateString()} - {new Date(report.period.end).toLocaleDateString()}
            </div>
          </div>

          {/* Action Breakdown */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Action Breakdown</h3>
            <div className="space-y-2">
              {Object.entries(report.actionBreakdown)
                .sort(([,a], [,b]) => b - a)
                .slice(0, 10)
                .map(([action, count]) => {
                  const percentage = (count / report.summary.totalAuditEvents) * 100;
                  return (
                    <div key={action} className="flex items-center">
                      <div className="w-40 text-sm text-gray-600 truncate">
                        {auditService.formatActionName(action)}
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
                        {count}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* User Activity */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Top Active Users</h3>
            <div className="space-y-2">
              {Object.entries(report.userActivity)
                .sort(([,a], [,b]) => b - a)
                .slice(0, 10)
                .map(([userId, count]) => {
                  const percentage = (count / report.summary.totalAuditEvents) * 100;
                  return (
                    <div key={userId} className="flex items-center">
                      <div className="w-40 text-sm text-gray-600 truncate">
                        {userId}
                      </div>
                      <div className="flex-1 mx-4">
                        <div className="bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-green-600 h-2 rounded-full"
                            style={{ width: `${percentage}%` }}
                          ></div>
                        </div>
                      </div>
                      <div className="w-16 text-sm text-gray-900 text-right">
                        {count}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* AI Tool Usage */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">AI Tool Usage</h3>
            {Object.keys(report.aiToolUsage).length > 0 ? (
              <div className="space-y-2">
                {Object.entries(report.aiToolUsage)
                  .sort(([,a], [,b]) => b - a)
                  .slice(0, 10)
                  .map(([tool, count]) => {
                    const totalToolUsage = Object.values(report.aiToolUsage).reduce((sum, c) => sum + c, 0);
                    const percentage = (count / totalToolUsage) * 100;
                    return (
                      <div key={tool} className="flex items-center">
                        <div className="w-40 text-sm text-gray-600 truncate">
                          {tool}
                        </div>
                        <div className="flex-1 mx-4">
                          <div className="bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-purple-600 h-2 rounded-full"
                              style={{ width: `${percentage}%` }}
                            ></div>
                          </div>
                        </div>
                        <div className="w-16 text-sm text-gray-900 text-right">
                          {count}
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">No AI tool usage recorded in this period</p>
            )}
          </div>

          {/* Security Events */}
          <div className="bg-white border rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Security Events ({report.securityEvents.length})</h3>
            {report.securityEvents.length > 0 ? (
              <div className="space-y-3">
                {report.securityEvents.slice(0, 20).map((event) => (
                  <div key={event.id} className="flex items-start space-x-3 p-3 bg-red-50 rounded-lg">
                    <div className="flex-shrink-0">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${auditService.getActionColor(event.action)}`}>
                        {auditService.formatActionName(event.action)}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-gray-900">
                        <span className="font-medium">{event.user?.name || 'Unknown User'}</span>
                        <span className="text-gray-500 ml-1">• {auditService.formatResourceName(event.resource)}</span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {new Date(event.timestamp).toLocaleString()} • IP: {event.ipAddress}
                      </div>
                      {Object.keys(event.details).length > 0 && (
                        <div className="text-xs text-gray-600 mt-1">
                          {JSON.stringify(event.details)}
                        </div>
                      )}
                    </div>
                    <div className="flex-shrink-0">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${auditService.getSuccessColor(event.success)}`}>
                        {event.success ? 'Success' : 'Failed'}
                      </span>
                    </div>
                  </div>
                ))}
                {report.securityEvents.length > 20 && (
                  <div className="text-center text-sm text-gray-500 py-2">
                    ... and {report.securityEvents.length - 20} more security events
                  </div>
                )}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">No security events recorded in this period</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};