/** Loud, repeating "ring" for new customer demands. Uses the Web Audio API, so no sound file is needed. */

let ctx: AudioContext | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

function getCtx(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx ??= new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

/** Browsers only allow sound after a tap or key press. Call this from such an event. */
export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

export const audioReady = () => getCtx()?.state === "running";

function tone(c: AudioContext, freq: number, start: number, length: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "square";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.7, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

function ringOnce() {
  const c = getCtx();
  if (c && c.state === "running") {
    const t = c.currentTime + 0.05;
    for (let i = 0; i < 4; i++) {
      tone(c, 988, t + i * 0.5, 0.22);
      tone(c, 740, t + i * 0.5 + 0.24, 0.22);
    }
  }
  try {
    navigator.vibrate?.([300, 150, 300, 150, 300]);
  } catch {
    /* vibration is optional */
  }
}

export function startRinging() {
  if (timer) return;
  ringOnce();
  timer = setInterval(ringOnce, 3500);
}

export function stopRinging() {
  if (timer) clearInterval(timer);
  timer = null;
  try {
    navigator.vibrate?.(0);
  } catch {
    /* ignore */
  }
}
