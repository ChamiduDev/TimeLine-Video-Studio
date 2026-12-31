import { describe, expect, it } from 'vitest';
import { computeSceneTimings } from '../sceneRenderer';
import type { Scene } from '../../types/video';

describe('computeSceneTimings', () => {
  it('computes sequential scene start/end offsets and total duration', () => {
    const scenes: Scene[] = [
      {
        id: '1',
        name: 'Intro',
        type: 'title',
        duration: 4,
        background: { type: 'solid', color: '#000' },
        texts: [],
        transition: { type: 'fade', duration: 0.5 },
      },
      {
        id: '2',
        name: 'Map',
        type: 'timeline',
        duration: 20,
        background: { type: 'solid', color: '#000' },
        texts: [],
        transition: { type: 'fade', duration: 0.5 },
      },
      {
        id: '3',
        name: 'Outro',
        type: 'title',
        duration: 3,
        background: { type: 'solid', color: '#000' },
        texts: [],
        transition: { type: 'none', duration: 0 },
      },
    ];

    const { timings, totalDuration } = computeSceneTimings(scenes);
    expect(totalDuration).toBe(27);
    expect(timings[0].start).toBe(0);
    expect(timings[0].end).toBe(4);
    expect(timings[1].start).toBe(4);
    expect(timings[1].end).toBe(24);
    expect(timings[2].start).toBe(24);
    expect(timings[2].end).toBe(27);
  });
});
