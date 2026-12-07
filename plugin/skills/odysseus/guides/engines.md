# Free tools to make it: which is good for which

Read this when the maker asks which free or open-source tool to use, when `ways.mjs` or `advise.mjs` offers a local route, or before installing anything big. Show the two or three that fit the look (one line each: what it is good at, what it costs in time and disk, whether Claude can drive it), recommend one, and let the maker pick. Never install without a yes, and only from the official link.

Licences and prices change; these were checked on the date in `scripts/fresh.json` ("Free tool licences"). Check the official page before telling a company it is free for them.

## A method guide for each tool

Each has when to use it and not, the licence and install, how Claude drives it, the method step by step, the pitfalls, and the styles it makes best. Read the one for the tool the maker picked before the first step.

- 3D: `guides/tools/blender.md` (and `guides/blender.md` for one filmed shot), `guides/tools/unreal.md`, `guides/tools/godot.md`, `guides/tools/bevy.md`, `guides/tools/threejs.md` (the built-in route: HTML canvas, JavaScript, a headless browser, ffmpeg), `guides/tools/unity.md`
- 2D and motion graphics: `guides/remotion.md`, `guides/tools/hyperframes.md`, `guides/tools/motion-canvas.md`, `guides/tools/manim.md`, `guides/tools/synfig.md`, `guides/tools/opentoonz.md`, `guides/tools/krita.md`, `guides/tools/pencil2d.md`, `guides/tools/grease-pencil.md`
- Editing and finishing: `guides/tools/ffmpeg.md`, `guides/tools/resolve.md`, `guides/tools/kdenlive-shotcut.md`, `guides/tools/natron.md`
- Characters and motion: `guides/tools/mpfb.md`, `guides/tools/mixamo.md`, `guides/tools/metahuman.md`, `guides/tools/rhubarb.md`

## 3D: worlds, characters, cameras

| Tool | Licence and cost | Best for | Weak at | Claude can drive it | Size and speed |
|---|---|---|---|---|---|
| **Blender** | Free and open source (GPL), for anyone, any use | Explainers and Shorts in 3D: hero objects, x-rays, cutaways, inked or toon 3D, sets the camera flies through, the "Blender shots" styles. The safe default | Real-time; very large open worlds; it renders slowly (Cycles tens of seconds a frame) | Yes: a Blender MCP connector, or a Python script it writes for the maker to run, or `blender -b` from the command line | About 400 MB; a graphics card helps a lot. `guides/blender.md` |
| **Unreal Engine 5** | Free to use; source available, not open source. Free for people and companies under $1M a year; film, TV and other linear video pay no royalty; larger non-game companies pay a seat fee | Near-real worlds rendered in real time (Lumen light, Nanite detail), big environments, MetaHuman near-real people, a virtual camera, Movie Render Queue for final frames. Fast once built: seconds a frame or less | Setup weight; needs a strong graphics card; stylised 2D or inked looks take work; files are big | Yes: Epic's Unreal MCP inside the editor, community MCP servers, and built-in Python | 50 to 100+ GB with content; a recent graphics card with 8 GB or more |
| **Godot** | Free and open source (MIT) | Light real-time 3D and 2D, simple game-like scenes, stylised low-poly, an interactive piece | Film-quality light; few film tools | Through its script language and the command line; community MCP servers exist | Under 200 MB; runs on modest machines |
| **Bevy (Rust)** | Free and open source (MIT or Apache) | Developers who write Rust: procedural, data-driven or generative 3D rendered from code, the same every run | No editor, young and changing every release (0.20 in October 2026), few film tools | Yes, as code: Claude writes the Rust; slow to compile the first time | Needs the Rust toolchain (a few GB with builds) |
| **three.js (built in)** | Free and open source (MIT) | Simple 3D in the browser, drawn in code and rendered by this skill (`film.mjs`, `kit.js`) with no install | Polished film light; next to Blender or Unreal it reads as a toy | Yes, it is what this skill already uses | Nothing to install |
| **Unity** | Free (Personal) under $200,000 a year in revenue and funding; not open source | Real-time stylised 3D if the maker already knows it; Timeline and Recorder for frames | Not worth learning only for video when Blender or Unreal fit | Community MCP servers exist | Several GB |

**Choosing:** a stylised, inked, toon or explainer 3D shot: **Blender**. Near-real people, big real-time worlds, many shots of one environment: **Unreal**. Something light or interactive: **Godot**. The maker writes Rust and wants it all in code: **Bevy**. No install at all: the built-in **three.js** route. Already a Unity user: Unity.

## 2D animation and motion graphics

| Tool | Licence | Best for |
|---|---|---|
| **Remotion** | Free for people and small companies; larger companies need a company licence | 2D motion, captions, maps, charts and explainers written as React, rendered exactly. `guides/remotion.md` |
| **HyperFrames** | Free | HTML pages turned into video, quick motion graphics |
| **Motion Canvas** | Open source (MIT) | Code-made explainer animation in TypeScript, precise timing to a voice |
| **Manim** | Open source (MIT) | Maths and science diagrams that draw and transform |
| **Synfig** | Open source (GPL) | Vector cut-out and tweened 2D characters |
| **OpenToonz** | Open source (BSD) | Traditional frame-by-frame and cut-out 2D animation, used on studio features |
| **Krita** | Open source (GPL) | Painted frames, backgrounds and hand-drawn animation |
| **Pencil2D** | Open source (GPL) | Simple hand-drawn 2D animation for beginners |
| **Blender Grease Pencil** | Open source (GPL) | Drawn 2D inside 3D space: a 2D look with a real camera |

## Editing, compositing, finishing

| Tool | Licence | Best for |
|---|---|---|
| **ffmpeg** | Open source | Every join, encode and level in this skill; the assistant runs it |
| **DaVinci Resolve (free)** | Free, not open source | A hand edit, colour grade and sound mix at a professional level |
| **Kdenlive**, **Shotcut** | Open source (GPL) | A lighter free editor for a hand pass |
| **Natron** | Open source (GPL) | Node compositing: keying, tracking, layering effects |

## Characters, motion and capture

| Tool | Licence | Best for |
|---|---|---|
| **MPFB (MakeHuman for Blender)** | Open source | Quick base human bodies to dress and pose in Blender |
| **Mixamo** | Free, not open source | Auto-rigging and stock body motions for 3D characters |
| **MetaHuman** | Free with Unreal | Near-real faces and bodies inside Unreal |
| **Rhubarb Lip Sync** | Open source | Mouth shapes timed to a voice, for drawn or 3D characters |

## How to offer them

1. Run `node scripts/ways.mjs --look 2d|3d|real` and `node scripts/advise.mjs <project>`; they say what is already installed.
2. Give two or three that fit the look, the machine and the maker's time, with this guide's line for each, and recommend one: what is already here wins a tie.
3. Say what each will cost: disk, render time, learning, and any licence limit that applies to the maker (a company over $1M on Unreal, over $200,000 on Unity, a larger company on Remotion).
4. Install only after a yes, from the official link, and test it on one shot before the whole film.
