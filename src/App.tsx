import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Film, Map as MapIcon, MapPin, Music } from 'lucide-react';
import { AudioPanel } from './components/AudioPanel';
import { JsonConfigModal } from './components/JsonConfigModal';
import { LocationBuilderPanel } from './components/LocationBuilderPanel';
import { PreviewStage } from './components/PreviewStage';
import { SceneEditor } from './components/SceneEditor';
import { SceneList } from './components/SceneList';
import { TimelineSettingsPanel } from './components/TimelineSettingsPanel';
import { sharedAudioEngine } from './engine/audioEngine';
import { is3DEarthStyle, sharedEarth3D } from './engine/earthRenderer';
import { startVideoExport, type ActiveExportHandle } from './engine/exporter';
import { buildRouteFromLocations, fetchRoadPathsForLocations, type RoadSegmentResult } from './engine/locationBuilder';
import { prefetchTilesForCamera } from './engine/mapTiles';
import { findPlacesForTrips } from './engine/placeNames';
import { computeSceneTimings, renderCompositionFrame } from './engine/sceneRenderer';
import {
  buildCameraPath,
  cameraAt,
  detectJsonType,
  extractTimelineTrips,
  normalizeScenesFromJson,
  prepareTrips,
  SAMPLE_TIMELINE_JSON,
} from './engine/timelineParser';
import {
  RESOLUTION_PRESETS,
  type AudioState,
  type PlaceSpot,
  type RawTimelineTrip,
  type ResolutionId,
  type Scene,
  type SceneType,
  type TimelineSettings,
  type TravelLocation,
  type VideoProjectJson,
  type VideoResolution,
} from './types/video';

type TabKey = 'timeline' | 'route' | 'scenes' | 'audio';

const DEFAULT_TIMELINE_SETTINGS: TimelineSettings = {
  title: 'MY SRI LANKA',
  year: '2026',
  minKm: 0.5,
  vehicle: 'auto',
  vehicleSize: 1.7,
  camera: 'chase',
  theme: 'rainbow',
  solidColor: '#39ff14',
  mapStyle: 'esri',
  namesLang: 'en',
};

const INITIAL_SCENES: Scene[] = [
  {
    id: 'scene-timeline-1',
    name: 'Travel Timeline Map',
    type: 'timeline',
    duration: 28,
    background: { type: 'solid', color: '#05070f' },
    texts: [],
    transition: { type: 'fade', duration: 0.5 },
  },
];

