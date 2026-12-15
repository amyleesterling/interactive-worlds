# Other Lives · Living animals

Start with [Cheetahs & Cubs](https://interactive-worlds-two.vercel.app/safari/hide.html) and [Safari](https://interactive-worlds-two.vercel.app/safari/). Keep this work separate from the dinosaur tour. Aim for natural proportions, grounded motion and unobstructed views in desktop browsers, on phones and in WebXR.

## Cheetah hide

The hide has its own two glTF skins, each with 25 bones. The cubs share one juvenile geometry and mantle texture but have independent poses and paths. The adult and juvenile are both adaptations of [Amy's Meshy cheetah](https://amyleesterling.github.io/the-animal-game/models/test-animals/cheetah.glb). They are illustrative, without motion capture. To rebuild both GLBs from the original file, install numpy, scipy and Pillow, then run `python tools/fit_family.py /path/to/cheetah.glb` from this directory. The Safari jeep still uses the collection's original animal and shared runtime rig.

- `cats.js` solves foreleg and hind-leg joints, flexion, spine, head and tail motion. The paws are targeted in the sagittal plane of each limb. Tight turns can still slide, especially at the top of the branch.
- `play.js` contains a 24-second scene with timed paths and ballistic jumps. The mother passes the stalking cub, leaps onto the rock and sits. Another cub climbs the sloping fork. The others pounce and dodge.
- `hide-land.js` defines the fork and rock locations. Keep these consistent with landing points and the four local grass patches in `hide.js`.
- `savanna-audio.js` generates wind, insects and calls via Web Audio. Audio starts with the visitor's gesture. Keep `?preview=1` silent and free of controls.

## Checks

Serve the repository root with `python -m http.server 8000` and open [the local hide](http://localhost:8000/safari/hide.html). Select **Watch the family**, then toggle sound and binoculars. Watch a full loop, including the turn on the branch and the mother's landing. Drag off target and use **Find family** in portrait and landscape. In a headset, test trigger and pinch, release the scope and exit. Test the jeep tour after edits to shared files.

## Next work

1. Review the cub mantle and the mother's shoulder from close range. For higher fidelity, sculpt a dedicated juvenile source and add lateral paw targets for pivots on the branch.
2. Suggested follow-ups include the existing lion and Thomson’s gazelle in Safari. Inspect foot sliding, joint compression and overlapping legs. Review elephant trunk motion and giraffe neck bends separately.
3. Preserve asset attribution in `credits.html` and keep API credentials out of client code.
