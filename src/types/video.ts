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
export type MapStyle = 'esri' | 'labels' | 'green' | 'natural';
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

export interface TravelLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  date: string;
  order: number;
  description?: string;
  media?: LocationMedia;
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
