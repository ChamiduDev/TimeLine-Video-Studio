import { describe, expect, it } from 'vitest';
import {
  buildRouteFromLocations,
  exportLocationsToJson,
  groupLocationsByDate,
  parseLocationsJson,
  segmentRouteKey,
} from '../locationBuilder';
import { detectJsonType } from '../timelineParser';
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
});
