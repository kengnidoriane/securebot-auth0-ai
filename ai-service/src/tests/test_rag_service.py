"""
Tests for RAG (Retrieval-Augmented Generation) service with authorization.
"""

import pytest
import asyncio
from unittest.mock import Mock, AsyncMock, patch
from datetime import datetime
from typing import List, Dict, Any

from ..services.rag_service import RAGService
from ..services.vector_db import VectorDatabaseService
from ..core.config import Settings
from ..models.requests import UserRole


class TestRAGService:
    """Test suite for RAG service functionality."""
    
    @pytest.fixture
    def mock_settings(self):
        """Mock settings for testing."""
        settings = Mock(spec=Settings)
        settings.OPENAI_API_KEY = "test-key"
        settings.OPENAI_MODEL = "gpt-4"
        settings.OPENAI_TEMPERATURE = 0.1
        settings.OPENAI_MAX_TOKENS = 2000
        settings.MAX_RETRIEVED_DOCS = 5
        settings.SIMILARITY_THRESHOLD = 0.7
        return settings
    
    @pytest.fixture
    def mock_vector_db(self):
        """Mock vector database service."""
        vector_db = Mock(spec=VectorDatabaseService)
        return vector_db
    
    @pytest.fixture
    def rag_service(self, mock_settings, mock_vector_db):
        """Create RAG service instance for testing."""
        with patch('src.services.rag_service.OpenAI'), \
             patch('src.services.rag_service.LLMChain'):
            service = RAGService(mock_settings, mock_vector_db)
            return service
    
    @pytest.mark.asyncio
    async def test_retrieve_and_generate_with_knowledge(self, rag_service, mock_vector_db):
        """Test RAG with relevant knowledge retrieval."""
        # Mock knowledge chunks
        mock_knowledge = [
            {
                "id": "chunk_1",
                "content": "Incident response procedure: First, isolate the affected system.",
                "score": 0.85,
                "access_level": "internal",
                "metadata": {
                    "title": "IR Playbook",
                    "source": "Security Team",
                    "document_id": "doc_1"
                }
            },
            {
                "id": "chunk_2", 
                "content": "For malware incidents, run full system scan immediately.",
                "score": 0.78,
                "access_level": "internal",
                "metadata": {
                    "title": "Malware Response",
                    "source": "SOC Team",
                    "document_id": "doc_2"
                }
            }
        ]
        
        # Mock vector DB search
        mock_vector_db.search_knowledge = AsyncMock(return_value=mock_knowledge)
        
        # Mock LLM chain response
        rag_service.rag_chain = AsyncMock()
        rag_service.rag_chain.arun = AsyncMock(return_value="Based on the incident response procedure, you should first isolate the affected system and then run a full system scan.")
        
        # Test RAG generation
        response, knowledge_accessed = await rag_service.retrieve_and_generate(
            query="How should I respond to a malware incident?",
            user_role="security_analyst",
            user_id="user_123",
            session_id="session_456"
        )
        
        # Verify vector DB was called with correct parameters
        mock_vector_db.search_knowledge.assert_called_once_with(
            query="How should I respond to a malware incident?",
            user_role="security_analyst",
            top_k=5,
            similarity_threshold=0.7
        )
        
        # Verify response
        assert response == "Based on the incident response procedure, you should first isolate the affected system and then run a full system scan."
        assert len(knowledge_accessed) == 2
        assert knowledge_accessed[0].knowledge_id == "chunk_1"
        assert knowledge_accessed[0].access_level == "internal"
        assert knowledge_accessed[0].user_id == "user_123"
        assert knowledge_accessed[0].session_id == "session_456"
    
    @pytest.mark.asyncio
    async def test_retrieve_and_generate_no_knowledge(self, rag_service, mock_vector_db):
        """Test RAG when no relevant knowledge is found."""
        # Mock empty knowledge response
        mock_vector_db.search_knowledge = AsyncMock(return_value=[])
        
        # Mock LLM chain response
        rag_service.rag_chain = AsyncMock()
        rag_service.rag_chain.arun = AsyncMock(return_value="I don't have specific information about that topic in my knowledge base.")
        
        # Test RAG generation
        response, knowledge_accessed = await rag_service.retrieve_and_generate(
            query="What is the capital of Mars?",
            user_role="security_analyst",
            user_id="user_123",
            session_id="session_456"
        )
        
        # Verify response
        assert "don't have specific information" in response
        assert len(knowledge_accessed) == 0
    
    @pytest.mark.asyncio
    async def test_store_knowledge(self, rag_service, mock_vector_db):
        """Test storing new knowledge in the vector database."""
        # Mock vector DB store response
        mock_vector_db.store_document = AsyncMock(return_value=["chunk_1", "chunk_2"])
        
        # Test knowledge storage
        document_id = await rag_service.store_knowledge(
            content="This is a security procedure for handling data breaches.",
            title="Data Breach Response",
            source="Security Team",
            access_level="confidential",
            tags=["data-breach", "incident-response"],
            metadata={"department": "security"}
        )
        
        # Verify vector DB was called
        mock_vector_db.store_document.assert_called_once()
        call_args = mock_vector_db.store_document.call_args
        
        assert call_args[1]["content"] == "This is a security procedure for handling data breaches."
        assert call_args[1]["access_level"] == "confidential"
        assert call_args[1]["metadata"]["title"] == "Data Breach Response"
        assert call_args[1]["metadata"]["tags"] == ["data-breach", "incident-response"]
        
        # Verify document ID format
        assert document_id.startswith("knowledge_")
    
    @pytest.mark.asyncio
    async def test_update_knowledge_access(self, rag_service, mock_vector_db):
        """Test updating knowledge access level."""
        # Mock vector DB update response
        mock_vector_db.update_access_level = AsyncMock(return_value=True)
        
        # Test access level update
        success = await rag_service.update_knowledge_access("doc_123", "restricted")
        
        # Verify vector DB was called
        mock_vector_db.update_access_level.assert_called_once_with("doc_123", "restricted")
        assert success is True
    
    @pytest.mark.asyncio
    async def test_delete_knowledge(self, rag_service, mock_vector_db):
        """Test deleting knowledge from vector database."""
        # Mock vector DB delete response
        mock_vector_db.delete_document = AsyncMock(return_value=True)
        
        # Test knowledge deletion
        success = await rag_service.delete_knowledge("doc_123")
        
        # Verify vector DB was called
        mock_vector_db.delete_document.assert_called_once_with("doc_123")
        assert success is True
    
    @pytest.mark.asyncio
    async def test_get_accessible_knowledge_stats(self, rag_service, mock_vector_db):
        """Test getting knowledge statistics for user role."""
        # Mock vector DB stats response
        mock_stats = {
            "total_documents": 25,
            "total_chunks": 150,
            "access_level_distribution": {
                "public": 50,
                "internal": 75,
                "confidential": 25
            },
            "accessible_levels": ["public", "internal"]
        }
        mock_vector_db.get_document_stats = AsyncMock(return_value=mock_stats)
        
        # Test stats retrieval
        stats = await rag_service.get_accessible_knowledge_stats("security_analyst")
        
        # Verify vector DB was called
        mock_vector_db.get_document_stats.assert_called_once_with("security_analyst")
        assert stats == mock_stats
    
    def test_format_context_with_knowledge(self, rag_service):
        """Test context formatting with knowledge chunks."""
        knowledge_chunks = [
            {
                "content": "First step in incident response",
                "score": 0.9,
                "access_level": "internal",
                "metadata": {
                    "title": "IR Guide",
                    "source": "Security Team"
                }
            },
            {
                "content": "Second step involves containment",
                "score": 0.8,
                "access_level": "internal",
                "metadata": {
                    "title": "Containment Procedures",
                    "source": "SOC"
                }
            }
        ]
        
        context = rag_service._format_context(knowledge_chunks, "security_analyst")
        
        assert "Source 1" in context
        assert "Source 2" in context
        assert "First step in incident response" in context
        assert "Second step involves containment" in context
        assert "Relevance: 0.90" in context
        assert "Relevance: 0.80" in context
    
    def test_format_context_empty(self, rag_service):
        """Test context formatting with no knowledge chunks."""
        context = rag_service._format_context([], "security_analyst")
        assert context == "No relevant information found in the knowledge base."
    
    def test_create_knowledge_access_records(self, rag_service):
        """Test creation of knowledge access records for audit."""
        knowledge_chunks = [
            {
                "id": "chunk_1",
                "access_level": "internal",
                "score": 0.85,
                "metadata": {"document_id": "doc_1"}
            },
            {
                "id": "chunk_2",
                "access_level": "confidential", 
                "score": 0.75,
                "metadata": {"document_id": "doc_2"}
            }
        ]
        
        records = rag_service._create_knowledge_access_records(
            knowledge_chunks=knowledge_chunks,
            user_id="user_123",
            session_id="session_456",
            query="test query"
        )
        
        assert len(records) == 2
        assert records[0].knowledge_id == "chunk_1"
        assert records[0].document_id == "doc_1"
        assert records[0].access_level == "internal"
        assert records[0].user_id == "user_123"
        assert records[0].session_id == "session_456"
        assert records[0].query == "test query"
        assert records[0].relevance_score == 0.85
        
        assert records[1].knowledge_id == "chunk_2"
        assert records[1].access_level == "confidential"
        assert records[1].relevance_score == 0.75
    
    @pytest.mark.asyncio
    async def test_search_knowledge_by_filters(self, rag_service, mock_vector_db):
        """Test searching knowledge with additional filters."""
        # Mock vector DB search response
        mock_results = [
            {
                "id": "chunk_1",
                "content": "Filtered knowledge content",
                "score": 0.8,
                "access_level": "internal"
            }
        ]
        mock_vector_db.search_knowledge = AsyncMock(return_value=mock_results)
        
        # Test filtered search
        results = await rag_service.search_knowledge_by_filters(
            user_role="security_analyst",
            filters={"query": "incident response"},
            limit=10
        )
        
        # Verify vector DB was called
        mock_vector_db.search_knowledge.assert_called_once_with(
            query="incident response",
            user_role="security_analyst",
            top_k=10
        )
        assert results == mock_results
    
    @pytest.mark.asyncio
    async def test_search_knowledge_by_filters_no_query(self, rag_service, mock_vector_db):
        """Test searching knowledge with no query filter."""
        # Test search without query
        results = await rag_service.search_knowledge_by_filters(
            user_role="security_analyst",
            filters={},
            limit=10
        )
        
        # Should return empty results when no query provided
        assert results == []
        mock_vector_db.search_knowledge.assert_not_called()


