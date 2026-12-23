
# CodeSense Architecture

## Project Overview
CodeSense is an AI-powered code review and automated testing platform.

## Technology Stack
- Frontend: React
- Backend: Node.js and Express
- Database: PostgreSQL
- AI Engine: Python
- AI Model: Google Gemini

## System Components

### 1. Frontend
Responsible for:
- User interface
- Code submission
- Review reports
- Dashboard
- Review history

### 2. Backend
Responsible for:
- REST APIs
- Authentication
- Request validation
- Database operations
- Communication with AI Engine

### 3. AI Engine
Responsible for:
- Code analysis
- Bug identification
- Complexity analysis
- AI-powered code reviews
- Test case generation
- Agent orchestration

### 4. Database
Stores:
- User information
- Review history
- Detected issues
- Test results

## Communication

React communicates with Express using REST APIs.

Express communicates with the Python AI Engine using HTTP APIs.

The AI Engine communicates with Gemini using its API.

## Development Principle

Build a modular application.
Keep components separated.
Use documented API contracts.
Never expose API keys in frontend code.
