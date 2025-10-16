import React from 'react';
import {
    FileText,
    Download,
    Eye,
    Trash2,
    Calendar,
    User,
    Tag,
    Shield
} from 'lucide-react';

import { Document } from '../../types';

interface DocumentListProps {
    documents: Document[];
    onView: (document: Document) => void;
    onDownload: (document: Document) => void;
    onDelete: (document: Document) => void;
    getClassificationColor: (classification: string) => string;
    formatFileSize: (bytes: number) => string;
}

export const DocumentList: React.FC<DocumentListProps> = ({
    documents,
    onView,
    onDownload,
    onDelete,
    getClassificationColor,
    formatFileSize,
}) => {
    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const getFileIcon = (contentType: string) => {
        if (contentType.includes('pdf')) {
            return <FileText className="w-8 h-8 text-red-500" />;
        } else if (contentType.includes('word') || contentType.includes('document')) {
            return <FileText className="w-8 h-8 text-blue-500" />;
        } else if (contentType.includes('image')) {
            return <FileText className="w-8 h-8 text-green-500" />;
        } else {
            return <FileText className="w-8 h-8 text-gray-500" />;
        }
    };

    if (documents.length === 0) {
        return (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No documents found</h3>
                <p className="text-gray-500">
                    Upload your first document or adjust your search filters to see results.
                </p>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Document
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Classification
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Size
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Uploaded
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Tags
                            </th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {documents.map((document) => (
                            <tr key={document.id} className="hover:bg-gray-50">
                                <td className="px-6 py-4 whitespace-nowrap">
                                    <div className="flex items-center">
                                        <div className="flex-shrink-0">
                                            {getFileIcon(document.contentType)}
                                        </div>
                                        <div className="ml-4">
                                            <div className="text-sm font-medium text-gray-900">
                                                {document.filename}
                                            </div>
                                            <div className="text-sm text-gray-500">
                                                {document.contentType}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getClassificationColor(document.classification)}`}>
                                        <Shield className="w-3 h-3 mr-1" />
                                        {document.classification.charAt(0).toUpperCase() + document.classification.slice(1)}
                                    </span>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                    {formatFileSize(document.size)}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                    <div className="text-sm text-gray-900">
                                        <div className="flex items-center">
                                            <Calendar className="w-4 h-4 text-gray-400 mr-1" />
                                            {formatDate(document.uploadedAt)}
                                        </div>
                                        <div className="flex items-center mt-1">
                                            <User className="w-4 h-4 text-gray-400 mr-1" />
                                            <span className="text-xs text-gray-500">{document.uploadedBy}</span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-wrap gap-1">
                                        {document.tags.slice(0, 3).map((tag) => (
                                            <span
                                                key={tag}
                                                className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-100 text-blue-800"
                                            >
                                                <Tag className="w-3 h-3 mr-1" />
                                                {tag}
                                            </span>
                                        ))}
                                        {document.tags.length > 3 && (
                                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-600">
                                                +{document.tags.length - 3} more
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                    <div className="flex items-center justify-end space-x-2">
                                        <button
                                            onClick={() => onView(document)}
                                            className="text-blue-600 hover:text-blue-900 p-1 rounded"
                                            title="View document"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => onDownload(document)}
                                            className="text-green-600 hover:text-green-900 p-1 rounded"
                                            title="Download document"
                                        >
                                            <Download className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => onDelete(document)}
                                            className="text-red-600 hover:text-red-900 p-1 rounded"
                                            title="Delete document"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};