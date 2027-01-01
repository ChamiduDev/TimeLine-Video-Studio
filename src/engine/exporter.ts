import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { AudioState, CameraStep, MapStyle, Scene } from '../types/video';
import { sharedAudioEngine } from './audioEngine';
import { is3DEarthStyle, sharedEarth3D } from './earthRenderer';
import { areVisibleTilesCached, ensureVisibleTilesLoaded, prefetchTilesForCamera } from './mapTiles';
import { computeSceneTimings, renderCompositionFrame, type RenderRuntime } from './sceneRenderer';
import { cameraAt } from './timelineParser';

export interface ExportOptions {
  canvas: HTMLCanvasElement;
  scenes: Scene[];
  totalDuration: number;
  cameraPath: CameraStep[];
  mapStyle: MapStyle;
  audio: AudioState;
  renderRuntime: RenderRuntime;
  onStatus: (msg: string) => void;
  onStartPlayback: () => void;
  onFinish: () => void;
}

export interface ActiveExportHandle {
  stopIfReady: (clock: number) => void;
  cancel: () => void;
}

const FPS = 30;
const H264_CODECS = ['avc1.42002a', 'avc1.4d002a', 'avc1.64002a', 'avc1.42E01E'];

interface H264Selection {
  codec: string;
  hardwareAcceleration: HardwareAcceleration;
}

async function findSupportedH264Codec(width: number, height: number): Promise<H264Selection | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const hw of ['prefer-hardware', 'no-preference'] as const) {
    for (const codec of H264_CODECS) {
      try {
        const support = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate: 8_000_000,
          framerate: FPS,
          hardwareAcceleration: hw,
        });
        if (support.supported) return { codec, hardwareAcceleration: hw };
      } catch {
        // try next
      }
    }
  }
  return null;
}

async function isAacSupported(): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined') return false;
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: 48000,
      numberOfChannels: 2,
      bitrate: 128_000,
    });
    return Boolean(support.supported);
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function exportWithWebCodecs(opts: ExportOptions, h264: H264Selection): ActiveExportHandle {
  const { canvas, scenes, totalDuration, audio, renderRuntime, onStatus, onFinish } = opts;
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d')!;

  let cancelled = false;
  const handle: ActiveExportHandle = {
    stopIfReady: () => {},
    cancel: () => {
      cancelled = true;
    },
  };

  void (async () => {
    const hasAudio = sharedAudioEngine.hasBuffer() && (await isAacSupported());
    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {
        codec: 'avc',
        width,
        height,
      },
      ...(hasAudio
        ? {
            audio: {
              codec: 'aac',
              numberOfChannels: 2,
              sampleRate: 48000,
            },
          }
        : {}),
      fastStart: 'in-memory',
    });

    let encodeError: Error | null = null;

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    videoEncoder.configure({
      codec: h264.codec,
      width,
      height,
      bitrate: 8_000_000,
      framerate: FPS,
      hardwareAcceleration: h264.hardwareAcceleration,
    });

    let audioEncoder: AudioEncoder | null = null;
    if (hasAudio) {
      onStatus('Preparing audio track...');
      const renderedAudio = await sharedAudioEngine.renderTrimmedAudioBuffer(
        totalDuration,
        audio.startTime,
        audio.endTime,
        audio.volume,
        audio.loop
      );

      if (renderedAudio && !cancelled) {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (err) => {
            encodeError = err instanceof Error ? err : new Error(String(err));
          },
        });
        audioEncoder.configure({
          codec: 'mp4a.40.2',
          sampleRate: 48000,
          numberOfChannels: 2,
          bitrate: 128_000,
        });

        const left = renderedAudio.getChannelData(0);
        const right = renderedAudio.numberOfChannels > 1 ? renderedAudio.getChannelData(1) : left;
        const chunkFrames = 1024;
        for (let offset = 0; offset < renderedAudio.length; offset += chunkFrames) {
          if (cancelled || encodeError) break;
          const frameCount = Math.min(chunkFrames, renderedAudio.length - offset);
          const planar = new Float32Array(frameCount * 2);
          planar.set(left.subarray(offset, offset + frameCount), 0);
          planar.set(right.subarray(offset, offset + frameCount), frameCount);

          const audioData = new AudioData({
            format: 'f32-planar',
            sampleRate: 48000,
            numberOfFrames: frameCount,
            numberOfChannels: 2,
            timestamp: Math.round((offset / 48000) * 1_000_000),
            data: planar,
          });
          audioEncoder.encode(audioData);
          audioData.close();
        }
      }
    }

    const totalFrames = Math.max(1, Math.ceil(totalDuration * FPS));
    const frameDurationUs = Math.round(1_000_000 / FPS);
    const { timings } = computeSceneTimings(scenes);
    const targetCam = cameraAt(opts.cameraPath, 0.22);

    for (let i = 0; i < totalFrames; i++) {
      if (cancelled || encodeError) break;
      const t = Math.min(totalDuration, i / FPS);

      const activeTiming = timings.find((st) => t < st.end) || timings[timings.length - 1];
      if (activeTiming && activeTiming.scene.type === 'timeline') {
        const localP = Math.max(
          0,
          Math.min(1, (t - activeTiming.start) / Math.max(0.01, activeTiming.scene.duration))
        );
        if (is3DEarthStyle(opts.mapStyle) && localP < 0.22) {
          await sharedEarth3D.prepareExportFrame(
            localP / 0.22,
            targetCam,
            renderRuntime.trips,
            canvas.width,
            canvas.height
          );
        }
        const style2D = opts.mapStyle === 'space-zoom' ? 'satellite' : opts.mapStyle;
        if (!is3DEarthStyle(opts.mapStyle) || localP >= 0.16) {
          const cam = cameraAt(opts.cameraPath, localP);
          if (!areVisibleTilesCached(cam, style2D, canvas.width, canvas.height)) {
            await ensureVisibleTilesLoaded(cam, style2D, canvas.width, canvas.height);
          }
        }
      }

      renderCompositionFrame(ctx, scenes, t, renderRuntime);

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1_000_000) / FPS),
        duration: frameDurationUs,
      });
      videoEncoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
      frame.close();

      while (videoEncoder.encodeQueueSize > 16 && !cancelled && !encodeError) {
        await new Promise((r) => setTimeout(r, 4));
      }
      if (i % 24 === 0) {
        const pct = Math.round(((i + 1) / totalFrames) * 100);
        onStatus(`Exporting MP4: ${pct}%`);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (cancelled) {
      try {
        videoEncoder.close();
        audioEncoder?.close();
      } catch {
        // ignore
      }
      onStatus('Export cancelled.');
      onFinish();
      return;
    }

    if (encodeError) {
      onStatus(`Export error: ${(encodeError as Error).message}`);
      onFinish();
      return;
    }

    onStatus('Finalizing MP4...');
    await videoEncoder.flush();
    if (audioEncoder) {
      await audioEncoder.flush();
      audioEncoder.close();
    }
    videoEncoder.close();

    muxer.finalize();
    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    downloadBlob(blob, 'timeline-video-studio.mp4');
    onStatus(`MP4 saved (${(blob.size / (1024 * 1024)).toFixed(1)} MB)`);
    onFinish();
  })();

  return handle;
}

