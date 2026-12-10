from django.conf import settings
from django.db import models

from .schools import AVATAR_CHOICES, AVATAR_EMOJI, LOCATIONS, SCHOOLS


class ABEvent(models.Model):
    """One impression or one click on the A/B test page, for one visitor."""

    VARIANT_CHOICES = [("kudos", "kudos"), ("thanks", "thanks")]
    KIND_CHOICES = [("impression", "impression"), ("click", "click")]

    visitor_id = models.CharField(max_length=64)
    variant = models.CharField(max_length=10, choices=VARIANT_CHOICES)
    kind = models.CharField(max_length=10, choices=KIND_CHOICES)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            # A visitor counts at most one impression and at most one click.
            models.UniqueConstraint(fields=["visitor_id", "kind"], name="one_event_per_visitor_per_kind"),
        ]

    def __str__(self):
        return f"{self.variant} {self.kind} ({self.visitor_id})"


class Profile(models.Model):
    """A player's game identity: their home school and bulldog skin (`avatar`)."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    home_school = models.CharField(max_length=20, choices=SCHOOLS)
    avatar = models.CharField(max_length=20, choices=AVATAR_CHOICES)
    # Where the bulldog last stood on the campus board (a BOARD_SPOTS slug, or blank).
    board_spot = models.CharField(max_length=20, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def avatar_emoji(self):
        return AVATAR_EMOJI.get(self.avatar, "")

    def __str__(self):
        return f"{self.user} ({self.home_school}, {self.avatar})"


class GameScore(models.Model):
    """One finished minigame play. Each play's score counts as credits at that place.

    `school` is any slug from LOCATIONS: one of the six schools, or a social spot like Gryphon's.
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="scores")
    school = models.CharField(max_length=20, choices=LOCATIONS)
    score = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["user", "school"])]

    def __str__(self):
        return f"{self.user} {self.school}: {self.score}"


class AdvisorTip(models.Model):
    """One tip the AI Dean gave a player. Stored so the dashboard can show it and limit usage."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="advisor_tips")
    text = models.TextField()
    model_name = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["user", "created_at"])]

    def __str__(self):
        return f"{self.user} tip at {self.created_at:%Y-%m-%d %H:%M}"


class Graduation(models.Model):
    """A player who has passed all six schools. Ranked on the leaderboard.

    `total_credits` is kept up to date as a graduate keeps playing; `graduated_at`
    never changes. The diploma citation is written by the LLM once and stored here.
    """

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="graduation")
    graduated_at = models.DateTimeField(auto_now_add=True)
    total_credits = models.PositiveIntegerField(default=0)
    citation = models.TextField(blank=True)
    citation_model = models.CharField(max_length=100, blank=True)
    citation_attempted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-total_credits", "graduated_at"]
        indexes = [models.Index(fields=["-total_credits", "graduated_at"])]

    def __str__(self):
        return f"{self.user} graduated {self.graduated_at:%Y-%m-%d} with {self.total_credits} credits"


class ErrorEvent(models.Model):
    """One kind of server crash, recorded by core.error_tracking.

    Crashes with the same exception type at the same place in our code share a
    row, so a bug that fires a thousand times is one row with count=1000, not a
    thousand rows. The row keeps the most recent occurrence's details.
    """

    fingerprint = models.CharField(max_length=64, unique=True)
    exception_type = models.CharField(max_length=200)
    message = models.TextField(blank=True)
    location = models.CharField(max_length=300, help_text="Where in our code it crashed: file and function.")
    path = models.CharField(max_length=500, blank=True)
    method = models.CharField(max_length=10, blank=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    traceback = models.TextField(blank=True)
    count = models.PositiveIntegerField(default=1)
    first_seen = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField()
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-last_seen"]

    @property
    def is_resolved(self):
        return self.resolved_at is not None

    def __str__(self):
        return f"{self.exception_type} at {self.location} (x{self.count})"
