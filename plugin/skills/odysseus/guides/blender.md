# Blender shots: one 3D shot that looks filmed

Read this before the first Blender call, whenever a shot is built in Blender: the "Blender shots" styles (`find.mjs "blender shots"`), a 3D hero object, an x-ray, a cutaway, an exploded view, a map or globe in 3D, data made physical, a 3D title, a UI widget, or any 3D set in an explainer. It is the method and the fixes in one place. The method in one line: **agree on a picture, build to it, prove it with one still, then render.** The build for each named shot (32 recipes) and six story-Short formats are in `guides/blender-recipes.md`.

<!-- contents -->
**Contents:** The route: what is connected · The key still comes first · The shot brief · House rules · Building it · Making it look filmed · Words, callouts and panels · Camera, light and timing · Special shots · Product shots · Small story shots · A whole Short in Blender · A camera reference for a video model · Blender 5 traps · Test still, then render · The Blender kit · When it is not working · When what the maker sent is not enough · Mistakes already made
<!-- /contents -->

## The route: what is connected

Check the tools before anything else; it decides the route. Say it in one line, do not ask.

| Connected | Route |
|---|---|
| An image tool and Blender (a tool that runs Python inside Blender) | Full route: key still, the maker's yes, build, test still, render |
| Blender only | No generated key still: describe the planned frame in a few lines and get a yes on that; lean harder on the test still |
| An image tool only | Key still and yes, then build with the best tool there is (`kit.js`, three.js, Remotion) and say which rules below it cannot meet (true depth of field, real haze, 4K) |
| Neither, Blender installed | Write the whole build as one Python script the maker pastes into Blender's Scripting tab. End it with `bpy.ops.wm.save_as_mainfile(filepath=...)` and tell the maker to render with Render > Render Animation |

## The key still comes first

The approved still is the contract: fixing a picture costs seconds, finding a wrong look after a three-hour render costs the evening. Quote the image price and wait for a yes (spend.mjs) before making it.

- **Ask once, together.** If the shot cannot be built without something (the exact words on screen, a model of the hero character), ask for it in the same message as the key still. Ask once. For anything else, choose and say what you chose.
- **Write it wide to narrow:** what the picture is ("one frame from a cinematic 3D shot, 16:9"), the setting and backdrop, the subject, the details, then what must not appear (real logos, names, watermarks, extra text).
- **Name things a renderer can build:** materials, textures, the light's direction and colour ("brushed aluminium with fine scratches, soft key from upper left"), not "premium" or "cinematic" alone.
- **One moment:** the hero frame, where the most parts are visible and the idea reads at a glance.
- **Every word on screen in quotes**, with where it sits and what kind of type; read every word in the result, since image models misspell.
- **Several references:** number them and give each one a job ("image 1: layout; image 2: colour and light only").
- **Changes one at a time:** "change only X, keep everything else the same", feeding the last result back in.
- **Keep it buildable.** A still with realistic crowds, flowing hair, splashing liquid or a detailed creature promises what the build may not deliver. Say so before building and agree how it will be handled.
- **Pictures used inside the shot** (labels, covers, screens, photos) are made flat-on, evenly lit, no perspective, no shadows, filling the frame; set a real transparent background when cutting one out.

## The shot brief

Write it before touching Blender; it is the maker's last cheap chance to correct course.

```
Shot: <name>, <seconds> s (<frames> frames), 3840x2160 (or 2160x3840), 30 fps, Cycles
Design: what is in frame and where; every word on screen in quotes
Animation: each move as a bullet with its frame number
Lighting: key, rim, fill, practicals, haze
Finish: grade, bloom, grain, vignette
Assets: the maker's models and pictures, and what each is for
Output: the project folder and what is delivered
Check: one fact anyone can confirm by pausing on a named frame
```

**The Check line** is the shot's own test, written before building: a frame number and something countable or visible there ("at frame 72 only the teal seat is still down", "halfway through, part of the word is still covered", "the dot on the small wheel is back at the top"). If a viewer pausing on that frame cannot see it, the shot has not landed, however good it looks.

A shot that matches no style still has one of eight structures; borrow the nearest style's layout and pitfalls:

| Structure | What defines it | Nearest styles |
|---|---|---|
| Hero object with callouts | One object, dark set, labels on leader lines | Callout hero object, X-ray anatomy 3D, Exploded view, Product turntable |
| Surface from above | Things on a table, map or light box | Case file desk, Light table evidence, War room table |
| Character with graphics | A figure plus panels, words or a card | Detective HUD, Figure adrift, Puppet master hand |
| Big set, small subjects | Scale, repeats, a travelling camera | Giant set tiny figures, Terrain flyover, Crowd statistic |
| Card or screen | A flat designed thing shown as an object | UI scan widget, Collectible card reveal, Retro TV footage |
| Data made physical | Numbers as bars, lines, stacks, people | Data made physical, Money stacks, Crowd statistic |
| Type is the subject | Words or a logo are the shot | Kinetic quote 3D, Logo sting, Shattered glass title |
| Abstract or atmosphere | No subject: mood, texture, motion | Neural network glow, Abstract looping 3D |

The build for each named shot (frame beats, light values, finish values, pitfalls) is in `guides/blender-recipes.md`.

Before the brief, answer seven questions; choose and say the choice for any the maker left open: the one idea in the first second; the subject and whether a model exists; the hero frame; what is behind and around it; where the light comes from and the colour; the one camera move and why; every word on screen and when.

