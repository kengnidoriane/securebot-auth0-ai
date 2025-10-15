"""
Global error handler middleware for the AI service.
"""

import logging
import traceback
from fastapi import Request, HTTPException
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger(__name__)


async def error_handler(request: Request, call_next):
    """
    Global error handler middleware.
    
    Args:
        request: FastAPI request object
        call_next: Next middleware/endpoint in chain
        
    Returns:
        Response or error response
    """
    try:
        response = await call_next(request)
        return response
        
    except HTTPException as e:
        # Let FastAPI handle HTTP exceptions normally
        raise e
        
    except Exception as e:
        # Log unexpected errors
        logger.error(f"Unexpected error in {request.method} {request.url}: {str(e)}")
        logger.error(f"Traceback: {traceback.format_exc()}")
        
        # Return generic error response
        return JSONResponse(
            status_code=500,
            content={
                "error": "Internal server error",
                "message": "An unexpected error occurred",
                "type": "internal_error"
            }
        )