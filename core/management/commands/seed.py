"""`python manage.py seed`: grader accounts plus a few fake demo players.

Run it after any database reset so graders can see the map, the leaderboards,
and a graduate without playing every game first. It is safe to run again:
existing accounts, passwords and scores are left as they are. It never touches
the A/B test tables.
"""

import os

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction

from core.minigames import MINIGAMES
from core.models import GameScore, Profile
from core.progress import update_graduation

# Clearly fake players. Each place lists that player's rounds, oldest first.
# Pass marks: law 20, som 90, environment 80, medicine 100, drama 55, art 60.
DEMO_PLAYERS = [
    {
        "username": "demo-ana",
        "home_school": "law",
        "avatar": "law",
        "scores": {
            "law": [14, 31, 46],
            "som": [70, 112],
            "environment": [95, 140],
            "medicine": [80, 160],
            "drama": [55, 120],
            "art": [62, 90],
            "gryphons": [40],
        },
    },
    {
        "username": "demo-ben",
        "home_school": "drama",
        "avatar": "drama",
        "scores": {
            "law": [22],
            "som": [64, 96],
            "environment": [88],
            "medicine": [105],
            "drama": [150, 210],
            "art": [51, 68],
        },
    },
    {
        "username": "demo-cai",
        "home_school": "medicine",
        "avatar": "art",
        "scores": {
            "medicine": [210, 260],
            "som": [90],
            "environment": [60, 110],
            "art": [55],
            "law": [12],
            "gryphons": [75, 60],
        },
    },
    {
        "username": "demo-dee",
        "home_school": "art",
        "avatar": "medicine",
        "scores": {
            "art": [70, 140],
            "drama": [44],
            "som": [35],
        },
    },
    {
        "username": "demo-eli",
        "home_school": "environment",
        "avatar": "environment",
        "scores": {
            "environment": [50],
        },
    },
]


class Command(BaseCommand):
    help = "Create grader accounts (from GRADER_ACCOUNTS_JSON) and fake demo players with scores."

    def handle(self, *args, **options):
        if os.getenv("GRADER_ACCOUNTS_JSON"):
            call_command("create_fake_graders", stdout=self.stdout, stderr=self.stderr)
        else:
            self.stdout.write("GRADER_ACCOUNTS_JSON is not set, so no grader accounts were created.")

        created_players = 0
        with transaction.atomic():
            for player in DEMO_PLAYERS:
                created_players += self.seed_player(player)
        self.stdout.write(
            self.style.SUCCESS(
                f"Created {created_players} demo player(s); {len(DEMO_PLAYERS) - created_players} already existed."
            )
        )

    def seed_player(self, player):
        user, created = get_user_model().objects.get_or_create(username=player["username"])
        if created:
            # Demo players are for show only: nobody can log in as them.
            user.set_unusable_password()
            user.save(update_fields=["password"])
        Profile.objects.get_or_create(
            user=user, defaults={"home_school": player["home_school"], "avatar": player["avatar"]}
        )
        if not user.scores.exists():
            rounds = []
            for place, scores in player["scores"].items():
                limit = MINIGAMES[place]["max_score"]
                rounds += [GameScore(user=user, school=place, score=min(score, limit)) for score in scores]
            GameScore.objects.bulk_create(rounds)
        update_graduation(user)
        return int(created)
