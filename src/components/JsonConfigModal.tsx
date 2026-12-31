import React, { useState } from 'react';
import { Code2, Download, Sparkles, X } from 'lucide-react';
import type { AudioState, Scene, TimelineSettings, TravelLocation, VideoProjectJson } from '../types/video';

interface JsonConfigModalProps {
  open: boolean;
  scenes: Scene[];
  audio: AudioState;
  timelineSettings: TimelineSettings;
  locations?: TravelLocation[];
  onClose: () => void;
  onApplyJson: (config: VideoProjectJson) => void;
}

const SAMPLE_PROJECT_JSON: VideoProjectJson = {
  version: 1,
  title: 'Sri Lanka Roadtrip Reel',
  resolution: { width: 1080, height: 1920 },
  audio: {
    fileName: 'background-track.mp3',
    startTime: 0,
    endTime: 30,
    volume: 0.85,
    loop: true,
  },
  timeline: {
    title: 'MY SRI LANKA',
    vehicle: 'car',
    camera: 'chase',
    theme: 'rainbow',
    mapStyle: 'esri',
  },
  scenes: [
    {
      id: 'intro',
      name: 'Neon Intro',
      type: 'title',
      duration: 3,
      background: { type: 'gradient', colors: ['#0f172a', '#1e1b4b'], angle: 180 },
      texts: [
        { content: 'SRI LANKA', x: 540, y: 860, size: 96, color: '#7df9ff', align: 'center', glow: 28 },
        { content: '2026 TRAVEL REEL', x: 540, y: 970, size: 38, color: '#f472b6', align: 'center', glow: 14 },
      ],
      transition: { type: 'fade', duration: 0.5 },
    },
    {
      id: 'map-main',
      name: 'Timeline Journey',
      type: 'timeline',
      duration: 18,
      transition: { type: 'fade', duration: 0.6 },
    },
    {
      id: 'outro',
      name: 'Outro Card',
      type: 'title',
      duration: 3,
      background: { type: 'solid', color: '#03050b' },
      texts: [
        { content: 'THANKS FOR WATCHING', x: 540, y: 920, size: 58, color: '#ffffff', align: 'center', glow: 20 },
      ],
      transition: { type: 'zoom', duration: 0.5 },
    },
  ],
};

export const JsonConfigModal: React.FC<JsonConfigModalProps> = ({
  open,
  scenes,
  audio,
  timelineSettings,
  locations,
  onClose,
  onApplyJson,
}) => {
  const currentProject: VideoProjectJson = {
    version: 1,
    title: timelineSettings.title,
    resolution: { width: 1080, height: 1920 },
    ...(audio.fileName
      ? {
          audio: {
            ...(audio.src ? { src: audio.src } : {}),
            fileName: audio.fileName,
            startTime: Number(audio.startTime.toFixed(2)),
            endTime: Number(audio.endTime.toFixed(2)),
            volume: Number(audio.volume.toFixed(2)),
            loop: audio.loop,
          },
        }
      : {}),
    timeline: timelineSettings,
    ...(locations && locations.length ? { locations } : {}),
    scenes,
  };

  const [text, setText] = useState(() => JSON.stringify(currentProject, null, 2));
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleApply = () => {
    try {
      const parsed = JSON.parse(text) as VideoProjectJson;
      if (!parsed || !Array.isArray(parsed.scenes) || !parsed.scenes.length) {
        setError('JSON must contain a non-empty "scenes" array.');
        return;
      }
      setError(null);
      onApplyJson(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON syntax');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'video-project-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl flex flex-col max-h-[88vh] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-cyan-300">
            <Code2 className="w-5 h-5" />
            <span>JSON Video Configuration</span>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 flex-1 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setText(JSON.stringify(SAMPLE_PROJECT_JSON, null, 2));
                setError(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Load Sample Multi-Scene JSON
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            className="w-full flex-1 min-h-[300px] bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          />

          {error && <p className="text-xs text-rose-400">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold text-white cursor-pointer"
          >
            Apply Configuration
          </button>
        </div>
      </div>
    </div>
  );
};
