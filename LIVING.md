# Living parts and releases

From 3.0.0 the skill is complete: 21 stages, each with a guide, a tool where a tool helps, three levels and its own no-slop rules. The guides, tools and rules are stable and change only when something is broken or a stage is added.

A few parts describe the outside world, so they go out of date by themselves: video model notes, platform sizes and limits, loudness targets, safe areas, what gets views now, free sound libraries, AI and paid-promotion labels, money programmes and analytics export columns. Each is listed with the date it was last checked, how often to check it and how, in [`plugin/skills/style-prompts/scripts/fresh.json`](plugin/skills/style-prompts/scripts/fresh.json). `node scripts/doctor.mjs` says which ones are due.

## Release rules

- **Major** (4.0.0): a stage added or removed, or a command changed so old projects or scripts break.
- **Minor** (3.1.0): a new tool, guide, command or option.
- **Patch** (3.0.1): a fix to a tool or a guide, or the monthly refresh of the parts in `fresh.json`, all together in one release.
- **No release**: new styles and pictures, typos. Commit them; the site rebuilds on push.
