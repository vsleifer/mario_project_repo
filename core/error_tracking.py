"""Error tracking: record every unhandled server crash and show it at /errors/.

Django sends the `got_request_exception` signal whenever a view raises an
exception it doesn't handle (the user then sees the 500 page). We listen for it
and save the crash as an ErrorEvent. Repeats of the same bug, meaning the same
exception type in the same function of our code, share one row and bump its count.

Recording must never make things worse. If saving fails (say, because the
crash was the database going down), we log that to stdout and carry on; the
original error is still logged to stdout by Django as before, so Render's logs
always have it.

Who can see the list: accounts with the `core.view_errorevent` permission.
Superusers have it, and `create_fake_graders` grants it to grader accounts.
"""

import hashlib
import logging
import sys
import traceback as tb
from pathlib import Path

from django.conf import settings
from django.contrib.auth.decorators import login_required, permission_required
from django.core.signals import got_request_exception
from django.db import IntegrityError, transaction
from django.db.models import F
from django.dispatch import receiver
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from .models import ErrorEvent

logger = logging.getLogger(__name__)

MAX_MESSAGE = 1000
MAX_TRACEBACK = 20_000
MAX_LISTED = 100
VIEW_PERMISSION = "core.view_errorevent"


class DeliberateTestError(Exception):
    """Raised on purpose by the "Trigger a test error" button."""


def _our_code_frame(frames):
    """The innermost traceback frame in this project's code, not in Django or a library."""
    base = Path(settings.BASE_DIR).resolve()
    for frame in reversed(frames):
        path = Path(frame.filename).resolve()
        if path.is_relative_to(base) and "site-packages" not in path.parts:
            return frame, path.relative_to(base).as_posix()
    if frames:
        return frames[-1], frames[-1].filename
    return None, "unknown"


def describe(exc):
    """The fields that identify and explain one exception."""
    frames = tb.extract_tb(exc.__traceback__)
    frame, filename = _our_code_frame(frames)
    exc_type = type(exc)
    exception_type = f"{exc_type.__module__}.{exc_type.__qualname__}"
    location = f"{filename} in {frame.name}" if frame else filename
    # No line number in the fingerprint: an unrelated edit higher up the file
    # would otherwise make an old bug look new.
    fingerprint = hashlib.sha256(f"{exception_type}|{location}".encode()).hexdigest()
    text = "".join(tb.format_exception(exc))
    if len(text) > MAX_TRACEBACK:
        text = "…(start cut)…\n" + text[-MAX_TRACEBACK:]  # the end is where the crash is
    return {
        "fingerprint": fingerprint,
        "exception_type": exception_type[:200],
        "message": str(exc)[:MAX_MESSAGE],
        "location": location[:300],
        "traceback": text,
    }


def record_exception(exc, request=None):
    """Save one crash. Never raises: returns the ErrorEvent, or None if saving failed."""
    try:
        details = describe(exc)
        user = getattr(request, "user", None)
        latest = {
            "message": details["message"],
            "traceback": details["traceback"],
            "path": (request.path if request else "")[:500],
            "method": (request.method if request else "")[:10],
            "user": user if user is not None and user.is_authenticated else None,
            "last_seen": timezone.now(),
            "resolved_at": None,  # it happened again, so it isn't fixed
        }
        fingerprint = details["fingerprint"]
        if ErrorEvent.objects.filter(fingerprint=fingerprint).update(count=F("count") + 1, **latest):
            return ErrorEvent.objects.get(fingerprint=fingerprint)
        try:
            with transaction.atomic():
                return ErrorEvent.objects.create(**{**details, **latest})
        except IntegrityError:
            # Another request recorded the same new error a moment ago.
            ErrorEvent.objects.filter(fingerprint=fingerprint).update(count=F("count") + 1, **latest)
            return ErrorEvent.objects.get(fingerprint=fingerprint)
    except Exception:
        logger.exception("Could not record an error in the error log")
        return None


@receiver(got_request_exception, dispatch_uid="core.error_tracking.record")
def on_request_exception(sender, request=None, **kwargs):
    exc = sys.exc_info()[1]
    if exc is not None:
        record_exception(exc, request)


# ---------- Pages ----------


@login_required
@permission_required(VIEW_PERMISSION, raise_exception=True)
def error_list(request):
    events = list(ErrorEvent.objects.order_by(F("resolved_at").desc(nulls_first=True), "-last_seen")[:MAX_LISTED])
    return render(request, "core/errors.html", {
        "open_events": [e for e in events if not e.is_resolved],
        "resolved_events": [e for e in events if e.is_resolved],
    })


@login_required
@permission_required(VIEW_PERMISSION, raise_exception=True)
def error_detail(request, pk):
    return render(request, "core/error_detail.html", {"event": get_object_or_404(ErrorEvent, pk=pk)})


@login_required
@permission_required(VIEW_PERMISSION, raise_exception=True)
@require_POST
def resolve_error(request, pk):
    event = get_object_or_404(ErrorEvent, pk=pk)
    event.resolved_at = timezone.now()
    event.save(update_fields=["resolved_at"])
    return redirect("error_list")


@login_required
@permission_required(VIEW_PERMISSION, raise_exception=True)
@require_POST
def trigger_test_error(request):
    """Crash on purpose, so anyone can check that recording works on the live site."""
    raise DeliberateTestError(f"Test error triggered by {request.user.username} from the /errors/ page")
