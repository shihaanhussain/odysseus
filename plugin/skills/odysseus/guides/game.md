# Making a game with Blender and Claude

Claude builds the models in Blender through the Blender connector (`guides/blender.md`, "The route"), and the game itself runs in an engine. A model for a game has rules a film shot never has. It is seen from every side, at any distance, many times a second, so it needs a size budget, simpler copies for far away, invisible shapes to bump into, and a clean export. This guide covers that road. The look still comes from a library style, so the game and its trailer match.

<!-- contents -->
**Contents:** Pick the engine first · The order: play first, pretty later · Budgets (triangles) · The parts a game model needs · Export settings · Check a model in Blender before export · The genre decides what to stress · Credit · Game art in a film · Make the game: a playable page, checked by playing it
<!-- /contents -->

## Pick the engine first

| Engine | Cost | Pick it when | Format from Blender |
|---|---|---|---|
| **Godot 4** (default) | Free and open source (MIT), no royalties | A first game, 2D or 3D, small team, any platform | GLB |
| **Unity** | Free tier, then paid seats | Mobile, a big asset store, many tutorials | GLB for still models, FBX for characters and animation |
| **Unreal** | Free until the game earns a set amount, then a royalty | Near-real 3D, big worlds | FBX |
| **Bevy** | Free and open source | A game written in Rust code | GLB |

Godot is the default (free and open source first), and it suits Claude well because scenes and scripts are plain text files. Write the engine in `brief.md` before the first model: the units, the forward direction and the naming all depend on it.

## The order: play first, pretty later

1. **Grey box.** Build every level from plain boxes and capsules at true size (1 Blender unit = 1 metre), export it, and walk it in the engine. Jump gaps, door widths and the camera's distance are decided here, because a gap that is wrong in the mesh is wrong in the game.
2. **Lock the camera distance.** It sets every budget below. A top-down game sees nothing up close, while a first-person game sees everything.
3. **One hero model all the way through** (model, UVs, textures, LODs, collision, export, test in the engine) before making the rest. That run finds every pipeline mistake once.
4. **Then the rest**, in kits of pieces that snap to one grid (2 m walls, 1 m floor tiles), so a level is assembled, not modelled.
5. **The trailer and the store clips** come from the same models, through the film road (`guides/blender.md`).

## Budgets (triangles)

Defaults for PC and console; halve them for mobile and Switch; a low-poly or toon style can go far lower.

| Thing | Close and important | Normal | Far or small |
|---|---|---|---|
| Prop | 15k–50k (held in hand) | 5k–15k | 100–5k |
| Character | 50k–100k (the player) | 20k–40k (other people) | 5k–10k (crowds) |
| Vehicle | 30k–80k (drivable) | | 5k–15k (background) |
| Level piece | 5k–20k (a landmark) | 200–800 (a 2 m wall) | 100–400 (a floor tile) |
| Tree or rock | 5k–15k (realistic tree) | 1k–5k (rock) | cards or impostors far away |

Textures: 512 for small props, 1024 or 2048 for most things, 4096 only for the player and landmarks. Keep one to three materials per model, because every material is a separate draw for the engine.

## The parts a game model needs

- **Clean shape.** Applied scale and rotation, the origin where it touches the floor or where it is held, no loose bits, no faces inside faces, normals facing out.
- **UVs.** No overlaps unless mirrored on purpose, seams on hidden edges, and the same texel density across the model (a crate does not get sharper pixels than the wall behind it). Add a second UV channel if the engine bakes light.
- **LODs** (simpler copies for distance): LOD0 is full detail; LOD1 has about half the triangles and keeps the big forms; LOD2 has 15–30 % and keeps the silhouette; LOD3 has 5–10 %, a blob or a flat card. Check each one from the distance it is used at. Name them `SM_Name_LOD0`, `_LOD1` and so on.
- **Collision** (invisible shapes the player bumps into): boxes, capsules and spheres where they fit, a few convex pieces for odd shapes, never the detailed mesh. Make them slightly smaller than the model, closed with no holes, and with scale applied. For Unreal, name them `UCX_SM_Name_01`. Test that the player cannot fall through anything or hit an invisible wall.
- **Names:** `SM_` for a still model, `SK_` for a skinned one, `MAT_` for a material, `AN_` for an animation clip, and a collection for each asset.
- **Characters:** a T-pose or an A-pose, the root bone at the origin, one clip per action (idle, walk, run, jump), and root motion written down if it is used (`guides/characters.md` for the look).

## Export settings

| To | Settings |
|---|---|
| Godot (GLB) | +Y up, apply modifiers when final, selected objects, animations as named clips |
| Unity (GLB or FBX) | metres, scale 1.0, apply transforms, check the forward direction against a 1 m cube |
| Unreal (FBX) | Apply Scalings "FBX All", -Z forward, Y up, smoothing "Face". Unreal works in centimetres: measure a known edge after import |

Always import a 1 m reference cube with the first export, and check the scale, the pivot, the materials, the animations and the collision in the engine before making the next model.

## Check a model in Blender before export

