#!/usr/bin/env python3
"""
Validation script for AI Agent Service implementation.
Tests basic functionality without requiring external dependencies.
"""

import sys
import os
import asyncio
from unittest.mock import Mock, AsyncMock, patch

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'src'))

async def validate_ai_agent():
    """Validate AI Agent Service implementation."""
    print("🔍 Validating AI Agent Service implementation...")
    
    try:
        # Import required modules
        from services.ai_agent import AIAgentService
        from services.session_manager import SessionManager
        from services.prompt_templates import PromptTemplateManager
        from models.requests import ChatRequest, QueryRequest
        from models.responses import ChatResponse, QueryResponse
        
        print("✅ All imports successful")
        
        # Test Session Manager
        print("\n📝 Testing Session Manager...")
        session_manager = SessionManager()
        await session_manager.initialize()
        
        # Create a test session
        session = await session_manager.get_or_create_session(
            session_id="test_session",
            user_id="test_user",
            user_role="security_analyst"
        )
        
        assert session["session_id"] == "test_session"
        assert session["user_id"] == "test_user"
        print("✅ Session Manager working correctly")
        
        # Test conversation history
        await session_manager.add_message("test_session", "user", "Hello")
        await session_manager.add_message("test_session", "assistant", "Hi there!")
        
        history = await session_manager.get_conversation_history("test_session")
        assert len(history) == 2
        print("✅ Conversation history working correctly")
        
        await session_manager.cleanup()
        
        # Test Prompt Template Manager
        print("\n🎯 Testing Prompt Template Manager...")
        prompt_manager = PromptTemplateManager()
        await prompt_manager.initialize()
        
        # Test system prompt generation
        analyst_prompt = await prompt_manager.get_system_prompt("security_analyst")
        assert "Security Analyst" in analyst_prompt
        print("✅ System prompt generation working correctly")
        
        # Test query prompt generation
        query_prompt = await prompt_manager.get_query_prompt(
            "incident_analysis",
            "security_analyst",
            {"incident_id": "INC-001"}
        )
        assert "incident_analysis" in query_prompt.lower()
        print("✅ Query prompt generation working correctly")
        
        # Test role capabilities
        tools = await prompt_manager.get_available_tools("security_analyst")
        assert "siem_query" in tools
        print("✅ Role capabilities working correctly")
        
        # Test AI Agent Service (with mocked LLM)
        print("\n🤖 Testing AI Agent Service...")
        
        with patch('langchain_openai.ChatOpenAI') as mock_llm_class:
            # Mock the LLM
            mock_llm = AsyncMock()
            mock_llm_class.return_value = mock_llm
            
            # Mock LLM response
            mock_response = Mock()
            mock_response.generations = [[Mock(text="Test AI response from SecureBot")]]
            mock_llm.agenerate.return_value = mock_response
            
            # Initialize AI Agent
            ai_agent = AIAgentService()
            await ai_agent.initialize()
            
            assert ai_agent._initialized is True
            print("✅ AI Agent Service initialization successful")
            
            # Test chat functionality
            response = await ai_agent.chat(
                message="What are the current security incidents?",
                user_id="test_user_123",
                user_role="security_analyst"
            )
            
            assert response.message == "Test AI response from SecureBot"
            assert response.session_id is not None
            assert response.response_time > 0
            print("✅ Chat functionality working correctly")
            
            # Test query functionality
            query_response = await ai_agent.query(
                query_type="incident_analysis",
                parameters={"incident_id": "INC-2024-001"},
                user_id="test_user_123",
                user_role="incident_manager"
            )
            
            assert query_response.query_type == "incident_analysis"
            assert query_response.result == "Test AI response from SecureBot"
            assert query_response.access_level == "incident_manager"
            print("✅ Query functionality working correctly")
            
            await ai_agent.cleanup()
        
        print("\n🎉 All validations passed! AI Agent Service implementation is working correctly.")
        return True
        
    except Exception as e:
        print(f"\n❌ Validation failed: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

async def validate_api_models():
    """Validate API request/response models."""
    print("\n📋 Validating API Models...")
    
    try:
        from models.requests import ChatRequest, QueryRequest
        from models.responses import ChatResponse, QueryResponse, HealthResponse
        from datetime import datetime
        
        # Test ChatRequest
        chat_req = ChatRequest(
            message="Test message",
            session_id="test_session"
        )
        assert chat_req.message == "Test message"
        print("✅ ChatRequest model working correctly")
        
        # Test ChatResponse
        chat_resp = ChatResponse(
            message="AI response",
            session_id="test_session",
            response_time=1.5,
            timestamp=datetime.utcnow(),
            tools_used=[],
            knowledge_accessed=[],
            suggested_actions=[]
        )
        assert chat_resp.message == "AI response"
        print("✅ ChatResponse model working correctly")
        
        # Test QueryRequest
        query_req = QueryRequest(
            query_type="incident_analysis",
            parameters={"incident_id": "INC-001"}
        )
        assert query_req.query_type == "incident_analysis"
        print("✅ QueryRequest model working correctly")
        
        # Test QueryResponse
        query_resp = QueryResponse(
            query_type="incident_analysis",
            result="Analysis complete",
            access_level="security_analyst",
            response_time=2.1,
            timestamp=datetime.utcnow(),
            filtered_fields=[],
            tools_used=[],
            knowledge_accessed=[]
        )
        assert query_resp.query_type == "incident_analysis"
        print("✅ QueryResponse model working correctly")
        
        # Test HealthResponse
        health_resp = HealthResponse(
            status="healthy",
            service="ai-service",
            version="1.0.0"
        )
        assert health_resp.status == "healthy"
        print("✅ HealthResponse model working correctly")
        
        return True
        
    except Exception as e:
        print(f"❌ API model validation failed: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

async def main():
    """Main validation function."""
    print("🚀 Starting SecureBot AI Service Validation")
    print("=" * 50)
    
    # Validate API models first
    models_ok = await validate_api_models()
    
    if models_ok:
        # Validate AI agent implementation
        agent_ok = await validate_ai_agent()
        
        if agent_ok:
            print("\n" + "=" * 50)
            print("🎯 VALIDATION SUMMARY")
            print("✅ All components validated successfully!")
            print("✅ AI Agent Service is ready for integration")
            print("✅ Session management working correctly")
            print("✅ Role-based prompt templates implemented")
            print("✅ API models properly defined")
            print("\n🚀 Ready to proceed with tool calling and RAG implementation!")
            return True
        else:
            print("\n❌ AI Agent validation failed")
            return False
    else:
        print("\n❌ API model validation failed")
        return False

if __name__ == "__main__":
    # Set environment variables for testing
    os.environ.setdefault("AUTH0_DOMAIN", "test.auth0.com")
    os.environ.setdefault("AUTH0_AUDIENCE", "test-audience")
    os.environ.setdefault("AUTH0_CLIENT_ID", "test-client-id")
    os.environ.setdefault("AUTH0_CLIENT_SECRET", "test-client-secret")
    os.environ.setdefault("OPENAI_API_KEY", "test-api-key")
    os.environ.setdefault("PINECONE_API_KEY", "test-pinecone-key")
    os.environ.setdefault("PINECONE_ENVIRONMENT", "test-env")
    os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost/test")
    os.environ.setdefault("SIEM_API_URL", "https://test-siem.com/api")
    os.environ.setdefault("TICKETING_API_URL", "https://test-tickets.com/api")
    os.environ.setdefault("THREAT_INTEL_API_URL", "https://test-intel.com/api")
    
    success = asyncio.run(main())
    sys.exit(0 if success else 1)