A shot that needs what this method does badly (a realistic human performance, a big fluid or fire simulation, a long take with many events) is reshaped before building: offer the nearest version that will look good, and say why.

## House rules

**Format and pace.** 3840x2160 at 30 fps in Cycles; for 9:16 set 2160x3840 and recompose, never crop. Widgets 3 s (90 frames), shots 4 to 6 s (120 to 180), slow reveals 8 s (240). One idea per shot; things arrive one after another, never all at once. The camera always moves, slowly, with parallax. End on a still moment so the edit has somewhere to cut.

**Shots borrowed at 24 fps.** Some shot prompts are written for 24 fps, six seconds, frames 1 to 144. At our 30 fps the same shot is frames 1 to 180: multiply every frame number by 1.25 and round. A film made at 24 fps stays at 24 fps from the first render to the export; never mix the two in one film.

**Look.** It must read as a filmed scene, never a 3D demo on black: a lit backdrop, a clear key, a thin haze for the subject to sit in (haze can wash a far actor see-through: bring them closer or out of it and check a test still). Characters walk, never slide. Very little grain, a gentle vignette, soft bloom only on bright things. Texture and light carry it: paper fibre, wood grain, worn metal, smudged glass, dust in the air. Key, rim and a little fill; a dark shot still shows the subject's edges.

**Words.** Callouts are thin white leader lines to a small label: a bold line over a lighter one. Interface text in a plain medium sans; titles in a light serif over a bold sans; handwriting is real handwriting (a picture of it if no handwriting font is installed), never a typed font. Words stay steady, readable and inside the frame for the whole move. Cards and labels stay square to the camera. Floating panels are real objects at different depths, so they shift against the subject. At 4K, a label's capital letters stand at least 1.8 % of the frame height. Retro game text uses a pixel font.

**Colour.** From the approved still. With none: a dark base, one accent, one grade over the whole frame. A series shares one palette and one finish.

**Assets.** Never model a hero person, animal or hand from scratch: hand-built ones look childish. Use the maker's model as the outside and build only what is around or inside it. With no model, ask for one (.blend, .fbx, .glb) or agree a treatment that hides the gap: a silhouette, a faceted statue, frosted glass. Props, rooms, paper and panels are fine to build. Every logo, cover, title and name is invented.

**Sound.** The shots are silent; voice, music and effects go on in the edit (sound.mjs, mix.mjs).

## Building it

- Check `bpy.app.version_string` first; look a call up before trusting memory.
- Work in small calls through the connector: one to set up, one for assets, one per group of objects. Never run the full render inside a connector call: it blocks Blender and times out.
- **Project folder:** `<project>/blender/<shot>/` with the `.blend`, `stills/` (test stills), `frames/` (the sequence) and `<shot>_4K.mp4`. Save the `.blend` as soon as the scene exists and before every render.
- **Order:** assets and layout, materials, lights, camera move, element animation, finish. Every move is a keyframe on the timeline so the maker can scrub it.
- **Setup:** Cycles, 3840x2160 at 100%, 30 fps, adaptive sampling, denoising on (with albedo and normal passes), GPU when there is one, PNG frames (a stopped render keeps its finished frames; a movie file does not).
- **View transform at the start.** AgX for lit, filmed looks. Try the look "AgX - Medium High Contrast" for a little more punch, inside try/except TypeError, because older builds do not offer it. Standard for flat, cartoon, game and widget looks.
- **Frames at 30 fps:** 3 s = 90, 4 s = 120, 5 s = 150, 6 s = 180, 8 s = 240.
- **Helpers worth defining once** (connector variables persist between calls):

```python
import bpy
from bpy_extras import anim_utils

def principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")

def surface(name, rgb=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, glow=None, power=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = principled(m)
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if glow:                                   # 4.0+ socket names
        p.inputs["Emission Color"].default_value = (*glow, 1)
        p.inputs["Emission Strength"].default_value = power
    return m

def all_fcurves(ob):
    """4.x: action.fcurves. 5.x: the channelbag for the object's slot."""
    ad = ob.animation_data
    if not (ad and ad.action):
        return []
    if hasattr(ad.action, "fcurves"):
        return list(ad.action.fcurves)
    bag = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot)
    return list(bag.fcurves) if bag else []

def ease(ob, how="EASE_IN_OUT"):
    for fc in all_fcurves(ob):
        for k in fc.keyframe_points:
            k.interpolation, k.easing = "BEZIER", how

def pop(ob, f, size=1.0, frames=14):           # 0 -> 108 % -> 100 %
    for fr, s in ((f, 0), (f + round(frames * 0.6), size * 1.08), (f + frames, size)):
        ob.scale = (s, s, s); ob.keyframe_insert("scale", frame=fr)

def unpop(ob, f_end, size=1.0, frames=8):
    for fr, s in ((f_end - frames, size), (f_end, 0)):
        ob.scale = (s, s, s); ob.keyframe_insert("scale", frame=fr)
```

- **Passes to keep** for the finish: Mist (a depth grade and fog), Cryptomatte object and material (to pick out one thing to grade or blur), and Volume when there is smoke or fire. In the compositor, fix the exposure first, then the colour balance, then a gentle Glare, a slight lens distortion and vignette.

