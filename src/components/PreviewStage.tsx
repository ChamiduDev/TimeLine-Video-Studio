import React from 'react';
import { Maximize2, Pause, Play, RotateCcw, Video, Square } from 'lucide-react';
import { RESOLUTION_PRESETS, type ResolutionId, type VideoResolution } from '../types/video';

interface PreviewStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  resolution: VideoResolution;
  clock: number;
  totalDuration: number;
  paused: boolean;
  isRecording: boolean;
  status: string;
  onChangeResolution: (id: ResolutionId) => void;
  onTogglePlay: () => void;
  onReplay: () => void;
  onSeek: (newClock: number) => void;
  onStartRecord: () => void;
  onCancelRecord: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const PreviewStage: React.FC<PreviewStageProps> = ({
  canvasRef,
  resolution,
  clock,
  totalDuration,
  paused,
  isRecording,
  status,
  onChangeResolution,
  onTogglePlay,
  onReplay,
  onSeek,
  onStartRecord,
  onCancelRecord,
}) => {
  const progress = totalDuration > 0 ? Math.min(1000, Math.round((clock / totalDuration) * 1000)) : 0;
  const isLandscape = resolution.width > resolution.height;

  return (
    <section className="flex flex-col items-center gap-3 lg:sticky lg:top-4">
      {/* Resolution / Aspect Ratio Bar */}
      <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 rounded-xl p-1">
        <Maximize2 className="w-3.5 h-3.5 text-cyan-400 ml-2 mr-1" />
        {(Object.keys(RESOLUTION_PRESETS) as ResolutionId[]).map((id) => {
          const preset = RESOLUTION_PRESETS[id];
          const active = resolution.id === id;
          return (
            <button
              key={id}
              type="button"
              disabled={isRecording}
              onClick={() => onChangeResolution(id)}
              title={preset.label}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                active ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {id}
            </button>
          );
        })}
        <span className="text-[11px] font-mono text-slate-500 px-2 hidden sm:inline">
          {resolution.width}×{resolution.height}
        </span>
      </div>

      <div
        className={`w-full ${
          isLandscape ? 'max-w-[600px]' : 'max-w-[420px] lg:max-w-[440px] max-h-[68vh] lg:max-h-[calc(100vh-250px)]'
        } rounded-2xl overflow-hidden border border-slate-700/70 shadow-[0_0_50px_rgba(0,180,255,0.2)] bg-[#05070f]`}
        style={{ aspectRatio: `${resolution.width} / ${resolution.height}` }}
      >
        <canvas
          ref={canvasRef}
          width={resolution.width}
          height={resolution.height}
          className="w-full h-full block"
        />
      </div>

      <div className="w-full max-w-[440px] flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-cyan-300 w-11">{formatTime(clock)}</span>
          <input
            type="range"
            min={0}
            max={1000}
            value={progress}
            disabled={isRecording}
            onChange={(e) => onSeek((Number(e.target.value) / 1000) * totalDuration)}
            aria-label="Video position"
            className="flex-1 accent-cyan-400 h-2 cursor-pointer disabled:opacity-50"
          />
          <span className="text-xs font-mono text-slate-400 w-11 text-right">{formatTime(totalDuration)}</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={isRecording}
            onClick={onTogglePlay}
            className="flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-semibold text-sm transition disabled:opacity-50 cursor-pointer"
          >
            {paused || clock >= totalDuration ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            {clock >= totalDuration ? 'Replay' : paused ? 'Play' : 'Pause'}
          </button>

          <button
            type="button"
            disabled={isRecording}
            onClick={onReplay}
            className="flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-sm transition disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Replay
          </button>

          {!isRecording ? (
            <button
              type="button"
              onClick={onStartRecord}
              className="flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm transition cursor-pointer"
            >
              <Video className="w-4 h-4" />
              Export
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancelRecord}
              className="flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-sm transition cursor-pointer"
            >
              <Square className="w-4 h-4" />
              Stop
            </button>
          )}
        </div>

        <p className="text-xs text-sky-400 text-center min-h-[18px]" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
};
