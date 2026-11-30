# Technical Challenge and Testing Strategy

Complete this document as the team chooses, implements, and verifies its technical-challenge items. The assignment recommends about three substantial items that work in the deployed app and handle failure. Do not list planned work as completed. No technical-challenge item is claimed as complete in the Sprint 1 report.

## Technical-challenge items

For each completed item, describe what it does, list the main file paths and merged pull requests, and explain how a grader can see it working on staging or production. Include its failure behavior where relevant.

Select and document completed items in later sprints. Do not count baseline assignment requirements as technical-challenge items unless they go beyond the required behavior.

### 1. CI: tests and linting on every pull request, with merging blocked on failure (Sprint 3, in progress)

- **What it does:** every pull request and every push to `main` runs a GitHub Actions job that lints the code with `ruff`, fails if a model change has no migration, runs Django's system checks, and runs the whole test suite against a real PostgreSQL 17 database. Branch protection on `main` requires this `lint-and-test` check to pass before a pull request can be merged.
- **Main files:** `.github/workflows/ci.yml`, `pyproject.toml` (linter settings), `requirements-dev.txt`. Story [#26](https://github.com/vsleifer/mario_project_repo/issues/26); pull request to be linked here once merged.
- **How to see it working:** open any pull request's **Checks** tab, or the repo's [Actions](https://github.com/vsleifer/mario_project_repo/actions) page. A pull request with a failing test shows a red ✗, and the merge button stays disabled.
- **Failure handling:** a failing lint step, missing migration, or failing test fails the check and blocks the merge. CI needs no secrets: it uses throwaway database credentials and an empty `OPENROUTER_API_KEY`, so no test can reach the real LLM. The job stops after 15 minutes, and a newer push to the same pull request cancels the older run.

### 3. Leaderboards that stay fast as the player base grows (Sprint 3, in progress)

- **What it does:** the leaderboard page shows a graduating class and a top 10 for each of the seven minigames. It runs a fixed number of database queries however many players there are (no "N+1" query per player), and the per-game boards come from one hand-written SQL query that **ranks first and joins last**:
  1. find each player's best round per game from the scores table alone,
  2. rank those by score and keep only the top 10 per game (anyone tied at 10th place included),
  3. join just those ~70 rows to usernames, for the alphabetical tie-break, and to profiles, for avatars.

  The first version, written with Django's query builder, joined all rounds to users and profiles *before* grouping. That made PostgreSQL sort every round by long text columns, which spilled to disk.
- **Measured** on PostgreSQL 17 with `python manage.py benchmark_leaderboard` and the same synthetic data (5,000 players, 100,000 rounds):

  | Per-game boards query | Median | Notes |
  |---|---|---|
  | Before: join, then group (Django ORM) | 154 ms | sorts 100,000 joined rows; spills to disk |
  | After: rank first, join last (SQL) | 39 ms | sorts small integer rows; text sort only for ~400 rows |

  Both versions return identical boards; we checked this row for row. At 20,000 players and 400,000 rounds, the new query takes about 207 ms. The graduation ranking takes under 1 ms at either size, because it reads at most 25 rows using an existing index.
- **What we tried and dropped:** an index on `(school, user_id, score)`. PostgreSQL never used it: 46.1 ms with the index versus 45.9 ms without, on vacuumed data. The query has to read every round to find each player's best, so a sequential scan wins. An unused index would only slow down every score save, so we left it out.
- **Main files:** `core/leaderboard.py` (`TOP_SCORES_SQL`), `core/management/commands/benchmark_leaderboard.py`, tests in `core/tests.py` (`LeaderboardTests`, `BenchmarkLeaderboardCommandTests`). Stories [#35](https://github.com/vsleifer/mario_project_repo/issues/35) and [#45](https://github.com/vsleifer/mario_project_repo/issues/45); pull request to be linked once merged.
- **How to see it working:** log in on staging or production and open **Ranks** (`/leaderboard/`). To reproduce the timings locally against PostgreSQL, run `python manage.py benchmark_leaderboard --players 5000 --plan`. It prints both timings and PostgreSQL's query plan.
- **Failure handling and safety:**
  - The benchmark adds its synthetic data inside a transaction that is always rolled back, even when it fails, so it never leaves data behind. Still, don't run it on production, because the inserts load the database while it runs.
  - Tests prove that the query count stays the same as players are added, that ties at the 10th-place cutoff break by username, and that the SQL matches a plain Python ranking of randomly generated scores with many ties.
  - If the database is down, the page fails like any other, and `/healthz` reports it (item 2).
- **Limits and next step:** query time still grows with total rounds, because every round is read. Well beyond about 400,000 rounds, we would keep a small "best score per player per game" table, updated on each score save, or cache the boards for a minute.

## Testing strategy

Document which behaviors are tested at each level, what is mocked, and what is deliberately not tested (with a reason). Tests must not call the real LLM or other external services.

- Unit tests: Django `TestCase` tests cover auth flows, user persistence, repeatable grader seeding, profiles and the campus map, A/B variant persistence, visitor-level event limits, stats calculation, minigame score validation (accepted range, malformed JSON, login, CSRF), and the AI advisor (prompt contents, saving tips, the per-user daily limit, and every failure path).
- Integration tests: Django's test client exercises routes, sessions, the ORM, and the test database together. All 45 tests passed locally against SQLite in Sprint 2. Since Sprint 3, CI runs every test against PostgreSQL 17 on each pull request.
- Browser/end-to-end tests, if used: None automated yet. The five minigames run in browser JavaScript, so their play logic is checked by playing them in a browser at desktop and phone sizes; the server side (each game's score range and saving) is covered by Django tests.
- LLM and external-service mocks: The AI advisor calls OpenRouter from the server only (`core/ai.py`). View tests mock `core.ai.request_completion`; client tests mock `urllib.request.urlopen` to check the request (URL, key header, model, timeout) and the handling of network errors, timeouts, malformed replies, empty replies, and over-long replies. No test calls the real LLM.
- Behaviors not tested and why: The quality of the LLM's tips is not tested automatically, because the output varies; the team reads sample tips on staging. Hosted staging and production behavior (Render, Neon, real environment variables) is not covered by automated tests; the team checks it by hand after each deploy. The A/B suite checks that both variants can be assigned, not the statistical quality of a 50/50 sample, which requires many independent visitors.
- How to run the test suite: Install `requirements-dev.txt`, set `SECRET_KEY` and a PostgreSQL `DATABASE_URL`, then run `ruff check .` and `python manage.py test`. Django creates a separate test database. CI runs the same commands on every pull request.