// Synthesised sound, no audio files: a sawtooth engine hum whose pitch follows the car's
// speed, a filtered-noise skid when the tyres slide, and short beeps for the countdown and
// the finish. Everything starts on the first key press, as browsers require, and M mutes it.

export function createAudio() {
  let context = null;
  let engineOscillator = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      const master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);

      engineOscillator = context.createOscillator();
      engineOscillator.type = 'sawtooth';
      engineOscillator.frequency.value = 55;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 520;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOscillator.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOscillator.start();

      const noiseLength = context.sampleRate;
      const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let index = 0; index < noiseLength; index += 1) data[index] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = noiseBuffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 1.4;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
    } catch {
      context = null;
    }
  }

  function resume() {
    if (context && context.state === 'suspended') context.resume().catch(() => {});
  }

  return {
    /** Call on any key press: creates the context and resumes it after a tab switch. */
    unlock() {
      ensure();
      resume();
    },
    /** Engine pitch and volume follow speed (0..1); silent on the title screen. */
    engine(speedRatio, running) {
      if (!context || !engineGain || !engineOscillator) return;
      const target = muted || !running ? 0 : 0.045 + speedRatio * 0.05;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOscillator.frequency.setTargetAtTime(58 + speedRatio * 175, context.currentTime, 0.08);
    },
    /** Skid noise while the tyres slide; off otherwise. */
    skid(active) {
      if (!context || !skidGain) return;
      skidGain.gain.setTargetAtTime(muted || !active ? 0 : 0.11, context.currentTime, 0.05);
    },
    /** A short beep: low for a countdown tick, high for GO and the finish. */
    beep(high) {
      if (!context || muted) return;
      try {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'square';
        oscillator.frequency.value = high ? 880 : 440;
        gain.gain.setValueAtTime(0.12, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.22);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.24);
      } catch {
        // A beep that fails to play is not worth stopping the race for.
      }
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
