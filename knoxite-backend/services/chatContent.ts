import { HttpError, text } from "../lib/http";

const links = /(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+|\b(?:[a-z\d-]+\.)+(?:com|org|net|edu|gov|io|ph|dev|app|info|me)\b(?:[/?#]\S*)?/giu;
const lettersOrDigits = "[\\p{L}\\p{N}]";
const separator = "[\\p{P}\\p{S}\\s]{0,8}";
const substitutions: Record<string, string> = {
  a: "[a@4]", b: "[b8]", e: "[e3]", g: "[g69]", i: "[i1!]", l: "[l1!]", o: "[o0]", s: "[s$5]", t: "[t7]",
};
const confusables: Record<string, string> = {
  а: "a", в: "b", с: "c", е: "e", і: "i", к: "k", м: "m", о: "o", р: "p", ѕ: "s", т: "t", х: "x", у: "y",
  ο: "o", ι: "i", α: "a",
};

export const chatModerationVocabulary = {
  embedded: [
    "fuck", "putangina", "tangina", "buwisit", "bwisit", "pakshet",
    "punyeta", "tarantado", "kantot", "kantutan", "boboka", "tangaka", "bobomo", "tangamo",
    "angbobo", "angtanga", "sobrangbobo", "sobrangtanga",
  ],
  bounded: [
    "bobo", "bobong", "obob", "tanga", "tangang", "gago", "gagong", "gaga", "ulol", "inutil",
    "puta", "pucha", "leche", "letse", "kupal", "titi", "tite", "burat", "gunggong",
    "shit", "bitch", "asshole", "motherfucker", "cunt", "bastard",
  ],
} as const;

function variants(words: readonly string[]) {
  return words.map(word => [...word.replace(/(.)\1+/g, "$1")].map(letter =>
    `${substitutions[letter] ?? letter}+`).join(separator)).join("|");
}

const embedded = new RegExp(
  variants(chatModerationVocabulary.embedded) +
  "|g+[a@4]+[g69]+[o0]+|f[\\p{P}\\p{S}]{0,8}[u*][\\p{P}\\p{S}]{0,8}[c*][\\p{P}\\p{S}]{0,8}k|f\\*{2,}k", "iu",
);
const bounded = new RegExp(
  `(?<!${lettersOrDigits})(?:${variants(chatModerationVocabulary.bounded)}|[t7]\\*+[t7][e3]|k\\*+p[a@4][l1!])(?!${lettersOrDigits})`, "iu",
);

// Ambiguous terms are checked only in clear insults or explicit sexual propositions.
// Preserve 8080 in longer messages where it can be a port or an ordinary number.
const targetedAbuse = /\b(?:kill yourself|mamatay ka|you(?:['’]re| are) (?:so |an? )?(?:idiot|bitch|asshole|weirdo|ugly)|pangit (?:ka|mo)|(?:ang|sobrang|napaka) pangit mo|nakikipagsex ka ba|gusto (?:mo|mong) (?:makipag[- ]?)?sex|(?:let['’]s|i want to) have sex(?: with you)?|sex tayo|send (?:me )?nudes)\b/iu;

export function validateChatContent(value: unknown) {
  text(value, "Message", 4000);
  const message = value as string;
  // Normalize a separate copy. Preserve technical links, food terms, and ordinary numeric usage.
  const check = message.normalize("NFKC").toLowerCase().replace(/\p{Default_Ignorable_Code_Point}/gu, "")
    .replace(/[авсекмортхуіѕοια]/gu, letter => confusables[letter] ?? letter)
    .replace(links, " ").replace(/\b(?:leche\s+flan|dulce\s+de\s+leche)\b/gu, " ")
    .replace(/\s+/gu, " ");
  const disguisedNumbers = /^\s*8080[!?.,\s]*$/u.test(check) ? check : check.replace(/\b8080\b/gu, " ");
  if (embedded.test(disguisedNumbers) || bounded.test(disguisedNumbers) || targetedAbuse.test(check))
    throw new HttpError(422, "Please revise your message to remove abusive or vulgar language.");
  return message;
}
