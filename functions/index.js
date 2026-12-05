import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import {
  EMAIL_SENDS_PER_HOUR,
  IP_SENDS_PER_HOUR,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  RATE_WINDOW_MS,
  createOtpEmail,
  generateOtp,
  hashIdentifier,
  hashOtp,
  isSixDigitOtp,
  nextSendLimitState,
  normalizeEmail,
  otpExpired,
  verifyOtp
} from "./otp-core.mjs";

initializeApp();
const auth = getAuth();
const db = getFirestore();
const resendApiKey = defineSecret("RESEND_API_KEY");
const otpHashSecret = defineSecret("OTP_HASH_SECRET");
const otpFromEmail = defineString("OTP_FROM_EMAIL");
const challengeCollection = db.collection("emailOtpChallenges");
const rateCollection = db.collection("emailOtpRateLimits");

const fail = (code, message) => { throw new HttpsError(code, message); };
const getEmail = (value) => {
  const email = normalizeEmail(value);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("invalid-argument", "Enter a valid email address.");
  return email;
};
const getSecret = () => otpHashSecret.value();
const getChallengeId = (secret, email, flow) => hashIdentifier(secret, "challenge", `${flow}:${email}`);
const timestampMillis = (value) => value?.toMillis?.() ?? Number.NaN;
const getClientIp = (request) => request.rawRequest?.ip || "unknown";

async function sendEmail({ email, name, otp }) {
  const { subject, html, text } = createOtpEmail({ name, otp });
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendApiKey.value()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: otpFromEmail.value(), to: [email], subject, html, text })
  });
  if (!response.ok) {
    // Do not log response data, which may contain private recipient details.
    throw new HttpsError("unavailable", "We couldn’t send your code right now. Please try again later.");
  }
}

async function reserveSend({ secret, email, flow, ip }) {
  const nowMs = Date.now();
  const emailRef = rateCollection.doc(hashIdentifier(secret, "email", email));
  const ipRef = rateCollection.doc(hashIdentifier(secret, "ip", ip));
  return db.runTransaction(async (transaction) => {
    const [emailSnapshot, ipSnapshot] = await Promise.all([transaction.get(emailRef), transaction.get(ipRef)]);
    const emailState = nextSendLimitState(emailSnapshot.data(), nowMs, {
      limit: EMAIL_SENDS_PER_HOUR, windowMs: RATE_WINDOW_MS, cooldownMs: OTP_RESEND_COOLDOWN_MS
    });
    const ipState = nextSendLimitState(ipSnapshot.data(), nowMs, { limit: IP_SENDS_PER_HOUR, windowMs: RATE_WINDOW_MS });
    if (!emailState.allowed || !ipState.allowed) {
      const waitSeconds = Math.max(emailState.retryAfterSeconds || 0, ipState.retryAfterSeconds || 0);
      fail("resource-exhausted", `Please wait ${waitSeconds} seconds before requesting another code.`);
    }
    const emailExpiry = emailState.state.windowStartedAtMs + RATE_WINDOW_MS;
    const ipExpiry = ipState.state.windowStartedAtMs + RATE_WINDOW_MS;
    transaction.set(emailRef, { ...emailState.state, expiresAt: Timestamp.fromMillis(emailExpiry) });
    transaction.set(ipRef, { ...ipState.state, expiresAt: Timestamp.fromMillis(ipExpiry) });
    return nowMs;
  });
}

async function writeChallenge({ secret, email, name, flow, uid, request }) {
  const nowMs = await reserveSend({ secret, email, flow, ip: getClientIp(request) });
  const otp = generateOtp();
  const challengeRef = challengeCollection.doc(getChallengeId(secret, email, flow));
  await challengeRef.set({
    email,
    name,
    flow,
    ...(uid ? { uid } : {}),
    otpHash: hashOtp(secret, email, flow, otp),
    attempts: 0,
    createdAt: Timestamp.fromMillis(nowMs),
    expiresAt: Timestamp.fromMillis(nowMs + OTP_TTL_MS)
  });
  await sendEmail({ email, name, otp });
}

export const requestEmailOtp = onCall({
  secrets: [resendApiKey, otpHashSecret],
  maxInstances: 10
}, async (request) => {
  const flow = request.data?.flow;
  const secret = getSecret();
  if (flow === "signup") {
    const email = getEmail(request.data?.email);
    const name = typeof request.data?.name === "string" ? request.data.name.trim() : "";
    if (!name || name.length > 80) fail("invalid-argument", "Enter your name (up to 80 characters).");
    try {
      await auth.getUserByEmail(email);
      fail("already-exists", "An account already exists for this email. Sign in instead.");
    } catch (error) {
      if (error.code !== "auth/user-not-found") throw error;
    }
    await writeChallenge({ secret, email, name, flow, request });
    return { sent: true };
  }
  if (flow === "existing") {
    if (!request.auth?.uid) fail("unauthenticated", "Sign in to verify your email.");
    let user;
    try { user = await auth.getUser(request.auth.uid); }
    catch { fail("unauthenticated", "Your session has expired. Sign in again."); }
    if (!user.email) fail("failed-precondition", "This account has no email address to verify.");
    if (user.emailVerified) fail("failed-precondition", "This email is already verified.");
    await writeChallenge({ secret, email: normalizeEmail(user.email), name: user.displayName || "", flow, uid: user.uid, request });
    return { sent: true };
  }
  fail("invalid-argument", "Invalid verification request.");
});

