// Each note is [frequency in Hz, start in seconds, duration in seconds].
const cues = {
  shuffle:   { paper: [0, .035, .072] },
  snap:      { pulse: 9 },
  deal:      { paper: [0] },
  select:    { notes: [[740, 0, .065]] },
  flag:      { notes: [[494, 0, .07], [659, .035, .09]] },
  save:      { notes: [[523, 0, .1], [784, .055, .14]] },
  finish:    { notes: [[523, 0, .19], [659, .07, .2], [784, .14, .26]] },
  perfect:   { notes: [[523, 0, .2], [659, .07, .2], [784, .14, .23], [1047, .23, .32]] },
};

let sound = false;
let haptics = false;
let context;
let paper;
const lastPlayed = new Map();

// Prime on the gesture itself so a server response can play its cue later.
function prime(event) {
  if (!sound || (event && !event.isTrusted) || globalThis.navigator?.userActivation?.isActive === false) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch {
    // Browser or device audio policy may prevent playback.
  }
}

export function configureCues({ sound: audible = false, haptics: tactile = false } = {}) {
  haptics = Boolean(tactile);
  if (sound === Boolean(audible)) return;
  sound = Boolean(audible);
  for (const type of ["pointerdown", "keydown", "click"]) {
    if (sound) globalThis.addEventListener?.(type, prime, true);
    else globalThis.removeEventListener?.(type, prime, true);
  }
  if (sound && globalThis.navigator?.userActivation?.isActive) prime();
  if (!sound && context) {
    try { context.close().catch(() => {}); } catch { /* Already closed. */ }
    context = paper = undefined;
  }
}

function play(source, output, start, duration, volume) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + .005);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  output.connect(gain).connect(context.destination);
  source.start(start);
  source.stop(start + duration);
}

function flick(start, index) {
  if (!paper) {
    paper = context.createBuffer(1, Math.ceil(context.sampleRate * .1), context.sampleRate);
    const samples = paper.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const noise = context.createBufferSource();
  noise.buffer = paper;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(2700 - index * 250, start);
  filter.frequency.exponentialRampToValueAtTime(740, start + .075);
  play(noise, noise.connect(filter), start, .088, .085);
}

export function cue(name) {
  if ((!sound && !haptics) || globalThis.document?.hidden || !Object.hasOwn(cues, name)) return;
  const now = performance.now();
  if (now - lastPlayed.get(name) < 65) return;
  lastPlayed.set(name, now);
  const { pulse, notes, paper: flicks } = cues[name];
  if (haptics && pulse) {
    try { globalThis.navigator?.vibrate?.(pulse); } catch { /* Optional device feature. */ }
  }
  if (!sound || !context) return;
  try {
    const start = context.currentTime;
    flicks?.forEach((delay, index) => flick(start + delay, index));
    for (const [frequency, delay, duration] of notes ?? []) {
      const tone = context.createOscillator();
      tone.frequency.value = frequency;
      play(tone, tone, start + delay, duration, .052);
    }
  } catch {
    // A device change can interrupt the audio graph midway through a cue.
  }
}
