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

- **Computer or phone** — Drag to look around on the title screen. Select Start flight to follow the bird. Drag and hold anywhere in the sky or hold the arrow keys to steer. Release to level off. Swoop dives toward the sea and climbs again. The compass or Home resets your heading.
- **Study the bird** — Tap the bird or choose Field notes. Drag or use arrows to turn the model, pinch or scroll to zoom, and select ¼ speed to slow the wingbeats. Use Fly again to resume flight. Escape closes the notes or returns from flying to the title.
- **Sound** — Turn on the speaker for synthesized wind and narration. Speech uses the device's English voice when available. All narration also appears as text.
- **Headset** — Open the live link above in Meta Quest Browser, choose sound first, then Enter VR. Look forward and a little down for the caption panel. Press the controller trigger to start or advance. Use the headset's exit command to return to the page. Ordinary HTTP on a LAN address does not provide the secure context needed for immersive VR.

### What this prototype demonstrates

The distant environment is a generated monoscopic panorama. The birds are animated 3D models, with a simplified wing stroke and a viewpoint traveling alongside the lead bird. In VR you can turn and lean, but the distant scenery has no positional parallax. Browser flight moves through procedurally generated cloud banks. The distant cliffs and sea remain on the sky sphere. Headset sessions use the stationary guided encounter. This scene illustrates behavior. It is neither field footage nor a reconstruction of a particular nesting site.

[Series and episode ideas](docs/SERIES.md) · [Production plan, credits and headset checks](docs/PRODUCTION.md) · [Narration script](chapters.js)
