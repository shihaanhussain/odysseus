<p align="center">
  <a href="https://odysseus.click/"><img src="docs/cover.jpg" width="100%" alt="Twelve pictures from the library, each in a different visual style"></a>
</p>

<h1 align="center">Odysseus Studio</h1>

<p align="center"><b>Type one sentence and get a finished video, in any of 5,110 animation, motion and image styles, from cave art to games and memes.</b><br>
A free, open-source skill for Claude Code, Codex and other AI apps, with a free gallery.</p>

<p align="center">
  <a href="https://odysseus.click/"><b>Open the gallery</b></a> ·
  <a href="#start-in-one-minute">Install the skill</a> ·
  <a href="#films-made-with-it">Watch films</a> ·
  <a href="FEATURES.md">Everything inside</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://odysseus.click/"><img src="https://img.shields.io/badge/gallery-live-c8330f" alt="Gallery: live"></a>
  <img src="https://img.shields.io/badge/styles-5%2C110-111" alt="5,110 styles">
  <img src="https://img.shields.io/badge/pictures-5%2C110-111" alt="5,110 pictures">
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-blue" alt="Code: MIT"></a>
  <a href="LICENSE-CONTENT.md"><img src="https://img.shields.io/badge/content-CC%20BY%204.0-blue" alt="Content: CC BY 4.0"></a>
</p>

## One sentence in, a finished video out

> make a quick free video about why octopuses have three hearts

A couple of minutes later you have `video.mp4` with a voice and captions, plus a title, a description and a thumbnail.

<p align="center">
  <a href="https://odysseus.click/films/light.mp4"><img src="docs/films/light.gif" width="240" alt="A light-mode video: a ukiyo-e woodblock picture builds on screen while a free voice reads six short lines, with bold captions"></a><br>
  <sub>Made with one command: a free voice (Kokoro), ukiyo-e style, nothing paid. <a href="https://odysseus.click/films/light.mp4">Play with sound</a></sub>
</p>

- **Free by default.** Films are drawn in code with free, open-source tools. If you already pay for an image model or a voice (ElevenLabs, Fish Audio), it can use them, and it asks before spending a credit.
- **On your own computer.** The free road uploads nothing, and nothing is ever posted for you.
- **More when you want it.** Say *"full mode"* and 21 agents take the video from idea to results: research, script, storyboard, sound, edit and the checks before posting. They stop for your yes twice.

