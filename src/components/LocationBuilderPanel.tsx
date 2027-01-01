import React, { useState } from 'react';
import {
  Calendar,
  Download,
  Edit3,
  GripVertical,
  Image as ImageIcon,
  MapPin,
  Plane,
  Plus,
  Search,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import {
  exportLocationsToJson,
  groupLocationsByDate,
  isDifferentCountry,
  parseLocationsJson,
  searchLocations,
  sortLocations,
  type SearchPlaceResult,
} from '../engine/locationBuilder';
import type { LocationMedia, TravelLocation } from '../types/video';

interface LocationBuilderPanelProps {
  locations: TravelLocation[];
  dayColors: Record<string, string>;
  routeMode: 'timeline' | 'manual';
  mapSceneDuration: number;
  disabled: boolean;
  onChangeLocations: (next: TravelLocation[]) => void;
  onChangeRouteMode: (mode: 'timeline' | 'manual') => void;
  onChangeMapDuration: (duration: number) => void;
  onStatus: (msg: string) => void;
}

export const LocationBuilderPanel: React.FC<LocationBuilderPanelProps> = ({
  locations,
  dayColors,
  routeMode,
  mapSceneDuration,
  disabled,
  onChangeLocations,
  onChangeRouteMode,
  onChangeMapDuration,
  onStatus,
}) => {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchPlaceResult[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [country, setCountry] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [media, setMedia] = useState<LocationMedia | undefined>(undefined);

  const [draggedId, setDraggedId] = useState<string | null>(null);

  const sortedAll = sortLocations(locations);
  const flightIds = new Set<string>();
  for (let i = 1; i < sortedAll.length; i++) {
    if (isDifferentCountry(sortedAll[i - 1], sortedAll[i])) {
      flightIds.add(sortedAll[i].id);
    }
  }

  const grouped = groupLocationsByDate(locations);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const found = await searchLocations(query);
      setResults(found);
      if (!found.length) onStatus('No places found for that search.');
    } catch {
      onStatus('Location search failed. Check your internet or enter coordinates manually.');
    } finally {
      setSearching(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setLat('');
    setLng('');
    setCountry('');
    setDescription('');
    setMedia(undefined);
    setResults([]);
    setQuery('');
  };

  const handleSaveLocation = () => {
    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    if (!name.trim() || !Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      onStatus('Please enter a valid place name, latitude, and longitude.');
      return;
    }

    if (editingId) {
      const next = locations.map((loc) =>
        loc.id === editingId
          ? {
              ...loc,
              name: name.trim(),
              lat: parsedLat,
              lng: parsedLng,
              country: country.trim() || undefined,
              date: date || new Date().toISOString().slice(0, 10),
              description: description.trim() || undefined,
              media,
            }
          : loc
      );
      onChangeLocations(next);
      onChangeRouteMode('manual');
      onStatus(`Updated stop: ${name.trim()}`);
      resetForm();
      return;
    }

    const newLoc: TravelLocation = {
      id: `loc-${Date.now()}`,
      name: name.trim(),
      lat: parsedLat,
      lng: parsedLng,
      country: country.trim() || undefined,
      date: date || new Date().toISOString().slice(0, 10),
      order: locations.length,
      description: description.trim() || undefined,
      media,
    };
    onChangeLocations([...locations, newLoc]);
    onChangeRouteMode('manual');
    onStatus(`Added stop: ${newLoc.name}`);
    resetForm();
  };

  const handleEdit = (loc: TravelLocation) => {
    setEditingId(loc.id);
    setName(loc.name);
    setLat(String(loc.lat));
    setLng(String(loc.lng));
    setCountry(loc.country || '');
    setDate(loc.date);
    setDescription(loc.description || '');
    setMedia(loc.media);
  };

  const handleDelete = (id: string) => {
    const next = locations.filter((l) => l.id !== id);
    onChangeLocations(next);
    if (editingId === id) resetForm();
  };

  const handleMediaFile = (file: File) => {
    const isVideo = file.type.startsWith('video/');
    if (isVideo) {
      const url = URL.createObjectURL(file);
      setMedia({ type: 'video', src: url, fileName: file.name });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMedia({ type: 'image', src: reader.result, fileName: file.name });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDropOnItem = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const dragged = locations.find((l) => l.id === draggedId);
    const target = locations.find((l) => l.id === targetId);
    if (!dragged || !target) return;

    const remaining = locations.filter((l) => l.id !== draggedId);
    const targetIdx = remaining.findIndex((l) => l.id === targetId);
    const updatedDragged: TravelLocation = { ...dragged, date: target.date };
    remaining.splice(targetIdx, 0, updatedDragged);

    const reindexed = remaining.map((l, idx) => ({ ...l, order: idx }));
    onChangeLocations(reindexed);
    setDraggedId(null);
  };

  const handleExportJson = () => {
    const json = exportLocationsToJson(locations);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'travel-route.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    onStatus('Exported travel-route.json');
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const locs = parseLocationsJson(parsed);
        if (!locs) {
          onStatus('Invalid travel route JSON file.');
          return;
        }
        onChangeLocations(locs);
        onChangeRouteMode('manual');
        onStatus(`Imported ${locs.length} locations from ${file.name}`);
      } catch {
        onStatus('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Switch & Map Duration */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-cyan-300">
            <MapPin className="w-4 h-4" />
            <span>Route Source</span>
          </div>
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChangeRouteMode('manual')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                routeMode === 'manual' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Manual ({locations.length})
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChangeRouteMode('timeline')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                routeMode === 'timeline' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Timeline JSON
            </button>
          </div>
        </div>

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          <span>
            Map Scene Duration: <strong className="text-slate-200">{mapSceneDuration}s</strong>
          </span>
          <input
            type="range"
            min={5}
            max={90}
            step={1}
            value={mapSceneDuration}
            disabled={disabled}
            onChange={(e) => onChangeMapDuration(Number(e.target.value))}
            className="accent-cyan-400"
          />
        </label>
      </div>

      {/* Add / Edit Location Form */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-sm text-slate-100">
            {editingId ? 'Edit Visited Location' : 'Add Visited Location'}
          </span>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {/* Search Place */}
        <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
          <input
            type="text"
            value={query}
            disabled={disabled}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search place (e.g. Ella, Sri Lanka)..."
            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            disabled={disabled || searching}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" />
            {searching ? '...' : 'Find'}
          </button>
        </form>

        {results.length > 0 && (
          <div className="max-h-32 overflow-y-auto flex flex-col gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1.5">
            {results.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setName(r.name);
                  setLat(r.lat.toFixed(5));
                  setLng(r.lng.toFixed(5));
                  setCountry(r.country || '');
                  setResults([]);
                }}
                className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-xs text-slate-200 truncate cursor-pointer"
              >
                <strong className="text-cyan-300">{r.name}</strong> —{' '}
                <span className="text-slate-400">{r.displayName}</span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Place Name
            <input
              type="text"
              value={name}
              disabled={disabled}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sigiriya Rock"
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Visit Date
            <input
              type="date"
              value={date}
              disabled={disabled}
              onChange={(e) => setDate(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Latitude
            <input
              type="number"
              step="any"
              value={lat}
              disabled={disabled}
              onChange={(e) => setLat(e.target.value)}
              placeholder="7.9570"
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Longitude
            <input
              type="number"
              step="any"
              value={lng}
              disabled={disabled}
              onChange={(e) => setLng(e.target.value)}
              placeholder="80.7603"
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            value={country}
            disabled={disabled}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Country (auto or e.g. LK, JP)"
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={description}
            disabled={disabled}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional note (e.g. Sunrise hike)"
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 hover:border-cyan-400 text-xs text-slate-300 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
            <span>{media ? media.fileName || 'Media attached' : 'Attach Photo / Video'}</span>
            <input
              type="file"
              accept="image/*,video/*"
              hidden
              disabled={disabled}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleMediaFile(f);
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            disabled={disabled}
            onClick={handleSaveLocation}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {editingId ? 'Save Stop' : 'Add Stop'}
          </button>
        </div>
      </div>

      {/* Travel Timeline Grouped by Date */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-cyan-300">
            <Calendar className="w-4 h-4" />
            <span>Travel Timeline ({locations.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <label className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3 h-3" /> Import
              <input
                type="file"
                accept=".json,application/json"
                hidden
                disabled={disabled}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportJson(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              disabled={disabled || !locations.length}
              onClick={handleExportJson}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3 h-3" /> Export
            </button>
          </div>
        </div>

        {grouped.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">
            No manual locations yet. Search or enter places above to build your route!
          </p>
        ) : (
          <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
            {grouped.map((group) => {
              const dayColor = dayColors[group.date] || '#00e5ff';
              return (
                <div key={group.date} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: dayColor, boxShadow: `0 0 8px ${dayColor}` }}
                    />
                    <span>{group.date}</span>
                    <span className="text-slate-500 font-normal">({group.items.length} stops)</span>
                  </div>
                  {group.items.map((loc, idx) => (
                    <div
                      key={loc.id}
                      draggable={!disabled}
                      onDragStart={() => setDraggedId(loc.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOnItem(loc.id)}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        <span className="text-[11px] font-mono text-slate-500">#{idx + 1}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate flex items-center gap-1.5">
                            {loc.name}
                            {loc.country && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                                {loc.country}
                              </span>
                            )}
                            {flightIds.has(loc.id) && (
                              <span title="Cross-country flight">
                                <Plane className="w-3 h-3 text-sky-400 shrink-0" />
                              </span>
                            )}
                            {loc.media && (
                              loc.media.type === 'video' ? (
                                <Video className="w-3 h-3 text-fuchsia-400 shrink-0" />
                              ) : (
                                <ImageIcon className="w-3 h-3 text-emerald-400 shrink-0" />
                              )
                            )}
                          </div>
                          {loc.description && (
                            <div className="text-[11px] text-slate-400 truncate">{loc.description}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleEdit(loc)}
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-300 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleDelete(loc.id)}
                          className="p-1 rounded hover:bg-slate-800 text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
