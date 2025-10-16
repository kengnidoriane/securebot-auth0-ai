import { apiClient } from './api';

export interface Notification {
    id: string;
    userId: string;
    type: 'incident_created' | 'incident_updated' | 'critical_alert' | 'task_assigned' | 'comment_added';
    title: string;
    message: string;
    data?: any;
    priority: 'low' | 'medium' | 'high' | 'critical';
    read: boolean;
    createdAt: string;
    expiresAt?: string;
}

export interface NotificationPreferences {
    email: boolean;
    inApp: boolean;
    criticalOnly: boolean;
}

export interface NotificationResponse {
    notifications: Notification[];
    total: number;
    unread: number;
}

class NotificationService {
    async getNotifications(unreadOnly: boolean = false): Promise<NotificationResponse> {
        const params = unreadOnly ? '?unread=true' : '';
        const response = await apiClient.get(`/notifications${params}`);
        return response.data;
    }

    async markAsRead(notificationId: string): Promise<void> {
        await apiClient.patch(`/notifications/${notificationId}/read`);
    }

    async markAllAsRead(): Promise<void> {
        await apiClient.patch('/notifications/read-all');
    }

    async deleteNotification(notificationId: string): Promise<void> {
        await apiClient.delete(`/notifications/${notificationId}`);
    }

    async getPreferences(): Promise<NotificationPreferences> {
        const response = await apiClient.get('/notifications/preferences');
        return response.data;
    }

    async updatePreferences(preferences: NotificationPreferences): Promise<void> {
        await apiClient.put('/notifications/preferences', preferences);
    }

    async sendTestNotification(
        targetUserId?: string,
        type?: string,
        title?: string,
        message?: string,
        priority?: string
    ): Promise<void> {
        await apiClient.post('/notifications/test', {
            targetUserId,
            type,
            title,
            message,
            priority,
        });
    }

    // Helper methods for notification formatting
    formatTimeAgo(dateString: string): string {
        const date = new Date(dateString);
        const now = new Date();
        const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

        if (diffInSeconds < 60) {
            return 'Just now';
        } else if (diffInSeconds < 3600) {
            const minutes = Math.floor(diffInSeconds / 60);
            return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
        } else if (diffInSeconds < 86400) {
            const hours = Math.floor(diffInSeconds / 3600);
            return `${hours} hour${hours > 1 ? 's' : ''} ago`;
        } else if (diffInSeconds < 604800) {
            const days = Math.floor(diffInSeconds / 86400);
            return `${days} day${days > 1 ? 's' : ''} ago`;
        } else {
            return date.toLocaleDateString();
        }
    }

    getPriorityColor(priority: Notification['priority']): string {
        switch (priority) {
            case 'low':
                return 'text-green-600 bg-green-100';
            case 'medium':
                return 'text-yellow-600 bg-yellow-100';
            case 'high':
                return 'text-orange-600 bg-orange-100';
            case 'critical':
                return 'text-red-600 bg-red-100';
            default:
                return 'text-gray-600 bg-gray-100';
        }
    }

    getTypeIcon(type: Notification['type']): string {
        switch (type) {
            case 'incident_created':
                return '🚨';
            case 'incident_updated':
                return '📝';
            case 'critical_alert':
                return '⚠️';
            case 'task_assigned':
                return '📋';
            case 'comment_added':
                return '💬';
            default:
                return '📢';
        }
    }
}

export const notificationService = new NotificationService();