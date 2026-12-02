from django.urls import path

from . import ab_test, error_tracking, views

# The A/B path is the first 7 characters of: printf %s wandering-shape | shasum
AB_TEST_HASH = "341e00b"

urlpatterns = [
    path("", views.dashboard, name="dashboard"),
    path("signup/", views.signup, name="signup"),
    path("profile/", views.edit_profile, name="edit_profile"),
    path("advisor/tip/", views.advisor_tip, name="advisor_tip"),
    path("board/spot/", views.board_spot, name="board_spot"),
    path("play/<slug:school>/", views.play_school, name="play_school"),
    path("play/<slug:school>/score/", views.submit_score, name="submit_score"),
    path("graduation/", views.graduation, name="graduation"),
    path("leaderboard/", views.leaderboards, name="leaderboard"),
    path("errors/", error_tracking.error_list, name="error_list"),
    path("errors/test/", error_tracking.trigger_test_error, name="trigger_test_error"),
    path("errors/<int:pk>/", error_tracking.error_detail, name="error_detail"),
    path("errors/<int:pk>/resolve/", error_tracking.resolve_error, name="resolve_error"),
    path(f"{AB_TEST_HASH}", ab_test.ab_page, name="ab_page"),
    path(f"{AB_TEST_HASH}/stats", ab_test.ab_stats, name="ab_stats"),
]
