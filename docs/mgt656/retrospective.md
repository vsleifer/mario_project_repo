# Retrospective

<!-- DRAFT. Each teammate: read it, correct anything that doesn't match your experience, and add or swap in one point of your own. Delete this comment when done. -->

## What went well

- **Creative ideas and a walking skeleton first.** Everyone brought ideas for the minigames and the look, so the seven games all play differently, from a rhythm game to a busy bar. Because signup, the A/B page and the grader seed were on staging in Sprint 1, every later feature landed on an app that already deployed, and a break showed up in the sprint that caused it (PR #50 fixed PR #47's build crash the same day).
- **Automated checks and measuring instead of guessing.** Since Sprint 3, CI blocks any pull request that fails linting, the migration check or the tests. The suite grew from 12 tests in Sprint 1 to 106 Django and 8 Node tests. We set score caps from simulated players and sped up the leaderboard from a benchmark (154 ms to 39 ms).
- **Failing gracefully.** The Dean, the diploma, the 3D board and the error log all have a fallback, so OpenRouter errors on production, and later a rate-limited model on staging, showed players a friendly message instead of a crash.

## What we would do differently

- **Review before merging from day one.** In Sprint 2, three PRs (#17, #18, #29) were merged before review. From Sprint 3 on, a teammate approved every PR first, and we should have started that way.
- **Turn every chore into an issue, with an owner.** Cleaning test visits out of the A/B data sat untracked from Sprint 2 to Sprint 4, and teammates often picked up work without set responsibilities. Next time each story gets an owner at the start of the sprint.
- **Set up access and environments properly at the start.** At first only one teammate could deploy on Render, and we later shared one login. Next time we'd invite each teammate to the Render workspace. We'd also keep staging's settings identical to production's: a different AI model on staging went unnoticed until the final check.
- **Play-test with classmates earlier**, so pass marks come from real players, not only from simulations and our own play.

## How our work with AI agents changed

- **Sprints 1–2: trusting passing tests.** We merged when the agent's tests passed. Then review found bugs the tests missed, and a duplicate test class name had silently hidden four tests, so we started checking that the number of tests run matched the number written.
- **Sprints 2–3: making the agent show the running app.** After a person found that mashing every arrow scored points in SOMchella, we had the agent play each game in a browser at phone and desktop sizes, and run its scoring with simulated players.
- **Sprints 3–4: asking for evidence.** Every PR says what the agent produced and what we decided. When an agent claims something is broken, we ask for the diff or line behind the claim, after one misread a truncated file list. Agents also ended each session with a recap and next steps we could send to teammates.

Overall, we moved from treating the agent as the author and ourselves as approvers to giving it precise acceptance criteria and asking it for evidence we can check: test counts, screenshots, simulation numbers and diffs.
