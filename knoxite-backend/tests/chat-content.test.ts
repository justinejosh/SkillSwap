import test from "node:test";
import assert from "node:assert/strict";
import { validateChatContent } from "../services/chatContent";

test("chat content rejects blank, oversized and clear abusive messages", () => {
  for (const input of ["", " \n ", "a".repeat(4001), "You are an idiot.", "Ang bobo mo!", "puta\u200Bngina mo"])
    assert.throws(() => validateChatContent(input), { status: 422 });
});

test("chat content keeps legitimate words, technical URLs, spacing and line breaks intact", () => {
  for (const input of ["  Class assignment\nParse an associative array.  ", "https://example.org/docs/fuck", "example.com/gago", "a".repeat(4000)])
    assert.equal(validateChatContent(input), input);
});
