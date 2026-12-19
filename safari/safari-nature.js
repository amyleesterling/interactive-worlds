import {pool} from './trees.js';
import {media} from './media.js';

// South African sunrise. See credits.html for field sources.
// Called once from the tour's first sound gesture. No timer or additional context.
export function safariNature(ctx, destination = ctx.destination) {
  const mix = ctx.createGain(), shore = ctx.createGain(), active = [];
  const load = new AbortController();
  let closed = false, last = 0, lastPan = 0, talking = false;
  const levels=new Map(), loading=new Set();
  const moods={
    sunrise:{bushveld:1,replies:1},
    midday:{bushveld:.47,replies:.24,midday:.205},
    sunset:{bushveld:.28,replies:.42,sunset:.33}
  };
  let day='sunrise';
  const amount=name=>moods[day][name]??0;
  mix.gain.value = .64;
  mix.connect(destination);
  shore.gain.value = 0;
  const bearing = ctx.createStereoPanner?.();
  if (bearing) shore.connect(bearing).connect(mix);
  else shore.connect(mix);
  async function track(name, output, pan, volume = 1) {
    const url = media('nature/'+name+'.mp3');
    try {
      const response = await fetch(url, {signal:load.signal});
      if (!response.ok) throw Error(String(response.status));
      const decoded = await ctx.decodeAudioData(await response.arrayBuffer());
      if (closed || ctx.state === 'closed') return;
      const src = ctx.createBufferSource(), level = ctx.createGain();
      const start = ctx.currentTime + .025;
      src.buffer = decoded;
      src.loop = true;
      src.loopEnd = decoded.duration;
      level.gain.setValueAtTime(0, start);
      if(name!=='waterhole')levels.set(name,level.gain);
      level.gain.linearRampToValueAtTime(name==='waterhole'?volume:amount(name), start + .85);
      src.connect(level);
      if (pan && ctx.createStereoPanner) {
        const side = ctx.createStereoPanner();
        side.pan.value = pan;
        level.connect(side).connect(output);
      } else level.connect(output);
      // The first phrase starts promptly. Later responses vary between visits.
      src.start(start, name === 'replies' ? Math.random()*6 : 0);
      active.push(src);
      return name;
    } catch (error) {
      if (!closed) console.warn('Safari ambience unavailable', name, error);
    } finally {loading.delete(name);}
  }
  return {
    ready: Promise.all([
      track('bushveld', mix, 0),
      track('replies', mix, .48),
      // Keep the quiet mono lapping audible over the score at the bank.
      track('waterhole', shore, 0, bearing ? 2.4 : 1.7)
    ]),
    timeOfDay(name) {
      if(!Object.hasOwn(moods,name)||closed)return;
      day=name;
      let ready;
      if(day!=='sunrise'&&!levels.has(day)&&!loading.has(day)){
        loading.add(day);
        ready=track(day,mix,0);
      }
      for(const [id,gain] of levels){
        gain.cancelAndHoldAtTime?.(ctx.currentTime);
        gain.setTargetAtTime(amount(id),ctx.currentTime,.32);
      }
      return ready;
    },
    speaking(on) {
      if (talking === on || closed) return;
      talking = on;
      mix.gain.setTargetAtTime(on ? .215 : .64, ctx.currentTime, on ? .07 : .52);
    },
    position(x, z, heading = 0) {
      if (closed) return;
      const dx = pool.x - x, dz = pool.z - z;
      const d = Number.isFinite(x) && Number.isFinite(z) ? Math.hypot(dx,dz) : Infinity;
      const a = Math.min(1, Math.max(0, (pool.r+21-d)/18));
      const next = a*a*(3-2*a);
      // The listener can turn without moving the Jeep. The pool is broad,
      // so keep some of its sound in the ear facing away from the water.
      if (bearing && next > 0 && d > 0 && Number.isFinite(heading)) {
        const pan = .72*(dx*Math.cos(heading) + dz*Math.sin(heading))/d;
        if (Math.abs(pan-lastPan) > .015) {
          lastPan = pan;
          bearing.pan.setTargetAtTime(pan, ctx.currentTime, .09);
        }
      }
      if (next === last || (next > 0 && next < 1 && Math.abs(next-last)<.012)) return;
      last = next;
      shore.gain.setTargetAtTime(next, ctx.currentTime, .6);
    },
    dispose() {
      closed = true;
      load.abort();
      for (const source of active) { source.stop(); source.disconnect(); }
      active.length = 0;
      shore.disconnect();
      bearing?.disconnect();
      mix.disconnect();
    }
  };
}
