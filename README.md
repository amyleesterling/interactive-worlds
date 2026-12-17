# Other Lives

An interactive natural history series for the web and VR. The first field trip starts **in the sky**.

![On the Wing in a desktop browser](docs/preview.jpg)

## On the Wing

[Fly with a red-tailed tropicbird](https://interactive-worlds-two.vercel.app/) over a fictional Pacific island. Look for its tail streamers, wait for the pause between wingbeats, and discover where it catches dinner. Five short field notes let you set the pace.

### Run locally

Download or clone this repository. In its root, run:

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The site uses ES modules, so opening index.html directly from disk will fail. Everything needed for rendering is included. No package installation, account or API key is required.

- **Flight** — Drag to look around on the title screen. Choose Start flight for the coastal tour. Leave the controls alone to skim the water, sweep past the falls and soar over the ridge. Drag or press an arrow key to take over. **Restart tour** brings you back to the first dive. Drag and hold left or right to turn. Swipe down to descend or up to climb, then lift your finger. The bird keeps that angle. Arrow keys also work. Tap Level to flatten the flight path, or Swoop for a short dive and recovery.
- **Navigation** — Falls shows the straight-line distance to the waterfall. Tap it or press Home to steer back toward the cascade. The other number is altitude above sea level. Watch both as you descend into the cove. The bird skims the sea and climbs automatically to clear terrain.
- **Study the bird** — Tap the bird or choose Field notes. Drag or use arrows to turn the model, pinch or scroll to zoom, and select ¼ speed to slow the wingbeats. Use Fly again to resume flight. Escape closes the notes or returns from flying to the title.
- **Sound** — Turn on the speaker for synthesized wind and narration. Speech uses the device's English voice when available. All narration also appears as text.
- **Headset** — Open the live link above in Meta Quest Browser, choose sound first, then Enter VR. Start with an open hand. Pinch thumb and index finger together to launch the coastal tour. Release, then pinch again to pause or resume. A controller trigger also works. To fly hands-free, face the play arrow for two seconds. Face a different control and hold for two seconds to activate it. Use the headset's exit command to return to the page. Ordinary HTTP on a LAN address does not provide the secure context needed for immersive VR.

### What this prototype demonstrates

The coast has depth. Fly along the headlands, cross the ridge and come back from the far side. Browser flight moves through a Three.js landscape with two waterfalls, animated surf and moving cloud banks. The title and field notes retain the original panoramic illustration. A single image supplied the visible outline and color of the cliffs. The distances, heights and hidden slopes are artistic estimates for this fictional island.

The birds are animated 3D models with a simplified wing stroke. In the headset, the bird leads a continuous 2.74 km flight. The first dive reaches the surf within 13 seconds. The bird spends about 52 seconds per lap under four metres above the sea and climbs to 218 metres over the ridge. The default tour turns gently with the route and keeps the horizon level. Choose **Steer myself** before launch or while paused to direct travel with your head. Look up to climb or down to descend. Pause to read field notes, then face **Next field note** to page through them. **Restart tour** resets the flight to the original launch point. The headset controls have been tested with simulated inputs. Hardware testing is pending.

[Series and episode ideas](docs/SERIES.md) · [Production plan, credits and headset checks](docs/PRODUCTION.md) · [Narration script](chapters.js)

## First Light

![First Light in the browser](safari/assets/preview.jpg)

[Visit the sunrise safari](https://interactive-worlds-two.vercel.app/safari/) or open [the two experiences together](https://amysterling.org/vr/?world=safari). When serving locally, open [/safari/](http://localhost:8000/safari/). Internet access is required for the 35 existing GLB files in the Animal Game collection. The loader uses GitHub Pages with a pinned GitHub fallback.

Choose **Start safari** for the guided ride or [start in Free drive](https://interactive-worlds-two.vercel.app/safari/?drive=free). **Next** drives to the next animal. Open the illustrated **Field guide** to search by name, filter by group or sighting, and pick a destination. Sightings save in local browser storage when available. Try [the elephant](https://interactive-worlds-two.vercel.app/safari/#african-elephant) or [the moth](https://interactive-worlds-two.vercel.app/safari/#mopane-emperor-moth). Drag to look around and pinch or scroll to zoom. Choose **Close-up** to rotate a model. Small species open magnified.

- **Drive on screen.** Choose **Drive** at a stop or **Take the wheel** while riding. Hold **Go** or **Rev** and use the arrows to steer. On a keyboard use W and S for forward and reverse, A and D to steer, and Space to stop. Release to brake. Drag to look around and tap the map to face forward. **Next** drives back to the route from your current position.
- **Explore on screen.** Outside driving mode, use left and right for species, up and down for zoom, G for the guide, C for close-up, and Home to recenter.
- **Drive in VR.** Enter VR with tracked hands. Start with fingers apart and look down. Bring the left thumb and index finger near the steering wheel rim. The grip turns gold within reach and mint when pinched. Pinch and turn the rim. Pinch the lever on the right and push forward about 13 cm for full power. Pull about 9 cm toward you for full reverse. Release the lever to brake. Free driving continues beyond the track. Release both grips to use the dashboard.
- **Ride in VR.** Look at a dashboard control and pinch away from the steering wheel, aim and select with a controller, or face a control for two seconds. Use **Next** to ride, **Field guide** to pick an animal, and **Notes** to read, listen or switch between close-up and jeep view. Opening the guide pauses the trip. Simulated headset tests cover driving, tracking loss, gaze, pinch and selecting animals. Physical headset validation is pending.

Free drive covers an 80-metre-radius reserve. The map points north. Its mint arrow shows your heading, pale dots show animals, blue marks the waterhole and brown marks rock formations. Reverse if you reach an obstacle. The guided drive uses six turnouts and a [path planner](safari/navigation.js) to return from the grass. Animals remain on the landscape while the selected species appears at the next stop. The sky and distant landscape use generated panoramas. The ground, grass, acacias, jeep and animals are geometry. Ten species have walking cycles. At a stop, watch for the elephant curling its trunk, the monitor flicking its forked tongue, birds shaking their wings and the porcupine rattling its quills. The active animal uses curved subdivision and loads its original 2K texture where available. The zebra keeps its three 1K maps and the porcupine uses procedural details. Distant herds retain lightweight geometry. Start safari, Free drive and Enter VR enable music and South African birdsong. Both fade down during narration. In Free drive, listen for water as you approach the blue pool on the map. The speaker mutes the whole mix. See [Safari maintenance](safari/HANDOFF.md) for the rig audit and offline recording process. The rigs are created at load time in [motion.js](safari/motion.js). The original files are unchanged. See [credits and limits](safari/credits.html) and [species references](safari/species.js).

[How to build a photorealistic safari scene](docs/SAFARI.md)

## Wildlife shortlist

[Browse the candidate models](https://interactive-worlds-two.vercel.app/scout/) for a Pacific reef, Hell Creek and a North American woodland. Open the original Meshy pages to inspect the geometry. Save picks in this browser and copy the model URLs. The animation previews require compatible rigs. These are possible additions to the collection.

## Simulation checks

Run `node --test tests/*.mjs` from the project root on Node 22.12 or newer. The checks cover the flight path, hand input, two-way driving, braking, obstacles and guided returns. For a headset check, drive straight past the road, steer into open grass, back up, release both hands, then select Next. Verify that the jeep returns from its current location and parks at the next animal.
