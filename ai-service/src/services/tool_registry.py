"""
Tool Registry Service - Manages available tools and their permission requirements.
Provides secure tool execution with Auth0 Token Vault integration.
"""

import logging
from typing import Dict, List, Optional, Any, Callable
from dataclasses import dataclass
from enum import Enum
import asyncio
import json

logger = logging.getLogger(__name__)


class ToolPermissionLevel(Enum):
    """Tool permission levels matching user roles."""
    SECURITY_ANALYST = "security_analyst"
    INCIDENT_MANAGER = "incident_manager"
    SECURITY_ADMIN = "security_admin"


@dataclass
class ToolDefinition:
    """Definition of an available tool with its permissions and metadata."""
    
    id: str
    name: str
    description: str
    required_permissions: List[ToolPermissionLevel]
    parameters_schema: Dict[str, Any]
    function: Callable
    token_vault_key: Optional[str] = None  # Key for Auth0 Token Vault
    rate_limit: Optional[int] = None  # Calls per minute
    timeout: int = 30  # Timeout in seconds


@dataclass
class ToolExecutionResult:
    """Result of tool execution with metadata."""
    
    tool_id: str
    success: bool
    result: Any
    error: Optional[str] = None
    execution_time: float = 0.0
    filtered_fields: List[str] = None
    access_level: str = ""


