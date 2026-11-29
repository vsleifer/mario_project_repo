"""`GET /healthz`: is the app up, and can it reach the database?

Served by a middleware that sits first in MIDDLEWARE, so it answers before
Django's ALLOWED_HOSTS check, sessions, or login run. Render's health checker
may not send the public hostname, and a rejected check would fail every deploy.
The response reveals nothing beyond "ok" or "error".
"""

import logging

from django.db import DatabaseError, connection
from django.http import JsonResponse

logger = logging.getLogger(__name__)

HEALTH_PATHS = {"/healthz", "/healthz/"}


def health_response():
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        logger.exception("Health check failed: the database is unreachable")
        response = JsonResponse({"status": "error", "database": "error"}, status=503)
    else:
        response = JsonResponse({"status": "ok", "database": "ok"})
    response["Cache-Control"] = "no-store"
    return response


class HealthCheckMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path in HEALTH_PATHS and request.method in ("GET", "HEAD"):
            return health_response()
        return self.get_response(request)
