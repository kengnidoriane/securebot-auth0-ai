"""
Request models for the AI service API.
"""

from typing import Dict, List, Optional, Any, Literal
from pydantic import BaseModel, Field

# Type alias for user roles
UserRole = Literal["security_analyst", "incident_manager", "security_admin"]


class ChatRequest(BaseModel):
    """Request model for chat endpoint."""
    
    message: str = Field(..., description="User message to send to AI agent")
    session_id: str = Field(..., description="Conversation session ID")
    context: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Additional context for the conversation"
    )
    
    class Config:
        schema_extra = {
            "example": {
                "message": "What are the current high-priority incidents?",
                "session_id": "session_123",
                "context": {
                    "incident_id": "INC-2024-001",
                    "focus_area": "network_security"
                }
            }
        }


class QueryRequest(BaseModel):
    """Request model for query endpoint."""
    
    query_type: str = Field(..., description="Type of query to perform")
    parameters: Dict[str, Any] = Field(
        default_factory=dict,
        description="Query parameters"
    )
    
    class Config:
        schema_extra = {
            "example": {
                "query_type": "incident_analysis",
                "parameters": {
                    "incident_id": "INC-2024-001",
                    "analysis_type": "timeline"
                }
            }
        }


class DocumentAnalysisRequest(BaseModel):
    """Request model for document analysis."""
    
    document_id: str = Field(..., description="Document ID to analyze")
    analysis_type: str = Field(
        default="general",
        description="Type of analysis to perform"
    )
    context: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Additional context for analysis"
    )


class ToolExecutionRequest(BaseModel):
    """Request model for tool execution."""
    
    tool_name: str = Field(..., description="Name of tool to execute")
    parameters: Dict[str, Any] = Field(
        default_factory=dict,
        description="Tool execution parameters"
    )
    context: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Execution context"
    )


class AIAgentRequest(BaseModel):
    """Request model for AI agent interactions."""
    
    user_id: str = Field(..., description="ID of the requesting user")
    user_role: UserRole = Field(..., description="Role of the requesting user")
    message: str = Field(..., description="User message to the AI agent")
    session_id: str = Field(..., description="Conversation session ID")
    context: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Additional context for the request"
    )
    
    class Config:
        schema_extra = {
            "example": {
                "user_id": "user_123",
                "user_role": "security_analyst",
                "message": "What are the current security incidents?",
                "session_id": "session_456",
                "context": {
                    "department": "security",
                    "priority": "high"
                }
            }
        }