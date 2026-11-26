type Polygon = readonly (readonly [number, number])[];
/** Recolor only background inside the original metal frame. */
export function recolorIconPixels(pixels: Uint8ClampedArray, width: number, height: number, color: readonly number[], protectPlatin = false, silhouettes: readonly Polygon[] = []) {
  const first = recolorWith(pixels, width, height, color, false, protectPlatin, silhouettes);
  // Level-11 icons use a greener gold parchment; only when the standard pass finds almost no background.
  return protectPlatin || first.count > width * height * .05 ? first.out : recolorWith(pixels, width, height, color, true, false, []).out;
}
function recolorWith(pixels: Uint8ClampedArray, width: number, height: number, color: readonly number[], wide: boolean, protectPlatin: boolean, silhouettes: readonly Polygon[]) {
  const out = new Uint8ClampedArray(pixels);
  const edge = Math.max(1, Math.round(Math.min(width, height) * .1));
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const parchment = (i: number) => {
    const p = i * 4, r = pixels[p] ?? 0, g = pixels[p + 1] ?? 0, b = pixels[p + 2] ?? 0;
    if (silhouettes.length) {
      const onItem = silhouettes.some(polygon => insidePolygon(i % width + .5, Math.floor(i / width) + .5, polygon));
      // Remove only the unmistakable parchment halo within the conservative outlines.
      const plainParchment = r >= 160 && r <= 205 && r - g >= 27 && r - g <= 43 && g - b >= 27 && g - b <= 45;
      return !onItem || plainParchment;
    }
    // Platin parchment is brown; silver/white metal and saturated gold are not background.
    if (protectPlatin) return (pixels[p + 3] ?? 0) > 0 && r > 120 && g > 95 && b > 65 && r - g >= 20 && r - g <= 50 && g - b >= 20 && g - b <= 55;
    if (wide) return (pixels[p + 3] ?? 0) > 0 && r > 110 && g > 110 && b > 45 && Math.abs(r - g) < 60 && g >= b * 1.05 && g - b < 130;
    return (pixels[p + 3] ?? 0) > 0 && r > 130 && g > 105 && b > 65 && r >= g * .96 && g >= b * 1.02 && r - g < 85 && g - b < 90;
  };
  const add = (x: number, y: number) => {
    if (x < edge || y < edge || x >= width - edge || y >= height - edge) return;
    const i = y * width + x;
    if (seen[i] || !parchment(i)) return;
    seen[i] = 1; queue.push(i);
  };
  for (let x = edge; x < width - edge; x++) { add(x, edge); add(x, height - edge - 1); }
  for (let y = edge; y < height - edge; y++) { add(edge, y); add(width - edge - 1, y); }
  // Explicit silhouettes also allow background between separated equipment parts.
  if (silhouettes.length) for (let y = edge; y < height - edge; y++) for (let x = edge; x < width - edge; x++) add(x, y);
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n]; if (i === undefined) continue;
    const x = i % width, y = Math.floor(i / width), p = i * 4;
    const light = ((pixels[p] ?? 0) * .299 + (pixels[p + 1] ?? 0) * .587 + (pixels[p + 2] ?? 0) * .114);
    const shade = Math.max(.65, Math.min(1.15, light / 195));
    for (let c = 0; c < 3; c++) out[p + c] = Math.round((color[c] ?? 0) * shade);
    add(x - 1, y); add(x + 1, y); add(x, y - 1); add(x, y + 1);
  }
  return { out, count: queue.length };
}

// Bounded browser cache shares both in-flight work and finished PNGs across views.
const cache = new Map<string, Promise<string>>();
const done = new Map<string, string>();
// Exact catalog-source identities scope this correction to the ten current level-11 icons.
const platinSources: Readonly<Record<number, readonly Polygon[]>> = {
  990544909: [[[9, 12], [18, 11], [26, 16], [28, 25], [20, 26], [17, 21], [9, 23]]],
  3471127718: [[[11, 7], [25, 6], [28, 11], [24, 18], [25, 26], [24, 33], [12, 33], [11, 25], [15, 19], [12, 14]]],
  4238599814: [[[5, 10], [31, 17], [32, 24], [27, 26], [23, 23], [22, 29], [16, 28], [15, 23], [9, 22]]],
  1655887773: [[[6, 10], [15, 9], [15, 20], [11, 25], [11, 32], [5, 32]], [[23, 11], [29, 11], [30, 21], [34, 27], [33, 30], [24, 29], [22, 20]]],
  1483825740: [[[5, 5], [12, 5], [13, 13], [22, 21], [25, 26], [21, 29], [12, 24], [7, 19], [5, 13]], [[27, 5], [34, 6], [32, 16], [25, 21], [16, 28], [10, 33], [7, 28], [17, 19], [23, 13]]],
  3239410101: [[[11, 12], [18, 8], [24, 10], [27, 21], [24, 24], [19, 20], [16, 25], [14, 33], [10, 32], [10, 23]]],
  2491765130: [[[13, 10], [23, 6], [28, 8], [30, 14], [24, 15], [21, 19], [15, 22], [12, 22], [12, 16]]],
  3775289313: [[[6, 7], [11, 7], [17, 14], [23, 20], [33, 24], [33, 33], [24, 32], [19, 23], [13, 18], [7, 12]]],
  1157132615: [[[6, 7], [11, 7], [17, 17], [21, 18], [23, 25], [31, 32], [28, 34], [22, 32], [16, 25], [12, 24], [13, 19]]],
  3189492930: [[[6, 6], [11, 6], [21, 15], [28, 14], [34, 22], [34, 30], [27, 34], [19, 31], [16, 26], [17, 21], [9, 13]]],
};
function insidePolygon(x: number, y: number, polygon: Polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if (!a || !b) continue;
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function sourceHash(src: string) {
  let hash = 2166136261;
  for (let i = 0; i < src.length; i++) hash = Math.imul(hash ^ src.charCodeAt(i), 16777619) >>> 0;
  return hash;
}
export function isPlatinIcon(src: string) {
  return platinSources[sourceHash(src)] !== undefined;
}
/** Finished PNG for instant reuse, or undefined when not yet converted. */
export function rarityIconReady(src: string, rarity: string, color: readonly number[]) {
  return done.get(`${rarity}:${color.join(',')}:${src}`);
}
export function rarityIconPng(src: string, rarity: string, color: readonly number[]) {
  const key = `${rarity}:${color.join(',')}:${src}`;
  const existing = cache.get(key); if (existing) return existing;
  const result = new Promise<string>((resolve, reject) => {
    const image = new Image(); image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(image, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const silhouettes = canvas.width === 40 && canvas.height === 40 ? platinSources[sourceHash(src)] : undefined;
        data.data.set(recolorIconPixels(data.data, canvas.width, canvas.height, color, !!silhouettes, silhouettes ?? []));
        ctx.putImageData(data, 0, 0); resolve(canvas.toDataURL('image/png'));
      } catch (error) { reject(error); }
    };
    image.onerror = () => reject(new Error('Item icon unavailable'));
    image.src = src;
  });
  if (cache.size >= 256) cache.delete(cache.keys().next().value ?? '');
  cache.set(key, result);
  void result.then(url => { if (done.size >= 256) done.delete(done.keys().next().value ?? ''); done.set(key, url); }, () => cache.delete(key));
  return result;
}