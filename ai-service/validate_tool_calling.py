#!/usr/bin/env python3
"""
Validation script for tool calling functionality.
Tests the complete tool calling flow without requiring full environment setup.
"""

import asyncio
import os
import sys
from pathlib import Path

# Add src to path for imports
sys.path.insert(0, str(Path(__file__).parent / "src"))

# Set test environment
os.environ["TESTING"] = "true"
os.environ["AUTH0_DOMAIN"] = "test.auth0.com"
os.environ["AUTH0_AUDIENCE"] = "test-audience"
os.environ["AUTH0_CLIENT_ID"] = "test-client-id"
os.environ["AUTH0_CLIENT_SECRET"] = "test-client-secret"
os.environ["OPENAI_API_KEY"] = "test-openai-key"
os.environ["PINECONE_API_KEY"] = "test-pinecone-key"
os.environ["PINECONE_ENVIRONMENT"] = "test-env"
os.environ["DATABASE_URL"] = "postgresql://test:test@localhost:5432/test"
os.environ["SIEM_API_URL"] = "http://localhost:3001/mock-siem"
os.environ["TICKETING_API_URL"] = "http://localhost:3002/mock-ticketing"
os.environ["THREAT_INTEL_API_URL"] = "http://localhost:3003/mock-threat-intel"

from src.services.tool_registry import ToolRegistry
from src.services.token_vault_client import TokenVaultClient
from src.services.ai_agent import AIAgentService


async def test_tool_registry():
    """Test tool registry functionality."""
    print("🔧 Testing Tool Registry...")
    
    registry = ToolRegistry()
    await registry.initialize()
    
    # Test 1: Registry initialization
    assert registry._initialized, "Tool registry should be initialized"
    assert len(registry.tools) > 0, "Tool registry should have tools"
    print(f"✅ Registry initialized with {len(registry.tools)} tools")
    
    # Test 2: Role-based tool access
    analyst_tools = registry.get_available_tools("security_analyst")
    manager_tools = registry.get_available_tools("incident_manager")
    admin_tools = registry.get_available_tools("security_admin")
    
    assert len(analyst_tools) > 0, "Security analyst should have tools"
    assert len(manager_tools) >= len(analyst_tools), "Manager should have at least as many tools as analyst"
    assert len(admin_tools) >= len(manager_tools), "Admin should have at least as many tools as manager"
    print(f"✅ Role-based access: Analyst({len(analyst_tools)}), Manager({len(manager_tools)}), Admin({len(admin_tools)})")
    
    # Test 3: Tool execution with valid permissions
    result = await registry.execute_tool(
        tool_id="siem_query",
        parameters={"query": "SELECT * FROM events", "time_range": "1h"},
        user_id="test_user",
        user_role="security_analyst",
        token_vault_token="mock_token"
    )
    
    assert result.success, f"SIEM query should succeed: {result.error}"
    assert result.result is not None, "SIEM query should return results"
    print("✅ Tool execution with valid permissions works")
    
    # Test 4: Tool execution with insufficient permissions
    result = await registry.execute_tool(
        tool_id="siem_create_alert",
        parameters={"title": "Test Alert", "severity": "high"},
        user_id="test_user",
        user_role="security_analyst",  # Analyst cannot create alerts
        token_vault_token="mock_token"
    )
    
    assert not result.success, "SIEM alert creation should fail for analyst"
    assert "Insufficient permissions" in result.error, "Should get permission error"
    print("✅ Permission enforcement works")
    
    print("🔧 Tool Registry tests passed!\n")


async def test_token_vault():
    """Test token vault functionality."""
    print("🔐 Testing Token Vault...")
    
    client = TokenVaultClient()
    await client.initialize()
    
    # Test 1: Token retrieval for valid tool and role
    token = await client.get_token_for_tool(
        tool_id="siem_query",
        user_id="test_user",
        user_role="security_analyst"
    )
    
    assert token is not None, "Should get token for valid tool and role"
    assert "siem" in token, "Token should be SIEM-related"
    assert "analyst" in token, "Token should be role-specific"
    print("✅ Token retrieval for valid tool and role works")
    
    # Test 2: Different tokens for different roles
    analyst_token = await client.get_token_for_tool(
        tool_id="siem_query",
        user_id="analyst_user",
        user_role="security_analyst"
    )
    
    admin_token = await client.get_token_for_tool(
        tool_id="siem_query",
        user_id="admin_user",
        user_role="security_admin"
    )
    
    assert analyst_token != admin_token, "Different roles should get different tokens"
    print("✅ Role-based token differentiation works")
    
    # Test 3: Token permissions
    analyst_perms = await client.get_token_permissions(
        token_key="siem_api_token",
        user_role="security_analyst"
    )
    
    admin_perms = await client.get_token_permissions(
        token_key="siem_api_token",
        user_role="security_admin"
    )
    
    assert analyst_perms["read"] is True, "Analyst should have read permissions"
    assert analyst_perms["write"] is False, "Analyst should not have write permissions"
    assert admin_perms["write"] is True, "Admin should have write permissions"
    print("✅ Token permissions work correctly")
    
    await client.cleanup()
    print("🔐 Token Vault tests passed!\n")


