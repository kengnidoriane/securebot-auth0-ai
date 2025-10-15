"""
RAG (Retrieval-Augmented Generation) service with fine-grained authorization.
"""

import logging
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime
import json

# Mock imports for testing without full langchain installation
try:
    from langchain.schema import Document
    from langchain.prompts import PromptTemplate
    from langchain.chains import LLMChain
    from langchain.llms import OpenAI
    LANGCHAIN_AVAILABLE = True
except ImportError:
    # Mock classes for testing
    class Document:
        def __init__(self, page_content: str, metadata: Dict[str, Any] = None):
            self.page_content = page_content
            self.metadata = metadata or {}
    
    class PromptTemplate:
        def __init__(self, input_variables: List[str], template: str):
            self.input_variables = input_variables
            self.template = template
    
    class LLMChain:
        def __init__(self, llm, prompt):
            self.llm = llm
            self.prompt = prompt
        
        async def arun(self, **kwargs):
            # Mock response for testing
            return f"Mock RAG response based on context: {kwargs.get('context', 'No context')}"
    
    class OpenAI:
        def __init__(self, **kwargs):
            pass
    
    LANGCHAIN_AVAILABLE = False

from ..core.config import Settings
from ..models.requests import UserRole, AIAgentRequest
from ..models.responses import KnowledgeAccess
from .vector_db import VectorDatabaseService

logger = logging.getLogger(__name__)


