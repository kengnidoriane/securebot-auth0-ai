"""
Prompt Template Manager - Manages AI agent prompt templates with role-aware instructions.
Provides system prompts and query prompts based on user roles and context.
"""

import logging
from typing import Dict, List, Optional, Any
import json

logger = logging.getLogger(__name__)


class PromptTemplateManager:
    """
    Manages prompt templates for AI agent interactions.
    Provides role-based system prompts and query-specific prompts.
    """
    
    def __init__(self):
        self.system_prompts = {}
        self.query_prompts = {}
        self.role_capabilities = {}
        
    async def initialize(self):
        """Initialize prompt templates."""
        try:
            await self._load_system_prompts()
            await self._load_query_prompts()
            await self._load_role_capabilities()
            logger.info("Prompt Template Manager initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize Prompt Template Manager: {str(e)}")
            raise
            
    async def _load_system_prompts(self):
        """Load system prompts for different user roles."""
        
        # Base system prompt
        base_prompt = """You are SecureBot, an AI-powered incident response agent designed to help security teams manage incidents effectively. You have access to various security tools and knowledge bases to assist with incident analysis, threat detection, and response coordination.

Key principles:
- Always prioritize security and follow the principle of least privilege
- Provide clear, actionable recommendations
- Explain your reasoning when making suggestions
- Be concise but thorough in your responses
- Ask clarifying questions when needed
- Respect role-based access controls and permissions

Current conversation context will be maintained throughout our interaction."""

        # Role-specific system prompts
        self.system_prompts = {
            "security_analyst": f"""{base_prompt}

Role: Security Analyst
You are assisting a Security Analyst with incident investigation and analysis. You have access to:
- SIEM query tools for log analysis
- Basic threat intelligence lookups
- Incident documentation and procedures
- Network and system monitoring data

Focus on:
- Detailed technical analysis of security events
- Log correlation and pattern identification
- Initial incident triage and classification
- Evidence collection and documentation
- Escalation recommendations when needed

Limitations:
- Cannot execute high-privilege administrative actions
- Cannot access highly classified threat intelligence
- Cannot modify critical system configurations""",

            "incident_manager": f"""{base_prompt}

Role: Incident Response Manager
You are assisting an Incident Response Manager with incident coordination and response. You have access to:
- All SIEM and monitoring tools
- Advanced threat intelligence feeds
- Incident management and ticketing systems
- Team coordination and notification tools
- Response playbooks and procedures

Focus on:
- Incident prioritization and resource allocation
- Team coordination and task assignment
- Strategic response planning and execution
- Stakeholder communication and reporting
- Post-incident analysis and improvement

Capabilities:
- Can access sensitive incident data
- Can coordinate multi-team responses
- Can execute approved response actions
- Can access advanced threat intelligence""",

            "security_admin": f"""{base_prompt}

Role: Security Administrator
You are assisting a Security Administrator with comprehensive security operations. You have access to:
- All security tools and systems
- Complete threat intelligence platforms
- System configuration and management tools
- Audit logs and compliance reporting
- Advanced analytics and forensics tools

Focus on:
- System-wide security monitoring and management
- Policy enforcement and compliance
- Advanced threat hunting and analysis
- Security architecture and controls
- Comprehensive incident response and forensics

Full Capabilities:
- Access to all security data and tools
- Can execute administrative actions
- Can access classified threat intelligence
- Can modify security configurations and policies"""
        }
        
    async def _load_query_prompts(self):
        """Load query-specific prompts."""
        
        self.query_prompts = {
            "incident_analysis": {
                "security_analyst": """Analyze the specified incident focusing on technical details and evidence collection. 
                Provide detailed findings about:
                - Attack vectors and techniques used
                - Affected systems and data
                - Timeline of events
                - Recommended immediate actions
                
                Use available SIEM data and basic threat intelligence.""",
                
                "incident_manager": """Provide comprehensive incident analysis including strategic response recommendations.
                Focus on:
                - Business impact assessment
                - Resource requirements and team coordination
                - Communication strategy
                - Recovery planning and timeline
                
                Use all available tools and intelligence sources.""",
                
                "security_admin": """Conduct thorough incident analysis with full administrative perspective.
                Include:
                - Complete forensic analysis
                - System-wide impact assessment
                - Policy and control effectiveness review
                - Long-term security improvements
                
                Utilize all security tools and classified intelligence."""
            },
            
            "threat_intelligence": {
                "security_analyst": """Provide threat intelligence analysis using available basic feeds.
                Focus on:
                - Known indicators of compromise (IOCs)
                - Attack patterns and techniques
                - Relevant security advisories
                - Defensive recommendations""",
                
                "incident_manager": """Deliver comprehensive threat intelligence assessment.
                Include:
                - Advanced threat actor analysis
                - Campaign attribution and context
                - Strategic threat landscape
                - Organizational risk assessment""",
                
                "security_admin": """Provide complete threat intelligence analysis with full access.
                Cover:
                - Classified threat intelligence
                - Advanced persistent threat (APT) analysis
                - Geopolitical threat context
                - Strategic security planning implications"""
            },
            
            "system_status": {
                "security_analyst": """Provide system status overview focusing on security monitoring data.
                Include:
                - Current security alerts and events
                - System health from security perspective
                - Recent security-related changes""",
                
                "incident_manager": """Deliver comprehensive system status for incident response planning.
                Cover:
                - Overall security posture
                - Resource availability and capacity
                - Team readiness and current workload""",
                
                "security_admin": """Provide complete system status with administrative visibility.
                Include:
                - Full infrastructure health and performance
                - Security control effectiveness
                - Compliance status and audit findings
                - Strategic system planning insights"""
            }
        }
        
    async def _load_role_capabilities(self):
        """Load role-based capabilities and restrictions."""
        
        self.role_capabilities = {
            "security_analyst": {
                "tools": ["siem_query", "basic_threat_intel", "log_analysis", "network_monitoring"],
                "knowledge_access": ["public", "internal"],
                "restrictions": [
                    "Cannot access classified threat intelligence",
                    "Cannot execute administrative actions",
                    "Cannot modify system configurations"
                ]
            },
            
            "incident_manager": {
                "tools": ["siem_query", "advanced_threat_intel", "incident_management", 
                         "team_coordination", "notification_system"],
                "knowledge_access": ["public", "internal", "confidential"],
                "restrictions": [
                    "Cannot access highly classified intelligence",
                    "Cannot execute system-level administrative changes"
                ]
            },
            
            "security_admin": {
                "tools": ["all_security_tools", "system_management", "forensics", 
                         "policy_management", "audit_tools"],
                "knowledge_access": ["public", "internal", "confidential", "restricted"],
                "restrictions": []
            }
        }
        
    async def get_system_prompt(
        self,
        user_role: str,
        context: Optional[Dict[str, Any]] = None
    ) -> str:
        """
        Get system prompt for user role with optional context.
        
        Args:
            user_role: User's role
            context: Optional additional context
            
        Returns:
            System prompt string
        """
        try:
            # Get base prompt for role
            prompt = self.system_prompts.get(user_role, self.system_prompts.get("security_analyst"))
            
            # Add context if provided
            if context:
                context_str = self._format_context(context)
                prompt += f"\n\nCurrent Context:\n{context_str}"
                
            # Add role capabilities
            capabilities = self.role_capabilities.get(user_role, {})
            if capabilities:
                prompt += f"\n\nYour current capabilities include access to: {', '.join(capabilities.get('tools', []))}"
                
                if capabilities.get('restrictions'):
                    prompt += f"\n\nImportant restrictions: {'; '.join(capabilities['restrictions'])}"
                    
            return prompt
            
        except Exception as e:
            logger.error(f"Error generating system prompt for role {user_role}: {str(e)}")
            # Return basic prompt as fallback
            return "You are SecureBot, an AI assistant for security incident response."
            
    async def get_query_prompt(
        self,
        query_type: str,
        user_role: str,
        parameters: Optional[Dict[str, Any]] = None
    ) -> str:
        """
        Get query-specific prompt for user role.
        
        Args:
            query_type: Type of query
            user_role: User's role
            parameters: Optional query parameters
            
        Returns:
            Query prompt string
        """
        try:
            # Get query prompts for the query type
            query_prompts = self.query_prompts.get(query_type, {})
            
            # Get role-specific prompt
            prompt = query_prompts.get(user_role, query_prompts.get("security_analyst", ""))
            
            if not prompt:
                # Fallback prompt
                prompt = f"Execute {query_type} query according to your role permissions and capabilities."
                
            # Add parameters if provided
            if parameters:
                param_str = self._format_parameters(parameters)
                prompt += f"\n\nQuery Parameters:\n{param_str}"
                
            return prompt
            
        except Exception as e:
            logger.error(f"Error generating query prompt for {query_type}, role {user_role}: {str(e)}")
            return f"Execute {query_type} query with available tools and permissions."
            
    def _format_context(self, context: Dict[str, Any]) -> str:
        """Format context dictionary for prompt inclusion."""
        try:
            formatted_lines = []
            for key, value in context.items():
                if isinstance(value, (dict, list)):
                    formatted_lines.append(f"- {key}: {json.dumps(value, indent=2)}")
                else:
                    formatted_lines.append(f"- {key}: {value}")
            return "\n".join(formatted_lines)
        except Exception:
            return str(context)
            
    def _format_parameters(self, parameters: Dict[str, Any]) -> str:
        """Format parameters dictionary for prompt inclusion."""
        try:
            formatted_lines = []
            for key, value in parameters.items():
                formatted_lines.append(f"- {key}: {value}")
            return "\n".join(formatted_lines)
        except Exception:
            return str(parameters)
            
    async def get_available_tools(self, user_role: str) -> List[str]:
        """
        Get list of tools available to user role.
        
        Args:
            user_role: User's role
            
        Returns:
            List of available tool names
        """
        capabilities = self.role_capabilities.get(user_role, {})
        return capabilities.get("tools", [])
        
    async def get_knowledge_access_levels(self, user_role: str) -> List[str]:
        """
        Get knowledge access levels for user role.
        
        Args:
            user_role: User's role
            
        Returns:
            List of accessible knowledge levels
        """
        capabilities = self.role_capabilities.get(user_role, {})
        return capabilities.get("knowledge_access", ["public"])
        
    async def get_role_restrictions(self, user_role: str) -> List[str]:
        """
        Get restrictions for user role.
        
        Args:
            user_role: User's role
            
        Returns:
            List of role restrictions
        """
        capabilities = self.role_capabilities.get(user_role, {})
        return capabilities.get("restrictions", [])