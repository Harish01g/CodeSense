# CodeSense frontend

The React and Vite app connects to the CodeSense backend at `http://localhost:5000` by default.

## Run locally

Use Node.js 22.22.2 or newer on the 22.x line, 24.15.0 or newer on the 24.x line, or Node.js 26 and later.

1. Start the Node backend and Python AI engine in their own terminals.
2. From the `frontend` folder, run `npm ci`.
3. Run `npm run dev` and open `http://localhost:5173`.
4. Register or sign in with your CodeSense account. GitHub connection is available under GitHub Connection.

The frontend may use `VITE_API_BASE_URL` to point to a different backend. Never put secrets in a `VITE_` variable because it is included in the browser bundle. The GitHub OAuth callback should redirect to the frontend's `/settings/github` route.

## Workspace preferences

Open **Profile & settings** to edit your display name, change your password or manage your GitHub connection. The light/dark switch is available in the sidebar and on the sign-in page. The browser remembers the selection.

**Review History** supports search, status filters and pagination. Open a report and choose **Download report** to save a Markdown copy.

Apply database migration 006 after 005 before using profile names.

## Verify

Run `npm test` for the frontend tests and `npm run build` for a production build.
