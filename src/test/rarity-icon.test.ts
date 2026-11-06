import { describe, it, expect } from 'vitest';
import { recolorIconPixels } from '@/lib/rarity-icon';

describe('actual rarity PNG pixels', () => {
  const makeIcon = () => {
    const p = new Uint8ClampedArray(40 * 40 * 4);
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const color = x < 4 || y < 4 || x >= 36 || y >= 36 ? [80, 85, 90, 255] : [210, 190, 150, 255];
      p.set(color, (y * 40 + x) * 4);
    }
    p.set([35, 30, 20, 255], (20 * 40 + 20) * 4);
    return p;
  };
  it('bakes turquoise into the interior while preserving the metal frame and dark item', () => {
    const p = makeIcon(), out = recolorIconPixels(p, 40, 40, [50, 176, 204]);
    expect(Array.from(out.slice((10 * 40 + 10) * 4, (10 * 40 + 10) * 4 + 3))).toEqual([49, 173, 200]);
    expect(Array.from(out.slice(0, 4))).toEqual([80, 85, 90, 255]);
    expect(Array.from(out.slice((20 * 40 + 20) * 4, (20 * 40 + 20) * 4 + 4))).toEqual([35, 30, 20, 255]);
    expect(p[(10 * 40 + 10) * 4]).toBe(210);
  });
  it('bakes green into the same parchment, not a CSS tint', () => {
    const out = recolorIconPixels(makeIcon(), 40, 40, [58, 168, 46]);
    expect(Array.from(out.slice((10 * 40 + 10) * 4, (10 * 40 + 10) * 4 + 3))).toEqual([57, 165, 45]);
  });
});