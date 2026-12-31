import React from 'react';
import { Palette, Plus, Sliders, Trash2, Type } from 'lucide-react';
import type { BackgroundConfig, Scene, TextLayer, TransitionType } from '../types/video';

interface SceneEditorProps {
  scene: Scene;
  disabled: boolean;
  onUpdateScene: (patch: Partial<Scene>) => void;
}

export const SceneEditor: React.FC<SceneEditorProps> = ({ scene, disabled, onUpdateScene }) => {
  const updateBg = (bg: BackgroundConfig) => onUpdateScene({ background: bg });

  const addTextLayer = () => {
    const newLayer: TextLayer = {
      id: `text-${Date.now()}`,
      content: 'New Text',
      x: 540,
      y: 960,
      size: 64,
      color: '#ffffff',
      weight: 800,
      align: 'center',
      glow: 18,
    };
    onUpdateScene({ texts: [...scene.texts, newLayer] });
  };

  const updateTextLayer = (id: string, patch: Partial<TextLayer>) => {
    onUpdateScene({
      texts: scene.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
  };

  const removeTextLayer = (id: string) => {
    onUpdateScene({ texts: scene.texts.filter((t) => t.id !== id) });
  };

  const handleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateBg({
          type: 'image',
          src: reader.result,
          overlayOpacity: scene.background.type === 'image' ? scene.background.overlayOpacity : 0.35,
          kenBurns: scene.background.type === 'image' ? scene.background.kenBurns : true,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4">
      <div className="flex items-center gap-2 font-bold text-sm text-cyan-300">
        <Sliders className="w-4 h-4" />
        <span>Edit Scene: {scene.name}</span>
      </div>

      {/* Name & Duration */}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          Scene Name
          <input
            type="text"
            value={scene.name}
            disabled={disabled}
            onChange={(e) => onUpdateScene({ name: e.target.value })}
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          <span>
            Duration: <strong className="text-slate-200">{scene.duration}s</strong>
          </span>
          <input
            type="range"
            min={1}
            max={90}
            step={1}
            value={scene.duration}
            disabled={disabled}
            onChange={(e) => onUpdateScene({ duration: Number(e.target.value) })}
            className="accent-cyan-400 mt-2"
          />
        </label>
      </div>

      {/* Transition */}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          Transition In
          <select
            value={scene.transition.type}
            disabled={disabled}
            onChange={(e) =>
              onUpdateScene({
                transition: { ...scene.transition, type: e.target.value as TransitionType },
              })
            }
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
          >
            <option value="none">None (Cut)</option>
            <option value="fade">Fade</option>
            <option value="slide-left">Slide Left</option>
            <option value="zoom">Zoom Fade</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          <span>
            Transition Time: <strong className="text-slate-200">{scene.transition.duration}s</strong>
          </span>
          <input
            type="range"
            min={0.1}
            max={2}
            step={0.1}
            value={scene.transition.duration}
            disabled={disabled || scene.transition.type === 'none'}
            onChange={(e) =>
              onUpdateScene({
                transition: { ...scene.transition, duration: Number(e.target.value) },
              })
            }
            className="accent-cyan-400 mt-2 disabled:opacity-40"
          />
        </label>
      </div>

      {/* Background (for title & image scenes) */}
      {scene.type !== 'timeline' && (
        <div className="border-t border-slate-800 pt-3 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-cyan-400" /> Background
            </span>
            <select
              value={scene.background.type}
              disabled={disabled}
              onChange={(e) => {
                const t = e.target.value;
                if (t === 'solid') updateBg({ type: 'solid', color: '#0b1120' });
                else if (t === 'gradient') updateBg({ type: 'gradient', colors: ['#0f172a', '#1e1b4b'], angle: 180 });
                else updateBg({ type: 'image', src: '', overlayOpacity: 0.35, kenBurns: true });
              }}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white"
            >
              <option value="solid">Solid Color</option>
              <option value="gradient">Gradient</option>
              <option value="image">Image</option>
            </select>
          </div>

          {scene.background.type === 'solid' && (
            <label className="flex items-center gap-3 text-xs text-slate-400">
              Color
              <input
                type="color"
                value={scene.background.color}
                disabled={disabled}
                onChange={(e) => updateBg({ type: 'solid', color: e.target.value })}
                className="w-14 h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer"
              />
            </label>
          )}

          {scene.background.type === 'gradient' && (
            <div className="grid grid-cols-3 gap-2 items-center">
              <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                Top Color
                <input
                  type="color"
                  value={scene.background.colors[0]}
                  disabled={disabled}
                  onChange={(e) =>
                    updateBg({
                      type: 'gradient',
                      colors: [e.target.value, scene.background.type === 'gradient' ? scene.background.colors[1] : '#03050b'],
                      angle: scene.background.type === 'gradient' ? scene.background.angle : 180,
                    })
                  }
                  className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                Bottom Color
                <input
                  type="color"
                  value={scene.background.colors[1]}
                  disabled={disabled}
                  onChange={(e) =>
                    updateBg({
                      type: 'gradient',
                      colors: [scene.background.type === 'gradient' ? scene.background.colors[0] : '#0f172a', e.target.value],
                      angle: scene.background.type === 'gradient' ? scene.background.angle : 180,
                    })
                  }
                  className="w-full h-9 rounded-lg bg-slate-950 border border-slate-700 cursor-pointer"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                Angle ({scene.background.angle}°)
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={scene.background.angle}
                  disabled={disabled}
                  onChange={(e) =>
                    updateBg({
                      type: 'gradient',
                      colors: scene.background.type === 'gradient' ? scene.background.colors : ['#0f172a', '#03050b'],
                      angle: Number(e.target.value),
                    })
                  }
                  className="accent-cyan-400"
                />
              </label>
            </div>
          )}

          {scene.background.type === 'image' && (
            <div className="flex flex-col gap-2">
              <label className="flex items-center justify-center border border-dashed border-slate-600 hover:border-cyan-400 rounded-xl p-2.5 text-xs text-slate-300 cursor-pointer">
                <span>Upload Background Image</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={disabled}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                <label className="flex items-center gap-2 flex-1">
                  Darken
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.05}
                    value={scene.background.overlayOpacity ?? 0.35}
                    disabled={disabled}
                    onChange={(e) =>
                      updateBg({
                        ...(scene.background as Extract<BackgroundConfig, { type: 'image' }>),
                        overlayOpacity: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-cyan-400"
                  />
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scene.background.kenBurns ?? true}
                    disabled={disabled}
                    onChange={(e) =>
                      updateBg({
                        ...(scene.background as Extract<BackgroundConfig, { type: 'image' }>),
                        kenBurns: e.target.checked,
                      })
                    }
                    className="accent-cyan-400"
                  />
                  Slow Zoom
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Text Layers */}
      <div className="border-t border-slate-800 pt-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Type className="w-3.5 h-3.5 text-cyan-400" /> Text Overlays ({scene.texts.length})
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={addTextLayer}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3 h-3" /> Add Text
          </button>
        </div>

        {scene.texts.map((layer, idx) => (
          <div key={layer.id} className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-400">Text #{idx + 1}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeTextLayer(layer.id)}
                className="text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={2}
              value={layer.content}
              disabled={disabled}
              onChange={(e) => updateTextLayer(layer.id, { content: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-white resize-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                Size ({layer.size}px)
                <input
                  type="range"
                  min={22}
                  max={140}
                  value={layer.size}
                  disabled={disabled}
                  onChange={(e) => updateTextLayer(layer.id, { size: Number(e.target.value) })}
                  className="accent-cyan-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                Y Pos
                <input
                  type="range"
                  min={120}
                  max={1800}
                  value={layer.y}
                  disabled={disabled}
                  onChange={(e) => updateTextLayer(layer.id, { y: Number(e.target.value) })}
                  className="accent-cyan-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                Color
                <input
                  type="color"
                  value={layer.color}
                  disabled={disabled}
                  onChange={(e) => updateTextLayer(layer.id, { color: e.target.value })}
                  className="w-full h-7 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                />
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
