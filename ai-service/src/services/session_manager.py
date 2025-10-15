"""
Session Manager - Manages conversation sessions and context.
Handles user sessions, conversation history, and context management.
"""

import logging
import asyncio
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta
import json
import uuid
from collections import defaultdict

logger = logging.getLogger(__name__)


class SessionManager:
    """
    Manages conversation sessions and context for AI agent interactions.
    Provides in-memory session storage with conversation history.
    """
    
    def __init__(self):
        self.sessions: Dict[str, Dict[str, Any]] = {}
        self.conversation_history: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        self.session_timeout = timedelta(hours=24)  # Sessions expire after 24 hours
        self._cleanup_task = None
        
    async def initialize(self):
        """Initialize the session manager."""
        try:
            # Start cleanup task for expired sessions
            self._cleanup_task = asyncio.create_task(self._cleanup_expired_sessions())
            logger.info("Session Manager initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize Session Manager: {str(e)}")
            raise
            
    async def cleanup(self):
        """Cleanup resources."""
        if self._cleanup_task:
            self._cleanup_task.cancel()
            try:
                await self._cleanup_task
            except asyncio.CancelledError:
                pass
        logger.info("Session Manager cleanup completed")
        
    async def get_or_create_session(
        self,
        session_id: str,
        user_id: str,
        user_role: str
    ) -> Dict[str, Any]:
        """
        Get existing session or create a new one.
        
        Args:
            session_id: Session identifier
            user_id: User identifier
            user_role: User's role
            
        Returns:
            Session data
        """
        try:
            if session_id in self.sessions:
                session = self.sessions[session_id]
                # Verify session belongs to the user
                if session.get("user_id") != user_id:
                    raise ValueError(f"Session {session_id} does not belong to user {user_id}")
                
                # Update last activity
                session["last_activity"] = datetime.utcnow()
                return session
            else:
                # Create new session
                session = {
                    "session_id": session_id,
                    "user_id": user_id,
                    "user_role": user_role,
                    "created_at": datetime.utcnow(),
                    "last_activity": datetime.utcnow(),
                    "context": {},
                    "metadata": {}
                }
                
                self.sessions[session_id] = session
                logger.info(f"Created new session {session_id} for user {user_id}")
                return session
                
        except Exception as e:
            logger.error(f"Error getting/creating session {session_id}: {str(e)}")
            raise
            
    async def get_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        """
        Get session by ID.
        
        Args:
            session_id: Session identifier
            
        Returns:
            Session data or None if not found
        """
        return self.sessions.get(session_id)
        
    async def update_session_activity(self, session_id: str):
        """
        Update session last activity timestamp.
        
        Args:
            session_id: Session identifier
        """
        if session_id in self.sessions:
            self.sessions[session_id]["last_activity"] = datetime.utcnow()
            
    async def update_session_context(
        self,
        session_id: str,
        context: Dict[str, Any]
    ):
        """
        Update session context.
        
        Args:
            session_id: Session identifier
            context: Context data to update
        """
        if session_id in self.sessions:
            self.sessions[session_id]["context"].update(context)
            
    async def add_message(
        self,
        session_id: str,
        role: str,
        content: str,
        metadata: Optional[Dict[str, Any]] = None
    ):
        """
        Add message to conversation history.
        
        Args:
            session_id: Session identifier
            role: Message role (user/assistant)
            content: Message content
            metadata: Optional message metadata
        """
        try:
            message = {
                "role": role,
                "content": content,
                "timestamp": datetime.utcnow().isoformat(),
                "metadata": metadata or {}
            }
            
            self.conversation_history[session_id].append(message)
            
            # Limit conversation history to prevent memory issues
            max_messages = 100
            if len(self.conversation_history[session_id]) > max_messages:
                # Keep the most recent messages
                self.conversation_history[session_id] = self.conversation_history[session_id][-max_messages:]
                
            logger.debug(f"Added {role} message to session {session_id}")
            
        except Exception as e:
            logger.error(f"Error adding message to session {session_id}: {str(e)}")
            raise
            
    async def get_conversation_history(
        self,
        session_id: str,
        limit: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """
        Get conversation history for a session.
        
        Args:
            session_id: Session identifier
            limit: Optional limit on number of messages
            
        Returns:
            List of conversation messages
        """
        try:
            history = self.conversation_history.get(session_id, [])
            
            if limit:
                # Return the most recent messages
                history = history[-limit:]
                
            return history
            
        except Exception as e:
            logger.error(f"Error retrieving conversation history for session {session_id}: {str(e)}")
            raise
            
    async def delete_session(self, session_id: str):
        """
        Delete a session and its conversation history.
        
        Args:
            session_id: Session identifier
        """
        try:
            if session_id in self.sessions:
                del self.sessions[session_id]
                
            if session_id in self.conversation_history:
                del self.conversation_history[session_id]
                
            logger.info(f"Deleted session {session_id}")
            
        except Exception as e:
            logger.error(f"Error deleting session {session_id}: {str(e)}")
            raise
            
    async def get_user_sessions(self, user_id: str) -> List[Dict[str, Any]]:
        """
        Get all sessions for a user.
        
        Args:
            user_id: User identifier
            
        Returns:
            List of user sessions
        """
        try:
            user_sessions = []
            for session_id, session in self.sessions.items():
                if session.get("user_id") == user_id:
                    user_sessions.append(session)
                    
            return user_sessions
            
        except Exception as e:
            logger.error(f"Error retrieving sessions for user {user_id}: {str(e)}")
            raise
            
    async def _cleanup_expired_sessions(self):
        """
        Background task to cleanup expired sessions.
        """
        while True:
            try:
                await asyncio.sleep(3600)  # Run cleanup every hour
                
                current_time = datetime.utcnow()
                expired_sessions = []
                
                for session_id, session in self.sessions.items():
                    last_activity = session.get("last_activity", session.get("created_at"))
                    if current_time - last_activity > self.session_timeout:
                        expired_sessions.append(session_id)
                        
                # Delete expired sessions
                for session_id in expired_sessions:
                    await self.delete_session(session_id)
                    
                if expired_sessions:
                    logger.info(f"Cleaned up {len(expired_sessions)} expired sessions")
                    
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error in session cleanup task: {str(e)}")
                await asyncio.sleep(300)  # Wait 5 minutes before retrying