class ToolRegistry:
    """
    Registry for managing available tools and their execution.
    Handles permission checking and secure tool execution.
    """
    
    def __init__(self):
        self.tools: Dict[str, ToolDefinition] = {}
        self.execution_counts: Dict[str, Dict[str, int]] = {}  # user_id -> tool_id -> count
        self._initialized = False
        
    async def initialize(self):
        """Initialize the tool registry with available tools."""
        try:
            # Register mock external tools for demo
            await self._register_siem_tools()
            await self._register_ticketing_tools()
            await self._register_threat_intel_tools()
            await self._register_system_tools()
            
            self._initialized = True
            logger.info(f"Tool registry initialized with {len(self.tools)} tools")
            
        except Exception as e:
            logger.error(f"Failed to initialize tool registry: {str(e)}")
            raise
            
    async def _register_siem_tools(self):
        """Register SIEM-related tools."""
        
        # SIEM Query Tool
        self.tools["siem_query"] = ToolDefinition(
            id="siem_query",
            name="SIEM Query",
            description="Query SIEM system for security events and logs",
            required_permissions=[
                ToolPermissionLevel.SECURITY_ANALYST,
                ToolPermissionLevel.INCIDENT_MANAGER,
                ToolPermissionLevel.SECURITY_ADMIN
            ],
            parameters_schema={
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "SIEM query string"},
                    "time_range": {"type": "string", "description": "Time range for query (e.g., '1h', '24h')"},
                    "limit": {"type": "integer", "description": "Maximum number of results", "default": 100}
                },
                "required": ["query"]
            },
            function=self._execute_siem_query,
            token_vault_key="siem_api_token",
            rate_limit=60
        )
        
        # SIEM Alert Creation
        self.tools["siem_create_alert"] = ToolDefinition(
            id="siem_create_alert",
            name="Create SIEM Alert",
            description="Create a new alert in the SIEM system",
            required_permissions=[
                ToolPermissionLevel.INCIDENT_MANAGER,
                ToolPermissionLevel.SECURITY_ADMIN
            ],
            parameters_schema={
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "Alert title"},
                    "description": {"type": "string", "description": "Alert description"},
                    "severity": {"type": "string", "enum": ["low", "medium", "high", "critical"]},
                    "source_ip": {"type": "string", "description": "Source IP address"},
                    "destination_ip": {"type": "string", "description": "Destination IP address"}
                },
                "required": ["title", "description", "severity"]
            },
            function=self._execute_siem_create_alert,
            token_vault_key="siem_api_token",
            rate_limit=30
        )
        
    async def _register_ticketing_tools(self):
        """Register ticketing system tools."""
        
        # Create Ticket
        self.tools["ticket_create"] = ToolDefinition(
            id="ticket_create",
            name="Create Ticket",
            description="Create a new incident ticket",
            required_permissions=[
                ToolPermissionLevel.SECURITY_ANALYST,
                ToolPermissionLevel.INCIDENT_MANAGER,
                ToolPermissionLevel.SECURITY_ADMIN
            ],
            parameters_schema={
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "Ticket title"},
                    "description": {"type": "string", "description": "Ticket description"},
                    "priority": {"type": "string", "enum": ["low", "medium", "high", "urgent"]},
                    "assignee": {"type": "string", "description": "Assigned user ID"},
                    "category": {"type": "string", "description": "Incident category"}
                },
                "required": ["title", "description", "priority"]
            },
            function=self._execute_ticket_create,
            token_vault_key="ticketing_api_token",
            rate_limit=120
        )
        
        # Update Ticket
        self.tools["ticket_update"] = ToolDefinition(
            id="ticket_update",
            name="Update Ticket",
            description="Update an existing incident ticket",
            required_permissions=[
                ToolPermissionLevel.INCIDENT_MANAGER,
                ToolPermissionLevel.SECURITY_ADMIN
            ],
            parameters_schema={
                "type": "object",
                "properties": {
                    "ticket_id": {"type": "string", "description": "Ticket ID to update"},
                    "status": {"type": "string", "enum": ["open", "in_progress", "resolved", "closed"]},
                    "comment": {"type": "string", "description": "Update comment"},
                    "assignee": {"type": "string", "description": "New assignee user ID"}
                },
                "required": ["ticket_id"]
            },
            function=self._execute_ticket_update,
            token_vault_key="ticketing_api_token",
            rate_limit=120
        )
        
    async def _register_threat_intel_tools(self):
        """Register threat intelligence tools."""
        
        # IP Reputation Check
        self.tools["threat_ip_check"] = ToolDefinition(
            id="threat_ip_check",
            name="IP Reputation Check",
            description="Check IP address reputation against threat intelligence feeds",
            required_permissions=[
                ToolPermissionLevel.SECURITY_ANALYST,
                ToolPermissionLevel.INCIDENT_MANAGER,
                ToolPermissionLevel.SECURITY_ADMIN
            ],
            parameters_schema={
                "type": "object",
                "properties": {
                    "ip_address": {"type": "string", "description": "IP address to check"},
                    "include_details": {"type": "boolean", "description": "Include detailed threat information", "default": False}
                },
                "required": ["ip_address"]
            },
            function=self._execute_threat_ip_check,
            token_vault_key="threat_intel_api_token",
            rate_limit=300
        )
        
        # Domain Reputation Check
        self.tools["threat_domain_check"] = ToolDefinition(
            id="threat_domain_check",
            name="Domain Reputation Check",
            description="Check domain reputation against threat intelligence feeds",
            required_permissions=[
                ToolPermissionLevel.SECURITY_ANALYST,
                ToolPermissionLevel.INCIDENT_MANAGER,
                ToolPermissionLevel.SECURITY_ADMIN
            ],
            parameters_schema={
                "type": "object",
                "properties": {
                    "domain": {"type": "string", "description": "Domain to check"},
                    "include_subdomains": {"type": "boolean", "description": "Include subdomain analysis", "default": False}
                },
                "required": ["domain"]
            },
            function=self._execute_threat_domain_check,
            token_vault_key="threat_intel_api_token",
            rate_limit=300
        )
        
    async def _register_system_tools(self):
        """Register system management tools."""
        
        # System Status Check
        self.tools["system_status"] = ToolDefinition(
            id="system_status",
            name="System Status Check",
            description="Check status of security systems and services",
            required_permissions=[
                ToolPermissionLevel.SECURITY_ANALYST,
                ToolPermissionLevel.INCIDENT_MANAGER,
                ToolPermissionLevel.SECURITY_ADMIN
            ],
            parameters_schema={
                "type": "object",
                "properties": {
                    "service": {"type": "string", "description": "Specific service to check (optional)"},
                    "detailed": {"type": "boolean", "description": "Include detailed metrics", "default": False}
                }
            },
            function=self._execute_system_status,
            rate_limit=60
        )
        
    def get_available_tools(self, user_role: str) -> List[Dict[str, Any]]:
        """
        Get list of tools available to a user based on their role.
        
        Args:
            user_role: User's role
            
        Returns:
            List of available tool definitions
        """
        try:
            user_permission = ToolPermissionLevel(user_role)
        except ValueError:
            logger.warning(f"Unknown user role: {user_role}")
            return []
            
        available_tools = []
        for tool in self.tools.values():
            if user_permission in tool.required_permissions:
                available_tools.append({
                    "id": tool.id,
                    "name": tool.name,
                    "description": tool.description,
                    "parameters_schema": tool.parameters_schema
                })
                
        return available_tools
        
    async def execute_tool(
        self,
        tool_id: str,
        parameters: Dict[str, Any],
        user_id: str,
        user_role: str,
        token_vault_token: Optional[str] = None
    ) -> ToolExecutionResult:
        """
        Execute a tool with proper authorization and rate limiting.
        
        Args:
            tool_id: ID of the tool to execute
            parameters: Tool parameters
            user_id: User ID for authorization and rate limiting
            user_role: User role for permission checking
            token_vault_token: Token from Auth0 Token Vault for external API access
            
        Returns:
            ToolExecutionResult with execution details
        """
        if not self._initialized:
            raise RuntimeError("Tool registry not initialized")
            
        # Check if tool exists
        if tool_id not in self.tools:
            return ToolExecutionResult(
                tool_id=tool_id,
                success=False,
                result=None,
                error=f"Tool '{tool_id}' not found"
            )
            
        tool = self.tools[tool_id]
        
        # Check user permissions
        try:
            user_permission = ToolPermissionLevel(user_role)
            if user_permission not in tool.required_permissions:
                return ToolExecutionResult(
                    tool_id=tool_id,
                    success=False,
                    result=None,
                    error=f"Insufficient permissions. Required: {[p.value for p in tool.required_permissions]}"
                )
        except ValueError:
            return ToolExecutionResult(
                tool_id=tool_id,
                success=False,
                result=None,
                error=f"Invalid user role: {user_role}"
            )
            
        # Check rate limiting
        if not self._check_rate_limit(user_id, tool_id, tool.rate_limit):
            return ToolExecutionResult(
                tool_id=tool_id,
                success=False,
                result=None,
                error="Rate limit exceeded"
            )
            
        # Execute tool with timeout
        try:
            import time
            start_time = time.time()
            
            # Execute tool function
            result = await asyncio.wait_for(
                tool.function(parameters, user_role, token_vault_token),
                timeout=tool.timeout
            )
            
            execution_time = time.time() - start_time
            
            # Update rate limiting counter
            self._update_rate_limit_counter(user_id, tool_id)
            
            return ToolExecutionResult(
                tool_id=tool_id,
                success=True,
                result=result,
                execution_time=execution_time,
                access_level=user_role
            )
            
        except asyncio.TimeoutError:
            return ToolExecutionResult(
                tool_id=tool_id,
                success=False,
                result=None,
                error=f"Tool execution timed out after {tool.timeout} seconds"
            )
        except Exception as e:
            logger.error(f"Tool execution error for {tool_id}: {str(e)}")
            return ToolExecutionResult(
                tool_id=tool_id,
                success=False,
                result=None,
                error=f"Tool execution failed: {str(e)}"
            )
            
    def _check_rate_limit(self, user_id: str, tool_id: str, rate_limit: Optional[int]) -> bool:
        """Check if user has exceeded rate limit for tool."""
        if not rate_limit:
            return True
            
        # Simple in-memory rate limiting (would use Redis in production)
        current_count = self.execution_counts.get(user_id, {}).get(tool_id, 0)
        return current_count < rate_limit
        
    def _update_rate_limit_counter(self, user_id: str, tool_id: str):
        """Update rate limiting counter for user and tool."""
        if user_id not in self.execution_counts:
            self.execution_counts[user_id] = {}
        if tool_id not in self.execution_counts[user_id]:
            self.execution_counts[user_id][tool_id] = 0
        self.execution_counts[user_id][tool_id] += 1
        
    # Mock tool implementations for demo
    
    async def _execute_siem_query(self, parameters: Dict[str, Any], user_role: str, token: Optional[str]) -> Dict[str, Any]:
        """Mock SIEM query execution."""
        query = parameters.get("query", "")
        time_range = parameters.get("time_range", "1h")
        limit = parameters.get("limit", 100)
        
        # Simulate SIEM query results based on user role
        if user_role == "security_admin":
            events = [
                {
                    "id": "evt_001",
                    "timestamp": "2024-01-15T10:30:00Z",
                    "source_ip": "192.168.1.100",
                    "destination_ip": "10.0.0.50",
                    "event_type": "suspicious_login",
                    "severity": "medium",
                    "details": "Multiple failed login attempts from internal IP"
                },
                {
                    "id": "evt_002", 
                    "timestamp": "2024-01-15T10:25:00Z",
                    "source_ip": "203.0.113.45",
                    "destination_ip": "10.0.0.25",
                    "event_type": "malware_detected",
                    "severity": "high",
                    "details": "Trojan.Generic detected in email attachment"
                }
            ]
        else:
            # Filtered results for lower privilege users
            events = [
                {
                    "id": "evt_001",
                    "timestamp": "2024-01-15T10:30:00Z",
                    "source_ip": "192.168.1.xxx",  # Masked for security analysts
                    "event_type": "suspicious_login",
                    "severity": "medium"
                }
            ]
            
        return {
            "query": query,
            "time_range": time_range,
            "total_events": len(events),
            "events": events[:limit]
        }
        
    async def _execute_siem_create_alert(self, parameters: Dict[str, Any], user_role: str, token: Optional[str]) -> Dict[str, Any]:
        """Mock SIEM alert creation."""
        import uuid
        
        alert_id = str(uuid.uuid4())
        
        return {
            "alert_id": alert_id,
            "title": parameters.get("title"),
            "description": parameters.get("description"),
            "severity": parameters.get("severity"),
            "status": "created",
            "created_at": "2024-01-15T10:35:00Z",
            "created_by": user_role
        }
        
    async def _execute_ticket_create(self, parameters: Dict[str, Any], user_role: str, token: Optional[str]) -> Dict[str, Any]:
        """Mock ticket creation."""
        import uuid
        
        ticket_id = f"INC-{str(uuid.uuid4())[:8].upper()}"
        
        return {
            "ticket_id": ticket_id,
            "title": parameters.get("title"),
            "description": parameters.get("description"),
            "priority": parameters.get("priority"),
            "status": "open",
            "assignee": parameters.get("assignee"),
            "category": parameters.get("category"),
            "created_at": "2024-01-15T10:35:00Z",
            "created_by": user_role
        }
        
    async def _execute_ticket_update(self, parameters: Dict[str, Any], user_role: str, token: Optional[str]) -> Dict[str, Any]:
        """Mock ticket update."""
        ticket_id = parameters.get("ticket_id")
        
        return {
            "ticket_id": ticket_id,
            "status": parameters.get("status", "updated"),
            "comment": parameters.get("comment"),
            "assignee": parameters.get("assignee"),
            "updated_at": "2024-01-15T10:40:00Z",
            "updated_by": user_role
        }
        
    async def _execute_threat_ip_check(self, parameters: Dict[str, Any], user_role: str, token: Optional[str]) -> Dict[str, Any]:
        """Mock IP reputation check."""
        ip_address = parameters.get("ip_address")
        include_details = parameters.get("include_details", False)
        
        # Mock threat intelligence data
        base_result = {
            "ip_address": ip_address,
            "reputation": "suspicious" if ip_address.startswith("203.") else "clean",
            "risk_score": 75 if ip_address.startswith("203.") else 10,
            "last_seen": "2024-01-14T15:20:00Z" if ip_address.startswith("203.") else None
        }
        
        if include_details and user_role in ["incident_manager", "security_admin"]:
            base_result.update({
                "threat_types": ["botnet", "malware_c2"] if ip_address.startswith("203.") else [],
                "geolocation": {"country": "Unknown", "city": "Unknown"},
                "asn": {"number": 12345, "organization": "Example ISP"}
            })
            
        return base_result
        
    async def _execute_threat_domain_check(self, parameters: Dict[str, Any], user_role: str, token: Optional[str]) -> Dict[str, Any]:
        """Mock domain reputation check."""
        domain = parameters.get("domain")
        include_subdomains = parameters.get("include_subdomains", False)
        
        return {
            "domain": domain,
            "reputation": "malicious" if "evil" in domain else "clean",
            "risk_score": 90 if "evil" in domain else 5,
            "categories": ["malware"] if "evil" in domain else ["legitimate"],
            "last_analyzed": "2024-01-15T09:00:00Z"
        }
        
    async def _execute_system_status(self, parameters: Dict[str, Any], user_role: str, token: Optional[str]) -> Dict[str, Any]:
        """Mock system status check."""
        service = parameters.get("service")
        detailed = parameters.get("detailed", False)
        
        services = {
            "siem": {"status": "operational", "uptime": "99.9%"},
            "firewall": {"status": "operational", "uptime": "99.8%"},
            "ids": {"status": "degraded", "uptime": "95.2%"},
            "endpoint_protection": {"status": "operational", "uptime": "99.7%"}
        }
        
        if service:
            result = services.get(service, {"status": "unknown", "uptime": "N/A"})
            if detailed and user_role == "security_admin":
                result.update({
                    "cpu_usage": "45%",
                    "memory_usage": "67%",
                    "disk_usage": "23%"
                })
            return result
        else:
            return {"services": services, "overall_status": "operational"}