**Dress the set in story clusters.** Lock the layout, then place the hero props, then the clusters, then the background. A cluster is one small story told by 3 to 7 props (a meal left half-eaten, a bench mid-job, a bag packed in a hurry) plus one or two marks of wear, and then you stop: a set with every surface filled reads as noise. The zone the shot is about gets few props, each with a clear purpose. The middle distance gets the supporting clusters. The background gets shapes only, and the camera's path stays clear.

**Scatter, not hand-place**, for grass, stones, leaves, debris or crowds of small things: Geometry Nodes, *Distribute Points on Faces* (density from a painted weight or vertex group, so paths and the hero zone stay clear) into *Instance on Points* with a random rotation and a 0.8 to 1.2 scale. Fix the seed so every render matches. Instances keep the file light; realise them only if a single one has to move on its own.

**The maker's models.** Append a `.blend` with `bpy.data.libraries.load(path, link=False)`; import `.fbx` and `.glb` with their importers. Missing textures: look for a textures folder beside the model and relink; anything still missing gets a plain fitting material, never the pink one. No skeleton means it moves as one piece: tilt, turn, drift, no bending limbs. Pose a rigged character out of the arms-out pose first. Too dense: a decimated copy, the original untouched. Wrong scale or facing the wrong way: fix it once at import and apply. One solid mesh cannot be exploded or opened: say so.

**Faceted statue:** a copy with a Decimate modifier down to about 2,000 faces, flat shading and mirror-bright metal. **Tiny background figures:** a decimated copy is enough.

## Making it look filmed

Before any render, hold the set to the ten points in `guides/flight.md` ("Sets that look expensive"): real architecture, no flat ground, clutter, something alive, haze, deep layers, hero props up close.

| Problem | Fix |
|---|---|
| Anything behind glass goes dark | In the glass material, mix Glass with Transparent using Light Path "Is Shadow Ray" as the factor, so shadows pass through; or a small hidden light inside |
| Black patches inside an x-ray shell | Tinted glass shell with the shadow fix, and raise the transmission and transparent bounce limits |
| A 3D demo on black | A large curved backdrop or a dim gradient world, one clear key, thin haze |
| Light beams do not show | A big cube around the set with a very thin volume; raise it until cones just read. Too much greys the frame and slows the render. For mist on a floor or planet, drive the density by height |
| A cheap glow halo | A thin bright rim on the lit side (a fresnel-driven shell or a real rim light) with haze carrying the falloff |
| No bloom | Cycles has none: a Glare node in the compositor (fog glow or bloom), mixed in gently. Bright text and bulbs glow, the frame does not go milky |
| Grain or specks | Enough samples and the denoiser; a touch of grain at the very end only if the still has it. Stray bright pixels: clamp indirect light |
| Flat depth | Depth of field on, focused on an empty at the subject; animate the empty to pull focus |
| Plastic surfaces | Noise into roughness and bump; edge wear; real image textures where artwork is needed |
| Paper looks like cards | A little thickness, curl and offset. A page with things on it slides away, never flips; then check the spread for strips and shadows |
| A planned light is missing | Every light in the brief has one job (key, rim, fill, kicker, practical); check each one shows in the test still |
| Colours shifted (a brand colour) | AgX shifts and desaturates bright colours: use the Standard view transform for that shot, or correct until the render matches. Bump, roughness and height maps are Non-Color |

**Starting numbers.**
- **Backdrop.** A plane bent with a Simple Deform (Bend), or a cyclorama, lit dimly.
- **Haze.** Volume density 0.01 to 0.03. Start at 0.015 and raise it until spot cones just read.
- **Glass that lets shadows through**, wired this way:

```python
m = bpy.data.materials.new("glass_clear"); m.use_nodes = True
nt = m.node_tree; nt.nodes.clear(); new = nt.nodes.new
out, mix = new("ShaderNodeOutputMaterial"), new("ShaderNodeMixShader")
glass, clear, path = new("ShaderNodeBsdfGlass"), new("ShaderNodeBsdfTransparent"), new("ShaderNodeLightPath")
glass.inputs["Roughness"].default_value = 0.03
glass.inputs["IOR"].default_value = 1.45
nt.links.new(path.outputs["Is Shadow Ray"], mix.inputs[0])   # factor
nt.links.new(glass.outputs[0], mix.inputs[1])                # camera rays see glass
nt.links.new(clear.outputs[0], mix.inputs[2])                # shadow rays pass
nt.links.new(mix.outputs[0], out.inputs["Surface"])
```

- **X-ray shells.** The same glass, tinted. Raise the limits, or the inside goes black where rays run out: `scene.cycles.transparent_max_bounces = 32`, `transmission_bounces = 16`, `max_bounces = 16`.
- **Mist that hugs a floor or planet.** Texture Coordinate (Object) → Separate XYZ (Z) → Map Range (from the surface height to a short way up, mapped to full density down to 0) → the volume's Density. Thickest at the surface, gone a little above. Keep it thin at the limb, so a planet's outline still reads.
- **Rim shell instead of a halo.** A slightly larger copy of the subject with Layer Weight (Facing) driving emission strength, or a real rim light behind. Haze carries the falloff.
- **Bloom only shows above its threshold.** Give glowing things an emission strength of 3 to 20. A starting finish is bloom 0.3 with a vignette of 0.25.
- **Fireflies are not grain.** `scene.cycles.sample_clamp_indirect = 10`, or more samples.
- **Depth of field at 4K.** f/2.8 to f/5.6, focused on an empty at the subject. For a miniature, f/1.4 at a short focus distance.
- **Pictures as objects.** Core from 4.2: `bpy.ops.image.import_as_mesh_planes(files=[{"name": fn}], directory=folder)`.
- **Paper.** Solidify at 0.0008, a slight Simple Deform Bend, small offsets between sheets.

