# Other Lives · Living animals

Start with [Cheetahs & Cubs](https://interactive-worlds-two.vercel.app/safari/hide.html) and [Safari](https://interactive-worlds-two.vercel.app/safari/). Keep this work separate from the dinosaur tour. Aim for natural proportions, grounded motion and unobstructed views in desktop browsers, on phones and in WebXR.

## Soph & Coco

- The public [drive](https://sophandcoco.com/safari/) and [captioned film](https://sophandcoco.com/safari/?film=1) have separate links. Both use the same page. Opening a film link skips the Three.js import until the viewer leaves the player. Animal links such as [the lion at sunrise](https://sophandcoco.com/safari/?view=closeup&time=sunrise#lion) open directly on the encounter.
- The sunrise logo is in `assets/safari.svg` and `assets/elephant.svg`. The sunset illustration in `horizon.js` is shared with the film. The exit pauses the tour and returns to the same animal or journal. Keep reduced motion, the film captions and all three copy buttons working.
- Keep `assets/elephant-twig.jpg` as the player poster, social preview and MP4 cover. This original illustration of an elephant and calf was generated from a visual reference to the game. The 60-second film uses the actual jeep, guided track, scenery, behavior and herd modules. Pair `assets/drive.mp4` with `drive.vtt`. Keep the previous `safari.mp4` and `safari.vtt` available for clients with the earlier HTML cached. No browser generates speech. For future shots, preserve the time between Chima's cues and the trunk lift, the sprint and the two yawns. Check for silhouettes intersecting distant trees or other herd members.
- This checkout includes all 35 animal files. The regular build uses the relative paths in `media.js`. The public site uses the static `soph-coco-safari-media` project on Vercel. Its root is `safari`, its output is `assets`, and it requires no install, build or keys. Deploy from the reviewed commit if any media files change. Verify CORS, film seeking and the recording and model URLs before releasing the page.
- From this repository run `node safari/tools/export-soph.mjs ../first-grade-reading-game` with the path to a clean Soph & Coco checkout. It writes the public runtime files into `safari/` and the allowlist into `tools/safari-files.js`. Check that only the intended files changed. Stage the new files before running the site's `npm test` because its Pages manifest reads the Git index. The site's publish workflow handles the live release.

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
2. Review the two lions, elephant trunk grip, warthog gait and porcupine rattle on a physical headset. Check the giraffe neck and gazelle footfalls from each side of the track.
3. Preserve asset attribution in `credits.html` and keep API credentials out of client code.

## Jeep tour

- The active animal gets a curved, subdivided copy of its weighted geometry. The herd uses lighter meshes. The maps in `assets/detail` come from the 2048 × 2048 Meshy originals in the Animal Game generation folders. Source position, index and UV buffer views were matched before exporting each map. Use the matching springhare revision. Ostrich and hippo use the safari-assets revisions. Zebra keeps its three embedded maps.
- `assets/models` holds the rebuilt elephant, warthog, lion, gazelle, fox, hyena, banded mongoose, olive baboon and vervet monkey with their own UV layouts and embedded 2048-pixel maps. Keep these aligned with the landmarks in `motion.js` and the twelve segments in `trunk.js`. The lion uses its own lip seam, palate and lower jaw in `encounter-parts.js`. The mane and bristles in `groom.js` inherit weights from the hide. The Cape porcupine has its own continuous skin from `tools/sculpt_porcupine.py`. Its crest, quills and rattles are built in `porcupine.js`.
- Test a single animal with `safari/?view=closeup&time=midday#african-elephant`. The close-up flag applies only at initial arrival. Replay starts the recording on request. Jeep view brings the animal back to the route.
- To reproduce the elephant, warthog and lion files, run `python safari/tools/prepare_mammals.py /path/to/the-animal-game/generated` from the repository root. For the gazelle, fox, hyena, mongoose, baboon and vervet, run `python safari/tools/prepare_field_animals.py /path/to/the-animal-game/generated`. Pass a second path to either script to compare a new bake in a scratch directory. The dependency list is in `prepare_mammals.py`. Compare the neutral silhouette and all four foot contacts before updating the portraits.
- To update the guide after a model change, serve the repository root locally, open `/safari/credits.html` and run the following in the browser console. Replace `safari/assets/guide.webp` with the downloaded file. The guide and the VR journal share this 7 by 5 sheet. Check it against the order in `roster.js`.

```js
const {renderGuide} = await import("./tools/render-guide.js")
const sheet = await renderGuide()
const link = document.createElement("a")
link.download = "guide.webp"
link.href = sheet.toDataURL("image/webp", .925)
link.click()
```

- To audit weights, joint coverage, stationary contacts, rigid bill tips and horns, finite transforms and consistent poses on replay, run `node safari/tools/check-rigs.mjs` from the repository root. Also run `node --test tests/safari*.mjs tests/cheetahs.mjs tests/throttle.mjs`. Check the monitor tongue, porcupine's whiskers, elephant trunk, giraffe and bird necks in motion. The motions are illustrative. Thirteen species have walk cycles, including the banded mongoose, olive baboon and vervet monkey.
- Start safari, Free drive, Enter VR and field guide playback share one audio context. Keep gallery previews silent. The welcome and 35 notes use Chima, the selected Nigerian English narrator. The device requests South African English as a fallback if a recording fails to load. `lines.js` changes the moth pronunciation for speech only.
- `encounters.js` uses elapsed playback time. Check replay, pause, mute and motion with sound off. The hornbill and porcupine cues in `sound-cues.js` insert synthesized effects between phrases. If a recording changes, recheck the splice times and the matching gestures. Check the second lion's yawn in the jeep and the raised warthog tail in both views.
- Choose all three times of day on the home screen, during a drive, in close-up and in the headset. Sky, terrain, lights and nature stems should transition together. Check wind, butterflies, flocks, dust and distant herds while moving.
- The journal stores notes and sightings locally and photos in IndexedDB. Verify that the first encounter saves a picture, a manual shot takes precedence, a reload restores both notes and photos, and the journal still works for the session with storage disabled. In VR, photos should have one view. Avoid real-time readbacks outside a capture.
- In the field guide, Listen plays just that species’ note without marking it seen or starting a drive. Stop, closing the guide, filtering away the active entry and changing notes should interrupt playback. Check that listening while muted leaves the tour muted and that tour music and birds recover after listening with sound on.
- The 96-second score and the 53-, 37- and 17-second nature loops run independently. Keep the three original MP3s under `assets/nature` together with the source credits in `credits.html`. The listening demo from the source ZIP is a separate mix. During speech both the music and the nature tracks fade down. On headphones, approach the blue pool in Free drive and turn toward and away from it. Water should approach the center as you face the pool and fade out completely beyond 30 metres or in Close-up. Check mute, tab switching and session visibility in a headset.
- The offline recorder uses ElevenLabs voice `rBeEpLOCDPLxCqg4F1AU` and reads only the fixed welcome and species notes. Run `node safari/tools/narrate.mjs --dry-run` first. With the key in the process environment, run `node safari/tools/narrate.mjs` to generate missing clips. Include `safari/assets/voice/*.mp3` and `safari/recordings.js` together. Regenerating uses quota. Check the script’s text guard before replacing a recording.
- The GitHub Actions recorder reads the `ELEVENLABS_API_KEY` repository secret. On the review branch `codex/safari-first-light`, only an explicit push with the exact commit message `Record Safari narration` or a manual dispatch starts recording. It saves successful clips on the same branch, including partial runs. No visitor requests go to ElevenLabs.
