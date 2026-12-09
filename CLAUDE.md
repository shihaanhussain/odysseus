# Working on Odysseus: several chats at once

Many chats change this repo on the same day. These rules keep anyone's work from being lost or overwritten.

1. **Your own folder and branch.** Start with `git fetch origin` and `git worktree add ../ody-<topic> -b <topic> origin/main`. Never work in another chat's folder and never commit on `main` in the main checkout (`style-prompt-library`): other chats leave unsaved edits there.
2. **Push early.** Commit and `git push -u origin <topic>` after every working step, not only at the end. Work that lives only on one disk is the work that gets lost.
3. **Into main by pull request, one at a time.** Before you merge: `git fetch origin && git merge origin/main` into your branch (merge it in, never rebase a pushed branch, never force-push), then run `node tools/build.mjs && node tools/check.mjs && node tools/harness-test.mjs`. All must pass. Merge, then check that `origin/main` did not move while you worked; if it did, merge it in again and re-run the checks.
4. **The version number is taken at merge time, not on the branch.** Read `plugin/skills/odysseus/VERSION` on the newest `origin/main` and take the next number. A number that is already on main is never reused: if two pieces of work both say 3.67.0, the later one becomes the next free number.
5. **Merge both sides.** In a conflict, keep both chats' changes. For data files (`scripts/departments.json`, `data/*.json`) merge entry by entry, not by picking one side. Never resolve by taking "ours" or "theirs" for a whole hand-written file.
6. **Rebuild, don't hand-merge, generated files.** `docs/`, sprites, the README, `VERSION` and both `plugin.json` files come from `tools/build.mjs`. On a conflict in them take either side, then rebuild. The version itself lives in `tools/build.mjs` (two places).
7. **Changelog.** Newest first, one `## x.y.z` per number, nothing dropped. When work is renumbered, move its section under its new number.
8. **Nothing is deleted without the owner's yes.** Old branches stay. Before a risky merge, push a backup: `git push origin HEAD:refs/heads/backup/<date>/<name>`. Backups from 2026-12-09 are under `backup/20261209/`.
9. **Close the loop.** When work lands by hand rather than by its pull request, close that pull request with a comment naming the commits, so no one merges it twice.
