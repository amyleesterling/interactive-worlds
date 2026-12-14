# First Light · From a prototype to a wildlife documentary

[Play the current build](https://interactive-worlds-two.vercel.app/safari/) · [Inspect the current rigs](../safari/motion.js) · [Read the model credits](../safari/credits.html)

## The next shot

After pulling up beside the zebra, park the jeep for the shot. A zebra crosses a patch of bare soil about five metres away. Grass bends in front of the nearer hoof. A flick of the ear, a shift in weight and a breath precede the first step. Ask the visitor to pick one stripe above the shoulder. After the zebra turns, see whether they can find it again. This tests a genuine observation, an individual marking, and all the hard parts of a close wildlife shot in under a minute.

The published prototype uses a fictional landscape. Its sky, distant tree line and soil texture were generated. The terrain, jeep, vegetation and animals have geometry. The jeep can travel freely across a reserve with an 80-metre radius. A 15-metre-radius track with six stops serves guided rides. Select any of 35 models in the field guide to drive back to the track for a closer look. Herds and solitary animals are scattered around the waterhole, granite outcrops and acacias. Ten have procedural walks. None of the following scans or motion studies is included yet.

## Build one place at a time

| Distance from the viewer | What to make | What to check |
| --- | --- | --- |
| Inside the jeep | Photograph an actual vehicle at seated eye height. Measure its hood, dash and frame and build those dimensions in Blender. Bake material wear into the texture. | Lean sideways. The hood moves against the road and the dashboard stays within reach. |
| First 10 metres | Reconstruct a strip of track, stones, earth and one tree base from overlapping photographs. Preserve real scale. Add separate tufts of grass and loose litter. | View the track from two eye positions. Verify depth, occlusion, shadows and ground contact at hoof level. |
| 10 to 80 metres | Scatter several local tree and shrub variants with irregular spacing. Leave gaps where animals pass. Use simplified meshes and reduce movement with distance. | Look across the herd for duplicates, hovering roots, repeating clumps and visible changes in detail. |
| Far horizon and sky | Photograph a 360° high dynamic range panorama at the location. Match the dominant light direction, softness, exposure and horizon to that image. | Rotate through a full circle. Check the join, the sun direction, haze and the color of shadowed skin. |

These ranges are proposed for the parked-jeep shot. For driving shots, measure from the nearest point on the whole route so the scenery has depth at every stop.

## Starting material

- [Pathway Morning](https://polyhaven.com/a/pathway_morning) is a 20K safari panorama to try for the lighting study. Use a reduced copy on the web and keep the original for lighting and color work. Replace visible close objects in a panorama with meshes where the viewer should see depth.
- [A Verdant Trail](https://polyhaven.com/collections/verdant_trail) includes boulders, ground, grass and dead wood. The artists [documented the scan trip](https://blog.polyhaven.com/verdant-trail/) in the South African Highveld. These are useful for testing surface detail. Choose region-specific plants before naming a park. Poly Haven publishes its assets under [CC0](https://polyhaven.com/license).
- For a real location, take overlapping photographs from multiple positions around each static feature, first wide and then close. Include a known length for scale. Follow [RealityScan’s capture guidance](https://rshelp.capturingreality.com/en-US/tutorials/takingpictures.htm). A single reference image is useful for framing and color. It leaves the back of every object and its distance unresolved.
- Add a field recording from the right place, season and time of day. Keep records of the creator, location, license and edits with every external asset. The current wind is synthesized.

## Finish the zebra before repeating the process

1. Keep the existing model as the scale and posing reference. Compare its shape with side, front, back and three-quarter wildlife photographs. Refine the mane, ears, eyes, hooves and shoulders. Make a different stripe map for each featured individual.
2. In Blender, fit the skeleton to the joints. Paint weights around the shoulder blades, wrists and hocks. Use footage of the same species to time a planted step, a grazing loop, a head lift and a turn. Compare the silhouettes frame by frame. Fix sliding hooves and stretching skin.
3. Use a high-detail mesh for the guide and a lighter version for the herd. Bake detail from the high-resolution sculpt into normal and roughness maps. Export a skinned GLB with named clips. Test compressed textures with [Three.js KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html).
4. Revisit the damaged areas of the elephant flank and the fused giraffe legs before filming either in close-up. Get anatomy, motion, geography and narration reviewed together. Separate nocturnal encounters and species from incompatible habitats into their own stops. Keep the full guide available across stops.

## Decide when the shot works

Compare a live frame with a field photo from the same height and sun angle. Check the shadows under the feet, the way grasses cross the legs, the apparent size of the animal, and whether its eyes catch the sky. Watch the full turn at quarter speed. Then hide the interface and test whether a viewer can spot the same stripe again.

Test on a phone and a physical headset with both eyes rendering. Record cold load, peak memory and frame time. At a 72 Hz target the whole frame has about 13.9 ms. Test head turns, leaning, hand selection, captions, exit and re-entry. Hold the camera still in seated mode. Reduce distant detail first if frames drop.

Keep the current Three.js and WebXR player for delivery. Use Blender for the revised assets. Reconsider an Unreal authoring workflow if the team decides to produce separate cinematic renders.
