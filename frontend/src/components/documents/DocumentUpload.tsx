import React, { useState, useRef, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { 
  Upload, 
  X, 
  FileText, 
  Tag,
  Shield
} from 'lucide-react';

import { Document } from '../../types';
import { DocumentService, DocumentUploadData } from '../../services/documentService';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface DocumentUploadProps {
  onClose: () => void;
  onSuccess: (documents: Document[]) => void;
}

const documentService = new DocumentService();

export const DocumentUpload: React.FC<DocumentUploadProps> = ({
  onClose,
  onSuccess,
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [metadata, setMetadata] = useState<DocumentUploadData>({
    classification: 'internal',
    tags: [],
    incidentId: '',
    accessControlList: [],
  });
  const [newTag, setNewTag] = useState('');
  const [newAcl, setNewAcl] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFiles = Array.from(e.dataTransfer.files);
      setFiles(prev => [...prev, ...droppedFiles]);
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      setFiles(prev => [...prev, ...selectedFiles]);
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const addTag = () => {
    if (newTag.trim() && !metadata.tags?.includes(newTag.trim())) {
      setMetadata((prev: DocumentUploadData) => ({
        ...prev,
        tags: [...(prev.tags || []), newTag.trim()],
      }));
      setNewTag('');
    }
  };

  const removeTag = (tag: string) => {
    setMetadata((prev: DocumentUploadData) => ({
      ...prev,
      tags: prev.tags?.filter((t: string) => t !== tag) || [],
    }));
  };

  const addAcl = () => {
    if (newAcl.trim() && !metadata.accessControlList?.includes(newAcl.trim())) {
      setMetadata((prev: DocumentUploadData) => ({
        ...prev,
        accessControlList: [...(prev.accessControlList || []), newAcl.trim()],
      }));
      setNewAcl('');
    }
  };

  const removeAcl = (acl: string) => {
    setMetadata((prev: DocumentUploadData) => ({
      ...prev,
      accessControlList: prev.accessControlList?.filter((a: string) => a !== acl) || [],
    }));
  };

  const handleUpload = async () => {
    if (files.length === 0) {
      toast.error('Please select at least one file to upload');
      return;
    }

    setUploading(true);
    try {
      const response = await documentService.uploadDocuments(files, metadata);
      
      if (response.success && response.data) {
        onSuccess(response.data);
      } else {
        toast.error(response.error || 'Failed to upload documents');
      }
    } catch (error) {
      toast.error('Failed to upload documents');
    } finally {
      setUploading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900">Upload Documents</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* File Drop Zone */}
          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              dragActive
                ? 'border-primary-500 bg-primary-50'
                : 'border-gray-300 hover:border-gray-400'
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-lg font-medium text-gray-900 mb-2">
              Drop files here or click to browse
            </p>
            <p className="text-sm text-gray-500 mb-4">
              Supports PDF, DOC, DOCX, TXT, and image files
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700"
            >
              Select Files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="hidden"
              accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.gif"
            />
          </div>

          {/* Selected Files */}
          {files.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-medium text-gray-900">Selected Files ({files.length})</h3>
              <div className="max-h-32 overflow-y-auto space-y-2">
                {files.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-2 bg-gray-50 rounded-lg"
                  >
                    <div className="flex items-center space-x-2">
                      <FileText className="w-4 h-4 text-gray-500" />
                      <span className="text-sm text-gray-900">{file.name}</span>
                      <span className="text-xs text-gray-500">
                        ({formatFileSize(file.size)})
                      </span>
                    </div>
                    <button
                      onClick={() => removeFile(index)}
                      className="text-red-500 hover:text-red-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Classification */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Shield className="w-4 h-4 inline mr-1" />
              Classification Level
            </label>
            <select
              value={metadata.classification}
              onChange={(e) => setMetadata((prev: DocumentUploadData) => ({ ...prev, classification: e.target.value }))}
              className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option value="public">Public</option>
              <option value="internal">Internal</option>
              <option value="confidential">Confidential</option>
              <option value="restricted">Restricted</option>
            </select>
          </div>

          {/* Tags */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Tag className="w-4 h-4 inline mr-1" />
              Tags
            </label>
            <div className="flex space-x-2 mb-2">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && addTag()}
                placeholder="Add a tag..."
                className="flex-1 p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
              <button
                type="button"
                onClick={addTag}
                className="bg-gray-600 text-white px-3 py-2 rounded-lg hover:bg-gray-700"
              >
                Add
              </button>
            </div>
            {metadata.tags && metadata.tags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {metadata.tags.map((tag: string) => (
                  <span
                    key={tag}
                    className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs flex items-center space-x-1"
                  >
                    <span>{tag}</span>
                    <button
                      onClick={() => removeTag(tag)}
                      className="text-blue-600 hover:text-blue-800"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Access Control List */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Access Control (Optional)
            </label>
            <div className="flex space-x-2 mb-2">
              <input
                type="text"
                value={newAcl}
                onChange={(e) => setNewAcl(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && addAcl()}
                placeholder="Add user email or role..."
                className="flex-1 p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
              <button
                type="button"
                onClick={addAcl}
                className="bg-gray-600 text-white px-3 py-2 rounded-lg hover:bg-gray-700"
              >
                Add
              </button>
            </div>
            {metadata.accessControlList && metadata.accessControlList.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {metadata.accessControlList.map((acl: string) => (
                  <span
                    key={acl}
                    className="bg-green-100 text-green-800 px-2 py-1 rounded-full text-xs flex items-center space-x-1"
                  >
                    <span>{acl}</span>
                    <button
                      onClick={() => removeAcl(acl)}
                      className="text-green-600 hover:text-green-800"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Incident ID */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Link to Incident (Optional)
            </label>
            <input
              type="text"
              value={metadata.incidentId}
              onChange={(e) => setMetadata((prev: DocumentUploadData) => ({ ...prev, incidentId: e.target.value }))}
              placeholder="Enter incident ID..."
              className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end space-x-3 p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            disabled={uploading}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={uploading || files.length === 0}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 flex items-center space-x-2"
          >
            {uploading ? (
              <>
                <LoadingSpinner size="sm" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>Upload Documents</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};