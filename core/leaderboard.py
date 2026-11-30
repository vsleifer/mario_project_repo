"""Leaderboard queries. Each board is a single query, however many players there are.

- Graduation ranking: graduates by total credits, ties broken by who graduated first.
- Per-game top 10: each player's best single round, ties broken by username.
"""

from django.contrib.auth import get_user_model
from django.db import connection

from .minigames import MINIGAMES
from .models import GameScore, Graduation, Profile
from .schools import AVATAR_EMOJI, LOCATION_NAMES, LOCATIONS

TOP_N = 10
GRADUATES_SHOWN = 25
User = get_user_model()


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


# Rank first, join last. Each player's best round per game comes from the scores
# table alone (the index on (school, user_id, score) serves it), then is ranked by
# score. Only rows ranked in the top N by score (ties included) are joined to
# usernames for the tie-break order and to profiles for avatars, so the slow text
# sort touches ~70 rows instead of every player. A row in the top N by
# (score, username) always has a score rank <= N, so nothing is lost. Joining
# every round to users and profiles before grouping was the slow part
# (see docs/mgt656/technical.md, item 3).
TOP_SCORES_SQL = f"""
WITH best AS (
    SELECT school, user_id, MAX(score) AS best
    FROM {GameScore._meta.db_table}
    GROUP BY school, user_id
), by_score AS (
    SELECT school, user_id, best,
           RANK() OVER (PARTITION BY school ORDER BY best DESC) AS rank
    FROM best
), top AS (
    SELECT by_score.*, u.username,
           ROW_NUMBER() OVER (PARTITION BY by_score.school ORDER BY by_score.best DESC, u.username) AS row_num
    FROM by_score
    JOIN {User._meta.db_table} u ON u.id = by_score.user_id
    WHERE by_score.rank <= %(top_n)s
)
SELECT top.school, top.user_id, top.username, p.avatar, top.best, top.rank
FROM top
LEFT JOIN {Profile._meta.db_table} p ON p.user_id = top.user_id
WHERE top.row_num <= %(top_n)s
ORDER BY top.school, top.row_num
"""


def top_scores_rows():
    """The one query behind every per-game board, as dicts (the benchmark explains it too)."""
    with connection.cursor() as cursor:
        cursor.execute(TOP_SCORES_SQL, {"top_n": TOP_N})
        columns = [col[0] for col in cursor.description]
        return [dict(zip(columns, row, strict=True)) for row in cursor.fetchall()]


def top_scores_by_game():
    """For each minigame, the top players by best single round. Tied scores share a rank."""
    rows = top_scores_rows()
    boards = {slug: [] for slug, _ in LOCATIONS if slug in MINIGAMES}
    for row in rows:
        if row["school"] in boards:
            boards[row["school"]].append({
                "rank": row["rank"],
                "user_id": row["user_id"],
                "username": row["username"],
                "avatar": AVATAR_EMOJI.get(row["avatar"], ""),
                "best": row["best"],
            })
    return [
        {"slug": slug, "title": MINIGAMES[slug]["title"], "place": LOCATION_NAMES[slug], "rows": rows}
        for slug, rows in boards.items()
    ]
