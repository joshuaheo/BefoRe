# Re:Clean deployment

## Local development

Use Java 21 for the backend. In a PowerShell terminal with the provider secrets set in the process environment:

```powershell
cd backend
.\gradlew.bat bootRun
```

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Vite proxies /api to localhost:8080. Open http://localhost:5173.

## Render backend

Deploy the branch containing the integration as a Docker web service. Set the root directory to `backend` and use its Dockerfile. Configure the following runtime environment variables:

| Variable | Value |
| --- | --- |
| AI_PROVIDER | gemini for Gemini and Apify, or ollama for a reachable Ollama server |
| GEMINI_API_KEY | Backend secret for Gemini |
| APIFY_TOKEN | Backend secret for Instagram post and reel collection |
| FRONTEND_ORIGIN | Exact browser origin, such as https://example.vercel.app |
| PORT | Hosting platform's port, defaults to 8080 locally |

Optional overrides include GEMINI_MODEL and GEMINI_REQUESTS_PER_MINUTE (default 12). Ollama uses OLLAMA_BASE_URL and OLLAMA_MODEL. Use one backend instance for the current in-memory job store. The public analysis endpoints consume the configured provider quotas.

## Vercel frontend

Deploy the matching frontend revision. Set the root directory to `frontend`, build command to `npm run build`, and output directory to `dist`. Set VITE_API_BASE_URL to the Render origin without a trailing slash or /api suffix, then rebuild and deploy. Provider credentials belong in the backend environment.

## Check the deployment

GET /api/analyze/like/provider on the backend returns the configured provider. To check the full Gemini integration, select server AI analysis and submit one public Instagram post from a liked_posts.json export. The frontend submits the job and polls until the result is available.
