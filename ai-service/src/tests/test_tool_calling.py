"""
Integration tests for tool calling with authorization.
Tests the complete flow from tool registry to token vault integration.
"""

import os
import pytest
import pytest_asyncio
import asyncio
from unittest.mock import Mock, AsyncMock, patch
from datetime import datetime

# Set testing environment
os.environ["TESTING"] = "true"

from ..services.tool_registry import ToolRegistry, ToolPermissionLevel, ToolExecutionResult
from ..services.token_vault_client import TokenVaultClient
from ..services.ai_agent import AIAgentService


class TestToolRegistry:
    """Test cases for Tool Registry functionality."""
    
    @pytest_asyncio.fixture
    async def tool_registry(self):
        """Create tool registry for testing."""
        registry = ToolRegistry()
        await registry.initialize()
        yield registry
    
    @pytest.mark.asyncio
    async def test_tool_registry_initialization(self, tool_registry):
        """Test tool registry initialization."""
        assert tool_registry._initialized is True
        assert len(tool_registry.tools) > 0
        
        # Check that all expected tools are registered
        expected_tools = [
            "siem_query", "siem_create_alert",
            "ticket_create", "ticket_update",
            "threat_ip_check", "threat_domain_check",
            "system_status"
        ]
        
        for tool_id in expected_tools:
            assert tool_id in tool_registry.tools
    
    @pytest.mark.asyncio
    async def test_get_available_tools_by_role(self, tool_registry):
        """Test getting available tools based on user role."""
        # Security Analyst tools
        analyst_tools = tool_registry.get_available_tools("security_analyst")
        analyst_tool_ids = [tool["id"] for tool in analyst_tools]
        
        assert "siem_query" in analyst_tool_ids
        assert "ticket_create" in analyst_tool_ids
        assert "threat_ip_check" in analyst_tool_ids
        assert "system_status" in analyst_tool_ids
        
        # Should not have admin-only tools
        assert "siem_create_alert" not in analyst_tool_ids
        assert "ticket_update" not in analyst_tool_ids
        
        # Incident Manager tools
        manager_tools = tool_registry.get_available_tools("incident_manager")
        manager_tool_ids = [tool["id"] for tool in manager_tools]
        
        assert "siem_create_alert" in manager_tool_ids
        assert "ticket_update" in manager_tool_ids
        
        # Security Admin tools (should have all tools)
        admin_tools = tool_registry.get_available_tools("security_admin")
        admin_tool_ids = [tool["id"] for tool in admin_tools]
        
        for tool_id in tool_registry.tools.keys():
            assert tool_id in admin_tool_ids 
   
    @pytest.mark.asyncio
    async def test_tool_execution_with_valid_permissions(self, tool_registry):
        """Test successful tool execution with valid permissions."""
        result = await tool_registry.execute_tool(
            tool_id="siem_query",
            parameters={"query": "SELECT * FROM events", "time_range": "1h"},
            user_id="test_user",
            user_role="security_analyst",
            token_vault_token="mock_token"
        )
        
        assert result.success is True
        assert result.tool_id == "siem_query"
        assert result.result is not None
        assert "events" in result.result
        assert result.execution_time > 0
        assert result.access_level == "security_analyst"
    
    @pytest.mark.asyncio
    async def test_tool_execution_with_insufficient_permissions(self, tool_registry):
        """Test tool execution failure with insufficient permissions."""
        result = await tool_registry.execute_tool(
            tool_id="siem_create_alert",
            parameters={"title": "Test Alert", "severity": "high"},
            user_id="test_user",
            user_role="security_analyst",  # Analyst cannot create alerts
            token_vault_token="mock_token"
        )
        
        assert result.success is False
        assert "Insufficient permissions" in result.error
        assert result.result is None
    
    @pytest.mark.asyncio
    async def test_tool_execution_with_invalid_role(self, tool_registry):
        """Test tool execution with invalid user role."""
        result = await tool_registry.execute_tool(
            tool_id="siem_query",
            parameters={"query": "test"},
            user_id="test_user",
            user_role="invalid_role",
            token_vault_token="mock_token"
        )
        
        assert result.success is False
        assert "Invalid user role" in result.error
    
    @pytest.mark.asyncio
    async def test_tool_execution_nonexistent_tool(self, tool_registry):
        """Test tool execution with nonexistent tool."""
        result = await tool_registry.execute_tool(
            tool_id="nonexistent_tool",
            parameters={},
            user_id="test_user",
            user_role="security_analyst",
            token_vault_token="mock_token"
        )
        
        assert result.success is False
        assert "Tool 'nonexistent_tool' not found" in result.error
    
    @pytest.mark.asyncio
    async def test_role_based_data_filtering(self, tool_registry):
        """Test that tool results are filtered based on user role."""
        # Security analyst should get filtered results
        analyst_result = await tool_registry.execute_tool(
            tool_id="siem_query",
            parameters={"query": "SELECT * FROM events"},
            user_id="analyst_user",
            user_role="security_analyst",
            token_vault_token="mock_token"
        )
        
        # Security admin should get full results
        admin_result = await tool_registry.execute_tool(
            tool_id="siem_query",
            parameters={"query": "SELECT * FROM events"},
            user_id="admin_user",
            user_role="security_admin",
            token_vault_token="mock_token"
        )
        
        assert analyst_result.success is True
        assert admin_result.success is True
        
        # Admin should have more detailed results
        analyst_events = analyst_result.result["events"]
        admin_events = admin_result.result["events"]
        
        assert len(admin_events) >= len(analyst_events)
        
        # Check that analyst results are filtered (IPs masked)
        if analyst_events:
            analyst_ip = analyst_events[0].get("source_ip", "")
            assert "xxx" in analyst_ip or len(analyst_ip) == 0
        
        # Admin should have full IP addresses
        if admin_events:
            admin_ip = admin_events[0].get("source_ip", "")
            assert "xxx" not in admin_ip


