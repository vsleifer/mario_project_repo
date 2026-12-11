import importlib
import io
import json
import os
import urllib.error
from datetime import timedelta
from io import StringIO
from unittest.mock import MagicMock, patch

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.management import call_command
from django.db import OperationalError
from django.db.models import QuerySet
from django.test import TestCase, override_settings
from django.test.client import Client
from django.urls import reverse
from django.utils import timezone

from . import ai
from .ai import AdvisorUnavailable
from .error_tracking import DeliberateTestError, record_exception
from .management.commands.seed import DEMO_PLAYERS
from .minigames import MINIGAMES
from .models import ABEvent, AdvisorTip, ErrorEvent, GameScore, Graduation, Profile
from .progress import SCHOOL_SLUGS, results_by_place
from .schools import AVATARS, LOCATIONS
from .views import start_spot

User = get_user_model()


class AuthenticationTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="gradstudent", password="A-strong-test-password-42")

    def test_dashboard_requires_login_and_displays_username(self):
        response = self.client.get(reverse("dashboard"))
        self.assertRedirects(response, f"{reverse('login')}?next={reverse('dashboard')}")

        self.client.force_login(self.user)
        response = self.client.get(reverse("dashboard"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "gradstudent")
        self.assertContains(response, "Grad School Party")

    def test_signup_creates_user_and_logs_them_in(self):
        response = self.client.post(
            reverse("signup"),
            {
                "username": "newgrad",
                "password1": "Another-strong-test-password-42",
                "password2": "Another-strong-test-password-42",
                "home_school": "som",
                "avatar": "som",
            },
        )

        self.assertRedirects(response, reverse("dashboard"))
        self.assertTrue(User.objects.get(username="newgrad").check_password("Another-strong-test-password-42"))
        self.assertEqual(int(self.client.session["_auth_user_id"]), User.objects.get(username="newgrad").pk)

    def _signup(self, username, password):
        return self.client.post(
            reverse("signup"),
            {
                "username": username,
                "password1": password,
                "password2": password,
                "home_school": "som",
                "avatar": "som",
            },
        )

    def test_signup_only_requires_a_minimum_length_password(self):
        # Common, all-numeric, and username-like passwords are allowed.
        for username, password in [("commonpw", "password"), ("numericpw", "12345678"), ("similarpw", "similarpw1")]:
            with self.subTest(password=password):
                self.client.logout()
                self.assertRedirects(self._signup(username, password), reverse("dashboard"))
                self.assertTrue(User.objects.get(username=username).check_password(password))

    def test_signup_rejects_a_password_shorter_than_eight_characters(self):
        response = self._signup("shortpw", "abc1234")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "too short")
        self.assertFalse(User.objects.filter(username="shortpw").exists())

    def test_login_and_logout_use_django_auth(self):
        response = self.client.post(
            reverse("login"),
            {"username": "gradstudent", "password": "A-strong-test-password-42"},
        )
        self.assertRedirects(response, reverse("dashboard"))
        self.assertEqual(self.client.get(reverse("dashboard")).status_code, 200)

        response = self.client.post(reverse("logout"))
        self.assertRedirects(response, reverse("login"))
        self.assertRedirects(
            self.client.get(reverse("dashboard")),
            f"{reverse('login')}?next={reverse('dashboard')}",
        )

    def test_user_record_persists_in_database(self):
        persisted_user = User.objects.get(username="gradstudent")
        self.assertEqual(persisted_user.pk, self.user.pk)
        self.assertTrue(persisted_user.check_password("A-strong-test-password-42"))


class CreateFakeGradersCommandTests(TestCase):
    def test_command_is_repeatable_and_does_not_replace_existing_passwords(self):
        accounts = [
            {"username": "grader-one", "password": "grader-one-test-password"},
            {"username": "grader-two", "password": "grader-two-test-password"},
        ]
        output = StringIO()
        with patch.dict(os.environ, {"GRADER_ACCOUNTS_JSON": json.dumps(accounts)}):
            call_command("create_fake_graders", stdout=output)
            existing_user = User.objects.get(username="grader-one")
            existing_user.set_password("user-chosen-password")
            existing_user.save()
            call_command("create_fake_graders", stdout=StringIO())

        self.assertEqual(User.objects.filter(username__startswith="grader-").count(), 2)
        self.assertTrue(User.objects.get(username="grader-one").check_password("user-chosen-password"))
        self.assertTrue(User.objects.get(username="grader-two").check_password("grader-two-test-password"))
        self.assertNotIn("grader-one-test-password", output.getvalue())

    def test_command_works_when_error_log_permission_is_missing(self):
        # On Render the seed can run before Django has added model permissions,
        # which crashed the build with Permission.DoesNotExist.
        from django.contrib.auth.models import Permission

        Permission.objects.filter(content_type__app_label="core", codename="view_errorevent").delete()
        accounts = [{"username": "grader-one", "password": "grader-one-test-password"}]
        with patch.dict(os.environ, {"GRADER_ACCOUNTS_JSON": json.dumps(accounts)}):
            call_command("create_fake_graders", stdout=StringIO())

        self.assertTrue(User.objects.get(username="grader-one").has_perm("core.view_errorevent"))


class ABTestPageTests(TestCase):
    """Checks each rule from the course's A/B test page requirements."""

    def setUp(self):
        from core.models import ABEvent

        self.ABEvent = ABEvent
        self.page = reverse("ab_page")
        self.stats = reverse("ab_stats")

    def test_urls_match_team_hash(self):
        import hashlib

        expected = hashlib.sha1(b"wandering-shape").hexdigest()[:7]
        self.assertEqual(self.page, f"/{expected}")
        self.assertEqual(self.stats, f"/{expected}/stats")

    def test_page_is_public_with_one_button_and_team_nicknames(self):
        response = self.client.get(self.page)
        self.assertEqual(response.status_code, 200)
        html = response.content.decode()
        self.assertEqual(html.count('id="abtest"'), 1)
        self.assertEqual(html.count("<button"), 1)
        self.assertContains(response, "outstanding-hedgehog")
        self.assertNotContains(response, "TODO")
        variant = self.client.session["ab_variant"]
        self.assertIn(variant, ("kudos", "thanks"))
        self.assertIn(f'<button id="abtest" type="submit">{variant}</button>', html)

    def test_reloads_keep_variant_and_count_one_impression(self):
        self.client.get(self.page)
        variant = self.client.session["ab_variant"]
        for _ in range(3):
            self.client.get(self.page)
        self.assertEqual(self.client.session["ab_variant"], variant)
        self.assertEqual(self.ABEvent.objects.filter(kind="impression").count(), 1)

    def test_click_counts_once_and_redirect_does_not_add_impression(self):
        self.client.get(self.page)
        variant = self.client.session["ab_variant"]
        for _ in range(2):
            response = self.client.post(self.page, follow=True)
            self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.session["ab_variant"], variant)
        self.assertEqual(self.ABEvent.objects.filter(kind="impression").count(), 1)
        click = self.ABEvent.objects.get(kind="click")
        self.assertEqual(click.variant, variant)
        self.assertIsNotNone(click.created_at)

    def test_new_visitors_get_both_variants(self):
        from django.test import Client

        seen = {Client().get(self.page).wsgi_request.session["ab_variant"] for _ in range(40)}
        self.assertEqual(seen, {"kudos", "thanks"})

    def test_stats_prefers_higher_click_rate(self):
        for i in range(4):
            self.ABEvent.objects.create(visitor_id=f"k{i}", variant="kudos", kind="impression")
            self.ABEvent.objects.create(visitor_id=f"t{i}", variant="thanks", kind="impression")
        self.ABEvent.objects.create(visitor_id="k0", variant="kudos", kind="click")
        self.ABEvent.objects.create(visitor_id="t0", variant="thanks", kind="click")
        self.ABEvent.objects.create(visitor_id="t1", variant="thanks", kind="click")

        response = self.client.get(self.stats)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "preferred": "thanks",
                "kudos": {"impressions": 4, "clicks": 1},
                "thanks": {"impressions": 4, "clicks": 2},
            },
        )

    def test_stats_with_no_data(self):
        self.assertEqual(self.client.get(self.stats).json()["preferred"], "kudos")


