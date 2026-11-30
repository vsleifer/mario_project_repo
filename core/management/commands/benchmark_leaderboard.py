"""`python manage.py benchmark_leaderboard`: how fast are the leaderboards at scale?

Adds synthetic players, rounds and graduates inside a transaction, times both
leaderboard queries, prints the per-game query's plan (on PostgreSQL), then
rolls everything back. It never leaves data behind, so it's safe on any
database, but run it locally or in CI rather than on production: the inserts
still load the database while it runs.
"""

import random
import statistics
import time

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import connection, transaction

from core import leaderboard
from core.minigames import MINIGAMES
from core.models import GameScore, Graduation, Profile
from core.schools import AVATAR_CHOICES, SCHOOLS

PREFIX = "bench-"


class Command(BaseCommand):
    help = "Time the leaderboard queries against synthetic data, then roll the data back."

    def add_arguments(self, parser):
        parser.add_argument("--players", type=int, default=5000)
        parser.add_argument("--rounds", type=int, default=20, help="rounds per player")
        parser.add_argument("--repeat", type=int, default=7, help="timed runs per query")
        parser.add_argument("--plan", action="store_true", help="print the query plan (PostgreSQL only)")

    def handle(self, *args, players, rounds, repeat, plan, **options):
        with transaction.atomic():
            self.add_synthetic_data(players, rounds)
            if connection.vendor == "postgresql":
                with connection.cursor() as cursor:  # fresh table statistics, as autovacuum would keep them
                    for model in (GameScore, Graduation, Profile, get_user_model()):
                        cursor.execute(f"ANALYZE {model._meta.db_table}")
            total = GameScore.objects.count()
            self.stdout.write(f"{connection.vendor}: {players} synthetic players, {total} rounds in total")

            for name, func in [
                ("graduation_ranking", leaderboard.graduation_ranking),
                ("top_scores_by_game", leaderboard.top_scores_by_game),
            ]:
                func()  # warm-up: caches, connection
                times = []
                for _ in range(repeat):
                    start = time.perf_counter()
                    func()
                    times.append((time.perf_counter() - start) * 1000)
                self.stdout.write(f"  {name}: median {statistics.median(times):.1f} ms, worst {max(times):.1f} ms")

            if plan and connection.vendor == "postgresql":
                self.stdout.write("\nPlan for top_scores_by_game:")
                with connection.cursor() as cursor:
                    cursor.execute(f"EXPLAIN (ANALYZE, BUFFERS) {leaderboard.TOP_SCORES_SQL}", {"top_n": leaderboard.TOP_N})
                    self.stdout.write("\n".join(line for (line,) in cursor.fetchall()))

            transaction.set_rollback(True)
        self.stdout.write(self.style.SUCCESS("Rolled back: no synthetic data was kept."))

    def add_synthetic_data(self, players, rounds):
        rng = random.Random(656)
        games = [slug for slug in MINIGAMES]
        schools = [slug for slug, _ in SCHOOLS]
        avatars = [slug for slug, _ in AVATAR_CHOICES]
        User = get_user_model()

        users = User.objects.bulk_create(
            [User(username=f"{PREFIX}{i:06d}", password="!") for i in range(players)], batch_size=2000
        )
        Profile.objects.bulk_create(
            [Profile(user=u, home_school=rng.choice(schools), avatar=rng.choice(avatars)) for u in users],
            batch_size=2000,
        )
        GameScore.objects.bulk_create(
            [
                GameScore(user=u, school=(slug := rng.choice(games)), score=rng.randint(0, MINIGAMES[slug]["max_score"]))
                for u in users
                for _ in range(rounds)
            ],
            batch_size=5000,
        )
        Graduation.objects.bulk_create(
            [Graduation(user=u, total_credits=rng.randint(400, 3000)) for u in rng.sample(users, len(users) // 10)],
            batch_size=2000,
        )