async def test_ai_agent_integration():
    """Test AI agent integration with tool calling."""
    print("🤖 Testing AI Agent Integration...")
    
    agent = AIAgentService()
    await agent.initialize()
    
    # Test 1: Available tools for different roles
    analyst_tools = await agent.get_available_tools("security_analyst")
    manager_tools = await agent.get_available_tools("incident_manager")
    
    assert len(analyst_tools) > 0, "Analyst should have available tools"
    assert len(manager_tools) > 0, "Manager should have available tools"
    print(f"✅ Available tools: Analyst({len(analyst_tools)}), Manager({len(manager_tools)})")
    
    # Test 2: Chat with tool calling
    response = await agent.chat(
        message="Check system status",
        user_id="test_user",
        user_role="security_analyst"
    )
    
    assert response.message is not None, "Should get AI response"
    assert len(response.tools_used) > 0, "Should have used tools for system status"
    print("✅ Chat with tool calling works")
    
    # Test 3: Chat with SIEM query
    response = await agent.chat(
        message="Show me recent security events from SIEM",
        user_id="test_user",
        user_role="security_analyst"
    )
    
    assert response.message is not None, "Should get AI response"
    siem_tools_used = [tool for tool in response.tools_used if tool.tool_name == "siem_query"]
    assert len(siem_tools_used) > 0, "Should have used SIEM query tool"
    print("✅ SIEM integration works")
    
    # Test 4: Chat with threat intelligence
    print("Testing threat intelligence with message: 'Check reputation of IP 192.168.1.100'")
    response = await agent.chat(
        message="Check reputation of IP 192.168.1.100",
        user_id="test_user",
        user_role="security_analyst"
    )
    
    assert response.message is not None, "Should get AI response"
    print(f"Tools used: {[tool.tool_name for tool in response.tools_used]}")
    threat_tools_used = [tool for tool in response.tools_used if tool.tool_name == "threat_ip_check"]
    if len(threat_tools_used) == 0:
        print(f"Expected threat_ip_check but got: {[tool.tool_name for tool in response.tools_used]}")
    assert len(threat_tools_used) > 0, "Should have used threat intelligence tool"
    print("✅ Threat intelligence integration works")
    
    await agent.cleanup()
    print("🤖 AI Agent Integration tests passed!\n")


async def test_role_based_filtering():
    """Test role-based data filtering."""
    print("🛡️ Testing Role-Based Filtering...")
    
    registry = ToolRegistry()
    await registry.initialize()
    
    # Test different roles get different data
    analyst_result = await registry.execute_tool(
        tool_id="siem_query",
        parameters={"query": "SELECT * FROM events"},
        user_id="analyst_user",
        user_role="security_analyst",
        token_vault_token="mock_token"
    )
    
    admin_result = await registry.execute_tool(
        tool_id="siem_query",
        parameters={"query": "SELECT * FROM events"},
        user_id="admin_user",
        user_role="security_admin",
        token_vault_token="mock_token"
    )
    
    assert analyst_result.success, "Analyst query should succeed"
    assert admin_result.success, "Admin query should succeed"
    
    # Admin should get more detailed results
    analyst_events = analyst_result.result.get("events", [])
    admin_events = admin_result.result.get("events", [])
    
    assert len(admin_events) >= len(analyst_events), "Admin should get at least as many events"
    
    # Check IP masking for analyst
    if analyst_events:
        analyst_ip = analyst_events[0].get("source_ip", "")
        if analyst_ip:
            assert "xxx" in analyst_ip or len(analyst_ip) == 0, "Analyst IPs should be masked"
    
    print("✅ Role-based data filtering works")
    print("🛡️ Role-Based Filtering tests passed!\n")


async def main():
    """Run all validation tests."""
    print("🚀 Starting Tool Calling Validation Tests...\n")
    
    try:
        await test_tool_registry()
        await test_token_vault()
        await test_ai_agent_integration()
        await test_role_based_filtering()
        
        print("🎉 All tests passed! Tool calling implementation is working correctly.")
        return True
        
    except Exception as e:
        print(f"❌ Test failed: {str(e)}")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)