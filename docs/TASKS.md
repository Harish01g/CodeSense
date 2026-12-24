
# CodeSense Development Tasks

## Project Lead: ChatGPT
- Architecture
- API contracts
- Integration
- Debugging
- Documentation

## Frontend Developer: Gemini
- React setup
- Dashboard
- Code editor
- Review report UI
- Backend API integration

## Backend Developer: ChatGPT
- Express setup
- REST APIs
- PostgreSQL integration
- Authentication
- AI Engine communication

## AI Engine Developer
- Python service
- Static analysis
- Gemini integration
- Agent orchestration
- Test generation

## Integration
- Connect all modules
- Test API communication
- Fix integration issues
- Prepare deployment

## Backend progress
- [x] Create the persistent review API foundation: submit a review, list reviews, and retrieve one review.
- [x] Add the PostgreSQL migration and manually verify submit, list, and detail routes.
- [x] Add the Python Gemini service and connect it to review submission.
- [x] Install dependencies and manually verify the end-to-end Gemini review flow.
- [x] Add dependency-free backend tests for review validation, completion, failure, and retrieval.
- [x] Implement email/password registration and login with expiring Bearer tokens.
- [x] Scope review creation and retrieval to the authenticated user.
- [x] Apply migration 002 and manually verify registration and protected review history.
- [x] Add authenticated GitHub repository registration and listing.
- [x] Add bounded source collection and repository-linked Gemini review for public and private repositories.
- [x] Apply migration 004 and manually verify repository source analysis.
- [x] Add GitHub OAuth with one-time state validation and encrypted server-side token storage.
- [x] Support saving and reviewing private repositories through the connected GitHub account.
- [x] Persist per-file complexity estimates and Gemini test suggestions in review reports.
- [ ] Apply migration 005 and verify OAuth and private repository flows against the local database.
- [x] Add profile settings, password changes and a persistent light/dark theme.
- [x] Add searchable, paginated review history and Markdown report downloads.
- [ ] Apply migration 006 to enable stored display names in the local database.
