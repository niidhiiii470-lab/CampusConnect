import os
from uuid import UUID

from flask import Flask, jsonify, request
from postgrest import APIError
from supabase import Client, create_client
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY")
if not supabase_url or not supabase_key:
    raise RuntimeError("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set")

supabase: Client = create_client(supabase_url, supabase_key)


@app.after_request
def add_cors_headers(response):
    # Public API: allow browser clients from any origin.
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Max-Age"] = "86400"
    return response


def valid_uuid(value):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        return None


def api_error(error, status=500):
    return jsonify({"error": str(getattr(error, "message", error))}), status


@app.route("/api/events", methods=["GET", "OPTIONS"])
def list_events():
    if request.method == "OPTIONS":
        return "", 204
    try:
        query = supabase.table("events").select("*")
        status = request.args.get("status")
        if status:
            query = query.eq("status", status)
        response = query.execute()
        return jsonify(response.data), 200
    except APIError as error:
        return api_error(error)


@app.route("/api/events/<event_id>", methods=["GET", "OPTIONS"])
def get_event(event_id):
    if request.method == "OPTIONS":
        return "", 204
    event_id = valid_uuid(event_id)
    if not event_id:
        return jsonify({"error": "event id must be a valid UUID"}), 400
    try:
        response = supabase.table("events").select("*").eq("id", event_id).limit(1).execute()
        if not response.data:
            return jsonify({"error": "event not found"}), 404
        return jsonify(response.data[0]), 200
    except APIError as error:
        return api_error(error)


@app.route("/api/registrations", methods=["POST", "OPTIONS"])
def create_registration():
    if request.method == "OPTIONS":
        return "", 204
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "request body must be a JSON object"}), 400

    user_id = valid_uuid(payload.get("user_id"))
    event_id = valid_uuid(payload.get("event_id"))
    if not user_id or not event_id:
        return jsonify({"error": "user_id and event_id must be valid UUIDs"}), 400

    try:
        # Treat a repeated registration as a conflict, even if the database has
        # no unique constraint configured for the pair.
        existing = (
            supabase.table("registrations")
            .select("id")
            .eq("user_id", user_id)
            .eq("event_id", event_id)
            .limit(1)
            .execute()
        )
        if existing.data:
            return jsonify({"error": "user is already registered for this event"}), 409

        event_result = supabase.table("events").select("id, capacity").eq("id", event_id).limit(1).execute()
        if not event_result.data:
            return jsonify({"error": "event not found"}), 404
        user_result = supabase.table("users").select("id").eq("id", user_id).limit(1).execute()
        if not user_result.data:
            return jsonify({"error": "user not found"}), 404

        event = event_result.data[0]
        if event.get("capacity") is not None:
            count_result = supabase.table("registrations").select("id").eq("event_id", event_id).execute()
            if len(count_result.data or []) >= event["capacity"]:
                return jsonify({"error": "event is at capacity"}), 409

        created = supabase.table("registrations").insert({
            "user_id": user_id,
            "event_id": event_id,
        }).execute()
        if not created.data:
            return jsonify({"error": "registration could not be created"}), 500
        return jsonify(created.data[0]), 201
    except APIError as error:
        # A concurrent duplicate may still be rejected by a database constraint.
        code = getattr(error, "code", None)
        return api_error(error, 409 if code == "23505" else 500)


@app.route("/api/me/registrations", methods=["GET", "OPTIONS"])
def my_registrations():
    if request.method == "OPTIONS":
        return "", 204
    user_id = valid_uuid(request.args.get("user_id"))
    if not user_id:
        return jsonify({"error": "provide a valid user_id query parameter"}), 400
    try:
        response = (
            supabase.table("registrations")
            .select("*, events(*)")
            .eq("user_id", user_id)
            .execute()
        )
        return jsonify(response.data), 200
    except APIError as error:
        return api_error(error)


@app.route("/api/events/<event_id>/registrations", methods=["GET", "OPTIONS"])
def event_registrations(event_id):
    if request.method == "OPTIONS":
        return "", 204
    event_id = valid_uuid(event_id)
    if not event_id:
        return jsonify({"error": "event id must be a valid UUID"}), 400
    try:
        event_result = supabase.table("events").select("id").eq("id", event_id).limit(1).execute()
        if not event_result.data:
            return jsonify({"error": "event not found"}), 404
        response = (
            supabase.table("registrations")
            .select("*, users(id, email, role)")
            .eq("event_id", event_id)
            .execute()
        )
        return jsonify(response.data), 200
    except APIError as error:
        return api_error(error)


@app.route("/", methods=["GET"])
def index():
    return jsonify({
        "message": "Events API",
        "endpoints": [
            "GET /api/events",
            "GET /api/events/<id>",
            "POST /api/registrations",
            "GET /api/me/registrations?user_id=<uuid>",
            "GET /api/events/<id>/registrations",
        ],
    }), 200


if __name__ == "__main__":
    app.run(debug=True)
