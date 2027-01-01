import { describe, expect, it } from 'vitest';
import { is3DEarthStyle } from '../earthRenderer';
import { MAP_SOURCES, visibleTiles } from '../mapTiles';
import type { MapStyle } from '../../types/video';

const ALL_STYLES: MapStyle[] = [
  'esri',
  'labels',
  'midnight',
  'green',
  'google',
  'natural',
  'terrain',
  'satellite',
  'space-zoom',
];

describe('map styles configuration', () => {
  it('defines valid tile layers and credits for all 10 map styles', () => {
    for (const style of ALL_STYLES) {
      const src = MAP_SOURCES[style];
      expect(src).toBeDefined();
      expect(src.layers.length).toBeGreaterThan(0);
      expect(src.credit.length).toBeGreaterThan(0);
      for (const layerUrl of src.layers) {
        expect(layerUrl(5, 22, 15)).toMatch(/^https:\/\//);
      }
    }
  });

  it('routes 3D Earth styles separately from 2D styles', () => {
    expect(is3DEarthStyle('space-zoom')).toBe(true);
    expect(is3DEarthStyle('esri')).toBe(false);
    expect(is3DEarthStyle('google')).toBe(false);
    expect(is3DEarthStyle('satellite')).toBe(false);
  });

  it('computes visible tiles across different resolutions', () => {
    const portrait = visibleTiles({ x: 0.72, y: 0.48, z: 8 }, 1080, 1920);
    const landscape = visibleTiles({ x: 0.72, y: 0.48, z: 8 }, 1920, 1080);
    expect(portrait.length).toBeGreaterThan(0);
    expect(landscape.length).toBeGreaterThan(0);
  });
});
