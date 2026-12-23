
# CodeSense API Contracts

## Backend API

Base URL:
http://localhost:5000

### POST /api/reviews

Purpose:
Submit code for review.

Request:

{
  "language": "java",
  "code": "public class Main {}"
}

Response:

{
  "reviewId": "123",
  "status": "COMPLETED",
  "issuesFound": 1,
  "issues": [
    {
      "type": "BUG",
      "severity": "HIGH",
      "line": 5,
      "description": "Potential bug",
      "suggestion": "Suggested correction"
    }
  ],
  "summary": "Review completed"
}

### GET /api/reviews

Purpose:
Retrieve review history.

### GET /api/reviews/:id

Purpose:
Retrieve an individual review.

## Python AI Engine

Base URL:
http://localhost:8000

### POST /analyze

Request:

{
  "language": "java",
  "code": "public class Main {}"
}

Response:

{
  "status": "COMPLETED",
  "issuesFound": 1,
  "issues": [],
  "summary": "Analysis completed"
}

## Rules

- All API responses use JSON.
- Validate incoming requests.
- Never expose API keys.
- Handle errors consistently.
- Keep the response structure consistent.
