import React, { useState, useEffect } from 'react';
import { auditService } from '../../services/auditService';
import { SystemActivitySummary as SystemActivitySummaryType } from '../../types/audit';
import { LoadingSpinner } from '../common/LoadingSpinner';

export const SystemActivitySummary: React.FC = () => {
  const [systemActivity, setSystemActivity] = useState<SystemActivitySummaryType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState(7);

  useEffect(() => {
    loadSystemActivity();
  }, [timeRange]);

  const loadSystemActivity = async () => {
    try {
      setLoading(true);
      setError(null);
      const activity = await auditService.getSystemActivitySummary(timeRange);
      setSystemActivity(activity);
    } catch (err) {
      setError('Failed to load system activity data');
      console.error('Error loading system activity:', err);
    } finally {
      setLoading(false);
    }
  };

  const getHealthStatus = () => {
    if (!systemActivity) return { status: 'Unknown', color: 'text-gray-600', bgColor: 'bg-gray-100' };
    
    const failureRate = systemActivity.totalActions > 0 
      ? (systemActivity.failedActions / systemActivity.totalActions) * 100 
      : 0;
    
    if (failureRate > 10) {
      return { status: 'Critical', color: 'text-red-600', bgColor: 'bg-red-100' };
    } else if (failureRate > 5) {
      return { status: 'Warning', color: 'text-yellow-600', bgColor: 'bg-yellow-100' };
    } else {
      return { status: 'Healthy', color: 'text-green-600', bgColor: 'bg-green-100' };
    }
  };

  const getActivityLevel = () => {
    if (!systemActivity) return { level: 'Unknown', color: 'text-gray-600' };
    
    const actionsPerDay = systemActivity.totalActions / timeRange;
    
    if (actionsPerDay > 1000) {
      return { level: 'Very High', color: 'text-red-600' };
    } else if (actionsPerDay > 500) {
      return { level: 'High', color: 'text-orange-600' };
    } else if (actionsPerDay > 100) {
      return { level: 'Medium', color: 'text-yellow-600' };
    } else {
      return { level: 'Low', color: 'text-green-600' };
    }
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
        <h2 className="text-xl font-semibold text-gray-900">System Activity Summary</h2>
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
            <option value={90}>Last 90 days</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
          {error}
        </div>
      )}

      {systemActivity && (
        <div className="space-y-6">
          {/* System Health Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-lg shadow border">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-600 text-sm font-semibold">📊</span>
                  </div>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-500">Total Actions</p>
                  <p className="text-2xl font-semibold text-gray-900">
                    {systemActivity.totalActions.toLocaleString()}
                  </p>
                  <p className="text-xs text-gray-500">
                    {Math.round(systemActivity.totalActions / timeRange)} per day avg
                  </p>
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
                <div className=