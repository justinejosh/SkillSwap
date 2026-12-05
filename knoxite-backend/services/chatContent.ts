import { HttpError, text } from "../lib/http";

// Only distinctive roots match inside longer tokens. Ambiguous short words
// stay bounded so Filipino forms such as "gagawa" and "gagamit" remain valid.
const embeddedVulgarity = /f(?:[._-]*[u*][._-]*[c*][._-]*|\*{2,})k|t[._-]*[a@4][._-]*n[._-]*g[._-]*[il1!][._-]*n[._-]*[a@4]|g[a@4]g[o0]|bu?w[i1!]s[i1!]t/iu;
const vulgarWords = /\b(?:f[\p{P}\p{S}\s]*u[\p{P}\p{S}\s]*c[\p{P}\p{S}\s]*k|putang[\p{P}\s]+ina(?:\s+mo)?|g[._\s-]*a[._\s-]*g[._\s-]*o|gaga)\b/iu;
const targetedAbuse = /\b(?:kill yourself|you(?:'re| are) (?:an? )?(?:idiot|bitch|asshole)|ang bobo mo|ang tanga mo|mamatay ka)\b/iu;
const links = /(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+|\b(?:[a-z\d-]+\.)+(?:com|org|net|edu|gov|io|ph|dev|app|info|me)\b(?:[/?#]\S*)?/giu;

export function validateChatContent(value: unknown) {
  text(value, "Message", 4000);
  const message = value as string;
  // Normalize only the moderation copy and leave URLs and stored text intact.
  const check = message.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(links, " ").replace(/\s+/gu, " ");
  if (embeddedVulgarity.test(check) || vulgarWords.test(check) || targetedAbuse.test(check))
    throw new HttpError(422, "Please revise your message to remove abusive or vulgar language.");
  return message;
}
