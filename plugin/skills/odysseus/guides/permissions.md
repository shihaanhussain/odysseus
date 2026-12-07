# Fewer "allow?" prompts

A full video runs hundreds of small steps: measuring, rendering, mixing, saving. The app asks the maker before each one unless the maker allows that kind of step once. Most of the prompts come from the app, not from this skill, so only the maker can turn them off. This page is what to tell them, in plain words.

## What the agent does to keep prompts down

- One simple command per call, always starting the same way (`node`, `ffmpeg`, `ffprobe`). "Always allow" then has a chance to cover later commands that start that way (the app decides; when it offers only the exact text, the settings lines below are the real fix). A command with `cd`, `;`, `&&` or a pipe is approved only for that exact text, so the maker is asked again next time.
- Multi-step work goes inside this skill's scripts, so it is one command.
- In a browser, put a whole sequence (open, click, type, download) in one batch call.
- The line the maker reads under each prompt is one plain sentence: what it does, to what, and "(reads only)", "(changes files)" or "(uploads)". For example "Put the Alia and Scytale pictures side by side to compare them (makes one new picture)", never the command itself.
- Never ask the maker about a step that only reads or only writes inside the project folder; take the default and say so in one line.

## What the maker can do once (their choice, never the agent's)

Tell the maker, once, near the start of their first video:

> Making a video runs a lot of small steps, and the app may ask you to allow each one. To stop that, you can allow the safe kinds once. Type `/fewer-permission-prompts` in the message box, or add the lines below to your settings. You can undo it any time by deleting them.

Lines for `.claude/settings.json` in the maker's video folder (only that folder):

```json
{
  "permissions": {
    "allow": [
      "Bash(node *)",
      "Bash(ffmpeg *)",
      "Bash(ffprobe *)",
      "Read",
      "Edit",
      "Write"
    ]
  }
}
```

Say plainly what this allows: the agent can then run Node scripts and ffmpeg and change files in that folder without asking. Node can run any code, so only add it in a folder the maker trusts. Spending credits, posting and sending messages still ask every time.

In OpenCode the same kinds are allowed in its own permission settings (`opencode.json`, see https://opencode.ai/docs/permissions): shell commands starting with `node`, `ffmpeg` and `ffprobe`, and edits in that folder. The same rule holds: the maker adds them, never the agent.

In a browser extension, "always allow on this site" for the one image or video site the maker uses removes most browser prompts.

The agent never adds these rules itself: the maker types or pastes them.
