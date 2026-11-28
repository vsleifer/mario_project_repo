"""Leaderboard queries. Each board is a single query, however many players there are.

- Graduation ranking: graduates by total credits, ties broken by who graduated first.
- Per-game top 10: each player's best single round, ties broken by username.
"""

from django.db.models import F, Max, Window
from django.db.models.functions import Rank, RowNumber

from .minigames import MINIGAMES
from .models import GameScore, Graduation
from .schools import AVATAR_EMOJI, LOCATION_NAMES, LOCATIONS

TOP_N = 10
GRADUATES_SHOWN = 25


def graduation_ranking():
    """Graduates in rank order, with username and avatar only (no emails)."""
    rows = (
        Graduation.objects.order_by("-total_credits", "graduated_at", "user__username")
        .values("user_id", "user__username", "user__profile__avatar", "user__profile__home_school",
                "total_credits", "graduated_at")[:GRADUATES_SHOWN]
    )
    return [
        {
            "position": i,
            "user_id": row["user_id"],
            "username": row["user__username"],
            "avatar": AVATAR_EMOJI.get(row["user__profile__avatar"], ""),
            "home_school": LOCATION_NAMES.get(row["user__profile__home_school"], ""),
            "total_credits": row["total_credits"],
            "graduated_at": row["graduated_at"],
        }
        for i, row in enumerate(rows, start=1)
    ]


def top_scores_by_game():
    """For each minigame, the top players by best single round. Tied scores share a rank."""
    order = [F("best").desc(), F("user__username").asc()]
    rows = (
        GameScore.objects.values("school", "user_id", "user__username", "user__profile__avatar")
        .annotate(best=Max("score"))
        .annotate(
            row=Window(RowNumber(), partition_by=[F("school")], order_by=order),
            rank=Window(Rank(), partition_by=[F("school")], order_by=[F("best").desc()]),
        )
        .filter(row__lte=TOP_N)
        .order_by("school", "row")
    )
    boards = {slug: [] for slug, _ in LOCATIONS if slug in MINIGAMES}
    for row in rows:
        if row["school"] in boards:
            boards[row["school"]].append({
                "rank": row["rank"],
                "user_id": row["user_id"],
                "username": row["user__username"],
                "avatar": AVATAR_EMOJI.get(row["user__profile__avatar"], ""),
                "best": row["best"],
            })
    return [
        {"slug": slug, "title": MINIGAMES[slug]["title"], "place": LOCATION_NAMES[slug], "rows": rows}
        for slug, rows in boards.items()
    ]
