# Video Demo Script - SecureBot: Auth0 for AI Hackathon

**Duration**: 8-10 minutes  
**Target Audience**: Hackathon judges and Auth0 for AI evaluators  
**Focus**: Demonstrating all three Auth0 for AI capabilities

## Introduction (30 seconds)

**[Screen: SecureBot landing page]**

"Hi, I'm excited to show you SecureBot - an AI-powered incident response agent that demonstrates the full potential of Auth0 for AI. SecureBot solves a critical problem in cybersecurity: how do you give AI agents the tools and knowledge they need to help with security incidents, while ensuring they only access what each user is authorized to see?"

**[Screen: Architecture diagram]**

"SecureBot showcases all three core Auth0 for AI capabilities:
1. Secure human authentication before AI interaction
2. Controlled tool access through Token Vault
3. Fine-grained knowledge filtering in our RAG pipeline"

## Demo Setup (30 seconds)

**[Screen: Auth0 dashboard]**

"Let me quickly show you our Auth0 configuration. We have three user roles with different permissions:
- Security Analysts get basic tools and public documents
- Incident Managers get advanced tools and confidential access  
- Security Admins get everything including restricted executive briefings"

**[Screen: Token Vault configuration]**

"Our Token Vault manages API tokens for external security tools - SIEM systems, threat intelligence, and ticketing platforms. Each role gets access to different tokens based on their responsibilities."

## Scenario 1: Role-Based Tool Access (2.5 minutes)

**[Screen: Login as Sarah Chen - Security Analyst]**

"Let's start with Sarah, a Security Analyst. She's investigating suspicious login activity."

**[Screen: Chat interface]**

**Sarah**: "Can you check our SIEM for any alerts related to suspicious logins?"

**[AI Response shows basic SIEM results]**

"Notice the AI accessed our SIEM API using Sarah's role-appropriate token from the Token Vault. She gets standard alert information."

**[Screen: Switch to Mike Rodriguez - Incident Manager]**

"Now let's see what happens when Mike, an Incident Manager, asks the same question."

**Mike**: "Can you run a comprehensive threat intelligence check on those IP addresses from the SIEM alerts?"

**[AI Response shows expanded threat intel data]**

"Mike gets access to advanced threat intelligence APIs that Sarah couldn't use. The AI automatically used different tokens from the Token Vault based on Mike's elevated role."

**[Screen: Switch to Alex Thompson - Security Admin]**

"Finally, let's see Alex, our Security Admin."

**Alex**: "Can you correlate this with any executive security briefings and run a full threat landscape analysis?"

**[AI Response shows comprehensive analysis with restricted data]**

"Alex gets access to all security tools and can see restricted executive briefings. Same AI, same incident, but completely different capabilities based on Auth0 role claims."

## Scenario 2: Knowledge-Based Authorization (2.5 minutes)

**[Screen: Document library showing different classification levels]**

"Now let's demonstrate how our RAG pipeline respects user authorization. We have documents classified as Public, Internal, Confidential, and Restricted."

**[Screen: Back to Sarah - Security Analyst]**

**Sarah**: "What are our standard procedures for handling Advanced Persistent Threat incidents?"

**[AI Response filtered to public/internal documents only]**

"Sarah gets a response based only on documents she's authorized to see - public and internal classification levels. The AI filtered out confidential and restricted information."

**[Screen: Switch to Mike - Incident Manager]**

**Mike**: "What are our standard procedures for handling Advanced Persistent Threat incidents?"

**[AI Response includes confidential information]**

"Mike gets additional information from confidential documents, including specific threat actor profiles and advanced response procedures."

**[Screen: Switch to Alex - Security Admin]**

**Alex**: "What are our standard procedures for handling Advanced Persistent Threat incidents?"

**[AI Response includes restricted executive briefings]**

"Alex sees everything, including restricted executive briefings about potential business impact and strategic response considerations. The same query, but the AI's knowledge base is filtered based on each user's clearance level."

## Scenario 3: Real-Time Incident Collaboration (2 minutes)

**[Screen: Critical incident dashboard]**

"Let's see how SecureBot enables secure collaboration during a critical incident. We have a malware detection on the CEO's workstation."

**[Screen: Alex creating incident]**

**Alex**: "I need to create a critical incident for malware on the CEO workstation and assign appropriate tasks."

**[AI creates incident with restricted access level]**

"The AI created the incident with restricted access since it involves executive systems."

**[Screen: Split screen showing Mike and Sarah]**

**Mike**: "What tasks can I see for this critical incident?"

**[Shows filtered task list for Mike's role]**

**Sarah**: "What information can you share about the CEO incident?"

**[Shows heavily filtered response for Sarah]**

"Notice how the same incident shows different information to each user. Mike sees operational details he needs for response, while Sarah only sees general technical information. The AI maintains information boundaries even during critical incidents."

## Audit and Compliance (1 minute)

**[Screen: Audit dashboard]**

"Every interaction is logged for compliance. Our audit trail shows:
- Who accessed what information
- Which tools were used by each role  
- What knowledge was filtered or redacted
- Complete AI interaction history"

**[Screen: Compliance report]**

"This enables SOC 2 compliance and helps security teams understand how AI tools are being used across their organization."

## Technical Deep Dive (1 minute)

**[Screen: Code snippets]**

"Under the hood, SecureBot validates JWT tokens with Auth0 custom claims, checks permissions before every tool access, and filters AI responses based on user clearance levels."

**[Screen: Token Vault integration code]**

"The Token Vault integration ensures external API tokens are managed securely and accessed only by authorized roles."

**[Screen: RAG pipeline authorization]**

"Our RAG pipeline includes authorization metadata in vector searches, ensuring the AI only retrieves documents the user can access."

## Conclusion (30 seconds)

**[Screen: Architecture summary]**

"SecureBot demonstrates how Auth0 for AI enables enterprise-ready AI applications with proper governance and control. Organizations can deploy powerful AI assistants while maintaining strict security boundaries and compliance requirements."

**[Screen: GitHub repository]**

"The complete source code is available on GitHub, including comprehensive documentation and deployment guides. Thank you for watching!"

---

## Demo Preparation Checklist

### Before Recording
- [ ] All services running and healthy
- [ ] Demo data seeded with realistic incidents
- [ ] Test users created with proper roles
- [ ] Auth0 configuration verified
- [ ] Token Vault tokens configured
- [ ] Documents uploaded with proper classifications

### Technical Setup
- [ ] Screen recording software configured
- [ ] Browser tabs prepared in order
- [ ] Demo script practiced
- [ ] Backup demo environment ready
- [ ] Network connectivity verified

### Demo Data Required
- [ ] 3 test users with different roles
- [ ] Sample incident: "Suspicious Login Activity"
- [ ] Sample incident: "CEO Workstation Malware"
- [ ] Documents with different classification levels
- [ ] SIEM alerts and threat intelligence data
- [ ] Audit logs from previous interactions

### Fallback Plans
- [ ] Screenshots of expected responses
- [ ] Pre-recorded segments for complex scenarios
- [ ] Alternative demo paths if services fail
- [ ] Contact information for technical support

This script showcases all Auth0 for AI capabilities while telling a compelling story about enterprise AI security.