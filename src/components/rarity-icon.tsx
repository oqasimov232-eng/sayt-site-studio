import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { rarityIconPng, rarityIconReady } from '@/lib/rarity-icon';

const colorOf = (rarity: string) => {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(`--rarity-icon-${rarity}`).trim().replace('#', '');
  return /^[a-f\d]{6}$/i.test(hex) ? [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)) : null;
};

export function RarityIcon({ src, rarity, style, ...props }: ImgHTMLAttributes<HTMLImageElement> & { src: string; rarity?: string | null | undefined }) {
  const tinted = rarity === 'blue' || rarity === 'green';
  const [png, setPng] = useState<{ key: string; url: string } | null>(null);
  const [failed, setFailed] = useState("");
  const key = `${rarity}:${src}`;
  useEffect(() => {
    if (!tinted) return;
    const color = colorOf(rarity); if (!color) { setFailed(key); return; }
    const ready = rarityIconReady(src, rarity, color);
    if (ready) { setPng({ key, url: ready }); return; }
    let active = true;
    void rarityIconPng(src, rarity, color).then(url => { if (active) setPng({ key, url }); }).catch(() => { if (active) setFailed(key); });
    return () => { active = false; };
  }, [src, rarity, tinted, key]);
  if (!tinted || failed === key) return <img {...props} style={style} src={src} />;
  // Hide the untinted original until the colored version exists so it never flashes.
  const url = png?.key === key ? png.url : undefined;
  return <img {...props} src={url ?? src} style={{ ...style, visibility: url ? undefined : 'hidden' }} />;
}
