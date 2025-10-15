"""
Response models for the AI service API.
"""

from typing import Dict, List, Optional, Any
from datetime import datetime
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Health check response model."""
    
    status: str = Field(..., description="Service health status")
    service: str = Field(..., description="Service name")
    version: str = Field(..., description="Service version")
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class ToolUsage(BaseModel):
    """Model for tool usage information."""
    
    tool_name: str = Field(..., description="Name of tool used")
    action: str = Field(..., description="Action performed")
    success: bool = Field(..., description="Whether tool execution was successful")
    filtered_fields: Optional[List[str]] = Field(
        default=None,
        description="Fields that were filtered due to permissions"
    )
    execution_time: float = Field(..., description="Tool execution time in seconds")


class KnowledgeAccess(BaseModel):
    """Model for knowledge access information."""
    
    knowledge_id: str = Field(..., description="ID of the knowledge chunk accessed")
    document_id: str = Field(..., description="ID of the source document")
    access_level: str = Field(..., description="Access level of the knowledge")
    user_id: str = Field(..., description="ID of the user who accessed the knowledge")
    session_id: str = Field(..., description="Session ID when knowledge was accessed")
    query: str = Field(..., description="Query that triggered the access")
    relevance_score: float = Field(..., description="Relevance score of the knowledge")
    accessed_at: datetime = Field(..., description="Timestamp when knowledge was accessed")
    
    # Legacy fields for backward compatibility
    source: Optional[str] = Field(default=None, description="Knowledge source")
    documents_accessed: Optional[int] = Field(default=None, description="Number of documents accessed")
    filtered_count: Optional[int] = Field(default=0, description="Number of documents filtered due to permissions")


class ChatResponse(BaseModel):
    """Response model for chat endpoint."""
    
    message: str = Field(..., description="AI agent response message")
    session_id: str = Field(..., description="Conversation session ID")
    tools_used: List[ToolUsage] = Field(
        default_factory=list,
        description="Tools used in generating response"
    )
    knowledge_accessed: List[KnowledgeAccess] = Field(
        default_factory=list,
        description="Knowledge sources accessed"
    )
    suggested_actions: List[str] = Field(
        default_factory=list,
        description="Suggested follow-up actions"
    )
    response_time: float = Field(..., description="Response generation time in seconds")
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    
    class Config:
        schema_extra = {
            "example": {
                "message": "I found 3 high-priority incidents requiring attention...",
                "session_id": "session_123",
                "tools_used": [
                    {
                        "tool_name": "siem_query",
                        "action": "get_incidents",
                        "success": True,
                        "execution_time": 1.2
                    }
                ],
                "knowledge_accessed": [
                    {
                        "source": "incident_procedures",
                        "documents_accessed": 5,
                        "relevance_score": 0.85
                    }
                ],
                "suggested_actions": [
                    "Review incident INC-2024-001",
                    "Check network logs for anomalies"
                ],
                "response_time": 2.1
            }
        }


class QueryResponse(BaseModel):
    """Response model for query endpoint."""
    
    query_type: str = Field(..., description="Type of query performed")
    result: str = Field(..., description="Query result content")
    tools_used: List[ToolUsage] = Field(
        default_factory=list,
        description="Tools used in query execution"
    )
    knowledge_accessed: List[KnowledgeAccess] = Field(
        default_factory=list,
        description="Knowledge sources accessed"
    )
    filtered_fields: List[str] = Field(
        default_factory=list,
        description="Fields that were filtered due to permissions"
    )
    access_level: str = Field(..., description="User's access level for this query")
    response_time: float = Field(..., description="Query execution time in seconds")
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class ConversationMessage(BaseModel):
    """Model for conversation history messages."""
    
    role: str = Field(..., description="Message role (user/assistant)")
    content: str = Field(..., description="Message content")
    timestamp: datetime = Field(..., description="Message timestamp")
    tools_used: Optional[List[str]] = Field(
        default=None,
        description="Tools used in this message"
    )
    filtered: bool = Field(
        default=False,
        description="Whether message was filtered for this user"
    )


class ConversationHistory(BaseModel):
    """Model for conversation history."""
    
    session_id: str = Field(..., description="Session ID")
    messages: List[ConversationMessage] = Field(..., description="Conversation messages")
    total_messages: int = Field(..., description="Total messages in session")
    filtered_messages: int = Field(
        default=0,
        description="Number of messages filtered for this user"
    )