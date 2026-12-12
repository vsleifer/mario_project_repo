# Sprint 4 Report

**Deadline:** Friday, December 11, 2026  
**Sprint goal:** Get the game ready for final submission: run the A/B test on clean production data, pin the deploy to the Python version we test with, tune the pass marks from real play-testing, check every feature on staging and production with the grader account, and write the final report and retrospective. Stretch: email alerts for new server errors.

## Shipped

- **Endless rounds and one look for every minigame** ([PR #52](https://github.com/vsleifer/mario_project_repo/pull/52)):
  - Library Stack, Sugarbush and Suture Lab now play until you lose, and Gryphon's is rebuilt as a one-minute busy bar.
  - All seven games share the campus board's low-poly art, and Dean Dan reacts to each score.
  - Each game's server-side score cap was reset from simulated players at several skill levels, so a strong human's endless run is accepted and impossible scores are still rejected.
- **School bulldogs and a graduation ceremony** ([PR #63](https://github.com/vsleifer/mario_project_repo/pull/63)):
  - The six emoji avatars are replaced by six school bulldog skins (SOM, Medicine, Art, Law, Environment, Drama). Players pick one at signup or on their profile from a turning 3D preview, and their bulldog is the one that walks the campus board.
  - The graduation banner now plays a short ceremony before the diploma page: the player's bulldog walks on stage next to Dean Dan and comes out in a cap and gown with a stole in its school's colour.
  - Without WebGL, the picker falls back to emoji and radio buttons, and the diploma page still works.
- **Sugarbush playable on phones** ([PR #64](https://github.com/vsleifer/mario_project_repo/pull/64)): the bucket hops between three trees on a tap instead of being dragged, players get five lives instead of three, and sap is worth 5 points and gold 10. The 80-point pass mark now takes about 16 catches instead of 80. Drips keep speeding up after about 70 seconds, so every round ends, and the server's score cap was raised from simulated players.
- **Simpler signup passwords** ([PR #65](https://github.com/vsleifer/mario_project_repo/pull/65)): signup now only requires a password of at least 8 characters. We dropped the common-password, all-numeric and username-similarity checks, since the game holds no sensitive data beyond scores and profile choices. Existing accounts and the grader accounts are unaffected.
- **Pass marks** ([#55](https://github.com/vsleifer/mario_project_repo/issues/55)): partly done. We didn't get the planned play-testing with people outside the team, so no `pass_score` was changed from player data. Sugarbush, which simulations showed was the hardest to pass, became much easier to pass through PR #64's point values.
- **Python pinned to 3.13 on Render** ([PR #60](https://github.com/vsleifer/mario_project_repo/pull/60), [#54](https://github.com/vsleifer/mario_project_repo/issues/54)): both deploy logs now show "Using Python version 3.13.18 via .python-version", matching CI.
- **A/B data cleaned** ([#53](https://github.com/vsleifer/mario_project_repo/issues/53)): see below.
- **Final check with the grader account** ([#57](https://github.com/vsleifer/mario_project_repo/issues/57), [PR #62](https://github.com/vsleifer/mario_project_repo/pull/62)): see below.
- **Deferred:** email alerts for new errors ([#56](https://github.com/vsleifer/mario_project_repo/issues/56)). Error tracking already records every crash at `/errors/` (technical item 2), so alerts were a stretch goal.

**Tests:** 114 Django tests (up from 105 at the end of Sprint 3) and 14 Node tests (campus layout and bulldog skins), all passing in CI on `main`.

## Staging and production

[Staging](https://grad-school-party-staging.onrender.com) and [production](https://grad-school-party-production.onrender.com) both run everything on `main`. On December 11, `/healthz` returned ok on both, and both served the code from PRs #63 and #64 (the ceremony and the three-lane Sugarbush).

**Grader check, December 7** ([#57](https://github.com/vsleifer/mario_project_repo/issues/57)). Logged in as the grader on both sites. Every game saves a score, the map shows progress, the leaderboard shows the demo players and a graduate, the diploma works, Ask the Dean answers, and "Trigger a test error" on `/errors/` shows the friendly error page and records the crash. One problem found and fixed: staging's `OPENROUTER_MODEL` was a free model that OpenRouter rate-limited (HTTP 429), so staging's Dean and diploma fell back to their built-in messages. We set it to production's model, `anthropic/claude-haiku-4.5`.

**A/B test** ([`/341e00b`](https://grad-school-party-production.onrender.com/341e00b), [`/341e00b/stats`](https://grad-school-party-production.onrender.com/341e00b/stats)):
- We took a Neon snapshot, then deleted our only 2 test visits (lone impressions on November 18 and 27).
- Production also got about 200 automated visitors on December 5 and 6, one every 107 or 137 seconds, each clicking about a second after the page loaded. We kept them, and the teaching staff confirmed this was the course's A/B bot.
- On December 7 the stats read kudos 114 impressions and 92 clicks (81%), thanks 142 impressions and 9 clicks (6%), so `preferred` is `kudos`.
- The team doesn't open the A/B page, and nobody merges to `main` during the announced run window, because a merge redeploys production.

## Working with coding agents

**What didn't work: trusting an agent's summary of a diff.** While planning this sprint, an agent told us PR #52 had made three games endless without raising their server-side score caps, so strong scores would be rejected. That was wrong: it had cut the list of changed files to the last 15 lines, and `core/minigames.py`, where every cap had been updated, wasn't among them. We nearly spent time "fixing" correct code. Since then, when an agent says something is missing or broken, we ask it to show the exact diff or line it relies on before we act.

## Final backlog

| Item | State |
|---|---|
| [#53](https://github.com/vsleifer/mario_project_repo/issues/53) A/B data cleanup | Done: test rows deleted; the bot traffic was confirmed by the teaching staff |
| [#54](https://github.com/vsleifer/mario_project_repo/issues/54) Pin Python 3.13 | Done |
| [#55](https://github.com/vsleifer/mario_project_repo/issues/55) Tune pass marks | Partly done: Sugarbush made easier in PR #64; play-testing with outside players deferred |
| [#56](https://github.com/vsleifer/mario_project_repo/issues/56) Email alerts | Deferred (stretch) |
| [#57](https://github.com/vsleifer/mario_project_repo/issues/57) Final grader check | Done; docs in [PR #62](https://github.com/vsleifer/mario_project_repo/pull/62) |
| [#58](https://github.com/vsleifer/mario_project_repo/issues/58) Report and retrospective | This document |

Known limits: error tracking covers web requests only, with no alerts, and leaderboard query time still grows with the total number of rounds.
