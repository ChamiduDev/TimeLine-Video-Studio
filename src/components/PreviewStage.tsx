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
  mapPreloading?: boolean;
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
  mapPreloading = false,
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
    <section className="flex flex-col items-center gap-3 lg:h-full lg:min-h-0 lg:justify-between">
      {/* Resolution / Aspect Ratio Bar */}
      <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 shadow-xs shrink-0">
        <Maximize2 className="w-3.5 h-3.5 text-emerald-600 ml-2 mr-1" />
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
                active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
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

      <div className="w-full flex items-center justify-center lg:flex-1 lg:min-h-0">
        <div
          className={`w-full ${
            isLandscape
              ? 'max-w-[600px] lg:max-w-full lg:max-h-full'
              : 'max-w-[420px] max-h-[68vh] lg:max-h-full lg:w-auto lg:h-full'
          } rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-950`}
          style={{ aspectRatio: `${resolution.width} / ${resolution.height}` }}
        >
          <canvas
            ref={canvasRef}
            width={resolution.width}
            height={resolution.height}
            className="w-full h-full block"
          />
        </div>
      </div>

      <div className="w-full max-w-[480px] bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex flex-col gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono font-semibold text-emerald-700 w-11">{formatTime(clock)}</span>
          <input
            type="range"
            min={0}
            max={1000}
            value={progress}
            disabled={isRecording}
            onChange={(e) => onSeek((Number(e.target.value) / 1000) * totalDuration)}
            aria-label="Video position"
            className="flex-1 accent-emerald-600 h-2 cursor-pointer disabled:opacity-50"
          />
          <span className="text-xs font-mono text-slate-500 w-11 text-right">{formatTime(totalDuration)}</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={isRecording}
            onClick={onTogglePlay}
            className="flex items-center justify-center gap-2 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {paused || clock >= totalDuration ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            {clock >= totalDuration ? 'Replay' : paused ? 'Play' : 'Pause'}
          </button>

          <button
            type="button"
            disabled={isRecording}
            onClick={onReplay}
            className="flex items-center justify-center gap-2 min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-semibold text-sm transition disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Replay
          </button>

          {!isRecording ? (
            <button
              type="button"
              disabled={mapPreloading}
              onClick={onStartRecord}
              title={mapPreloading ? 'Wait for map to finish loading' : 'Export MP4 video'}
              className="flex items-center justify-center gap-2 min-h-[42px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <Video className="w-4 h-4" />
              {mapPreloading ? 'Loading...' : 'Export'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancelRecord}
              className="flex items-center justify-center gap-2 min-h-[42px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm transition cursor-pointer"
            >
              <Square className="w-4 h-4" />
              Stop
            </button>
          )}
        </div>

        <p className="text-xs font-medium text-emerald-700 text-center min-h-[18px]" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
};
