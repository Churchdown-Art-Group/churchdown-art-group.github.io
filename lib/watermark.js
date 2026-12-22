// Watermarking, done when a picture is PREPARED (npm run prepare-images), not when the site is built.
// That way the repository only ever holds watermarked pictures.
import sharp from "sharp";

// Written into each prepared picture so the build can refuse any picture that skipped this step.
export const MARKER = "churchdown-art-club-watermarked-v1";

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Faint diagonal repeating text over the whole picture, so cropping a corner doesn't remove it.
export function watermarkSvg(width, height, text) {
  const fontSize = Math.max(11, Math.round(Math.min(width, height) / 20));
  const stepX = Math.round(text.length * fontSize * 0.62 + fontSize * 3);
  const stepY = fontSize * 5;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <pattern id="wm" width="${stepX}" height="${stepY}" patternUnits="userSpaceOnUse"
             patternTransform="rotate(-30)">
      <text x="0" y="${fontSize}" font-size="${fontSize}" font-family="DejaVu Sans, Arial, sans-serif"
            fill="#ffffff" fill-opacity="0.55" stroke="#000000" stroke-opacity="0.22"
            stroke-width="${Math.max(0.5, fontSize / 28)}">${esc(text)}</text>
    </pattern>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#wm)"/>
</svg>`;
}

/**
 * Writes a watermarked, web-sized JPEG to `out`.
 * `input` is a file path or a Buffer. Camera data (GPS etc.) is dropped; only MARKER is kept.
 */
export async function watermarkedJpeg({
  input,
  out,
  max = 1200,
  quality = 82,
  text,
}) {
  const { data, info } = await sharp(input, { failOn: "none" })
    .rotate() // apply the camera's orientation
    .flatten({ background: "#ffffff" }) // transparent areas become white
    .resize({
      width: max,
      height: max,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png({ compressionLevel: 3 }) // lossless in between, so the picture is compressed only once
    .toBuffer({ resolveWithObject: true });

  await sharp(data)
    .composite([
      { input: Buffer.from(watermarkSvg(info.width, info.height, text)) },
    ])
    .jpeg({ quality, mozjpeg: true })
    .withExif({ IFD0: { ImageDescription: MARKER } })
    .toFile(out);
}

/** True if the picture was produced by watermarkedJpeg(). */
export async function isMarked(file) {
  try {
    const { exif } = await sharp(file).metadata();
    return Boolean(exif) && exif.includes(Buffer.from(MARKER));
  } catch {
    return false;
  }
}
