import test from "node:test";
import assert from "node:assert/strict";
import {
  EMAIL_SENDS_PER_HOUR,
  IP_SENDS_PER_HOUR,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  createOtpEmail,
  escapeHtml,
  generateOtp,
  hashIdentifier,
  hashOtp,
  isSixDigitOtp,
  nextSendLimitState,
  normalizeEmail,
  otpExpired,
  verifyOtp
} from "../otp-core.mjs";

const secret = "0123456789abcdef0123456789abcdef";

test("OTP generation always returns six numeric digits", () => {
  for (let index = 0; index < 100; index += 1) {
    assert.match(generateOtp(), /^\d{6}$/);
  }
});

test("OTP hashes are secret-bound and verify only the matching code", () => {
  const digest = hashOtp(secret, "User@Example.com", "signup", "012345");
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, "012345");
  assert.equal(verifyOtp(secret, "user@example.com", "signup", "012345", digest), true);
  assert.equal(verifyOtp(secret, "user@example.com", "signup", "012346", digest), false);
  assert.equal(verifyOtp(secret, "user@example.com", "existing", "012345", digest), false);
  assert.equal(verifyOtp(secret, "user@example.com", "signup", "12345", digest), false);
});

test("OTP and rate-limit document identifiers are keyed, not plain email/IP values", () => {
  const first = hashIdentifier(secret, "email", "user@example.com");
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(first, "user@example.com");
  assert.notEqual(first, hashIdentifier(secret, "ip", "user@example.com"));
});

test("OTP expiry is five minutes and rejects codes at the expiry boundary", () => {
  assert.equal(OTP_TTL_MS, 300_000);
  const expiresAt = 1_000_000 + OTP_TTL_MS;
  assert.equal(otpExpired(expiresAt, expiresAt - 1), false);
  assert.equal(otpExpired(expiresAt, expiresAt), true);
});

test("resend cooldown and hourly limits are enforced by rate-state logic", () => {
  const now = 2_000_000;
  const firstEmail = nextSendLimitState(null, now, {
    limit: EMAIL_SENDS_PER_HOUR,
    windowMs: 3_600_000,
    cooldownMs: OTP_RESEND_COOLDOWN_MS
  });
  assert.equal(firstEmail.allowed, true);
  assert.equal(nextSendLimitState(firstEmail.state, now + 1_000, {
    limit: EMAIL_SENDS_PER_HOUR,
    windowMs: 3_600_000,
    cooldownMs: OTP_RESEND_COOLDOWN_MS
  }).reason, "cooldown");

  let state = null;
  for (let count = 0; count < EMAIL_SENDS_PER_HOUR; count += 1) {
    const result = nextSendLimitState(state, now + count * OTP_RESEND_COOLDOWN_MS, {
      limit: EMAIL_SENDS_PER_HOUR,
      windowMs: 3_600_000,
      cooldownMs: OTP_RESEND_COOLDOWN_MS
    });
    assert.equal(result.allowed, true);
    state = result.state;
  }
  assert.equal(nextSendLimitState(state, now + 3 * OTP_RESEND_COOLDOWN_MS, {
    limit: EMAIL_SENDS_PER_HOUR,
    windowMs: 3_600_000,
    cooldownMs: OTP_RESEND_COOLDOWN_MS
  }).reason, "rate-limit");

  assert.equal(IP_SENDS_PER_HOUR, 10);
  assert.equal(OTP_MAX_ATTEMPTS, 5);
});

test("email template escapes the name and contains expiry and sharing warning", () => {
  const email = createOtpEmail({ name: "<img src=x>", otp: "123456" });
  assert.match(email.html, /&lt;img src=x&gt;/);
  assert.doesNotMatch(email.html, /<img src=x>/);
  assert.match(email.html, /123456/);
  assert.match(email.text, /5 minutes/);
  assert.match(email.text, /Never share this code/);
  assert.match(email.html, /STREAM<span/);
});

test("email normalization and HTML escaping handle missing or hostile values", () => {
  assert.equal(normalizeEmail("  USER@Example.com  "), "user@example.com");
  assert.equal(normalizeEmail(null), "");
  assert.equal(escapeHtml(`&<>"'`), "&amp;&lt;&gt;&quot;&#39;");
  assert.equal(isSixDigitOtp("123456"), true);
  assert.equal(isSixDigitOtp("12a456"), false);
});
