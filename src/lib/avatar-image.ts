export const avatarUploadLimit = 10_000_000;

export function avatarImageSize(width: number, height: number) {
  const scale = Math.min(1, 400 / width, 800 / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function prepareAvatarImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const size = avatarImageSize(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Şəkil hazırlana bilmədi");
    context.drawImage(image, 0, 0, size.width, size.height);
    for (const quality of [0.92, 0.8, 0.65]) {
      const data = canvas.toDataURL("image/webp", quality);
      if (data.length <= 550000) return data;
    }
    throw new Error("Şəkli kiçildib yenidən seçin");
  } finally {
    URL.revokeObjectURL(url);
  }
}