"""
Authentication middleware for Auth0 JWT validation.
"""

import logging
from typing import Dict, Optional
from fastapi import HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
import requests

from src.core.config import settings

logger = logging.getLogger(__name__)

# HTTP Bearer token scheme
security = HTTPBearer()

# Cache for Auth0 public keys
_jwks_cache: Optional[Dict] = None


def get_auth0_public_key(token: str) -> Dict:
    """
    Get Auth0 public key for JWT verification.
    
    Args:
        token: JWT token to decode header from
        
    Returns:
        Public key dictionary
        
    Raises:
        HTTPException: If unable to get public key
    """
    global _jwks_cache
    
    try:
        # Get token header
        unverified_header = jwt.get_unverified_header(token)
        
        # Fetch JWKS if not cached
        if _jwks_cache is None:
            jwks_url = f"https://{settings.AUTH0_DOMAIN}/.well-known/jwks.json"
            response = requests.get(jwks_url, timeout=10)
            response.raise_for_status()
            _jwks_cache = response.json()
        
        # Find the key
        for key in _jwks_cache["keys"]:
            if key["kid"] == unverified_header["kid"]:
                return {
                    "kty": key["kty"],
                    "kid": key["kid"],
                    "use": key["use"],
                    "n": key["n"],
                    "e": key["e"]
                }
        
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to find appropriate key"
        )
        
    except requests.RequestException as e:
        logger.error(f"Error fetching JWKS: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify token"
        )
    except JWTError as e:
        logger.error(f"JWT error: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token format"
        )


def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)) -> Dict:
    """
    Verify Auth0 JWT token and extract claims.
    
    Args:
        credentials: HTTP authorization credentials
        
    Returns:
        Decoded token payload
        
    Raises:
        HTTPException: If token is invalid
    """
    token = credentials.credentials
    
    try:
        # Get public key
        public_key = get_auth0_public_key(token)
        
        # Verify and decode token
        payload = jwt.decode(
            token,
            public_key,
            algorithms=["RS256"],
            audience=settings.AUTH0_AUDIENCE,
            issuer=f"https://{settings.AUTH0_DOMAIN}/"
        )
        
        logger.debug(f"Token verified for user: {payload.get('sub')}")
        return payload
        
    except JWTError as e:
        logger.warning(f"JWT verification failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception as e:
        logger.error(f"Token verification error: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token verification failed"
        )


def get_current_user(token_payload: Dict = Depends(verify_token)) -> Dict:
    """
    Extract current user information from verified token.
    
    Args:
        token_payload: Verified JWT payload
        
    Returns:
        User information dictionary
    """
    # Extract user information and custom claims
    user_info = {
        "sub": token_payload.get("sub"),
        "email": token_payload.get("email"),
        "name": token_payload.get("name"),
        "role": token_payload.get("https://securebot.com/role"),
        "permissions": token_payload.get("https://securebot.com/permissions", []),
        "department": token_payload.get("https://securebot.com/department"),
    }
    
    logger.debug(f"Current user: {user_info['sub']} with role: {user_info.get('role')}")
    return user_info


def require_role(required_role: str):
    """
    Dependency to require specific user role.
    
    Args:
        required_role: Required user role
        
    Returns:
        Dependency function
    """
    def role_checker(current_user: Dict = Depends(get_current_user)) -> Dict:
        user_role = current_user.get("role")
        if user_role != required_role:
            logger.warning(f"Access denied: user {current_user['sub']} has role {user_role}, required {required_role}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions. Required role: {required_role}"
            )
        return current_user
    
    return role_checker


def require_permission(required_permission: str):
    """
    Dependency to require specific permission.
    
    Args:
        required_permission: Required permission
        
    Returns:
        Dependency function
    """
    def permission_checker(current_user: Dict = Depends(get_current_user)) -> Dict:
        user_permissions = current_user.get("permissions", [])
        if required_permission not in user_permissions:
            logger.warning(f"Access denied: user {current_user['sub']} lacks permission {required_permission}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions. Required permission: {required_permission}"
            )
        return current_user
    
    return permission_checker