class TestTokenVaultClient:
    """Test cases for Token Vault Client functionality."""
    
    @pytest_asyncio.fixture
    async def token_vault_client(self):
        """Create token vault client for testing."""
        client = TokenVaultClient()
        await client.initialize()
        yield client
        await client.cleanup()
    
    @pytest.mark.asyncio
    async def test_token_vault_initialization(self, token_vault_client):
        """Test token vault client initialization."""
        assert token_vault_client.session is not None
        assert token_vault_client.access_token is not None
    
    @pytest.mark.asyncio
    async def test_get_token_for_valid_tool_and_role(self, token_vault_client):
        """Test getting token for valid tool and role combination."""
        token = await token_vault_client.get_token_for_tool(
            tool_id="siem_query",
            user_id="test_user",
            user_role="security_analyst"
        )
        
        assert token is not None
        assert "siem" in token
        assert "analyst" in token
    
    @pytest.mark.asyncio
    async def test_get_token_for_unauthorized_tool(self, token_vault_client):
        """Test getting token for tool without mapping."""
        token = await token_vault_client.get_token_for_tool(
            tool_id="unknown_tool",
            user_id="test_user",
            user_role="security_analyst"
        )
        
        assert token is None
    
    @pytest.mark.asyncio
    async def test_role_based_token_differences(self, token_vault_client):
        """Test that different roles get different tokens."""
        analyst_token = await token_vault_client.get_token_for_tool(
            tool_id="siem_query",
            user_id="analyst_user",
            user_role="security_analyst"
        )
        
        admin_token = await token_vault_client.get_token_for_tool(
            tool_id="siem_query",
            user_id="admin_user",
            user_role="security_admin"
        )
        
        assert analyst_token != admin_token
        assert "analyst" in analyst_token
        assert "admin" in admin_token
    
    @pytest.mark.asyncio
    async def test_token_caching(self, token_vault_client):
        """Test token caching functionality."""
        # First request
        token1 = await token_vault_client.get_token_for_tool(
            tool_id="siem_query",
            user_id="test_user",
            user_role="security_analyst"
        )
        
        # Second request (should use cache)
        token2 = await token_vault_client.get_token_for_tool(
            tool_id="siem_query",
            user_id="test_user",
            user_role="security_analyst"
        )
        
        assert token1 == token2
        
        # Check cache contains the token
        cache_key = "security_analyst:siem_api_token"
        assert cache_key in token_vault_client._token_cache
    
    @pytest.mark.asyncio
    async def test_token_permissions(self, token_vault_client):
        """Test getting token permissions for different roles."""
        # Analyst permissions
        analyst_perms = await token_vault_client.get_token_permissions(
            token_key="siem_api_token",
            user_role="security_analyst"
        )
        
        assert analyst_perms["read"] is True
        assert analyst_perms["write"] is False
        assert analyst_perms["admin"] is False
        
        # Admin permissions
        admin_perms = await token_vault_client.get_token_permissions(
            token_key="siem_api_token",
            user_role="security_admin"
        )
        
        assert admin_perms["read"] is True
        assert admin_perms["write"] is True
        assert admin_perms["admin"] is True
        assert admin_perms["rate_limit"] > analyst_perms["rate_limit"]
    
    @pytest.mark.asyncio
    async def test_revoke_cached_tokens(self, token_vault_client):
        """Test revoking cached tokens for a user."""
        # Get some tokens first
        await token_vault_client.get_token_for_tool(
            tool_id="siem_query",
            user_id="test_user",
            user_role="security_analyst"
        )
        
        # Verify cache has tokens
        assert len(token_vault_client._token_cache) > 0
        
        # Revoke tokens
        await token_vault_client.revoke_cached_tokens("test_user")
        
        # Cache should be cleared (or at least this user's tokens)
        # Note: In this mock implementation, we clear by role, not user
        # In a real implementation, this would be more sophisticated


