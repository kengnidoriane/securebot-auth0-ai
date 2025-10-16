import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { 
  PlusIcon, 
  FunnelIcon, 
  MagnifyingGlassIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon
} from '@heroicons/react/24/outline';

import { IncidentService } from '../services/incidentService';
import { websocketService } from '../services/websocket';
import { useAuth } from '../contexts/AuthContext';
import { Incident, IncidentFilter } from '../types/incident';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { IncidentList } from '../components/incidents/IncidentList';
import { IncidentFilters } from '../components/incidents/IncidentFilters';
import { CreateIncidentModal } from '../components/incidents/CreateIncidentModal';
import { IncidentStats } from '../components/incidents/IncidentStats';

const incidentService = new IncidentService();

export const IncidentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [filters, setFilters] = useState<IncidentFilter>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState<any>(null);

  // Load incidents
  const loadIncidents = async (currentFilters?: IncidentFilter) => {
    try {
      setLoading(true);
      const filterParams = { ...filters, ...currentFilters };
      if (searchTerm) {
        filterParams.search = searchTerm;
      }
      
      const response = await incidentService.getIncidents(filterParams);
      if (response.success) {
        setIncidents(response.data);
      } else {
        toast.error('Failed to load incidents');
      }
    } catch (error) {
      console.error('Error loading incidents:', error);
      toast.error('Failed to load incidents');
    } finally {
      setLoading(false);
    }
  };

  // Load stats
  const loadStats = async () => {
    try {
      const response = await incidentService.getIncidentStats();
      if (response.success) {
        setStats(response.data);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  useEffect(() => {
    loadIncidents();
    loadStats();
  }, []);

  useEffect(() => {
    const delayedSearch = setTimeout(() => {
      if (searchTerm !== undefined) {
        loadIncidents();
      }
    }, 300);

    return () => clearTimeout(delayedSearch);
  }, [searchTerm, filters]);

  // WebSocket for real-time updates
  useEffect(() => {
    const handleIncidentUpdate = (updatedIncident: Incident) => {
      setIncidents(prev => 
        prev.map(incident => 
          incident.id === updatedIncident.id ? updatedIncident : incident
        )
      );
      toast.success(`Incident "${updatedIncident.title}" updated`);
    };

    const handleNewIncident = (newIncident: Incident) => {
      setIncidents(prev => [newIncident, ...prev]);
      toast.success(`New incident created: "${newIncident.title}"`);
    };

    // Set up WebSocket listeners
    if (websocketService) {
      websocketService.socket?.on('incident:updated', handleIncidentUpdate);
      websocketService.socket?.on('incident:created', handleNewIncident);
      websocketService.socket?.emit('join_room', 'incidents');
    }

    return () => {
      if (websocketService) {
        websocketService.socket?.off('incident:updated', handleIncidentUpdate);
        websocketService.socket?.off('incident:created', handleNewIncident);
        websocketService.socket?.emit('leave_room', 'incidents');
      }
    };
  }, []);

  const handleFilterChange = (newFilters: IncidentFilter) => {
    setFilters(newFilters);
  };

  const handleIncidentClick = (incident: Incident) => {
    navigate(`/incidents/${incident.id}`);
  };

  const handleCreateIncident = async (incidentData: any) => {
    try {
      const response = await incidentService.createIncident(incidentData);
      if (response.success) {
        setShowCreateModal(false);
        loadIncidents();
        toast.success('Incident created successfully');
      } else {
        toast.error('Failed to create incident');
      }
    } catch (error) {
      console.error('Error creating incident:', error);
      toast.error('Failed to create incident');
    }
  };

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

  if (loading && incidents.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Incident Management</h1>
          <p className="text-gray-600">Monitor and manage security incidents</p>
        </div>
        
        {hasPermission('incidents:create') && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <PlusIcon className="h-4 w-4 mr-2" />
            New Incident
          </button>
        )}
      </div>

      {/* Stats */}
      {stats && <IncidentStats stats={stats} />}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <div className="relative">
            <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search incidents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>
        
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          <FunnelIcon className="h-4 w-4 mr-2" />
          Filters
        </button>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <IncidentFilters
          filters={filters}
          onFiltersChange={handleFilterChange}
          onClose={() => setShowFilters(false)}
        />
      )}

      {/* Incident List */}
      <IncidentList
        incidents={incidents}
        loading={loading}
        onIncidentClick={handleIncidentClick}
        getSeverityIcon={getSeverityIcon}
        getStatusIcon={getStatusIcon}
      />

      {/* Create Incident Modal */}
      {showCreateModal && (
        <CreateIncidentModal
          onClose={() => setShowCreateModal(false)}
          onSubmit={handleCreateIncident}
        />
      )}
    </div>
  );
};