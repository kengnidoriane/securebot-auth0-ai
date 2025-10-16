import React from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  ExclamationTriangleIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  UserGroupIcon,
  CalendarIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';

import { Incident } from '../../types/incident';

interface IncidentHeaderProps {
  incident: Incident;
}

export const IncidentHeader: React.FC<IncidentHeaderProps> = ({ incident }) => {
  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <ExclamationTriangleIcon className="h-5 w-5 text-red-500" />;
      case 'high':
        return <ExclamationTriangleIcon className="h-5 w-5 text-orange-500" />;
      case 'medium':
        return <ClockIcon className="h-5 w-5 text-yellow-500" />;
      case 'low':
        return <CheckCircleIcon className="h-5 w-5 text-green-500" />;
      default:
        return <ClockIcon className="h-5 w-5 text-gray-500" />;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <ExclamationTriangleIcon className="h-5 w-5 text-red-500" />;
      case 'investigating':
        return <ClockIcon className="h-5 w-5 text-yellow-500" />;
      case 'resolved':
        return <CheckCircleIcon className="h-5 w-5 text-green-500" />;
      case 'closed':
        return <XCircleIcon className="h-5 w-5 text-gray-500" />;
      default:
        return <ClockIcon className="h-5 w-5 text-gray-500" />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'high':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'low':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'investigating':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'resolved':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'closed':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getAccessLevelColor = (accessLevel: string) => {
    switch (accessLevel) {
      case 'confidential':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'restricted':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'public':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <div className="bg-white shadow rounded-lg">
      <div className="px-6 py-4">
        {/* Status and Severity Badges */}
        <div className="flex items-center space-x-4 mb-4">
          <div className="flex items-center space-x-2">
            {getSeverityIcon(incident.severity)}
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${getSeverityColor(incident.severity)}`}>
              {incident.severity.toUpperCase()}
            </span>
          </div>
          
          <div className="flex items-center space-x-2">
            {getStatusIcon(incident.status)}
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${getStatusColor(incident.status)}`}>
              {incident.status.replace('_', ' ').toUpperCase()}
            </span>
          </div>

          {incident.accessLevel !== 'public' && (
            <div className="flex items-center space-x-2">
              <ShieldCheckIcon className="h-5 w-5 text-gray-400" />
              <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border ${getAccessLevelColor(incident.accessLevel)}`}>
                {incident.accessLevel.toUpperCase()}
              </span>
            </div>
          )}
        </div>

        {/* Incident Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Created */}
          <div>
            <dt className="text-sm font-medium text-gray-500">Created</dt>
            <dd className="mt-1 flex items-center text-sm text-gray-900">
              <CalendarIcon className="h-4 w-4 mr-1 text-gray-400" />
              {formatDistanceToNow(new Date(incident.createdAt), { addSuffix: true })}
            </dd>
            <dd className="text-xs text-gray-500">
              by {incident.createdBy}
            </dd>
          </div>

          {/* Last Updated */}
          <div>
            <dt className="text-sm font-medium text-gray-500">Last Updated</dt>
            <dd className="mt-1 flex items-center text-sm text-gray-900">
              <CalendarIcon className="h-4 w-4 mr-1 text-gray-400" />
              {formatDistanceToNow(new Date(incident.updatedAt), { addSuffix: true })}
            </dd>
          </div>

          {/* Assigned To */}
          <div>
            <dt className="text-sm font-medium text-gray-500">Assigned To</dt>
            <dd className="mt-1">
              {incident.assignedTo && incident.assignedTo.length > 0 ? (
                <div className="flex items-center text-sm text-gray-900">
                  <UserGroupIcon className="h-4 w-4 mr-1 text-gray-400" />
                  {incident.assignedTo.length} team member{incident.assignedTo.length > 1 ? 's' : ''}
                </div>
              ) : (
                <span className="text-sm text-gray-500">Unassigned</span>
              )}
            </dd>
            {incident.assignedTo && incident.assignedTo.length > 0 && (
              <dd className="text-xs text-gray-500 mt-1">
                {incident.assignedTo.slice(0, 2).join(', ')}
                {incident.assignedTo.length > 2 && ` +${incident.assignedTo.length - 2} more`}
              </dd>
            )}
          </div>

          {/* Priority */}
          <div>
            <dt className="text-sm font-medium text-gray-500">Priority</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {incident.priority ? (
                <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
                  incident.priority >= 4 
                    ? 'bg-red-100 text-red-800' 
                    : incident.priority >= 3 
                    ? 'bg-yellow-100 text-yellow-800' 
                    : 'bg-green-100 text-green-800'
                }`}>
                  P{incident.priority}
                </span>
              ) : (
                <span className="text-gray-500">Not set</span>
              )}
            </dd>
          </div>
        </div>

        {/* Due Date */}
        {incident.dueDate && (
          <div className="mt-4 pt-4 border-t border-gray-200">
            <dt className="text-sm font-medium text-gray-500">Due Date</dt>
            <dd className="mt-1 text-sm text-gray-900">
              {new Date(incident.dueDate).toLocaleDateString()} at {new Date(incident.dueDate).toLocaleTimeString()}
              {new Date(incident.dueDate) < new Date() && (
                <span className="ml-2 text-red-600 font-medium">Overdue</span>
              )}
            </dd>
          </div>
        )}
      </div>
    </div>
  );
};