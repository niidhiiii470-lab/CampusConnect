# Events API

Flask API for the events, users, and registrations tables in Supabase.

## Deploy on Render

This repository includes `render.yaml` at its root. Create a **Blueprint** in Render and select the repository. The Blueprint sets `backend/` as the service root and configures the Python build and Gunicorn start commands.

Set these environment variables in Render when prompted:

- `SUPABASE_URL`: your Supabase project URL
- `SUPABASE_PUBLISHABLE_KEY`: your Supabase publishable key

Do not commit `.env` or put credentials in source control. `backend/.gitignore` excludes local secrets and virtual environments.

## Run locally

From `backend/`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

The API listens on Flask's local development server. Render runs it with Gunicorn.

## Routes

- `GET /api/events`
- `GET /api/events/<id>`
- `POST /api/registrations` with JSON `{ "user_id": "...", "event_id": "..." }`
- `GET /api/me/registrations?user_id=<uuid>`
- `GET /api/events/<id>/registrations`

The API is public and enables CORS for all origins. The `user_id` parameter is required on the current-user route because this app does not authenticate requests.
