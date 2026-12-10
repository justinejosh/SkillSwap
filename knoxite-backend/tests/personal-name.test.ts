import test from "node:test";
import assert from "node:assert/strict";
import { normalizePersonalName } from "../lib/personalName";

test("names support Filipino and accented letters, initials, punctuation and suffixes", () => {
  for (const [input, expected] of [
    ["  Ma.  Niño de la Cruz Jr. ", "Ma. Niño de la Cruz Jr."],
    ["José D. Dela Peña III", "José D. Dela Peña III"],
    ["Élena O’Connor-Santos", "Élena O’Connor-Santos"],
    ["Anne-Marie D'Ávila", "Anne-Marie D'Ávila"],
    ["Ana‐Marie Dela‑Cruz", "Ana‐Marie Dela‑Cruz"],
    ["Ramo\u0301n\tSantos", "Ramón Santos"],
  ]) {
    // Ma. is an abbreviated given name rather than a single-letter initial.
    assert.equal(normalizePersonalName(input), expected, input);
  }
});

test("names reject incomplete, oversized, unrelated and academic values", () => {
  for (const input of ["", " \t ", null, 42, "A".repeat(101), "Ana9 Santos", "Ana 😀", "@ana", "ana_santos",
    "Ana / Santos", "Ana -- Santos", "Ana de la Cruz BSIT", "Ana Santos BS PHARM", "Ana Santos First Year", "Ana\nSantos",
    "Ana Santos BSCRIM", "Ana Santos BSMLS", "Ana Santos BSTom", "Ana Santos BSIHM-CA", "Ana Santos BSIHM‑HACLO",
    "Ana Santos Section B", "Ana\u200bSantos", "Ana Santos👩‍🎓"]) {
    assert.equal(normalizePersonalName(input), null);
  }
});