class TestRAGServiceIntegration:
    """Integration tests for RAG service with different user roles."""
    
    @pytest.fixture
    def mock_settings(self):
        """Mock settings for integration testing."""
        settings = Mock(spec=Settings)
        settings.OPENAI_API_KEY = "test-key"
        settings.OPENAI_MODEL = "gpt-4"
        settings.OPENAI_TEMPERATURE = 0.1
        settings.OPENAI_MAX_TOKENS = 2000
        settings.MAX_RETRIEVED_DOCS = 5
        settings.SIMILARITY_THRESHOLD = 0.7
        return settings
    
    @pytest.mark.asyncio
    async def test_role_based_knowledge_access(self, mock_settings):
        """Test that different roles get appropriate knowledge access."""
        # Mock vector database with role-based filtering
        mock_vector_db = Mock(spec=VectorDatabaseService)
        
        # Mock different responses for different roles
        async def mock_search_knowledge(query, user_role, **kwargs):
            if user_role == "security_analyst":
                return [
                    {
                        "id": "public_chunk",
                        "content": "Public security information",
                        "access_level": "public",
                        "score": 0.8,
                        "metadata": {"title": "Public Guide"}
                    }
                ]
            elif user_role == "incident_manager":
                return [
                    {
                        "id": "internal_chunk",
                        "content": "Internal incident procedures",
                        "access_level": "internal",
                        "score": 0.9,
                        "metadata": {"title": "Internal Guide"}
                    }
                ]
            elif user_role == "security_admin":
                return [
                    {
                        "id": "confidential_chunk",
                        "content": "Confidential security protocols",
                        "access_level": "confidential",
                        "score": 0.95,
                        "metadata": {"title": "Admin Guide"}
                    }
                ]
            return []
        
        mock_vector_db.search_knowledge = mock_search_knowledge
        
        with patch('src.services.rag_service.OpenAI'), \
             patch('src.services.rag_service.LLMChain') as mock_chain:
            
            # Mock LLM response
            mock_chain_instance = Mock()
            mock_chain_instance.arun = AsyncMock(return_value="Role-based response")
            mock_chain.return_value = mock_chain_instance
            
            rag_service = RAGService(mock_settings, mock_vector_db)
            
            # Test analyst access
            response, knowledge = await rag_service.retrieve_and_generate(
                query="Security procedures",
                user_role="security_analyst",
                user_id="analyst_1",
                session_id="session_1"
            )
            
            assert len(knowledge) == 1
            assert knowledge[0].access_level == "public"
            
            # Test manager access
            response, knowledge = await rag_service.retrieve_and_generate(
                query="Security procedures",
                user_role="incident_manager",
                user_id="manager_1",
                session_id="session_2"
            )
            
            assert len(knowledge) == 1
            assert knowledge[0].access_level == "internal"
            
            # Test admin access
            response, knowledge = await rag_service.retrieve_and_generate(
                query="Security procedures",
                user_role="security_admin",
                user_id="admin_1",
                session_id="session_3"
            )
            
            assert len(knowledge) == 1
            assert knowledge[0].access_level == "confidential"