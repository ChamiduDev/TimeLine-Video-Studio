import { describe, expect, it } from 'vitest';
import {
  buildRouteFromLocations,
  exportLocationsToJson,
  groupLocationsByDate,
  parseLocationsJson,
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
});
