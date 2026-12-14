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

- **Flight** — Drag to look around on the title screen. Choose Start flight to head toward the falls. Drag and hold left or right to turn. Swipe down to descend or up to climb, then lift your finger. The bird keeps that angle. Arrow keys also work. Tap Level to flatten the flight path, or Swoop for a short dive and recovery.
- **Navigation** — Falls shows the straight-line distance to the waterfall. Tap it or press Home to steer back toward the cascade. The other number is altitude above sea level. Watch both as you descend into the cove. The bird skims the sea and climbs automatically to clear terrain.
- **Study the bird** — Tap the bird or choose Field notes. Drag or use arrows to turn the model, pinch or scroll to zoom, and select ¼ speed to slow the wingbeats. Use Fly again to resume flight. Escape closes the notes or returns from flying to the title.
- **Sound** — Turn on the speaker for synthesized wind and narration. Speech uses the device's English voice when available. All narration also appears as text.
- **Headset** — Open the live link above in Meta Quest Browser, choose sound first, then Enter VR. Start with an open hand. Pinch thumb and index finger together to launch the coastal tour. Release, then pinch again to pause or resume. A controller trigger also works. To fly hands-free, face the play arrow for two seconds. Face a different control and hold for two seconds to activate it. Use the headset's exit command to return to the page. Ordinary HTTP on a LAN address does not provide the secure context needed for immersive VR.

### What this prototype demonstrates

The coast has depth. Fly along the headlands, cross the ridge and come back from the far side. Browser flight moves through a Three.js landscape with two waterfalls, animated surf and moving cloud banks. The title and field notes retain the original panoramic illustration. A single image supplied the visible outline and color of the cliffs. The distances, heights and hidden slopes are artistic estimates for this fictional island.

The birds are animated 3D models with a simplified wing stroke. In the headset, the bird leads a continuous 2.74 km flight past two waterfalls, out to sea and over the ridge. The default tour turns gently with the route and keeps the horizon level. Choose **Steer myself** before launch or while paused to direct travel with your head. Look up to climb or down to descend. Pause to read field notes, then face **Next field note** to page through them. **Restart tour** resets the flight to the original launch point. The headset controls have been tested with simulated inputs. Hardware testing is pending.

[Series and episode ideas](docs/SERIES.md) · [Production plan, credits and headset checks](docs/PRODUCTION.md) · [Narration script](chapters.js)

## First Light

![First Light in the browser](safari/assets/preview.jpg)

[Visit the sunrise safari](https://interactive-worlds-two.vercel.app/safari/) or open [the two experiences together](https://amysterling.org/vr/?world=safari). When serving locally, open [/safari/](http://localhost:8000/safari/). Internet access is required for the 35 existing GLB files in the Animal Game collection. The loader uses GitHub Pages with a pinned GitHub fallback.

Drag to look around the parked jeep. Pinch or scroll to zoom. Tap a nearby animal or choose **Field guide** to select a species. Try [the elephant](https://interactive-worlds-two.vercel.app/safari/#african-elephant) or [the moth](https://interactive-worlds-two.vercel.app/safari/#mopane-emperor-moth). Select **Close-up** to rotate the animal. Small species open magnified. Use left and right for species, up and down for zoom, G for the guide, C for close-up, and Home to recenter.

In a compatible headset browser, open the full page over HTTPS and choose **Enter VR**. Look down toward the dashboard and aim at a control. Select with a trigger or an available system pinch. Selecting away from the dashboard advances to the next species. Physical headset validation is pending.

The sky and distant landscape use generated panoramas. The ground, grass, acacias, jeep and animals are geometry. The herd around the jeep stays in view while the featured animal changes. Ten species have walking cycles. The others have smaller movements appropriate to the available meshes. The rigs are created at load time in [motion.js](safari/motion.js). The original files are unchanged. See [credits and limits](safari/credits.html) and [species references](safari/species.js).

[How to build a photorealistic safari scene](docs/SAFARI.md)
