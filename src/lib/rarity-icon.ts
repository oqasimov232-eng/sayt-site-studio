/** Recolor only edge-connected parchment inside the original metal frame. */
export function recolorIconPixels(pixels: Uint8ClampedArray, width: number, height: number, color: readonly number[]) {
  const first = recolorWith(pixels, width, height, color, false);
  // Level-11 icons use a greener gold parchment; only when the standard pass finds almost no background.
  return first.count > width * height * .05 ? first.out : recolorWith(pixels, width, height, color, true).out;
}
function recolorWith(pixels: Uint8ClampedArray, width: number, height: number, color: readonly number[], wide: boolean) {
  const out = new Uint8ClampedArray(pixels);
  const edge = Math.max(1, Math.round(Math.min(width, height) * .1));
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const parchment = (i: number) => {
    const p = i * 4, r = pixels[p] ?? 0, g = pixels[p + 1] ?? 0, b = pixels[p + 2] ?? 0;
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
        data.data.set(recolorIconPixels(data.data, canvas.width, canvas.height, color));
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