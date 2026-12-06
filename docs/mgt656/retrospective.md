# Retrospective

<!-- DRAFT, Dec 6. Written from the sprint reports and PR history. Each teammate should read it, correct anything that doesn't match their experience, and add their own example where marked. Delete this comment when done. -->

## What went well

- **A walking skeleton first.** By Sprint 1 we had signup, login, the A/B test and the grader seed running on staging. Every later feature landed on an app that already deployed, so a problem showed up in the sprint that caused it. One example: the Render build broke after PR #47, and PR #50 fixed it the same day.
- **Automated checks once the project got big.** Since CI arrived in Sprint 3 (PR #38), every pull request runs `ruff`, a missing-migration check and the full test suite on PostgreSQL, and a failure blocks the merge. The suite grew from 12 tests in Sprint 1 to 106 Django tests and 8 Node tests.
- **Measuring instead of guessing.** We set the score caps and pass marks from simulated players, and the leaderboard fix from a benchmark: 154 ms down to 39 ms, and we dropped an index after measuring that PostgreSQL never used it.
- **Failing gracefully.** The Dean, the diploma citation, the 3D board and the error log all have a fallback, so when OpenRouter returned 402, 429 and 400 errors on production in Sprint 2, players saw "The Dean is out of the office" instead of a crash.

- **Ideation.** We were all excited to build a game, and everyone brought creative ideas, both for the kinds of minigames at each school and for how the game should look. That's why the seven games all play differently, from a rhythm game to a busy bar.

TODO: other teammates each add one thing that went well for them.

## What we would do differently

- **Review before merging from day one.** In Sprint 2, three PRs (#17, #18, #29) were merged before a teammate reviewed them because of the deadline. A review after the merge can only find a problem once it's already on `main` and on staging. Our Sprint 3 rule that a teammate approves every PR first worked, and we should have started with it.
- **Don't carry small chores across sprints.** Cleaning our test visits out of the A/B data sat in the backlog from Sprint 2 to Sprint 4. When we finally did it, it took minutes, and it turned up something we hadn't expected: 200 automated visitors, which made the data worth looking at. An issue opened for it in Sprint 2 would have kept it visible. In Sprint 3 we wrote "open GitHub issues for the items above" as a TODO instead of doing it.
- **Play-test with people outside the team earlier.** Pass marks were set from simulations and our own play. Classmates playing in Sprint 3 would have told us sooner whether graduating feels earned or impossible.

- **Give everyone deploy access from the start.** At first only one teammate had permission to deploy on Render, so every deploy or settings change waited for that person. It stopped being a bottleneck once we shared the login so anyone could deploy.
- **Split up the work explicitly.** For most of the project, teammates picked up parts of the game in no particular order and without set responsibilities. Next time we'd assign an owner to each story at the start of the sprint, so it's clear who is doing what and nothing is done twice or missed.

TODO: other teammates each add or replace one item.

## How our work with AI agents changed

- **Sprint 1–2, trusting passing tests.** We gave the agent a story and merged when its tests passed. Review of PR #16 then found three bugs the tests missed, and we found that a duplicate test class name had silently hidden four tests (36 ran instead of 40). From then on we checked that the number of tests run matched the number written.
- **Sprint 2–3, making the agent show the running app.** After a person playing SOMchella found that mashing every arrow scored points, we had the agent play each game in a browser at desktop and phone sizes. For new games, it also ran the scoring logic with simulated players and put the numbers in the PR. The simulations caught a cap of 500 that a fast bot beat with 531.
- **Sprint 3–4, separating what the agent made from what we decided.** Every PR now has a "How it was made" section, so the reviewer knows which choices need a careful look. PR #46, for example, flagged its hand-written SQL.
- **Sprint 4, asking for the evidence, not the summary.** An agent told us PR #52 had forgotten to update the score caps. It had misread a truncated list of changed files, and the caps were fine. We now ask the agent to show the diff or line behind any claim that something is broken before we act on it.
- **Sprint 4, using the agent to keep the team in sync.** Toward the end of the project, we started ending each agent session by asking for concrete next steps and a recap of what had changed, written to send to teammates. That gave the team a running log of what was updated and what was left, which we hadn't had when work was split loosely.

Overall, we moved from treating the agent as the author and ourselves as approvers, to giving it the acceptance criteria and asking it for evidence we can check: test counts, screenshots, simulation numbers and diffs.
