import { describe, expect, it } from 'vitest';
import {
  detectJsonType,
  extractTimelineTrips,
  normalizeScenesFromJson,
  parsePoint,
  prepareTrips,
  SAMPLE_TIMELINE_JSON,
} from '../timelineParser';

describe('timelineParser', () => {
  it('parses geo strings and latLng objects', () => {
    expect(parsePoint('8.2948°, 80.3031°')).toEqual({ lat: 8.2948, lng: 80.3031 });
    expect(parsePoint({ lat: 6.9, lng: 79.8 })).toEqual({ lat: 6.9, lng: 79.8 });
    expect(parsePoint(null)).toBeNull();
  });

  it('extracts and prepares sample Google Timeline trips', () => {
    const raw = extractTimelineTrips(SAMPLE_TIMELINE_JSON);
    expect(raw.length).toBe(4);
    const prepared = prepareTrips(raw, '2026', 0.5, 'rainbow', '#39ff14');
    expect(prepared.length).toBe(4);
    expect(prepared[0].from).toBeGreaterThanOrEqual(0.1);
    expect(prepared[prepared.length - 1].to).toBeLessThanOrEqual(0.8601);

    const ranged = prepareTrips(raw, 'custom', 0.5, 'rainbow', '#39ff14', '2026-10-08', '2026-10-18');
    expect(ranged.length).toBe(2);
    expect(ranged[0].date).toBe('2026-10-14');
  });

  it('auto-detects Google Timeline JSON vs Video Project JSON', () => {
    const timelineDetected = detectJsonType(SAMPLE_TIMELINE_JSON);
    expect(timelineDetected.kind).toBe('timeline');

    const projectJson = {
      version: 1,
      scenes: [
        { type: 'title', duration: 3, texts: [{ content: 'Hello' }] },
        { type: 'timeline', duration: 15 },
      ],
    };
    const projectDetected = detectJsonType(projectJson);
    expect(projectDetected.kind).toBe('project');

    if (projectDetected.kind === 'project') {
      const normalized = normalizeScenesFromJson(projectDetected.config);
      expect(normalized.length).toBe(2);
      expect(normalized[0].texts[0].content).toBe('Hello');
      expect(normalized[1].duration).toBe(15);
    }
  });
});
