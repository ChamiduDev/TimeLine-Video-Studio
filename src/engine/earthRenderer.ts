import * as maplibregl from 'maplibre-gl';
import type { CameraStep, MapStyle, PreparedTrip } from '../types/video';
import { ease } from './timelineParser';

export function is3DEarthStyle(style: MapStyle): boolean {
  return style === 'space-zoom';
}

function mercToLngLat(x: number, y: number): { lng: number; lat: number } {
  const lng = x * 360 - 180;
  const n = Math.PI - 2 * Math.PI * y;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lng, lat };
}

class Earth3DRenderer {
  private container: HTMLDivElement | null = null;
  private map: maplibregl.Map | null = null;
  private loaded = false;
  private ready = false;
  private preloading = false;
  private preloadProgress = 0;
  private failed = false;
  private lastW = 0;
  private lastH = 0;
  private lastPreloadKey = '';
  private preloadRunId = 0;

  public isAvailable(): boolean {
    return !this.failed;
  }

  public isReady(): boolean {
    return this.ready && this.loaded;
  }

  public isPreloading(): boolean {
    return this.preloading;
  }

  public getPreloadProgress(): number {
    return this.preloadProgress;
  }

  private ensureMap(width: number, height: number): maplibregl.Map | null {
    if (this.failed) return null;
    if (this.map && this.lastW === width && this.lastH === height) {
      return this.map;
    }

    if (this.map) {
      try {
        this.map.remove();
      } catch {
        // ignore
      }
      this.map = null;
      this.loaded = false;
      this.ready = false;
      this.lastPreloadKey = '';
    }

    if (!this.container) {
      this.container = document.createElement('div');
      this.container.style.position = 'fixed';
      this.container.style.left = '0';
      this.container.style.top = '0';
      this.container.style.opacity = '0.001';
      this.container.style.zIndex = '-1';
      this.container.style.pointerEvents = 'none';
      document.body.appendChild(this.container);
    }

    this.container.style.width = `${width}px`;
    this.container.style.height = `${height}px`;
    this.lastW = width;
    this.lastH = height;

    try {
      const style: maplibregl.StyleSpecification = {
        version: 8,
        projection: { type: 'globe' },
        sources: {
          satellite: {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 18,
          },
        },
        sky: {
          'sky-color': '#040816',
          'sky-horizon-blend': 0.45,
          'horizon-color': '#4b8fe2',
          'horizon-fog-blend': 0.35,
          'fog-color': '#09142c',
          'fog-ground-blend': 0.2,
          'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0.2],
        },
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#03060f' },
          },
          {
            id: 'satellite-layer',
            type: 'raster',
            source: 'satellite',
          },
        ],
      };

      const map = new maplibregl.Map({
        container: this.container,
        style,
        center: [80.4, 7.8],
        zoom: 1.35,
        pitch: 0,
        bearing: 0,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
        pixelRatio: 1,
        maxTileCacheSize: 800,
        canvasContextAttributes: {
          preserveDrawingBuffer: true,
          antialias: true,
        },
      });