class RAGService:
    """Service for retrieval-augmented generation with role-based access control."""
    
    def __init__(self, settings: Settings, vector_db: VectorDatabaseService):
        self.settings = settings
        self.vector_db = vector_db
        
        # Initialize LLM for generation
        if LANGCHAIN_AVAILABLE:
            self.llm = OpenAI(
                openai_api_key=settings.OPENAI_API_KEY,
                model_name=settings.OPENAI_MODEL,
                temperature=settings.OPENAI_TEMPERATURE,
                max_tokens=settings.OPENAI_MAX_TOKENS
            )
        else:
            self.llm = OpenAI()  # Mock LLM for testing
        
        # RAG prompt template
        self.rag_prompt = PromptTemplate(
            input_variables=["context", "question", "user_role"],
            template="""
You are SecureBot, an AI assistant for incident response. You have access to relevant knowledge based on the user's role and security clearance.

User Role: {user_role}
Context Information:
{context}

User Question: {question}

Instructions:
1. Use only the provided context information to answer the question
2. If the context doesn't contain relevant information, clearly state that
3. Respect the user's role and don't reference information they shouldn't have access to
4. Provide actionable insights for incident response when possible
5. If you need additional tools or information, suggest what the user should request

Answer:"""
        )
        
        self.rag_chain = LLMChain(llm=self.llm, prompt=self.rag_prompt)
    
    async def retrieve_and_generate(
        self,
        query: str,
        user_role: UserRole,
        user_id: str,
        session_id: str,
        context: Optional[Dict[str, Any]] = None
    ) -> Tuple[str, List[KnowledgeAccess]]:
        """
        Perform retrieval-augmented generation with role-based filtering.
        
        Args:
            query: User's question or query
            user_role: User's role for access control
            user_id: ID of the requesting user
            session_id: Current session ID
            context: Additional context information
            
        Returns:
            Tuple of (generated_response, knowledge_accessed_list)
        """
        try:
            # Retrieve relevant knowledge with role-based filtering
            knowledge_chunks = await self.vector_db.search_knowledge(
                query=query,
                user_role=user_role,
                top_k=self.settings.MAX_RETRIEVED_DOCS,
                similarity_threshold=self.settings.SIMILARITY_THRESHOLD
            )
            
            # Format context for the LLM
            context_text = self._format_context(knowledge_chunks, user_role)
            
            # Generate response using RAG chain
            response = await self.rag_chain.arun(
                context=context_text,
                question=query,
                user_role=user_role
            )
            
            # Create knowledge access records for audit
            knowledge_accessed = self._create_knowledge_access_records(
                knowledge_chunks, user_id, session_id, query
            )
            
            logger.info(f"RAG response generated for user {user_id}, accessed {len(knowledge_accessed)} knowledge items")
            
            return response.strip(), knowledge_accessed
            
        except Exception as e:
            logger.error(f"Error in retrieve_and_generate: {str(e)}")
            raise
    
    async def store_knowledge(
        self,
        content: str,
        title: str,
        source: str,
        access_level: str,
        tags: List[str] = None,
        metadata: Dict[str, Any] = None
    ) -> str:
        """
        Store new knowledge in the vector database.
        
        Args:
            content: Text content to store
            title: Title of the knowledge item
            source: Source of the information
            access_level: Access level (public, internal, confidential, restricted)
            tags: Optional tags for categorization
            metadata: Additional metadata
            
        Returns:
            Document ID of the stored knowledge
        """
        try:
            # Generate unique document ID
            document_id = f"knowledge_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{hash(content) % 10000}"
            
            # Prepare metadata
            doc_metadata = {
                "title": title,
                "source": source,
                "tags": tags or [],
                "type": "knowledge",
                **(metadata or {})
            }
            
            # Store in vector database
            chunk_ids = await self.vector_db.store_document(
                document_id=document_id,
                content=content,
                metadata=doc_metadata,
                access_level=access_level
            )
            
            logger.info(f"Stored knowledge document {document_id} with {len(chunk_ids)} chunks")
            return document_id
            
        except Exception as e:
            logger.error(f"Error storing knowledge: {str(e)}")
            raise
    
    async def update_knowledge_access(self, document_id: str, new_access_level: str) -> bool:
        """
        Update the access level of a knowledge document.
        
        Args:
            document_id: ID of the document to update
            new_access_level: New access level to set
            
        Returns:
            True if successful, False otherwise
        """
        try:
            success = await self.vector_db.update_access_level(document_id, new_access_level)
            
            if success:
                logger.info(f"Updated access level for document {document_id} to {new_access_level}")
            else:
                logger.warning(f"Failed to update access level for document {document_id}")
            
            return success
            
        except Exception as e:
            logger.error(f"Error updating knowledge access: {str(e)}")
            return False
    
    async def delete_knowledge(self, document_id: str) -> bool:
        """
        Delete a knowledge document from the vector database.
        
        Args:
            document_id: ID of the document to delete
            
        Returns:
            True if successful, False otherwise
        """
        try:
            success = await self.vector_db.delete_document(document_id)
            
            if success:
                logger.info(f"Deleted knowledge document {document_id}")
            else:
                logger.warning(f"Failed to delete document {document_id}")
            
            return success
            
        except Exception as e:
            logger.error(f"Error deleting knowledge: {str(e)}")
            return False
    
    async def get_accessible_knowledge_stats(self, user_role: UserRole) -> Dict[str, Any]:
        """
        Get statistics about knowledge accessible to the user.
        
        Args:
            user_role: User's role for access filtering
            
        Returns:
            Dictionary with knowledge statistics
        """
        try:
            stats = await self.vector_db.get_document_stats(user_role)
            return stats
            
        except Exception as e:
            logger.error(f"Error getting knowledge stats: {str(e)}")
            return {}
    
    def _format_context(self, knowledge_chunks: List[Dict[str, Any]], user_role: UserRole) -> str:
        """
        Format retrieved knowledge chunks into context for the LLM.
        
        Args:
            knowledge_chunks: List of retrieved knowledge chunks
            user_role: User's role for context formatting
            
        Returns:
            Formatted context string
        """
        if not knowledge_chunks:
            return "No relevant information found in the knowledge base."
        
        context_parts = []
        for i, chunk in enumerate(knowledge_chunks, 1):
            content = chunk.get("content", "")
            metadata = chunk.get("metadata", {})
            access_level = chunk.get("access_level", "unknown")
            score = chunk.get("score", 0.0)
            
            # Format chunk with metadata
            chunk_text = f"""
Source {i} (Relevance: {score:.2f}, Access Level: {access_level}):
Title: {metadata.get('title', 'Unknown')}
Source: {metadata.get('source', 'Unknown')}
Content: {content}
"""
            context_parts.append(chunk_text.strip())
        
        return "\n\n".join(context_parts)
    
    def _create_knowledge_access_records(
        self,
        knowledge_chunks: List[Dict[str, Any]],
        user_id: str,
        session_id: str,
        query: str
    ) -> List[KnowledgeAccess]:
        """
        Create knowledge access records for audit logging.
        
        Args:
            knowledge_chunks: List of accessed knowledge chunks
            user_id: ID of the user who accessed the knowledge
            session_id: Current session ID
            query: The query that triggered the access
            
        Returns:
            List of KnowledgeAccess records
        """
        access_records = []
        
        for chunk in knowledge_chunks:
            record = KnowledgeAccess(
                knowledge_id=chunk.get("id", ""),
                document_id=chunk.get("metadata", {}).get("document_id", ""),
                access_level=chunk.get("access_level", "unknown"),
                user_id=user_id,
                session_id=session_id,
                query=query,
                relevance_score=chunk.get("score", 0.0),
                accessed_at=datetime.utcnow()
            )
            access_records.append(record)
        
        return access_records
    
    async def search_knowledge_by_filters(
        self,
        user_role: UserRole,
        filters: Dict[str, Any] = None,
        limit: int = 10
    ) -> List[Dict[str, Any]]:
        """
        Search knowledge with additional filters beyond role-based access.
        
        Args:
            user_role: User's role for access control
            filters: Additional search filters (tags, source, etc.)
            limit: Maximum number of results to return
            
        Returns:
            List of matching knowledge items
        """
        try:
            # For now, we'll use a simple text search approach
            # In a more advanced implementation, we could add metadata filtering
            
            # Get all accessible documents (this is a simplified approach)
            # In production, you'd want more sophisticated filtering
            search_query = filters.get("query", "") if filters else ""
            
            if search_query:
                results = await self.vector_db.search_knowledge(
                    query=search_query,
                    user_role=user_role,
                    top_k=limit
                )
            else:
                # Return empty results if no query provided
                results = []
            
            return results
            
        except Exception as e:
            logger.error(f"Error searching knowledge with filters: {str(e)}")
            return []