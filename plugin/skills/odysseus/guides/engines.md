# Free tools to make it: which is good for which

Read this when the maker asks which free or open-source tool to use, when `ways.mjs` or `advise.mjs` offers a local route, or before installing anything big. Show the two or three that fit the look (one line each: what it is good at, what it costs in time and disk, whether Claude can drive it), recommend one, and let the maker pick. Never install without a yes, and only from the official link.

Licences and prices change; these were checked on the date in `scripts/fresh.json` ("Free tool licences"). Check the official page before telling a company it is free for them.

<!-- contents -->
**Contents:** A method guide for each tool · 3D: worlds, characters, cameras · 2D animation and motion graphics · Editing, compositing, finishing · Characters, motion and capture · Other Claude skills that make films · Connectors and helper skills around the film · How to offer them
<!-- /contents -->

## A method guide for each tool

Each has when to use it and not, the licence and install, how Claude drives it, the method step by step, the pitfalls, and the styles it makes best. Read the one for the tool the maker picked before the first step.

- 3D: `guides/tools/blender.md` (and `guides/blender.md` for one filmed shot), `guides/tools/unreal.md`, `guides/tools/godot.md`, `guides/tools/bevy.md`, `guides/tools/threejs.md` (the built-in route: HTML canvas, JavaScript, a headless browser, ffmpeg) with `guides/tools/three-quarks.md` for sparks, smoke and trails, `guides/tools/unity.md`
- 2D and motion graphics: `guides/remotion.md`, `guides/tools/hyperframes.md`, `guides/tools/motion-canvas.md`, `guides/tools/manim.md`, `guides/tools/synfig.md`, `guides/tools/opentoonz.md`, `guides/tools/krita.md`, `guides/tools/pencil2d.md`, `guides/tools/grease-pencil.md`, `guides/tools/rough.md`, `guides/tools/lottie.md`, `guides/tools/line-art-animation.md`, `guides/tools/sakuga-vfx.md`, `guides/tools/gsap.md`, `guides/tools/theatre.md`
- Editing and finishing: `guides/tools/ffmpeg.md`, `guides/tools/resolve.md`, `guides/tools/kdenlive-shotcut.md`, `guides/tools/natron.md`, `guides/tools/video-use.md`, `guides/tools/scarlet.md`, `guides/tools/openscreen.md`
- AI on the maker's own graphics card (ComfyUI, stable-diffusion.cpp; open image, video and music models, no credits): `guides/local-ai.md`
- Characters and motion: `guides/tools/mpfb.md`, `guides/tools/meshy.md`, `guides/tools/mixamo.md`, `guides/tools/metahuman.md`, `guides/tools/rhubarb.md`

## 3D: worlds, characters, cameras

