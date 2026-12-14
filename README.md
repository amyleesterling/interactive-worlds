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
- **Headset** — Open the live link above in Meta Quest Browser, choose sound first, then Enter VR. Look forward and a little down for the caption panel. Press the controller trigger to start or advance. Use the headset's exit command to return to the page. Ordinary HTTP on a LAN address does not provide the secure context needed for immersive VR.

### What this prototype demonstrates

The coast has depth. Fly along the headlands, cross the ridge and come back from the far side. Browser flight moves through a Three.js landscape with two waterfalls, animated surf and moving cloud banks. The title and field notes retain the original panoramic illustration. A single image supplied the visible outline and color of the cliffs. The distances, heights and hidden slopes are artistic estimates for this fictional island.

The birds are animated 3D models with a simplified wing stroke. Headset sessions show the 3D coast from a stationary viewpoint with guided captions and head tracking. Free flight is available in the ordinary browser view.

[Series and episode ideas](docs/SERIES.md) · [Production plan, credits and headset checks](docs/PRODUCTION.md) · [Narration script](chapters.js)
