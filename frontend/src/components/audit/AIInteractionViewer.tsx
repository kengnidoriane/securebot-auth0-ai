import React, { useState, useEffect } from 'react';
import { auditService } from '../../services/auditService';
import { AIInteractionLog, AIInteractionLogFilter } from '../../types/audit';
import { LoadingSpinner } from '../common/LoadingSpinner';

export const AIInteractionViewer: React.FC = () => {
  const [logs, setLogs] = useState<AIInteractionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(25);
  
  // Filter state
  const [filters, setFilters] = useState<AIInteractionLogFilter>({
    limit: pageSize,
    offset: 0
  });
  
  // Form state for filters
  const [filterForm, setFilterForm] = useState({
    userId: '',
    sessionId: '',
    toolsUsed: '',
    startDate: '',
    endDate: ''
  });

  useEffect(() => {
    loadAIInteractionLogs();
  }, [filters]);

  const loadAIInteractionLogs = async () => {
    try {
      setLoading(true);
      const response = await auditService.getAIInteractionLogs(filters);
      setLogs(response.logs);
      setTotal(response.total);
      setError(null);
    } catch (err) {
      setError('Failed to load AI interaction logs');
      console.error('Error loading AI interaction logs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const newFilters: AIInteractionLogFilter = {
      limit: pageSize,
      offset: 0,
      userId: filterForm.userId || undefined,
      sessionId: filterForm.sessionId || undefined,
      toolsUsed: filterForm.toolsUsed ? filterForm.toolsUsed.split(',').map(t => t.trim()) : undefined,
      startDate: filterForm.startDate ? new Date(filterForm.startDate) : undefined,
      endDate: filterForm.endDate ? new Date(filterForm.endDate) : undefined
    };

    setFilters(newFilters);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setFilterForm({
      userId: '',
      sessionId: '',
      toolsUsed: '',
      startDate: '',
      endDate: ''
    });
    setFilters({ limit: pageSize, offset: 0 });
    setCurrentPage(1);
  };

  const handlePageChange = (page: number) => {
    const newOffset = (page - 1) * pageSize;
    setFilters({ ...filters, offset: newOffset });
    setCurrentPage(page);
  };

  const formatResponseTime = (ms: number): string => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const getResponseTimeColor = (ms: number): string => {
    if (ms < 1000) return 'text-green-600 bg-green-50';
    if (ms < 3000) return 'text-yellow-600 bg-yellow-50';
    return 'text-red-600 bg-red-50';
  };

  const totalPages = Math.ceil(total / pageSize);

  if (loading && logs.length === 0) {
    return (
      <div className="p-6">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">AI Interaction Logs</h2>

        {/* Filters */}
        <form onSubmit={handleFilterSubmit} className="bg-gray-50 p-4 rounded-lg">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                User ID
              </label>
              <input
                type="text"
                value={filterForm.userId}
                onChange={(e) => setFilterForm({ ...filterForm, userId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter user ID"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Session ID
              </label>
              <input
                type="text"
                value={filterForm.sessionId}
                onChange={(e) => setFilterForm({ ...filterForm, sessionId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Enter session ID"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tools Used
              </label>
              <input
                type="text"
                value={filterForm.toolsUsed}
                onChange={(e) => setFilterForm({ ...filterForm, toolsUsed: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., siem, ticketing"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Start Date
              </label>
              <input
                type="datetime-local"
                value={filterForm.startDate}
                onChange={(e) => setFilterForm({ ...filterForm, startDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                End Date
              </label>
              <input
                type="datetime-local"
                value={filterForm.endDate}
                onChange={(e) => setFilterForm({ ...filterForm, endDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex space-x-4 mt-4">
            <button
              type="submit"
              className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors"
            >
              Apply Filters
            </button>
            <button
              type="button"
              onClick={handleClearFilters}
              className="bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700 transition-colors"
            >
              Clear Filters
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {/* Results Summary */}
      <div className="mb-4 text-sm text-gray-600">
        Showing {logs.length} of {total} AI interactions
      </div>

      {/* AI Interaction Logs */}
      <div className="space-y-4">
        {logs.map((log) => (
          <div key={log.id} className="bg-white border border-gray-200 rounded-lg p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex-1">
                <div className="flex items-center space-x-4 mb-2">
                  <div className="text-sm text-gray-500">
                    {new Date(log.timestamp).toLocaleString()}
                  </div>
                  <div className="text-sm">
                    <span className="font-medium text-gray-900">
                      {log.user?.name || 'Unknown User'}
                    </span>
                    <span className="text-gray-500 ml-1">
                      ({log.user?.email || log.userId})
                    </span>
                  </div>
                  <div className="text-sm text-gray-500">
                    Session: {log.sessionId.substring(0, 8)}...
                  </div>
                </div>
                
                <div className="flex items-center space-x-4">
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getResponseTimeColor(log.responseTime)}`}>
                    {formatResponseTime(log.responseTime)}
                  </span>
                  
                  {log.toolsUsed.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {log.toolsUsed.map((tool, index) => (
                        <span
                          key={index}
                          className="inline-flex px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}
                  
                  {log.knowledgeAccessed.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {log.knowledgeAccessed.map((kb, index) => (
                        <span
                          key={index}
                          className="inline-flex px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded-full"
                        >
                          KB: {kb}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h4 className="text-sm font-medium text-gray-900 mb-2">Query</h4>
                <div className="bg-gray-50 p-3 rounded-md">
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {log.query}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-medium text-gray-900 mb-2">Response</h4>
                <div className="bg-blue-50 p-3 rounded-md">
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {log.response.length > 500 
                      ? `${log.response.substring(0, 500)}...` 
                      : log.response
                    }
                  </p>
                  {log.response.length > 500 && (
                    <details className="mt-2">
                      <summary className="text-blue-600 hover:text-blue-800 cursor-pointer text-sm">
                        Show full response
                      </summary>
                      <p className="text-sm text-gray-700 whitespace-pre-wrap mt-2">
                        {log.response}
                      </p>
                    </details>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {logs.length === 0 && !loading && (
        <div className="text-center py-8 text-gray-500">
          No AI interactions found matching the current filters.
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <div className="text-sm text-gray-700">
            Page {currentPage} of {totalPages}
          </div>
          <div className="flex space-x-2">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="mt-4 flex justify-center">
          <LoadingSpinner />
        </div>
      )}
    </div>
  );
};