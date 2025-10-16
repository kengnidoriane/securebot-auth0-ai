import React, { useState } from 'react';
import { 
  Filter, 
  X, 
  ChevronDown,
  Shield,
  Calendar,
  User,
  Tag
} from 'lucide-react';

import { DocumentFilter } from '../../services/documentService';

interface DocumentFiltersProps {
  filters: DocumentFilter;
  onFiltersChange: (filters: DocumentFilter) => void;
}

export const DocumentFilters: React.FC<DocumentFiltersProps> = ({
  filters,
  onFiltersChange,
}) => {
  const [showFilters, setShowFilters] = useState(false);
  const [tempFilters, setTempFilters] = useState<DocumentFilter>(filters);

  const classifications = [
    { value: 'public', label: 'Public', color: 'text-green-600' },
    { value: 'internal', label: 'Internal', color: 'text-blue-600' },
    { value: 'confidential', label: 'Confidential', color: 'text-yellow-600' },
    { value: 'restricted', label: 'Restricted', color: 'text-red-600' },
  ];

  const handleFilterChange = (key: keyof DocumentFilter, value: any) => {
    setTempFilters((prev: DocumentFilter) => ({
      ...prev,
      [key]: value,
    }));
  };

  const applyFilters = () => {
    onFiltersChange(tempFilters);
    setShowFilters(false);
  };

  const clearFilters = () => {
    const clearedFilters: DocumentFilter = {};
    setTempFilters(clearedFilters);
    onFiltersChange(clearedFilters);
    setShowFilters(false);
  };

  const getActiveFilterCount = () => {
    return Object.values(filters).filter(value => 
      value !== undefined && value !== '' && 
      (Array.isArray(value) ? value.length > 0 : true)
    ).length;
  };

  const activeFilterCount = getActiveFilterCount();

  return (
    <div className="mt-4">
      <button
        onClick={() => setShowFilters(!showFilters)}
        className="flex items-center space-x-2 text-gray-600 hover:text-gray-800 text-sm"
      >
        <Filter className="w-4 h-4" />
        <span>Filters</span>
        {activeFilterCount > 0 && (
          <span className="bg-primary-100 text-primary-800 px-2 py-0.5 rounded-full text-xs">
            {activeFilterCount}
          </span>
        )}
        <ChevronDown className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
      </button>

      {showFilters && (
        <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Classification Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Shield className="w-4 h-4 inline mr-1" />
                Classification
              </label>
              <select
                value={tempFilters.classification || ''}
                onChange={(e) => handleFilterChange('classification', e.target.value || undefined)}
                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
              >
                <option value="">All Classifications</option>
                {classifications.map((classification) => (
                  <option key={classification.value} value={classification.value}>
                    {classification.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Uploaded By Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <User className="w-4 h-4 inline mr-1" />
                Uploaded By
              </label>
              <input
                type="text"
                value={tempFilters.uploadedBy || ''}
                onChange={(e) => handleFilterChange('uploadedBy', e.target.value || undefined)}
                placeholder="Enter username or email..."
                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
              />
            </div>

            {/* Incident ID Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Calendar className="w-4 h-4 inline mr-1" />
                Incident ID
              </label>
              <input
                type="text"
                value={tempFilters.incidentId || ''}
                onChange={(e) => handleFilterChange('incidentId', e.target.value || undefined)}
                placeholder="Enter incident ID..."
                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
              />
            </div>

            {/* Tags Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Tag className="w-4 h-4 inline mr-1" />
                Tags
              </label>
              <input
                type="text"
                value={tempFilters.tags?.join(', ') || ''}
                onChange={(e) => {
                  const tags = e.target.value
                    .split(',')
                    .map(tag => tag.trim())
                    .filter(tag => tag.length > 0);
                  handleFilterChange('tags', tags.length > 0 ? tags : undefined);
                }}
                placeholder="Enter tags (comma-separated)..."
                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
              />
            </div>
          </div>

          {/* Pagination Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Results per page
              </label>
              <select
                value={tempFilters.limit || 50}
                onChange={(e) => handleFilterChange('limit', parseInt(e.target.value))}
                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Offset
              </label>
              <input
                type="number"
                min="0"
                value={tempFilters.offset || 0}
                onChange={(e) => handleFilterChange('offset', parseInt(e.target.value) || 0)}
                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end space-x-3 mt-4 pt-4 border-t border-gray-200">
            <button
              onClick={clearFilters}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
            >
              Clear All
            </button>
            <button
              onClick={applyFilters}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm"
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}

      {/* Active Filters Display */}
      {activeFilterCount > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {filters.classification && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800">
              Classification: {filters.classification}
              <button
                onClick={() => onFiltersChange({ ...filters, classification: undefined })}
                className="ml-1 text-blue-600 hover:text-blue-800"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          
          {filters.uploadedBy && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-green-100 text-green-800">
              Uploaded by: {filters.uploadedBy}
              <button
                onClick={() => onFiltersChange({ ...filters, uploadedBy: undefined })}
                className="ml-1 text-green-600 hover:text-green-800"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          
          {filters.incidentId && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-purple-100 text-purple-800">
              Incident: {filters.incidentId}
              <button
                onClick={() => onFiltersChange({ ...filters, incidentId: undefined })}
                className="ml-1 text-purple-600 hover:text-purple-800"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          
          {filters.tags && filters.tags.length > 0 && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-yellow-100 text-yellow-800">
              Tags: {filters.tags.join(', ')}
              <button
                onClick={() => onFiltersChange({ ...filters, tags: undefined })}
                className="ml-1 text-yellow-600 hover:text-yellow-800"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
};