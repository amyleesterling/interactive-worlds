// One lesson action per gesture. A headset can report the same pinch as
// fingertip contact, a gamepad button and a select event at release.
export function wingInput(session, advance) {
  const hands = new Map();
  let lastAction = -Infinity;
  let dwellStart = null, dwellLocked = false;
  let target = null, disposed = false;

  const visible = () => !disposed && (!session.visibilityState || session.visibilityState === 'visible');
  function act(now) {
    if (now - lastAction < 380) return;
    lastAction = now;
    dwellStart = null;
    dwellLocked = true;
    advance(target);
  }

  function select(event) {
    if (!visible()) return;
    const now = performance.now();
    const state = hands.get(event.inputSource);
    if (state && (state.latched || now < state.ignoreSelectUntil)) return;
    act(now);
  }

  function sample(source, frame, space, now, drawTips) {
    let state = hands.get(source);
    if (!state) {
      state = {armed:false, latched:false, releaseSince:null, ignoreSelectUntil:0};
      hands.set(source, state);
    }
    const button = source.gamepad?.buttons[0];
    const pressed = button?.pressed || button?.value >= .90;
    let thumb, index;
    if (frame?.getJointPose && space) {
      const a = source.hand.get('thumb-tip');
      const b = source.hand.get('index-finger-tip');
      if (a && b) {
        thumb = frame.getJointPose(a, space)?.transform.position;
        index = frame.getJointPose(b, space)?.transform.position;
      }
    }
    const tracked = thumb && index;
    const gap = tracked ? Math.hypot(thumb.x-index.x, thumb.y-index.y, thumb.z-index.z) : Infinity;
    if (!tracked && !button) {
      state.armed = false;
      state.releaseSince = null;
      return false;
    }
    // Separate close and release distances avoid repeated steps from jitter.
    // A hand already closed on entry must open before the first action.
    if (pressed || gap <= .021) {
      const fire = state.armed && !state.latched;
      state.latched = true;
      state.armed = false;
      state.releaseSince = null;
      if (fire) act(now);
    } else if (gap >= .034 && !(button?.value > .5)) {
      if (state.latched) {
        state.releaseSince ??= now;
        if (now - state.releaseSince >= 65) {
          state.latched = false;
          state.ignoreSelectUntil = now + 250;
        }
      }
      state.armed = !state.latched;
    } else {
      state.releaseSince = null;
    }
    if (tracked) drawTips(source.handedness, thumb, index, state.latched);
    return state.latched;
  }

  function reset() {
    hands.clear();
    target = null;
    dwellStart = null;
    dwellLocked = false;
  }
  function changed(event) {
    for (const source of event.removed) hands.delete(source);
  }
  function dispose() {
    disposed = true;
    reset();
    session.removeEventListener('select', select);
    session.removeEventListener('inputsourceschange', changed);
    session.removeEventListener('visibilitychange', reset);
    session.removeEventListener('end', dispose);
  }
  session.addEventListener('select', select);
  session.addEventListener('inputsourceschange', changed);
  session.addEventListener('visibilitychange', reset);
  session.addEventListener('end', dispose);

  return {
    dispose,
    update(frame, space, aiming, drawTips) {
      if (!visible()) return {pinching:false, progress:0};
      const now = performance.now();
      if (target !== aiming) dwellStart = null;
      target = aiming;
      let pinching = false;
      for (const source of session.inputSources) {
        if (source.hand && sample(source, frame, space, now, drawTips)) pinching = true;
      }
      // Looking at the separate arrow is an independent fallback. It cannot
      // auto-advance a second time until the visitor looks away and back.
      if (!aiming) {
        dwellStart = null;
        dwellLocked = false;
      } else if (!dwellLocked && !pinching) {
        dwellStart ??= now;
        if (now - dwellStart >= 2000) act(now);
      } else {
        dwellStart = null;
      }
      return {pinching, progress:dwellStart === null ? 0 : (now-dwellStart)/2000};
    }
  };
}