**Light starting points** (Cycles, metres, watts; adjust to the key still):

| Light | Start at |
|---|---|
| Key: area 1–2 m, 45° to the side, 30° up | 300 to 1,500 W |
| Rim: area or spot behind the subject | 1.5 to 3 times the key |
| Fill: large area opposite the key | 10 to 20 % of the key |
| Practical (lamp, screen) | Emission 2 to 15 |
| World | Very dim, strength 0.02 to 0.1, tinted to the grade |

## Words, callouts and panels

- Real text objects in a font that fits the role; a picture of handwriting if no handwriting font is installed. List the installed fonts and pick a real one for each role: interface, title, handwriting, pixel.
- A callout: a small marker on the subject, a thin emissive curve, a label. The leader is a 3D poly curve from the marker to the label, bevel depth about 0.004, bevel mapping end `"SPLINE"` so the draw-on runs evenly, emission about 4. Draw it on by keying `bevel_factor_end` on the curve data from 0 to 1.
- Labels that must face the camera during an orbit get a Copy Rotation constraint from the camera; labels that follow a moving subject are parented to an empty that follows it.
- Panels are planes at different distances, some in front of the subject and some behind. Scan lines on a face are horizontal and follow its surface, never a diagonal wireframe: thin horizontal strips with a Shrinkwrap modifier to the surface.
- A number that counts up: text cannot be keyframed and a per-frame script will not run in a background render. Make ten to fifteen text objects and keyframe which one shows; the last shows the exact figure.
- **In-frame check** after the camera is animated, on every label and card:

```python
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
s = bpy.context.scene
labels = [o for o in s.objects if o.name.startswith(("label", "card"))]  # name them so
out = []
for f in (s.frame_start, (s.frame_start + s.frame_end) // 2, s.frame_end):
    s.frame_set(f)
    for o in labels:
        for c in o.bound_box:
            p = world_to_camera_view(s, s.camera, o.matrix_world @ Vector(c))
            if p.z <= 0 or not (0.03 < p.x < 0.97 and 0.03 < p.y < 0.97):
                out.append((o.name, f)); break
print(out or "all labels inside the frame")
```

## Camera, light and timing

| Lens | Feels | Use it for |
|---|---|---|
| 18 to 28 mm | Deep space, near things loom | Landscapes, cities, big sets, scale |
| 35 to 50 mm | Like the eye | Rooms, desks, people in a space |
| 85 to 135 mm | Flat, soft background, true shape | Products, objects, faces, charts |
| 200 mm and up, from far | Almost no perspective | Miniature and isometric looks with shallow focus |

- One move per shot, with a reason: push in (this matters), orbit (show the form), travel sideways (a journey), rise (reveal scale). A push with a slight drift is fine; three moves is restless. Orbits: parent the camera to an empty at the subject and turn the empty. Ease every move in and out.
- Low camera makes a subject imposing, high makes it small or watched. Leave quiet space where the words will go. Something passing close to the lens is the cheapest depth there is.
- Key with a clear direction, rim to separate, fill only until shadows hold detail, practicals in frame to justify the light. Big soft sources for products and calm; small hard ones for drama and texture. Raking light shows texture. Glossy things are lit by the big soft shapes they reflect. Warm key against cool shadows gives depth for free.

| Move (30 fps) | Frames |
|---|---|
| Pop in or out of a small element | 8 to 12 (exits a little quicker) |
| Overshoot | 5 to 10 percent past, settle in 4 to 6 |
| Stagger within a group | 3 to 6, the whole group within about a second |
| Flicker on | 3 or 4 on/off steps over 6 to 10, constant interpolation, then hold |
| A line drawing on | 15 to 30 |
| A label held to read | About a second; long enough to read twice |

The eye follows about four moving things; past that, motion becomes texture. Figures that look around: slow drifts, small uneven jitter, one quick move, offset per figure; the light leads and the body follows a few frames later. Ends of threads, cables and leader lines are driven by what they join (hooks or constraints), checked at several frames. A turning object shows its back: design both sides.

## Special shots

