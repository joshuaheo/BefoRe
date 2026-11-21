# Re:Clean deployment: existing Vercel frontend + Render backend

Use the Vercel project already owned by the frontend teammate. It may use a separate repo, a different Git branch, or a preview URL. Coordinate with the teammate to deploy the same frontend changes.

## Local setup

1. Run `reclean-safe-deploy-v2.ps1` at the repository root after the Gemini API integration.
2. The script changes only `backend/src/main/resources/application.properties`, `frontend/src/services/analyzerService.ts`, and adds deployment-specific files. It does not edit `ScopeConfirmStep.tsx`.
3. Test backend with `cd backend; .\gradlew.bat test; cd ..` and frontend with `cd frontend; npm run build; cd ..` (IntelliJ npm script runner also works).
4. Inspect `git diff --check` and `git status`, then commit and push on `feat/ai-integration`. Do not commit Gemini API keys.

## Render backend

- New > Web Service, connect `joshuaheo/BefoRe`, branch `feat/ai-integration`.
- Runtime: Docker, root directory: `backend`, Dockerfile path `Dockerfile`, Docker context `.`.
- Choose Free if available; set env vars `GEMINI_API_KEY` (actual Gemini key), `RECLEAN_DEMO_TOKEN` (long random shared team passcode, distinct from API key), `FRONTEND_ORIGIN` (exact Vercel origin with `https://`, no trailing slash).
- Optional `GEMINI_MODEL`: match the model you successfully tested locally.
- Deploy; note your Render HTTPS origin (`https://<service>.onrender.com`).
- Your backend has only `POST /api/analyze`; a 404 for `/` is normal.

## Existing Vercel frontend

- Ask the teammate to check the connected repo, production branch, and current domain (Project > Settings > Git / Domains).
- Their actual deployed branch must include the changed `frontend/src/services/analyzerService.ts` and new `frontend/src/vite-env.d.ts`. Pushing `feat/ai-integration` might only create a Preview, not update production.
- On the existing Vercel project, set `VITE_API_BASE_URL` = the Render HTTPS origin (no `/api` suffix) for the appropriate Preview/Production environment and **redeploy**.
- For the deployed site, `BACKEND_API` mode asks for the `RECLEAN_DEMO_TOKEN` via a one-time browser prompt. This is the team access code, **not** the Gemini API key. It remains in browser JS memory, not a build-time secret.
- Set/refresh `FRONTEND_ORIGIN` in Render to exactly match the Vercel URL that people open. Redeploy Render if it changes.

## Caution

A shared team passcode is basic demo access control, not comprehensive abuse protection. Keep the link within the team; run synthetic data first. The Gemini free tier has quota limits. A production service would need rate limits and stronger authorization.

- 401: missing/wrong demo passcode; retry analysis and re-enter it.
- CORS blocked: Render FRONTEND_ORIGIN != actual Vercel origin (Preview and Production differ).
- 502: Gemini upstream response or JSON validation problem; inspect Render logs.
- 429: Gemini project rate/quota limit.
- Render free instances may cold-start after idle periods; warm up before demo.
