# Mixamo: auto-rig and stock body motions

**Use it for** a 3D character that needs a skeleton fast, and stock motions (walks, runs, idles, gestures, fights, dances) for Blender, Unreal, Godot or Unity. **Not for** facial animation, motions that touch props precisely, or acting that must be specific (key by hand on top).

**Licence and install.** Free with an Adobe account, not open source: https://www.mixamo.com. Characters and motions may be used in commercial work; check its current terms in `scripts/fresh.json` ("Free tool licences"). It is a website: nothing to install, and Claude cannot log in for the maker.

## Method

1. **Export the character** from Blender as FBX in a T-pose or A-pose, one mesh, no rig (a Meshy character goes through Blender first: its own file errors here; `guides/tools/meshy.md`).
2. **Upload**, place the markers (chin, wrists, elbows, knees, groin), let it rig.
3. **Pick motions**; set "In Place" for walks that the camera or a path will carry; download as FBX, 30 fps, with skin for the first and without skin for the rest.
4. **Bring into the tool:** Blender (import FBX, then combine actions in the NLA editor), Unreal or Godot (retarget to the skeleton).
5. **Blend** motions with 6 to 12 frame transitions and key small personal touches on top, so it does not look stock.

## Pitfalls

Feet sliding (match the walk's speed to the path, or use "In Place" and move the root); hands through the body on bulky characters (adjust the arm spacing slider); everyone using the same idle in step (offset the start frames). More free motions: the Quaternius Universal Animation Library (CC0). A creature or object that is not a humanoid: rig it with UniRig instead (`guides/tools/blender.md`, "Rigging something that is not a person").

## Styles it makes best

`game-engine-scenes`, `machinima-real-time-engine`, `low-poly`, `giant-set-tiny-figures`.