| Tool | Licence and cost | Best for | Weak at | Claude can drive it | Size and speed |
|---|---|---|---|---|---|
| **Blender** | Free and open source (GPL), for anyone, any use | Explainers and Shorts in 3D: hero objects, x-rays, cutaways, inked or toon 3D, sets the camera flies through, the "Blender shots" styles. The safe default | Real-time; very large open worlds; it renders slowly (Cycles tens of seconds a frame) | Yes: a Blender MCP connector, or a Python script it writes for the maker to run, or `blender -b` from the command line | About 400 MB; a graphics card helps a lot. `guides/blender.md` |
| **Unreal Engine 5** | Free to use; source available, not open source. Free for people and companies under $1M a year; film, TV and other linear video pay no royalty; larger non-game companies pay a seat fee | Near-real worlds rendered in real time (Lumen light, Nanite detail), big environments, MetaHuman near-real people, a virtual camera, Movie Render Queue for final frames. Fast once built: seconds a frame or less | Setup weight; needs a strong graphics card; stylised 2D or inked looks take work; files are big | Yes: Epic's Unreal MCP inside the editor, community MCP servers, and built-in Python | 50 to 100+ GB with content; a recent graphics card with 8 GB or more |
| **Godot** | Free and open source (MIT) | Light real-time 3D and 2D, simple game-like scenes, stylised low-poly, an interactive piece | Film-quality light; few film tools | Through its script language and the command line; community MCP servers exist | Under 200 MB; runs on modest machines |
| **Bevy (Rust)** | Free and open source (MIT or Apache) | Developers who write Rust: procedural, data-driven or generative 3D rendered from code, the same every run | No editor, young and changing every release (0.20 in October 2026), few film tools | Yes, as code: Claude writes the Rust; slow to compile the first time | Needs the Rust toolchain (a few GB with builds) |
| **three.js (built in)** | Free and open source (MIT) | 3D in the browser rendered by this skill (`film.mjs`, `kit.js`) with no install: procedural shapes for drawn looks, and with free CC0 models, an HDRI sky, the Water example and a heightmap ground, near-real outdoor shots (a truck on a beach, a dragon over the sea) with no Blender (`guides/tools/threejs.md`, "Models and worlds") | Film-lit interiors with soft bounced light; near-real people; procedural shapes with default light read as a toy | Yes, it is what this skill already uses | Nothing to install |
| **Unity** | Free (Personal) under $200,000 a year in revenue and funding; not open source | Real-time stylised 3D if the maker already knows it; Timeline and Recorder for frames | Not worth learning only for video when Blender or Unreal fit | Community MCP servers exist | Several GB |
| **Gaussian splatting** (nerfstudio to train, SuperSplat to view and edit) | nerfstudio open source (Apache); SuperSplat open source (MIT) | A real room, street or landscape filmed on a phone, turned into a 3D scene any camera can fly through: an FPV fly-through or a 360 orbit of a real place, with no modelling | Anything drawn, inked or toon: a splat is a photograph in 3D and breaks a drawn world's look (the look gate refuses it there); moving people; thin or shiny things | Yes, from the command line (nerfstudio trains, exports a `.ply`); Blender and three.js have splat viewers | Training wants a graphics card with 8 GB or more and a few minutes to an hour a scene |
| **Material Maker** | Open source (MIT) | Procedural textures (stone, wood, cloth, paper grain) exported as maps for Blender or a game: texture for a built set with no photo and no AI picture | Hand-painted looks; a texture that must match a reference exactly | Partly: graphs are files it can write, but most work is done in its window | Small; runs on modest machines |

**Making a game, not a film:** the models still come from Blender, the game runs in Godot, Unity, Unreal or Bevy; budgets, LODs, collision and export settings are in `guides/game.md`.

**Choosing:** a stylised, inked, toon or explainer 3D shot: **Blender**. Near-real people, big real-time worlds, many shots of one environment: **Unreal**. Something light or interactive: **Godot**. The maker writes Rust and wants it all in code: **Bevy**. No install at all, or an outdoor near-real shot of a vehicle, creature or landscape from free models: the built-in **three.js** route. Already a Unity user: Unity. A real place the camera flies through (a fly-through or orbit of a room, street or landscape the maker can film): **Gaussian splatting**, never in a drawn world.

## 2D animation and motion graphics

| Tool | Licence | Best for |
|---|---|---|
| **Remotion** | Free for people and small companies; larger companies need a company licence | 2D motion, captions, maps, charts and explainers written as React, rendered exactly. `guides/remotion.md` |
| **HyperFrames** | Free | HTML pages turned into video, quick motion graphics |
| **A code model writes the film** | Free with the model you have | One HTML page per film written by a code model from `make.mjs --code` (one material, one idea per scene, cut to the bar), recorded to video: `guides/code-film.md` |
| **Motion Canvas** | Open source (MIT) | Code-made explainer animation in TypeScript, precise timing to a voice |
| **Manim** | Open source (MIT) | Maths and science diagrams that draw and transform |
| **Synfig** | Open source (GPL) | Vector cut-out and tweened 2D characters |
| **OpenToonz** | Open source (BSD) | Traditional frame-by-frame and cut-out 2D animation, used on studio features |
| **Krita** | Open source (GPL) | Painted frames, backgrounds and hand-drawn animation |
| **Pencil2D** | Open source (GPL) | Simple hand-drawn 2D animation for beginners |
| **Blender Grease Pencil** | Open source (GPL) | Drawn 2D inside 3D space: a 2D look with a real camera |
| **Rough.js** | Open source (MIT) | Any line, box, chart or map drawn as if by hand, inside the built-in kit |
| **Lottie (lottie-web)** | Open source (MIT); each animation has its own licence | Ready-made After Effects vector animations played frame-exact in a code film |
| **line-art-animation** | Open source (MIT), a Claude plugin | Ink-on-paper figures that walk, ride and react, scenes from day to night, in SVG |
| **GSAP** | Free with every plugin, under its own licence (not open source) | Smooth eased timelines for titles, icons, lines and morphs; the engine inside HyperFrames |
| **Theatre.js** | Open source (Apache) | A keyframe and curve editor in the browser, for a maker who wants to set timing by hand on a three.js or HTML shot |
| **Sakuga VFX** | Open source (MIT) | App screens whose buttons and toggles react like anime: smoke, impact bursts, lettering |