Here is one made in full mode: [*Why isn't the sky purple?*](https://odysseus.click/demo/why-isnt-the-sky-purple.mp4) (42 seconds, watercolor painted in code, a Fish Audio voice). [Every file behind it](plugin/skills/odysseus/examples/project-sky) is here, from the brief and the sources to the mix.

## Start in one minute

**In the browser:** open the [gallery](https://odysseus.click/), search, type your subject, copy the prompt into any image tool.

**In Claude Code:**

```sh
claude plugin marketplace add shihaanhussain/odysseus@skill
claude plugin install odysseus@odysseus
```

**In Codex:**

```sh
codex plugin marketplace add shihaanhussain/odysseus@skill
codex plugin add odysseus@odysseus
```

<details><summary><b>OpenCode, Cursor, ChatGPT, MCP and other apps</b></summary>

**In OpenCode:**

```sh
git clone --depth 1 -b agents https://github.com/shihaanhussain/odysseus ~/.config/opencode/skills/odysseus
node ~/.config/opencode/skills/odysseus/scripts/agents.mjs write --opencode
```

The second line adds the stage agents (21, plus 5 for film shoots) as OpenCode subagents in `~/.config/opencode/agents`. OpenCode also finds the skill in `~/.claude/skills` and `~/.agents/skills`, so one copy can serve Claude Code, Codex and OpenCode. It runs with any model OpenCode supports. The scripts behave the same with every model; following the long road, writing film code and checking frames by eye (this needs a model that sees images) go better with bigger models.

**In Cursor, or anything else that reads `~/.agents/skills`** (Codex and OpenCode do too):

```sh
git clone --depth 1 -b agents https://github.com/shihaanhussain/odysseus ~/.agents/skills/odysseus
```

**In a chat that takes skill uploads, such as ChatGPT:** upload [odysseus.zip](https://github.com/shihaanhussain/odysseus/raw/skill/odysseus.zip). In ChatGPT, add it under Skills (Add, then Upload) and use it in **Work** mode. Plain Chat mode does not run skills. Search, prompts, plans and films all work there. With no browser in its workspace, films drawn with kit.js render on a canvas from npm instead.

**No skill support?** Any assistant that can run commands can use the scripts. Tell it to read `SKILL.md` in that folder.

**A host that takes MCP servers (optional):** `plugin/mcp/server.mjs` offers six of the scripts as tools over stdio (search and prompts, the first look-around, project status, the agents, a brain note, the film checks). Nothing loads it by default and the skill works fully without it. To add it, run `npm install` once in `plugin/mcp`, then `claude mcp add odysseus -- node <full path>/plugin/mcp/server.mjs`, or the same entry in another host's MCP config. It spends no credits.

</details>

**To make films** you also need Node 18 or newer, ffmpeg, and Chrome, Edge or Chromium. `node scripts/doctor.mjs` checks for them. The scripts install nothing, work with the network off, and are tested on Windows, macOS and Linux with every push.

## Things to ask for

| You say | You get |
|---|---|
| *A lighthouse keeper in the Warli style* | A detailed prompt and its negative, or the picture if you have an image tool connected |
| *Which styles suit a sad bedtime story?* | A few that fit, each with a link to see it |
| *A street market, drawn like Warli but lit like film noir* | One prompt that mixes two styles |
| *A 30 second stick figure video about why you cannot tickle yourself* | A finished MP4 with sound |
| *Turn these four photos into a cyanotype film* | Your pictures, built on screen the way that style is made |
| *Surprise me* | Styles you did not know existed |

You don't need the exact name. "naruto", "watercolour", "claymaton" and "make it look like an old map" all find something.

In light mode, the voice is your Fish Audio or ElevenLabs voice if you have one. If not, you pick a free one: the voice built into your computer, or Kokoro. A "Made with Odysseus" line sits at the end of the description; delete it if you like.

## Films made with it

Drawn in code from the style's own plan, with sound. No video model and no credits. Click one to play it.

<table><tr><td width="33%"><a href="https://odysseus.click/films/stickman.mp4"><img src="docs/films/stickman.gif" width="100%" alt="Why you cannot tickle yourself"></a><br><b>Stick figure</b><br>Why you cannot tickle yourself</td><td width="33%"><a href="https://odysseus.click/films/watercolor.mp4"><img src="docs/films/watercolor.gif" width="100%" alt="A harbour painted wet into wet"></a><br><b>Watercolor</b><br>A harbour painted wet into wet</td><td width="33%"><a href="https://odysseus.click/films/pixel.mp4"><img src="docs/films/pixel.gif" width="100%" alt="Coins make coins"></a><br><b>Pixel-game explainer</b><br>Coins make coins</td></tr><tr><td width="33%"><a href="https://odysseus.click/films/clay.mp4"><img src="docs/films/clay.gif" width="100%" alt="Waiting for toast"></a><br><b>Claymation</b><br>Waiting for toast</td><td width="33%"><a href="https://odysseus.click/films/woodblock.mp4"><img src="docs/films/woodblock.gif" width="100%" alt="A wave is printed, then breaks"></a><br><b>Ukiyo-e woodblock</b><br>A wave is printed, then breaks</td><td width="33%"><a href="https://odysseus.click/films/noir.mp4"><img src="docs/films/noir.gif" width="100%" alt="Heels stop outside"></a><br><b>Film noir</b><br>Heels stop outside</td></tr></table>

[See all 28 films](FILMS.md) · [The launch film](https://odysseus.click/films/launch.mp4) · [How each picture builds](https://odysseus.click/films/six.mp4)

## A few styles

<table>
<tr><td align="center" width="33%"><a href="https://odysseus.click/styles/warli/"><img src="docs/img/warli.jpg" alt="Warli"><br>Warli</a></td><td align="center" width="33%"><a href="https://odysseus.click/styles/stained-glass/"><img src="docs/img/stained-glass.jpg" alt="Stained Glass"><br>Stained Glass</a></td><td align="center" width="33%"><a href="https://odysseus.click/styles/paper-cut/"><img src="docs/img/paper-cut.jpg" alt="Paper-cut"><br>Paper-cut</a></td></tr>
<tr><td align="center" width="33%"><a href="https://odysseus.click/styles/wool/"><img src="docs/img/wool.jpg" alt="Wool"><br>Wool</a></td><td align="center" width="33%"><a href="https://odysseus.click/styles/cyanotype/"><img src="docs/img/cyanotype.jpg" alt="Cyanotype"><br>Cyanotype</a></td><td align="center" width="33%"><a href="https://odysseus.click/styles/synthwave/"><img src="docs/img/synthwave.jpg" alt="Synthwave"><br>Synthwave</a></td></tr>
<tr><td align="center" width="33%"><a href="https://odysseus.click/styles/azulejo/"><img src="docs/img/azulejo.jpg" alt="Azulejo"><br>Azulejo</a></td><td align="center" width="33%"><a href="https://odysseus.click/styles/sashiko/"><img src="docs/img/sashiko.jpg" alt="Sashiko"><br>Sashiko</a></td><td align="center" width="33%"><a href="https://odysseus.click/styles/isometric/"><img src="docs/img/isometric.jpg" alt="Isometric"><br>Isometric</a></td></tr>
</table>

Every style has a detailed prompt, a negative prompt and a video plan, in plain text that works with any image model. [See all 5,110 in the gallery](https://odysseus.click/), or take the [data](data/styles.json).

<details><summary><b>How many styles are in each section</b></summary>

| Section | Styles |
|---|--:|
| Explainer | 643 |
| Direction | 69 |
| Video editing | 107 |
| Camera and shots | 205 |
| Lighting | 298 |
| Thumbnails and covers | 22 |
| Animation | 562 |
| Film and documentary | 205 |
| Painting and illustration | 353 |
| History and world art | 364 |
| Architecture and interiors | 206 |
| Fashion and subcultures | 81 |
| Traditional crafts | 236 |
| Print and graphic design | 154 |
| Data, maps and diagrams | 153 |
| Photography | 144 |
| Games | 186 |
| 3D and miniature | 129 |
| Light, motion and effects | 147 |
| Internet and culture | 377 |
| Memes | 242 |
| Horror | 148 |
| Storytelling | 79 |

</details>

## What to expect

- Styles that can be drawn (stick figure, silhouette, pixel, blueprint, map, print and many more) are free.
- Clay, puppets, live action and detailed anime look best with a video model. The skill quotes the price first. Without one, it moves layers of a still, which is simpler.
- Every style has a hand-written plan and hand-written picture notes.
- An automatic check rendered the film command for every style. None comes out blank, and all but two very dark game styles (`atari-blocks`, `vector-arcade`) move as much as it asks. The films shown above were also checked by eye, from start to finish.
- The film command moves pictures with a camera, depth and a build. It does not make a character walk or talk. For that, the skill draws the scene in code or uses a video model.

## Learn more

- **Guides to read on their own:** [scripts](https://odysseus.click/script-guide/), [camera](https://odysseus.click/camera-guide/), [editing](https://odysseus.click/editing-guide/), [sound](https://odysseus.click/sound-guide/) and [avoiding the AI look](https://odysseus.click/no-slop-guide/).
- **Everything inside:** every tool, the scripts and the data format are in [FEATURES.md](FEATURES.md). What comes next is in the [roadmap](ROADMAP.md).
- **Help out:** [CONTRIBUTING.md](CONTRIBUTING.md) shows how to fix a style or a script. You don't have to write code.

## How the pictures were made

All pictures are AI-generated, most with GPT Image through Magnific. They illustrate a style. They are not historic works, or the work of any creator, studio or community named here.

Some styles are named after a creator, studio, meme or character. Their pictures use invented subjects, so a picture may show the look without the character you know.

This is a big list, but no list of styles is ever complete. [Suggest one that is missing](../../issues/new/choose).

## Licence and credits

Made by [Shihaan Hussain Irshad](https://github.com/shihaanhussain).

Code is [MIT](LICENSE). Text and pictures are [CC BY 4.0](LICENSE-CONTENT.md), as far as rights in them exist. See [CREDITS.md](CREDITS.md) for names, trademarks and takedown requests.

Looking for film styles? See [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar), whose gallery inspired this one. None of its styles, text or films are included here.
