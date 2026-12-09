const maxPhotoBytes = 5 * 1024 * 1024;
const invalidPhoto = "Choose a valid JPG, PNG or WebP image.";

export async function previewProfilePhoto(file: File): Promise<{ url: string; bytes: ArrayBuffer }> {
  if (file.size > maxPhotoBytes) throw new Error("Choose a photo no larger than 5 MB.");

  const bytes = await file.arrayBuffer();
  const header = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 12));
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, index) => header[offset + index] === byte);
  const mime = startsWith([255, 216, 255]) ? "image/jpeg"
    : startsWith([137, 80, 78, 71, 13, 10, 26, 10]) ? "image/png"
    : startsWith([82, 73, 70, 70]) && startsWith([87, 69, 66, 80], 8) ? "image/webp" : null;
  if (!mime) throw new Error(invalidPhoto);

  const bitmap = await createImageBitmap(file.slice(0, file.size, mime)).catch(() => {
    throw new Error(invalidPhoto);
  });
  try {
    const { width, height } = bitmap;
    if (width > 8_000 || height > 8_000 || width * height > 16_000_000)
      throw new Error("Choose a photo with smaller image dimensions.");

    const scale = Math.min(1, 512 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This photo could not be previewed. Try another image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { url: canvas.toDataURL("image/webp", 0.82), bytes };
  } finally {
    bitmap.close();
  }
}
