import { HttpError, text } from "../lib/http";

// Whole words and clearly targeted phrases. URLs are ignored and saved messages are never rewritten.
const vulgarWords = /\b(?:motherfuckers?|fuck(?:er|ers|ing)?|putangina(?:mo)?|putang\s+ina(?:\s+mo)?|tangina(?:mo)?|gago|gaga|buwisit)\b/iu;
const targetedAbuse = /\b(?:kill yourself|you(?:'re| are) (?:an? )?(?:idiot|bitch|asshole)|ang bobo mo|ang tanga mo|mamatay ka)\b/iu;
const links = /(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+|\b(?:[a-z\d-]+\.)+(?:com|org|net|edu|gov|io|ph|dev|app|info|me)\b(?:[/?#]\S*)?/giu;

export function validateChatContent(value: unknown) {
  text(value, "Message", 4000);
  const message = value as string;
  const check = message.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(links, " ").replace(/\s+/gu, " ");
  if (vulgarWords.test(check) || targetedAbuse.test(check))
    throw new HttpError(422, "Please revise your message to remove abusive or vulgar language.");
  return message;
}
