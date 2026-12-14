# Production plan

## Current build

The page is a static Three.js r170 application. The main module creates the WebGL renderer, sky, controls, audio and WebXR session. The same chapter text feeds HTML, headset captions and optional speech. The bird module builds shared meshes from cross sections, with animated wing and tail bends. In browser flight, flight.js steers the camera through a repeating volume of cloud wisps generated in clouds.js. The lead bird stays close to a shared moving viewpoint. Three distant birds circle through the scene.

The generated WebP is a single panoramic illustration inspired by the Pacific. Its rear seam blends toward an open-water strip. Expect softness, especially in the headset, and some distortion behind or directly above the viewer. The background has no stereo depth. The original bird mesh is a stylized study with simplified timing. Steering and the swoop are illustrative flight controls. Wind is filtered noise, and voice quality depends on the browser. No field recordings or third-party wildlife assets are included.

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
- [Three.js](https://github.com/mrdoob/three.js/tree/r170) is vendored with its [MIT license](../vendor/three.LICENSE). The panorama was generated for this project. The preview is a browser capture of this build.

## Acceptance checks

- Load from a fresh HTTPS path, including a subdirectory. Confirm no missing modules or textures. Check desktop, touch, portrait and landscape. Drag across the rear seam. Use arrows and Home. Try audio during a note, rapid navigation, closing and replay.
- On Quest, enter seated and standing, with and without controllers if supported. Confirm independent head movement and binocular alignment, readable text below the forward view, a single advance per select, and no forced camera rotation. Test denied permissions, headset sleep, exit and re-entry. Check voice availability separately. The current panel stays fixed in front of the starting direction.
- Compare with reduced motion enabled. A quiet title should wait for Start flight. Check small screens and contrast against bright sky. Ensure all science remains accessible through captions when muted.
- Before publishing a documentary, verify species identification and locations with a reviewer, disclose synthetic scenes and retain a dated rights record for each acquired asset.
