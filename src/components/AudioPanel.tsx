import React from 'react';
import { Music, Trash2, Upload, Volume2, Repeat, AlertTriangle } from 'lucide-react';
import type { AudioState } from '../types/video';

interface AudioPanelProps {
  audio: AudioState;
  disabled: boolean;
  onUploadAudio: (file: File) => void;
  onChangeAudio: (patch: Partial<AudioState>) => void;
  onClearAudio: () => void;
}

function fmtSec(s: number): string {
  const m = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${m}:${rem}`;
}

export const AudioPanel: React.FC<AudioPanelProps> = ({
  audio,
  disabled,
  onUploadAudio,
  onChangeAudio,
  onClearAudio,
}) => {
  const hasAudio = Boolean(audio.fileName && audio.duration > 0);
  const startPct = audio.duration > 0 ? (audio.startTime / audio.duration) * 100 : 0;
  const endPct = audio.duration > 0 ? (audio.endTime / audio.duration) * 100 : 100;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-sm text-emerald-700">
          <Music className="w-4 h-4" />
          <span>Background Music</span>
        </div>
        {audio.fileName && (
          <button
            type="button"
            disabled={disabled}
            onClick={onClearAudio}
            className="text-xs text-rose-600 hover:text-rose-700 font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" /> Remove
          </button>
        )}
      </div>

      {audio.needsRelink && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            JSON references <strong>{audio.fileName}</strong>. Please upload the audio file below to enable playback &amp; export.
          </span>
        </div>
      )}

      <label
        className={`flex flex-col items-center justify-center gap-1 border-2 border-dashed border-emerald-300 hover:border-emerald-500 rounded-xl p-4 text-center cursor-pointer bg-emerald-50/40 hover:bg-emerald-50 transition ${
          disabled ? 'opacity-50 pointer-events-none' : ''
        }`}
      >
        <Upload className="w-5 h-5 text-emerald-600" />
        <span className="text-sm font-semibold text-slate-800">
          {audio.fileName ? audio.fileName : 'Upload Audio (MP3, WAV, M4A, OGG)'}
        </span>
        <span className="text-xs text-slate-500">
          {hasAudio
            ? `Total ${fmtSec(audio.duration)} • Selected ${fmtSec(audio.endTime - audio.startTime)}`
            : 'Click to select an audio file'}
        </span>
        <input
          type="file"
          accept="audio/*"
          hidden
          disabled={disabled}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadAudio(f);
            e.target.value = '';
          }}
        />
      </label>

      {hasAudio && (
        <>
          {/* Waveform Trim Visualizer */}
          <div className="relative h-14 bg-slate-50 rounded-xl border border-slate-200 overflow-hidden flex items-center px-1 gap-[2px]">
            {audio.peaks.map((p, idx) => {
              const pct = (idx / Math.max(1, audio.peaks.length - 1)) * 100;
              const active = pct >= startPct && pct <= endPct;
              return (
                <div
                  key={idx}
                  className={`flex-1 rounded-full transition-colors ${
                    active ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                  style={{ height: `${Math.max(12, p * 88)}%` }}
                />
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              <span>Start: <strong className="text-slate-800">{fmtSec(audio.startTime)}</strong></span>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, audio.endTime - 0.5)}
                step={0.1}
                value={audio.startTime}
                disabled={disabled}
                onChange={(e) => onChangeAudio({ startTime: Number(e.target.value) })}
                className="accent-emerald-600 h-6 sm:h-auto"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-slate-600">
              <span>End: <strong className="text-slate-800">{fmtSec(audio.endTime)}</strong></span>
              <input
                type="range"
                min={Math.min(audio.duration, audio.startTime + 0.5)}
                max={audio.duration}
                step={0.1}
                value={audio.endTime}
                disabled={disabled}
                onChange={(e) => onChangeAudio({ endTime: Number(e.target.value) })}
                className="accent-emerald-600 h-6 sm:h-auto"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 pt-1">
            <label className="flex items-center gap-2 flex-1 text-xs text-slate-700">
              <Volume2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={audio.volume}
                disabled={disabled}
                onChange={(e) => onChangeAudio({ volume: Number(e.target.value) })}
                className="flex-1 accent-emerald-600"
              />
              <span className="w-10 text-right font-mono">{Math.round(audio.volume * 100)}%</span>
            </label>

            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={audio.loop}
                disabled={disabled}
                onChange={(e) => onChangeAudio({ loop: e.target.checked })}
                className="accent-emerald-600 rounded"
              />
              <Repeat className="w-3.5 h-3.5 text-slate-500" />
              Loop
            </label>
          </div>
        </>
      )}
    </div>
  );
};
