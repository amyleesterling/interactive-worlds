# Production plan

## Current build

The page is a static Three.js r170 application. The main module creates the WebGL renderer, sky, controls, audio and WebXR session. The same chapter text feeds HTML, headset captions and optional speech. The bird module builds shared meshes from cross sections, with animated wing and tail bends. In browser flight, flight.js steers the camera through a repeating volume of cloud wisps generated in clouds.js. The lead bird stays close to a shared moving viewpoint. Three distant birds circle through the scene.

### From the reference image to the island

The title and field notes use a generated monoscopic panorama. In flight the distant sky samples the open portion of that image. The island and ocean stay in world space as the camera travels.

- [Island](../island.js) uses 26 cross sections traced from the skyline and shoreline in [the panorama](../assets/pacific.webp). The inferred heights and depths form a roughly 900 m wide island. Folds, sandy bays and the far shore fill out a grid sampled every 2 m. The scale is fictional. One panoramic image cannot establish distances or reveal the back of a ridge.
- [Coast](../coast.js) maps the image onto the seaward slopes, adds a generated canopy texture on three axes, and follows two cliff profiles with animated cascades. [Ocean](../ocean.js) shades waves, shallow water and foam using the distance from dry land.
- [Flight](../flight.js) samples the rendered triangles ahead of the bird to anticipate steep terrain. Vertical input changes the requested flight angle. The angle survives release and the bird resumes it after clearing an obstacle. Falls measures direct distance from the camera to a point on the main cascade. Level cancels the requested climb or descent. The model is an illustration of flight, with simplified steering and wing timing.
- The headset moves through the same terrain as the browser. The [tour](../wing-route.js) follows a closed curve with a level horizon. In [free flight](../wing-flight.js) head pose directs translation and the rig keeps its heading fixed. [Hand input](../wing-input.js) combines pinch distance, button presses and selection with a two-second head-pointing fallback. Wind is filtered noise and speech depends on the browser. No field recordings or third-party wildlife assets are included.

### Candidate animals for a second encounter

The [U.S. Fish and Wildlife Service](https://www.fws.gov/refuge/kilauea-point/visit-us/activities/wildlife-watching) lists green sea turtles and spinner dolphins at Kīlauea Point on Kauaʻi, where [red-tailed tropicbirds](https://www.fws.gov/locations/kilauea-point-national-wildlife-refuge/birding) also occur. A turtle surfacing in the cove would offer a way to change viewpoint from air to water without changing habitats.

Mint lists a [green sea turtle](https://mint.gg/free-3d-models/green-sea-turtle) and a [spinner dolphin](https://mint.gg/free-3d-models/spinner-dolphin) as CC0. Check anatomy and retain the source and license at download. Try the turtle with [Meshy quadruped rigging and swim cycles](https://www.meshy.ai/animation-library/quadruped/sea-turtle), inspect flipper movement in Blender, and confirm export rights for publication. [Quaternius dinosaurs](https://quaternius.itch.io/animated-lowpoly-dinosaurs) offer ready-made animated test assets for a separate prototype. These are candidates only.

## Production sequence

1. **Prove the flight on hardware.** Test on the oldest intended Quest and a recent phone. Record frame time, memory, cold load and caption legibility. Target a steady 72 Hz on a headset set to 72 Hz (13.9 ms per frame). Measure the scene with captions, all birds and both eyes before adding detail. Reduce distant geometry and draw calls first.
2. **Replace the bird study.** Gather licensed side, dorsal and ventral references. In Blender rig shoulders, elbows, wrists, individual primary feather groups and flexible tail shafts. Author separate beat, glide, bank and plunge actions. Export a metre-scale GLB with baked animation and compressed textures. Compare silhouettes, cadence and posture with observed flight and ask a seabird specialist to review the sequence.
3. **Upgrade the habitat.** Compare a licensed panoramic plate against a Cinema 4D/Octane render. Check the full sphere for seams, poles and a level horizon. Test a higher-resolution still first. For moving plates, edit stereo 180° or 360° material in Premiere, encode several sizes and check decoding inside the headset. Keep an economical still fallback. Use local geometry for nearby ledges and anything people can lean around.
4. **Produce sound and story.** Record a natural voice, license synchronized field recordings, and place directional calls on the animals. Keep the narrator centered. Add a headset-accessible mute, replay, back and recenter control before public exhibition. Try the observation prompts with children and teachers, including readers who rely on voice.
5. **Extend the format.** Move per-episode information into a manifest once a second habitat exists. Include title, species, habitat, assets and fallback, starting orientation, cue timing, captions, evidence links, accessibility options and provenance. Load just one habitat at a time. Offer an explicit cut to the next viewpoint.
6. **Evaluate a walkable scene.** Compare a small static Gaussian splat edited in SuperSplat with a textured mesh for a single sheltered cliff overlook. Test PlayCanvas if splat performance warrants a separate viewer. Keep moving animals as rigged meshes. A capture of a static environment cannot supply their behavior.

## Science and asset records

- [Hawaiʻi Division of Forestry and Wildlife](https://dlnr.hawaii.gov/wildlife/birds/koaeula/) documents red tail shafts in both sexes, strong flapping interspersed with gliding, plunge diving, Hawaiian diet, nesting and incubation. These support notes 1–5.
- [Cornell Lab of Ornithology](https://www.allaboutbirds.org/guide/Red-tailed_Tropicbird/overview) describes the adult's two red streamers, eye markings and red bill. Check [flight references](https://www.allaboutbirds.org/guide/Red-tailed_Tropicbird/photo-gallery) when rigging. References are for study.
- Investigate [Habitat XR](https://habitatxr.com/noahs-arkive.html) for immersive wildlife footage and [Immersive Medium](https://immersivemedium.com/) for underwater options. Before acquiring media, record the creator, exact clip, allowed edits, public web and headset rights, duration, credit, cost and whether source files may be redistributed in a public repository. Keep restricted originals out of Git.
- [Three.js](https://github.com/mrdoob/three.js/tree/r170) is vendored with its [MIT license](../vendor/three.LICENSE). The panorama and canopy texture were generated for this project. The preview shows the original opening scene.

## Acceptance checks

- Load from a fresh HTTPS path, including a subdirectory. Confirm no missing modules or textures. Check desktop, touch, portrait and landscape. Drag across the rear seam. Use arrows and Home. Start flight, swipe down once, lift and confirm altitude keeps dropping. Check Level, glide across the beach, clear the ridge, then use Falls to return. Check that distances change and pause freezes travel. Try audio during a note, rapid navigation, closing and replay.
- On Quest, enter seated and standing, with and without controllers if supported. Confirm independent head movement and binocular alignment, readable text below the forward view, one toggle per pinch or trigger, a level horizon, a stationary pause, and independent head steering. Test denied permissions, headset sleep, exit and re-entry. Check voice availability separately. Check both hands, entering VR with the index finger already pinched, reopening after tracking loss, head-point selection, and switching modes during a pause.
- Compare with reduced motion enabled. A quiet title should wait for Start flight. Check small screens and contrast against bright sky. Ensure all science remains accessible through captions when muted.
- Before publishing a documentary, verify species identification and locations with a reviewer, disclose synthetic scenes and retain a dated rights record for each acquired asset.
