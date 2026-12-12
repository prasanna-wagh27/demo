import { useSyncExternalStore } from "react";

let ctx: AudioContext | null = null;
const subs = new Set<() => void>();
const ready = () => ctx?.state === "running";

function notify() {
  for (const s of subs) s();
}

/** Browsers block audio until a user gesture; the first tap anywhere unlocks it. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume().then(notify);
    notify();
  } catch {
    /* no audio support */
  }
}

if (typeof window !== "undefined") {
  for (const ev of ["pointerdown", "keydown", "touchstart"]) {
    window.addEventListener(ev, unlockAudio, { once: false, passive: true });
  }
}

function tone(freq: number, start: number, dur: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  const t0 = ctx.currentTime + start;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** Short two-tone alert for a new approved order. Returns false if audio is still locked. */
export function beep(): boolean {
  if (!ready()) return false;
  tone(880, 0, 0.16);
  tone(1174, 0.2, 0.22);
  return true;
}

export function vibrate() {
  try {
    navigator.vibrate?.([180, 90, 180]);
  } catch {
    /* unsupported */
  }
}

export function useAudioReady(): boolean {
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    ready,
    () => false,
  );
}
