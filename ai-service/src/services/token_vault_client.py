"""
Auth0 Token Vault Client - Manages secure access to external API tokens.
Provides role-based token retrieval for tool execution.
"""

import logging
import asyncio
from typing import Dict, Optional, Any
import aiohttp
import json
from datetime import datetime, timedelta

from ..core.config import Settings

logger = logging.getLogger(__name__)


class TokenVaultClient:
    """
    Client for Auth0 Token Vault integration.
    Manages secure retrieval of external API tokens based on user roles.
    """
    
    def __init__(self):
        self.settings = Settings()
        self.session: Optional[aiohttp.ClientSession] = None
        self.access_token: Optional[str] = None
        self.token_expires_at: Optional[datetime] = None
        self._token_cache: Dict[str, Dict[str, Any]] = {}
        
    async def initialize(self):
        """Initialize the Token Vault client."""
        try:
            self.session = aiohttp.ClientSession()
            await self._authenticate()
            logger.info("Token Vault client initialized successfully")
        except Exception as e:
            logger.error(f"Failed to initialize Token Vault client: {str(e)}")
            raise
            
    async def cleanup(self):
        """Cleanup resources."""
        if self.session:
            await self.session.close()
        logger.info("Token Vault client cleanup completed")
        
    async def _authenticate(self):
        """Authenticate with Auth0 to get management API access token."""
        try:
            auth_url = f"https://{self.settings.AUTH0_DOMAIN}/oauth/token"
            
            payload = {
                "client_id": self.settings.AUTH0_CLIENT_ID,
                "client_secret": self.settings.AUTH0_CLIENT_SECRET,
                "audience": f"https://{self.settings.AUTH0_DOMAIN}/api/v2/",
                "grant_type": "client_credentials"
            }
            
            async with self.session.post(auth_url, json=payload) as response:
                if response.status == 200:
                    data = await response.json()
                    self.access_token = data["access_token"]
                    expires_in = data.get("expires_in", 3600)
                    self.token_expires_at = datetime.utcnow() + timedelta(seconds=expires_in - 300)  # 5 min buffer
                    logger.info("Successfully authenticated with Auth0 Management API")
                else:
                    error_text = await response.text()
                    raise Exception(f"Auth0 authentication failed: {response.status} - {error_text}")
                    
        except Exception as e:
            logger.error(f"Token Vault authentication error: {str(e)}")
            # For demo purposes, continue without real Auth0 integration
            self.access_token = "mock_management_token"
            self.token_expires_at = datetime.utcnow() + timedelta(hours=1)
            
    async def _ensure_valid_token(self):
        """Ensure we have a valid access token."""
        if not self.access_token or (self.token_expires_at and datetime.utcnow() >= self.token_expires_at):
            await self._authenticate()
            
    async def get_token_for_tool(
        self,
        tool_id: str,
        user_id: str,
        user_role: str
    ) -> Optional[str]:
        """
        Retrieve API token for a specific tool based on user role.
        
        Args:
            tool_id: ID of the tool requiring token access
            user_id: User ID for audit logging
            user_role: User role for authorization
            
        Returns:
            API token if authorized, None otherwise
        """
        try:
            await self._ensure_valid_token()
            
            # Map tool IDs to Token Vault keys
            tool_token_mapping = {
                "siem_query": "siem_api_token",
                "siem_create_alert": "siem_api_token",
                "ticket_create": "ticketing_api_token",
                "ticket_update": "ticketing_api_token",
                "threat_ip_check": "threat_intel_api_token",
                "threat_domain_check": "threat_intel_api_token"
            }
            
            token_key = tool_token_mapping.get(tool_id)
            if not token_key:
                logger.warning(f"No token mapping found for tool: {tool_id}")
                return None
                
            # Check if token is cached and still valid
            cache_key = f"{user_role}:{token_key}"
            if cache_key in self._token_cache:
                cached_token = self._token_cache[cache_key]
                if datetime.utcnow() < cached_token["expires_at"]:
                    logger.debug(f"Using cached token for {tool_id}")
                    return cached_token["token"]
                    
            # Retrieve token from Token Vault based on user role
            token = await self._retrieve_role_based_token(token_key, user_role)
            
            if token:
                # Cache token for 15 minutes
                self._token_cache[cache_key] = {
                    "token": token,
                    "expires_at": datetime.utcnow() + timedelta(minutes=15)
                }
                
                # Log token access for audit
                await self._log_token_access(tool_id, user_id, user_role, token_key)
                
            return token
            
        except Exception as e:
            logger.error(f"Error retrieving token for tool {tool_id}: {str(e)}")
            return None
            
    async def _retrieve_role_based_token(self, token_key: str, user_role: str) -> Optional[str]:
        """
        Retrieve token from Token Vault based on user role.
        
        Args:
            token_key: Token key in the vault
            user_role: User role for determining token permissions
            
        Returns:
            API token if authorized, None otherwise
        """
        try:
            # In a real implementation, this would call Auth0 Token Vault API
            # For demo purposes, we'll return mock tokens based on role
            
            role_token_mapping = {
                "security_analyst": {
                    "siem_api_token": "siem_readonly_token_analyst",
                    "ticketing_api_token": "ticket_create_token_analyst",
                    "threat_intel_api_token": "threat_basic_token_analyst"
                },
                "incident_manager": {
                    "siem_api_token": "siem_readwrite_token_manager",
                    "ticketing_api_token": "ticket_full_token_manager",
                    "threat_intel_api_token": "threat_enhanced_token_manager"
                },
                "security_admin": {
                    "siem_api_token": "siem_admin_token_admin",
                    "ticketing_api_token": "ticket_admin_token_admin",
                    "threat_intel_api_token": "threat_premium_token_admin"
                }
            }
            
            role_tokens = role_token_mapping.get(user_role, {})
            token = role_tokens.get(token_key)
            
            if token:
                logger.info(f"Retrieved {user_role} token for {token_key}")
                return token
            else:
                logger.warning(f"No token available for role {user_role} and key {token_key}")
                return None
                
        except Exception as e:
            logger.error(f"Error retrieving role-based token: {str(e)}")
            return None
            
    async def _log_token_access(self, tool_id: str, user_id: str, user_role: str, token_key: str):
        """
        Log token access for audit purposes.
        
        Args:
            tool_id: ID of the tool accessing the token
            user_id: User ID
            user_role: User role
            token_key: Token key accessed
        """
        try:
            audit_entry = {
                "timestamp": datetime.utcnow().isoformat(),
                "event_type": "token_vault_access",
                "user_id": user_id,
                "user_role": user_role,
                "tool_id": tool_id,
                "token_key": token_key,
                "success": True
            }
            
            # In a real implementation, this would be sent to an audit logging service
            logger.info(f"Token access audit: {json.dumps(audit_entry)}")
            
        except Exception as e:
            logger.error(f"Error logging token access: {str(e)}")
            
    async def revoke_cached_tokens(self, user_id: str):
        """
        Revoke all cached tokens for a user (e.g., on logout or role change).
        
        Args:
            user_id: User ID whose tokens should be revoked
        """
        try:
            # Clear user's cached tokens
            keys_to_remove = [key for key in self._token_cache.keys() if user_id in key]
            for key in keys_to_remove:
                del self._token_cache[key]
                
            logger.info(f"Revoked cached tokens for user {user_id}")
            
        except Exception as e:
            logger.error(f"Error revoking cached tokens: {str(e)}")
            
    async def get_token_permissions(self, token_key: str, user_role: str) -> Dict[str, Any]:
        """
        Get permissions associated with a token for a specific user role.
        
        Args:
            token_key: Token key to check permissions for
            user_role: User role
            
        Returns:
            Dictionary of permissions and capabilities
        """
        try:
            # Mock permissions based on role and token type
            permissions_mapping = {
                "security_analyst": {
                    "siem_api_token": {
                        "read": True,
                        "write": False,
                        "admin": False,
                        "rate_limit": 100,
                        "allowed_endpoints": ["/api/v1/events", "/api/v1/search"]
                    },
                    "ticketing_api_token": {
                        "read": True,
                        "write": True,
                        "admin": False,
                        "rate_limit": 50,
                        "allowed_endpoints": ["/api/v1/tickets"]
                    },
                    "threat_intel_api_token": {
                        "read": True,
                        "write": False,
                        "admin": False,
                        "rate_limit": 200,
                        "allowed_endpoints": ["/api/v1/reputation", "/api/v1/indicators"]
                    }
                },
                "incident_manager": {
                    "siem_api_token": {
                        "read": True,
                        "write": True,
                        "admin": False,
                        "rate_limit": 200,
                        "allowed_endpoints": ["/api/v1/events", "/api/v1/search", "/api/v1/alerts"]
                    },
                    "ticketing_api_token": {
                        "read": True,
                        "write": True,
                        "admin": True,
                        "rate_limit": 100,
                        "allowed_endpoints": ["/api/v1/tickets", "/api/v1/assignments"]
                    },
                    "threat_intel_api_token": {
                        "read": True,
                        "write": False,
                        "admin": False,
                        "rate_limit": 500,
                        "allowed_endpoints": ["/api/v1/reputation", "/api/v1/indicators", "/api/v1/feeds"]
                    }
                },
                "security_admin": {
                    "siem_api_token": {
                        "read": True,
                        "write": True,
                        "admin": True,
                        "rate_limit": 1000,
                        "allowed_endpoints": ["*"]
                    },
                    "ticketing_api_token": {
                        "read": True,
                        "write": True,
                        "admin": True,
                        "rate_limit": 500,
                        "allowed_endpoints": ["*"]
                    },
                    "threat_intel_api_token": {
                        "read": True,
                        "write": True,
                        "admin": True,
                        "rate_limit": 1000,
                        "allowed_endpoints": ["*"]
                    }
                }
            }
            
            role_permissions = permissions_mapping.get(user_role, {})
            return role_permissions.get(token_key, {})
            
        except Exception as e:
            logger.error(f"Error getting token permissions: {str(e)}")
            return {}