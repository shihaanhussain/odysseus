# Living parts

From 3.0.0 the skill is complete: 21 stages, each with a guide, a tool where a tool helps, three levels and its own no-slop rules. The guides, tools and rules are stable and change only when something is broken or a stage is added.

A few parts describe the outside world, so they go out of date by themselves. They are listed here with the date they were last checked. Checking one is a plain commit that updates its date here; it is not a new release unless a tool's behaviour changes.

| Part | What goes stale | Where | Last checked | Check every |
|---|---|---|---|---|
| Video models | Which models exist, their prices, lengths and prompt habits | `guides/ai-video.md` | 2026-12-05 | month |
| AI and paid-promotion labels | What each platform asks you to label | `guides/rights.md`, `rights.mjs --disclose` | 2026-12-05 | quarter |
| Money programmes | Thresholds, revenue shares, RPM ranges, sponsor rates | `guides/money.md`, `money.mjs` | 2026-12-05 | quarter |
| Platform studies | What lifted views: thumbnails, titles, hooks, lengths, posting times | `guides/publishing.md`, `guides/promote.md` | 2026-12-05 | quarter |
| Analytics exports | Column names in YouTube, TikTok and Facebook exports | `measure.mjs --read` | 2026-12-05 (YouTube tested; TikTok and Facebook on sample data) | when an export fails |
| Style count | The number of styles in the library | built by `tools/build.mjs` | every build | every build |

## Release rules

- **Major** (4.0.0): a stage added or removed, or a command changed so old projects or scripts break.
- **Minor** (3.1.0): a new tool, guide, command or option.
- **Patch** (3.0.1): a fix to a tool or a guide.
- **No release**: new styles and pictures, a living part checked above, typos. Commit them; the site rebuilds on push.
