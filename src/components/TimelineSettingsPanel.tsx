import React, { useState } from 'react';
import { Car, Calendar, FolderOpen, MapPin, Sparkles } from 'lucide-react';
import type {
  CameraMode,
  MapStyle,
  PlaceNameLang,
  PlaceSpot,
  PreparedTrip,
  ThemeName,
  TimelineSettings,
  VehicleType,
} from '../types/video';

interface TimelineSettingsPanelProps {
  settings: TimelineSettings;
  years: string[];
  trips: PreparedTrip[];
  places: PlaceSpot[];
  placeStatus: string;
  hiddenPlaces: Set<string>;
  disabled: boolean;
  onChangeSettings: (patch: Partial<TimelineSettings>) => void;
  onUploadJsonFile: (file: File) => void;
  onTogglePlace: (name: string) => void;
}

export const TimelineSettingsPanel: React.FC<TimelineSettingsPanelProps> = ({
  settings,
  years,
  trips,
  places,
  placeStatus,
  hiddenPlaces,
  disabled,
  onChangeSettings,
  onUploadJsonFile,
  onTogglePlace,
}) => {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      {/* Dropzone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files[0];
          if (f) onUploadJsonFile(f);
        }}
        className={`block border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition ${
          dragOver ? 'border-cyan-300 bg-cyan-500/15' : 'border-cyan-600/60 bg-cyan-500/5 hover:border-cyan-400'
        } ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
      >
        <div className="flex items-center justify-center gap-2 font-bold text-sm text-cyan-200 mb-1">
          <FolderOpen className="w-4 h-4" />
          <span>Upload Timeline or Project JSON</span>
        </div>
        <span className="text-xs text-slate-400">Tap to choose a .json file, or drag and drop it here</span>
        <input
          type="file"
          accept=".json,application/json"
          hidden
          disabled={disabled}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadJsonFile(f);
            e.target.value = '';
          }}
        />
      </label>

      {/* Vehicle & Camera */}
      <details className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4" open>
        <summary className="cursor-pointer font-bold text-sm text-slate-100 flex items-center gap-2">
          <Car className="w-4 h-4 text-cyan-400" /> Vehicle &amp; camera
        </summary>
        <div className="pt-3 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              3D vehicle
              <select
                value={settings.vehicle}
                disabled={disabled}
                onChange={(e) => onChangeSettings({ vehicle: e.target.value as VehicleType })}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="auto">Auto (from file)</option>
                <option value="car">🚗 Car</option>
                <option value="bike">🏍️ Bike</option>
                <option value="tuk">🛺 Tuk-tuk</option>
                <option value="van">🚐 Van</option>
                <option value="bus">🚌 Bus</option>
                <option value="none">No vehicle</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              Camera
              <select
                value={settings.camera}
                disabled={disabled}
                onChange={(e) => onChangeSettings({ camera: e.target.value as CameraMode })}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="chase">Vehicle chase</option>
                <option value="follow">Cinematic follow</option>
                <option value="fit">Fit all trips</option>
                <option value="island">Full Sri Lanka</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Vehicle size ({settings.vehicleSize.toFixed(1)}x)
            <input
              type="range"
              min={0.8}
              max={3}
              step={0.1}
              value={settings.vehicleSize}
              disabled={disabled}
              onChange={(e) => onChangeSettings({ vehicleSize: Number(e.target.value) })}
              className="accent-cyan-400"
            />
          </label>
        </div>
      </details>

      {/* Video Style */}
      <details className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
        <summary className="cursor-pointer font-bold text-sm text-slate-100 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-fuchsia-400" /> Map &amp; neon style
        </summary>
        <div className="pt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Video title
            <input
              type="text"
              maxLength={24}
              value={settings.title}
              disabled={disabled}
              onChange={(e) => onChangeSettings({ title: e.target.value })}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              Neon colors
              <select
                value={settings.theme}
                disabled={disabled}
                onChange={(e) => onChangeSettings({ theme: e.target.value as ThemeName })}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="rainbow">Rainbow</option>
                <option value="cyber">Cyber</option>
                <option value="sunset">Sunset</option>
                <option value="solid">Solid color</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              Solid line color
              <input
                type="color"
                value={settings.solidColor}
                disabled={disabled}
                onChange={(e) => onChangeSettings({ theme: 'solid', solidColor: e.target.value })}
                className="w-full h-10 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer p-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-400 col-span-2">
              Map style
              <select
                value={settings.mapStyle}
                disabled={disabled}
                onChange={(e) => onChangeSettings({ mapStyle: e.target.value as MapStyle })}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="esri">Dark gray (Neon)</option>
                <option value="labels">Dark with labels</option>
                <option value="midnight">Midnight blue</option>
                <option value="green">Green (dark neon)</option>
                <option value="google">Google Maps (Light UI)</option>
                <option value="natural">Street map (Light)</option>
                <option value="terrain">Terrain / Topo</option>
                <option value="satellite">Satellite hybrid</option>
              </select>
            </label>
          </div>
        </div>
      </details>

      {/* Trips */}
      <details className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
        <summary className="cursor-pointer font-bold text-sm text-slate-100 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-emerald-400" /> Trips ({trips.length})
        </summary>
        <div className="pt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Year
            <select
              value={settings.year}
              disabled={disabled}
              onChange={(e) => onChangeSettings({ year: e.target.value })}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
              <option value="all">All years</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            <span>
              Minimum trip distance: <strong className="text-slate-200">{settings.minKm} km</strong>
            </span>
            <input
              type="range"
              min={0}
              max={20}
              step={0.5}
              value={settings.minKm}
              disabled={disabled}
              onChange={(e) => onChangeSettings({ minKm: Number(e.target.value) })}
              className="accent-cyan-400"
            />
          </label>
          <div className="max-h-48 overflow-y-auto flex flex-col gap-1.5 pr-1">
            {trips.slice(0, 200).map((t) => (
              <div
                key={t.id}
                className="flex justify-between text-xs px-2.5 py-2 rounded-lg bg-slate-950 border-l-4"
                style={{ borderColor: t.color }}
              >
                <span className="text-slate-300">
                  #{t.id} • {t.date}
                </span>
                <strong className="text-slate-100">{t.km.toFixed(1)} km</strong>
              </div>
            ))}
          </div>
        </div>
      </details>

      {/* Place names */}
      <details className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
        <summary className="cursor-pointer font-bold text-sm text-slate-100 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-sky-400" /> Place names
        </summary>
        <div className="pt-3 flex flex-col gap-2.5">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Names on map
            <select
              value={settings.namesLang}
              disabled={disabled}
              onChange={(e) => onChangeSettings({ namesLang: e.target.value as PlaceNameLang })}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
            >
              <option value="en">English</option>
              <option value="si">Sinhala</option>
              <option value="off">Hide names</option>
            </select>
          </label>
          {placeStatus && <p className="text-xs text-slate-400">{placeStatus}</p>}
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
            {places.map((q) => {
              const isOff = hiddenPlaces.has(q.name);
              return (
                <button
                  key={q.name}
                  type="button"
                  disabled={disabled}
                  onClick={() => onTogglePlace(q.name)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border border-slate-700 bg-slate-950 cursor-pointer transition ${
                    isOff ? 'opacity-40 line-through' : 'text-slate-200 hover:border-cyan-400'
                  }`}
                >
                  {q.name}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">
            Trip start and end coordinates are sent to OpenStreetMap to find names.
          </p>
        </div>
      </details>
    </div>
  );
};
