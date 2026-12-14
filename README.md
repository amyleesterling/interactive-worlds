# Other Lives

An interactive natural history series for the web and VR. The first field trip starts **in the sky**.

![Pacific coast panorama from On the Wing](assets/pacific.webp)

## On the Wing

Watch a red-tailed tropicbird glide over a fictional Pacific island. Look for its tail streamers, wait for the pause between wingbeats, and discover where it catches dinner. Five short field notes let you set the pace.

### Run locally

Download or clone this repository. In its root, run:

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The site uses ES modules, so opening index.html directly from disk will fail. Everything needed for rendering is included. No package installation, account or API key is required.

- **Computer or phone** — Drag the sky or use arrow keys. Select the compass or press Home to face the bird. Start flight opens the first field note. Next and Back return the view to the bird. Escape closes the notes.
- **Sound** — Turn on the speaker for synthesized wind and narration. Speech uses the device's English voice when available. All narration also appears as text.
- **Headset** — Serve the repository as a static site over HTTPS. Open the URL in Meta Quest Browser, choose sound first, then Enter VR. Look forward and a little down for the caption panel. Press the controller trigger to start or advance. Use the headset's exit command to return to the page. Ordinary HTTP on a LAN address does not provide the secure context needed for immersive VR.

### What this prototype demonstrates

The distant environment is a generated monoscopic panorama. The birds are animated 3D models, with a simplified wing stroke and a viewpoint traveling alongside the lead bird. In VR you can turn and lean, but the distant scenery has no positional parallax. There is no free flight or automatic descent. This scene illustrates behavior. It is neither field footage nor a reconstruction of a particular nesting site.

[Series and episode ideas](docs/SERIES.md) · [Production plan, credits and headset checks](docs/PRODUCTION.md) · [Narration script](chapters.js)
