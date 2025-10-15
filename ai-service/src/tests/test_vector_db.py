"""
Tests for Vector Database service with role-based access control.
"""

import pytest
import asyncio
from unittest.mock import Mock, AsyncMock, patch, MagicMock
from datetime import datetime
from typing import List, Dict, Any

from ..services.vector_db import VectorDatabaseService
from ..core.config import Settings
from ..models.requests import UserRole


class TestVectorDatabaseService:
    """Test suite for Vector Database service functionality."""
    
    @pytest.fixture
    def mock_settings(self):
        """Mock settings for testing."""
        settings = Mock(spec=Settings)
        settings.OPENAI_API_KEY = "test-key"
        settings.PINECONE_API_KEY = "test-pinecone-key"
        settings.PINECONE_ENVIRONMENT = "us-west1-gcp"
        settings.PINECONE_INDEX_NAME = "test-securebot-knowledge"
        settings.VECTOR_DIMENSION = 1536
        settings.MAX_RETRIEVED_DOCS = 5
        settings.SIMILARITY_THRESHOLD = 0.7
        return settings
    
    @pytest.fixture
    def mock_pinecone_client(self):
        """Mock Pinecone client."""
        mock_pc = Mock()
        mock_index = Mock()
        
        # Mock index operations
        mock_index.upsert = Mock()
        mock_index.query = Mock()
        mock_index.delete = Mock()
        mock_index.update = Mock()
        
        # Mock client operations
        mock_pc.Index.return_value = mock_index
        mock_pc.list_indexes.return_value = [Mock(name="test-securebot-knowledge")]
        mock_pc.create_index = Mock()
        
        return mock_pc, mock_index
    
    @pytest.fixture
    def mock_embeddings(self):
        """Mock OpenAI embeddings."""
        mock_embeddings = Mock()
        mock_embeddings.aembed_documents = AsyncMock(return_value=[
            [0.1] * 1536,  # Mock embedding vector
            [0.2] * 1536   # Another mock embedding vector
        ])
        return mock_embeddings
    
    @pytest.fixture
    def vector_db_service(self, mock_settings, mock_pinecone_client, mock_embeddings):
        """Create VectorDatabaseService instance for testing."""
        mock_pc, mock_index = mock_pinecone_client
        
        with patch('src.services.vector_db.Pinecone', return_value=mock_pc), \
             patch('src.services.vector_db.OpenAIEmbeddings', return_value=mock_embeddings):
            
            service = VectorDatabaseService(mock_settings)
            service.index = mock_index  # Set the mock index directly
            return service, mock_index
    
    @pytest.mark.asyncio
    async def test_store_document(self, vector_db_service):
        """Test storing a document with access control metadata."""
        service, mock_index = vector_db_service
        
        # Test document storage
        chunk_ids = await service.store_document(
            document_id="test_doc_1",
            content="This is a test security document with important information about incident response procedures.",
            metadata={
                "title": "Test Security Document",
                "source": "Security Team",
                "tags": ["incident-response", "security"]
            },
            access_level="internal"
        )
        
        # Verify embeddings were generated
        service.embeddings.aembed_documents.assert_called_once()
        
        # Verify upsert was called with proper structure
        mock_index.upsert.assert_called_once()
        upsert_call = mock_index.upsert.call_args[1]
        vectors = upsert_call["vectors"]
        
        # Check vector structure
        assert len(vectors) >= 1  # At least one chunk
        for vector in vectors:
            assert "id" in vector
            assert "values" in vector
            assert "metadata" in vector
            
            # Check metadata structure
            metadata = vector["metadata"]
            assert metadata["document_id"] == "test_doc_1"
            assert metadata["access_level"] == "internal"
            assert metadata["title"] == "Test Security Document"
            assert "chunk_index" in metadata
            assert "content" in metadata
            assert "created_at" in metadata
        
        # Verify chunk IDs format
        assert all(chunk_id.startswith("test_doc_1_chunk_") for chunk_id in chunk_ids)
    
    @pytest.mark.asyncio
    async def test_search_knowledge_with_role_filtering(self, vector_db_service):
        """Test knowledge search with role-based access filtering."""
        service, mock_index = vector_db_service
        
        # Mock search results
        mock_matches = [
            Mock(
                id="chunk_1",
                score=0.85,
                metadata={
                    "content": "Internal security procedure",
                    "access_level": "internal",
                    "document_id": "doc_1",
                    "title": "Security Guide"
                }
            ),
            Mock(
                id="chunk_2",
                score=0.78,
                metadata={
                    "content": "Public security information",
                    "access_level": "public",
                    "document_id": "doc_2",
                    "title": "Public Guide"
                }
            )
        ]
        
        mock_query_result = Mock()
        mock_query_result.matches = mock_matches
        mock_index.query.return_value = mock_query_result
        
        # Test search for security analyst (should access public and internal)
        results = await service.search_knowledge(
            query="security procedures",
            user_role="security_analyst",
            top_k=5,
            similarity_threshold=0.7
        )
        
        # Verify query was called with role-based filter
        mock_index.query.assert_called_once()
        query_call = mock_index.query.call_args[1]
        
        assert "filter" in query_call
        assert "access_level" in query_call["filter"]
        assert "$in" in query_call["filter"]["access_level"]
        
        # Verify accessible levels for security_analyst
        accessible_levels = query_call["filter"]["access_level"]["$in"]
        assert "public" in accessible_levels
        assert "internal" in accessible_levels
        assert "confidential" not in accessible_levels
        assert "restricted" not in accessible_levels
        
        # Verify results structure
        assert len(results) == 2
        for result in results:
            assert "id" in result
            assert "content" in result
            assert "score" in result
            assert "metadata" in result
            assert "access_level" in result
            assert result["score"] >= 0.7  # Above threshold
    
    @pytest.mark.asyncio
    async def test_search_knowledge_admin_access(self, vector_db_service):
        """Test knowledge search with admin role (full access)."""
        service, mock_index = vector_db_service
        
        # Mock search results with various access levels
        mock_matches = [
            Mock(
                id="chunk_1",
                score=0.95,
                metadata={
                    "content": "Restricted admin information",
                    "access_level": "restricted",
                    "document_id": "doc_1"
                }
            ),
            Mock(
                id="chunk_2", 
                score=0.88,
                metadata={
                    "content": "Confidential security data",
                    "access_level": "confidential",
                    "document_id": "doc_2"
                }
            )
        ]
        
        mock_query_result = Mock()
        mock_query_result.matches = mock_matches
        mock_index.query.return_value = mock_query_result
        
        # Test search for security admin (should access all levels)
        results = await service.search_knowledge(
            query="admin procedures",
            user_role="security_admin",
            top_k=5
        )
        
        # Verify query filter includes all access levels
        query_call = mock_index.query.call_args[1]
        accessible_levels = query_call["filter"]["access_level"]["$in"]
        
        assert "public" in accessible_levels
        assert "internal" in accessible_levels
        assert "confidential" in accessible_levels
        assert "restricted" in accessible_levels
        
        # Verify results
        assert len(results) == 2
        assert any(r["access_level"] == "restricted" for r in results)
        assert any(r["access_level"] == "confidential" for r in results)
    
    @pytest.mark.asyncio
    async def test_delete_document(self, vector_db_service):
        """Test deleting all chunks of a document."""
        service, mock_index = vector_db_service
        
        # Mock query response for finding chunks
        mock_matches = [
            Mock(id="doc_1_chunk_0"),
            Mock(id="doc_1_chunk_1"),
            Mock(id="doc_1_chunk_2")
        ]
        
        mock_query_result = Mock()
        mock_query_result.matches = mock_matches
        mock_index.query.return_value = mock_query_result
        
        # Test document deletion
        success = await service.delete_document("doc_1")
        
        # Verify query was called to find chunks
        mock_index.query.assert_called_once()
        query_call = mock_index.query.call_args[1]
        assert query_call["filter"]["document_id"] == "doc_1"
        
        # Verify delete was called with chunk IDs
        mock_index.delete.assert_called_once()
        delete_call = mock_index.delete.call_args[1]
        assert delete_call["ids"] == ["doc_1_chunk_0", "doc_1_chunk_1", "doc_1_chunk_2"]
        
        assert success is True
    
    @pytest.mark.asyncio
    async def test_update_access_level(self, vector_db_service):
        """Test updating access level for document chunks."""
        service, mock_index = vector_db_service
        
        # Mock query response for finding chunks
        mock_matches = [
            Mock(
                id="doc_1_chunk_0",
                metadata={"access_level": "internal", "title": "Test Doc"}
            ),
            Mock(
                id="doc_1_chunk_1", 
                metadata={"access_level": "internal", "title": "Test Doc"}
            )
        ]
        
        mock_query_result = Mock()
        mock_query_result.matches = mock_matches
        mock_index.query.return_value = mock_query_result
        
        # Test access level update
        success = await service.update_access_level("doc_1", "confidential")
        
        # Verify query was called to find chunks
        mock_index.query.assert_called_once()
        
        # Verify update was called with new access level
        mock_index.update.assert_called_once()
        update_call = mock_index.update.call_args[1]
        updates = update_call["updates"]
        
        assert len(updates) == 2
        for update in updates:
            assert update["set_metadata"]["access_level"] == "confidential"
            assert update["set_metadata"]["title"] == "Test Doc"  # Other metadata preserved
        
        assert success is True
    
    def test_get_accessible_levels(self, vector_db_service):
        """Test role-based access level determination."""
        service, _ = vector_db_service
        
        # Test security analyst access
        analyst_levels = service._get_accessible_levels("security_analyst")
        assert analyst_levels == ["public", "internal"]
        
        # Test incident manager access
        manager_levels = service._get_accessible_levels("incident_manager")
        assert manager_levels == ["public", "internal", "confidential"]
        
        # Test security admin access
        admin_levels = service._get_accessible_levels("security_admin")
        assert admin_levels == ["public", "internal", "confidential", "restricted"]
        
        # Test unknown role (default to public only)
        unknown_levels = service._get_accessible_levels("unknown_role")
        assert unknown_levels == ["public"]
    
    @pytest.mark.asyncio
    async def test_get_document_stats(self, vector_db_service):
        """Test getting document statistics with role filtering."""
        service, mock_index = vector_db_service
        
        # Mock query response with various documents and access levels
        mock_matches = [
            Mock(metadata={"document_id": "doc_1", "access_level": "public"}),
            Mock(metadata={"document_id": "doc_1", "access_level": "public"}),
            Mock(metadata={"document_id": "doc_2", "access_level": "internal"}),
            Mock(metadata={"document_id": "doc_2", "access_level": "internal"}),
            Mock(metadata={"document_id": "doc_3", "access_level": "internal"}),
        ]
        
        mock_query_result = Mock()
        mock_query_result.matches = mock_matches
        mock_index.query.return_value = mock_query_result
        
        # Test stats for security analyst
        stats = await service.get_document_stats("security_analyst")
        
        # Verify query filter
        query_call = mock_index.query.call_args[1]
        accessible_levels = query_call["filter"]["access_level"]["$in"]
        assert "public" in accessible_levels
        assert "internal" in accessible_levels
        
        # Verify stats structure
        assert stats["total_documents"] == 3  # doc_1, doc_2, doc_3
        assert stats["total_chunks"] == 5
        assert stats["access_level_distribution"]["public"] == 2
        assert stats["access_level_distribution"]["internal"] == 3
        assert stats["accessible_levels"] == ["public", "internal"]
    
    @pytest.mark.asyncio
    async def test_generate_embeddings(self, vector_db_service):
        """Test embedding generation."""
        service, _ = vector_db_service
        
        texts = ["First text to embed", "Second text to embed"]
        embeddings = await service._generate_embeddings(texts)
        
        # Verify embeddings service was called
        service.embeddings.aembed_documents.assert_called_once_with(texts)
        
        # Verify return format
        assert len(embeddings) == 2
        assert len(embeddings[0]) == 1536  # OpenAI embedding dimension
        assert len(embeddings[1]) == 1536
    
    @pytest.mark.asyncio
    async def test_search_knowledge_similarity_threshold(self, vector_db_service):
        """Test that similarity threshold filtering works correctly."""
        service, mock_index = vector_db_service
        
        # Mock search results with varying scores
        mock_matches = [
            Mock(
                id="chunk_1",
                score=0.85,  # Above threshold
                metadata={
                    "content": "High relevance content",
                    "access_level": "public"
                }
            ),
            Mock(
                id="chunk_2",
                score=0.65,  # Below threshold
                metadata={
                    "content": "Low relevance content", 
                    "access_level": "public"
                }
            ),
            Mock(
                id="chunk_3",
                score=0.75,  # Above threshold
                metadata={
                    "content": "Medium relevance content",
                    "access_level": "public"
                }
            )
        ]
        
        mock_query_result = Mock()
        mock_query_result.matches = mock_matches
        mock_index.query.return_value = mock_query_result
        
        # Test search with threshold filtering
        results = await service.search_knowledge(
            query="test query",
            user_role="security_analyst",
            similarity_threshold=0.7
        )
        
        # Should only return results above threshold
        assert len(results) == 2
        assert all(r["score"] >= 0.7 for r in results)
        assert results[0]["score"] == 0.85
        assert results[1]["score"] == 0.75
    
    @pytest.mark.asyncio
    async def test_error_handling(self, vector_db_service):
        """Test error handling in vector database operations."""
        service, mock_index = vector_db_service
        
        # Test store document error
        service.embeddings.aembed_documents.side_effect = Exception("Embedding error")
        
        with pytest.raises(Exception, match="Embedding error"):
            await service.store_document("test_doc", "content", {}, "public")
        
        # Reset mock
        service.embeddings.aembed_documents.side_effect = None
        service.embeddings.aembed_documents.return_value = [[0.1] * 1536]
        
        # Test search error
        mock_index.query.side_effect = Exception("Search error")
        
        with pytest.raises(Exception, match="Search error"):
            await service.search_knowledge("query", "security_analyst")
        
        # Test delete error
        mock_index.query.side_effect = None
        mock_index.query.return_value = Mock(matches=[Mock(id="chunk_1")])
        mock_index.delete.side_effect = Exception("Delete error")
        
        success = await service.delete_document("doc_1")
        assert success is False  # Should handle error gracefully


