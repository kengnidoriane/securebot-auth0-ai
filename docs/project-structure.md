# Project Structure

This document outlines the structure of the SecureBot monorepo and explains the purpose of each directory and key files.

## Root Directory

```
securebot-incident-response/
├── frontend/                 # React frontend application
├── backend/                  # Express.js API server
├── ai-service/              # FastAPI AI agent service
├── docs/                    # Project documentation
├── .env.example             # Environment variables template
├── .gitignore              # Git ignore rules
├── docker-compose.yml      # Development environment setup
├── package.json            # Monorepo configuration
└── README.md               # Project overview and setup
```

## Frontend (`/frontend`)

React application with TypeScript and Tailwind CSS for the user interface.

```
frontend/
├── src/
│   ├── components/         # Reusable UI components
│   ├── pages/             # Page components
│   ├── hooks/             # Custom React hooks
│   ├── services/          # API service functions
│   ├── types/             # TypeScript type definitions
│   ├── utils/             # Utility functions
│   └── App.tsx            # Main application component
├── public/                # Static assets
├── .env.example          # Frontend environment variables
├── package.json          # Frontend dependencies
├── tailwind.config.js    # Tailwind CSS configuration
├── tsconfig.json         # TypeScript configuration
└── vite.config.ts        # Vite build configuration
```

## Backend (`/backend`)

Express.js API server with TypeScript, handling authentication, authorization, and data management.

```
backend/
├── src/
│   ├── controllers/       # Request handlers
│   ├── middleware/        # Express middleware
│   ├── models/           # Data models and types
│   ├── routes/           # API route definitions
│   ├── services/         # Business logic services
│   ├── utils/            # Utility functions
│   └── index.ts          # Application entry point
├── prisma/               # Database schema and migrations
├── tests/                # Test files
├── .env.example         # Backend environment variables
├── package.json         # Backend dependencies
└── tsconfig.json        # TypeScript configuration
```

## AI Service (`/ai-service`)

FastAPI service for AI agent functionality with LangChain integration.

```
ai-service/
├── src/
│   ├── agents/           # AI agent implementations
│   ├── tools/            # External tool integrations
│   ├── rag/              # RAG pipeline components
│   ├── auth/             # Authentication utilities
│   ├── models/           # Data models
│   └── main.py           # FastAPI application
├── tests/                # Test files
├── requirements.txt      # Python dependencies
├── .env.example         # AI service environment variables
└── Dockerfile           # Container configuration
```

## Documentation (`/docs`)

Comprehensive project documentation.

```
docs/
├── auth0-setup.md        # Auth0 configuration guide
├── api.md               # API documentation
├── deployment.md        # Deployment instructions
├── security.md          # Security architecture
└── project-structure.md # This file
```

## Key Configuration Files

### Root Level
- **`package.json`**: Monorepo configuration with workspace definitions and shared scripts
- **`docker-compose.yml`**: Development environment with PostgreSQL, Redis, and all services
- **`.env.example`**: Template for environment variables shared across services
- **`.gitignore`**: Comprehensive ignore rules for all technologies used

### Service-Specific
- **Frontend**: Vite configuration for fast development and optimized builds
- **Backend**: Prisma for database management, Express for API routing
- **AI Service**: FastAPI for high-performance async API, requirements.txt for Python dependencies

## Development Workflow

1. **Environment Setup**: Copy `.env.example` files and configure Auth0 settings
2. **Database**: Start PostgreSQL and Redis using Docker Compose
3. **Dependencies**: Install all dependencies with `npm run install:all`
4. **Development**: Start all services with `npm run dev`
5. **Testing**: Run tests with `npm test` or service-specific test commands

## Build and Deployment

- **Development**: Hot reload enabled for all services
- **Production**: Optimized builds with Docker containers
- **CI/CD**: GitHub Actions workflows for testing and deployment
- **Monitoring**: Structured logging and health checks for all services

This structure supports the monorepo approach while maintaining clear separation of concerns between the frontend, backend, and AI service components.
</content>