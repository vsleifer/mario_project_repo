import json
import logging
from datetime import timedelta

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import login
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.db.models import Sum
from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST

from . import ai, leaderboard, progress
from .forms import ProfileForm, SignupForm
from .minigames import MINIGAMES
from .models import AdvisorTip, GameScore, Profile
from .schools import (
    BOARD_SPOTS,
    DEAN_SPOT,
    LOCATION_ICONS,
    LOCATION_NAMES,
    LOCATIONS,
    MAP_PINS,
    SCHOOL_NAMES,
    SOCIAL_SLUGS,
)

logger = logging.getLogger(__name__)

# After a failed diploma citation, wait this long before asking the LLM again.
CITATION_RETRY_AFTER = timedelta(hours=1)


def _credits_by_school(user):
    return dict(
        GameScore.objects.filter(user=user)
        .values_list("school")
        .annotate(total=Sum("score"))
    )


def _tips_left_today(user):
    since = timezone.now() - timedelta(days=1)
    used = AdvisorTip.objects.filter(user=user, created_at__gte=since).count()
    return max(settings.ADVISOR_DAILY_LIMIT - used, 0)


def start_spot(profile):
    """Where the bulldog starts on the campus board: its saved spot, else home, else the Dean."""
    if profile is None:
        return DEAN_SPOT
    if profile.board_spot in BOARD_SPOTS:
        return profile.board_spot
    return profile.home_school


@login_required
@require_POST
def board_spot(request):
    """Remember where the bulldog stopped. Body: JSON {"spot": "<slug>"}."""
    try:
        spot = json.loads(request.body)["spot"]
    except (ValueError, KeyError, TypeError):
        spot = None
    if spot not in BOARD_SPOTS:
        return JsonResponse({"error": "Unknown spot."}, status=400)
    Profile.objects.filter(user=request.user).update(board_spot=spot)
    return HttpResponse(status=204)


@login_required
def dashboard(request):
    profile = Profile.objects.filter(user=request.user).first()
    results = progress.results_by_place(request.user)
    passed = progress.passed_schools(results)
    tiles = [
        {
            "slug": slug,
            "name": name,
            "icon": LOCATION_ICONS[slug],
            "credits": results.get(slug, {}).get("total", 0),
            "best": results.get(slug, {}).get("best", 0),
            "pass_score": MINIGAMES.get(slug, {}).get("pass_score"),
            "is_passed": slug in passed,
            "is_home": profile is not None and profile.home_school == slug,
            "has_game": slug in MINIGAMES,
            "is_social": slug in SOCIAL_SLUGS,
            "pin": MAP_PINS[slug],
        }
        for slug, name in LOCATIONS
    ]
    board = {
        "start": start_spot(profile),
        "skin": profile.avatar if profile else "",
        "places": {
            t["slug"]: {
                "name": t["name"],
                "icon": t["icon"],
                "credits": t["credits"],
                "best": t["best"],
                "passScore": t["pass_score"],
                "isHome": t["is_home"],
                "isPassed": t["is_passed"],
                "isSocial": t["is_social"],
                "playUrl": reverse("play_school", args=[t["slug"]]),
            }
            for t in tiles
        },
        "tipsLeft": _tips_left_today(request.user),
    }
    context = {
        "profile": profile,
        "tiles": tiles,
        "board": board,
        "passed_count": len(passed),
        "school_count": len(progress.SCHOOL_SLUGS),
        "can_graduate": len(passed) == len(progress.SCHOOL_SLUGS),
        "latest_tip": AdvisorTip.objects.filter(user=request.user).order_by("-created_at").first(),
        "tips_left": board["tipsLeft"],
    }
    return render(request, "core/dashboard.html", context)


DEAN_LIMIT_MESSAGE = "The Dean has given you all of today's tips. Come back tomorrow."
DEAN_OUT_MESSAGE = "The Dean is out of the office right now. Please try again later."


def _wants_json(request):
    return "application/json" in request.headers.get("Accept", "")


@login_required
@require_POST
def advisor_tip(request):
    """Ask the AI Dean for a tip. Failures and the daily limit show a message, never an error page.

    The campus board's tip card asks for JSON; a plain form post comes back to the card (#dean).
    """
    wants_json = _wants_json(request)
    back_to_card = redirect(reverse("dashboard") + "#dean")
    if _tips_left_today(request.user) == 0:
        if wants_json:
            return JsonResponse({"error": DEAN_LIMIT_MESSAGE, "tipsLeft": 0}, status=429)
        messages.info(request, DEAN_LIMIT_MESSAGE, extra_tags="dean")
        return back_to_card

    profile = Profile.objects.filter(user=request.user).first()
    try:
        text = ai.advisor_tip(profile, _credits_by_school(request.user), progress.results_by_place(request.user))
    except ai.AdvisorUnavailable:
        if wants_json:
            return JsonResponse({"error": DEAN_OUT_MESSAGE, "tipsLeft": _tips_left_today(request.user)}, status=503)
        messages.error(request, DEAN_OUT_MESSAGE, extra_tags="dean")
        return back_to_card

    AdvisorTip.objects.create(user=request.user, text=text, model_name=settings.OPENROUTER_MODEL)
    if wants_json:
        return JsonResponse({"tip": text, "tipsLeft": _tips_left_today(request.user)})
    return back_to_card


