import React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { 
  UserGroupIcon,
  CalendarIcon,
  TagIcon
} from '@heroicons/react/24/outline';

import { Incident } from '../../types/incident';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface IncidentListProps {
  incidents: Incident[];
  loading: boolean;
  onIncidentClick: (incident: Incident) => void;
  getSeverityIcon: (severity: string) => React.ReactNode;
  getStatusIcon: (status: string) => React.ReactNode;
}

export const IncidentList: React.FC<IncidentListProps> = ({
  incidents,
  loading,
  onIncidentClick,
  getSeverityIcon,
  getStatusIcon
}) => {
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <LoadingSpinner size="md" />
      </div>
    );
  }

  if (incidents.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="mx-auto h-12 w-12 text-gray-400">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <h3 className="mt-2 text-sm font-medium text-gray-900">No incidents found</h3>
        <p className="mt-1 text-sm text-gray-500">
          No incidents match your current filters.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white shadow overflow-hidden sm:rounded-md">
      <ul className="divide-y divide-gray-200">
        {incidents.map((incident) => (
          <li key={incident.id}>
            <div
              onClick={() => onIncidentClick(incident)}
              className="px-4 py-4 hover:bg-gray-50 cursor-pointer transition-colors duration-150"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  {/* Severity and Status Icons */}
                  <div className="flex items-center space-x-2">
                    {getSeverityIcon(incident.severity)}
                    {getStatusIcon(incident.status)}
                  </div>

                  {/* Incident Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium text-gray-900 truncate">
                        {incident.title}
                      </h3>
                      <div className="flex items-center space-x-2">
                        {/* Severity Badge */}
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getSeverityColor(incident.severity)}`}>
                          {incident.severity.toUpperCase()}
                        </span>
                        {/* Status Badge */}
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(incident.status)}`}>
                          {incident.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </div>
                    </div>

                    <p className="mt-1 text-sm text-gray-600 line-clamp-2">
                      {incident.description}
                    </p>

                    {/* Metadata */}
                    <div className="mt-2 flex items-center space-x-4 text-xs text-gray-500">
                      <div className="flex items-center">
                        <CalendarIcon className="h-4 w-4 mr-1" />
                        Created {formatDistanceToNow(new Date(incident.createdAt), { addSuffix: true })}
                      </div>
                      
                      {incident.assignedTo && incident.assignedTo.length > 0 && (
                        <div className="flex items-center">
                          <UserGroupIcon className="h-4 w-4 mr-1" />
                          {incident.assignedTo.length} assigned
                        </div>
                      )}

                      {incident.tags && incident.tags.length > 0 && (
                        <div className="flex items-center">
                          <TagIcon className="h-4 w-4 mr-1" />
                          {incident.tags.slice(0, 2).join(', ')}
                          {incident.tags.length > 2 && ` +${incident.tags.length - 2}`}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Access Level Indicator */}
                {incident.accessLevel !== 'public' && (
                  <div className="ml-4">
                    <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
                      incident.accessLevel === 'confidential' 
                        ? 'bg-red-100 text-red-800' 
                        : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {incident.accessLevel}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};