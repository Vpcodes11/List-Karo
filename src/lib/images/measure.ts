import "server-only";
import sharp from "sharp";
import type { ImageMeasurement } from "./checker";

const MAX_BYTES = 12 * 1024 * 1024;

/** Downloads an image and measures its real size and whether its edges are pure white. */
export async function measureImage(url: string): Promise<ImageMeasurement> {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return { width: null, height: null, whiteBackground: null };
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return { width: null, height: null, whiteBackground: null };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) return { width: null, height: null, whiteBackground: null };

    const img = sharp(buf, { failOn: "none" });
    const meta = await img.metadata();
    const size = 64;
    const { data } = await img.clone().flatten({ background: "#000000" }).resize(size, size, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // Sample the outer 3-pixel frame; "white" = every channel >= 245.
    let white = 0;
    let total = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (x > 2 && x < size - 3 && y > 2 && y < size - 3) continue;
        const i = (y * size + x) * 3;
        total++;
        if (data[i] >= 245 && data[i + 1] >= 245 && data[i + 2] >= 245) white++;
      }
    }
    return { width: meta.width ?? null, height: meta.height ?? null, whiteBackground: white / total >= 0.97 };
  } catch {
    return { width: null, height: null, whiteBackground: null };
  }
}

export async function measureImages(urls: string[]): Promise<Record<string, ImageMeasurement>> {
  const out: Record<string, ImageMeasurement> = {};
  // A few at a time to stay inside the function's time and memory.
  for (let i = 0; i < urls.length; i += 4) {
    const batch = urls.slice(i, i + 4);
    const results = await Promise.all(batch.map(measureImage));
    batch.forEach((u, j) => (out[u] = results[j]));
  }
  return out;
}
