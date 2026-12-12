/** Marathi sample incl. matras, conjuncts and ऑ so the Devanagari subset is the one requested. */
const SAMPLE = "मराठी ऑफिस गोदाम श्री";
const WEIGHTS = [400, 500, 600, 700] as const;

let pending: Promise<void> | undefined;

/**
 * Explicitly loads Noto Sans Devanagari 400/500/600/700. Browsers otherwise fetch a weight only
 * when text using it first paints, which on slow links shows boxes (tofu) for regular-weight text.
 * Safe to call repeatedly; failures are ignored because the CSS font stack has system fallbacks.
 */
export function loadDevanagari(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  pending ??= Promise.all(
    WEIGHTS.map((w) => document.fonts.load(`${w} 1em "Noto Sans Devanagari"`, SAMPLE).catch(() => [])),
  ).then(() => undefined);
  return pending;
}
