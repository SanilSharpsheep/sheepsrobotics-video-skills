# Helicopter Short: "Three controls, one ring" (resume)

**Status:** built, reviewed by a stills reviewer (two rounds), rendered on a home PC GPU with `render.bat` (→ `out\final.mp4`, 1080x1920). Nothing uploaded.

**Story:** a rescue helicopter hovers over a trawler at night in a rain storm. Bullet-time explains the swashplate: collective slides the ring (blade pitch up, climb), cyclic tilts it (disc tips, heli follows), torque turns the body, the tail rotor pushes back, the pedals twist the tail blades and swing the nose. A lightning flash returns to real time and the survivor is winched up. 10 lines, ~47.5 s, Kokoro bm_george.

**Files:** `src/heli.js` (helicopter, swashplate, rotor head, tail rotor; `updateHeli`), `src/world.js` (storm sky + PMREM, Gerstner-style ocean with foam/downwash/hull foam in `onBeforeCompile`, trawler, rain shader with streak length tied to time speed, rotor spray, lightning bolts, searchlight spot + cone, hoist cable + rescuer/survivor), `src/story.js` (cuts from sentence times, slow-motion factor per shot, accumulated sea time/rotor angle, heli path, control states, camera keys in world / heli / heli-position frames), `src/hud.js` (controls strip, labels, arrows, 3D arcs), `src/Video.jsx`, `audio/sound.py` (rotor slaps per blade pass, turbine, tail buzz, rain/wind/sea + CC0 library SFX via `~/sfxlib` + original score).

**Lessons:**
- Label anchors must sit on static parts (head frame), never on the spinning hub.
- Strip panels need ~0.93 opacity or blades show through.
- Wide shots of a heli over a ship: either show the whole hull or none of it; a gantry poking out of a swell looks like it floats. Low camera looking up past the ship works for the climb.
- The rotor blur disc must be light and faint (dark discs read as smudges).
- Sky dome below-horizon colour = fog colour, or the horizon shows a seam.
- Hoist on the side facing the camera, cable ≥ 7 cm thick so it reads.