## Editing, compositing, finishing

| Tool | Licence | Best for |
|---|---|---|
| **ffmpeg** | Open source | Every join, encode and level in this skill; the assistant runs it |
| **DaVinci Resolve (free)** | Free, not open source | A hand edit, colour grade and sound mix at a professional level |
| **Kdenlive**, **Shotcut** | Open source (GPL) | A lighter free editor for a hand pass |
| **Natron** | Open source (GPL) | Node compositing: keying, tracking, layering effects |
| **video-use** | Open source (MIT); its speech-to-text uses a paid ElevenLabs key | A folder of raw takes cut in the chat: filler, dead air, grade, captions, overlays, a self-check |
| **Scarlet** | Open source (MIT), desktop app | The same cut in an app the maker watches, using their own Claude plan; good for long recordings |
| **OpenScreen** | Open source (MIT), desktop app with a command line | Screen recordings made into polished demos: cursor zoom, click effects, webcam bubble, captions |

## Characters, motion and capture

| Tool | Licence | Best for |
|---|---|---|
| **MPFB (MakeHuman for Blender)** | Open source | Quick base human bodies to dress and pose in Blender |
| **Mixamo** | Free, not open source | Auto-rigging and stock body motions for 3D characters |
| **MetaHuman** | Free with Unreal | Near-real faces and bodies inside Unreal |
| **Rhubarb Lip Sync** | Open source | Mouth shapes timed to a voice, for drawn or 3D characters |
| **MediaPipe** | Open source (Apache) | Body, hand and face points from an ordinary webcam video: the maker acts a move and a rigged Blender or three.js character copies it. Light, runs on any machine |
| **FreeMoCap** | Open source (AGPL: fine for making videos; a service built on it must share its code) | Fuller motion capture from one or more webcams, exported for Blender. Needs a decent graphics card |
| **Cascadeur** | Free tier, not open source (check its current terms before using it for paid work) | Keyframing with physics: jumps, falls and hits that land with real weight on a rigged character |
| **Rive** | Runtimes open source (MIT); the editor is a paid product | Interactive vector characters with state machines (blink, talk, react) |

**Only with a rig.** MediaPipe, FreeMoCap and Cascadeur drive a character that has a skeleton (MPFB, Mixamo or your own rig). Flat painted cutouts, like the inked explainers' cast, have nothing for them to move: there, a cutout swap or Rhubarb mouth shapes do the job.

## Other Claude skills that make films

Each brings its own method; this skill can run the road (idea, script, checks, posting) and hand the build to one of them. `node scripts/toolbox.mjs pick` chooses among the skills a maker has installed (`parts/loop.md`, "Too many skills"). All are free.

| Skill | Licence | Makes |
|---|---|---|
| **claude-animation-skills** (artemnovitckii) | MIT | Eleven reel looks with no footage: low-poly, voxel blocks, 3D cartoon explainer, a Kurzgesagt-like look and more |
| **claude-animated-shorts** (mromidev) | MIT | Story shorts with 2D characters in a three.js 3D world, rendered with Remotion |
| **mg-styles-15** (Vincentwei1021) | MIT | Fifteen motion-design styles, each with its prompt and full source to learn from |
| **rossark-motion-skill** (rossark0) | MIT | Any SVG (a logo, an icon, a drawing) brought to life at 60 fps, faces and bodies included |
| **anidoodle** (alexgreensh) | Apache | Hand-drawn-looking illustration, loops and scored films written as code |
| **Remotion Skills** (remotion-dev) | Remotion licence: free for people, non-profits and companies of up to 3 employees; larger companies buy a company licence | Remotion's own rules for agents (`guides/remotion.md` covers the essentials) |
| **blender-skills** (EL4CTEO) | MIT | Not films on its own: 28 Blender 5 skills (toon, rigging, animation, light, weather, render, asset checks) that make every Blender step here more reliable (`guides/tools/blender.md`) |
| **Motion Design Skill** (LottieFiles) | MIT | Timing, easing and choreography rules for any motion (the animation principles made practical), with an optional export to MP4, GIF or Lottie |
| **anatomy** (wheresryan22) | MIT | Interactive isometric cutaways of machines and systems in SVG (optional WebGL and 3D): "how it works" explainer beats, recorded with `render.mjs` |
| **line-art-animation** | MIT | Ink figures that walk and react (`guides/tools/line-art-animation.md`) |