class ProfileTests(TestCase):
    """Story #12: home school and avatar."""

    def test_signup_saves_home_school_and_avatar(self):
        response = self.client.post(
            reverse("signup"),
            {
                "username": "newgrad",
                "password1": "Another-strong-test-password-42",
                "password2": "Another-strong-test-password-42",
                "home_school": "law",
                "avatar": "law",
            },
        )
        self.assertRedirects(response, reverse("dashboard"))
        profile = Profile.objects.get(user__username="newgrad")
        self.assertEqual((profile.home_school, profile.avatar), ("law", "law"))

    def test_signup_offers_all_six_schools(self):
        response = self.client.get(reverse("signup"))
        for name in ["SOM", "Medicine", "Art", "Law", "Environment", "Drama"]:
            self.assertContains(response, name)

    def test_signup_shows_the_six_school_bulldogs(self):
        response = self.client.get(reverse("signup"))
        for slug, label, _, outfit in AVATARS:
            self.assertContains(response, f'data-skin="{slug}"')
            self.assertContains(response, label)
            self.assertContains(response, outfit.replace("'", "&#x27;"))
        self.assertContains(response, "js/campus/skin_picker.js")

    def test_old_emoji_avatars_are_no_longer_accepted(self):
        user = User.objects.create_user(username="oldgrad", password="A-strong-test-password-42")
        Profile.objects.create(user=user, home_school="som", avatar="som")
        self.client.force_login(user)
        response = self.client.post(reverse("edit_profile"), {"home_school": "art", "avatar": "owl"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Profile.objects.get(user=user).avatar, "som")

    def test_dashboard_board_gets_the_players_skin(self):
        user = User.objects.create_user(username="skinned", password="A-strong-test-password-42")
        Profile.objects.create(user=user, home_school="som", avatar="environment")
        self.client.force_login(user)
        response = self.client.get(reverse("dashboard"))
        self.assertEqual(response.context["board"]["skin"], "environment")

    def test_migration_gives_old_avatars_their_home_school_bulldog(self):
        migration = importlib.import_module("core.migrations.0008_school_bulldog_skins")
        old = User.objects.create_user(username="owlfan", password="A-strong-test-password-42")
        new = User.objects.create_user(username="lawdog", password="A-strong-test-password-42")
        Profile.objects.create(user=old, home_school="medicine", avatar="owl")
        Profile.objects.create(user=new, home_school="som", avatar="law")
        migration.dress_existing_players(django_apps, None)
        self.assertEqual(Profile.objects.get(user=old).avatar, "medicine")
        self.assertEqual(Profile.objects.get(user=new).avatar, "law")

    def test_signup_requires_school_and_rejects_unknown_avatar(self):
        response = self.client.post(
            reverse("signup"),
            {
                "username": "badgrad",
                "password1": "Another-strong-test-password-42",
                "password2": "Another-strong-test-password-42",
                "avatar": "dragon",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(username="badgrad").exists())
        self.assertFalse(Profile.objects.exists())

    def test_dashboard_shows_profile(self):
        user = User.objects.create_user(username="gradstudent", password="A-strong-test-password-42")
        Profile.objects.create(user=user, home_school="drama", avatar="drama")
        self.client.force_login(user)
        response = self.client.get(reverse("dashboard"))
        self.assertContains(response, "Drama")
        self.assertContains(response, "Drama bulldog")
        self.assertContains(response, "🎭")

    def test_user_without_profile_is_prompted_and_can_create_one(self):
        user = User.objects.create_user(username="grader-one", password="A-strong-test-password-42")
        self.client.force_login(user)
        self.assertContains(self.client.get(reverse("dashboard")), reverse("edit_profile"))

        response = self.client.post(reverse("edit_profile"), {"home_school": "art", "avatar": "art"})
        self.assertRedirects(response, reverse("dashboard"))
        self.assertEqual(user.profile.home_school, "art")

    def test_player_can_change_profile_later(self):
        user = User.objects.create_user(username="gradstudent", password="A-strong-test-password-42")
        Profile.objects.create(user=user, home_school="som", avatar="medicine")
        self.client.force_login(user)

        response = self.client.post(reverse("edit_profile"), {"home_school": "medicine", "avatar": "environment"})
        self.assertRedirects(response, reverse("dashboard"))
        user.profile.refresh_from_db()
        self.assertEqual((user.profile.home_school, user.profile.avatar), ("medicine", "environment"))
        self.assertEqual(Profile.objects.filter(user=user).count(), 1)

    def test_profile_page_requires_login(self):
        response = self.client.get(reverse("edit_profile"))
        self.assertRedirects(response, f"{reverse('login')}?next={reverse('edit_profile')}")


class CampusMapTests(TestCase):
    """Story #13: campus map hub."""

    def setUp(self):
        self.user = User.objects.create_user(username="gradstudent", password="A-strong-test-password-42")
        Profile.objects.create(user=self.user, home_school="law", avatar="law")
        self.client.force_login(self.user)

    def test_dashboard_shows_a_tile_for_each_school_and_gryphons(self):
        response = self.client.get(reverse("dashboard"))
        for slug, name in LOCATIONS:
            self.assertContains(response, f'href="{reverse("play_school", args=[slug])}" data-spot="{slug}"')
            self.assertContains(response, f'<span class="stop-name">{name}</span>', html=True)
        self.assertContains(response, 'data-spot="', count=8)
        self.assertContains(response, 'data-spot="dean"')

    def test_board_data_lists_places_and_start(self):
        response = self.client.get(reverse("dashboard"))
        board = response.context["board"]
        self.assertEqual(set(board["places"]), {slug for slug, _ in LOCATIONS})
        self.assertEqual(board["start"], "law")
        self.assertTrue(board["places"]["law"]["isHome"])
        self.assertEqual(board["places"]["law"]["playUrl"], reverse("play_school", args=["law"]))
        self.assertContains(response, 'id="board-data"')

    def test_board_data_start_is_dean_without_profile(self):
        Profile.objects.filter(user=self.user).delete()
        self.assertEqual(self.client.get(reverse("dashboard")).context["board"]["start"], "dean")

    def test_fallback_map_and_links_render_without_js(self):
        response = self.client.get(reverse("dashboard"))
        self.assertContains(response, 'class="nh-map"')
        self.assertContains(response, 'data-spot="', count=8)
        self.assertContains(response, 'id="dean"')
        self.assertContains(response, f'action="{reverse("advisor_tip")}"')
        self.assertContains(response, "js/vendor/three.module.min.js")
        self.assertContains(response, "js/campus/board.js")

    def test_tiles_show_credits_per_school_for_this_user_only(self):
        GameScore.objects.create(user=self.user, school="law", score=3)
        GameScore.objects.create(user=self.user, school="law", score=4)
        other = User.objects.create_user(username="other", password="A-strong-test-password-42")
        GameScore.objects.create(user=other, school="law", score=50)

        tiles = {t["slug"]: t for t in self.client.get(reverse("dashboard")).context["tiles"]}
        self.assertEqual(tiles["law"]["credits"], 7)
        self.assertEqual(tiles["art"]["credits"], 0)
        self.assertTrue(tiles["law"]["is_home"])

    def test_school_pages_are_placeholders_and_unknown_school_404s(self):
        with patch.dict(MINIGAMES):
            del MINIGAMES["art"]
            response = self.client.get(reverse("play_school", args=["art"]))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Art")
        self.assertEqual(self.client.get("/play/not-a-school/").status_code, 404)

    def test_map_has_mobile_viewport_and_responsive_grid(self):
        response = self.client.get(reverse("dashboard"))
        self.assertContains(response, 'name="viewport"')


class AdvisorTipTests(TestCase):
    """The AI Dean. OpenRouter is always mocked; no test makes a network call."""

    def setUp(self):
        self.user = User.objects.create_user(username="advisee", password="A-strong-test-password-42")
        Profile.objects.create(user=self.user, home_school="law", avatar="law")
        GameScore.objects.create(user=self.user, school="law", score=7)
        self.client.force_login(self.user)

    def test_tip_requires_login_and_post(self):
        self.client.logout()
        response = self.client.post(reverse("advisor_tip"))
        self.assertRedirects(response, f"{reverse('login')}?next={reverse('advisor_tip')}")
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(reverse("advisor_tip")).status_code, 405)

    @override_settings(OPENROUTER_API_KEY="test-key", OPENROUTER_MODEL="test/model")
    @patch("core.ai.request_completion", return_value="Head to Drama next, you have no credits there yet!")
    def test_tip_is_saved_and_shown_on_dashboard(self, mock_completion):
        response = self.client.post(reverse("advisor_tip"), follow=True)

        self.assertContains(response, "Head to Drama next")
        tip = AdvisorTip.objects.get(user=self.user)
        self.assertEqual(tip.model_name, "test/model")
        # The prompt describes this player's profile and credits.
        prompt = mock_completion.call_args.args[0][-1]["content"]
        self.assertIn("Law", prompt)
        self.assertIn("Law bulldog", prompt)
        self.assertIn("Law: 7", prompt)

    @patch("core.ai.request_completion", side_effect=AdvisorUnavailable("boom"))
    def test_llm_failure_shows_friendly_message_and_saves_nothing(self, _mock):
        with self.assertLogs("core.ai", level="WARNING"):
            response = self.client.post(reverse("advisor_tip"), follow=True)
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "out of the office")
        self.assertFalse(AdvisorTip.objects.exists())

    @override_settings(ADVISOR_DAILY_LIMIT=2)
    @patch("core.ai.request_completion", return_value="A tip.")
    def test_daily_limit_stops_further_llm_calls(self, mock_completion):
        for _ in range(3):
            response = self.client.post(reverse("advisor_tip"), follow=True)
        self.assertEqual(mock_completion.call_count, 2)
        self.assertEqual(AdvisorTip.objects.filter(user=self.user).count(), 2)
        self.assertContains(response, "all of today")
        self.assertContains(response, "0 tips left today")

    @override_settings(ADVISOR_DAILY_LIMIT=2)
    @patch("core.ai.request_completion", return_value="A tip.")
    def test_json_tip_returns_text_and_count(self, _mock):
        response = self.client.post(reverse("advisor_tip"), HTTP_ACCEPT="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"tip": "A tip.", "tipsLeft": 1})

    @override_settings(ADVISOR_DAILY_LIMIT=1)
    @patch("core.ai.request_completion", return_value="A tip.")
    def test_json_limit_returns_429_with_message(self, mock_completion):
        AdvisorTip.objects.create(user=self.user, text="Earlier tip.", model_name="test/model")
        response = self.client.post(reverse("advisor_tip"), HTTP_ACCEPT="application/json")
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.json()["tipsLeft"], 0)
        self.assertIn("all of today's tips", response.json()["error"])
        mock_completion.assert_not_called()

    @patch("core.ai.request_completion", side_effect=AdvisorUnavailable("boom"))
    def test_json_outage_returns_503_with_message(self, _mock):
        with self.assertLogs("core.ai", level="WARNING"):
            response = self.client.post(reverse("advisor_tip"), HTTP_ACCEPT="application/json")
        self.assertEqual(response.status_code, 503)
        self.assertIn("out of the office", response.json()["error"])
        self.assertFalse(AdvisorTip.objects.exists())

    def card_html(self, response):
        html = response.content.decode()
        start = html.index('id="dean"')
        return html[start:html.index("</section>", start)]

    @override_settings(ADVISOR_DAILY_LIMIT=1)
    def test_form_post_limit_message_shows_inside_the_dean_card(self):
        AdvisorTip.objects.create(user=self.user, text="Earlier tip.", model_name="test/model")
        response = self.client.post(reverse("advisor_tip"), follow=True)
        self.assertIn("all of today", self.card_html(response))

    @patch("core.ai.request_completion", side_effect=AdvisorUnavailable("boom"))
    def test_form_post_outage_message_shows_inside_the_dean_card(self, _mock):
        with self.assertLogs("core.ai", level="WARNING"):
            response = self.client.post(reverse("advisor_tip"), follow=True)
        self.assertIn("out of the office", self.card_html(response))

    @patch("core.ai.request_completion", return_value="A tip.")
    def test_form_post_returns_to_the_dean_card(self, _mock):
        response = self.client.post(reverse("advisor_tip"))
        self.assertEqual(response["Location"], reverse("dashboard") + "#dean")

    def test_tips_older_than_a_day_do_not_count_toward_the_limit(self):
        old = AdvisorTip.objects.create(user=self.user, text="old", model_name="m")
        AdvisorTip.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=2))
        response = self.client.get(reverse("dashboard"))
        self.assertContains(response, "5 tips left today")


