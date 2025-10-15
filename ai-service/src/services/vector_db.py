"""
Vector database service for managing knowledge embeddings with access control.
"""

import logging
from typing import List, Dict, Any, Optional, Tuple
import hashlib
import json
from datetime import datetime

# Mock imports for testing without full dependencies
try:
    from pinecone import Pinecone, ServerlessSpec
    PINECONE_AVAILABLE = True
except ImportError:
    # Mock Pinecone classes for testing
    class Pinecone:
        def __init__(self, api_key: str):
            self.api_key = api_key
        
        def list_indexes(self):
            return []
        
        def create_index(self, **kwargs):
            pass
        
        def Index(self, name: str):
            return MockIndex()
    
    class ServerlessSpec:
        def __init__(self, cloud: str, region: str):
            self.cloud = cloud
            self.region = region
    
    class MockIndex:
        def upsert(self, vectors):
            pass
        
        def query(self, **kwargs):
            return MockQueryResult()
        
        def delete(self, ids):
            pass
        
        def update(self, updates):
            pass
    
    class MockQueryResult:
        def __init__(self):
            self.matches = []
    
    PINECONE_AVAILABLE = False

try:
    from langchain.embeddings import OpenAIEmbeddings
    from langchain.text_splitter import RecursiveCharacterTextSplitter
    LANGCHAIN_AVAILABLE = True
except ImportError:
    # Mock classes for testing
    class OpenAIEmbeddings:
        def __init__(self, **kwargs):
            pass
        
        async def aembed_documents(self, texts: List[str]) -> List[List[float]]:
            # Return mock embeddings
            return [[0.1] * 1536 for _ in texts]
    
    class RecursiveCharacterTextSplitter:
        def __init__(self, **kwargs):
            self.chunk_size = kwargs.get('chunk_size', 1000)
        
        def split_text(self, text: str) -> List[str]:
            # Simple text splitting for testing
            chunks = []
            for i in range(0, len(text), self.chunk_size):
                chunks.append(text[i:i + self.chunk_size])
            return chunks
    
    LANGCHAIN_AVAILABLE = False

from ..core.config import Settings
from ..models.requests import UserRole

logger = logging.getLogger(__name__)


