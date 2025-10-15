"""
Tests for AI Agent Service core functionality.
"""

import os
import pytest
import pytest_asyncio
import asyncio
from unittest.mock import Mock, AsyncMock, patch
from datetime import datetime

# Set testing environment
os.environ["TESTING"] = "true"

from ..services.ai_agent import AIAgentService
from ..services.session_manager import SessionManager
from ..services.prompt_templates import PromptTemplateManager


class TestAIAgentService:
    """Test cases for AI Agent Service."""
    
    @pytest_asyncio.fixture
    async def ai_agent(self):
        """Create AI agent service for testing."""
        service = AIAgentService()
        await service.initialize()
        yield service
        await service.cleanup()
    
    @pytest.mark.asyncio
    async def test_initialization(self):
        """Test AI agent service initialization."""
        service = AIAgentService()
        await service.initialize()
        
        assert service._initialized is True
        assert service.llm is not None
        assert service.session_manager is not None
        assert service.prompt_manager is not None
        
        await service.cleanup()
    
    @pytest.mark.asyncio
    async def test_chat_with_new_session(self, ai_agent):
        """Test chat functionality with new session."""
        response = await ai_agent.chat(
            message="What are the current incidents?",
            user_id="test_user_123",
            user_role="security_analyst"
        )
        
        assert "security_analyst" in response.message
        assert response.session_id is not None
        assert response.response_time > 0
        assert isinstance(response.timestamp, datetime)
        assert response.tools_used == []
        assert response.knowledge_accessed == []
    
    @pytest.mark.asyncio
    async def test_chat_with_existing_session(self, ai_agent):
        """Test chat functionality with existing session."""
        session_id = "test_session_123"
        
        # First message
        response1 = await ai_agent.chat(
            message="Hello",
            user_id="test_user_123",
            user_role="security_analyst",
            session_id=session_id
        )
        
        # Second message in same session
        response2 = await ai_agent.chat(
            message="What incidents are active?",
            user_id="test_user_123",
            user_role="security_analyst",
            session_id=session_id
        )
        
        assert response1.session_id == session_id
        assert response2.session_id == session_id
        
        # Check conversation history
        history = await ai_agent.get_conversation_history(
            session_id=session_id,
            user_id="test_user_123",
            user_role="security_analyst"
        )
        
        assert len(history) == 4  # 2 user messages + 2 assistant messages
    
    @pytest.mark.asyncio
    async def test_query_functionality(self, ai_agent):
        """Test query functionality."""
        response = await ai_agent.query(
            query_type="incident_analysis",
            parameters={"incident_id": "INC-2024-001"},
            user_id="test_user_123",
            user_role="incident_manager"
        )
        
        assert response.query_type == "incident_analysis"
        assert "incident_manager" in response.result
        assert response.access_level == "incident_manager"
        assert response.response_time >= 0
        assert isinstance(response.timestamp, datetime)
    
    @pytest.mark.asyncio
    async def test_unauthorized_session_access(self, ai_agent):
        """Test that users cannot access other users' sessions."""
        session_id = "test_session_123"
        
        # Create session for user1
        await ai_agent.chat(
            message="Hello",
            user_id="user1",
            user_role="security_analyst",
            session_id=session_id
        )
        
        # Try to access session as user2
        with pytest.raises(ValueError, match="Unauthorized access to session"):
            await ai_agent.get_conversation_history(
                session_id=session_id,
                user_id="user2",
                user_role="security_analyst"
            )
    
    @pytest.mark.asyncio
    async def test_role_based_prompts(self, ai_agent):
        """Test that different roles get different prompts."""
        response = await ai_agent.chat(
            message="Test message",
            user_id="test_user",
            user_role="security_admin"
        )
        
        # Verify role is included in response
        assert "security_admin" in response.message


