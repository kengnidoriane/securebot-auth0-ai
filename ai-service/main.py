"""
SecureBot AI Service - Main FastAPI Application
Provides AI agent capabilities with Auth0 integration and role-based access control.
"""

import os
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from dotenv import load_dotenv

from src.core.config import Settings
from src.core.logging_config import setup_logging
from src.middleware.auth import verify_token, get_current_user
from src.middleware.error_handler import error_handler
from src.services.ai_agent import AIAgentService
from src.models.requests import ChatRequest, QueryRequest
from src.models.responses import ChatResponse, QueryResponse, HealthResponse

# Load environment variables
load_dotenv()

# Initialize settings
settings = Settings()

# Setup logging
setup_logging(settings.LOG_LEVEL, settings.LOG_FILE)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager for startup and shutdown events."""
    logger.info("Starting SecureBot AI Service...")
    
    # Initialize AI Agent Service
    ai_agent = AIAgentService()
    await ai_agent.initialize()
    app.state.ai_agent = ai_agent
    
    logger.info("SecureBot AI Service started successfully")
    yield
    
    logger.info("Shutting down SecureBot AI Service...")
    await ai_agent.cleanup()
    logger.info("SecureBot AI Service shutdown complete")


# Create FastAPI application
app = FastAPI(
    title="SecureBot AI Service",
    description="AI-powered incident response agent with Auth0 integration",
    version="1.0.0",
    lifespan=lifespan
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)

# Add error handler middleware
app.middleware("http")(error_handler)


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint."""
    return HealthResponse(
        status="healthy",
        service="ai-service",
        version="1.0.0"
    )


@app.post("/api/ai/chat", response_model=ChatResponse)
async def chat_with_agent(
    request: ChatRequest,
    current_user: dict = Depends(get_current_user),
    ai_agent: AIAgentService = Depends(lambda: app.state.ai_agent)
):
    """
    Chat with the AI agent with role-based context and tool access.
    """
    try:
        logger.info(f"Chat request from user {current_user['sub']} with role {current_user.get('role', 'unknown')}")
        
        response = await ai_agent.chat(
            message=request.message,
            user_id=current_user["sub"],
            user_role=current_user.get("role"),
            session_id=request.session_id,
            context=request.context
        )
        
        return response
        
    except Exception as e:
        logger.error(f"Chat error for user {current_user['sub']}: {str(e)}")
        raise HTTPException(status_code=500, detail="Internal server error during chat")


@app.post("/api/ai/query", response_model=QueryResponse)
async def query_agent(
    request: QueryRequest,
    current_user: dict = Depends(get_current_user),
    ai_agent: AIAgentService = Depends(lambda: app.state.ai_agent)
):
    """
    Query the AI agent for specific information with role-based filtering.
    """
    try:
        logger.info(f"Query request from user {current_user['sub']}: {request.query_type}")
        
        response = await ai_agent.query(
            query_type=request.query_type,
            parameters=request.parameters,
            user_id=current_user["sub"],
            user_role=current_user.get("role")
        )
        
        return response
        
    except Exception as e:
        logger.error(f"Query error for user {current_user['sub']}: {str(e)}")
        raise HTTPException(status_code=500, detail="Internal server error during query")


@app.get("/api/ai/sessions/{session_id}/history")
async def get_conversation_history(
    session_id: str,
    current_user: dict = Depends(get_current_user),
    ai_agent: AIAgentService = Depends(lambda: app.state.ai_agent)
):
    """
    Get conversation history for a session with role-based filtering.
    """
    try:
        history = await ai_agent.get_conversation_history(
            session_id=session_id,
            user_id=current_user["sub"],
            user_role=current_user.get("role")
        )
        
        return {"session_id": session_id, "history": history}
        
    except Exception as e:
        logger.error(f"History retrieval error for user {current_user['sub']}: {str(e)}")
        raise HTTPException(status_code=500, detail="Error retrieving conversation history")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=settings.PORT,
        reload=settings.ENVIRONMENT == "development"
    )