@login_required
def edit_profile(request):
    profile = Profile.objects.filter(user=request.user).first()
    if request.method == "POST":
        form = ProfileForm(request.POST, instance=profile)
        if form.is_valid():
            form.instance.user = request.user
            form.save()
            messages.success(request, "Profile saved.")
            return redirect("dashboard")
    else:
        form = ProfileForm(instance=profile)
    return render(request, "core/profile.html", {"form": form, "is_new": profile is None})


@login_required
def play_school(request, school):
    if school not in LOCATION_NAMES:
        raise Http404("Unknown school")
    context = {"school_slug": school, "school_name": LOCATION_NAMES[school]}
    game = MINIGAMES.get(school)
    if game is None:
        return render(request, "core/play_placeholder.html", context)
    best = GameScore.objects.filter(user=request.user, school=school).order_by("-score").first()
    context.update(game=game, best_score=best.score if best else 0)
    return render(request, game["template"], context)


@login_required
@require_POST
def submit_score(request, school):
    """Save one finished round. Body: JSON {"score": <int>}. Rejects scores outside 0..max_score."""
    game = MINIGAMES.get(school)
    if game is None:
        raise Http404("No minigame for this school")
    try:
        score = json.loads(request.body)["score"]
    except (ValueError, KeyError, TypeError):
        return JsonResponse({"error": "Send JSON like {\"score\": 12}."}, status=400)
    if isinstance(score, bool) or not isinstance(score, int) or not 0 <= score <= game["max_score"]:
        logger.warning("Rejected %s score %r from user %s", school, score, request.user.pk)
        return JsonResponse({"error": f"Score must be a whole number from 0 to {game['max_score']}."}, status=400)

    GameScore.objects.create(user=request.user, school=school, score=score)
    results = progress.results_by_place(request.user)
    graduation = progress.update_graduation(request.user, results)
    return JsonResponse({
        "saved": True,
        "score": score,
        "school_credits": results[school]["total"],
        "passed": progress.has_passed(school, results),
        "graduated": graduation is not None,
    })


@login_required
def leaderboards(request):
    """The graduation ranking and a top 10 for every minigame."""
    return render(request, "core/leaderboard.html", {
        "graduates": leaderboard.graduation_ranking(),
        "boards": leaderboard.top_scores_by_game(),
        "top_n": leaderboard.TOP_N,
    })


@login_required
def graduation(request):
    """The diploma. Only for players who have passed all six schools."""
    results = progress.results_by_place(request.user)
    grad = progress.update_graduation(request.user, results)
    if grad is None:
        left = len(progress.SCHOOL_SLUGS) - len(progress.passed_schools(results))
        messages.info(request, f"Not yet! Pass {left} more school{'s' if left != 1 else ''} to graduate.")
        return redirect("dashboard")

    profile = Profile.objects.filter(user=request.user).first()
    now = timezone.now()
    if not grad.citation and (grad.citation_attempted_at is None or now - grad.citation_attempted_at >= CITATION_RETRY_AFTER):
        try:
            grad.citation = ai.diploma_citation(request.user.username, profile, results)
            grad.citation_model = settings.OPENROUTER_MODEL
        except ai.AdvisorUnavailable:
            pass                                 # core.ai logs it; the fallback citation is shown
        grad.citation_attempted_at = now
        grad.save(update_fields=["citation", "citation_model", "citation_attempted_at"])

    rows = [
        {
            "school": SCHOOL_NAMES[slug],
            "game": MINIGAMES[slug]["title"],
            "best": results[slug]["best"],
            "pass_score": MINIGAMES[slug]["pass_score"],
        }
        for slug in progress.SCHOOL_SLUGS
    ]
    ceremony = {
        "skin": profile.avatar if profile else "",
        "name": request.user.username,
        "school": profile.get_home_school_display() if profile else "",
    }
    return render(request, "core/graduation.html", {
        "graduation": grad,
        "ceremony": ceremony,
        "profile": profile,
        "rows": rows,
        "citation": grad.citation or ai.FALLBACK_CITATION,
    })


def signup(request):
    if request.method == "POST":
        form = SignupForm(request.POST)
        if form.is_valid():
            with transaction.atomic():
                user = form.save()
            login(request, user)
            return redirect("dashboard")
    else:
        form = SignupForm()

    return render(request, "registration/signup.html", {"form": form})