class OpenRouterClientTests(TestCase):
    """The HTTP layer, with urllib's urlopen mocked."""

    def _fake_response(self, payload):
        response = MagicMock()
        response.__enter__.return_value = io.BytesIO(json.dumps(payload).encode())
        return response

    @override_settings(OPENROUTER_API_KEY="")
    @patch("core.ai.urllib.request.urlopen")
    def test_missing_key_never_calls_the_network(self, mock_urlopen):
        with self.assertRaises(AdvisorUnavailable):
            ai.request_completion([{"role": "user", "content": "hi"}])
        mock_urlopen.assert_not_called()

    @override_settings(OPENROUTER_API_KEY="test-key", OPENROUTER_MODEL="test/model")
    @patch("core.ai.urllib.request.urlopen")
    def test_sends_key_and_model_server_side_and_returns_text(self, mock_urlopen):
        mock_urlopen.return_value = self._fake_response({"choices": [{"message": {"content": "  Go to SOM.  "}}]})

        text = ai.request_completion([{"role": "user", "content": "hi"}])

        self.assertEqual(text, "Go to SOM.")
        request = mock_urlopen.call_args.args[0]
        self.assertEqual(request.full_url, ai.OPENROUTER_URL)
        self.assertEqual(request.get_header("Authorization"), "Bearer test-key")
        self.assertEqual(json.loads(request.data)["model"], "test/model")
        self.assertIn("timeout", mock_urlopen.call_args.kwargs)

    @override_settings(OPENROUTER_API_KEY="test-key")
    @patch("core.ai.urllib.request.urlopen")
    def test_network_errors_and_bad_payloads_raise_advisor_unavailable(self, mock_urlopen):
        for failure in [
            urllib.error.URLError("down"),
            TimeoutError(),
            self._fake_response({"error": "no choices"}),
            self._fake_response({"choices": [{"message": {"content": ""}}]}),
        ]:
            if isinstance(failure, BaseException):
                mock_urlopen.side_effect, mock_urlopen.return_value = failure, None
            else:
                mock_urlopen.side_effect, mock_urlopen.return_value = None, failure
            with self.assertRaises(AdvisorUnavailable):
                ai.request_completion([{"role": "user", "content": "hi"}])

    @override_settings(OPENROUTER_API_KEY="test-key")
    @patch("core.ai.urllib.request.urlopen")
    def test_long_replies_are_truncated(self, mock_urlopen):
        mock_urlopen.return_value = self._fake_response({"choices": [{"message": {"content": "x" * 2000}}]})
        self.assertEqual(len(ai.request_completion([])), ai.MAX_TIP_CHARS)


