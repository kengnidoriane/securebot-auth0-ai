"""
Configuration settings for the AI service.
"""

import os
from typing import List
from pydantic_settings import BaseSettings
from pydantic import Field


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""
    
    # Application settings
    ENVIRONMENT: str = Field(default="development", env="ENVIRONMENT")
    PORT: int = Field(default=8001, env="PORT")
    ALLOWED_ORIGINS: List[str] = Field(
        default=["http://localhost:3000", "http://localhost:8000"],
        env="ALLOWED_ORIGINS"
    )
    
    # Auth0 Configuration
    AUTH0_DOMAIN: str = Field(..., env="AUTH0_DOMAIN")
    AUTH0_AUDIENCE: str = Field(..., env="AUTH0_AUDIENCE")
    AUTH0_CLIENT_ID: str = Field(..., env="AUTH0_CLIENT_ID")
    AUTH0_CLIENT_SECRET: str = Field(..., env="AUTH0_CLIENT_SECRET")
    
    # OpenAI Configuration
    OPENAI_API_KEY: str = Field(..., env="OPENAI_API_KEY")
    OPENAI_MODEL: str = Field(default="gpt-4-1106-preview", env="OPENAI_MODEL")
    OPENAI_MAX_TOKENS: int = Field(default=2000, env="OPENAI_MAX_TOKENS")
    OPENAI_TEMPERATURE: float = Field(default=0.1, env="OPENAI_TEMPERATURE")
    AI_TEMPERATURE: float = Field(default=0.1, env="AI_TEMPERATURE")
    AI_MAX_TOKENS: int = Field(default=2000, env="AI_MAX_TOKENS")
    
    # Vector Database Configuration
    PINECONE_API_KEY: str = Field(..., env="PINECONE_API_KEY")
    PINECONE_ENVIRONMENT: str = Field(..., env="PINECONE_ENVIRONMENT")
    PINECONE_INDEX_NAME: str = Field(default="securebot-knowledge", env="PINECONE_INDEX_NAME")
    VECTOR_DIMENSION: int = Field(default=1536, env="VECTOR_DIMENSION")
    
    # Database Configuration
    DATABASE_URL: str = Field(..., env="DATABASE_URL")
    
    # External Tool APIs
    SIEM_API_URL: str = Field(..., env="SIEM_API_URL")
    TICKETING_API_URL: str = Field(..., env="TICKETING_API_URL")
    THREAT_INTEL_API_URL: str = Field(..., env="THREAT_INTEL_API_URL")
    
    # RAG Configuration
    MAX_CONTEXT_LENGTH: int = Field(default=8000, env="MAX_CONTEXT_LENGTH")
    SIMILARITY_THRESHOLD: float = Field(default=0.7, env="SIMILARITY_THRESHOLD")
    MAX_RETRIEVED_DOCS: int = Field(default=5, env="MAX_RETRIEVED_DOCS")
    
    # Conversation Configuration
    MAX_CONVERSATION_HISTORY: int = Field(default=20, env="MAX_CONVERSATION_HISTORY")
    CONVERSATION_HISTORY_LIMIT: int = Field(default=20, env="CONVERSATION_HISTORY_LIMIT")
    SESSION_TIMEOUT_MINUTES: int = Field(default=30, env="SESSION_TIMEOUT_MINUTES")
    
    # Logging Configuration
    LOG_LEVEL: str = Field(default="INFO", env="LOG_LEVEL")
    LOG_FILE: str = Field(default="logs/ai-service.log", env="LOG_FILE")
    
    model_config = {
        "env_file": ".env",
        "case_sensitive": True
    }


# Global settings instance - will be created when needed
# settings = Settings()