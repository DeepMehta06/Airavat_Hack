# FastAPI Backend

The active backend for this project is now FastAPI.

## Setup

```bash
pip install -r backend/requirements.txt
```

## Development

```bash
pnpm dev
```

This starts:

- FastAPI on `http://localhost:8000`
- Vite on `http://localhost:5173`

Vite proxies `/api/*` and `/uploads/*` to FastAPI during development.

You can also run each side separately:

```bash
pnpm dev:api
pnpm dev:web
```

## Rich Hospital Metadata

The map page can use Google Places for richer hospital details.

Add this to the project root `.env` file:

```bash
GOOGLE_MAPS_API_KEY=your_google_maps_api_key
```

If this key is missing or the provider is unavailable, the frontend falls back to OpenStreetMap data and then local emergency fallback entries.

## Production

```bash
pnpm build
pnpm start
```

`pnpm start` runs Uvicorn. If `dist/spa` exists, FastAPI serves the built React app and the API from the same origin.
