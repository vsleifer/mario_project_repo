# Sprint 3 Report

**Deadline:** Wednesday, December 2, 2026  
**Sprint goal:** Make the game finishable and worth competing in: build the last two school minigames, let players graduate with an AI-written diploma, add leaderboards, and give the site a real visual identity. At the same time, start the technical challenge with CI, a health check, error tracking, and fast leaderboard queries.

## Shipped

**Game features**

- **Drama minigame, Quick Change** ([#32](https://github.com/vsleifer/mario_project_repo/issues/32), closed by [PR #40](https://github.com/vsleifer/mario_project_repo/pull/40)): backstage at the University Theatre, players grab only the costume pieces on the character's card as they slide past on a rack. A wrong piece costs points and time, so grabbing everything doesn't pay.
- **Art minigame, Spot the Forgery** ([#33](https://github.com/vsleifer/mario_project_repo/issues/33), closed by [PR #41](https://github.com/vsleifer/mario_project_repo/pull/41)): players find the differences between a generated painting and its forgery at the Green Hall gallery. A wrong tap costs 2 points. With this merged, all six schools and Gryphon's have a game.
- **Graduation and AI diploma citation** ([#34](https://github.com/vsleifer/mario_project_repo/issues/34), closed by [PR #42](https://github.com/vsleifer/mario_project_repo/pull/42)): each school's game has a pass mark, judged on the player's best round. Passing all six schools saves a graduation and unlocks `/graduation/`, a printable diploma with a transcript and a citation written by the LLM. The citation is generated once and stored. If the LLM fails, the diploma shows a fixed fallback citation and retries at most once an hour.
- **The Dean's tips use your results** ([#25](https://github.com/vsleifer/mario_project_repo/issues/25), closed by [PR #42](https://github.com/vsleifer/mario_project_repo/pull/42)): the "Ask the Dean" prompt now includes each game's best and latest score, the pass mark, and the games not yet played.
- **Leaderboards** ([#35](https://github.com/vsleifer/mario_project_repo/issues/35), closed by [PR #43](https://github.com/vsleifer/mario_project_repo/pull/43)): `/leaderboard/` shows the graduating class ranked by total credits and a top 10 for each of the seven games, ranked by best single round, so replaying can't buy a top spot. Only usernames and avatars are shown.
- **Restyle, "Bulldog Pep Rally"** ([#36](https://github.com/vsleifer/mario_project_repo/issues/36), [PR #39](https://github.com/vsleifer/mario_project_repo/pull/39), finished in [PR #43](https://github.com/vsleifer/mario_project_repo/pull/43)): Yale Blue varsity styling, an original cartoon bulldog host (Dean Dan), the New Haven map as the home page centerpiece, a phone tab bar, and text colors checked against WCAG AA contrast.
- **Campus board** ([PR #49](https://github.com/vsleifer/mario_project_repo/pull/49)): the home page's flat map is now a 3D low-poly autumn campus drawn with Three.js. The bulldog hops along walkways to the school you pick, and its spot is saved per player. Eight stop buttons sit under the board, and the "Ask the Dean" card fetches a tip without reloading the page. Without WebGL, or if the board fails, the old map and links still work. Node tests for the board's layout and route-finding now run in CI.
- **Demo data seed** ([#37](https://github.com/vsleifer/mario_project_repo/issues/37), closed by [PR #44](https://github.com/vsleifer/mario_project_repo/pull/44)): `python manage.py seed` creates the grader accounts and five clearly fake demo players, two of them graduated, so graders see a populated leaderboard. It is safe to rerun.

**Technical challenge** (details in `docs/mgt656/technical.md`)

- **Item 1, CI** ([#26](https://github.com/vsleifer/mario_project_repo/issues/26), closed by [PR #38](https://github.com/vsleifer/mario_project_repo/pull/38)): every pull request runs `ruff`, a missing-migration check, Django's system checks, and the full test suite against PostgreSQL 17. Branch protection blocks merging until it passes.
- **Item 2, health check and error tracking**: `GET /healthz` ([#27](https://github.com/vsleifer/mario_project_repo/issues/27), closed by [PR #44](https://github.com/vsleifer/mario_project_repo/pull/44)) is Render's health-check path on staging and production. The error log at `/errors/` ([PR #47](https://github.com/vsleifer/mario_project_repo/pull/47)) records every unhandled server crash, grouped by bug, and is visible only to permitted accounts such as graders. Merging #47 broke the Render build, because the seed tried to grant graders the error-log permission before Django had created it. [PR #50](https://github.com/vsleifer/mario_project_repo/pull/50) fixed this and added a regression test, and both environments deployed on December 2.
- **Item 3, fast leaderboards** ([#45](https://github.com/vsleifer/mario_project_repo/issues/45), closed by [PR #46](https://github.com/vsleifer/mario_project_repo/pull/46)): the per-game boards now use one SQL query that ranks first and joins last, about 4× faster (154 ms to 39 ms at 5,000 players and 100,000 rounds). A `benchmark_leaderboard` command reproduces the timings and always rolls back its data.

**Tests:** the Django suite grew from 45 tests at the end of Sprint 2 to 105, and there are 8 Node tests for the campus board. CI runs all of them, the Django tests on PostgreSQL, for every pull request.

## Staging

Staging: [grad-school-party-staging.onrender.com](https://grad-school-party-staging.onrender.com). Production: [grad-school-party-production.onrender.com](https://grad-school-party-production.onrender.com).

On December 2, `/healthz` returned `{"status": "ok", "database": "ok"}` on both staging and production. Staging runs everything merged to `main` this sprint: all seven minigames, pass marks and progress on the campus board, graduation and the diploma, the leaderboards with the seeded demo players, the new style, and the error log at `/errors/` for grader accounts.

Checked on December 7 with the grader account on both staging and production ([#57](https://github.com/vsleifer/mario_project_repo/issues/57)): all seven games save scores, the leaderboard shows the demo players and a demo graduate, the Dean answers, and "Trigger a test error" on `/errors/` shows the friendly error page and records the crash.

## Working with coding agents

In Sprint 2 the agent's tests all passed, but a person playing SOMchella found that pressing every arrow constantly scored points. No unit test would have caught it, because the scoring code worked as written; the game design was the problem. So for this sprint's two new games, we asked the agent to run the game's real scoring logic with simulated players (perfect, careful, and button-mashing bots, 300 rounds each) and put the results in the pull request before we reviewed it.

This worked. Both games were designed so that mashing doesn't pay, and the numbers show it: in Spot the Forgery, a bot tapping randomly six times a second scored a median of 4, while a good player scored 93. The simulation also caught a real bug: the first maximum-score estimate for Art was 500, but the fastest bot reached 531, so real scores near the top would have been rejected by the server. The agent raised the cap to 600 before we merged. We used the same simulations to set each game's pass mark for graduation.

We also changed how we review. In Sprint 2, three PRs were merged before a teammate reviewed them. In Sprint 3 every feature PR was approved by a teammate before merging, and each PR description has a "How it was made" section that separates what the agent produced from what the team decided, so the reviewer knows which choices need checking. For example, PR #46 flagged that its SQL was hand-written and asked for a careful review.

## Next sprint backlog

Every Sprint 3 story is closed. Carried forward or newly prioritized for Sprint 4:

- Before the A/B run: delete our own test visits from the production A/B data (carried over from Sprint 2): [#53](https://github.com/vsleifer/mario_project_repo/issues/53).
- Pin Render's Python version to 3.13 to match `pyproject.toml` (Render currently builds with 3.14), found while fixing PR #50: [#54](https://github.com/vsleifer/mario_project_repo/issues/54).
- Tune the pass marks from play-testing feedback. Each is one number in `core/minigames.py`: [#55](https://github.com/vsleifer/mario_project_repo/issues/55).
- Optional technical follow-up: email alerts for new errors, so nobody has to check `/errors/` by hand: [#56](https://github.com/vsleifer/mario_project_repo/issues/56).
- Check staging and production end to end with the grader account before submission: [#57](https://github.com/vsleifer/mario_project_repo/issues/57).
- Write the Sprint 4 report and the final retrospective: [#58](https://github.com/vsleifer/mario_project_repo/issues/58).