class TestSessionManager:
    """Test cases for Session Manager."""
    
    @pytest_asyncio.fixture
    async def session_manager(self):
        """Create session manager for testing."""
        manager = SessionManager()
        await manager.initialize()
        yield manager
        await manager.cleanup()
    
    @pytest.mark.asyncio
    async def test_create_session(self, session_manager):
        """Test session creation."""
        session = await session_manager.get_or_create_session(
            session_id="test_session",
            user_id="test_user",
            user_role="security_analyst"
        )
        
        assert session["session_id"] == "test_session"
        assert session["user_id"] == "test_user"
        assert session["user_role"] == "security_analyst"
        assert "created_at" in session
        assert "last_activity" in session
    
    @pytest.mark.asyncio
    async def test_conversation_history(self, session_manager):
        """Test conversation history management."""
        session_id = "test_session"
        
        # Add messages
        await session_manager.add_message(session_id, "user", "Hello")
        await session_manager.add_message(session_id, "assistant", "Hi there!")
        
        # Get history
        history = await session_manager.get_conversation_history(session_id)
        
        assert len(history) == 2
        assert history[0]["role"] == "user"
        assert history[0]["content"] == "Hello"
        assert history[1]["role"] == "assistant"
        assert history[1]["content"] == "Hi there!"
    
    @pytest.mark.asyncio
    async def test_session_authorization(self, session_manager):
        """Test session authorization."""
        session_id = "test_session"
        
        # Create session for user1
        await session_manager.get_or_create_session(
            session_id=session_id,
            user_id="user1",
            user_role="security_analyst"
        )
        
        # Try to access as user2
        with pytest.raises(ValueError):
            await session_manager.get_or_create_session(
                session_id=session_id,
                user_id="user2",
                user_role="security_analyst"
            )


class TestPromptTemplateManager:
    """Test cases for Prompt Template Manager."""
    
    @pytest_asyncio.fixture
    async def prompt_manager(self):
        """Create prompt template manager for testing."""
        manager = PromptTemplateManager()
        await manager.initialize()
        return manager
    
    @pytest.mark.asyncio
    async def test_system_prompt_generation(self, prompt_manager):
        """Test system prompt generation for different roles."""
        # Test security analyst prompt
        analyst_prompt = await prompt_manager.get_system_prompt("security_analyst")
        assert "Security Analyst" in analyst_prompt
        assert "SIEM query tools" in analyst_prompt
        
        # Test incident manager prompt
        manager_prompt = await prompt_manager.get_system_prompt("incident_manager")
        assert "Incident Response Manager" in manager_prompt
        assert "team coordination" in manager_prompt
        
        # Test security admin prompt
        admin_prompt = await prompt_manager.get_system_prompt("security_admin")
        assert "Security Administrator" in admin_prompt
        assert "Full Capabilities" in admin_prompt
    
    @pytest.mark.asyncio
    async def test_query_prompt_generation(self, prompt_manager):
        """Test query prompt generation."""
        prompt = await prompt_manager.get_query_prompt(
            query_type="incident_analysis",
            user_role="security_analyst",
            parameters={"incident_id": "INC-001"}
        )
        
        assert "incident_analysis" in prompt.lower()
        assert "INC-001" in prompt
    
    @pytest.mark.asyncio
    async def test_role_capabilities(self, prompt_manager):
        """Test role capabilities retrieval."""
        # Test analyst capabilities
        analyst_tools = await prompt_manager.get_available_tools("security_analyst")
        assert "siem_query" in analyst_tools
        assert "basic_threat_intel" in analyst_tools
        
        # Test admin capabilities
        admin_tools = await prompt_manager.get_available_tools("security_admin")
        assert "all_security_tools" in admin_tools
        
        # Test knowledge access levels
        analyst_access = await prompt_manager.get_knowledge_access_levels("security_analyst")
        assert "public" in analyst_access
        assert "internal" in analyst_access
        assert "restricted" not in analyst_access
        
        admin_access = await prompt_manager.get_knowledge_access_levels("security_admin")
        assert "restricted" in admin_access