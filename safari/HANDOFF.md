# Other Lives · Living animals

Start with [Cheetahs & Cubs](https://interactive-worlds-two.vercel.app/safari/hide.html) and [Safari](https://interactive-worlds-two.vercel.app/safari/). Keep this work separate from the dinosaur tour. Aim for natural proportions, grounded motion and unobstructed views in desktop browsers, on phones and in WebXR.

## Cheetah hide

The hide has its own two glTF skins, each with 25 bones. The cubs share one juvenile geometry and mantle texture but have independent poses and paths. The adult and juvenile are both adaptations of [Amy's Meshy cheetah](https://amyleesterling.github.io/the-animal-game/models/test-animals/cheetah.glb). They are illustrative, without motion capture. To rebuild both GLBs from the original file, install numpy, scipy and Pillow, then run `python tools/fit_family.py /path/to/cheetah.glb` from this directory. The Safari jeep still uses the collection's original animal and shared runtime rig.

- `cats.js` solves foreleg and hind-leg joints, flexion, spine, head and tail motion. The swing and support points in `footholds.js` stay fixed in world space between steps. The limb plane rotates with the lateral offset before the elbow or knee bends. The paws can step around the upper fork and boulder as the cat turns.
- `play.js` contains a 24-second scene with timed paths and ballistic jumps. The mother passes the stalking cub, leaps onto the rock and sits. Another cub climbs the sloping fork. The others pounce and dodge.
- `hide-land.js` defines the fork and rock locations. Keep these consistent with landing points and the four local grass patches in `hide.js`.
- `savanna-audio.js` generates wind, insects and calls via Web Audio. Audio starts with the visitor's gesture. Keep `?preview=1` silent and free of controls.

## Checks

Run `node --test tests/cheetahs.mjs` from the repository root. The test measures all sixteen paw joints through one loop and requires a stationary support paw outside each flight. Serve the repository root with `python -m http.server 8000` and open [the local hide](http://localhost:8000/safari/hide.html). Select **Watch the family**, then toggle sound and binoculars. Watch a full loop, including the turn on the branch and the mother's landing. Drag off target and use **Find family** in portrait and landscape. In a headset, test trigger and pinch, release the scope and exit. Test the jeep tour after edits to shared files.

## Next work

1. Review the cub mantle and the mother's shoulder from close range. For higher fidelity, sculpt a dedicated juvenile source.
2. Suggested follow-ups include the existing lion and Thomson’s gazelle in Safari. Inspect foot sliding, joint compression and overlapping legs. Review elephant trunk motion and giraffe neck bends separately.
3. Preserve asset attribution in `credits.html` and keep API credentials out of client code.

## Jeep tour

- The active animal gets a curved, subdivided copy of its weighted geometry. The other animals keep their original meshes. The 33 WebP maps in `assets/detail` are from the 2048 × 2048 Meshy originals in the Animal Game generation folders. Source position, index and UV buffer views were matched byte for byte before exporting each map. Use the matching revision for the fox and springhare. Lion, ostrich and hippo use the safari-assets revisions. Zebra keeps its three embedded maps. The authored Cape porcupine uses its original palette, separate quills and a new 3D face bound to the head.
- To audit weights, joint coverage, stationary contacts and finite transforms, run `node safari/tools/check-rigs.mjs /path/to/the-animal-game/public/models` from the repository root. Also run `node --test tests/safari*.mjs tests/cheetahs.mjs tests/throttle.mjs`. Check the monitor tongue, porcupine's whiskers, elephant trunk, giraffe and bird necks in motion. The motions are illustrative and only the original ten walking species have leg cycles.
- Start safari, Free drive, Enter VR and field guide playback share one audio context. Keep gallery previews silent. The 35 recordings use Chima, the selected Nigerian English narrator. The device requests South African English as a fallback if a recording fails to load.
- In the field guide, Listen plays just that species’ note without marking it seen or starting a drive. Stop, closing the guide, filtering away the active entry and changing notes should interrupt playback. Check that listening while muted leaves the tour muted and that tour music and birds recover after listening with sound on.
- The 96-second score and the 53-, 37- and 17-second nature loops run independently. Keep the three original MP3s under `assets/nature` together with the source credits in `credits.html`. The listening demo from the source ZIP is a separate mix. During speech both the music and the nature tracks fade down. On headphones, approach the blue pool in Free drive and turn toward and away from it. Water should approach the center as you face the pool and fade out completely beyond 30 metres or in Close-up. Check mute, tab switching and session visibility in a headset.
- The offline recorder uses ElevenLabs voice `rBeEpLOCDPLxCqg4F1AU` and reads only the fixed species notes. With the key in the process environment, run `node safari/tools/narrate.mjs` to generate missing clips. Include `safari/assets/voice/*.mp3` and `safari/recordings.js` together. Regenerating uses quota. To update a changed note, remove only its outdated recording before the run.
- The GitHub Actions recorder reads the `ELEVENLABS_API_KEY` repository secret. On the review branch `codex/safari-first-light`, only an explicit push with the exact commit message `Record Safari narration` or a manual dispatch starts recording. It saves successful clips on the same branch, including partial runs. No visitor requests go to ElevenLabs.
