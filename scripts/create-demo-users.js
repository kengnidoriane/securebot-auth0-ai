/**
 * Create Demo Auth0 Users Script
 * Creates demo users in Auth0 with appropriate roles and custom claims
 */

const axios = require('axios');
const dotenv = require('dotenv');

dotenv.config();

const demoUsers = [
  {
    email: 'sarah.analyst@securebot-demo.com',
    password: 'SecureBot2024!',
    name: 'Sarah Chen',
    given_name: 'Sarah',
    family_name: 'Chen',
    user_metadata: {
      role: 'security_analyst',
      department: 'Security Operations',
      demo_user: true
    },
    app_metadata: {
      roles: ['security_analyst'],
      permissions: [
        'siem:basic_query',
        'documents:read:public',
        'documents:read:internal',
        'incidents:read',
        'incidents:update:assigned'
      ]
    }
  },
  {
    email: 'mike.manager@securebot-demo.com',
    password: 'SecureBot2024!',
    name: 'Mike Rodriguez',
    given_name: 'Mike',
    family_name: 'Rodriguez',
    user_metadata: {
      role: 'incident_manager',
      department: 'Security Operations',
      demo_user: true
    },
    app_metadata: {
      roles: ['incident_manager'],
      permissions: [
        'siem:advanced_query',
        'threat_intel:query',
        'documents:read:public',
        'documents:read:internal',
        'documents:read:confidential',
        'incidents:read',
        'incidents:create',
        'incidents:update',
        'incidents:assign_tasks'
      ]
    }
  },
  {
    email: 'admin@securebot-demo.com',
    password: 'SecureBot2024!',
    name: 'Alex Thompson',
    given_name: 'Alex',
    family_name: 'Thompson',
    user_metadata: {
      role: 'security_admin',
      department: 'Security Administration',
      demo_user: true
    },
    app_metadata: {
      roles: ['security_admin'],
      permissions: [
        'siem:admin_query',
        'threat_intel:admin',
        'documents:read:all',
        'documents:write:all',
        'incidents:admin',
        'audit:read',
        'system:admin'
      ]
    }
  }
];

async function getManagementToken() {
  try {
    const response = await axios.post(`https://${process.env.AUTH0_DOMAIN}/oauth/token`, {
      client_id: process.env.AUTH0_MANAGEMENT_CLIENT_ID,
      client_secret: process.env.AUTH0_MANAGEMENT_CLIENT_SECRET,
      audience: `https://${process.env.AUTH0_DOMAIN}/api/v2/`,
      grant_type: 'client_credentials'
    });
    
    return response.data.access_token;
  } catch (error) {
    console.error('❌ Error getting management token:', error.response?.data || error.message);
    throw error;
  }
}

async function createUser(user, token) {
  try {
    const response = await axios.post(
      `https://${process.env.AUTH0_DOMAIN}/api/v2/users`,
      {
        connection: 'Username-Password-Authentication',
        email: user.email,
        password: user.password,
        name: user.name,
        given_name: user.given_name,
        family_name: user.family_name,
        user_metadata: user.user_metadata,
        app_metadata: user.app_metadata,
        email_verified: true
      },
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log(`✅ Created user: ${user.email}`);
    return response.data;
  } catch (error) {
    if (error.response?.status === 409) {
      console.log(`⚠️ User already exists: ${user.email}`);
      return null;
    }
    console.error(`❌ Error creating user ${user.email}:`, error.response?.data || error.message);
    throw error;
  }
}

async function assignRoles(userId, roles, token) {
  try {
    // First, get available roles
    const rolesResponse = await axios.get(
      `https://${process.env.AUTH0_DOMAIN}/api/v2/roles`,
      {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      }
    );
    
    const availableRoles = rolesResponse.data;
    const roleIds = roles.map(roleName => {
      const role = availableRoles.find(r => r.name === roleName);
      return role ? role.id : null;
    }).filter(Boolean);
    
    if (roleIds.length > 0) {
      await axios.post(
        `https://${process.env.AUTH0_DOMAIN}/api/v2/users/${userId}/roles`,
        { roles: roleIds },
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );
      console.log(`✅ Assigned roles to user: ${roles.join(', ')}`);
    }
  } catch (error) {
    console.error('❌ Error assigning roles:', error.response?.data || error.message);
  }
}

async function createDemoUsers() {
  console.log('👥 Creating Auth0 demo users...');
  
  try {
    // Validate required environment variables
    const requiredVars = [
      'AUTH0_DOMAIN',
      'AUTH0_MANAGEMENT_CLIENT_ID',
      'AUTH0_MANAGEMENT_CLIENT_SECRET'
    ];
    
    for (const varName of requiredVars) {
      if (!process.env[varName]) {
        throw new Error(`Required environment variable ${varName} is not set`);
      }
    }
    
    // Get management API token
    console.log('🔑 Getting Auth0 Management API token...');
    const token = await getManagementToken();
    
    // Create users
    for (const user of demoUsers) {
      const createdUser = await createUser(user, token);
      
      if (createdUser) {
        // Assign roles if user was created successfully
        await assignRoles(createdUser.user_id, user.app_metadata.roles, token);
      }
    }
    
    console.log('');
    console.log('🎉 Demo users setup complete!');
    console.log('');
    console.log('👥 Demo User Credentials:');
    demoUsers.forEach(user => {
      console.log(`   ${user.name} (${user.user_metadata.role})`);
      console.log(`   Email: ${user.email}`);
      console.log(`   Password: ${user.password}`);
      console.log('');
    });
    
    console.log('📝 Next Steps:');
    console.log('   1. Configure Auth0 Rules/Actions to add custom claims');
    console.log('   2. Set up Token Vault with demo API tokens');
    console.log('   3. Test login with demo users');
    console.log('');
    
  } catch (error) {
    console.error('❌ Error creating demo users:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  createDemoUsers();
}

module.exports = { createDemoUsers };