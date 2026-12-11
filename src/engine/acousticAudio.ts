// Synthesizes a subtle, studio-clean acoustic test impulse with realistic RT60 decay tail
// using pure Web Audio API (no external audio assets required).

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playAcousticImpulse(rt60Sec: number, avgSPL: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const clampedRt60 = Math.max(0.22, Math.min(2.6, rt60Sec || 0.7));
  const masterGainVal = Math.max(0.08, Math.min(0.24, 0.12 + ((avgSPL - 80) / 30) * 0.08));

  const master = ctx.createGain();
  master.gain.setValueAtTime(masterGainVal, now);
  master.connect(ctx.destination);

  // 1. Clean direct-sound acoustic ping (short logarithmic sine chirp 1400Hz -> 520Hz)
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1320, now);
  osc.frequency.exponentialRampToValueAtTime(480, now + 0.09);

  oscGain.gain.setValueAtTime(0.001, now);
  oscGain.gain.linearRampToValueAtTime(0.65, now + 0.006);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

  osc.connect(oscGain);
  oscGain.connect(master);
  osc.start(now);
  osc.stop(now + 0.16);

  // 2. Physically-scaled RT60 reverberation tail (band-passed exponentially decaying noise)
  const tailDuration = Math.min(2.4, clampedRt60 * 0.95);
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * tailDuration));
  const noiseBuf = ctx.createBuffer(1, length, sampleRate);
  const ch = noiseBuf.getChannelData(0);

  // Decay constant matching -60 dB at t = rt60Sec: exp(-6.9078 * t / rt60)
  const decayRate = 6.9078 / clampedRt60;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const earlyBump = t > 0.012 && t < 0.055 ? 1.35 : 1.0;
    ch[i] = (Math.random() * 2 - 1) * Math.exp(-decayRate * t) * earlyBump * 0.35;
  }

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = noiseBuf;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1000, now);
  filter.Q.setValueAtTime(0.85, now);

  noiseSrc.connect(filter);
  filter.connect(master);
  noiseSrc.onended = () => {
    try {
      noiseSrc.disconnect();
      filter.disconnect();
      oscGain.disconnect();
      master.disconnect();
    } catch {
      // ignore
    }
  };
  noiseSrc.start(now + 0.01);
}
