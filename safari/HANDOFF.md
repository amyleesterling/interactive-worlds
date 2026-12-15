# Other Lives · Living animals

Start with [Cheetahs & Cubs](https://interactive-worlds-two.vercel.app/safari/hide.html) and [First Light](https://interactive-worlds-two.vercel.app/safari/). Keep this work separate from the dinosaur tour. Aim for natural proportions, grounded motion and unobstructed views in desktop browsers, on phones and in WebXR.

## Cheetah hide

The [source cheetah](https://amyleesterling.github.io/the-animal-game/models/test-animals/cheetah.glb) has 3,599 vertices and a narrow, nearly parallel stance. All three cubs still derive from this adult model. In `motion.js`, `fitCheetah` adjusts the private geometry before binding a 17-bone skeleton. The cubs have shorter limbs, larger heads and a pale mantle. `hide.js` controls their paths, gait timing and binocular view. The short grass around the family is local to the hide.

Serve the repository root with `python -m http.server 8000` and open [the local hide](http://localhost:8000/safari/hide.html). Select **Watch the family**, then **Binoculars**. Watch for 19 seconds to see a full lap. Check the paws at ground contact, separation of the hind legs, and neck silhouette as each cub turns. Drag off target and use **Find family** in both portrait and landscape. In a headset, test the trigger and pinch scope and release it before exiting.

## Next work

1. Replace the scaled adults with dedicated juvenile cheetah models and authored shoulder, stifle, hock and paw controls in Blender. Preserve the light mantle and black tear lines. Give the cubs separate stalking, pouncing and resting beats.
2. Inspect the existing lion and Thomson’s gazelle in First Light for foot sliding, joint compression and overlapping legs. Review elephant trunk motion and giraffe neck bends separately. These are suggested follow-ups.
3. Test the hide and the main safari after edits to shared files. Preserve asset attribution in `credits.html` and keep API credentials out of the browser.
