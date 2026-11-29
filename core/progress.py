"""A player's progress: results per place, which schools they've passed, and graduation.

A school is passed when the player's best single round there reaches the game's
`pass_score` (core/minigames.py). Passing all six schools graduates the player:
a Graduation row is saved with the date and their total credits, which the
leaderboard ranks.
"""

from django.db.models import Max, OuterRef, Subquery, Sum

from .minigames import MINIGAMES
from .models import GameScore, Graduation
from .schools import SCHOOLS

SCHOOL_SLUGS = [slug for slug, _ in SCHOOLS]


def results_by_place(user):
    """Map each place the user has played to {"total", "best", "latest"}, in one query."""
    latest = (
        GameScore.objects.filter(user=user, school=OuterRef("school"))
        .order_by("-created_at", "-pk")
        .values("score")[:1]
    )
    rows = (
        GameScore.objects.filter(user=user)
        .values("school")
        .annotate(total=Sum("score"), best=Max("score"), latest=Subquery(latest))
    )
    return {row["school"]: {"total": row["total"], "best": row["best"], "latest": row["latest"]} for row in rows}


def has_passed(slug, results):
    game = MINIGAMES.get(slug)
    if game is None or "pass_score" not in game or slug not in results:
        return False
    return results[slug]["best"] >= game["pass_score"]


def passed_schools(results):
    return [slug for slug in SCHOOL_SLUGS if has_passed(slug, results)]


def total_credits(results):
    return sum(r["total"] for r in results.values())


def update_graduation(user, results=None):
    """Graduate the user if they've passed every school, and keep a graduate's total current.

    Returns the Graduation, or None if they haven't graduated. Safe to call after every score.
    """
    if results is None:
        results = results_by_place(user)
    if len(passed_schools(results)) < len(SCHOOL_SLUGS):
        return Graduation.objects.filter(user=user).first()
    graduation, created = Graduation.objects.get_or_create(
        user=user, defaults={"total_credits": total_credits(results)}
    )
    if not created and graduation.total_credits != total_credits(results):
        graduation.total_credits = total_credits(results)
        graduation.save(update_fields=["total_credits"])
    return graduation