class VectorDatabaseService:
    """Service for managing vector embeddings with role-based access control."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
        
        if LANGCHAIN_AVAILABLE:
            self.embeddings = OpenAIEmbeddings(
                openai_api_key=settings.OPENAI_API_KEY,
                model="text-embedding-ada-002"
            )
        else:
            self.embeddings = OpenAIEmbeddings()  # Mock for testing
        
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            length_function=len,
        )
        
        # Initialize Pinecone
        if PINECONE_AVAILABLE:
            self.pc = Pinecone(api_key=settings.PINECONE_API_KEY)
            self.index_name = settings.PINECONE_INDEX_NAME
            self._ensure_index_exists()
            self.index = self.pc.Index(self.index_name)
        else:
            # Mock for testing
            self.pc = Pinecone(api_key="mock-key")
            self.index_name = "mock-index"
            self.index = self.pc.Index(self.index_name)
    
    def _ensure_index_exists(self):
        """Ensure the Pinecone index exists, create if it doesn't."""
        if not PINECONE_AVAILABLE:
            return  # Skip for testing
        
        try:
            existing_indexes = [index.name for index in self.pc.list_indexes()]
            
            if self.index_name not in existing_indexes:
                logger.info(f"Creating Pinecone index: {self.index_name}")
                self.pc.create_index(
                    name=self.index_name,
                    dimension=self.settings.VECTOR_DIMENSION,
                    metric="cosine",
                    spec=ServerlessSpec(
                        cloud="aws",
                        region=self.settings.PINECONE_ENVIRONMENT
                    )
                )
                logger.info(f"Successfully created index: {self.index_name}")
            else:
                logger.info(f"Index {self.index_name} already exists")
                
        except Exception as e:
            logger.error(f"Error managing Pinecone index: {str(e)}")
            raise
    
    async def store_document(
        self,
        document_id: str,
        content: str,
        metadata: Dict[str, Any],
        access_level: str = "public"
    ) -> List[str]:
        """
        Store a document in the vector database with access control metadata.
        
        Args:
            document_id: Unique identifier for the document
            content: Text content to embed and store
            metadata: Additional metadata about the document
            access_level: Access level (public, internal, confidential, restricted)
            
        Returns:
            List of chunk IDs that were stored
        """
        try:
            # Split document into chunks
            chunks = self.text_splitter.split_text(content)
            
            # Generate embeddings for each chunk
            embeddings = await self._generate_embeddings(chunks)
            
            # Prepare vectors for upsert
            vectors = []
            chunk_ids = []
            
            for i, (chunk, embedding) in enumerate(zip(chunks, embeddings)):
                chunk_id = f"{document_id}_chunk_{i}"
                chunk_ids.append(chunk_id)
                
                # Create metadata with access control
                chunk_metadata = {
                    **metadata,
                    "document_id": document_id,
                    "chunk_index": i,
                    "content": chunk,
                    "access_level": access_level,
                    "created_at": datetime.utcnow().isoformat(),
                    "content_hash": hashlib.md5(chunk.encode()).hexdigest()
                }
                
                vectors.append({
                    "id": chunk_id,
                    "values": embedding,
                    "metadata": chunk_metadata
                })
            
            # Upsert vectors to Pinecone
            self.index.upsert(vectors=vectors)
            
            logger.info(f"Stored {len(chunks)} chunks for document {document_id}")
            return chunk_ids
            
        except Exception as e:
            logger.error(f"Error storing document {document_id}: {str(e)}")
            raise
    
    async def search_knowledge(
        self,
        query: str,
        user_role: UserRole,
        top_k: int = None,
        similarity_threshold: float = None
    ) -> List[Dict[str, Any]]:
        """
        Search for relevant knowledge with role-based filtering.
        
        Args:
            query: Search query
            user_role: User's role for access control
            top_k: Number of results to return
            similarity_threshold: Minimum similarity score
            
        Returns:
            List of relevant knowledge chunks with metadata
        """
        try:
            top_k = top_k or self.settings.MAX_RETRIEVED_DOCS
            similarity_threshold = similarity_threshold or self.settings.SIMILARITY_THRESHOLD
            
            # Generate query embedding
            query_embedding = await self._generate_embeddings([query])
            
            # Determine accessible access levels based on user role
            accessible_levels = self._get_accessible_levels(user_role)
            
            # Search with role-based filtering
            search_results = self.index.query(
                vector=query_embedding[0],
                top_k=top_k * 2,  # Get more results to filter
                include_metadata=True,
                filter={
                    "access_level": {"$in": accessible_levels}
                }
            )
            
            # Filter by similarity threshold and format results
            filtered_results = []
            for match in search_results.matches:
                if match.score >= similarity_threshold:
                    result = {
                        "id": match.id,
                        "content": match.metadata.get("content", ""),
                        "score": match.score,
                        "metadata": match.metadata,
                        "access_level": match.metadata.get("access_level", "public")
                    }
                    filtered_results.append(result)
            
            # Limit to requested number of results
            filtered_results = filtered_results[:top_k]
            
            logger.info(f"Retrieved {len(filtered_results)} knowledge chunks for role {user_role}")
            return filtered_results
            
        except Exception as e:
            logger.error(f"Error searching knowledge: {str(e)}")
            raise
    
    async def delete_document(self, document_id: str) -> bool:
        """
        Delete all chunks for a document from the vector database.
        
        Args:
            document_id: ID of the document to delete
            
        Returns:
            True if successful, False otherwise
        """
        try:
            # Query for all chunks of this document
            query_response = self.index.query(
                vector=[0.0] * self.settings.VECTOR_DIMENSION,
                top_k=10000,  # Large number to get all chunks
                include_metadata=True,
                filter={"document_id": document_id}
            )
            
            # Extract chunk IDs
            chunk_ids = [match.id for match in query_response.matches]
            
            if chunk_ids:
                # Delete chunks
                self.index.delete(ids=chunk_ids)
                logger.info(f"Deleted {len(chunk_ids)} chunks for document {document_id}")
            
            return True
            
        except Exception as e:
            logger.error(f"Error deleting document {document_id}: {str(e)}")
            return False
    
    async def update_access_level(self, document_id: str, new_access_level: str) -> bool:
        """
        Update the access level for all chunks of a document.
        
        Args:
            document_id: ID of the document to update
            new_access_level: New access level to set
            
        Returns:
            True if successful, False otherwise
        """
        try:
            # Query for all chunks of this document
            query_response = self.index.query(
                vector=[0.0] * self.settings.VECTOR_DIMENSION,
                top_k=10000,
                include_metadata=True,
                filter={"document_id": document_id}
            )
            
            # Update metadata for each chunk
            updates = []
            for match in query_response.matches:
                updated_metadata = match.metadata.copy()
                updated_metadata["access_level"] = new_access_level
                
                updates.append({
                    "id": match.id,
                    "set_metadata": updated_metadata
                })
            
            if updates:
                # Update chunks in batches
                batch_size = 100
                for i in range(0, len(updates), batch_size):
                    batch = updates[i:i + batch_size]
                    self.index.update(updates=batch)
                
                logger.info(f"Updated access level for {len(updates)} chunks of document {document_id}")
            
            return True
            
        except Exception as e:
            logger.error(f"Error updating access level for document {document_id}: {str(e)}")
            return False
    
    def _get_accessible_levels(self, user_role: UserRole) -> List[str]:
        """
        Get list of access levels accessible to a user role.
        
        Args:
            user_role: User's role
            
        Returns:
            List of accessible access levels
        """
        role_access_map = {
            "security_analyst": ["public", "internal"],
            "incident_manager": ["public", "internal", "confidential"],
            "security_admin": ["public", "internal", "confidential", "restricted"]
        }
        
        return role_access_map.get(user_role, ["public"])
    
    async def _generate_embeddings(self, texts: List[str]) -> List[List[float]]:
        """
        Generate embeddings for a list of texts.
        
        Args:
            texts: List of texts to embed
            
        Returns:
            List of embedding vectors
        """
        try:
            embeddings = await self.embeddings.aembed_documents(texts)
            return embeddings
        except Exception as e:
            logger.error(f"Error generating embeddings: {str(e)}")
            raise
    
    async def get_document_stats(self, user_role: UserRole) -> Dict[str, Any]:
        """
        Get statistics about stored documents accessible to the user.
        
        Args:
            user_role: User's role for access filtering
            
        Returns:
            Dictionary with document statistics
        """
        try:
            accessible_levels = self._get_accessible_levels(user_role)
            
            # Query for accessible documents
            stats_query = self.index.query(
                vector=[0.0] * self.settings.VECTOR_DIMENSION,
                top_k=10000,
                include_metadata=True,
                filter={"access_level": {"$in": accessible_levels}}
            )
            
            # Aggregate statistics
            total_chunks = len(stats_query.matches)
            documents = set()
            access_level_counts = {}
            
            for match in stats_query.matches:
                documents.add(match.metadata.get("document_id"))
                access_level = match.metadata.get("access_level", "unknown")
                access_level_counts[access_level] = access_level_counts.get(access_level, 0) + 1
            
            return {
                "total_documents": len(documents),
                "total_chunks": total_chunks,
                "access_level_distribution": access_level_counts,
                "accessible_levels": accessible_levels
            }
            
        except Exception as e:
            logger.error(f"Error getting document stats: {str(e)}")
            return {}