- **Overlay for footage:** transparent film on, PNG in RGBA; leave out backdrop, floor, haze, vignette and grain. An MP4 cannot hold transparency: deliver the PNGs or `ffmpeg -framerate 30 -i frames/frame_%04d.png -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le overlay.mov`. Test one frame over a bright and a dark picture for fringes.
- **Seamless loop:** every value completes whole cycles in exactly N frames, linear interpolation for anything cycling, textures move in a circle, render frames 1 to N only; frame 1 and frame N+1 must match.
- **Physics:** apply scale first; things that wait to be hit start deactivated; bake to the cache and save before rendering; change the setup and re-bake rather than retiming by hand; after two failed tries, key it by hand.
- **Many objects:** one object, instanced; vary rotation, scale and a random material value; emissive textures for many small lights, never a lamp each; when a count matters, count in code and print it.
- **Pictures and video inside:** emissive when it should glow, an ordinary surface when it should take the room's light; crop, never stretch. Video: a movie texture with auto-refresh, frame range and offset set; convert 24 or 25 fps clips to 30 first. A screen as bright as a key, not clipped white.
- **A photo with depth:** cut it into three or four layers by distance, fill what the front layers hid (an image edit: "remove the subject and fill in the background, change nothing else"), place and scale the layers so the start frame matches the photo, keep the move small, keep people flat.
- **Maps and terrain:** real shapes only, from a map or elevation data the maker supplies or a cited source; never a coastline from memory. A route is a curve on the surface drawn on, constant width on screen, its leading end a little ahead of frame centre. Terrain needs large, medium and fine detail, materials by height and slope, and distance haze, or it reads as a tabletop.
- **Data:** geometry computed from the numbers, baseline at zero; print each value beside its measured height. Long lens, near square-on, one accent, labels on the data, every number the maker's own.

## Product shots

Product numbers checked against the kevinbadi/blender-skills repo (no licence stated, so numbers and facts only, in our own words).

- **Which side is the front?** An imported or generated model arrives facing any axis. Before framing, render four small test frames from front, right, back and left at the same height, show them, and ask the maker which is the front. Rotate the model so its front faces −Y (the default camera side).
- **Turntable, exact recipe.** Put an empty at the product's centre and parent the camera to it. Key the empty's Z rotation at 0° on frame 1 and 360° on frame N+1, and render frames 1 to N only, so the last frame is one step before the first. Both keys Linear: Bezier slows at the seam and the loop stutters. Key nothing else (no lens, height or distance). At 24 fps, 5 s is 120 frames, so the 360° key sits on frame 121. Play it on repeat before calling it done.
- **Lights fixed or lights orbiting?** Fixed lights with an orbiting camera make reflections slide across the product, which feels alive, but the far side goes dark. Lights parented to the pivot keep the product the same from every side: use that for catalogue and look-dev shots. One choice per film.
- **Product camera moves, measured** (a product 0.3 to 1 m tall, 24 fps, 5 s):
  - **Push-in:** from 4 m out and 3 m up at 35 mm to 1.8 m out and 1.2 m up at 65 mm, starting a little to the side (x about 1.5) for a diagonal approach, eased in and out. This is a push-in with a zoom, not a dolly zoom (`guides/camera.md`).
  - **Arc in:** the empty turns 90° while the camera goes from 4 m to 2.5 m away and from 2 m to 1.5 m high, lens 40 to 50 mm, eased.
  - **Crane:** start just under the product's base (z about −0.2) at 3 m and 45 mm; rise to 3.5 m high while pulling back to 4 m, lens to 35 mm, eased.
  - Aim Track To at an empty on the point that matters (a logo, a dial), not the model's origin.
- **Generated models look dotty** under strong light: their normal and roughness maps are noisy. First lower the Normal Map node's Strength to 0.2 to 0.5. If it is still speckled, unlink the normal and roughness textures from the Principled BSDF, delete the leftover Normal Map and Separate Color nodes, and use flat values. Keep the Base Color texture.
- **Glossy lacquered finish** (Principled BSDF, 4.0+ socket names): Roughness 0.02, Specular IOR Level 1.0, Coat Weight 1.0, Coat Roughness 0.0, IOR 1.8, Metallic 0.1, Transmission Weight 0.05. For a real-material product, keep its own textures. Read socket names from the node; never guess them.
- **Ground and pedestal.** A 10 to 15 m plane at z −0.01 (just under the product, so it does not z-fight), its texture's Mapping scale about 3 so it tiles at a believable size. A pedestal is a smooth-shaded cylinder sized from the product's bounding box.
- **Finish variants** (matte, brushed metal, marble): save the original material's name, apply and render each variant to its own PNG with the same camera and light, put the original back, and show them on one sheet.

## Small story shots

Six seconds can hold a whole story when one thing breaks a pattern. Four kinds work well, and each has its own way of going wrong:

- **A product doing one thing:** a lid that hovers, aligns and drops the last bit in four frames; a dial clicking through marked stops; foam that dents and slowly recovers. One action, a close lens (85 mm or longer), the product still and the light showing the change (a raking light turns a dent into a moving crescent). Model it yourself and keep it unbranded.
- **A miniature gag:** a pattern, a pause, a payoff. Fourteen seats fold up and one waits; a short queue stands still while the long one clears; a clock scoots out of reach. Hold the odd one out long enough to read on a phone (about two seconds) before it pays off, and keep the camera fixed or barely moving so the eye finds it.
- **How something moves:** drive the motion from the geometry, never by eye, so contact holds on every frame. A rolling thing turns by distance over radius (in radians); a belt pulley half the size turns twice as often; a follower on an off-centre wheel rides on the wheel's edge; hinged parts are parented to the hinge before them. Use a square-on or orthographic camera so the mechanism reads, and painted dots or marks to make turning visible.
- **Numbers you can see:** count real objects instead of drawing a chart: 3 lit windows of 20, two rows of trays with the same total, six cubes in a six-cell crate and two left over. The numbers on screen and the objects must agree, so count them in code. A missing value is shown as missing (a dash, no column), never as zero.

The full list of 51 small story shots, each with its Check, is in `guides/blender-recipes.md`, Small story shots.

