import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { rarityIconPng } from '@/lib/rarity-icon';

export function RarityIcon({ src, rarity, ...props }: ImgHTMLAttributes<HTMLImageElement> & { src: string; rarity?: string | null | undefined }) {
  const [image, setImage] = useState<{ source: string; rarity: string; png: string } | null>(null);
  useEffect(() => {
    if (rarity !== 'blue' && rarity !== 'green') return;
    let active = true;
    const token = getComputedStyle(document.documentElement).getPropertyValue(`--rarity-icon-${rarity}`).trim();
    const hex = token.replace('#', '');
    if (!/^[a-f\d]{6}$/i.test(hex)) return;
    const color = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
    void rarityIconPng(src, rarity, color).then(png => {
      if (active) setImage({ source: src, rarity, png });
    }).catch(() => { /* Keep the original icon if decoding or CORS fails. */ });
    return () => { active = false; };
  }, [src, rarity]);
  const colored = image?.source === src && image.rarity === rarity ? image.png : src;
  return <img {...props} src={colored} />;
}