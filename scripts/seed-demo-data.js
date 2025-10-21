/**
 * Demo Data Seeding Script for SecureBot
 * Creates realistic incident data, documents, and user scenarios for demonstration
 */

const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

// Demo users with different roles
const demoUsers = [
  {
    id: 'demo-analyst-1',
    auth0Id: 'auth0|demo-analyst-1',
    email: 'sarah.analyst@securebot-demo.com',
    name: 'Sarah Chen',
    role: 'security_analyst',
    department: 'Security Operations',
  },
  {
    id: 'demo-manager-1',
    auth0Id: 'auth0|demo-manager-1',
    email: 'mike.manager@securebot-demo.com',
    name: 'Mike Rodriguez',
    role: 'incident_manager',
    department: 'Security Operations',
  },
  {
    id: 'demo-admin-1',
    auth0Id: 'auth0|demo-admin-1',
    email: 'admin@securebot-demo.com',
    name: 'Alex Thompson',
    role: 'security_admin',
    department: 'Security Administration',
  }
];

// Demo incidents with varying severity and status
const demoIncidents = [
  {
    id: 'incident-001',
    title: 'Suspicious Login Activity from Foreign IP',
    description: 'Multiple failed login attempts detected from IP addresses in Eastern Europe, followed by successful authentication using compromised credentials.',
    severity: 'high',
    status: 'investigating',
    assignedTo: ['demo-analyst-1', 'demo-manager-1'],
    createdBy: 'demo-analyst-1',
    accessLevel: 'restricted',
    metadata: {
      sourceIPs: ['185.220.101.42', '185.220.102.8'],
      affectedUsers: ['john.doe@company.com', 'jane.smith@company.com'],
      detectionTime: '2024-01-15T14:30:00Z',
      lastActivity: '2024-01-15T16:45:00Z'
    }
  },
  {
    id: 'incident-002',
    title: 'Malware Detection on Executive Workstation',
    description: 'Advanced persistent threat (APT) malware discovered on CEO workstation. Potential data exfiltration detected.',
    severity: 'critical',
    status: 'open',
    assignedTo: ['demo-manager-1', 'demo-admin-1'],
    createdBy: 'demo-manager-1',
    accessLevel: 'confidential',
    metadata: {
      affectedHost: 'CEO-LAPTOP-001',
      malwareFamily: 'Cobalt Strike',
      firstSeen: '2024-01-16T09:15:00Z',
      dataExfiltrated: '~2.3GB',
      c2Servers: ['malicious-domain.com', '192.168.1.100']
    }
  },
  {
    id: 'incident-003',
    title: 'Phishing Campaign Targeting Finance Department',
    description: 'Coordinated phishing attack targeting finance team members with fake invoice attachments containing macro-enabled malware.',
    severity: 'medium',
    status: 'resolved',
    assignedTo: ['demo-analyst-1'],
    createdBy: 'demo-analyst-1',
    accessLevel: 'internal',
    metadata: {
      emailsSent: 47,
      usersClicked: 12,
      usersReported: 8,
      campaignDuration: '2024-01-10 to 2024-01-12',
      blockedDomains: ['fake-invoice-portal.net', 'secure-payment-update.org']
    }
  },
  {
    id: 'incident-004',
    title: 'Unauthorized Database Access Attempt',
    description: 'SQL injection attempts detected against customer database. No successful breach confirmed.',
    severity: 'low',
    status: 'closed',
    assignedTo: ['demo-analyst-1'],
    createdBy: 'demo-analyst-1',
    accessLevel: 'public',
    metadata: {
      targetDatabase: 'customer_db_prod',
      attackVectors: ['SQL injection', 'Authentication bypass'],
      sourceIP: '203.0.113.42',
      attemptCount: 156,
      blocked: true
    }
  }
];

// Demo incident tasks
const demoTasks = [
  // Tasks for incident-001
  {
    incidentId: 'incident-001',
    title: 'Analyze login patterns and geolocation data',
    description: 'Review authentication logs and correlate with geolocation intelligence to identify attack patterns.',
    assignedTo: 'demo-analyst-1',
    status: 'completed',
    priority: 1,
    dueDate: new Date('2024-01-16T18:00:00Z')
  },
  {
    incidentId: 'incident-001',
    title: 'Reset compromised user credentials',
    description: 'Force password reset for affected users and enable MFA if not already active.',
    assignedTo: 'demo-manager-1',
    status: 'in_progress',
    priority: 1,
    dueDate: new Date('2024-01-17T12:00:00Z')
  },
  {
    incidentId: 'incident-001',
    title: 'Block malicious IP ranges',
    description: 'Update firewall rules to block identified malicious IP addresses and ranges.',
    assignedTo: 'demo-analyst-1',
    status: 'pending',
    priority: 2,
    dueDate: new Date('2024-01-17T16:00:00Z')
  },
  
  // Tasks for incident-002
  {
    incidentId: 'incident-002',
    title: 'Isolate affected workstation',
    description: 'Immediately isolate CEO workstation from network to prevent lateral movement.',
    assignedTo: 'demo-admin-1',
    status: 'completed',
    priority: 1,
    dueDate: new Date('2024-01-16T10:00:00Z')
  },
  {
    incidentId: 'incident-002',
    title: 'Forensic imaging of workstation',
    description: 'Create bit-for-bit forensic image of the affected workstation for detailed analysis.',
    assignedTo: 'demo-manager-1',
    status: 'in_progress',
    priority: 1,
    dueDate: new Date('2024-01-17T14:00:00Z')
  },
  {
    incidentId: 'incident-002',
    title: 'Threat intelligence correlation',
    description: 'Correlate discovered IOCs with threat intelligence feeds to identify APT group and TTPs.',
    assignedTo: 'demo-analyst-1',
    status: 'pending',
    priority: 2,
    dueDate: new Date('2024-01-18T12:00:00Z')
  }
];

