# Humanoit: a dressed, rigged person for a game, made in the browser

**Use it for** a realistic or anime person in a 3D game or a three.js scene, when a ready-made body looks wrong up close. **Not for** the inked films, a drawn character that already has its design, or a real person's likeness without their consent.

**Licence.** The tool's own code is MIT: https://github.com/azakhary/humanoit. The bodies and rigs follow Epic's character template, so Epic's agreement covers what is exported. Its export window says Epic allows other engines and to check the agreement before commercial distribution. **The maker reads and accepts that themselves, before the first export that goes into anything public.** No warning window does not mean permission. Photo-made hair (SAFE-Hair) is for non-commercial research only: never use it in work that earns.

**How it is driven.** Open https://humanoit.dev/editor.html in desktop Chrome or Edge, New Project. It also runs locally and has an MCP server the maker can pair with their assistant (Settings, Integrations). Paid parts (Google pictures, Tripo head scans) are off unless the maker turns them on.

## Method

1. **Fix the target first:** one picture of the character beside the game's own look, on one sheet.
2. **Body, face, hair, clothes** in that order. Save As before each big change. Check the face at the size the player sees, and close up.
3. **Rig and motion:** Pose, Rigging, Build rig, "Portable, 4 weights" for three.js. Pick the bone names the game's animations use (Mixamo, Godot or Unreal).
4. **Export Game-ready GLB:** a neutral pose, 52 bones, 51 face shapes. Live cloth stays in the editor, so cloth in the game is the game's job.
5. **Restyle in the game**, never ship the default look: the game's own outline, colours and light on every character.
6. **Check in the game:** side by side with the old character, walking, at phone size, with the frame rate.

**Tried 2026-12-23, hosted editor:** the face is convincing. Four faces, two haircuts seen and few movements are ready-made; the instant haircut looks like a wig. Nothing was exported.
