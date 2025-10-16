import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { 
  X, 
  Download, 
  FileText, 
  Calendar,
  User,
  Tag,
  Shield,
  Brain,
  AlertCircle,
  CheckCircle,
  Clock
} from 'lucide-react';

import { Document } from '../../types';
import { DocumentService, DocumentAnalysis } from '../../services/documentService';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface DocumentViewerProps {
  document: Document;
  onClose: () => void;
}

const documentService = new DocumentService();

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  document,
  onClose,
}) => {
  const [analysis, setAnalysis] = useState<DocumentAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getClassificationColor = (classification: string) => {
    switch (classification) {
      case 'public':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'internal':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'confidential':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'restricted':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.8) return 'text-green-600';
    if (confidence >= 0.6) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getConfidenceIcon = (confidence: number) => {
    if (confidence >= 0.8) return <CheckCircle className="w-4 h-4" />;
    if (confidence >= 0.6) return <Clock className="w-4 h-4" />;
    return <AlertCircle className="w-4 h-4" />;
  };

  const handleDownload = async () => {
    try {
      const blob = await documentService.downloadDocument(document.id);
      if (blob) {
        const url = window.URL.createObjectURL(blob);
        const a = window.document.createElement('a');
        a.href = url;
        a.download = document.filename;
        window.document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        window.document.body.removeChild(a);
        toast.success('Document downloaded successfully');
      } else {
        toast.error('Failed to download document');
      }
    } catch (error) {
      toast.error('Failed to download document');
    }
  };

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const response = await documentService.analyzeDocument(document.id);
      if (response.success && response.data) {
        setAnalysis(response.data);
        setShowAnalysis(true);
        toast.success('Document analysis completed');
      } else {
        toast.error(response.error || 'Failed to analyze document');
      }
    } catch (error) {
      toast.error('Failed to analyze document');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <div className="flex items-center space-x-3">
            <FileText className="w-6 h-6 text-gray-600" />
            <div>
              <h2 className="text-xl font-semibold text-gray-900">{document.filename}</h2>
              <p className="text-sm text-gray-500">{document.contentType}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handleDownload}
              className="text-gray-600 hover:text-gray-800 p-2 rounded-lg hover:bg-gray-100"
              title="Download document"
            >
              <Download className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-2 rounded-lg hover:bg-gray-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-6 space-y-6">
            {/* Document Metadata */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Document Information</h3>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Shield className="w-4 h-4 text-gray-500" />
                      <span className="text-sm text-gray-600">Classification:</span>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getClassificationColor(document.classification)}`}>
                        {document.classification.charAt(0).toUpperCase() + document.classification.slice(1)}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <FileText className="w-4 h-4 text-gray-500" />
                      <span className="text-sm text-gray-600">Size:</span>
                      <span className="text-sm text-gray-900">{formatFileSize(document.size)}</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Calendar className="w-4 h-4 text-gray-500" />
                      <span className="text-sm text-gray-600">Uploaded:</span>
                      <span className="text-sm text-gray-900">{formatDate(document.uploadedAt)}</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <User className="w-4 h-4 text-gray-500" />
                      <span className="text-sm text-gray-600">Uploaded by:</span>
                      <span className="text-sm text-gray-900">{document.uploadedBy}</span>
                    </div>
                  </div>
                </div>

                {/* Tags */}
                {document.tags.length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-2 flex items-center">
                      <Tag className="w-4 h-4 mr-1" />
                      Tags
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {document.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Access Control */}
                {document.accessControlList.length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-2">Access Control</h4>
                    <div className="space-y-1">
                      {document.accessControlList.map((acl) => (
                        <div key={acl} className="text-xs text-gray-600 bg-gray-50 px-2 py-1 rounded">
                          {acl}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* AI Analysis Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-medium text-gray-900 flex items-center">
                    <Brain className="w-5 h-5 mr-2 text-purple-600" />
                    AI Analysis
                  </h3>
                  <button
                    onClick={handleAnalyze}
                    disabled={analyzing}
                    className="bg-purple-600 text-white px-3 py-1.5 rounded-lg hover:bg-purple-700 disabled:opacity-50 text-sm flex items-center space-x-1"
                  >
                    {analyzing ? (
                      <>
                        <LoadingSpinner size="sm" />
                        <span>Analyzing...</span>
                      </>
                    ) : (
                      <>
                        <Brain className="w-4 h-4" />
                        <span>Analyze Document</span>
                      </>
                    )}
                  </button>
                </div>

                {analysis && showAnalysis && (
                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 space-y-4">
                    {/* Confidence Score */}
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-700">Analysis Confidence</span>
                      <div className={`flex items-center space-x-1 ${getConfidenceColor(analysis.confidence)}`}>
                        {getConfidenceIcon(analysis.confidence)}
                        <span className="text-sm font-medium">
                          {Math.round(analysis.confidence * 100)}%
                        </span>
                      </div>
                    </div>

                    {/* Summary */}
                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-2">Summary</h4>
                      <p className="text-sm text-gray-700">{analysis.summary}</p>
                    </div>

                    {/* Key Findings */}
                    {analysis.keyFindings.length > 0 && (
                      <div>
                        <h4 className="text-sm font-medium text-gray-900 mb-2">Key Findings</h4>
                        <ul className="space-y-1">
                          {analysis.keyFindings.map((finding: string, index: number) => (
                            <li key={index} className="text-sm text-gray-700 flex items-start">
                              <span className="w-1.5 h-1.5 bg-purple-400 rounded-full mt-2 mr-2 flex-shrink-0"></span>
                              {finding}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Security Relevance */}
                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-2">Security Relevance</h4>
                      <p className="text-sm text-gray-700">{analysis.securityRelevance}</p>
                    </div>

                    {/* Recommended Actions */}
                    {analysis.recommendedActions.length > 0 && (
                      <div>
                        <h4 className="text-sm font-medium text-gray-900 mb-2">Recommended Actions</h4>
                        <ul className="space-y-1">
                          {analysis.recommendedActions.map((action: string, index: number) => (
                            <li key={index} className="text-sm text-gray-700 flex items-start">
                              <span className="w-1.5 h-1.5 bg-green-400 rounded-full mt-2 mr-2 flex-shrink-0"></span>
                              {action}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Tools Used */}
                    {analysis.toolsUsed.length > 0 && (
                      <div>
                        <h4 className="text-sm font-medium text-gray-900 mb-2">Analysis Tools</h4>
                        <div className="flex flex-wrap gap-1">
                          {analysis.toolsUsed.map((tool: string) => (
                            <span
                              key={tool}
                              className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-700"
                            >
                              {tool}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Filtered Content Warning */}
                    {analysis.filteredContent && (
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                        <div className="flex items-center space-x-2">
                          <AlertCircle className="w-4 h-4 text-yellow-600" />
                          <span className="text-sm font-medium text-yellow-800">
                            Content Filtered
                          </span>
                        </div>
                        <p className="text-xs text-yellow-700 mt-1">
                          Some content was filtered based on your access level. Contact an administrator for full analysis.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {!analysis && !analyzing && (
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-center">
                    <Brain className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-600">
                      Click "Analyze Document" to get AI-powered insights about this document's security relevance and key findings.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Document Preview Placeholder */}
            <div className="border border-gray-200 rounded-lg p-8 text-center bg-gray-50">
              <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">Document Preview</h3>
              <p className="text-gray-500 mb-4">
                Document preview is not available for this file type. Download the document to view its contents.
              </p>
              <button
                onClick={handleDownload}
                className="bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 flex items-center space-x-2 mx-auto"
              >
                <Download className="w-4 h-4" />
                <span>Download Document</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};