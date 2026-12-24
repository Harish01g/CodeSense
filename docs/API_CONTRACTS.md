
# CodeSense API Contracts

## Backend API

Base URL:
http://localhost:5000

## Authentication

### POST /api/auth/register

Request: `{ "email": "student@example.com", "password": "at least 12 characters" }`.

Returns HTTP 201 with `{ "user": { "userId": "...", "email": "...", "createdAt": "..." }, "token": "...", "tokenType": "Bearer", "expiresIn": 3600 }`.

Passwords require at least 12 characters and may not exceed 72 UTF-8 bytes. Duplicate email addresses return 409.

### POST /api/auth/login

Accepts the same email and password fields. Returns the same user and one-hour Bearer token response. Invalid credentials return 401.

Set `JWT_SECRET` in `backend/.env` to a random value of at least 32 characters. Keep the value private. Auth routes return 503 until it is configured.

Run `backend/migrations/002_add_users_and_review_ownership.sql` after migration 001. The first account claims older reviews that do not yet have an owner.

All `/api/reviews` routes require `Authorization: Bearer <token>`. Review creation, list, and detail are scoped to the authenticated user. A review owned by someone else returns 404.
## GitHub repositories

All repository routes require `Authorization: Bearer <token>`.

### POST /api/repositories

Adds a GitHub repository for the signed-in user. Public repositories work without connecting GitHub. Private repositories require a connected GitHub account.

Request: `{ "url": "https://github.com/octocat/Hello-World" }`.

Returns HTTP 201 with the saved repository ID, GitHub repository ID, owner, name, full name, URL, default branch, description, and timestamps. The response includes `isPrivate`. Invalid URLs return 400, inaccessible repositories return 404, and GitHub rate limits return 503.

### GET /api/repositories

Returns the current user's saved repositories. Optional `limit` (default 20, maximum 100) and `offset` (default 0) query parameters are supported.

### GET /api/repositories/:id

Returns one saved repository owned by the current user, or 404 when it is missing or belongs to someone else.

Run `backend/migrations/003_create_repositories.sql` after migration 002 before using these routes.

### POST /api/repositories/:id/reviews

Fetches up to 10 supported source files from the repository's default branch, with a 15,000-character per-file cap and a 90,000-character combined source cap, then runs one Gemini review. The response uses the review shape and includes `repositoryId`, `filesAnalyzed`, and optional finding `filePath` values.

Run `backend/migrations/004_add_repository_review_fields.sql` after migration 003 before using this route. Private repositories require GitHub to be connected. Source collection remains bounded to 10 files, 15,000 characters per file, and 90,000 combined characters.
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
  "language": "java",
  "status": "COMPLETED",
  "issuesFound": 0,
  "issues": [],
  "summary": "Analysis completed",
  "complexity": [],
  "testCases": [],
  "createdAt": "2026-01-01T12:00:00.000Z",
  "updatedAt": "2026-01-01T12:00:00.000Z"
}

The API saves a `PENDING` review first, calls the Python service, then returns HTTP 201 with the completed result. If analysis fails, the saved review is marked `FAILED` and the API returns HTTP 502 with the `reviewId` in `error.details`.

Validation: `language` must be a non-empty string of at most 50 characters. `code` must be non-empty and at most 100,000 characters. Request JSON is limited to 256 KB.

Errors use `{ "error": { "code": "...", "message": "...", "details": {} } }`. Validation errors return 400, missing review IDs return 404, oversized requests return 413, and unexpected failures return 500.

### GET /api/reviews

Purpose:
Retrieve review history.

Optional query parameters: `limit` (default 20, maximum 100) and `offset` (default 0).

Response: `{ "reviews": [], "limit": 20, "offset": 0 }`.

### GET /api/reviews/:id

Purpose:
Retrieve an individual review.

Returns the review response shape above, or a 404 JSON error when the ID does not exist.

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
  "summary": "Analysis completed",
  "complexity": [],
  "testCases": []
}

## Rules

- All API responses use JSON.
- Validate incoming requests.
- Never expose API keys.
- Handle errors consistently.
- Keep the response structure consistent.

### GitHub OAuth

`GET /api/github/oauth/start` requires the CodeSense Bearer token and redirects to GitHub authorization. Clients that send `Accept: application/json` receive `{ "authorizationUrl": "..." }` so they can open the URL in the browser. GitHub returns to `GET /api/github/oauth/callback`, which checks and consumes a 10-minute, single-use state value. The callback exchanges the code, saves the GitHub account, and redirects to the frontend settings page. It never returns the GitHub token to the browser.

`GET /api/github/connection` returns whether GitHub is connected and the account name. `DELETE /api/github/connection` disconnects the account and removes its saved access token. Saved repositories and review history remain.

Configure `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI`, and `GITHUB_TOKEN_ENCRYPTION_KEY` in `backend/.env`. The redirect URI must exactly match the OAuth App callback URL. The encryption key must be 64 hexadecimal characters (32 random bytes). `FRONTEND_URL` is optional and defaults to `http://localhost:5173`. Never put these values in frontend code or commit the `.env` file.

Run `backend/migrations/005_add_analysis_metrics_and_tests.sql` after migration 004. It adds analysis output columns, private repository metadata, and OAuth storage.

### Browser access and request limits

The API allows browser requests from the origin of `FRONTEND_URL`. In development, HTTP loopback origins on any port are also allowed so Vite can select an available port. In production, only the configured origin is allowed. Non-browser clients can still call the API with the required authentication.

Authentication requests are limited to 30 per IP per 15 minutes. Review submissions are limited to 20 per signed-in user per 15 minutes, and password changes to 10. A rejected request returns HTTP 429 with a `Retry-After` header. Limits are held in memory per backend process. Use a shared store and configure trusted proxies carefully for multi-instance deployments.

### User profile

All profile routes require a CodeSense Bearer token and operate on the signed-in user.

- `GET /api/profile` returns `userId`, `email`, `displayName` and `createdAt`.
- `PATCH /api/profile` accepts `{ "displayName": "Name" }`. Names must contain 1 to 80 characters. Send `null` to clear the name.
- `POST /api/profile/password` accepts `currentPassword` and `newPassword`. The new password must be at least 12 characters and at most 72 UTF-8 bytes. Existing access tokens remain valid until they expire.

Apply `backend/migrations/006_add_profile_display_name.sql` after migration 005 to enable profile names.

### Review history filters

`GET /api/reviews` accepts optional `q` (up to 100 characters, matching the summary or language) and `status` (`PENDING`, `COMPLETED` or `FAILED`) alongside `limit` and `offset`. Results remain scoped to the signed-in user.

### Review report additions

Completed review responses now include `complexity` and `testCases`. Complexity is an approximate branch-count estimate per source file, with non-empty source lines counted as lines of code. Suggested tests are Gemini-generated examples and are not executed by the backend. Findings include a suggested code change where applicable.
