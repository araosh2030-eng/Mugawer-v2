<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/78424f52-afbb-4eb9-ab06-8bb55dad118b

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

---

## Deploying to a server (production)

This copy is prepared for deployment: Dockerfile, docker-compose, production build
and a step-by-step guide. Read **[DEPLOY.md](DEPLOY.md)**.

Quick version:

```bash
npm ci && npm run build     # or: docker compose up -d --build
npm start                   # serves the site + API on PORT (default 3000)
```
