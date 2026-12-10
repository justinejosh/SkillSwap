export const personalNameError = "Please enter a valid name without numbers, emojis, or unrelated information.";
export const personalNameHint = "Use your personal name. Accents, hyphens, apostrophes and suffixes such as Jr. are welcome.";

const word = /^\p{L}\p{M}*(?:\p{L}\p{M}*|[-‐‑'’]\p{L}\p{M}*)*$/u;
const initial = /^\p{L}\p{M}*\.$/u;
const abbreviatedGivenName = /^ma\.$/iu;
const dottedSuffix = /^(?:jr|sr)\.$/iu;
// Recognize campus program codes and common academic labels without rejecting ordinary name words.
const academicLabel = /(?:^| )(?:bscs|bsit|bsais|bsacc|bscrim|bsmls|bstom|bsn|bspt|bspharm|bspsych|bshm|bsihm(?:-ca|-haclo)?|bsba|bsed|beed|(?:bs|ba|ab) (?:pharm|psych|nursing|accountancy|cs|it)|section|(?:first|second|third|fourth|fifth) year|computer science|information technology)(?: |$)/iu;

export function normalizePersonalName(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 512 || /[^\S\p{Zs}\t]/u.test(value)) return null;
  const normalized = value.normalize("NFC").trim().replace(/[\p{Zs}\t]+/gu, " ");
  if ([...normalized].length > 100 || academicLabel.test(normalized.replace(/[‐‑]/gu, "-"))) return null;
  const words = normalized.split(" ");
  return words.every((part, i) => word.test(part) ||
    (i === 0 && words.length > 1 && abbreviatedGivenName.test(part)) ||
    (i > 0 && i === words.length - 1 && dottedSuffix.test(part)) ||
    (i > 0 && i < words.length - 1 && initial.test(part))) ? normalized : null;
}
