/** Três notas senoidais suaves — aviso sonoro opcional da fila da consultora. */

let audioCtx: AudioContext | null = null;
let lastPlayedAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!audioCtx) audioCtx = new Ctor();
    return audioCtx;
  } catch {
    return null;
  }
}

export function unlockNotifyChime(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
  return true;
}

export function playSoftChime(): boolean {
  const nowMs = Date.now();
  if (nowMs - lastPlayedAt < 1800) return true;
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    lastPlayedAt = nowMs;

    const start = ctx.currentTime + 0.02;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const at = start + i * 0.11;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.04, at + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.62);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.66);
    });
    return true;
  } catch {
    return false;
  }
}
