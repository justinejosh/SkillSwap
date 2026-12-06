import { HttpError, text } from "../lib/http";

const links = /(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+|\b(?:[a-z\d-]+\.)+(?:com|org|net|edu|gov|io|ph|dev|app|info|me)\b(?:[/?#]\S*)?/giu;
const targetedAbuse = /\b(?:kill yourself|you(?:'re| are) (?:an? )?(?:idiot|bitch|asshole)|mamatay ka)\b/iu;
const lookalikes: Record<string, string> = {
  a: "[a@4]", e: "[e3]", i: "[i1!]", o: "[o0]", s: "[s$5]", t: "[t7]", u: "[u]",
};

function variants(words: string[], separator: string) {
  return words.map(word => [...word.replace(/(.)\1+/g, "$1")].map(letter =>
    `${lookalikes[letter] ?? letter}+`).join(separator)).join("|");
}

// Distinctive roots can be joined to other words. Short or ambiguous words
// require Unicode word boundaries to avoid matching ordinary academic terms.
const embedded = new RegExp(variants([
  "fuck", "putangina", "tangina", "buwisit", "bwisit", "pakshet",
  "punyeta", "tarantado", "kantot", "boboka", "tangaka", "bobomo", "tangamo",
  "angbobo", "angtanga", "sobrangbobo", "sobrangtanga",
], "[\\p{P}\\p{S}\\s]{0,8}") + "|g+[a@4]+g+[o0]+|f[\\p{P}\\p{S}]*[u*][\\p{P}\\p{S}]*[c*][\\p{P}\\p{S}]*k|f\\*{2,}k", "iu");

const bounded = new RegExp(`(?<![\\p{L}\\p{N}])(?:${variants([
  "bobo", "bobong", "obob", "tanga", "tangang", "gago", "gagong", "gaga", "ulol", "inutil",
  "puta", "pucha", "leche", "kupal", "titi", "tite", "burat",
  "shit", "bitch", "asshole", "motherfucker", "cunt", "bastard",
], "[\\p{P}\\p{S}\\s]{0,8}")}|t\\*te)(?![\\p{L}\\p{N}])`, "iu");

export function validateChatContent(value: unknown) {
  text(value, "Message", 4000);
  const message = value as string;
  // Normalize only the moderation copy and leave URLs and stored text intact.
  const check = message.normalize("NFKC").replace(/\p{Default_Ignorable_Code_Point}/gu, "")
    .replace(links, " ").replace(/\b(?:leche\s+flan|dulce\s+de\s+leche)\b/giu, " ")
    .replace(/\s+/gu, " ");
  if (embedded.test(check) || bounded.test(check) || targetedAbuse.test(check))
    throw new HttpError(422, "Please revise your message to remove abusive or vulgar language.");
  return message;
}
