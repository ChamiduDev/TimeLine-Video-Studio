import type { AudioState, CameraStep, MapStyle, Scene } from '../types/video';
import { sharedAudioEngine } from './audioEngine';
import { prefetchTilesForCamera } from './mapTiles';

export interface ExportOptions {
  canvas: HTMLCanvasElement;
  scenes: Scene[];
  totalDuration: number;
  cameraPath: CameraStep[];
  mapStyle: MapStyle;
  audio: AudioState;
  onStatus: (msg: string) => void;
  onStartPlayback: () => void;
  onFinish: () => void;
}

export interface ActiveExportHandle {
  stopIfReady: (clock: number) => void;
  cancel: () => void;
}

export async function startVideoExport(opts: ExportOptions): Promise<ActiveExportHandle | null> {
  const { canvas, scenes, totalDuration, cameraPath, mapStyle, audio, onStatus, onStartPlayback, onFinish } = opts;

  if (!window.MediaRecorder || !canvas.captureStream) {
    onStatus('This browser cannot record video. Please use Chrome or Edge.');
    onFinish();
    return null;
  }

  const hasTimelineScene = scenes.some((s) => s.type === 'timeline');
  if (hasTimelineScene && cameraPath.length) {
    onStatus('Loading map tiles...');
    await prefetchTilesForCamera(cameraPath, mapStyle);
  }

  const videoStream = canvas.captureStream(30);
  const audioStream = sharedAudioEngine.hasBuffer() ? sharedAudioEngine.prepareExportStream() : null;

  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  if (audioStream) {
    tracks.push(...audioStream.getAudioTracks());
  }
  const combinedStream = new MediaStream(tracks);

  const mimeCandidates = audioStream
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : ['video/mp4;codecs=avc1.64002A', 'video/webm;codecs=vp9', 'video/webm'];

  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  const recorder = new MediaRecorder(combinedStream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 12_000_000,
    audioBitsPerSecond: 192_000,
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
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `neon-timeline-9x16.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      onStatus(`${ext.toUpperCase()} video${audioStream ? ' + audio' : ''} saved!`);
    }
    onFinish();
  };

  onStartPlayback();
  if (sharedAudioEngine.hasBuffer()) {
    sharedAudioEngine.startPlayback(0, audio.startTime, audio.endTime, audio.volume, audio.loop);
  }
  recorder.start(250);
  onStatus('Recording... keep this tab active until finished.');

  return {
    stopIfReady: (clock: number) => {
      if (!stopping && recorder.state === 'recording' && clock >= totalDuration) {
        stopping = true;
        setTimeout(() => {
          if (recorder.state === 'recording') recorder.stop();
        }, 600);
      }
    },
    cancel: () => {
      cancelled = true;
      if (recorder.state === 'recording') recorder.stop();
    },
  };
}
