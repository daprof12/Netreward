/** Reads a photo, cuts it to a square and makes it small, so it loads fast wherever a face is shown. */
export async function makeAvatar(file: File, size = 256): Promise<string> {
  if (!/^image\/(png|jpe?g|webp|gif|avif|bmp)$/.test(file.type)) throw new Error('Choose a photo: PNG, JPG or WebP.');
  if (file.size > 15 * 1024 * 1024) throw new Error('This photo is larger than 15 MB. Choose a smaller one.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error('This photo could not be opened. Try another one.'); });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#ffffff'; // a see-through logo keeps a clean background
    c.fillRect(0, 0, size, size);
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}
