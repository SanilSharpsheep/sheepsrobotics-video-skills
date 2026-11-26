---
name: blender-video-shots
description: "Use only when the user asks for Blender: connect Claude to Blender (MCP for Blender), route the job to the right specialist skill from the free Blender skills pack, and render stills or clips to composite into a Short."
---

# Blender shots for videos

Most videos in this repo are built in code (three.js + Remotion), which needs no installs and renders on any PC. Use Blender when the user asks for it, or when a shot needs something code can't do well (sculpted organic shapes, cloth, fluid, an imported real model).

## 1. Connect Claude to Blender
Uses MCP for Blender (github.com/ahujasid/mcp-for-blender, MIT; formerly `blender-mcp`).
1. Install Blender (blender.org).
2. Windows PowerShell: `winget install --id=astral-sh.uv -e`, open a new terminal, run `uvx mcp-for-blender setup` and pick Claude Desktop.
   Manual config instead (Claude Desktop → Settings → Developer → Edit Config):
   `{"mcpServers": {"blender": {"command": "uvx", "args": ["mcp-for-blender"]}}}`
3. Fully quit Claude Desktop from the system tray and reopen it.
4. In Blender: Edit → Preferences → Add-ons → enable "Interface: MCP for Blender"; in the 3D viewport press N → "MCP for Blender" tab → Start MCP Server.
5. Test: "Get the current Blender scene info."
- Only one MCP client can own the server's port (9876) at a time. Don't add a second Blender server.
- `execute_blender_code` runs arbitrary Python inside Blender: save the .blend first.

## 2. Use the specialist skills
The free Blender skills pack (github.com/arjun988/blender-skills, MIT) has 94 skills: `blender-director` (the orchestrator, start here), modelling (hard-surface, prop-artist, vehicle-artist, environment-artist, character-artist), materials, lighting, camera-cinematography, rendering, compositing, vfx-fx, physics-sim, and ~40 art styles (pixel-art, retro-8bit, anime, comic-book, noir, painterly, low-poly, isometric…).
Install in Claude Code: `/plugin marketplace add arjun988/blender-skills` then `/plugin install blender-skills@arjun988`, or copy its `.claude/skills` folder into your project.
Tool names: the pack was written for the old server. `get_viewport_screenshot` is now `look`; asset downloads are `search_assets` + `import_asset`; generation is `generate_3d`. Always read the live tool schemas first.

## 3. Routing cheat sheet
- Any new asset → blender-director (writes a production brief first).
- Machine or sci-fi prop → hard-surface + materials. Vehicle → vehicle-artist.
- Set / location → environment-artist + set-dressing + lighting.
- Pixel look → pixel-art-style or retro-8bit-style (plus Lucas Roedel's free Pixel Art Rendering addon on Gumroad for a quick Eevee look). Rotate or animate the model, not the camera, so pixels don't swim.
- A reference photo attached → reference analysis and a camera match before any detail.

## 4. Into the video
- Animate the camera with eased moves that land on the narration's words (use the sentence times from the voice-over).
- Render Eevee for speed; PNG sequence with alpha if it will be composited.
- Bring the frames into the Remotion project (`<Img>` / `<OffthreadVideo>` sequences) and add labels, HUD and sound there.
- Check stills from the Blender camera before rendering the full clip (see **video-qa-checklist**).
