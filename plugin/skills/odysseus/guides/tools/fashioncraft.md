# fashioncraft: clothes from sewing patterns, draped and moving

**Use it for** a garment no stock library has: a coat with a real collar, a dress that swings, a uniform with pockets, cut from 2D pattern pieces and sewn the way a tailor would, then draped on the character with cloth simulation. **Not for** stock clothes (MPFB and MetaHuman have them, `guides/tools/mpfb.md`), drawn or inked characters whose clothes are painted, or a shot where the cloth never moves (model it in Blender).

**Licence and install.** MIT: https://github.com/opopina/fashioncraft. A desktop app (a Windows installer or portable zip; the build is unsigned, so Windows warns) with a graphics-card cloth solver; `fashioncraft-cli.exe mcp` runs it as an MCP server Claude can drive. Early alpha, built mainly on macOS: dense garments can still snag. Install only after the maker's yes.

**Route.**
1. Export the character from Blender in its rest pose as OBJ or FBX, the same scale as the film (1 unit = 1 m).
2. In fashioncraft: draw or import the pattern pieces (DXF or SVG from any pattern tool, or a garment spec), set the seams, the fabric (cotton, denim, wool, leather) and the ease from `guides/characters.md` (5 to 10 mm fitted, 10 to 20 for jackets).
3. Drape, then load the character's motion as BVH (Mixamo or `guides/tools/mocap.md`) and simulate.
4. Export the moving cloth as Alembic (or a point cache) and the rest garment as GLB, import into the shot's Blender file, and give it the film's materials and ink there.
5. Check every contact frame for poke-through (hands on hips, sitting, arms up) before the render.