**Tools that make small mechanisms read:**
- **Shape keys, keyed:** a dent in foam, a fold in a panel, two fabric edges parting behind a zip pull. Only the contact patch moves; key the value, never sculpt per frame.
- **Swap under cover:** when something hides the change (pins pressing a card, a drop landing in a dish, a hand on a stamp), swap the object on a frame where it is covered: the pre-cut card, the flattened drop, the stamped mark. The viewer reads cause and effect.
- **Stuck together after contact:** when two things must move as one (a stamp stuck to a parcel), parent or constrain them from the contact frame on; before it they move apart.
- **A stripe that winds away:** a moving texture offset with a fixed clip edge at the roller, so the stripe rises with the rail and vanishes at the top.
- **A curve that grows:** a curve's bevel factor grows a 3D shape (a pencil shaving spiral), not only a line drawn on.
- **Hinges:** an empty at every pivot; each moving link parented to the hinge before it, the free end pinned to what it touches.
- **Clicks:** a click overshoots by about 2 degrees and comes back; short holds between clicks.
- **Words on a moving object:** an orthographic close-up, so the word keeps its shape.
- **Order:** with several actions in one shot, each one finishes before the next starts.
- **Escalation:** when an action repeats, the second try is faster than the first.
- **Replay:** a mechanism's last stretch can be shown again once in close-up, at the same speed.

**Transitions inside one shot:**
- **Hidden cut:** something near the lens (a mug, a door, a passing shadow) fills every edge of the frame for at least one frame; swap the set behind it, keeping the lens and the move.
- **Match cut:** two sets framed so a shape (a cup rim, a wheel, the moon) has the same screen centre and size on both sides of the cut. Check it by laying the last frame before the cut over the first frame after it at half opacity: one outline is right, a double outline shows the jump.

```sh
ffmpeg -i before.png -i after.png -filter_complex "[1]format=rgba,colorchannelmixer=aa=0.5[b];[0][b]overlay" cutcheck.png
```

- **Scale reveal:** start at the subject's own height so the set reads full size, then pull back to show it as a model, with one everyday object (a pencil, a mug) entering only after the reveal.
- **Reflection or parallax:** start on a reflection or a flat-looking layered card, then tilt or slide just far enough to show what is real; flat layers at three depths shift by different amounts, and the move can return exactly to its start.

## A whole Short in Blender

A narrated Short of many cuts is still one `.blend`:

- Each set is a collection; each character is a collection that is duplicated (linked duplicates for repeats).
- **One camera per shot**, switched by timeline markers bound to cameras, so a single render holds every cut: `m = scene.timeline_markers.new("s03", frame=212); m.camera = cam03`. Shot frames come from the voice's word timings (frame = time x 30), cutting where the idea changes.
- Something moves in every frame: a push of 5 to 15 percent, a breath, a blink. Draft-check four to six key frames before the full render.
- **Size and engine:** a Short is 1080x1920, not 4K (4K quadruples the time and nobody sees it on a phone). Flat, toon and blocky looks render in EEVEE (about 0.3 to 1.5 s a frame, so a minute renders in under an hour); lit 3D looks in Cycles at 32 to 64 samples with the denoiser, about 4 s a frame at most.
- **Flat colour looks** use the Standard view transform, not AgX, or the colours wash out. A hex colour is sRGB; convert it before typing it into Base Color: each channel c = ((h/255 + 0.055) / 1.055) ^ 2.4 (below 0.04045, h/255 / 12.92).
- **Toon shading:** Principled into Shader to RGB, into a constant Color Ramp of three or four steps (the darkest never black), into Emission. Ink outline: a Solidify modifier with negative thickness, flipped normals and a dark outline material with backface culling.
- **Pixel and voxel worlds:** make 16x16 textures in code with your own palette and set the Image Texture node to Closest, so the pixels stay sharp; never a game's textures or skins.
- Voice, captions, mix and checks run through this skill as for any film (`say.mjs`, `sound.mjs`, `mix.mjs`, `qc.mjs`); watch the whole cut on a contact sheet (`sheet.mjs`) for props sinking into floors, a camera inside a head, a frame where nothing moves and captions over faces.

## A camera reference for a video model

Blender need not make the final picture. For the camera-reference route (guides/ai-video.md, "Camera reference"), it makes only the move: grey boxes for the room, a cylinder and a ball for each character, one camera on a path, rendered in Workbench in seconds. A video model copies that move and paints the world from the start frame and the character sheet.

```sh
node scripts/blockout.mjs example > shot01.blockout.json   # edit the room, the stand-ins, the pillar and the path
node scripts/blockout.mjs shot01.blockout.json --out make/shot01
```

- **True scale,** in metres: a 1.6 m stand-in, a 0.9 m table, a 3 m ceiling. The model reads the size of the room from the move.
- **One move per shot,** eased, from the paths in `blockout.mjs paths`. The script keys every frame on a real arc, so an orbit keeps its distance (two keys on a Bezier would cut a straight chord across the circle).
- **A pillar wipe** hides the cut between two shots: the script puts the pillar 0.4 m in front of the camera, wide enough to fill the frame, and reports when it enters and when it covers.
- **Colours only to tell things apart** (the one accent prop in its real colour helps the model place it); the look comes from the start frame, never from the blockout.
- blockout.py is written beside the video with every number baked in, so the shot can be opened, changed and rendered again in Blender by hand.

## Blender 5 traps

