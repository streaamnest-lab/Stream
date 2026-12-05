import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const EMAIL_SENDS_PER_HOUR = 3;
export const IP_SENDS_PER_HOUR = 10;
export const RATE_WINDOW_MS = 60 * 60 * 1000;

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function generateOtp() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function requireSecret(secret) {
  if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
    throw new TypeError("OTP_HASH_SECRET must contain at least 32 bytes.");
  }
}

export function hashOtp(secret, email, flow, otp) {
  requireSecret(secret);
  return createHmac("sha256", secret)
    .update(`streamnest-email-otp-v1\0${flow}\0${normalizeEmail(email)}\0${otp}`)
    .digest("hex");
}

export function hashIdentifier(secret, namespace, value) {
  requireSecret(secret);
  return createHmac("sha256", secret)
    .update(`streamnest-otp-index-v1\0${namespace}\0${value}`)
    .digest("hex");
}

export function isSixDigitOtp(value) {
  return typeof value === "string" && /^\d{6}$/.test(value);
}

export function verifyOtp(secret, email, flow, otp, expectedHash) {
  if (!isSixDigitOtp(otp) || typeof expectedHash !== "string" || !/^[a-f0-9]{64}$/i.test(expectedHash)) {
    return false;
  }
  const actual = Buffer.from(hashOtp(secret, email, flow, otp), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function otpExpired(expiresAtMs, nowMs = Date.now()) {
  return !Number.isFinite(expiresAtMs) || nowMs >= expiresAtMs;
}

export function nextSendLimitState(current, nowMs, { limit, windowMs, cooldownMs = 0 }) {
  const previousWindow = Number(current?.windowStartedAtMs);
  const inWindow = Number.isFinite(previousWindow)
    && previousWindow > 0
    && nowMs >= previousWindow
    && nowMs - previousWindow < windowMs;
  const count = inWindow ? Math.max(0, Number(current?.count) || 0) : 0;
  const windowStartedAtMs = inWindow ? previousWindow : nowMs;
  const lastSentAtMs = Number(current?.lastSentAtMs) || 0;

  if (cooldownMs > 0 && lastSentAtMs > 0 && nowMs < lastSentAtMs + cooldownMs) {
    return {
      allowed: false,
      reason: "cooldown",
      retryAfterSeconds: Math.ceil((lastSentAtMs + cooldownMs - nowMs) / 1000)
    };
  }

  if (count >= limit) {
    return {
      allowed: false,
      reason: "rate-limit",
      retryAfterSeconds: Math.max(1, Math.ceil((windowStartedAtMs + windowMs - nowMs) / 1000))
    };
  }

  return {
    allowed: true,
    state: { count: count + 1, windowStartedAtMs, lastSentAtMs: nowMs }
  };
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

export function createOtpEmail({ name, otp }) {
  const greeting = name?.trim() ? `Hi ${escapeHtml(name.trim())},` : "Hello,";
  const subject = "Your StreamNest verification code";
  const html = `
    <div style="margin:0;background:#07090d;padding:32px 12px;font-family:Arial,Helvetica,sans-serif;color:#f4f5f7">
      <div style="max-width:520px;margin:0 auto;border:1px solid #292d35;border-radius:18px;background:#11141a;overflow:hidden">
        <div style="height:4px;background:#e50914"></div>
        <div style="padding:32px 28px">
          <div style="font-size:13px;font-weight:800;letter-spacing:2px;color:#fff">STREAM<span style="color:#f32732">NEST</span></div>
          <h1 style="margin:25px 0 10px;font-size:23px;line-height:1.25;color:#fff">Verify your email</h1>
          <p style="margin:0;color:#c2c7d0;font-size:15px;line-height:1.65">${greeting} Use this one-time code to finish setting up your StreamNest account.</p>
          <div style="margin:24px 0;padding:19px 12px;border:1px solid #3a2529;border-radius:12px;background:#0a0c10;text-align:center">
            <div style="font-size:32px;font-weight:800;letter-spacing:9px;color:#fff">${otp}</div>
          </div>
          <p style="margin:0;color:#c2c7d0;font-size:14px;line-height:1.6">This code expires in <strong style="color:#fff">5 minutes</strong>.</p>
          <p style="margin:18px 0 0;padding:13px 14px;border-left:3px solid #e50914;background:#191116;color:#e4c9cb;font-size:13px;line-height:1.6"><strong style="color:#ff747b">Security tip:</strong> Never share this code. StreamNest will never ask you to send it to anyone.</p>
          <p style="margin:26px 0 0;color:#818995;font-size:12px;line-height:1.6">If you didn’t request this code, you can ignore this email.</p>
        </div>
      </div>
      <p style="max-width:520px;margin:14px auto 0;text-align:center;color:#69717d;font-size:11px">StreamNest · Premium entertainment, one place.</p>
    </div>`;
  const text = `StreamNest email verification\n\n${name?.trim() ? `Hi ${name.trim()},` : "Hello,"}\n\nYour verification code is ${otp}. It expires in 5 minutes.\n\nNever share this code. StreamNest will never ask you to send it to anyone.\n\nIf you didn’t request this code, ignore this email.`;
  return { subject, html, text };
}
