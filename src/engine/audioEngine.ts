export class AudioEngine {
  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private exportDest: MediaStreamAudioDestinationNode | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.gainNode = this.ctx.createGain();
      this.gainNode.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public hasBuffer(): boolean {
    return this.buffer !== null;
  }

  public async loadFile(file: File): Promise<{ duration: number; peaks: number[] }> {
    const arr = await file.arrayBuffer();
    const ctx = this.ensureContext();
    this.buffer = await ctx.decodeAudioData(arr);
    return {
      duration: this.buffer.duration,
      peaks: this.computePeaks(this.buffer),
    };
  }

  public async loadUrl(url: string): Promise<{ duration: number; peaks: number[] }> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch audio (${res.status})`);
    const arr = await res.arrayBuffer();
    const ctx = this.ensureContext();
    this.buffer = await ctx.decodeAudioData(arr);
    return {
      duration: this.buffer.duration,
      peaks: this.computePeaks(this.buffer),
    };
  }

  private computePeaks(buffer: AudioBuffer, bars = 80): number[] {
    const data = buffer.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / bars));
    const peaks: number[] = [];
    for (let i = 0; i < bars; i++) {
      let max = 0;
      const start = i * step;
      const end = Math.min(data.length, start + step);
      for (let j = start; j < end; j++) {
        const v = Math.abs(data[j]);
        if (v > max) max = v;
      }
      peaks.push(max);
    }
    const peakMax = Math.max(...peaks, 0.01);
    return peaks.map((p) => p / peakMax);
  }

  public setVolume(volume: number): void {
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setValueAtTime(Math.max(0, Math.min(1.5, volume)), this.ctx.currentTime);
    }
  }

  public prepareExportStream(): MediaStream | null {
    if (!this.buffer) return null;
    const ctx = this.ensureContext();
    if (!this.exportDest) {
      this.exportDest = ctx.createMediaStreamDestination();
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect(this.exportDest);
      } catch {
        // not connected yet
      }
      this.gainNode.connect(this.exportDest);
    }
    return this.exportDest.stream;
  }

  public disconnectExportStream(): void {
    if (this.gainNode && this.exportDest) {
      try {
        this.gainNode.disconnect(this.exportDest);
      } catch {
        // ignore
      }
    }
  }

  public startPlayback(
    videoClock: number,
    startTime: number,
    endTime: number,
    volume: number,
    loop: boolean
  ): void {
    this.stop();
    if (!this.buffer) return;
    const ctx = this.ensureContext();
    const safeStart = Math.max(0, Math.min(startTime, this.buffer.duration - 0.1));
    const safeEnd = Math.max(safeStart + 0.1, Math.min(endTime, this.buffer.duration));
    const segLen = safeEnd - safeStart;

    if (!loop && videoClock >= segLen) return;

    const offsetInSeg = loop ? videoClock % segLen : videoClock;
    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    source.loop = loop;
    if (loop) {
      source.loopStart = safeStart;
      source.loopEnd = safeEnd;
    }

    this.setVolume(volume);
    source.connect(this.gainNode!);

    if (loop) {
      source.start(0, safeStart + offsetInSeg);
    } else {
      source.start(0, safeStart + offsetInSeg, Math.max(0.01, segLen - offsetInSeg));
    }
    this.source = source;
  }

  public stop(): void {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // already stopped
      }
      this.source = null;
    }
  }

  public async renderTrimmedAudioBuffer(
    totalDuration: number,
    startTime: number,
    endTime: number,
    volume: number,
    loop: boolean
  ): Promise<AudioBuffer | null> {
    if (!this.buffer || totalDuration <= 0) return null;
    const sampleRate = 48000;
    const totalSamples = Math.ceil(totalDuration * sampleRate);
    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

    const safeStart = Math.max(0, Math.min(startTime, this.buffer.duration - 0.1));
    const safeEnd = Math.max(safeStart + 0.1, Math.min(endTime, this.buffer.duration));
    const segLen = safeEnd - safeStart;

    const source = offline.createBufferSource();
    source.buffer = this.buffer;
    source.loop = loop;
    if (loop) {
      source.loopStart = safeStart;
      source.loopEnd = safeEnd;
    }

    const gain = offline.createGain();
    gain.gain.value = Math.max(0, Math.min(1.5, volume));
    source.connect(gain);
    gain.connect(offline.destination);

    if (loop) {
      source.start(0, safeStart, totalDuration);
    } else {
      source.start(0, safeStart, Math.min(segLen, totalDuration));
    }

    return offline.startRendering();
  }

  public clear(): void {
    this.stop();
    this.buffer = null;
  }
}

export const sharedAudioEngine = new AudioEngine();