class LawMinigameTests(TestCase):
    """Story #14: the Law School "Library Stack" minigame and its score endpoint."""

    def setUp(self):
        self.user = User.objects.create_user(username="stacker", password="A-strong-test-password-42")
        self.client.force_login(self.user)
        self.url = reverse("submit_score", args=["law"])

    def post_score(self, payload, raw=False):
        body = payload if raw else json.dumps(payload)
        return self.client.post(self.url, body, content_type="application/json")

    def test_law_page_serves_the_game_and_other_schools_stay_placeholders(self):
        response = self.client.get(reverse("play_school", args=["law"]))
        self.assertContains(response, "Library Stack")
        self.assertContains(response, 'id="law-stack"')
        self.assertContains(response, "js/law_stack.js")
        self.assertContains(response, self.url)

        with patch.dict(MINIGAMES):
            del MINIGAMES["art"]                          # a school whose game isn't built
            response = self.client.get(reverse("play_school", args=["art"]))
        self.assertContains(response, "under construction")

    def test_valid_score_is_saved_with_user_school_and_time(self):
        response = self.post_score({"score": 12})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(), {"saved": True, "score": 12, "school_credits": 12, "passed": False, "graduated": False}
        )

        saved = GameScore.objects.get(user=self.user)
        self.assertEqual((saved.school, saved.score), ("law", 12))
        self.assertIsNotNone(saved.created_at)

        self.assertEqual(self.post_score({"score": 5}).json()["school_credits"], 17)

    def test_scores_outside_the_valid_range_are_rejected(self):
        max_score = MINIGAMES["law"]["max_score"]
        self.assertEqual(self.post_score({"score": max_score}).status_code, 200)
        self.assertEqual(self.post_score({"score": 0}).status_code, 200)
        GameScore.objects.all().delete()

        with self.assertLogs("core.views", level="WARNING"):
            for bad in [-1, max_score + 1, 10_000, 3.5, "12", True, None]:
                response = self.post_score({"score": bad})
                self.assertEqual(response.status_code, 400, bad)
                self.assertIn("error", response.json())
        self.assertFalse(GameScore.objects.exists())

    def test_malformed_requests_are_rejected(self):
        for body in ["not json", "{}", "[]", ""]:
            self.assertEqual(self.post_score(body, raw=True).status_code, 400, body)
        self.assertFalse(GameScore.objects.exists())

    def test_score_endpoint_requires_login_post_and_a_real_game(self):
        self.assertEqual(self.client.get(self.url).status_code, 405)
        self.assertEqual(
            self.client.post(reverse("submit_score", args=["not-a-school"]), '{"score": 1}', content_type="application/json").status_code,
            404,
        )
        self.client.logout()
        response = self.post_score({"score": 3})
        self.assertEqual(response.status_code, 302)
        self.assertFalse(GameScore.objects.exists())

    def test_score_endpoint_enforces_csrf(self):
        client = self.client_class(enforce_csrf_checks=True)
        client.force_login(self.user)
        response = client.post(self.url, '{"score": 3}', content_type="application/json")
        self.assertEqual(response.status_code, 403)

    def test_saved_score_shows_on_the_campus_map(self):
        self.post_score({"score": 9})
        response = self.client.get(reverse("dashboard"))
        tiles = {t["slug"]: t for t in response.context["tiles"]}
        self.assertEqual(tiles["law"]["credits"], 9)
        self.assertTrue(tiles["law"]["has_game"])
        self.assertContains(response, "9 credits")


class NewHavenMapTests(TestCase):
    def test_map_has_a_pin_for_each_school(self):
        user = User.objects.create_user(username="mapper", password="A-strong-test-password-42")
        self.client.force_login(user)
        response = self.client.get(reverse("dashboard"))
        self.assertContains(response, 'class="nh-map"')
        self.assertContains(response, 'class="map-pin', count=len(LOCATIONS))
        self.assertContains(response, "New Haven")


