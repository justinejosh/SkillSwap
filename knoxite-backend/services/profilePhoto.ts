import sharp from "sharp";
import { HttpError } from "../lib/http";

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const maxPixels = 16_000_000;
const maxSide = 8_000;
const maxPhotoSide = 512;
const invalidPhoto = "Choose a valid, non-animated JPG, PNG or WebP image.";

export async function sanitizeProfilePhoto(bytes: Buffer): Promise<string> {
  if (bytes.length > PROFILE_PHOTO_MAX_BYTES)
    throw new HttpError(413, "Choose a photo no larger than 5 MB.");

  const format = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? "jpeg"
    : bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "png"
    : bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP" ? "webp" : null;
  if (!format) throw new HttpError(422, invalidPhoto);

  try {
    const image = sharp(bytes, { limitInputPixels: maxPixels, failOn: "warning", sequentialRead: true });
    const { format: decoded, width, height, pages } = await image.metadata();
    if (decoded !== format || !width || !height || (pages ?? 1) !== 1)
      throw new HttpError(422, invalidPhoto);
    if (width > maxSide || height > maxSide || width * height > maxPixels)
      throw new HttpError(422, "Choose a photo with smaller image dimensions.");

    const normalized = await image
      .autoOrient()
      .resize(maxPhotoSide, maxPhotoSide, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82, effort: 3 })
      .timeout({ seconds: 10 })
      .toBuffer();
    return "data:image/webp;base64," + normalized.toString("base64");
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(422, "This photo could not be opened safely. Choose a valid JPG, PNG or WebP image with smaller dimensions.");
  }
}