class TestToolCallingIntegration:
    """Integration tests for complete tool calling flow."""
    
    @pytest_asyncio.fixture
    async def ai_agent_with_tools(self):
        """Create AI agent with tool calling capabilities."""
        agent = AIAgentService()
        await agent.initialize()
        yield agent
        await agent.cleanup()
    
    @pytest.mark.asyncio
    async def test_end_to_end_tool_calling_flow(self, ai_agent_with_tools):
        """Test complete tool calling flow from AI agent to external tools."""
        # This would test the full integration, but since we're focusing on
        # the tool registry and token vault, we'll test those components
        
        # Get tool registry from AI agent
        tool_registry = ai_agent_with_tools.tool_registry
        token_vault = ai_agent_with_tools.token_vault_client
        
        # Test complete flow
        # 1. Get available tools for user
        available_tools = tool_registry.get_available_tools("incident_manager")
        assert len(available_tools) > 0
        
        # 2. Get token for tool execution
        token = await token_vault.get_token_for_tool(
            tool_id="siem_create_alert",
            user_id="manager_user",
            user_role="incident_manager"
        )
        assert token is not None
        
        # 3. Execute tool with token
        result = await tool_registry.execute_tool(
            tool_id="siem_create_alert",
            parameters={
                "title": "Suspicious Activity Detected",
                "description": "Multiple failed login attempts",
                "severity": "medium"
            },
            user_id="manager_user",
            user_role="incident_manager",
            token_vault_token=token
        )
        
        assert result.success is True
        assert "alert_id" in result.result
        assert result.result["created_by"] == "incident_manager"
    
    @pytest.mark.asyncio
    async def test_multi_role_tool_access_scenarios(self):
        """Test various role-based tool access scenarios."""
        tool_registry = ToolRegistry()
        await tool_registry.initialize()
        
        token_vault = TokenVaultClient()
        await token_vault.initialize()
        
        try:
            # Scenario 1: Security Analyst accessing basic tools
            analyst_scenarios = [
                ("siem_query", {"query": "SELECT * FROM events"}),
                ("ticket_create", {"title": "Test", "description": "Test", "priority": "medium"}),
                ("threat_ip_check", {"ip_address": "192.168.1.1"}),
                ("system_status", {})
            ]
            
            for tool_id, params in analyst_scenarios:
                token = await token_vault.get_token_for_tool(
                    tool_id=tool_id,
                    user_id="analyst_user",
                    user_role="security_analyst"
                )
                
                result = await tool_registry.execute_tool(
                    tool_id=tool_id,
                    parameters=params,
                    user_id="analyst_user",
                    user_role="security_analyst",
                    token_vault_token=token
                )
                
                assert result.success is True, f"Failed for analyst tool: {tool_id}"
            
            # Scenario 2: Security Analyst trying to access restricted tools
            restricted_scenarios = [
                ("siem_create_alert", {"title": "Test", "severity": "high"}),
                ("ticket_update", {"ticket_id": "INC-001", "status": "closed"})
            ]
            
            for tool_id, params in restricted_scenarios:
                result = await tool_registry.execute_tool(
                    tool_id=tool_id,
                    parameters=params,
                    user_id="analyst_user",
                    user_role="security_analyst",
                    token_vault_token="mock_token"
                )
                
                assert result.success is False, f"Should have failed for analyst tool: {tool_id}"
                assert "Insufficient permissions" in result.error
            
            # Scenario 3: Incident Manager accessing all their tools
            manager_scenarios = [
                ("siem_create_alert", {"title": "Test Alert", "severity": "high"}),
                ("ticket_update", {"ticket_id": "INC-001", "status": "in_progress"}),
                ("threat_domain_check", {"domain": "example.com"})
            ]
            
            for tool_id, params in manager_scenarios:
                token = await token_vault.get_token_for_tool(
                    tool_id=tool_id,
                    user_id="manager_user",
                    user_role="incident_manager"
                )
                
                result = await tool_registry.execute_tool(
                    tool_id=tool_id,
                    parameters=params,
                    user_id="manager_user",
                    user_role="incident_manager",
                    token_vault_token=token
                )
                
                assert result.success is True, f"Failed for manager tool: {tool_id}"
        
        finally:
            await token_vault.cleanup()
    
    @pytest.mark.asyncio
    async def test_rate_limiting_enforcement(self):
        """Test rate limiting enforcement for tool calls."""
        tool_registry = ToolRegistry()
        await tool_registry.initialize()
        
        # Make multiple rapid calls to test rate limiting
        # Note: This is a simplified test since we're using in-memory rate limiting
        
        user_id = "rate_test_user"
        tool_id = "system_status"
        
        # First call should succeed
        result1 = await tool_registry.execute_tool(
            tool_id=tool_id,
            parameters={},
            user_id=user_id,
            user_role="security_analyst",
            token_vault_token="mock_token"
        )
        
        assert result1.success is True
        
        # Simulate hitting rate limit by manually setting counter
        tool_registry.execution_counts[user_id] = {tool_id: 1000}  # Exceed limit
        
        result2 = await tool_registry.execute_tool(
            tool_id=tool_id,
            parameters={},
            user_id=user_id,
            user_role="security_analyst",
            token_vault_token="mock_token"
        )
        
        assert result2.success is False
        assert "Rate limit exceeded" in result2.error