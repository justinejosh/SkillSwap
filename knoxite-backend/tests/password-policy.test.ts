import assert from "node:assert/strict";
import test from "node:test";
import { password } from "../lib/passwordPolicy";
import { newPasswordRequirements, passwordPolicyError } from "../lib/newPasswordRequirements";

test("new passwords require eight characters and each ASCII character category", () => {
  assert.equal(password("Aa1!abcd"), "Aa1!abcd");
  assert.equal(password(" Aa1!abc "), " Aa1!abc ");
  for (const [value, index] of [["Aa1!abc", 0], ["aa1!abcd", 1], ["AA1!ABCD", 2], ["Aaa!abcd", 3], ["Aa1 abcd", 4]] as const) {
    assert.deepEqual(newPasswordRequirements(value).map(rule => rule.met), [0, 1, 2, 3, 4, 5].map(rule => rule !== index));
    assert.throws(() => password(value), { status: 422, message: passwordPolicyError(value) });
  }
  assert.throws(() => password("Aa1!abcd", "Aa1!abcD"), { status: 422, message: "Passwords must match." });
  assert.equal(password("Aa1!abcd", "Aa1!abcd"), "Aa1!abcd");
});

test("bcrypt byte budget rejects overlong multibyte values without modifying valid input", () => {
  const exact = "Aa1!" + "🙂".repeat(17);
  assert.equal(Buffer.byteLength(exact, "utf8"), 72);
  assert.equal(password(exact), exact);
  assert.throws(() => password(exact + "x"), { status: 422 });
  assert.throws(() => password("Aa1!" + "🙂".repeat(3)), { status: 422 });
});
