/**
 * Store name shown in the header and on the slip. Add `?store=Your Store Name` to the link to
 * rebrand the demo for a specific client; it is remembered on that device.
 */
const DEFAULT_STORE = { en: "Shree Samarth Building Materials", mr: "श्री समर्थ बिल्डिंग मटेरियल" };
const KEY = "gdd:store";

function resolve(): { en: string; mr: string } {
  try {
    const fromUrl = new URLSearchParams(location.search).get("store")?.trim().slice(0, 48);
    if (fromUrl) localStorage.setItem(KEY, fromUrl);
    const saved = fromUrl || localStorage.getItem(KEY);
    if (saved) return { en: saved, mr: saved };
  } catch {
    /* storage blocked */
  }
  return DEFAULT_STORE;
}

export const STORE = resolve();