## Connectors and helper skills around the film

Not film tools, but they help a stage. Offer one only when that stage needs it; most makers need none of them.

| Tool | Licence | Helps with | Not for |
|---|---|---|---|
| **BlenderKit** | Add-on open source (GPL); some assets free, a paid plan for the rest | Ready-made models, materials and HDRI skies dropped into a Blender set (`guides/tools/blender.md`) | Anything outside Blender; assets used without checking their licence |
| **Kubai Icons** (kubai087) | Icons MIT; the skill itself source-available (no selling, no changed copies) | Animated icons in one matching style, and 5,300 ready icons for labels, lists and end cards | Characters and scenes |
| **Blender MCP** (ahujasid/mcp-for-blender) | Open source (GPL), community add-on | Claude building and changing scenes in the open Blender (`guides/tools/blender.md`) | Anything outside Blender |
| **Playwright** | Open source (Apache) | The headless browser this skill can render with; also reading sites for research | It is already the fallback in `render.mjs` |
| **chrome-devtools-mcp** | Open source (Apache) | Finding why a `film.html` page breaks (console errors, slow frames) | Rendering films |
| **claude-video** (bradautomates, the `/watch` skill) | MIT | Watching any video: scene-change frames, captions or a transcript, optionally Gemini watching it. Odysseus uses it to look at a reference before `brain.mjs analyze` and at every finished cut. Install: `/plugin marketplace add bradautomates/claude-video` then `/plugin install watch@claude-video` | Measuring cuts and pace: `brain.mjs analyze` keeps those numbers |
| **claude-video-effects** (Vibha-Ramprakash, `/effects`) | PolyForm Shield: free for the maker's own videos and client work; never bundled or resold | 56 talking-head effects run locally with ffmpeg (words behind the head, spotlight, tier list, comment box, speed ramp), face kept clear. A draft to check, with no sound or captions | Anything but a person talking to camera |
| **Competitive Ads Extractor** (awesome-claude-skills) | Free, open source | The ad stage: pulling a rival's live ads from the public ad libraries to study their offer, hook and picture before writing ours (`guides/kits.md`) | Copying an ad: take the angle they missed, never their words or pictures |
| **MarkItDown** | Open source (MIT) | Research: PDFs, Word, slides and spreadsheets turned into clean text for the fact sheet | Pictures and films |
| **Figma Context MCP** | Open source (MIT) | Reading a maker's Figma frames for thumbnails, brand kits or UI shown in a film | Animation |
| **Taste Skill**, **UI UX Pro Max**, **Impeccable**, **Magic MCP** | Open source | Websites and app screens: a landing page, a link-in-bio page, a fictional app's screens to record | Films: those follow `guides/no-slop.md` and the style's plan |
| **claude-mem**, **graphify**, **codegraph**, **repomix** | Open source | Memory and maps of code projects | Films: Odysseus keeps its own memory in the brain (`brain.mjs`) |
| **superpowers**, **Anthropic Skills**, **agent-skills**, **agentic-awesome-skills** | Open source (Anthropic Skills: check each skill's licence) | Coding method and general skills | Choosing among installed skills: use `toolbox.mjs` (`parts/loop.md`, "Too many skills") |

## How to offer them

1. Run `node scripts/ways.mjs --look 2d|3d|real` and `node scripts/advise.mjs <project>`; they say what is already installed.
2. Give two or three that fit the look, the machine and the maker's time, with this guide's line for each, and recommend one: what is already here wins a tie.
3. Say what each will cost: disk, render time, learning, and any licence limit that applies to the maker (a company over $1M on Unreal, over $200,000 on Unity, a larger company on Remotion).
4. Install only after a yes, from the official link, and test it on one shot before the whole film.
