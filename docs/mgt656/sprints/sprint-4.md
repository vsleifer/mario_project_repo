# Sprint 4 Report

**Deadline:** Friday, December 11, 2026  
**Sprint goal:** Get the game ready for final submission: run the A/B test on clean production data, pin the deploy to the Python version we test with, tune the pass marks from real play-testing, check every feature on staging and production with the grader account, and write the final report and retrospective. Stretch: email alerts for new server errors.

<!-- DRAFT, started Dec 6. Every "TODO" below needs a teammate to fill it in or confirm it before submission. Delete this comment when done. -->

## Shipped

**Game**

- **Endless rounds and a matching look for every minigame** ([PR #52](https://github.com/vsleifer/mario_project_repo/pull/52), approved by a teammate and merged December 3):
  - Library Stack, Sugarbush and Suture Lab no longer run on a clock; they play until you lose. Library Stack ends on the first miss while the books keep speeding up. Sugarbush is rebuilt as a sap catcher with three lives, golden drops, a combo and hazards to dodge. Suture Lab has a patient's vitals that drain while you stitch.
  - Gryphon's is rebuilt as a one-minute busy bar: pour the drink each classmate ordered before they lose patience. It no longer repeats Sugarbush's catching or Library Stack's timing.
  - SOMchella, Quick Change and Spot the Forgery now run 60 seconds instead of 40 to 50, and their pass marks were scaled up to match (to 90, 55 and 60).
  - All seven games share an art kit (`static/js/games/art.js`) in the campus board's low-poly autumn style, with the player's bulldog, and Dean Dan reacts to each score on the game-over screen.
  - Each game's server-side score cap (`max_score` in `core/minigames.py`) was reset from simulated players at several skill levels (150 to 200 rounds each), so a strong human's endless run is never rejected while impossible scores still are. For example, Suture Lab's cap is 3,000: the best simulated fast human scored 966, and a bot stitching dead-center 8 times a second would score about 6,500.
- **Pass marks tuned from play-testing** ([#55](https://github.com/vsleifer/mario_project_repo/issues/55)): TODO. Record who played, their scores, and any `pass_score` changes, with the PR link. The simulations suggest an ordinary player passes Sugarbush (80) and Suture Lab (100) only about half the time.

**Deployment and data**

- **Python pinned to 3.13 on Render** ([#54](https://github.com/vsleifer/mario_project_repo/issues/54), [PR #60](https://github.com/vsleifer/mario_project_repo/pull/60)): Render was building with its default Python 3.14, while CI and `pyproject.toml` use 3.13. A `.python-version` file now pins it, and we checked that neither Render service sets a `PYTHON_VERSION` variable, which would override the file. TODO after merging: confirm the deploy logs show Python 3.13 on both services.
- **A/B data cleaned before the run** ([#53](https://github.com/vsleifer/mario_project_repo/issues/53)): carried over since Sprint 2. Details in "Staging and production" below.
- **Email alerts for new server errors** ([#56](https://github.com/vsleifer/mario_project_repo/issues/56), optional): TODO. Either link the PR or move this line to "Final backlog" as deferred.

**Process**

- The Sprint 4 stories are issues [#53](https://github.com/vsleifer/mario_project_repo/issues/53)–[#58](https://github.com/vsleifer/mario_project_repo/issues/58) in the Sprint 4 iteration of the Project board, each with acceptance criteria and a priority. The goal and backlog links were merged in [PR #59](https://github.com/vsleifer/mario_project_repo/pull/59).

**Tests:** 106 Django tests and 8 Node tests for the campus board. CI ran them on every pull request and they pass on `main`. TODO: update the counts at submission.

## Staging and production

- Staging: [grad-school-party-staging.onrender.com](https://grad-school-party-staging.onrender.com)
- Production: [grad-school-party-production.onrender.com](https://grad-school-party-production.onrender.com)

On December 6, `/healthz` returned `{"status": "ok", "database": "ok"}` on both. Both run everything merged to `main`, including PR #52's games.

TODO ([#57](https://github.com/vsleifer/mario_project_repo/issues/57)): log in as the grader on both sites and record what was checked. Cover that every minigame saves a score, the map shows progress, the leaderboard shows the demo players and a graduate, the diploma page works, Ask the Dean answers, and `/errors/` records a test error. List anything that didn't work.

**A/B run status.** The public A/B page is at [`/341e00b`](https://grad-school-party-production.onrender.com/341e00b), with live results at [`/341e00b/stats`](https://grad-school-party-production.onrender.com/341e00b/stats). Before the run we went through production's A/B data visitor by visitor (#53):

- Only 2 visitors were our own test visits: lone impressions on November 18 (the day production was created) and November 27. We took a Neon snapshot of the production database and then deleted exactly those 2 rows.
- The other 200 visitors arrived on December 5 and 6 between about 12 and 4 pm ET. A new one came almost exactly every 107 or 137 seconds, and each click came about one second after the page loaded, so this is automated traffic aimed at production; staging got none of it. We kept it. TODO: confirm with the teaching staff whether this is the course's A/B run.
- After the cleanup (December 6), `/341e00b/stats` returned: **kudos** 89 impressions, 71 clicks (80%); **thanks** 111 impressions, 7 clicks (6%); preferred variant **kudos**. TODO: update with the final numbers.
- Since the cleanup the team shares the link but doesn't open it, so we don't add our own visits.

## Working with coding agents

TODO: the team picks one of these two (or both) and edits it into its own words.

**What didn't work: trusting an agent's summary of a diff.** While planning this sprint, we asked a coding agent to compare our local copy with `main` and list the risks. It reported that PR #52 had made three games endless without updating the server's score caps, so strong players' scores would be rejected. That was wrong: PR #52 had updated every cap. The agent had cut the list of changed files down to its last 15 lines, and `core/minigames.py` wasn't among them. It caught its own mistake only when `git pull` printed the full list. Nothing broke, but we would have spent time "fixing" correct code. What we changed: when an agent claims something is missing or broken, we ask it to show the actual diff or line it is relying on before we act. A summary of the evidence isn't enough.

**What worked: simulated players, now used for every game.** In Sprint 3 we started asking the agent to run each new game's real scoring logic with simulated players and put the results in the PR. In PR #52 we applied this to every game whose rules changed. Endless games have no natural top score, so the cap had to come from data: the simulations at several skill levels are written next to each `max_score` in `core/minigames.py`, so a reviewer can check the reasoning without rerunning anything.

## Final backlog

TODO: finalize before submission. Current state (December 6):

| Item | State |
|---|---|
| [#53](https://github.com/vsleifer/mario_project_repo/issues/53) A/B data cleanup | Test rows deleted. Waiting to confirm the A/B run with the teaching staff |
| [#54](https://github.com/vsleifer/mario_project_repo/issues/54) Pin Python 3.13 | [PR #60](https://github.com/vsleifer/mario_project_repo/pull/60) in review. Render checked |
| [#55](https://github.com/vsleifer/mario_project_repo/issues/55) Tune pass marks | Not started. Needs play-testers |
| [#56](https://github.com/vsleifer/mario_project_repo/issues/56) Email alerts (optional) | Not started |
| [#57](https://github.com/vsleifer/mario_project_repo/issues/57) Final check of staging and production | Not started |
| [#58](https://github.com/vsleifer/mario_project_repo/issues/58) Sprint 4 report and retrospective | This draft |

Known limits, carried from `technical.md`: error tracking covers web requests only, not management commands, and sends no alerts unless #56 ships. Leaderboard query time still grows with the total number of rounds.
