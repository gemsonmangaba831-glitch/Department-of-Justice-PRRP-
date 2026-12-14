// Synthesized hardwood auction & courtroom gavel SFX via Web Audio API

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function scheduleGavelHit(ctx: AudioContext, startTime: number, gainScale = 1) {
  // 1. Master channel with gentle soft-clipping headroom
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85 * gainScale, startTime);
  master.connect(ctx.destination);

  // 2. Crisp hardwood-on-wood impact transient (bandpass-filtered noise burst)
  const bufferSize = Math.floor(ctx.sampleRate * 0.045);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.008));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.frequency.setValueAtTime(1850, startTime);
  noiseFilter.Q.setValueAtTime(1.4, startTime);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.95, startTime);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.042);

  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(master);
  noise.start(startTime);

  // 3. Hardwood sounding-block primary thud (low-mid oak resonance)
  const bodyOsc = ctx.createOscillator();
  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(255, startTime);
  bodyOsc.frequency.exponentialRampToValueAtTime(118, startTime + 0.09);

  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0.95, startTime);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);

  bodyOsc.connect(bodyGain);
  bodyGain.connect(master);
  bodyOsc.start(startTime);
  bodyOsc.stop(startTime + 0.15);

  // 4. Secondary wood cavity knock harmonic
  const knockOsc = ctx.createOscillator();
  knockOsc.type = 'sine';
  knockOsc.frequency.setValueAtTime(520, startTime);
  knockOsc.frequency.exponentialRampToValueAtTime(295, startTime + 0.055);

  const knockGain = ctx.createGain();
  knockGain.gain.setValueAtTime(0.55, startTime);
  knockGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.085);

  knockOsc.connect(knockGain);
  knockGain.connect(master);
  knockOsc.start(startTime);
  knockOsc.stop(startTime + 0.09);

  // 5. Crisp upper wooden click modal
  const clickOsc = ctx.createOscillator();
  clickOsc.type = 'sine';
  clickOsc.frequency.setValueAtTime(1140, startTime);
  clickOsc.frequency.exponentialRampToValueAtTime(640, startTime + 0.025);

  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.28, startTime);
  clickGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.03);

  clickOsc.connect(clickGain);
  clickGain.connect(master);
  clickOsc.start(startTime);
  clickOsc.stop(startTime + 0.035);

  // 6. Subtle chamber echo reflection
  const echoOsc = ctx.createOscillator();
  echoOsc.type = 'sine';
  echoOsc.frequency.setValueAtTime(215, startTime + 0.07);
  echoOsc.frequency.exponentialRampToValueAtTime(125, startTime + 0.18);

  const echoGain = ctx.createGain();
  echoGain.gain.setValueAtTime(0.0001, startTime);
  echoGain.gain.setValueAtTime(0.16, startTime + 0.07);
  echoGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.23);

  echoOsc.connect(echoGain);
  echoGain.connect(master);
  echoOsc.start(startTime + 0.07);
  echoOsc.stop(startTime + 0.24);
}

/**
 * Plays a classic 3-strike Auction / Courtroom Gavel sequence.
 * Returns true if audio playback started immediately, false if blocked by browser autoplay policy.
 */
export async function playAuctionGavelSequence(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }
    if (ctx.state !== 'running') {
      return false;
    }

    const now = ctx.currentTime + 0.02;
    // Classic auction gavel cadence: tap — tap — authoritative slam
    scheduleGavelHit(ctx, now, 0.72);
    scheduleGavelHit(ctx, now + 0.26, 0.86);
    scheduleGavelHit(ctx, now + 0.56, 1.0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a single authoritative gavel strike on user interaction (e.g. Click to Enter).
 */
export async function playSingleGavelSlam(): Promise<void> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }
    if (ctx.state !== 'running') return;
    scheduleGavelHit(ctx, ctx.currentTime + 0.01, 1.0);
  } catch {
    // ignore audio errors
  }
}