- From 5.0 an action has no `fcurves`; they live in a channelbag for the action's slot (`bpy_extras.anim_utils.action_get_channelbag_for_slot(action, slot)`). `keyframe_insert` works everywhere.
- From 5.0 the compositor is a node group on `scene.compositing_node_group`, not `scene.node_tree`; look the setup up before adding bloom or a grade. Glare settings are input sockets there (`inputs["Type"]`, `inputs["Strength"]`), not properties, and a colour mix is a Mix node set to RGBA, not MixRGB. The full per-version build is in `guides/tools/scales-blender-mcp.md`.
- The video editor's strips are `sequence_editor.strips` on 5.x (`sequences` on 4.x).
- Grease Pencil was rewritten in 4.3 (v3) and old scripts break. For 2.5D characters, use flat curve or mesh cut-outs instead (`guides/blender-recipes.md`, 2.5D cartoon story).
- Version-specific code branches on `bpy.app.version >= (5, 0, 0)`. For an unfamiliar call, list its real names (`print([p.identifier for p in bpy.types.<Type>.bl_rna.properties])`) or read a node's `inputs`.
- Principled inputs were renamed in 4.0 ("Emission Color", "Transmission Weight"): read socket names from the node. AgX replaced Filmic in 4.0.
- An attribute error is almost always one of these. Look it up; do not guess a second spelling.

- From 5.0, movie output needs `scene.render.image_settings.media_type = 'VIDEO'` before `file_format = 'FFMPEG'`; setting the format alone fails. Still frames first and ffmpeg after is safer anyway: a crash mid-movie loses everything.
- Reach F-curves through the slot (`anim_utils.action_get_channelbag_for_slot`), never `action.layers[0].strips[0]`, which assumes one layer and one strip.
- The Eevee engine id is `BLENDER_EEVEE` from 5.0 (`BLENDER_EEVEE_NEXT` in 4.2 to 4.5). Turn on `scene.eevee.use_raytracing` for glossy products, or reflections look flat.
- A camera rig that tilts more than about 80° over or under the subject flips with Track To. For a shot that passes under the product, turn the product instead, or use a Damped Track plus a separate roll.
- Rendering a whole animation through a connector times out. Start it headless and watch the frames folder fill (`watch.mjs`).

## Test still, then render

**Every new model gets an eight-view sheet first** (front, back, left, right and top square-on, plus three corner views in perspective, on a plain grey floor in flat light), and a measured check: no floating or detached parts, no gaps where parts should meet, no flipped faces, real-world size. Most AI-slop tells in 3D are visible on this sheet and invisible from the shot camera. Fix the model, then light the shot.

1. Render one 4K still at the hero moment (one per state for a shot with a big change), plus the opening frame, the closing frame and the frame the Check line names. While building, iterate at a quarter of the size with the same frame numbers, so the timing never changes. Look at it before the maker does, against the key still: layout, every word, light, finish, then the style's "avoid" line and the table above.
2. **Run the kit's check before showing it**: `node scripts/bkit.mjs check <shot>.blend --cast <actor names> --floor 0 --ignore <things hung on purpose> --key <approved key still>`. It finds what the eye misses at quarter size: an actor outside the frame or hidden behind a prop, something floating or sunk, two faces in one plane that will flicker in every frame, a scene that renders black and why, an output folder that cannot be written, exposure far off mid-grey, the render time against the budget below, and how far the still has moved from the approved key still (an overlay marks what is missing and what is extra). It exits 2 on a fault: fix those first. `--hours` changes the budget, `--seen` the share of an actor that must show (default 60%).
3. **Fix in this order**, one change per round: composition and scale (does the idea read at phone size?), text (spelling, size, inside the frame), light, materials, atmosphere, finish. Finish polishes a good frame; it cannot rescue a bad one.
4. Show the still. No full render until the maker approves it.
5. **Time one frame at final settings** and keep the whole render under three hours: 90 frames at most 120 s a frame, 120 at 90 s, 150 at 72 s, 180 at 60 s, 240 at 45 s. Over budget: lower samples (to 64, then 32, noise threshold 0.03 to 0.05 with the denoiser), fewer bounces (`max_bounces` 6 to 8), thinner or smaller volumes, hide what the camera never sees, persistent data on; lower the resolution last and only with a yes. Tell the maker the estimate.
6. Render in a separate Blender under the watchdog, so the open Blender stays usable and a stall is restarted: `node scripts/watch.mjs --out <frames folder> --done <frames> -- blender -b <shot>.blend -o //frames/frame_#### -a`, with `use_overwrite = False` and `use_placeholder = True` saved in the file. Ask the maker to stop the computer sleeping for the length of the render. Open the first three or four frames; if they are wrong, stop, fix, restart.
7. Encode only when the last frame exists: `ffmpeg -framerate 30 -i frames/frame_%04d.png -c:v libx264 -pix_fmt yuv420p -crf 14 <shot>_4K.mp4`. Report the MP4, the frames folder and the `.blend` by full path, the render time, and anything that differs from the approved still.

## The Blender kit

`node scripts/bkit.mjs list` shows 137 checked Blender tools by group. Each refuses a wrong value with the reason, reads the scene back after it writes, and is one undo step. `run <shot.blend> <tool> '{json}' [--save]` runs one headless, `describe <tool>` says what it takes, and `connector <tool> '{json}'` prints the Python for a Blender connector, run on the open file.