      map.on('load', () => {
        this.loaded = true;
      });
      map.on('error', () => {
        // Ignore single tile errors
      });
      this.map = map;
      return map;
    } catch {
      this.failed = true;
      return null;
    }
  }

  public areTilesLoaded(): boolean {
    if (!this.map) return false;
    return this.map.areTilesLoaded();
  }

  public async waitForIdle(timeoutMs = 2500): Promise<void> {
    if (!this.map) return;
    if (this.map.areTilesLoaded()) return;
    await Promise.race([
      new Promise<void>((resolve) => {
        if (!this.map) return resolve();
        this.map.once('idle', () => resolve());
      }),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }

  public async preloadGlobeIntro(
    trips: PreparedTrip[],
    targetCam: CameraStep,
    width: number,
    height: number,
    onProgress?: (pct: number, msg: string) => void
  ): Promise<void> {
    const map = this.ensureMap(width, height);
    if (!map) return;

    const targetLL = mercToLngLat(targetCam.x, targetCam.y);
    const targetZoom = Math.max(2, Math.min(14, targetCam.z - 1));
    const startPt = trips[0]?.points[0] || targetLL;
    const sig = `${width}x${height}:${startPt.lat.toFixed(3)},${startPt.lng.toFixed(3)}:${targetZoom.toFixed(1)}`;
    if (this.ready && this.lastPreloadKey === sig) {
      onProgress?.(100, '3D Globe ready');
      return;
    }

    const runId = ++this.preloadRunId;
    this.preloading = true;
    this.ready = false;
    this.preloadProgress = 5;
    onProgress?.(5, 'Loading 3D Earth globe...');

    if (!this.loaded && !map.isStyleLoaded()) {
      await Promise.race([
        new Promise<void>((resolve) => map.once('load', () => resolve())),
        new Promise<void>((resolve) => setTimeout(resolve, 6000)),
      ]);
    }
    if (runId !== this.preloadRunId) return;
    this.loaded = true;

    // Preload zoom steps from space (z=1.35) down to targetZoom
    const zoomSteps: number[] = [];
    for (let z = 1.35; z < targetZoom; z += 1.6) {
      zoomSteps.push(z);
    }
    zoomSteps.push(targetZoom);

    for (let i = 0; i < zoomSteps.length; i++) {
      if (runId !== this.preloadRunId) return;
      const z = zoomSteps[i];
      const t = i / Math.max(1, zoomSteps.length - 1);
      const lng = startPt.lng + (targetLL.lng - startPt.lng) * t;
      const lat = startPt.lat + (targetLL.lat - startPt.lat) * t;
      map.jumpTo({ center: [lng, lat], zoom: z, pitch: 0, bearing: 0 });
      await this.waitForIdle(3000);
      if (runId !== this.preloadRunId) return;
      this.preloadProgress = Math.round(((i + 1) / zoomSteps.length) * 60);
      onProgress?.(this.preloadProgress, `Loading 3D Earth globe... ${this.preloadProgress}%`);
    }

    // Reset to space view
    map.jumpTo({ center: [startPt.lng, startPt.lat], zoom: 1.35, pitch: 0, bearing: 0 });
    await this.waitForIdle(800);
    if (runId !== this.preloadRunId) return;

    this.preloadProgress = 65;
    this.preloading = false;
    this.ready = true;
    this.lastPreloadKey = sig;
  }

  public async prepareExportFrame(
    introProgress: number,
    targetCam: CameraStep,
    trips: PreparedTrip[],
    width: number,
    height: number
  ): Promise<void> {
    const map = this.ensureMap(width, height);
    if (!map || !this.loaded) return;

    const startPt = trips[0]?.points[0] || mercToLngLat(targetCam.x, targetCam.y);
    const targetLL = mercToLngLat(targetCam.x, targetCam.y);
    const targetZoom = Math.max(2, Math.min(14, targetCam.z - 1));
    const t = ease(Math.max(0, Math.min(1, introProgress)));

    const lng = startPt.lng + (targetLL.lng - startPt.lng) * t;
    const lat = startPt.lat + (targetLL.lat - startPt.lat) * t;
    const zoom = 1.35 + (targetZoom - 1.35) * t;

    map.jumpTo({ center: [lng, lat], zoom, pitch: 0, bearing: 0 });
    if (!map.areTilesLoaded()) {
      await this.waitForIdle(2500);
    }

    // Ensure MapLibre actually flushes the WebGL render pass into map.getCanvas()
    await Promise.race([
      new Promise<void>((resolve) => {
        map.once('render', () => resolve());
        map.triggerRepaint();
      }),
      new Promise<void>((resolve) => setTimeout(resolve, 250)),
    ]);
  }

  public renderGlobeIntro(
    ctx: CanvasRenderingContext2D,
    introProgress: number,
    targetCam: CameraStep,
    trips: PreparedTrip[],
    width: number,
    height: number
  ): boolean {
    const map = this.ensureMap(width, height);
    if (!map || !this.loaded) return false;

    const startPt = trips[0]?.points[0] || mercToLngLat(targetCam.x, targetCam.y);
    const targetLL = mercToLngLat(targetCam.x, targetCam.y);
    const targetZoom = Math.max(2, Math.min(14, targetCam.z - 1));
    const t = ease(Math.max(0, Math.min(1, introProgress)));

    const lng = startPt.lng + (targetLL.lng - startPt.lng) * t;
    const lat = startPt.lat + (targetLL.lat - startPt.lat) * t;
    const zoom = 1.35 + (targetZoom - 1.35) * t;

    map.jumpTo({
      center: [lng, lat],
      zoom,
      pitch: 0,
      bearing: 0,
    });

    ctx.fillStyle = '#03060f';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(map.getCanvas(), 0, 0, width, height);
    return true;
  }
}

export const sharedEarth3D = new Earth3DRenderer();
