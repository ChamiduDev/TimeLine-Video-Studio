import React from 'react';
import { ArrowDown, ArrowUp, Copy, Film, Image, Map as MapIcon, Plus, Trash2, Type } from 'lucide-react';
import type { Scene, SceneType } from '../types/video';

interface SceneListProps {
  scenes: Scene[];
  selectedSceneId: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  onAdd: (type: SceneType) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

const TYPE_ICON: Record<SceneType, React.ReactNode> = {
  timeline: <MapIcon className="w-3.5 h-3.5 text-emerald-600" />,
  title: <Type className="w-3.5 h-3.5 text-teal-600" />,
  image: <Image className="w-3.5 h-3.5 text-green-600" />,
};

export const SceneList: React.FC<SceneListProps> = ({
  scenes,
  selectedSceneId,
  disabled,
  onSelect,
  onAdd,
  onMove,
  onDuplicate,
  onDelete,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm text-emerald-700">
          <Film className="w-4 h-4" />
          <span>Scenes ({scenes.length})</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAdd('title')}
            className="px-2.5 py-2 lg:py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer disabled:opacity-50 touch-manipulation"
          >
            <Plus className="w-3 h-3" /> Title
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAdd('image')}
            className="px-2.5 py-2 lg:py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer disabled:opacity-50 touch-manipulation"
          >
            <Plus className="w-3 h-3" /> Image
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAdd('timeline')}
            className="px-2.5 py-2 lg:py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer disabled:opacity-50 touch-manipulation"
          >
            <Plus className="w-3 h-3" /> Map
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1">
        {scenes.map((scene, idx) => {
          const isSelected = scene.id === selectedSceneId;
          return (
            <div
              key={scene.id}
              onClick={() => onSelect(scene.id)}
              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                isSelected
                  ? 'bg-emerald-50 border-emerald-400'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-mono text-slate-400 w-4">{idx + 1}</span>
                {TYPE_ICON[scene.type]}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-800 truncate">{scene.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {scene.duration}s • {scene.transition.type === 'none' ? 'Cut' : scene.transition.type}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  disabled={disabled || idx === 0}
                  onClick={() => onMove(idx, -1)}
                  title="Move up"
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || idx === scenes.length - 1}
                  onClick={() => onMove(idx, 1)}
                  title="Move down"
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onDuplicate(scene.id)}
                  title="Duplicate"
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || scenes.length <= 1}
                  onClick={() => onDelete(scene.id)}
                  title="Delete"
                  className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