| Group | For |
|---|---|
| check | The pre-render check above, and each of its tools alone: frame, visibility, placement, flicker, exposure, why a render is black, a still against the key still |
| render | Render time and noise measured, a preflight, batches |
| shot | Measured camera shake, an orbit rig, framing on a third, sky, gradient sky, fog, HDRI grade, a gobo, sun from a real place and time, a light-power budget, a neutral look-dev studio |
| anim | Smoothing keys, one-frame pose pops and twist flips, limbs passing into the body, foot slide, loops |
| gpencil | Grease Pencil: layers, strokes, effects, a sketch traced into strokes, Line Art baked |
| edit | Blender's video editor: strips, subtitles in and out, music ducked under the voice, gaps, sync, an EDL |
| track | Camera tracking: a 3D camera solved from filmed footage, and the scene to composite in |
| rig | Weight reports, a rig audit, weight repair |
| physics | Rigid bodies, cloth, soft bodies, fluids, rope, ragdolls, settling, and whether a simulation stays stable |
| build | Ready-made stairs, railings, signs, props, roads, rocks, plants, trees and a base human body |

Where it comes from: `scripts/blender/SOURCE.md` (the MifBlender add-on, MIT).

## When it is not working

| It looks like | Fix |
|---|---|
| A video game or a 3D demo | Round the edges slightly, one strong key with shadow, wear and dust, a lit backdrop and haze |
| Flat | Key to the side or behind, a rim, shallow focus, something near the lens |
| Too dark to read | Exposure first, then a small soft fill; keep the subject's edges lit |
| Grey and washed out | Thinner haze, bloom only on bright things, contrast in the grade |
| A miniature when it should be huge | Distance haze, a wider lens, deeper focus, small details for scale (the reverse for a miniature) |
| Floating | Contact with the ground, a soft shadow or a reflective floor |
| Busy | Dim everything but the subject, remove elements, a plainer background |
| Robotic motion | Ease, stagger, a small overshoot and settle |
| Nothing happens | One clear change in the scene: a light on, a part moving, a line drawing |
| Stutter | Motion blur, a slower move, the loop range fixed |
| Shimmer between frames | Samples one step up |
| Background render differs from the still | Save first, bake simulations, no per-frame scripts, relink or pack textures |
| Pink surfaces / black frames | Relink textures / check the scene camera and what is enabled for render |
| Frozen video on a screen | Auto-refresh on, start frame and offset set |
| Text blurred by the depth of field | Move the focus, raise the f-stop, or put the text on its own focal plane |
| Bloom and vignette missing from the frames | `render.use_compositing = True`, then rebuild the finish |
| The render stops with errors | Read the last lines of the log. Out of memory: fewer subdivisions, smaller textures, or the CPU |
| The frames differ from the approved still | The still was a draft: compare at final settings on the same frame |
| The MP4 will not play | Encode as yuv420p |

**Three checks before any full render:** route lines and borders keep the same thickness on screen at every camera distance (one that fattens on a close shot looks wrong); a new camera is checked against where the sets and props stand (a frame filled by one flat colour usually means the camera sits inside a sail or a wall); and every shot ends on a moment of stillness, so the edit has somewhere to cut.

**After two rounds that did not work, stop adding and simplify**, telling the maker what changes and why: remove elements; shrink the camera move; go darker and shallower; change the weak part's treatment (silhouette, faceted statue, frosted glass, soft focus); shorten the shot; or swap to the nearest structure that will work.

**Say what limits it, plainly, with a choice:** the asset ("the model is the weak point: a better one, or a silhouette"), the machine ("nine hours at full quality; under three with thinner haze and fewer samples, slightly softer"), the scope ("three shots of events in four seconds: split it, or keep the reveal"), or the still ("real flowing water would take much longer; still water with ripples works well"). Never render in full a frame that was not good as a still.

## When what the maker sent is not enough

- **A low-resolution reference** guides the layout only. Say so.
- **Missing words:** ask once. Otherwise put a placeholder in square brackets and say it must be replaced before the render.
- **Footage at another frame rate:** convert it to 30 fps (`ffmpeg -i in.mp4 -r 30 out.mp4`) before using it as a texture.
- **Never invent a file path.** Report only the paths that exist.

## Mistakes already made

Heavy grain; a dial behind glass rendered dark; a hand-built animal that looked childish; a 3D demo on black; a flat glow halo; a page flipped with objects on it; interface laid on as a flat overlay; a diagonal wireframe on a face; stiff walking figures (let them stand and look around); invisible beams; a callout that drifted off the edge mid-orbit; handwriting in a typed font; mist so thick the horizon vanished; a planet cut off at the frame edge; the blank back of a turning card; a planned light burst missing from the render; a render that ran far past budget. Each has its fix above.

Credit: the method, house rules and fixes here are rewritten in our own words from the finn-x-blender-mcp skill. The Check line, the small story shots (and their full list in `guides/blender-recipes.md`), the mechanism tools and the match-cut overlay come from The Blender Shot Book (no author or licence stated). The whole-Short build, the starting numbers, helpers and extra fixes, and the timed recipes and story formats in `guides/blender-recipes.md` come from the fuckscales Blender skill and its 4K Shot Recipe Library (@fuckscales, a free drop, no licence stated). Only methods and numbers are kept; no sentences are copied.
