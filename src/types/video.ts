export interface LatLng {
  lat: number;
  lng: number;
}

export interface MercPoint {
  x: number;
  y: number;
}

export interface RawTimelineTrip {
  date: string;
  points: LatLng[];
  km: number;
  type?: string;
}

export interface PreparedTrip extends RawTimelineTrip {
  id: number;
  color: string;
  m: MercPoint[];
  cum: number[];
  from: number;
  to: number;
}

export interface CameraStep {
  x: number;
  y: number;
  z: number;
}

export type VehicleType = 'auto' | 'car' | 'bike' | 'tuk' | 'van' | 'bus' | 'none';
export type CameraMode = 'chase' | 'follow' | 'fit' | 'island';
export type ThemeName = 'rainbow' | 'cyber' | 'sunset' | 'solid';
export type MapStyle = 'esri' | 'labels' | 'green' | 'natural' | 'google' | 'satellite' | 'terrain' | 'midnight' | 'space-zoom';
export type PlaceNameLang = 'en' | 'si' | 'off';

export interface PlaceSpot {
  name: string;
  m: MercPoint;
  at: number;
  visits: number;
  date?: string;
  color?: string;
  description?: string;
  media?: LocationMedia;
}

export interface LocationMedia {
  type: 'image' | 'video';
  src: string;
  fileName?: string;
}

export type ResolutionId = '9:16' | '16:9' | '1:1' | '4:5';

export interface VideoResolution {
  id: ResolutionId;
  label: string;
  width: number;
  height: number;
}

export const RESOLUTION_PRESETS: Record<ResolutionId, VideoResolution> = {
  '9:16': { id: '9:16', label: '9:16 Reel (1080×1920)', width: 1080, height: 1920 },
  '16:9': { id: '16:9', label: '16:9 Landscape (1920×1080)', width: 1920, height: 1080 },
  '1:1': { id: '1:1', label: '1:1 Square (1080×1080)', width: 1080, height: 1080 },
  '4:5': { id: '4:5', label: '4:5 Portrait (1080×1350)', width: 1080, height: 1350 },
};

export interface TravelLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  date: string;
  order: number;
  country?: string;
  description?: string;
  media?: LocationMedia;
}

export interface SavedRouteTimeline {
  id: string;
  name: string;
  locations: TravelLocation[];
  createdAt: string;
}

export interface TextLayer {
  id: string;
  content: string;
  x: number;
  y: number;
  size: number;
  color: string;
  weight?: number;
  align?: 'left' | 'center' | 'right';
  glow?: number;
}

export type BackgroundConfig =
  | { type: 'solid'; color: string }
  | { type: 'gradient'; colors: [string, string]; angle: number }
  | { type: 'image'; src: string; overlayOpacity?: number; kenBurns?: boolean };

export type TransitionType = 'none' | 'fade' | 'slide-left' | 'zoom';

export interface TransitionConfig {
  type: TransitionType;
  duration: number;
}

export type SceneType = 'title' | 'image' | 'timeline';

export interface Scene {
  id: string;
  name: string;
  type: SceneType;
  duration: number;
  background: BackgroundConfig;
  texts: TextLayer[];
  transition: TransitionConfig;
}

export interface TimelineSettings {
  title: string;
  year: string;
  dateRangeStart?: string;
  dateRangeEnd?: string;
  minKm: number;
  vehicle: VehicleType;
  vehicleSize: number;
  camera: CameraMode;
  theme: ThemeName;
  solidColor: string;
  mapStyle: MapStyle;
  namesLang: PlaceNameLang;
}

export interface AudioState {
  fileName: string | null;
  src?: string;
  duration: number;
  startTime: number;
  endTime: number;
  volume: number;
  loop: boolean;
  peaks: number[];
  needsRelink?: boolean;
}

export interface VideoProjectJson {
  version: number;
  title?: string;
  resolution?: { width: number; height: number };
  audio?: {
    src?: string;
    fileName?: string;
    startTime?: number;
    endTime?: number;
    volume?: number;
    loop?: boolean;
  };
  timeline?: Partial<TimelineSettings>;
  locations?: TravelLocation[];
  scenes: Array<{
    id?: string;
    name?: string;
    type: SceneType;
    duration: number;
    background?: BackgroundConfig;
    texts?: Array<Partial<TextLayer> & { content: string }>;
    transition?: Partial<TransitionConfig>;
  }>;
}

export type DetectedJson =
  | { kind: 'timeline'; trips: RawTimelineTrip[] }
  | { kind: 'project'; config: VideoProjectJson }
  | { kind: 'route'; locations: TravelLocation[] }
  | { kind: 'unknown'; error: string };