class MoreMinigamesTests(TestCase):
    """Stories #21-#24, #32, #33: SOMchella, Sugarbush, Gryphon's, Suture Lab, Quick Change, Spot the Forgery."""

    GAMES = {
        "som": ("SOMchella", "js/games/somchella.js"),
        "environment": ("Sugarbush", "js/games/sugarbush.js"),
        "gryphons": ("Last Call at Gryphon", "js/games/gryphons.js"),
        "medicine": ("Suture Lab", "js/games/suture.js"),
        "drama": ("Quick Change", "js/games/quick_change.js"),
        "art": ("Spot the Forgery", "js/games/spot_forgery.js"),
    }

    def setUp(self):
        self.user = User.objects.create_user(username="player", password="A-strong-test-password-42")
        Profile.objects.create(user=self.user, home_school="som", avatar="drama")
        self.client.force_login(self.user)

    def test_each_game_page_loads_its_script_and_score_url(self):
        for slug, (title, script) in self.GAMES.items():
            response = self.client.get(reverse("play_school", args=[slug]))
            self.assertContains(response, title)
            self.assertContains(response, "js/minigame.js")
            self.assertContains(response, script)
            self.assertContains(response, reverse("submit_score", args=[slug]))
            self.assertContains(response, MINIGAMES[slug]["credits_label"])

    def test_each_game_saves_scores_in_range_and_rejects_the_rest(self):
        for slug in self.GAMES:
            url = reverse("submit_score", args=[slug])
            top = MINIGAMES[slug]["max_score"]
            ok = self.client.post(url, json.dumps({"score": top}), content_type="application/json")
            self.assertEqual(ok.status_code, 200, slug)
            self.assertEqual(ok.json()["school_credits"], top)
            with self.assertLogs("core.views", level="WARNING"):
                too_high = self.client.post(url, json.dumps({"score": top + 1}), content_type="application/json")
            self.assertEqual(too_high.status_code, 400, slug)
            self.assertEqual(GameScore.objects.filter(user=self.user, school=slug).count(), 1)

    def test_every_game_page_uses_the_shared_art_kit_and_dean_dan(self):
        for slug in MINIGAMES:
            response = self.client.get(reverse("play_school", args=[slug]))
            self.assertContains(response, "js/games/art.js", msg_prefix=slug)
            self.assertContains(response, 'data-result="dean"', msg_prefix=slug)
            self.assertContains(response, f'data-pass-score="{MINIGAMES[slug].get("pass_score", 0)}"', msg_prefix=slug)

    def test_sugarbush_explains_five_lives_and_tapping_a_side(self):
        response = self.client.get(reverse("play_school", args=["environment"]))
        self.assertContains(response, "five lives")
        self.assertContains(response, "Tap the left or right side")

    def test_every_location_has_a_game(self):
        self.assertEqual({slug for slug, _ in LOCATIONS}, set(MINIGAMES))
        for slug, _ in LOCATIONS:
            self.assertNotContains(self.client.get(reverse("play_school", args=[slug])), "under construction")

    def test_drama_credits_show_on_the_map_after_playing(self):
        url = reverse("submit_score", args=["drama"])
        self.client.post(url, json.dumps({"score": 40}), content_type="application/json")
        self.client.post(url, json.dumps({"score": 25}), content_type="application/json")
        tiles = {t["slug"]: t for t in self.client.get(reverse("dashboard")).context["tiles"]}
        self.assertEqual(tiles["drama"]["credits"], 65)
        self.assertTrue(tiles["drama"]["has_game"])

    def test_art_credits_show_on_the_map_after_playing(self):
        url = reverse("submit_score", args=["art"])
        self.client.post(url, json.dumps({"score": 33}), content_type="application/json")
        tiles = {t["slug"]: t for t in self.client.get(reverse("dashboard")).context["tiles"]}
        self.assertEqual(tiles["art"]["credits"], 33)
        self.assertTrue(tiles["art"]["has_game"])

    def test_gryphons_is_on_the_map_with_social_credits_but_is_not_a_home_school(self):
        GameScore.objects.create(user=self.user, school="gryphons", score=12)
        response = self.client.get(reverse("dashboard"))
        tiles = {t["slug"]: t for t in response.context["tiles"]}
        self.assertEqual(tiles["gryphons"]["credits"], 12)
        self.assertTrue(tiles["gryphons"]["is_social"])
        self.assertContains(response, "12 social credits")

        signup = self.client.get(reverse("signup"))
        self.assertNotContains(signup, 'value="gryphons"')
        response = self.client.post(reverse("edit_profile"), {"home_school": "gryphons", "avatar": "drama"})
        self.assertEqual(response.status_code, 200)            # form error, not saved
        self.assertEqual(Profile.objects.get(user=self.user).home_school, "som")

    @patch("core.ai.request_completion", return_value="Try Gryphon's.")
    def test_advisor_prompt_includes_social_credits(self, mock_completion):
        GameScore.objects.create(user=self.user, school="gryphons", score=4)
        self.client.post(reverse("advisor_tip"))
        prompt = mock_completion.call_args.args[0][-1]["content"]
        self.assertIn("Gryphon's Pub: 4", prompt)


class DeanUsesResultsTests(TestCase):
    """Story #25: the Dean's prompt includes my best and most recent score at each game."""

    def setUp(self):
        self.user = User.objects.create_user(username="advisee", password="A-strong-test-password-42")
        Profile.objects.create(user=self.user, home_school="law", avatar="law")
        self.client.force_login(self.user)

    @patch("core.ai.request_completion", return_value="Nice Library Stack run!")
    def test_prompt_has_best_and_latest_scores_and_pass_marks(self, mock_completion):
        GameScore.objects.create(user=self.user, school="law", score=25)
        GameScore.objects.create(user=self.user, school="law", score=9)
        GameScore.objects.create(user=self.user, school="drama", score=12)
        self.client.post(reverse("advisor_tip"))

        system, user_prompt = (m["content"] for m in mock_completion.call_args.args[0])
        self.assertIn("mention one specific result", system)
        self.assertIn("Library Stack (Law): best 25, most recent 9, pass mark 20 (passed)", user_prompt)
        drama_bar = MINIGAMES["drama"]["pass_score"]
        self.assertIn(f"Quick Change (Drama): best 12, most recent 12, pass mark {drama_bar} (not passed yet)", user_prompt)
        self.assertIn("Not played yet: SOMchella (SOM)", user_prompt)

    @patch("core.ai.request_completion", return_value="Start anywhere!")
    def test_prompt_works_with_no_scores(self, mock_completion):
        response = self.client.post(reverse("advisor_tip"), follow=True)
        self.assertContains(response, "Start anywhere!")
        self.assertIn("Minigame results: none yet.", mock_completion.call_args.args[0][-1]["content"])


