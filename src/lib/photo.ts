/** A 400px JPEG is ~15-40 KB. The cap keeps every sync message, localStorage and room storage small. */
export const MAX_PHOTO_CHARS = 60_000;

const MAX_SIDE = 400;
/** Aim a little under the hard cap so a later re-encode never fails validation. */
const TARGET_CHARS = 42_000;

/**
 * Turns a camera photo (often 4000px, several MB) into a ~400px JPEG data URL of tens of KB, small
 * enough to ride along with every localStorage write, BroadcastChannel message and room WebSocket frame.
 * Browsers apply the EXIF rotation when decoding an <img>, so portrait phone photos stay upright.
 */
export async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not an image");
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    await img.decode();
    let scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    for (let attempt = 0; attempt < 6; attempt++) {
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas unavailable");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      for (const q of [0.72, 0.6, 0.48]) {
        const url = canvas.toDataURL("image/jpeg", q);
        if (url.length <= TARGET_CHARS) return url;
      }
      scale *= 0.8;
    }
    const last = document.createElement("canvas");
    last.width = 160;
    last.height = Math.max(1, Math.round((160 * img.naturalHeight) / img.naturalWidth));
    last.getContext("2d")?.drawImage(img, 0, 0, last.width, last.height);
    const url = last.toDataURL("image/jpeg", 0.5);
    if (url.length > MAX_PHOTO_CHARS) throw new Error("photo too large");
    return url;
  } finally {
    URL.revokeObjectURL(src);
  }
}

const esc = (s: string) => s.replace(/[^A-Za-z0-9 -]/g, "");

/**
 * Clean illustrated "loaded truck" used by the one-tap sample photo, so the photo-proof flow can be
 * shown on a laptop without picking a file. Tiny (about 2 KB) and ASCII only, so it needs no encoder.
 */
export function samplePhoto(vehicle: string, load = "#c8a45e"): string {
  const plate = esc(vehicle) || "MH-00-XX-0000";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe6fb"/><stop offset="1" stop-color="#f4f9ff"/></linearGradient>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9d4c7"/><stop offset="1" stop-color="#bdb7a6"/></linearGradient></defs>
<rect width="400" height="300" fill="url(#s)"/>
<rect y="206" width="400" height="94" fill="url(#g)"/>
<rect y="206" width="400" height="3" fill="#a8a291"/>
<rect x="38" y="104" width="196" height="84" rx="6" fill="#f76b15"/>
<rect x="38" y="104" width="196" height="12" rx="4" fill="#cc4e00"/>
<path d="M44 106 C66 60 108 52 138 70 C170 48 210 62 228 106 Z" fill="${load}"/>
<path d="M70 106 C86 82 112 76 128 90" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
<path d="M238 188 V118 H292 L326 150 V188 Z" fill="#fff" stroke="#161616" stroke-width="3" stroke-linejoin="round"/>
<path d="M250 126 H286 L312 150 H250 Z" fill="#9fcdf6" stroke="#161616" stroke-width="3" stroke-linejoin="round"/>
<rect x="30" y="184" width="304" height="12" rx="3" fill="#2b2b2b"/>
<rect x="296" y="172" width="34" height="14" rx="3" fill="#ffe15a" stroke="#161616" stroke-width="2"/>
<g fill="#161616"><circle cx="78" cy="198" r="21"/><circle cx="130" cy="198" r="21"/><circle cx="286" cy="198" r="21"/></g>
<g fill="#9a9a9a"><circle cx="78" cy="198" r="9"/><circle cx="130" cy="198" r="9"/><circle cx="286" cy="198" r="9"/></g>
<rect x="104" y="234" width="192" height="38" rx="7" fill="#ffe15a" stroke="#161616" stroke-width="4"/>
<text x="200" y="262" text-anchor="middle" font-family="monospace" font-size="25" font-weight="700" fill="#161616">${plate}</text>
<rect x="12" y="12" width="104" height="26" rx="13" fill="#161616" fill-opacity=".72"/>
<text x="64" y="30" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#fff">SAMPLE PHOTO</text>
</svg>`.replace(/\n/g, "");
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}
