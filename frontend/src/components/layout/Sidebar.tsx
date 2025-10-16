import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  MessageSquare, 
  AlertTriangle, 
  FileText, 
  BarChart3, 
  Settings,
  Shield
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface NavItem {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  requiredRoles?: string[];
}

const navItems: NavItem[] = [
  {
    to: '/chat',
    icon: MessageSquare,
    label: 'AI Assistant',
  },
  {
    to: '/incidents',
    icon: AlertTriangle,
    label: 'Incidents',
  },
  {
    to: '/documents',
    icon: FileText,
    label: 'Documents',
  },
  {
    to: '/analytics',
    icon: BarChart3,
    label: 'Analytics',
    requiredRoles: ['incident_manager', 'security_admin'],
  },
  {
    to: '/audit',
    icon: Shield,
    label: 'Audit Logs',
    requiredRoles: ['security_admin'],
  },
  {
    to: '/settings',
    icon: Settings,
    label: 'Settings',
  },
];

export const Sidebar: React.FC = () => {
  const { user } = useAuth();

  const hasAccess = (requiredRoles?: string[]) => {
    if (!requiredRoles || !user) return true;
    return requiredRoles.includes(user.role.role);
  };

  return (
    <aside className="w-64 bg-white border-r border-gray-200 min-h-screen">
      <nav className="p-4 space-y-2">
        {navItems.map((item) => {
          if (!hasAccess(item.requiredRoles)) return null;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-primary-50 text-primary-700 border-r-2 border-primary-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              <span className="font-medium">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {user && (
        <div className="absolute bottom-4 left-4 right-4">
          <div className="bg-gray-50 rounded-lg p-3">
            <div className="text-xs text-gray-500 mb-1">Current Role</div>
            <div className="text-sm font-medium text-gray-900">
              {user.role.role.split('_').map(word => 
                word.charAt(0).toUpperCase() + word.slice(1)
              ).join(' ')}
            </div>
            <div className="text-xs text-gray-500 mt-1">
              Department: {user.department}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};