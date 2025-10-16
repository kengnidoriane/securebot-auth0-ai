import React from 'react';
import {
  ExclamationTriangleIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';

interface IncidentStatsProps {
  stats: {
    total: number;
    byStatus: Record<string, number>;
    bySeverity: Record<string, number>;
    recentActivity: number;
  };
}

export const IncidentStats: React.FC<IncidentStatsProps> = ({ stats }) => {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <ExclamationTriangleIcon className="h-6 w-6 text-red-500" />;
      case 'investigating':
        return <ClockIcon className="h-6 w-6 text-yellow-500" />;
      case 'resolved':
        return <CheckCircleIcon className="h-6 w-6 text-green-500" />;
      case 'closed':
        return <XCircleIcon className="h-6 w-6 text-gray-500" />;
      default:
        return <ChartBarIcon className="h-6 w-6 text-gray-500" />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'high':
        return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'medium':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'low':
        return 'text-green-600 bg-green-50 border-green-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const statusStats = [
    { key: 'open', label: 'Open', value: stats.byStatus.open || 0 },
    { key: 'investigating', label: 'Investigating', value: stats.byStatus.investigating || 0 },
    { key: 'resolved', label: 'Resolved', value: stats.byStatus.resolved || 0 },
    { key: 'closed', label: 'Closed', value: stats.byStatus.closed || 0 }
  ];

  const severityStats = [
    { key: 'critical', label: 'Critical', value: stats.bySeverity.critical || 0 },
    { key: 'high', label: 'High', value: stats.bySeverity.high || 0 },
    { key: 'medium', label: 'Medium', value: stats.bySeverity.medium || 0 },
    { key: 'low', label: 'Low', value: stats.bySeverity.low || 0 }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {/* Total Incidents */}
      <div className="bg-white overflow-hidden shadow rounded-lg">
        <div className="p-5">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <ChartBarIcon className="h-6 w-6 text-gray-400" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <dl>
                <dt className="text-sm font-medium text-gray-500 truncate">
                  Total Incidents
                </dt>
                <dd className="text-lg font-medium text-gray-900">
                  {stats.total}
                </dd>
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-white overflow-hidden shadow rounded-lg">
        <div className="p-5">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <ClockIcon className="h-6 w-6 text-blue-400" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <dl>
                <dt className="text-sm font-medium text-gray-500 truncate">
                  Recent Activity (24h)
                </dt>
                <dd className="text-lg font-medium text-gray-900">
                  {stats.recentActivity}
                </dd>
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Status Breakdown */}
      <div className="bg-white overflow-hidden shadow rounded-lg">
        <div className="p-5">
          <h3 className="text-sm font-medium text-gray-500 mb-3">By Status</h3>
          <div className="space-y-2">
            {statusStats.map(stat => (
              <div key={stat.key} className="flex items-center justify-between">
                <div className="flex items-center">
                  {getStatusIcon(stat.key)}
                  <span className="ml-2 text-sm text-gray-700 capitalize">
                    {stat.label}
                  </span>
                </div>
                <span className="text-sm font-medium text-gray-900">
                  {stat.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Severity Breakdown */}
      <div className="bg-white overflow-hidden shadow rounded-lg">
        <div className="p-5">
          <h3 className="text-sm font-medium text-gray-500 mb-3">By Severity</h3>
          <div className="space-y-2">
            {severityStats.map(stat => (
              <div key={stat.key} className="flex items-center justify-between">
                <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium border ${getSeverityColor(stat.key)}`}>
                  {stat.label}
                </span>
                <span className="text-sm font-medium text-gray-900">
                  {stat.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};