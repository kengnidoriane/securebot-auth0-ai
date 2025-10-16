import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  ArrowLeft,
  Edit,
  Trash2
} from 'lucide-react';

import { IncidentService } from '../services/incidentService';
import { websocketService } from '../services/websocket';
import { useAuth } from '../contexts/AuthContext';
import { Incident, IncidentTask, IncidentComment } from '../types/incident';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { IncidentHeader } from '../components/incidents/IncidentHeader';
import { IncidentTasks } from '../components/incidents/IncidentTasks';
import { IncidentComments } from '../components/incidents/IncidentComments';
import { EditIncidentModal } from '../components/incidents/EditIncidentModal';

const incidentService = new IncidentService();

export const IncidentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  
  const [incident, setIncident] = useState<Incident | null>(null);
  const [tasks, setTasks] = useState<IncidentTask[]>([]);
  const [comments, setComments] = useState<IncidentComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'tasks' | 'comments'>('overview');

  // Load incident data
  const loadIncident = async () => {
    if (!id) return;
    
    try {
      const response = await incidentService.getIncident(id);
      if (response.success && response.data) {
        setIncident(response.data);
      } else {
        toast.error('Failed to load incident');
        navigate('/incidents');
      }
    } catch (error) {
      console.error('Error loading incident:', error);
      toast.error('Failed to load incident');
      navigate('/incidents');
    }
  };

  // Load tasks
  const loadTasks = async () => {
    if (!id) return;
    
    try {
      const response = await incidentService.getIncidentTasks(id);
      if (response.success && response.data) {
        setTasks(response.data);
      }
    } catch (error) {
      console.error('Error loading tasks:', error);
    }
  };

  // Load comments
  const loadComments = async () => {
    if (!id) return;
    
    try {
      const response = await incidentService.getIncidentComments(id);
      if (response.success && response.data) {
        setComments(response.data);
      }
    } catch (error) {
      console.error('Error loading comments:', error);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        loadIncident(),
        loadTasks(),
        loadComments()
      ]);
      setLoading(false);
    };

    loadData();
  }, [id]);

  // WebSocket for real-time updates
  useEffect(() => {
    if (!id) return;

    const handleIncidentUpdate = (updatedIncident: Incident) => {
      if (updatedIncident.id === id) {
        setIncident(updatedIncident);
        toast.success('Incident updated');
      }
    };

    const handleTaskUpdate = (updatedTask: IncidentTask) => {
      if (updatedTask.incidentId === id) {
        setTasks(prev => 
          prev.map(task => 
            task.id === updatedTask.id ? updatedTask : task
          )
        );
      }
    };

    const handleNewTask = (newTask: IncidentTask) => {
      if (newTask.incidentId === id) {
        setTasks(prev => [...prev, newTask]);
      }
    };

    const handleNewComment = (newComment: IncidentComment) => {
      if (newComment.incidentId === id) {
        setComments(prev => [...prev, newComment]);
      }
    };

    // Set up WebSocket listeners
    websocketService.onIncidentUpdate(handleIncidentUpdate);
    websocketService.onIncidentTaskUpdate(handleTaskUpdate);
    websocketService.onIncidentTaskCreate(handleNewTask);
    websocketService.onIncidentCommentCreate(handleNewComment);
    websocketService.joinIncidentRoom(`incident:${id}`);

    return () => {
      websocketService.offIncidentUpdate(handleIncidentUpdate);
      websocketService.offIncidentTaskUpdate(handleTaskUpdate);
      websocketService.offIncidentTaskCreate(handleNewTask);
      websocketService.offIncidentCommentCreate(handleNewComment);
      websocketService.leaveIncidentRoom(`incident:${id}`);
    };
  }, [id]);

  const handleUpdateIncident = async (updateData: any) => {
    if (!incident) return;

    try {
      const response = await incidentService.updateIncident(incident.id, updateData);
      if (response.success) {
        setIncident(response.data);
        setShowEditModal(false);
        toast.success('Incident updated successfully');
      } else {
        toast.error('Failed to update incident');
      }
    } catch (error) {
      console.error('Error updating incident:', error);
      toast.error('Failed to update incident');
    }
  };

  const handleDeleteIncident = async () => {
    if (!incident) return;
    
    if (window.confirm('Are you sure you want to delete this incident?')) {
      try {
        const response = await incidentService.deleteIncident(incident.id);
        if (response.success) {
          toast.success('Incident deleted successfully');
          navigate('/incidents');
        } else {
          toast.error('Failed to delete incident');
        }
      } catch (error) {
        console.error('Error deleting incident:', error);
        toast.error('Failed to delete incident');
      }
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!incident) {
    return (
      <div className="text-center py-12">
        <h3 className="text-lg font-medium text-gray-900">Incident not found</h3>
        <p className="text-gray-600">The incident you're looking for doesn't exist or you don't have access to it.</p>
      </div>
    );
  }

  const tabs = [
    { id: 'overview', name: 'Overview', count: null },
    { id: 'tasks', name: 'Tasks', count: tasks.length },
    { id: 'comments', name: 'Comments', count: comments.length }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/incidents')}
            className="p-2 text-gray-400 hover:text-gray-500"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{incident.title}</h1>
            <p className="text-gray-600">Incident #{incident.id.slice(-8)}</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {hasPermission('incidents:update') && (
            <button
              onClick={() => setShowEditModal(true)}
              className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              <Edit className="h-4 w-4 mr-2" />
              Edit
            </button>
          )}
          
          {hasPermission('incidents:delete') && (
            <button
              onClick={handleDeleteIncident}
              className="inline-flex items-center px-3 py-2 border border-red-300 shadow-sm text-sm leading-4 font-medium rounded-md text-red-700 bg-white hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Incident Header */}
      <IncidentHeader incident={incident} />

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab.name}
              {tab.count !== null && (
                <span className={`ml-2 py-0.5 px-2 rounded-full text-xs ${
                  activeTab === tab.id
                    ? 'bg-blue-100 text-blue-600'
                    : 'bg-gray-100 text-gray-900'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'overview' && (
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Description</h3>
            <p className="text-gray-700 whitespace-pre-wrap">{incident.description}</p>
            
            {incident.tags && incident.tags.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-medium text-gray-900 mb-2">Tags</h4>
                <div className="flex flex-wrap gap-2">
                  {incident.tags.map(tag => (
                    <span
                      key={tag}
                      className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'tasks' && (
          <IncidentTasks
            incidentId={incident.id}
            tasks={tasks}
            onTaskUpdate={loadTasks}
          />
        )}

        {activeTab === 'comments' && (
          <IncidentComments
            incidentId={incident.id}
            comments={comments}
            onCommentAdd={loadComments}
          />
        )}
      </div>

      {/* Edit Modal */}
      {showEditModal && (
        <EditIncidentModal
          incident={incident}
          onClose={() => setShowEditModal(false)}
          onSubmit={handleUpdateIncident}
        />
      )}
    </div>
  );
};