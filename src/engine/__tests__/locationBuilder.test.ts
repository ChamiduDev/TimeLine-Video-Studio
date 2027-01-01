import { describe, expect, it } from 'vitest';
import {
  buildRouteFromLocations,
  cloneSingleLocation,
  exportLocationsToJson,
  groupLocationsByDate,
  parseLocationsJson,
  segmentRouteKey,
} from '../locationBuilder';
import { buildCameraPath, detectJsonType } from '../timelineParser';
import { dedupePlacesForDisplay } from '../placeNames';
import type { TravelLocation } from '../../types/video';

describe('locationBuilder', () => {
  const sampleLocations: TravelLocation[] = [
    { id: '1', name: 'Colombo', lat: 6.9271, lng: 79.8612, date: '2026-10-01', order: 0 },
    { id: '2', name: 'Kandy', lat: 7.2906, lng: 80.6337, date: '2026-10-01', order: 1 },
    { id: '3', name: 'Ella', lat: 6.8667, lng: 81.0466, date: '2026-10-02', order: 2 },
  ];

  it('groups locations by date in visiting order', () => {
    const groups = groupLocationsByDate(sampleLocations);
    expect(groups.length).toBe(2);
    expect(groups[0].date).toBe('2026-10-01');
    expect(groups[0].items.map((i) => i.name)).toEqual(['Colombo', 'Kandy']);
    expect(groups[1].date).toBe('2026-10-02');
    expect(groups[1].items.map((i) => i.name)).toEqual(['Ella']);
  });

  it('builds route segments and distinct day colors', () => {
    const { trips, places, dayColors } = buildRouteFromLocations(sampleLocations, 'rainbow', '#39ff14');
    expect(trips.length).toBe(2);
    expect(places.length).toBe(3);
    expect(dayColors['2026-10-01']).not.toBe(dayColors['2026-10-02']);
    expect(places[0].name).toBe('Colombo');
    expect(places[2].name).toBe('Ella');
  });

  it('exports and re-imports compatible travel-route JSON', () => {
    const jsonStr = exportLocationsToJson(sampleLocations);
    const parsed = JSON.parse(jsonStr);
    const detected = detectJsonType(parsed);
    expect(detected.kind).toBe('route');
    const restored = parseLocationsJson(parsed);
    expect(restored?.length).toBe(3);
    expect(restored?.[1].name).toBe('Kandy');
  });

  it('uses multi-point road geometry when roadPaths are provided', () => {
    const key = segmentRouteKey(sampleLocations[0], sampleLocations[1]);
    const roadPaths = new Map([
      [
        key,
        {
          points: [
            { lat: 6.9271, lng: 79.8612 },
            { lat: 7.08, lng: 80.1 },
            { lat: 7.21, lng: 80.42 },
            { lat: 7.2906, lng: 80.6337 },
          ],
          snapped: true,
          isFlight: false,
        },
      ],
    ]);
    const { trips } = buildRouteFromLocations(sampleLocations, 'rainbow', '#39ff14', roadPaths);
    expect(trips[0].points.length).toBe(4);
    expect(trips[0].m.length).toBe(4);
    expect(trips[0].cum.length).toBe(4);
    expect(trips[0].type).toBe('IN_PASSENGER_VEHICLE');
    expect(trips[1].points.length).toBe(2);
  });

  it('uses flight arc for cross-country segments and switches back to ground vehicle within country', () => {
    const intlLocations: TravelLocation[] = [
      { id: '1', name: 'Colombo', lat: 6.9271, lng: 79.8612, date: '2026-10-01', order: 0, country: 'LK' },
      { id: '2', name: 'Tokyo', lat: 35.6762, lng: 139.6503, date: '2026-10-02', order: 1, country: 'JP' },
      { id: '3', name: 'Kyoto', lat: 35.0116, lng: 135.7681, date: '2026-10-03', order: 2, country: 'JP' },
    ];
    const { trips } = buildRouteFromLocations(intlLocations, 'rainbow', '#39ff14');
    expect(trips[0].type).toBe('IN_FLIGHT');
    expect(trips[0].points.length).toBeGreaterThan(10);
    expect(trips[1].type).toBe('IN_PASSENGER_VEHICLE');
  });

  it('clones an individual location with a new ID while preserving all details', () => {
    const cloned = cloneSingleLocation(sampleLocations[0], 5);
    expect(cloned.name).toBe(sampleLocations[0].name);
    expect(cloned.lat).toBe(sampleLocations[0].lat);
    expect(cloned.lng).toBe(sampleLocations[0].lng);
    expect(cloned.date).toBe(sampleLocations[0].date);
    expect(cloned.order).toBe(5);
    expect(cloned.id).not.toBe(sampleLocations[0].id);
  });

  it('starts chase camera zoomed out on the route overview instead of Sri Lanka center', () => {
    const japanLocations: TravelLocation[] = [
      { id: '1', name: 'Tokyo', lat: 35.6762, lng: 139.6503, date: '2026-10-01', order: 0, country: 'JP' },
      { id: '2', name: 'Kyoto', lat: 35.0116, lng: 135.7681, date: '2026-10-02', order: 1, country: 'JP' },
    ];
    const { trips } = buildRouteFromLocations(japanLocations, 'rainbow', '#39ff14');
    const cam = buildCameraPath(trips, 'chase');
    // Tokyo/Kyoto Mercator x is ~0.88 (Sri Lanka is ~0.72)
    expect(cam[0].x).toBeGreaterThan(0.82);
  });

  it('deduplicates repeated place names so each location label shows only once', () => {
    const repeated: TravelLocation[] = [
      { id: '1', name: 'Colombo', lat: 6.9271, lng: 79.8612, date: '2026-10-01', order: 0, country: 'LK' },
      { id: '2', name: 'Kandy', lat: 7.2906, lng: 80.6337, date: '2026-10-01', order: 1, country: 'LK' },
      { id: '3', name: 'colombo ', lat: 6.9271, lng: 79.8612, date: '2026-10-02', order: 2, country: 'LK' },
    ];
    const { places } = buildRouteFromLocations(repeated, 'rainbow', '#39ff14');
    const visible = dedupePlacesForDisplay(places, 1, new Set());
    expect(visible.length).toBe(2);
    expect(visible.map((p) => p.name)).toEqual(['Colombo', 'Kandy']);
  });

  it('assigns distinct rainbow colors per segment even when all stops share the same date', () => {
    const sameDay: TravelLocation[] = [
      { id: '1', name: 'Colombo', lat: 6.9271, lng: 79.8612, date: '2026-10-01', order: 0, country: 'LK' },
      { id: '2', name: 'Kandy', lat: 7.2906, lng: 80.6337, date: '2026-10-01', order: 1, country: 'LK' },
      { id: '3', name: 'Ella', lat: 6.8667, lng: 81.0466, date: '2026-10-01', order: 2, country: 'LK' },
    ];
    const { trips: rainbowTrips } = buildRouteFromLocations(sameDay, 'rainbow', '#39ff14');
    expect(rainbowTrips.length).toBe(2);
    expect(rainbowTrips[0].color).not.toBe(rainbowTrips[1].color);

    const { trips: solidTrips } = buildRouteFromLocations(sameDay, 'solid', '#39ff14');
    expect(solidTrips[0].color).toBe('#39ff14');
    expect(solidTrips[1].color).toBe('#39ff14');
  });
});