class GraduationTests(TestCase):
    """Story #34: passing scores, graduating, and the AI diploma citation (OpenRouter always mocked)."""

    def setUp(self):
        self.user = User.objects.create_user(username="grad", password="A-strong-test-password-42")
        Profile.objects.create(user=self.user, home_school="drama", avatar="drama")
        self.client.force_login(self.user)

    def pass_schools(self, slugs):
        for slug in slugs:
            GameScore.objects.create(user=self.user, school=slug, score=MINIGAMES[slug]["pass_score"])

    def post_score(self, slug, score):
        url = reverse("submit_score", args=[slug])
        return self.client.post(url, json.dumps({"score": score}), content_type="application/json")

    def test_each_school_has_its_own_passing_score_and_gryphons_has_none(self):
        for slug in SCHOOL_SLUGS:
            self.assertLess(0, MINIGAMES[slug]["pass_score"])
            self.assertLess(MINIGAMES[slug]["pass_score"], MINIGAMES[slug]["max_score"])
        self.assertNotIn("pass_score", MINIGAMES["gryphons"])

    def test_passing_is_judged_on_the_best_single_round(self):
        bar = MINIGAMES["law"]["pass_score"]
        self.assertFalse(self.post_score("law", bar - 1).json()["passed"])
        self.assertFalse(self.post_score("law", 1).json()["passed"])   # credits add up, but no round passed
        self.assertTrue(self.post_score("law", bar).json()["passed"])

    def test_results_have_total_best_and_latest(self):
        for score in [5, 30, 12]:
            GameScore.objects.create(user=self.user, school="som", score=score)
        self.assertEqual(results_by_place(self.user)["som"], {"total": 47, "best": 30, "latest": 12})

    def test_map_shows_passed_schools_and_how_many_are_left(self):
        self.pass_schools(["law", "som"])
        response = self.client.get(reverse("dashboard"))
        self.assertContains(response, "<strong>2 of 6</strong> schools passed")
        tiles = {t["slug"]: t for t in response.context["tiles"]}
        self.assertTrue(tiles["law"]["is_passed"])
        self.assertFalse(tiles["art"]["is_passed"])
        self.assertContains(response, "map-pin is-passed", count=2)
        self.assertContains(response, "board-stop is-passed", count=2)
        self.assertNotContains(response, reverse("graduation"))

    def test_graduation_page_is_not_available_before_passing_all_six(self):
        self.pass_schools(SCHOOL_SLUGS[:-1])
        response = self.client.get(reverse("graduation"), follow=True)
        self.assertRedirects(response, reverse("dashboard"))
        self.assertContains(response, "Pass 1 more school to graduate")
        self.assertFalse(Graduation.objects.exists())

    def test_graduation_requires_login(self):
        self.client.logout()
        response = self.client.get(reverse("graduation"))
        self.assertRedirects(response, f"{reverse('login')}?next={reverse('graduation')}")

    @patch("core.ai.request_completion", return_value="Behold a legend of Library Stack.")
    def test_final_pass_graduates_and_saves_date_and_total_credits(self, _mock):
        self.pass_schools(SCHOOL_SLUGS[:-1])
        last = SCHOOL_SLUGS[-1]
        response = self.post_score(last, MINIGAMES[last]["pass_score"])
        self.assertTrue(response.json()["graduated"])
        graduation = Graduation.objects.get(user=self.user)
        expected = sum(MINIGAMES[slug]["pass_score"] for slug in SCHOOL_SLUGS)
        self.assertEqual(graduation.total_credits, expected)
        self.assertIsNotNone(graduation.graduated_at)

        # Playing on keeps the total current but not the graduation date.
        first_date = graduation.graduated_at
        self.post_score("gryphons", 10)
        graduation.refresh_from_db()
        self.assertEqual(graduation.total_credits, expected + 10)
        self.assertEqual(graduation.graduated_at, first_date)

        dashboard = self.client.get(reverse("dashboard"))
        self.assertContains(dashboard, reverse("graduation"))

    @patch("core.ai.request_completion", return_value="Behold a legend of Library Stack.")
    def test_graduating_from_the_map_starts_the_ceremony(self, _mock):
        self.pass_schools(SCHOOL_SLUGS)
        dashboard = self.client.get(reverse("dashboard"))
        self.assertContains(dashboard, f'href="{reverse("graduation")}?ceremony=1"')
        response = self.client.get(reverse("graduation") + "?ceremony=1")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["ceremony"], {"skin": "drama", "name": "grad", "school": "Drama"})
        self.assertContains(response, 'id="ceremony-data"')
        self.assertContains(response, "js/campus/ceremony.js")
        self.assertContains(response, 'class="ceremony" hidden')

    @override_settings(OPENROUTER_API_KEY="test-key", OPENROUTER_MODEL="test/model")
    @patch("core.ai.request_completion", return_value="Behold a legend of Library Stack.")
    def test_diploma_shows_details_and_the_citation_is_generated_once(self, mock_completion):
        self.pass_schools(SCHOOL_SLUGS)
        for _ in range(2):
            response = self.client.get(reverse("graduation"))
        self.assertEqual(mock_completion.call_count, 1)
        graduation = Graduation.objects.get(user=self.user)
        self.assertEqual(graduation.citation, "Behold a legend of Library Stack.")
        self.assertEqual(graduation.citation_model, "test/model")
        for text in ["grad", "🎭", "Drama", "Behold a legend of Library Stack.", "Spot the Forgery", "Doctor of Partying"]:
            self.assertContains(response, text)
        prompt = mock_completion.call_args.args[0][-1]["content"]
        self.assertIn("The graduate is grad.", prompt)
        self.assertIn("Library Stack (Law): best 20", prompt)

    def test_llm_failure_shows_fallback_logs_and_retries_later(self):
        self.pass_schools(SCHOOL_SLUGS)
        with patch("core.ai.request_completion", side_effect=AdvisorUnavailable("boom")) as mock_completion:
            with self.assertLogs("core.ai", level="WARNING"):
                response = self.client.get(reverse("graduation"))
            self.assertContains(response, ai.FALLBACK_CITATION)
            self.client.get(reverse("graduation"))          # within the hour: no new LLM call
            self.assertEqual(mock_completion.call_count, 1)
        self.assertEqual(Graduation.objects.get().citation, "")

        Graduation.objects.update(citation_attempted_at=timezone.now() - timedelta(hours=2))
        with patch("core.ai.request_completion", return_value="Finally, a citation.") as mock_completion:
            response = self.client.get(reverse("graduation"))
        self.assertContains(response, "Finally, a citation.")
        self.assertEqual(Graduation.objects.get().citation, "Finally, a citation.")

    @override_settings(OPENROUTER_API_KEY="")
    @patch("core.ai.urllib.request.urlopen")
    def test_missing_key_shows_fallback_without_a_network_call(self, mock_urlopen):
        self.pass_schools(SCHOOL_SLUGS)
        with self.assertLogs("core.ai", level="WARNING"):
            response = self.client.get(reverse("graduation"))
        self.assertContains(response, ai.FALLBACK_CITATION)
        mock_urlopen.assert_not_called()