async function consumeChallenge({ secret, email, flow, otp, uid }) {
  const ref = challengeCollection.doc(getChallengeId(secret, email, flow));
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return { result: "missing" };
    const challenge = snapshot.data();
    if (challenge.flow !== flow || (uid && challenge.uid !== uid)) return { result: "missing" };
    if (otpExpired(timestampMillis(challenge.expiresAt))) {
      transaction.delete(ref);
      return { result: "expired" };
    }
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
      transaction.delete(ref);
      return { result: "locked" };
    }
    if (!verifyOtp(secret, email, flow, otp, challenge.otpHash)) {
      const attempts = challenge.attempts + 1;
      if (attempts >= OTP_MAX_ATTEMPTS) transaction.delete(ref);
      else transaction.update(ref, { attempts });
      return { result: attempts >= OTP_MAX_ATTEMPTS ? "locked" : "wrong", attempts };
    }
    transaction.delete(ref);
    return { result: "verified", name: challenge.name || "" };
  });
}

export const verifyEmailOtp = onCall({
  secrets: [otpHashSecret],
  maxInstances: 10
}, async (request) => {
  const flow = request.data?.flow;
  const otp = typeof request.data?.otp === "string" ? request.data.otp.trim() : "";
  if (!isSixDigitOtp(otp)) fail("invalid-argument", "Enter the 6-digit code.");
  const secret = getSecret();
  if (flow === "signup") {
    const email = getEmail(request.data?.email);
    const password = request.data?.password;
    if (typeof password !== "string" || password.length < 6 || password.length > 128) fail("invalid-argument", "Your password is invalid. Start signup again.");
    const consumed = await consumeChallenge({ secret, email, flow, otp });
    if (consumed.result !== "verified") {
      const message = consumed.result === "expired" ? "That code has expired. Request a new one." : consumed.result === "locked" ? "Too many incorrect codes. Request a new code." : consumed.result === "wrong" ? "That code is incorrect." : "No active code was found. Request a new one.";
      fail("failed-precondition", message);
    }
    let createdUser;
    try {
      createdUser = await auth.createUser({ email, password, displayName: consumed.name, emailVerified: true });
      const userProfileRef = db.collection("users").doc(createdUser.uid);
      await userProfileRef.set({
        uid: createdUser.uid,
        displayName: consumed.name,
        email,
        emailVerified: true,
        createdAt: FieldValue.serverTimestamp()
      }, { merge: true });
      const customToken = await auth.createCustomToken(createdUser.uid);
      return { customToken };
    } catch (error) {
      if (createdUser) {
        try { await auth.deleteUser(createdUser.uid); } catch { /* best-effort rollback */ }
        try { await db.collection("users").doc(createdUser.uid).delete(); } catch { /* best-effort rollback */ }
      }
      if (error.code === "auth/email-already-exists") fail("already-exists", "An account already exists for this email. Sign in instead.");
      throw new HttpsError("internal", "We couldn’t finish creating your account. Request a new code and try again.");
    }
  }
  if (flow === "existing") {
    if (!request.auth?.uid) fail("unauthenticated", "Sign in to verify your email.");
    let user;
    try { user = await auth.getUser(request.auth.uid); }
    catch { fail("unauthenticated", "Your session has expired. Sign in again."); }
    if (!user.email) fail("failed-precondition", "This account has no email address to verify.");
    const email = normalizeEmail(user.email);
    const consumed = await consumeChallenge({ secret, email, flow, otp, uid: user.uid });
    if (consumed.result !== "verified") {
      const message = consumed.result === "expired" ? "That code has expired. Request a new one." : consumed.result === "locked" ? "Too many incorrect codes. Request a new code." : consumed.result === "wrong" ? "That code is incorrect." : "No active code was found. Request a new one.";
      fail("failed-precondition", message);
    }
    await auth.updateUser(user.uid, { emailVerified: true });
    const profileRef = db.collection("users").doc(user.uid);
    const profile = await profileRef.get();
    if (profile.exists) await profileRef.set({ emailVerified: true }, { merge: true });
    return { verified: true };
  }
  fail("invalid-argument", "Invalid verification request.");
});
