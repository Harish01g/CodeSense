# Deploying CodeSense

The public link is the Vercel frontend URL. The browser calls the Render API, which connects to Neon and the Render Python service. Python calls Gemini.

## 1. Prepare Neon

Create a PostgreSQL project in [Neon](https://neon.com/). Copy the connection string from the dashboard into the Render backend's `DATABASE_URL` setting later. Keep it private.

In Neon's SQL Editor, run the files in `backend/migrations` in numerical order, from 001 through 006, against the new database. Each file is a separate migration. Keep your local database unchanged.

## 2. Create the Vercel frontend

Import the GitHub repository in [Vercel](https://vercel.com/). Set the Root Directory to `frontend` and select Vite. The build command is `npm run build` and the output directory is `dist`.

The first deployment can run before the API URL is known. Copy the production URL once Vercel assigns it. The app needs `VITE_API_BASE_URL` before login will work.

## 3. Create the Render services

In [Render](https://render.com/), create a Blueprint from the repository using `render.yaml`. Review the plans before creating resources. The file specifies free web services.

During setup, supply `GEMINI_API_KEY` for the AI service and `DATABASE_URL` for the API. Enter the Vercel production origin as `FRONTEND_URL` on the API.

The API also needs `AI_ENGINE_URL` set to the AI service's public HTTPS URL. If that URL is not available during initial setup, enter `https://example.invalid` temporarily. Replace it in the API service's Environment settings after the AI service exists, then redeploy the API before testing reviews.

Render generates the JWT secret and shared AI token. The Blueprint copies the AI token to the API. Do not paste secrets into source files or chat.

## 4. Connect Vercel to the API

In the Vercel project settings, add `VITE_API_BASE_URL` with the Render API's public HTTPS URL. Redeploy the frontend so the build includes it.

Use the stable production Vercel URL for `FRONTEND_URL` on Render. If it changes, update the setting and redeploy the API.

## 5. Enable GitHub OAuth

Create a GitHub OAuth App for the hosted API. Set its callback URL to the API's HTTPS URL followed by `/api/github/oauth/callback`.

In the Render API's Environment settings, add `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` and `GITHUB_TOKEN_ENCRYPTION_KEY`. The redirect URI must match the callback exactly. The encryption key must be 64 hexadecimal characters representing 32 random bytes. Generate it locally with `node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"` and paste the result only into Render. Redeploy the API.

## 6. Verify the live app

Open the Vercel URL, create a CodeSense account, save a profile, submit a small code sample and open its report. Connect GitHub and try a public repository. Refresh a nested page such as the profile page to check the Vercel rewrite.

The API's `/healthz` checks its database connection. The AI service's `/health` checks that the service is running. A successful health check alone does not verify Gemini or OAuth.

Render free services can sleep and take time to start. Review submissions may take longer on the first request. Check provider quotas and Gemini billing before sharing a public demo. Only submit code you have permission to send to Gemini.