export async function startVideoExport(opts: ExportOptions): Promise<ActiveExportHandle | null> {
  const { canvas, scenes, totalDuration, cameraPath, mapStyle, audio, onStatus, onStartPlayback, onFinish } = opts;

  const hasTimelineScene = scenes.some((s) => s.type === 'timeline');
  if (hasTimelineScene && is3DEarthStyle(mapStyle)) {
    const targetCam = cameraAt(cameraPath, 0.22);
    await sharedEarth3D.preloadGlobeIntro(
      opts.renderRuntime.trips,
      targetCam,
      canvas.width,
      canvas.height,
      (_pct, msg) => onStatus(msg)
    );
    await prefetchTilesForCamera(cameraPath, 'satellite', canvas.width, canvas.height, (pct) =>
      onStatus(`Loading Satellite Hybrid... ${pct}%`)
    );
  } else if (hasTimelineScene && cameraPath.length) {
    onStatus('Loading map tiles...');
    await prefetchTilesForCamera(cameraPath, mapStyle, canvas.width, canvas.height);
  }

  // Prefer deterministic WebCodecs H.264 + AAC fast-start MP4
  const h264 = await findSupportedH264Codec(canvas.width, canvas.height);
  if (h264) {
    return exportWithWebCodecs(opts, h264);
  }

  // Fallback to MediaRecorder for browsers without WebCodecs H.264
  if (!window.MediaRecorder || !canvas.captureStream) {
    onStatus('This browser cannot export video. Please use Chrome or Edge.');
    onFinish();
    return null;
  }

  const videoStream = canvas.captureStream(FPS);
  const audioStream = sharedAudioEngine.hasBuffer() ? sharedAudioEngine.prepareExportStream() : null;

  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  if (audioStream) {
    tracks.push(...audioStream.getAudioTracks());
  }
  const combinedStream = new MediaStream(tracks);

  const mimeCandidates = audioStream
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : ['video/mp4;codecs=avc1.64002A', 'video/webm;codecs=vp9', 'video/webm'];

  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(combinedStream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 10_000_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: Blob[] = [];
  let stopping = false;
  let cancelled = false;

  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };

  recorder.onstop = () => {
    sharedAudioEngine.stop();
    sharedAudioEngine.disconnectExportStream();
    combinedStream.getTracks().forEach((t) => t.stop());
    if (!cancelled && chunks.length) {
      const usedType = mimeType || recorder.mimeType || 'video/webm';
      const ext = usedType.startsWith('video/mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: usedType.split(';')[0] });
      downloadBlob(blob, `timeline-video-studio.${ext}`);
      onStatus(`${ext.toUpperCase()} video${audioStream ? ' + audio' : ''} saved!`);
    }
    onFinish();
  };

  onStartPlayback();
  if (sharedAudioEngine.hasBuffer()) {
    sharedAudioEngine.startPlayback(0, audio.startTime, audio.endTime, audio.volume, audio.loop);
  }
  recorder.start();
  onStatus('Recording... keep this tab active until finished.');

  return {
    stopIfReady: (clock: number) => {
      if (!stopping && recorder.state === 'recording' && clock >= totalDuration) {
        stopping = true;
        setTimeout(() => {
          if (recorder.state === 'recording') recorder.stop();
        }, 500);
      }
    },
    cancel: () => {
      cancelled = true;
      if (recorder.state === 'recording') recorder.stop();
    },
  };
}
