
# CodeSense

An AI-powered code review and automated testing agent.

## Overview

CodeSense helps developers identify potential bugs, analyze code quality, understand complexity, and generate test cases.

## Technology Stack

- Frontend: React
- Backend: Node.js + Express
- Database: PostgreSQL
- AI Engine: Python
- AI Model: Google Gemini

## Core Features

- AI-powered code review
- Static code analysis
- Bug detection
- Code quality analysis
- Automated test generation
- GitHub public and private repository reviews

## Project Status

Currently under development.

## Backend setup notes

The backend supports email/password accounts, user-scoped review history, public GitHub repositories, and private repositories connected through a GitHub OAuth App. Review reports include findings, suggested fixes, approximate per-file complexity, and Gemini-generated test suggestions. Suggested tests are examples and are not run automatically.

Apply migrations 001 through 006 in order. For private GitHub repositories, configure the GitHub OAuth settings and a 32-byte hexadecimal token-encryption key in `backend/.env`; keep that file private.

For hosted setup with Vercel, Render and Neon, see [Deployment guide](docs/DEPLOYMENT.md).