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
  it.each([[50, 176, 204], [58, 168, 46]])('preserves level-11 silver metal while recoloring its parchment (%s)', (r, g, b) => {
    const pixels = makeIcon();
    for (let y = 4; y < 36; y++) for (let x = 4; x < 36; x++) pixels.set([180, 145, 108, 255], (y * 40 + x) * 4);
    const metal = [190, 183, 173, 255];
    for (let y = 10; y < 30; y++) pixels.set(metal, (y * 40 + 20) * 4);
    const out = recolorIconPixels(pixels, 40, 40, [r, g, b], true);
    for (let y = 4; y < 36; y++) for (let x = 4; x < 36; x++) {
      const i = (y * 40 + x) * 4;
      if (x === 20 && y >= 10 && y < 30) expect(Array.from(out.slice(i, i + 4))).toEqual(metal);
      else expect(Array.from(out.slice(i, i + 3))).not.toEqual([180, 145, 108]);
    }
    expect(Array.from(out.slice(0, 4))).toEqual([80, 85, 90, 255]);
  });
  it.each([[50, 176, 204], [58, 168, 46]])('preserves outlined metal, gold and dark item parts (%s)', (r, g, b) => {
    const pixels = makeIcon();
    const itemColors = [[190, 183, 173, 255], [225, 180, 80, 255], [105, 80, 55, 255]];
    itemColors.forEach((color, i) => pixels.set(color, (20 * 40 + 18 + i) * 4));
    const out = recolorIconPixels(pixels, 40, 40, [r, g, b], true, [[[17, 19], [22, 19], [22, 22], [17, 22]]]);
    itemColors.forEach((color, i) => expect(Array.from(out.slice((20 * 40 + 18 + i) * 4, (20 * 40 + 18 + i) * 4 + 4))).toEqual(color));
    expect(Array.from(out.slice((10 * 40 + 10) * 4, (10 * 40 + 10) * 4 + 3))).toEqual([49, 173, 200].map((v, i) => [r, g, b][i] === [50, 176, 204][i] ? v : Math.round(([r, g, b][i] ?? 0) * ((210 * .299 + 190 * .587 + 150 * .114) / 195))));
  });
});