const INITIAL_AUDIO: AudioState = {
  fileName: null,
  duration: 0,
  startTime: 0,
  endTime: 0,
  volume: 0.85,
  loop: true,
  peaks: [],
};

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportHandleRef = useRef<ActiveExportHandle | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('timeline');
  const [jsonModalOpen, setJsonModalOpen] = useState(false);

  const [allTrips, setAllTrips] = useState<RawTimelineTrip[]>(() =>
    extractTimelineTrips(SAMPLE_TIMELINE_JSON)
  );
  const [manualLocations, setManualLocations] = useState<TravelLocation[]>([]);
  const [roadPaths, setRoadPaths] = useState<Map<string, RoadSegmentResult>>(() => new Map());
  const [routeMode, setRouteMode] = useState<'timeline' | 'manual'>('timeline');
  const [resolution, setResolution] = useState<VideoResolution>(RESOLUTION_PRESETS['9:16']);
  const [timelineSettings, setTimelineSettings] = useState<TimelineSettings>(DEFAULT_TIMELINE_SETTINGS);
  const [scenes, setScenes] = useState<Scene[]>(INITIAL_SCENES);
  const [selectedSceneId, setSelectedSceneId] = useState<string>(INITIAL_SCENES[0].id);
  const [audio, setAudio] = useState<AudioState>(INITIAL_AUDIO);

  const [places, setPlaces] = useState<PlaceSpot[]>([]);
  const [placeStatus, setPlaceStatus] = useState('');
  const [hiddenPlaces, setHiddenPlaces] = useState<Set<string>>(() => new Set());

  const [clock, setClock] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [mapPreloading, setMapPreloading] = useState(false);
  const [mapPreloadProgress, setMapPreloadProgress] = useState(0);
  const [status, setStatus] = useState('Sample data');

  const years = useMemo(
    () => [...new Set(allTrips.map((t) => t.date.slice(0, 4)).filter(Boolean))].sort().reverse(),
    [allTrips]
  );

  useEffect(() => {
    if (routeMode !== 'manual' || manualLocations.length < 2) return;
    let cancelled = false;
    setStatus('Snapping route to roads...');
    void fetchRoadPathsForLocations(manualLocations).then(({ paths, allSnapped }) => {
      if (cancelled) return;
      setRoadPaths(paths);
      setStatus(
        allSnapped
          ? 'Route snapped to roads'
          : 'Route updated (some segments use direct lines)'
      );
    });
    return () => {
      cancelled = true;
    };
  }, [routeMode, manualLocations]);

  const manualRoute = useMemo(
    () =>
      buildRouteFromLocations(
        manualLocations,
        timelineSettings.theme,
        timelineSettings.solidColor,
        roadPaths
      ),
    [manualLocations, timelineSettings.theme, timelineSettings.solidColor, roadPaths]
  );

  const timelineTrips = useMemo(
    () =>
      prepareTrips(
        allTrips,
        timelineSettings.year,
        timelineSettings.minKm,
        timelineSettings.theme,
        timelineSettings.solidColor,
        timelineSettings.dateRangeStart,
        timelineSettings.dateRangeEnd
      ),
    [
      allTrips,
      timelineSettings.year,
      timelineSettings.dateRangeStart,
      timelineSettings.dateRangeEnd,
      timelineSettings.minKm,
      timelineSettings.theme,
      timelineSettings.solidColor,
    ]
  );

  const trips = routeMode === 'manual' ? manualRoute.trips : timelineTrips;

  const cameraPath = useMemo(
    () => buildCameraPath(trips, timelineSettings.camera, resolution.width, resolution.height),
    [trips, timelineSettings.camera, resolution.width, resolution.height]
  );

  // Preload both 2D and 3D map tiles before starting cinematic animation
  useEffect(() => {
    const mapStyle = timelineSettings.mapStyle;
    if (!trips.length && !cameraPath.length) return;
    let cancelled = false;

    clockRef.current = 0;
    setClock(0);
    setPaused(true);
    sharedAudioEngine.stop();
    setMapPreloading(true);
    setMapPreloadProgress(5);

    if (is3DEarthStyle(mapStyle)) {
      setStatus('Loading 3D Earth globe...');
      const targetCam = cameraAt(cameraPath, 0.22);
      void sharedEarth3D
        .preloadGlobeIntro(trips, targetCam, resolution.width, resolution.height, (pct, msg) => {
          if (!cancelled) {
            setMapPreloadProgress(pct);
            setStatus(msg);
          }
        })
        .then(() => {
          if (cancelled) return;
          setStatus('Loading Satellite Hybrid tiles...');
          return prefetchTilesForCamera(cameraPath, 'satellite', resolution.width, resolution.height, (pct) => {
            if (!cancelled) {
              const totalPct = Math.min(100, 65 + Math.round(pct * 0.35));
              setMapPreloadProgress(totalPct);
              setStatus(`Loading Satellite Hybrid... ${totalPct}%`);
            }
          });
        })
        .then(() => {
          if (!cancelled) {
            setMapPreloading(false);
            setMapPreloadProgress(100);
            clockRef.current = 0;
            setClock(0);
            setPaused(false);
            setStatus('3D Globe + Satellite Hybrid ready');
          }
        });
    } else {
      setStatus('Loading map tiles...');
      void prefetchTilesForCamera(cameraPath, mapStyle, resolution.width, resolution.height, (pct) => {
        if (!cancelled) {
          setMapPreloadProgress(pct);
          setStatus(`Loading map tiles... ${pct}%`);
        }
      }).then(() => {
        if (!cancelled) {
          setMapPreloading(false);
          setMapPreloadProgress(100);
          clockRef.current = 0;
          setClock(0);
          setPaused(false);
          setStatus('Map ready');
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [timelineSettings.mapStyle, cameraPath, resolution.width, resolution.height]);

  const { totalDuration } = useMemo(() => computeSceneTimings(scenes), [scenes]);

  // Reverse-geocode places when in Timeline JSON mode; use manual locations directly in Manual mode
  useEffect(() => {
    if (routeMode === 'manual') {
      setPlaces(manualRoute.places);
      setPlaceStatus(
        manualRoute.places.length
          ? `${manualRoute.places.length} manual stops`
          : 'Add locations in the Route Builder tab'
      );
      return;
    }
    let cancelled = false;
    void findPlacesForTrips(
      timelineTrips,
      timelineSettings.namesLang,
      () => cancelled,
      (found, msg) => {
        if (!cancelled) {
          setPlaces(found);
          setPlaceStatus(msg);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [routeMode, manualRoute.places, timelineTrips, timelineSettings.namesLang]);

  // Mutable ref for 60fps animation loop
  const stateRef = useRef({
    scenes,
    totalDuration,
    trips,
    cameraPath,
    places,
    hiddenPlaces,
    timelineSettings,
    resolution,
    mapPreloading,
    mapPreloadProgress,
    paused,
    isRecording,
    clock,
  });

  stateRef.current = {
    scenes,
    totalDuration,
    trips,
    cameraPath,
    places,
    hiddenPlaces,
    timelineSettings,
    resolution,
    mapPreloading,
    mapPreloadProgress,
    paused,
    isRecording,
    clock,
  };

  const clockRef = useRef(0);
  clockRef.current = clock;

  // Main render loop (60fps canvas, throttled React clock sync at ~12fps to avoid UI lag)
  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    let lastUiSync = last;

    const tick = (now: number) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      const st = stateRef.current;

      let nextClock = clockRef.current;
      if (!st.paused) {
        nextClock = Math.min(st.totalDuration, nextClock + dt);
        if (nextClock !== clockRef.current) {
          clockRef.current = nextClock;
          if (now - lastUiSync >= 80 || nextClock >= st.totalDuration) {
            lastUiSync = now;
            setClock(nextClock);
          }
        }
        if (nextClock >= st.totalDuration && !st.isRecording) {
          sharedAudioEngine.stop();
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      // During deterministic WebCodecs export, exporter.ts drives canvas rendering directly
      if (ctx && !st.isRecording) {
        renderCompositionFrame(ctx, st.scenes, nextClock, {
          trips: st.trips,
          cameraPath: st.cameraPath,
          places: st.places,
          hiddenPlaces: st.hiddenPlaces,
          timelineSettings: st.timelineSettings,
          width: st.resolution.width,
          height: st.resolution.height,
          mapPreloading: st.mapPreloading,
          mapPreloadProgress: st.mapPreloadProgress,
          onMapError: () => {
            if (!st.isRecording) {
              setStatus('Map is not loading. Check your internet or change map style.');
            }
          },
        });
      }

      if (st.isRecording && exportHandleRef.current) {
        exportHandleRef.current.stopIfReady(nextClock);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const syncAudioFromClock = useCallback(
    (atClock: number, shouldPlay: boolean, audioCfg: AudioState = audio) => {
      if (!shouldPlay || !sharedAudioEngine.hasBuffer()) {
        sharedAudioEngine.stop();
        return;
      }
      sharedAudioEngine.startPlayback(
        atClock,
        audioCfg.startTime,
        audioCfg.endTime,
        audioCfg.volume,
        audioCfg.loop
      );
    },
    [audio]
  );

  const handleReplay = useCallback(() => {
    clockRef.current = 0;
    setClock(0);
    setPaused(false);
    syncAudioFromClock(0, true);
  }, [syncAudioFromClock]);

  const handleTogglePlay = useCallback(() => {
    if (clockRef.current >= totalDuration) {
      handleReplay();
      return;
    }
    const nextPaused = !paused;
    setPaused(nextPaused);
    syncAudioFromClock(clockRef.current, !nextPaused);
  }, [paused, totalDuration, handleReplay, syncAudioFromClock]);

  const handleSeek = useCallback((newClock: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, newClock));
    clockRef.current = clamped;
    setClock(clamped);
    setPaused(true);
    sharedAudioEngine.stop();
  }, [totalDuration]);

  const handleUploadAudio = async (file: File) => {
    try {
      setStatus(`Decoding audio: ${file.name}...`);
      const { duration, peaks } = await sharedAudioEngine.loadFile(file);
      const nextAudio: AudioState = {
        fileName: file.name,
        duration,
        startTime: 0,
        endTime: duration,
        volume: audio.volume,
        loop: audio.loop,
        peaks,
        needsRelink: false,
      };
      setAudio(nextAudio);
      setStatus(`Audio loaded: ${file.name}`);
      if (!paused) {
        syncAudioFromClock(clockRef.current, true, nextAudio);
      }
    } catch (err) {
      console.error(err);
      setStatus('Could not decode this audio file. Try MP3, WAV, M4A, or OGG.');
    }
  };

  const handleChangeAudio = (patch: Partial<AudioState>) => {
    const next = { ...audio, ...patch };
    setAudio(next);
    if (patch.volume !== undefined && patch.startTime === undefined && patch.endTime === undefined && patch.loop === undefined) {
      sharedAudioEngine.setVolume(next.volume);
    } else if (!paused) {
      syncAudioFromClock(clockRef.current, true, next);
    }
  };

  const handleClearAudio = () => {
    sharedAudioEngine.clear();
    setAudio(INITIAL_AUDIO);
    setStatus('Background audio removed.');
  };

  const applyProjectConfig = useCallback(
    async (config: VideoProjectJson, label = 'Loaded project JSON') => {
      const normalized = normalizeScenesFromJson(config);
      setScenes(normalized);
      if (normalized[0]) setSelectedSceneId(normalized[0].id);
      if (config.timeline) {
        setTimelineSettings((prev) => ({ ...prev, ...config.timeline }));
      }
      if (Array.isArray(config.locations) && config.locations.length) {
        setManualLocations(config.locations);
        setRouteMode('manual');
      }
      if (config.audio) {
        const startTime = config.audio.startTime ?? 0;
        const endTime = config.audio.endTime ?? 30;
        const volume = config.audio.volume ?? 0.85;
        const loop = config.audio.loop ?? true;

        if (config.audio.src) {
          try {
            const { duration, peaks } = await sharedAudioEngine.loadUrl(config.audio.src);
            setAudio({
              fileName: config.audio.fileName || 'remote-audio',
              src: config.audio.src,
              duration,
              startTime: Math.min(startTime, duration),
              endTime: Math.min(endTime || duration, duration),
              volume,
              loop,
              peaks,
              needsRelink: false,
            });
          } catch {
            setAudio({
              ...INITIAL_AUDIO,
              fileName: config.audio.fileName || config.audio.src,
              startTime,
              endTime,
              volume,
              loop,
              needsRelink: true,
            });
          }
        } else if (config.audio.fileName) {
          setAudio({
            ...INITIAL_AUDIO,
            fileName: config.audio.fileName,
            startTime,
            endTime,
            volume,
            loop,
            needsRelink: !sharedAudioEngine.hasBuffer(),
          });
        }
      }
      clockRef.current = 0;
      setClock(0);
      setPaused(false);
      setStatus(label);
    },
    []
  );

  const handleUploadJsonFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const detected = detectJsonType(parsed);
        if (detected.kind === 'timeline') {
          setAllTrips(detected.trips);
          const foundYears = [
            ...new Set(detected.trips.map((t) => t.date.slice(0, 4)).filter(Boolean)),
          ]
            .sort()
            .reverse();
          setTimelineSettings((prev) => ({
            ...prev,
            year: foundYears[0] || 'all',
          }));
          setStatus(`Loaded Timeline: ${file.name} (${detected.trips.length} trips)`);
          setRouteMode('timeline');
          handleReplay();
        } else if (detected.kind === 'route') {
          setManualLocations(detected.locations);
          setRouteMode('manual');
          setStatus(`Loaded Route: ${file.name} (${detected.locations.length} stops)`);
          handleReplay();
        } else if (detected.kind === 'project') {
          void applyProjectConfig(detected.config, `Loaded Project: ${file.name}`);
        } else {
          setStatus(detected.error);
        }
      } catch {
        setStatus('This is not a valid JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleAddScene = (type: SceneType) => {
    const id = `scene-${Date.now()}`;
    const newScene: Scene =
      type === 'timeline'
        ? {
            id,
            name: 'Timeline Map',
            type: 'timeline',
            duration: 15,
            background: { type: 'solid', color: '#05070f' },
            texts: [],
            transition: { type: 'fade', duration: 0.5 },
          }
        : type === 'image'
          ? {
              id,
              name: 'Photo Scene',
              type: 'image',
              duration: 5,
              background: { type: 'image', src: '', overlayOpacity: 0.35, kenBurns: true },
              texts: [
                {
                  id: `text-${Date.now()}`,
                  content: 'MOMENT',
                  x: 540,
                  y: 1500,
                  size: 64,
                  color: '#ffffff',
                  weight: 800,
                  align: 'center',
                  glow: 18,
                },
              ],
              transition: { type: 'fade', duration: 0.5 },
            }
          : {
              id,
              name: 'Title Card',
              type: 'title',
              duration: 4,
              background: { type: 'gradient', colors: ['#064e3b', '#022c22'], angle: 180 },
              texts: [
                {
                  id: `text-${Date.now()}`,
                  content: 'MY ADVENTURE',
                  x: 540,
                  y: 940,
                  size: 82,
                  color: '#6ee7b7',
                  weight: 900,
                  align: 'center',
                  glow: 20,
                },
              ],
              transition: { type: 'fade', duration: 0.5 },
            };
    setScenes((prev) => [...prev, newScene]);
    setSelectedSceneId(id);
  };

  const handleMoveScene = (index: number, delta: -1 | 1) => {
    setScenes((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleDuplicateScene = (id: string) => {
    const src = scenes.find((s) => s.id === id);
    if (!src) return;
    const copy: Scene = {
      ...structuredClone(src),
      id: `scene-${Date.now()}`,
      name: `${src.name} (Copy)`,
    };
    setScenes((prev) => [...prev, copy]);
    setSelectedSceneId(copy.id);
  };

  const handleDeleteScene = (id: string) => {
    if (scenes.length <= 1) return;
    setScenes((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (selectedSceneId === id && next[0]) setSelectedSceneId(next[0].id);
      return next;
    });
  };

  const handleStartRecord = async () => {
    if (!canvasRef.current || isRecording) return;
    if (mapPreloading || (is3DEarthStyle(timelineSettings.mapStyle) && !sharedEarth3D.isReady())) {
      setStatus('Please wait until the 3D Earth map finishes loading.');
      return;
    }
    setIsRecording(true);
    setPaused(true);
    sharedAudioEngine.stop();

    const handle = await startVideoExport({
      canvas: canvasRef.current,
      scenes,
      totalDuration,
      cameraPath,
      mapStyle: timelineSettings.mapStyle,
      audio,
      renderRuntime: {
        trips,
        cameraPath,
        places,
        hiddenPlaces,
        timelineSettings,
        width: resolution.width,
        height: resolution.height,
      },
      onStatus: setStatus,
      onStartPlayback: () => {
        clockRef.current = 0;
        setClock(0);
        setPaused(false);
      },
      onFinish: () => {
        exportHandleRef.current = null;
        setIsRecording(false);
        setPaused(true);
      },
    });
    exportHandleRef.current = handle;
  };

  const handleCancelRecord = () => {
    exportHandleRef.current?.cancel();
    setStatus('Export cancelled.');
  };

  const selectedScene = scenes.find((s) => s.id === selectedSceneId) || scenes[0];

  return (
    <div className="min-h-screen lg:h-screen overflow-x-hidden lg:overflow-hidden flex flex-col">
      <header className="px-3 sm:px-4 py-2.5 sm:py-3 lg:py-2.5 border-b border-emerald-200/80 bg-white/85 backdrop-blur-md sticky top-0 z-30 shadow-xs shrink-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-black text-sm shadow-sm shrink-0">
              TL
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 truncate">
                Time Line Video Studio
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Travel Reels • Multi-Scene Editor • Audio Export
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRecording}
            onClick={() => setJsonModalOpen(true)}
            className="px-3 sm:px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-700 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 shrink-0 touch-manipulation"
          >
            <Code2 className="w-4 h-4" />
            <span className="hidden xs:inline sm:inline">JSON Config</span>
            <span className="xs:hidden sm:hidden">JSON</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:pb-4 grid grid-cols-1 lg:grid-cols-[440px_1fr] xl:grid-cols-[480px_1fr] gap-4 sm:gap-5 items-start lg:items-stretch lg:min-h-0 lg:overflow-hidden">
        {/* Left Controls Panel */}
        <section className="flex flex-col gap-3 order-2 lg:order-1 lg:h-full lg:min-h-0 min-w-0">
          <div className="grid grid-cols-4 gap-1 p-1 bg-white border border-slate-200 rounded-2xl shadow-xs shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={`py-2.5 lg:py-2 min-h-[42px] lg:min-h-0 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer touch-manipulation ${
                activeTab === 'timeline'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Map
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('route')}
              className={`py-2.5 lg:py-2 min-h-[42px] lg:min-h-0 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer touch-manipulation ${
                activeTab === 'route'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" /> Route
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scenes')}
              className={`py-2.5 lg:py-2 min-h-[42px] lg:min-h-0 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer touch-manipulation ${
                activeTab === 'scenes'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Film className="w-3.5 h-3.5" /> Scenes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audio')}
              className={`py-2.5 lg:py-2 min-h-[42px] lg:min-h-0 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer touch-manipulation ${
                activeTab === 'audio'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Music className="w-3.5 h-3.5" /> Audio
            </button>
          </div>

          <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          {activeTab === 'route' && (
            <LocationBuilderPanel
              locations={manualLocations}
              dayColors={manualRoute.dayColors}
              routeMode={routeMode}
              mapSceneDuration={scenes.find((s) => s.type === 'timeline')?.duration ?? 28}
              disabled={isRecording}
              onChangeLocations={setManualLocations}
              onChangeRouteMode={setRouteMode}
              onChangeMapDuration={(dur) =>
                setScenes((prev) =>
                  prev.map((s) => (s.type === 'timeline' ? { ...s, duration: dur } : s))
                )
              }
              onStatus={setStatus}
            />
          )}

          {activeTab === 'timeline' && (
            <TimelineSettingsPanel
              settings={timelineSettings}
              years={years}
              trips={trips}
              places={places}
              placeStatus={placeStatus}
              hiddenPlaces={hiddenPlaces}
              disabled={isRecording}
              onChangeSettings={(patch) => {
                setTimelineSettings((prev) => ({ ...prev, ...patch }));
              }}
              onUploadJsonFile={handleUploadJsonFile}
              onTogglePlace={(name) => {
                setHiddenPlaces((prev) => {
                  const next = new Set(prev);
                  if (next.has(name)) next.delete(name);
                  else next.add(name);
                  return next;
                });
              }}
            />
          )}

          {activeTab === 'scenes' && (
            <>
              <SceneList
                scenes={scenes}
                selectedSceneId={selectedScene.id}
                disabled={isRecording}
                onSelect={setSelectedSceneId}
                onAdd={handleAddScene}
                onMove={handleMoveScene}
                onDuplicate={handleDuplicateScene}
                onDelete={handleDeleteScene}
              />
              <SceneEditor
                scene={selectedScene}
                disabled={isRecording}
                onUpdateScene={(patch) =>
                  setScenes((prev) =>
                    prev.map((s) => (s.id === selectedScene.id ? { ...s, ...patch } : s))
                  )
                }
              />
            </>
          )}

          {activeTab === 'audio' && (
            <AudioPanel
              audio={audio}
              disabled={isRecording}
              onUploadAudio={(f) => void handleUploadAudio(f)}
              onChangeAudio={handleChangeAudio}
              onClearAudio={handleClearAudio}
            />
          )}
          </div>
        </section>

        {/* Right Preview Stage */}
        <div className="order-1 lg:order-2 lg:h-full lg:min-h-0 lg:overflow-hidden">
          <PreviewStage
            canvasRef={canvasRef}
            resolution={resolution}
            clock={clock}
            totalDuration={totalDuration}
            paused={paused}
            isRecording={isRecording}
            mapPreloading={mapPreloading}
            status={status}
            onChangeResolution={(id: ResolutionId) => setResolution(RESOLUTION_PRESETS[id])}
            onTogglePlay={handleTogglePlay}
            onReplay={handleReplay}
            onSeek={handleSeek}
            onStartRecord={() => void handleStartRecord()}
            onCancelRecord={handleCancelRecord}
          />
        </div>
      </main>

      <JsonConfigModal
        open={jsonModalOpen}
        scenes={scenes}
        audio={audio}
        timelineSettings={timelineSettings}
        locations={manualLocations}
        onClose={() => setJsonModalOpen(false)}
        onApplyJson={(cfg) => void applyProjectConfig(cfg)}
      />
    </div>
  );
}

export default App;