class LeaderboardTests(TestCase):
    """Story #35: graduation ranking and per-game top 10s, without one query per player."""

    def setUp(self):
        self.me = User.objects.create_user(username="me", email="me@example.com", password="A-strong-test-password-42")
        Profile.objects.create(user=self.me, home_school="law", avatar="law")
        self.client.force_login(self.me)

    def player(self, name, avatar="drama"):
        user = User.objects.create_user(username=name, email=f"{name}@example.com")
        Profile.objects.create(user=user, home_school="som", avatar=avatar)
        return user

    def graduate(self, user, credits, days_ago):
        grad = Graduation.objects.create(user=user, total_credits=credits)
        Graduation.objects.filter(pk=grad.pk).update(graduated_at=timezone.now() - timedelta(days=days_ago))

    def test_requires_login_and_is_linked_from_the_dashboard(self):
        self.assertContains(self.client.get(reverse("dashboard")), reverse("leaderboard"))
        self.client.logout()
        self.assertEqual(self.client.get(reverse("leaderboard")).status_code, 302)

    def test_graduates_rank_by_credits_then_earliest_graduation(self):
        early, late, top = self.player("early"), self.player("late"), self.player("top")
        self.graduate(late, 500, days_ago=1)
        self.graduate(early, 500, days_ago=3)      # same credits, graduated first: ranks higher
        self.graduate(top, 900, days_ago=0)
        graduates = self.client.get(reverse("leaderboard")).context["graduates"]
        self.assertEqual([g["username"] for g in graduates], ["top", "early", "late"])
        self.assertEqual([g["position"] for g in graduates], [1, 2, 3])

    def test_game_boards_use_each_players_best_round_and_ties_share_a_rank(self):
        ana, bo, cy = self.player("ana"), self.player("bo"), self.player("cy")
        for user, scores in [(ana, [10, 40]), (bo, [40]), (cy, [55, 5]), (self.me, [12])]:
            for score in scores:
                GameScore.objects.create(user=user, school="drama", score=score)
        response = self.client.get(reverse("leaderboard"))
        drama = next(b for b in response.context["boards"] if b["slug"] == "drama")
        self.assertEqual(
            [(r["rank"], r["username"], r["best"]) for r in drama["rows"]],
            [(1, "cy", 55), (2, "ana", 40), (2, "bo", 40), (4, "me", 12)],
        )
        art = next(b for b in response.context["boards"] if b["slug"] == "art")
        self.assertEqual(art["rows"], [])
        self.assertContains(response, "No scores yet")

    def test_each_board_shows_only_the_top_ten(self):
        for i in range(12):
            GameScore.objects.create(user=self.player(f"p{i:02d}"), school="law", score=i)
        law = next(b for b in self.client.get(reverse("leaderboard")).context["boards"] if b["slug"] == "law")
        self.assertEqual(len(law["rows"]), 10)
        self.assertEqual(law["rows"][0]["best"], 11)

    def test_my_rows_are_highlighted_and_no_emails_are_shown(self):
        GameScore.objects.create(user=self.me, school="som", score=30)
        self.graduate(self.me, 300, days_ago=0)
        response = self.client.get(reverse("leaderboard"))
        self.assertContains(response, 'class="is-me"', count=2)
        self.assertContains(response, "⚖️")
        self.assertNotContains(response, "@example.com")

    def test_query_count_does_not_grow_with_the_number_of_players(self):
        def add_players(prefix, count):
            for i in range(count):
                user = self.player(f"{prefix}{i}")
                self.graduate(user, 100 + i, days_ago=i)
                for slug in ["law", "som", "drama"]:
                    GameScore.objects.create(user=user, school=slug, score=i + 1)

        add_players("a", 3)
        with self.assertNumQueries(5) as few:      # session, user, my profile (nav), graduates, game boards
            self.client.get(reverse("leaderboard"))
        add_players("b", 20)
        with self.assertNumQueries(len(few.captured_queries)):
            self.client.get(reverse("leaderboard"))

    def test_ties_at_the_tenth_place_cutoff_break_by_username(self):
        GameScore.objects.create(user=self.player("zed"), school="law", score=90)
        for name in ["p11", "p03", "p07", "p01", "p09", "p05", "p10", "p02", "p08", "p04", "p06"]:
            GameScore.objects.create(user=self.player(name), school="law", score=50)
        law = next(b for b in self.client.get(reverse("leaderboard")).context["boards"] if b["slug"] == "law")
        self.assertEqual([r["username"] for r in law["rows"]], ["zed"] + [f"p{i:02d}" for i in range(1, 10)])
        self.assertEqual([r["rank"] for r in law["rows"]], [1] + [2] * 9)

    def test_boards_match_a_plain_python_ranking(self):
        # Story #45: the rank-first SQL must give exactly what ranking in Python would.
        import random

        rng = random.Random(45)
        players = [self.player(f"u{i:02d}") for i in range(25)]
        for user in players:
            for slug in ["law", "som", "drama"]:
                for _ in range(rng.randint(0, 3)):
                    GameScore.objects.create(user=user, school=slug, score=rng.randint(0, 12))  # many ties
        boards = {b["slug"]: b["rows"] for b in self.client.get(reverse("leaderboard")).context["boards"]}
        for slug in ["law", "som", "drama"]:
            best = {}
            for score in GameScore.objects.filter(school=slug).select_related("user"):
                best[score.user.username] = max(best.get(score.user.username, 0), score.score)
            ordered = sorted(best.items(), key=lambda item: (-item[1], item[0]))[:10]
            expected = [(1 + sum(b > score for b in best.values()), name, score) for name, score in ordered]
            self.assertEqual([(r["rank"], r["username"], r["best"]) for r in boards[slug]], expected, slug)


class BenchmarkLeaderboardCommandTests(TestCase):
    def test_times_both_boards_and_leaves_no_data_behind(self):
        before = (User.objects.count(), GameScore.objects.count(), Graduation.objects.count())
        output = StringIO()
        call_command("benchmark_leaderboard", players=40, rounds=3, repeat=1, stdout=output)
        self.assertIn("top_scores_by_game: median", output.getvalue())
        self.assertIn("Rolled back", output.getvalue())
        self.assertEqual((User.objects.count(), GameScore.objects.count(), Graduation.objects.count()), before)

class HealthCheckTests(TestCase):
    def test_healthy_returns_ok_without_login(self):
        response = self.client.get("/healthz")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok", "database": "ok"})
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_answers_even_for_an_unknown_host(self):
        # Render's checker may not send the public hostname; ALLOWED_HOSTS must not reject it.
        response = self.client.get("/healthz", HTTP_HOST="10.0.0.7:10000")
        self.assertEqual(response.status_code, 200)

    def test_database_down_returns_503_and_logs(self):
        with (
            patch("core.health.connection.cursor", side_effect=OperationalError("connection refused")),
            self.assertLogs("core.health", level="ERROR") as logs,
        ):
            response = self.client.get("/healthz")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "error", "database": "error"})
        self.assertNotIn("connection refused", response.content.decode())
        self.assertIn("database is unreachable", logs.output[0])


class SeedCommandTests(TestCase):
    def run_seed(self, env=None):
        output = StringIO()
        with patch.dict(os.environ, env or {}, clear=False):
            if env is None:
                os.environ.pop("GRADER_ACCOUNTS_JSON", None)
            call_command("seed", stdout=output)
        return output.getvalue()

    def test_creates_demo_players_scores_and_a_graduate(self):
        self.run_seed()
        names = [p["username"] for p in DEMO_PLAYERS]
        self.assertEqual(User.objects.filter(username__in=names).count(), len(names))
        self.assertEqual(Profile.objects.filter(user__username__in=names).count(), len(names))
        self.assertTrue(GameScore.objects.filter(user__username="demo-eli").exists())
        graduates = set(Graduation.objects.values_list("user__username", flat=True))
        self.assertIn("demo-ana", graduates)
        self.assertNotIn("demo-eli", graduates)
        for user in User.objects.filter(username__in=names):
            self.assertFalse(user.has_usable_password())
        for score in GameScore.objects.all():
            self.assertLessEqual(score.score, MINIGAMES[score.school]["max_score"])

    def test_running_twice_creates_no_duplicates(self):
        self.run_seed()
        counts = (User.objects.count(), Profile.objects.count(), GameScore.objects.count(), Graduation.objects.count())
        output = self.run_seed()
        self.assertEqual(
            (User.objects.count(), Profile.objects.count(), GameScore.objects.count(), Graduation.objects.count()),
            counts,
        )
        self.assertIn("Created 0 demo player(s)", output)

    def test_creates_graders_and_keeps_their_passwords(self):
        env = {"GRADER_ACCOUNTS_JSON": json.dumps([{"username": "grader-one", "password": "First-pass-123"}])}
        self.run_seed(env)
        env = {"GRADER_ACCOUNTS_JSON": json.dumps([{"username": "grader-one", "password": "Changed-pass-456"}])}
        self.run_seed(env)
        grader = User.objects.get(username="grader-one")
        self.assertTrue(grader.check_password("First-pass-123"))
        self.assertEqual(User.objects.filter(username="grader-one").count(), 1)

    def test_never_creates_ab_events(self):
        self.run_seed()
        self.assertEqual(ABEvent.objects.count(), 0)

    def test_demo_players_show_on_the_leaderboard(self):
        self.run_seed()
        viewer = User.objects.create_user(username="viewer", password="A-strong-test-password-42")
        self.client.force_login(viewer)
        response = self.client.get(reverse("leaderboard"))
        self.assertContains(response, "demo-ana")
        self.assertNotContains(response, "No graduates yet")