// Demo documents with different classification levels
const demoDocuments = [
  {
    id: 'doc-001',
    filename: 'incident-response-playbook.pdf',
    contentType: 'application/pdf',
    size: 2048576,
    uploadedBy: 'demo-admin-1',
    classification: 'internal',
    tags: ['playbook', 'incident-response', 'procedures'],
    accessControlList: ['security_analyst', 'incident_manager', 'security_admin'],
    content: 'Comprehensive incident response procedures including escalation paths, communication protocols, and technical response steps.'
  },
  {
    id: 'doc-002',
    filename: 'threat-intelligence-report-q1-2024.pdf',
    contentType: 'application/pdf',
    size: 5242880,
    uploadedBy: 'demo-manager-1',
    classification: 'confidential',
    tags: ['threat-intelligence', 'quarterly-report', 'apt-analysis'],
    accessControlList: ['incident_manager', 'security_admin'],
    content: 'Quarterly threat intelligence report covering emerging APT groups, new attack vectors, and recommended defensive measures.'
  },
  {
    id: 'doc-003',
    filename: 'security-awareness-training.pptx',
    contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    size: 15728640,
    uploadedBy: 'demo-analyst-1',
    classification: 'public',
    tags: ['training', 'awareness', 'phishing'],
    accessControlList: ['security_analyst', 'incident_manager', 'security_admin'],
    content: 'Security awareness training materials covering phishing recognition, password security, and incident reporting procedures.'
  },
  {
    id: 'doc-004',
    filename: 'executive-briefing-security-posture.docx',
    contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: 1048576,
    uploadedBy: 'demo-admin-1',
    classification: 'restricted',
    tags: ['executive', 'briefing', 'security-posture'],
    accessControlList: ['security_admin'],
    content: 'Executive briefing on current security posture, including risk assessment, budget requirements, and strategic recommendations.'
  }
];

// Demo audit logs
const demoAuditLogs = [
  {
    userId: 'demo-analyst-1',
    action: 'incident.view',
    resource: 'incident-001',
    success: true,
    details: { accessLevel: 'restricted', userRole: 'security_analyst' },
    ipAddress: '192.168.1.100',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  },
  {
    userId: 'demo-manager-1',
    action: 'document.upload',
    resource: 'doc-002',
    success: true,
    details: { classification: 'confidential', size: 5242880 },
    ipAddress: '192.168.1.101',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
  },
  {
    userId: 'demo-analyst-1',
    action: 'ai.chat',
    resource: 'session-001',
    success: true,
    details: { toolsUsed: ['siem_query'], knowledgeAccessed: ['incident-procedures'] },
    ipAddress: '192.168.1.100',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  }
];

async function seedDemoData() {
  console.log('🌱 Starting demo data seeding...');

  try {
    // Clear existing demo data
    console.log('🧹 Cleaning existing demo data...');
    await prisma.auditLog.deleteMany({ where: { userId: { startsWith: 'demo-' } } });
    await prisma.incidentTask.deleteMany({ where: { incidentId: { startsWith: 'incident-' } } });
    await prisma.incident.deleteMany({ where: { id: { startsWith: 'incident-' } } });
    await prisma.document.deleteMany({ where: { id: { startsWith: 'doc-' } } });
    await prisma.user.deleteMany({ where: { id: { startsWith: 'demo-' } } });

    // Seed users
    console.log('👥 Seeding demo users...');
    for (const user of demoUsers) {
      await prisma.user.create({
        data: {
          ...user,
          createdAt: new Date(),
          lastLogin: new Date()
        }
      });
    }

    // Seed incidents
    console.log('🚨 Seeding demo incidents...');
    for (const incident of demoIncidents) {
      await prisma.incident.create({
        data: {
          ...incident,
          createdAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000), // Random time in last 7 days
          updatedAt: new Date()
        }
      });
    }

    // Seed incident tasks
    console.log('📋 Seeding demo incident tasks...');
    for (const task of demoTasks) {
      await prisma.incidentTask.create({
        data: {
          ...task,
          id: `task-${Math.random().toString(36).substr(2, 9)}`,
          createdAt: new Date(Date.now() - Math.random() * 5 * 24 * 60 * 60 * 1000), // Random time in last 5 days
          updatedAt: new Date()
        }
      });
    }

    // Seed documents
    console.log('📄 Seeding demo documents...');
    for (const document of demoDocuments) {
      await prisma.document.create({
        data: {
          ...document,
          uploadedAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000), // Random time in last 30 days
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });
    }

    // Seed audit logs
    console.log('📊 Seeding demo audit logs...');
    for (const log of demoAuditLogs) {
      await prisma.auditLog.create({
        data: {
          ...log,
          id: `audit-${Math.random().toString(36).substr(2, 9)}`,
          timestamp: new Date(Date.now() - Math.random() * 24 * 60 * 60 * 1000) // Random time in last 24 hours
        }
      });
    }

    console.log('✅ Demo data seeding completed successfully!');
    console.log(`
📊 Demo Data Summary:
   👥 Users: ${demoUsers.length}
   🚨 Incidents: ${demoIncidents.length}
   📋 Tasks: ${demoTasks.length}
   📄 Documents: ${demoDocuments.length}
   📊 Audit Logs: ${demoAuditLogs.length}
    `);

  } catch (error) {
    console.error('❌ Error seeding demo data:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run seeding if called directly
if (require.main === module) {
  seedDemoData()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = { seedDemoData };