class TestVectorDatabaseIntegration:
    """Integration tests for vector database with different scenarios."""
    
    @pytest.mark.asyncio
    async def test_full_document_lifecycle(self):
        """Test complete document lifecycle: store, search, update, delete."""
        # This would be a more comprehensive integration test
        # For now, we'll test the workflow with mocks
        
        mock_settings = Mock(spec=Settings)
        mock_settings.OPENAI_API_KEY = "test-key"
        mock_settings.PINECONE_API_KEY = "test-key"
        mock_settings.PINECONE_ENVIRONMENT = "test-env"
        mock_settings.PINECONE_INDEX_NAME = "test-index"
        mock_settings.VECTOR_DIMENSION = 1536
        mock_settings.MAX_RETRIEVED_DOCS = 5
        mock_settings.SIMILARITY_THRESHOLD = 0.7
        
        with patch('src.services.vector_db.Pinecone') as mock_pinecone, \
             patch('src.services.vector_db.OpenAIEmbeddings') as mock_embeddings_class:
            
            # Setup mocks
            mock_pc = Mock()
            mock_index = Mock()
            mock_pc.Index.return_value = mock_index
            mock_pc.list_indexes.return_value = [Mock(name="test-index")]
            mock_pinecone.return_value = mock_pc
            
            mock_embeddings = Mock()
            mock_embeddings.aembed_documents = AsyncMock(return_value=[[0.1] * 1536])
            mock_embeddings_class.return_value = mock_embeddings
            
            service = VectorDatabaseService(mock_settings)
            
            # 1. Store document
            chunk_ids = await service.store_document(
                document_id="lifecycle_doc",
                content="This is a test document for lifecycle testing.",
                metadata={"title": "Lifecycle Test"},
                access_level="internal"
            )
            
            assert len(chunk_ids) > 0
            mock_index.upsert.assert_called_once()
            
            # 2. Search for document
            mock_matches = [Mock(
                id=chunk_ids[0],
                score=0.9,
                metadata={
                    "content": "This is a test document for lifecycle testing.",
                    "access_level": "internal",
                    "document_id": "lifecycle_doc"
                }
            )]
            mock_index.query.return_value = Mock(matches=mock_matches)
            
            results = await service.search_knowledge("lifecycle test", "incident_manager")
            assert len(results) == 1
            assert results[0]["id"] == chunk_ids[0]
            
            # 3. Update access level
            mock_index.query.return_value = Mock(matches=[Mock(
                id=chunk_ids[0],
                metadata={"access_level": "internal", "title": "Lifecycle Test"}
            )])
            
            success = await service.update_access_level("lifecycle_doc", "confidential")
            assert success is True
            mock_index.update.assert_called_once()
            
            # 4. Delete document
            mock_index.query.return_value = Mock(matches=[Mock(id=chunk_ids[0])])
            
            success = await service.delete_document("lifecycle_doc")
            assert success is True
            mock_index.delete.assert_called_once()