class BoardSpotTests(TestCase):
    """The campus board remembers where the player's bulldog last stood."""

    def setUp(self):
        self.user = User.objects.create_user(username="hopper", password="A-strong-test-password-42")
        Profile.objects.create(user=self.user, home_school="law", avatar="law")
        self.client.force_login(self.user)

    def post_spot(self, body):
        return self.client.post(reverse("board_spot"), body, content_type="application/json")

    def test_saves_a_valid_spot(self):
        response = self.post_spot('{"spot": "drama"}')
        self.assertEqual(response.status_code, 204)
        self.assertEqual(Profile.objects.get(user=self.user).board_spot, "drama")

    def test_dean_is_a_valid_spot(self):
        self.post_spot('{"spot": "dean"}')
        self.assertEqual(Profile.objects.get(user=self.user).board_spot, "dean")

    def test_rejects_unknown_spot(self):
        for body in ['{"spot": "route34"}', '{"spot": 3}', "not json", "{}"]:
            self.assertEqual(self.post_spot(body).status_code, 400, body)
        self.assertEqual(Profile.objects.get(user=self.user).board_spot, "")

    def test_requires_login_and_post(self):
        self.assertEqual(self.client.get(reverse("board_spot")).status_code, 405)
        self.client.logout()
        response = self.post_spot('{"spot": "law"}')
        self.assertRedirects(response, f"{reverse('login')}?next={reverse('board_spot')}")

    def test_spot_without_profile_is_ignored(self):
        Profile.objects.filter(user=self.user).delete()
        self.assertEqual(self.post_spot('{"spot": "law"}').status_code, 204)
        self.assertFalse(Profile.objects.exists())

    def test_start_spot_falls_back_when_saved_spot_is_unknown(self):
        profile = Profile.objects.get(user=self.user)
        self.assertEqual(start_spot(profile), "law")
        profile.board_spot = "old-place"
        self.assertEqual(start_spot(profile), "law")
        profile.board_spot = "gryphons"
        self.assertEqual(start_spot(profile), "gryphons")
        self.assertEqual(start_spot(None), "dean")


def _crash(message="boom"):
    """Raise and catch an exception so it has a real traceback through this file."""
    try:
        raise ValueError(message)
    except ValueError as exc:
        return exc


class ErrorTrackingTests(TestCase):
    def setUp(self):
        self.viewer = User.objects.create_user(username="ops", password="A-strong-test-password-42")
        self.viewer.user_permissions.add(
            Permission.objects.get(content_type__app_label="core", codename="view_errorevent")
        )
        # A client that returns the 500 page instead of re-raising, like a real browser sees.
        self.browser = Client(raise_request_exception=False)
        self.browser.force_login(self.viewer)

    def test_a_crash_in_a_view_is_recorded_and_the_user_gets_the_500_page(self):
        with self.assertLogs("django.request", level="ERROR"):
            response = self.browser.post(reverse("trigger_test_error"))
        self.assertEqual(response.status_code, 500)
        self.assertContains(response, "Something broke", status_code=500)
        event = ErrorEvent.objects.get()
        self.assertEqual(event.exception_type, "core.error_tracking.DeliberateTestError")
        self.assertEqual(event.location, "core/error_tracking.py in trigger_test_error")
        self.assertIn("triggered by ops", event.message)
        self.assertEqual((event.path, event.method, event.user), ("/errors/test/", "POST", self.viewer))
        self.assertIn("Traceback", event.traceback)
        self.assertEqual(event.count, 1)

    def test_the_same_bug_twice_is_one_row_with_count_two(self):
        record_exception(_crash("first"))
        record_exception(_crash("second"))
        event = ErrorEvent.objects.get()
        self.assertEqual(event.count, 2)
        self.assertEqual(event.message, "second")  # keeps the latest details
        self.assertEqual(event.location, "core/tests.py in _crash")

    def test_different_bugs_get_different_rows(self):
        record_exception(_crash())
        try:
            raise DeliberateTestError("other")
        except DeliberateTestError as exc:
            record_exception(exc)
        self.assertEqual(ErrorEvent.objects.count(), 2)

    def test_a_resolved_bug_reopens_when_it_happens_again(self):
        event = record_exception(_crash())
        self.browser.post(reverse("resolve_error", args=[event.pk]))
        event.refresh_from_db()
        self.assertTrue(event.is_resolved)
        record_exception(_crash())
        event.refresh_from_db()
        self.assertFalse(event.is_resolved)
        self.assertEqual(event.count, 2)

    def test_recording_never_raises_even_if_the_database_fails(self):
        with (
            patch.object(QuerySet, "update", side_effect=OperationalError("database is down")),
            self.assertLogs("core.error_tracking", level="ERROR") as logs,
        ):
            self.assertIsNone(record_exception(_crash()))
        self.assertIn("Could not record an error", logs.output[0])

    def test_a_crash_while_the_database_is_down_still_returns_the_500_page(self):
        with (
            patch.object(QuerySet, "update", side_effect=OperationalError("database is down")),
            self.assertLogs("core.error_tracking", level="ERROR"),
            self.assertLogs("django.request", level="ERROR"),
        ):
            response = self.browser.post(reverse("trigger_test_error"))
        self.assertEqual(response.status_code, 500)

    def test_long_tracebacks_keep_the_end(self):
        event = record_exception(_crash("x" * 50_000))
        self.assertLessEqual(len(event.message), 1000)
        self.assertLessEqual(len(event.traceback), 20_100)
        self.assertTrue(event.traceback.rstrip().endswith("x"))

    def test_handled_errors_like_404_are_not_recorded(self):
        self.browser.get(reverse("error_detail", args=[999]))
        self.browser.get("/no-such-page/")
        self.assertEqual(ErrorEvent.objects.count(), 0)

    def test_list_and_detail_pages_show_the_error(self):
        event = record_exception(_crash("visible message"))
        response = self.browser.get(reverse("error_list"))
        self.assertContains(response, "builtins.ValueError")
        self.assertContains(response, "Open (1)")
        response = self.browser.get(reverse("error_detail", args=[event.pk]))
        self.assertContains(response, "visible message")
        self.assertContains(response, "Mark resolved")

    def test_ordinary_players_cannot_see_or_trigger_errors(self):
        record_exception(_crash())
        player = User.objects.create_user(username="player", password="A-strong-test-password-42")
        self.client.force_login(player)
        self.assertEqual(self.client.get(reverse("error_list")).status_code, 403)
        self.assertEqual(self.client.post(reverse("trigger_test_error")).status_code, 403)
        self.assertNotContains(self.client.get(reverse("dashboard")), "Error log")

    def test_logged_out_visitors_are_sent_to_log_in(self):
        self.client.logout()
        response = self.client.get(reverse("error_list"))
        self.assertRedirects(response, f"{reverse('login')}?next=/errors/")

    def test_test_error_button_needs_post(self):
        self.assertEqual(self.browser.get(reverse("trigger_test_error")).status_code, 405)
        self.assertEqual(ErrorEvent.objects.count(), 0)

    def test_graders_get_the_error_log_permission(self):
        User.objects.create_user(username="grader-old", password="Old-pass-123")  # existed before this change
        env = {"GRADER_ACCOUNTS_JSON": json.dumps([
            {"username": "grader-old", "password": "Old-pass-123"},
            {"username": "grader-new", "password": "New-pass-456"},
        ])}
        with patch.dict(os.environ, env):
            call_command("create_fake_graders", stdout=StringIO())
        for name in ("grader-old", "grader-new"):
            self.assertTrue(User.objects.get(username=name).has_perm("core.view_errorevent"))
