# Grad School Party

Grad School Party is a Yale MGT 656 project: a campus game across six Yale graduate schools. Players sign up, pick a home school and avatar, hop their bulldog around a 3D low-poly campus board, play a minigame at each of the six schools and Gryphon's Pub to earn credits, ask Dean Dan (an AI "Dean") for a tip, graduate, and climb the leaderboards.

## Project Status

- Team nickname: `wandering-shape`
- Framework: Django
- Database: PostgreSQL
- Required A/B test route: `/341e00b`, with public stats at `/341e00b/stats`
- Staging: [grad-school-party-staging.onrender.com](https://grad-school-party-staging.onrender.com)
- Production: [grad-school-party-production.onrender.com](https://grad-school-party-production.onrender.com) (separate Render service and Neon database)
- Team roster and course nicknames: recorded in [`docs/mgt656/team.yaml`](docs/mgt656/team.yaml)

## Local Setup

Requirements: Python 3.10+ and PostgreSQL 13+.

1. Create and activate a virtual environment:

   ```sh
   python3 -m venv .venv
   source .venv/bin/activate
   ```

2. Install dependencies:

   ```sh
   python -m pip install -r requirements.txt
   ```

3. Create a PostgreSQL database and login. For example, from `psql` as a database administrator:

   ```sql
   CREATE ROLE grad_party_user LOGIN PASSWORD 'choose-a-local-password';
   CREATE DATABASE grad_school_party OWNER grad_party_user;
   ```

4. Copy `.env.example` to `.env`. Set `DATABASE_URL` to the PostgreSQL login you created, generate a unique local `SECRET_KEY`, and adjust the other settings. Generate a key with:

   ```sh
   python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
   ```

   To try the AI advisor locally, also set `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`). Without a key, the app runs normally and the advisor says it is unavailable.

   `.env` and `.env.local` are ignored by Git. Never commit them or share their values. Set `DEBUG=False` and a production-only secret in deployment, and set `ALLOWED_HOSTS` to the deployed hostnames.

5. Apply Django's built-in migrations and start the development server:

   ```sh
   python manage.py migrate
   python manage.py runserver 0.0.0.0:${PORT:-8000}
   ```

   Open `http://localhost:8000/341e00b` for the public A/B test. Create an account at `/signup/`; the dashboard is available after login.

## Grader Accounts

Set `GRADER_ACCOUNTS_JSON` in the local ignored `.env` or your deployment provider's secret environment settings. Its value must be a JSON list, for example:

```text
GRADER_ACCOUNTS_JSON=[{"username":"grader-one","password":"use-a-unique-password"}]
```

Then run:

```sh
python manage.py create_fake_graders
```

The command uses Django's password hashing, never prints passwords, and skips usernames that already exist, so rerunning it is safe. Existing account passwords are not changed.

## Demo Data

**Run this after any database reset** (and once on each new environment):

```sh
python manage.py seed
```

It creates the grader accounts from `GRADER_ACCOUNTS_JSON` (skipped with a note if that's unset) and five clearly fake demo players, `demo-ana` to `demo-eli`, with profiles and game scores. Two of them have graduated, so the leaderboards and the graduating class aren't empty. Demo players have no usable password, so nobody can log in as them. Rerunning it is safe: it skips players that already exist and never changes passwords or scores. It never creates A/B test events.

## Health Check

`GET /healthz` returns `{"status": "ok", "database": "ok"}` with HTTP 200 when the app can query the database, or HTTP 503 with `"database": "error"` when it can't (the error is logged to stdout). It needs no login and shows no secrets or version details. Render's **Health Check Path** is set to `/healthz` on staging and production, so Render won't switch traffic to a deploy whose database connection is broken.

### Error log

Every unhandled server crash is saved to the database and listed at `/errors/`. Repeats of the same bug are grouped into one row with a count. Only accounts with the `core.view_errorevent` permission can open it; `manage.py create_fake_graders` (and so `seed`) grants it to grader accounts. The **Trigger a test error** button on that page crashes the app on purpose so you can check that recording works. See `docs/mgt656/technical.md`, item 2.

## Campus board

The dashboard's map is a 3D low-poly campus drawn in the browser with [Three.js](https://threejs.org) 0.160.0, which is vendored at `static/js/vendor/three.module.min.js` (MIT license beside it in `THREE-LICENSE.txt`). There is no build step: the board is four plain ES modules in `static/js/campus/`:

- `layout.js`: walkways, places, Route 34 and route-finding (pure data and math)
- `models.js`: the buildings, the bulldog, Dean Dan and props
- `world.js`: the scenery
- `board.js`: rendering, the camera, hopping, tags, the stop buttons and the Dean's tip card

The design and the approved mockup are in `docs/superpowers/specs/`. Browsers without WebGL or import maps get the flat SVG map (`templates/core/includes/campus_map.html`), and the stop buttons and tip card work as plain links and forms.

## Tests

Run the test suite against the PostgreSQL database configured by `DATABASE_URL`:

```sh
python manage.py test
```

The tests cover signup, login/logout, dashboard access control, user persistence, repeatable grader creation, profiles and the campus map, the minigame score endpoint (range, login, and CSRF checks), the AI advisor, graduation and the leaderboards, the health check, the repeatable seed command, and the A/B page, event counts, and stats response. OpenRouter is always mocked, so the tests make no network calls. Django creates and removes a separate test database automatically.

The campus board's layout and route-finding have their own tests, run with Node 22 or later:

```sh
node --test "static/js/campus/*.test.mjs"
```

## Deployment

Provide `SECRET_KEY`, `DATABASE_URL`, `DEBUG=False`, comma-separated `ALLOWED_HOSTS`, and `OPENROUTER_API_KEY` as environment variables in the hosting provider. Optional: `OPENROUTER_MODEL` (default `anthropic/claude-haiku-4.5`) and `ADVISOR_DAILY_LIMIT` (default 5). Set `PORT` if the provider supplies one. Install from `requirements.txt`, run `python manage.py migrate` and `python manage.py collectstatic --noinput` as release steps, and start the web process with the included `Procfile` (Gunicorn binds to `0.0.0.0:$PORT`). Use a TLS-enabled PostgreSQL URL in production. Staging and production should use separate databases and public URLs, but otherwise the same settings: in particular, set the same `OPENROUTER_MODEL` on both. A free (`:free`) model on staging was rate-limited by OpenRouter (HTTP 429), so the Dean and the diploma citation fell back to their built-in messages until staging was switched to the production model (#57).

The Python version is pinned to 3.13 by the `.python-version` file in the repo root, matching CI and `pyproject.toml`. Render reads this file and uses the latest 3.13 patch release. Don't set a `PYTHON_VERSION` environment variable on the Render services: it would override the file. To move to a newer Python, change `.python-version`, the `python-version` in `.github/workflows/ci.yml`, and `target-version` in `pyproject.toml` together.

## Working Agreement

The GitHub Project board is the source of truth for the backlog and sprint commitments. Each backlog issue should be labeled `user story`, use the form “As a ..., I want ..., so that ...”, and include testable acceptance criteria. Split stories into sub-issues when they require several independent pieces of work.

At the start of each sprint, assign committed stories to that sprint's iteration. Move unfinished work to a later iteration rather than deleting it. Work on branches; open pull requests that reference the issue with `Closes #<issue>`, describe what the coding agent produced and what the team changed or rejected, and get a teammate's review before merging. Do not use story points, velocity, or burndown charts.

For AI-assisted work, give the agent the acceptance criteria and relevant project context, review the resulting code, and run the appropriate tests before merging. Tests must mock the LLM and other external services; they must not make real external calls.

## A/B Test

The team nickname is `wandering-shape`. Hashing it without a trailing newline gives the required public route `/341e00b`:

```sh
printf %s wandering-shape | shasum
```

The app serves the public A/B page at `/341e00b` and JSON results at `/341e00b/stats`. The implementation keeps a random `kudos` or `thanks` variant in the visitor's session, stores at most one impression and click per visitor with timestamps, and calculates the preferred variant from database counts. Automated tests cover the route hash, public page, stable variants, event counts, and stats response. The staging login, A/B page, and stats endpoints have returned HTTP 200; verify grader-account login and the staging PostgreSQL configuration separately.

## Course Documentation

Keep the required project evidence under [`docs/mgt656/`](docs/mgt656/):

- `team.yaml`: framework, database, and member roster.
- `technical.md`: technical-challenge choices and testing strategy.
- `sprints/sprint-1.md` through `sprint-4.md`: reports on shipped work, staging status, agent experience, and backlog changes.
- `retrospective.md`: final lessons from the project.

Fill each report with links to real issues and merged pull requests. Record what works on staging, not merely what was planned. Do not invent progress or credentials in these documents.

## Submission Checklist

- [x] Complete the framework, database, team member nicknames, and public URLs.
- [x] Verify app features, migrations, repeatable seed command, and grader accounts.
- [x] Verify automated tests run without real LLM or other external-service calls.
- [x] Verify the public A/B page and stats endpoint, including visitor-level counting and variant persistence.
- [ ] Complete each sprint report, `technical.md`, and the final retrospective.
- [x] Keep staging/production access details and passwords out of this README and source control.