Run this through the Blender connector, with the model selected. It prints what would break in the engine:

```python
import bpy, bmesh
for o in bpy.context.selected_objects:
    if o.type != 'MESH': continue
    bm = bmesh.new(); bm.from_mesh(o.data)
    tris = sum(len(f.verts) - 2 for f in bm.faces)
    loose = sum(1 for v in bm.verts if not v.link_edges)
    nonman = sum(1 for e in bm.edges if not e.is_manifold)
    print(o.name, f"tris={tris}", f"materials={len(o.material_slots)}",
          f"uv={'yes' if o.data.uv_layers else 'NO'}",
          f"scale={'ok' if tuple(round(s,4) for s in o.scale)==(1,1,1) else 'NOT APPLIED'}",
          f"loose={loose}", f"open_edges={nonman}")
    bm.free()
```

It passes when the triangles are inside the budget, there are 1 to 3 materials, there is a UV map, the scale is applied, and the loose and open counts are 0 (open edges are fine only on cards and leaves).

## The genre decides what to stress

- **Platformer or puzzle:** the things you can touch stand out in shape and colour from the scenery, hazards have one colour of their own, and jump distances are true in the mesh.
- **Shooter or action:** cover reads at a glance, enemies stand out from the background, and collision follows the cover.
- **Horror:** darkness with one readable light, and fewer, better props (story clusters, `guides/blender.md`).
- **Open world:** kits, scatter (`guides/blender.md`) and strict LODs, because the distance is huge.
- **Racing:** the road surface and its edges come first; the scenery is far away and cheap.

## Credit

The budgets, LOD steps, collision rules and export settings follow common game-art practice, as gathered in arjun988/blender-skills (MIT), here in our own words and checked against the engines' own documentation habits (measure after import, a reference cube).

## Game art in a film

Pixel art, sprites and game tiles also make films: a Minecraft-style short, a retro game look, a game trailer. `sprites.mjs` turns game art into film parts.

- **Sprite sheets:** `node scripts/sprites.mjs sheet <frames> --cols 8` packs animation frames into one sheet with a map of where each frame sits (for an engine or a web page). `slice sheet.png --size 32x32` cuts a sheet back into frames to animate in a film. Scale pixel art up with nearest-neighbour so the pixels stay sharp.
- **Voxels:** `node scripts/sprites.mjs voxel art.png` raises pixel art into a 3D model, one block per solid pixel, with its colours. Light it and move the camera around it in Blender (guides/blender.md).
- **Isometric tiles:** `node scripts/sprites.mjs iso tile.png` turns a square top-down tile into the 2:1 diamond of city-builder and strategy games, for sets built from tiles.
- **Drawing by hand:** the free pixel editors (Pixelorama, LibreSprite, PixiEditor) export frames that go straight into `sheet` or a film.

Built from: [Orama-Interactive/VoxeloramaExtension](https://github.com/Orama-Interactive/VoxeloramaExtension) (MIT), pixel art to voxels; [0xheycat/isometric-game-skills](https://github.com/0xheycat/isometric-game-skills) (MIT), isometric tiles; ideas only: [brunocpf/spritekiln](https://github.com/brunocpf/spritekiln) (GPL-3.0), sprite sheets and tilesets.

For blocky game-world story Shorts (walk speeds, 9:16 framing in blocks, light by beat, Blender traps) and block diorama story reels, see `guides/style-kits.md`.

Roblox story Shorts filmed in Roblox Studio (places, R6 cast, drawn faces, camera numbers, frame capture, checks): `guides/roblox.md`.

## Make the game: a playable page, checked by playing it

For a small game that goes with a film (a playable teaser, a web game for a channel, a game whose trailer is the video), make it as one browser page and check every promise by playing it.

1. **Brief.** Ask the maker, all at once: the title, the genre, the goal, the controls and how you lose. `node scripts/play.mjs brief <project> --title ... --genre ... --goal ... --controls ... --lose ...` writes `game/brief.md`, one line per promise.
2. **Build** `game/index.html` as one page in the film's look: the chosen style's palette and prompts (`styles.json`), its own drawn or pixel sprites (`pixelcore` for pixel art), no stock UI. It sets `window.play = { state() { return { ... } } }` with the numbers the checks read (position, score, lives, won), and `window.film = { ready: Promise.resolve() }`.
3. **Give each line its check:** `- [ ] Right arrow moves the hero | keys: ArrowRight x20 | expect: s.x > s0.x`. `s0` is the state before the keys, `s` after. "Name xN" holds a key for N frames.
4. **Play it.** `node scripts/play.mjs test <project>` opens the page fresh for each line in a headless browser, presses the keys, screenshots the result and marks the line BUILT, BROKEN or MISSING; the brief is ticked and `game/playtest.md` written. It exits 2 while any line is not built.
5. **Trailer from real play.** `node scripts/play.mjs record <project> --keys "ArrowRight x60, Space, ArrowRight x30"` records real play to `game/play.mp4` for the trailer's edit. Never cut a game trailer from mock-ups.

Built from: [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) (MIT): a game brief whose lines are checked off by playing the build.
