import {
  addDoc,
  auth,
  authPersistenceReady,
  collection,
  db,
  doc,
  getDocs,
  getDoc,
  limit,
  orderBy,
  query,
  onAuthStateChanged,
  sendPasswordResetEmail,
  serverTimestamp,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  reload,
  updateProfile,
  setDoc,
  signOut,
  where,
  writeBatch
} from "./firebase.js";

const whatsappNumber = "918921945009";
const upiId = "nazin@fam";
const checkoutModal = document.getElementById("checkout-modal");
const checkoutPlan = document.getElementById("checkout-plan");
const checkoutAmount = document.getElementById("checkout-amount");
let activeOrder = null;
let activePaymentId = null;
let paymentSettings = { upiId, qrUrl: "assets/payment-qr.png", instructions: "Pay the exact amount shown using FamPay or your UPI app. Your order stays pending until verified." };
const splashScreen = document.getElementById("splash-screen");
const splashStage = splashScreen?.querySelector(".splash-stage");
const positionSplashLogos = () => {
  if (!splashStage) return;
  splashStage.querySelectorAll(".splash-logo").forEach((logo) => {
    const angle = Number.parseFloat(logo.style.getPropertyValue("--angle")) * Math.PI / 180;
    const radius = splashStage.clientWidth * 0.39;
    logo.style.setProperty("--orbit-x", `${Math.cos(angle) * radius}px`);
    logo.style.setProperty("--orbit-y", `${Math.sin(angle) * radius}px`);
  });
};
positionSplashLogos();
window.addEventListener("resize", positionSplashLogos, { passive: true });

const finishSplash = () => {
  splashScreen?.classList.add("hide");
  document.body.classList.remove("splash-active");
};
splashScreen?.querySelector(".splash-brand")?.addEventListener("animationend", (event) => {
  if (event.animationName === "splash-brand-reveal") finishSplash();
});


const authModal = document.getElementById("auth-modal");
const authTrigger = document.getElementById("auth-trigger");
const signupTrigger = document.getElementById("signup-trigger");
const authForm = document.getElementById("auth-form");
const authFormView = document.getElementById("auth-form-view");
const authAccountView = document.getElementById("auth-account-view");
const authNameField = document.getElementById("auth-name-field");
const authName = document.getElementById("auth-name");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const authSubmit = document.getElementById("auth-submit");
const authModeToggle = document.getElementById("auth-mode-toggle");
const authMessage = document.getElementById("auth-message");
const authVerification = document.getElementById("auth-verification");
const authAccountEmail = document.getElementById("auth-account-email");
const authSignOut = document.getElementById("auth-signout");
let currentUser = null;
let authReady = false;
let authMode = "signin";
const authResendVerification = document.getElementById("auth-resend-verification");
const authRefreshVerification = document.getElementById("auth-refresh-verification");
const mobileMenu = document.getElementById("mobile-menu");
const mobileMenuTrigger = document.getElementById("mobile-menu-trigger");
const mobileMenuStatus = document.getElementById("mobile-menu-status");
const mobileMenuAuthActions = document.querySelector(".mobile-menu-auth-actions");
const mobileMenuAccountOpen = document.getElementById("mobile-menu-account-open");
const ordersModal = document.getElementById("orders-modal");
const ordersList = document.getElementById("orders-list");
const ordersRetry = document.getElementById("orders-retry");
mobileMenu.inert = true;

const setAuthMessage = (message = "", kind = "") => {
  authMessage.textContent = message;
  authMessage.dataset.error = String(kind === "error");
  authMessage.dataset.success = String(kind === "success");
};

const accountDetailName = document.getElementById("account-detail-name");
const accountDetailEmail = document.getElementById("account-detail-email");
const accountDetailPhone = document.getElementById("account-detail-phone");
const accountDetailUid = document.getElementById("account-detail-uid");
const accountDetailCreated = document.getElementById("account-detail-created");
const accountDetailVerified = document.getElementById("account-detail-verified");
const accountDetailStatus = document.getElementById("account-detail-status");
const accountReloads = new Map();
const adminTools = document.getElementById("admin-tools");

const refreshAdminPayments = async () => {
  const list = document.getElementById("admin-pending-list");
  list.textContent = "Loading pending payments…";
  try {
    const result = await getDocs(query(collection(db, "paymentSubmissions"), where("status", "==", "pending"), limit(50)));
    if (!result.docs.length) { list.textContent = "No pending payments."; return; }
    const fragment = document.createDocumentFragment();
    result.docs.forEach((snapshot) => {
      const data = snapshot.data();
      const card = document.createElement("article"); card.className = "admin-payment-card";
      const heading = document.createElement("h4"); heading.textContent = `${data.customerName} · ₹${data.amount}`;
      const submittedAt = data.createdAt?.toDate?.();
      const submittedLabel = submittedAt ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(submittedAt) : "Time pending";
      const details = document.createElement("p"); details.textContent = `${data.plan}${data.duration ? ` · ${data.duration}` : ""} | ${data.email || "Guest checkout"} | WhatsApp ${data.whatsapp} | Submitted ${submittedLabel} | Order ${snapshot.id}`;
      const note = document.createElement("p"); note.textContent = "Match the customer, exact amount, and submission time against a successful FamPay transaction before approving.";
      const approve = document.createElement("button"); approve.type = "button"; approve.textContent = "Approve verified payment";
      const reject = document.createElement("button"); reject.type = "button"; reject.textContent = "Reject";
      approve.addEventListener("click", () => reviewPayment(snapshot.id, data, "approved", card));
      reject.addEventListener("click", () => reviewPayment(snapshot.id, data, "rejected", card));
      card.append(heading, details, note, approve, reject); fragment.append(card);
    });
    list.replaceChildren(fragment);
  } catch (error) {
    console.error("Unable to load admin payment queue:", error);
    list.textContent = "Could not load pending payments. Confirm admin access and Firestore rules.";
  }
};

const reviewPayment = async (paymentId, payment, decision, card) => {
  const admin = auth.currentUser;
  if (!admin?.emailVerified || adminTools.hidden) return;
  let rejectionReason = "";
  if (decision === "rejected") {
    rejectionReason = window.prompt("Reason shown to the customer (optional):", "Payment could not be verified.");
    if (rejectionReason === null) return;
    rejectionReason = rejectionReason.trim().slice(0, 240);
  }
  if (decision === "approved" && !window.confirm("Confirm you verified this exact successful transaction in FamPay before activating the subscription?")) return;
  const buttons = card.querySelectorAll("button"); buttons.forEach((button) => { button.disabled = true; });
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "paymentSubmissions", paymentId), {
      status: decision,
      subscriptionStatus: decision === "approved" ? "active" : "inactive",
      reviewedBy: admin.uid,
      reviewedAt: serverTimestamp(),
      ...(decision === "rejected" ? { rejectionReason } : {})
    });
    if (decision === "approved" && payment.uid) {
      batch.set(doc(db, "users", payment.uid, "orders", paymentId), {
        uid: payment.uid, plan: payment.plan, amount: payment.amount, currency: payment.currency,
        duration: payment.duration, status: "approved", createdAt: payment.createdAt,
        paymentSubmissionId: paymentId
      });
    }
    await batch.commit(); card.remove();
  } catch (error) {
    console.error("Unable to review payment:", error);
    card.querySelector("p")?.insertAdjacentText("beforeend", " Review failed. Refresh and try again.");
    buttons.forEach((button) => { button.disabled = false; });
  }
};

const refreshAdminAccess = async (user) => {
  adminTools.hidden = true;
  if (!user?.emailVerified) return;
  try {
    await user.getIdToken(true);
    const snapshot = await getDoc(doc(db, "admins", user.uid));
    if (currentUser?.uid !== user.uid || !snapshot.exists()) return;
    adminTools.hidden = false;
    await readPaymentSettings();
    document.getElementById("admin-upi-id").value = paymentSettings.upiId;
    document.getElementById("admin-qr-url").value = paymentSettings.qrUrl;
    document.getElementById("admin-payment-instructions").value = paymentSettings.instructions;
    void refreshAdminPayments();
  } catch { adminTools.hidden = true; }
};
const formatAccountDate = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

const renderAccountDetails = (user) => {
  if (!user) return;
  accountDetailName.textContent = user.displayName?.trim() || "Not provided";
  accountDetailEmail.textContent = user.email || "Not provided";
  accountDetailPhone.textContent = user.phoneNumber || "Not provided";
  accountDetailUid.textContent = user.uid || "Not available";
  accountDetailCreated.textContent = formatAccountDate(user.metadata?.creationTime);
  accountDetailVerified.textContent = user.email ? (user.emailVerified ? "Verified" : "Not verified") : "Not applicable";
  accountDetailVerified.dataset.state = user.email && user.emailVerified ? "success" : "pending";
};

const renderAccountProfile = (user, profile) => {
  if (currentUser?.uid !== user.uid || !profile) return;
  accountDetailName.textContent = profile.displayName?.trim() || profile.name?.trim() || user.displayName?.trim() || "Not provided";
  accountDetailEmail.textContent = profile.email || user.email || "Not provided";
  accountDetailPhone.textContent = profile.phoneNumber || profile.phone || user.phoneNumber || "Not provided";
};

const loadAccountDetails = (user) => {
  renderAccountDetails(user);
  accountDetailStatus.textContent = "Checking…";
  accountDetailStatus.dataset.state = "loading";
  const existingReload = accountReloads.get(user.uid);
  if (existingReload) return;

  const reload = user.reload()
    .then(() => user.emailVerified ? user.getIdToken(true) : undefined)
    .then(() => {
      if (currentUser?.uid !== user.uid) return;
      renderAccountDetails(user);
      authVerification.hidden = user.emailVerified;
      accountDetailStatus.textContent = "Active";
      accountDetailStatus.dataset.state = "success";
      if (!user.emailVerified) return;
      return getDoc(doc(db, "users", user.uid)).then((snapshot) => {
        if (snapshot.exists()) renderAccountProfile(user, snapshot.data());
        else return createAccountProfile(user);
      });
    })
    .catch((error) => {
      if (currentUser?.uid !== user.uid) return;
      if (error.code === "auth/user-disabled") {
        accountDetailStatus.textContent = "Blocked";
        accountDetailStatus.dataset.state = "blocked";
      } else {
        accountDetailStatus.textContent = "Unable to verify";
        accountDetailStatus.dataset.state = "pending";
      }
    })
    .finally(() => accountReloads.delete(user.uid));
  accountReloads.set(user.uid, reload);
};

const setAuthMode = (mode) => {
  authMode = mode;
  const creating = mode === "signup";
  authFormView.hidden = false;
  authAccountView.hidden = Boolean(currentUser);
  authNameField.hidden = !creating;
  authName.required = creating;
  authPassword.autocomplete = creating ? "new-password" : "current-password";
  document.getElementById("auth-title").textContent = creating ? "Create your account" : "Sign in to StreamNest";
  authSubmit.textContent = creating ? "Create Account" : "Sign In";
  authModeToggle.textContent = creating ? "Already have an account? Sign in" : "Create an account";
  setAuthMessage();
};

const openAuth = (message = "") => {
  authModal.classList.add("open");
  authModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("auth-open");
  setAuthMessage(message);
  if (currentUser) {
    authFormView.hidden = true;
    authAccountView.hidden = false;
  } else {
    authFormView.hidden = false;
    authAccountView.hidden = true;
    authEmail.focus();
  }
};

const closeAuth = () => {
  authModal.classList.remove("open");
  authModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("auth-open");
};

const updateAuthState = (user) => {
  const previousUid = currentUser?.uid;
  currentUser = user;
  if (previousUid && previousUid !== user?.uid) {
    closeCheckout(); activeOrder = null; activePaymentId = null;
    document.getElementById("checkout-customer-name").value = "";
    document.getElementById("checkout-whatsapp").value = "";
    document.getElementById("checkout-customer-email").value = "";
  }
  authReady = true;
  authTrigger.disabled = false;
  signupTrigger.disabled = false;
  authTrigger.textContent = user ? "Account" : "Login";
  signupTrigger.hidden = Boolean(user);
  if (user) {
    void refreshAdminAccess(user);
    authAccountEmail.textContent = user.email || "Signed in";
    authAccountEmail.hidden = false;
    authSignOut.hidden = false;
    authSignOut.disabled = false;
    authVerification.hidden = user.emailVerified;
    authFormView.hidden = true;
    authAccountView.hidden = false;
    loadAccountDetails(user);
  } else {
    adminTools.hidden = true;
    authAccountEmail.textContent = "";
    authAccountEmail.hidden = true;
    authSignOut.hidden = true;
    authVerification.hidden = true;
    if (authMode !== "signin") setAuthMode("signin");
    authFormView.hidden = false;
    authAccountView.hidden = true;
    accountDetailName.textContent = "Not provided";
    accountDetailEmail.textContent = "Not provided";
    accountDetailPhone.textContent = "Not provided";
    accountDetailUid.textContent = "Not available";
    accountDetailCreated.textContent = "Not available";
    accountDetailVerified.textContent = "Not verified";
    accountDetailVerified.dataset.state = "pending";
    accountDetailStatus.textContent = "Signed out";
    accountDetailStatus.dataset.state = "pending";
  }
  mobileMenuStatus.textContent = user ? `Signed in as ${user.email || "your account"}` : "Not logged in";
  mobileMenuAuthActions.hidden = Boolean(user);
  mobileMenuAccountOpen.hidden = !user;
};

const closeMobileMenu = () => {
  mobileMenu.classList.remove("open");
  mobileMenu.setAttribute("aria-hidden", "true");
  mobileMenu.inert = true;
  mobileMenuTrigger.setAttribute("aria-expanded", "false");
  document.body.classList.remove("mobile-menu-open");
};

const openMobileMenu = () => {
  mobileMenu.classList.add("open");
  mobileMenu.setAttribute("aria-hidden", "false");
  mobileMenu.inert = false;
  mobileMenuTrigger.setAttribute("aria-expanded", "true");
  document.body.classList.add("mobile-menu-open");
  document.getElementById("mobile-menu-close")?.focus();
};

const closeOrders = () => {
  ordersModal.classList.remove("open");
  ordersModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("orders-open");
};

const renderOrderState = (message, className = "") => {
  const state = document.createElement("p");
  state.className = `orders-state ${className}`.trim();
  state.textContent = message;
  ordersList.replaceChildren(state);
};

const formatOrderDate = (value) => {
  const date = value?.toDate?.();
  if (!date || Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

const renderOrders = (snapshots) => {
  if (!snapshots.length) {
    renderOrderState("No orders yet. Orders you submit will appear here.", "orders-empty");
    return;
  }
  const fragment = document.createDocumentFragment();
  snapshots.forEach((orderSnapshot) => {
    const order = orderSnapshot.data();
    const card = document.createElement("article");
    card.className = "order-history-card";
    const heading = document.createElement("div");
    heading.className = "order-history-heading";
    const plan = document.createElement("strong");
    plan.textContent = typeof order.plan === "string" && order.plan ? order.plan : "Plan unavailable";
    const amount = document.createElement("b");
    const numericAmount = Number(order.amount);
    const currency = typeof order.currency === "string" ? order.currency : "INR";
    try {
      amount.textContent = Number.isFinite(numericAmount)
        ? new Intl.NumberFormat(undefined, { style: "currency", currency }).format(numericAmount)
        : "Amount unavailable";
    } catch {
      amount.textContent = Number.isFinite(numericAmount) ? `${currency} ${numericAmount}` : "Amount unavailable";
    }
    heading.append(plan, amount);

    const details = document.createElement("div");
    details.className = "order-history-meta";
    const orderId = document.createElement("span");
    orderId.textContent = `Order ID: ${orderSnapshot.id}`;
    const date = document.createElement("span");
    date.textContent = formatOrderDate(order.createdAt);
    details.append(orderId, date);

    const footer = document.createElement("div");
    footer.className = "order-history-footer";
    const status = document.createElement("span");
    status.className = "order-history-status";
    status.textContent = order.recordType === "payment"
      ? (order.status === "approved" ? "Payment successful" : order.status === "rejected" ? "Payment not approved" : "Under verification")
      : typeof order.status === "string" && order.status
        ? order.status.replace(/[_-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
      : "Status unavailable";
    footer.append(status);
    if (typeof order.duration === "string" && order.duration.trim()) {
      const duration = document.createElement("span");
      duration.textContent = order.duration;
      footer.append(duration);
    }
    if (order.recordType === "payment") {
      const reviewButton = document.createElement("button");
      reviewButton.type = "button"; reviewButton.className = "orders-retry";
      reviewButton.textContent = order.status === "approved" ? "View payment confirmation" : "View verification status";
      reviewButton.addEventListener("click", () => {
        closeOrders();
        activeOrder = { plan: order.plan, amount: order.amount, duration: order.duration, customerName: order.customerName, whatsapp: order.whatsapp, email: order.email };
        renderPaymentStatus(orderSnapshot.id, order);
        checkoutModal.classList.add("open"); checkoutModal.setAttribute("aria-hidden", "false"); document.body.classList.add("checkout-open");
      });
      footer.append(reviewButton);
    }
    card.append(heading, details, footer);
    fragment.append(card);
  });
  ordersList.replaceChildren(fragment);
};

const loadOrders = async () => {
  const user = currentUser;
  if (!user) {
    closeOrders();
    setAuthMode("signin");
    openAuth("Sign in to view your order history.");
    return;
  }
  ordersRetry.hidden = true;
  renderOrderState("Loading your orders…", "orders-loading");
  try {
    // Refresh both the Auth user record and its token before querying rules
    // that require the email_verified claim. This avoids a stale-token race
    // when the account was verified in another tab or just finished sign-in.
    await user.reload();
    if (!user.emailVerified) {
      closeOrders();
      openAuth("Verify your email before viewing orders.");
      return;
    }
    await user.getIdToken(true);
    if (currentUser?.uid !== user.uid) return;

    const ordersQuery = query(
      collection(db, "users", user.uid, "orders"),
      orderBy("createdAt", "desc"),
      limit(30)
    );
    const [ordersResult, paymentsResult] = await Promise.allSettled([
      getDocs(ordersQuery),
      getDocs(query(collection(db, "paymentSubmissions"), where("uid", "==", user.uid), limit(30)))
    ]);
    if (ordersResult.status === "rejected") throw ordersResult.reason;
    if (currentUser?.uid !== user.uid) return;
    const result = ordersResult.value;
    const payments = paymentsResult.status === "fulfilled" ? paymentsResult.value : null;
    if (!payments && result.empty) {
      const error = paymentsResult.reason;
      console.error("Unable to load StreamNest payment history:", error);
      renderOrderState("Your order history couldn’t be fully loaded. Check your connection and try again.", "orders-error");
      ordersRetry.hidden = false;
      return;
    }
    const paymentIds = new Set((payments?.docs || []).map((snapshot) => snapshot.id));
    const legacyOrders = result.docs.filter((snapshot) => !paymentIds.has(snapshot.data().paymentSubmissionId));
    const paymentEntries = (payments?.docs || []).map((snapshot) => ({ id: snapshot.id, data: () => ({ ...snapshot.data(), recordType: "payment" }) }));
    const combined = [...legacyOrders, ...paymentEntries].sort((a, b) => (b.data().createdAt?.toMillis?.() || 0) - (a.data().createdAt?.toMillis?.() || 0));
    renderOrders(combined);
    if (!payments) {
      console.warn("Some StreamNest payment history was unavailable; showing accessible orders.", paymentsResult.reason);
      const notice = document.createElement("p");
      notice.className = "orders-state orders-partial-warning";
      notice.textContent = "Some payment records couldn’t be loaded. The orders shown here are available.";
      ordersList.prepend(notice);
    }
  } catch (error) {
    if (currentUser?.uid !== user.uid) return;
    console.error("Unable to load StreamNest orders:", error);
    const errorCode = typeof error?.code === "string" ? error.code : "";
    const errorDetail = errorCode || (typeof error?.message === "string" ? error.message.slice(0, 180) : "unknown error");
    const message = errorCode.endsWith("permission-denied")
      ? "This account can’t access these orders. Sign in with the verified account that placed them, then try again."
      : errorCode.endsWith("failed-precondition")
        ? "The order query needs a Firestore index. Contact StreamNest support."
        : errorCode.endsWith("unavailable")
          ? "Firestore is temporarily unavailable. Check your connection and try again."
          : `We couldn’t load your orders (${errorDetail}). Check your connection and try again.`;
    renderOrderState(message, "orders-error");
    ordersRetry.hidden = false;
  }
};

const openOrders = () => {
  if (!currentUser?.emailVerified) {
    closeMobileMenu();
    openAuth(currentUser ? "Verify your email before viewing orders." : "Sign in and verify your email to view orders.");
    return;
  }
  closeMobileMenu();
  ordersModal.classList.add("open");
  ordersModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("orders-open");
  void loadOrders();
};

authTrigger.addEventListener("click", () => {
  if (!currentUser) setAuthMode("signin");
  openAuth();
});
signupTrigger.addEventListener("click", () => {
  if (!currentUser) setAuthMode("signup");
  openAuth();
});
document.querySelectorAll("[data-close-auth]").forEach((button) => button.addEventListener("click", closeAuth));
mobileMenuTrigger.addEventListener("click", () => {
  if (mobileMenu.classList.contains("open")) closeMobileMenu();
  else openMobileMenu();
});
document.querySelectorAll("[data-close-mobile-menu]").forEach((button) => button.addEventListener("click", closeMobileMenu));
document.querySelectorAll(".mobile-menu-links a").forEach((link) => link.addEventListener("click", closeMobileMenu));
document.getElementById("mobile-menu-account").addEventListener("click", () => {
  closeMobileMenu();
  if (!currentUser) setAuthMode("signin");
  openAuth();
});
document.getElementById("mobile-menu-orders").addEventListener("click", openOrders);
document.getElementById("mobile-menu-login").addEventListener("click", () => {
  closeMobileMenu();
  setAuthMode("signin");
  openAuth();
});
document.getElementById("mobile-menu-signup").addEventListener("click", () => {
  closeMobileMenu();
  setAuthMode("signup");
  openAuth();
});
mobileMenuAccountOpen.addEventListener("click", () => {
  closeMobileMenu();
  openAuth();
});
document.querySelectorAll("[data-close-orders]").forEach((button) => button.addEventListener("click", closeOrders));
ordersRetry.addEventListener("click", loadOrders);
authModeToggle.addEventListener("click", () => {
  setAuthMode(authMode === "signup" ? "signin" : "signup");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!authForm.reportValidity()) return;
  authSubmit.disabled = true;
  setAuthMessage(authMode === "signup" ? "Creating your account…" : "Signing in…");
  try {
    await authPersistenceReady;
    const email = authEmail.value.trim();
    if (authMode === "signup") {
      const credential = await createUserWithEmailAndPassword(auth, email, authPassword.value);
      if (authName.value.trim()) await updateProfile(credential.user, { displayName: authName.value.trim() });
      await sendEmailVerification(credential.user, { url: window.location.origin + window.location.pathname, handleCodeInApp: false });
      authPassword.value = "";
      updateAuthState(credential.user);
      setAuthMessage("Verification link sent. Check your email, then return here and refresh your verification status.", "success");
    } else {
      const credential = await signInWithEmailAndPassword(auth, email, authPassword.value);
      await reload(credential.user);
      updateAuthState(credential.user);
      setAuthMessage(credential.user.emailVerified ? "You’re signed in." : "Please verify your email to access account features.", credential.user.emailVerified ? "success" : "");
    }
    authPassword.value = "";
  } catch (error) {
    const messages = {
      "auth/email-already-in-use": "An account already exists for this email. Sign in instead.",
      "auth/invalid-credential": "The email or password is incorrect.",
      "auth/invalid-email": "Enter a valid email address.",
      "auth/weak-password": "Use a stronger password with at least 6 characters.",
      "auth/too-many-requests": "Too many attempts. Wait a while and try again.",
      "auth/unauthorized-continue-uri": "This website domain is not authorized in Firebase Authentication settings."
    };
    setAuthMessage(messages[error.code] || "We couldn’t complete that request. Please try again.", "error");
  } finally { authSubmit.disabled = false; }
});

document.getElementById("auth-reset").addEventListener("click", async () => {
  const email = authEmail.value.trim();
  if (!email) {
    setAuthMessage("Enter your email address first, then choose Forgot password.", "error");
    authEmail.focus();
    return;
  }
  try {
    await authPersistenceReady;
    await sendPasswordResetEmail(auth, email);
    setAuthMessage("If an account exists for that email, a password reset link has been sent.", "success");
  } catch {
    setAuthMessage("We couldn’t send a reset link. Check the email address and try again.", "error");
  }
});

authResendVerification.addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user || user.emailVerified) return;
  authResendVerification.disabled = true;
  try {
    await sendEmailVerification(user, { url: window.location.origin + window.location.pathname, handleCodeInApp: false });
    setAuthMessage("A new verification link was sent. Check your inbox and spam folder.", "success");
  } catch (error) {
    setAuthMessage(error.code === "auth/too-many-requests" ? "Please wait a little while before requesting another email." : "We couldn’t send the verification link. Please try again.", "error");
  } finally { authResendVerification.disabled = false; }
});

authRefreshVerification.addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user) return;
  authRefreshVerification.disabled = true;
  try {
    await reload(user);
    await user.getIdToken(true);
    updateAuthState(user);
    if (user.emailVerified) { await createAccountProfile(user); setAuthMessage("Email verified. Your account features are ready.", "success"); }
    else setAuthMessage("Your email is not verified yet. Open the link in your email, then refresh again.", "error");
  } catch { setAuthMessage("We couldn’t refresh verification status. Check your connection and try again.", "error"); }
  finally { authRefreshVerification.disabled = false; }
});

async function createAccountProfile(user) {
  if (!user.emailVerified) return;
  const profileRef = doc(db, "users", user.uid);
  const existing = await getDoc(profileRef);
  if (existing.exists()) { renderAccountProfile(user, existing.data()); return; }
  await setDoc(profileRef, { uid: user.uid, displayName: user.displayName || "", email: user.email || "", emailVerified: true, createdAt: serverTimestamp() });
}

authSignOut.addEventListener("click", async () => {
  authSignOut.disabled = true;
  try {
    await signOut(auth);
    // Keep the interface in sync immediately; the single auth listener also
    // receives this same state change and remains the source of truth.
    updateAuthState(null);
    setAuthMessage("You’re signed out.", "success");
  } catch {
    setAuthMessage("We couldn’t sign out. Please try again.", "error");
    authSignOut.disabled = false;
  }
});

authPersistenceReady
  .then(() => onAuthStateChanged(auth, updateAuthState))
  .catch(() => {
    authReady = true;
    authTrigger.disabled = false;
    signupTrigger.disabled = false;
    setAuthMessage("Authentication couldn’t start. Check your connection and reload the page.", "error");
  });

const closeCheckout = () => {
  checkoutModal.classList.remove("open"); checkoutModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("checkout-open");
};
document.querySelectorAll("[data-close-checkout]").forEach((button) => button.addEventListener("click", closeCheckout));

const checkoutSteps = ["checkout-details-step", "checkout-payment-step", "checkout-review-step", "checkout-success-step"];
const showCheckoutStep = (stepId) => checkoutSteps.forEach((id) => { document.getElementById(id).hidden = id !== stepId; });
const updatePaymentConfigUI = () => {
  const qr = document.getElementById("payment-qr");
  qr.src = paymentSettings.qrUrl;
  qr.alt = `FamPay UPI QR code for ${activeOrder?.plan || "StreamNest"}`;
  document.getElementById("upi-id-value").textContent = paymentSettings.upiId;
  document.getElementById("payment-instructions").textContent = "Pay the exact amount shown with FamPay or your UPI app, then confirm your payment with StreamNest on WhatsApp.";
  document.getElementById("download-qr").href = paymentSettings.qrUrl;
};
const readPaymentSettings = async () => {
  try {
    const snapshot = await getDoc(doc(db, "siteSettings", "payment"));
    if (snapshot.exists()) {
      const value = snapshot.data();
      if (typeof value.upiId === "string" && value.upiId.trim()) paymentSettings.upiId = value.upiId.trim();
      if (typeof value.qrUrl === "string" && /^(https:\/\/|\/|assets\/)/i.test(value.qrUrl)) paymentSettings.qrUrl = value.qrUrl;
      if (typeof value.instructions === "string" && value.instructions.trim()) paymentSettings.instructions = value.instructions.trim();
    }
  } catch (error) { console.warn("Unable to load FamPay settings; using the existing site defaults.", error); }
};

document.getElementById("admin-refresh")?.addEventListener("click", refreshAdminPayments);
document.getElementById("admin-save-settings")?.addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const status = document.getElementById("admin-settings-status");
  const newUpiId = document.getElementById("admin-upi-id").value.trim();
  const qrUrl = document.getElementById("admin-qr-url").value.trim();
  const instructions = document.getElementById("admin-payment-instructions").value.trim();
  if (!/^[A-Za-z0-9._-]{2,80}@[A-Za-z0-9.-]{2,80}$/.test(newUpiId)) { status.textContent = "Enter a valid FamPay UPI ID."; return; }
  if (!/^(https:\/\/[^\s]+|\/[^\s]*|assets\/[^\s]+)$/i.test(qrUrl)) { status.textContent = "Use an HTTPS QR image URL or a site path such as assets/payment-qr.png."; return; }
  if (!instructions || instructions.length > 500) { status.textContent = "Add payment instructions (up to 500 characters)."; return; }
  button.disabled = true; status.textContent = "Saving…";
  try {
    const admin = auth.currentUser;
    if (!admin?.emailVerified || adminTools.hidden) throw new Error("Admin session required");
    await setDoc(doc(db, "siteSettings", "payment"), { upiId: newUpiId, qrUrl, instructions, updatedAt: serverTimestamp(), updatedBy: admin.uid });
    paymentSettings = { upiId: newUpiId, qrUrl, instructions };
    status.textContent = "FamPay settings saved.";
  } catch (error) { status.textContent = error.code?.endsWith("permission-denied") ? "Not allowed to change payment settings." : "Could not save settings. Check your connection and Firestore rules."; }
  finally { button.disabled = false; }
});

document.querySelectorAll("[data-plan]").forEach((button) => {
  button.addEventListener("click", () => {
    const card = button.closest(".plan-card");
    const plan = card.querySelector("h3")?.textContent.trim() || button.dataset.plan;
    const selectedDuration = card.querySelector(".plan-duration")?.value || "";
    const priceText = card.querySelector(".offer-price-value")?.textContent || selectedDuration || card.querySelector(".price")?.textContent || "";
    const amount = priceText.replace(/,/g, "").match(/\d+/)?.[0] || "0";
    const duration = selectedDuration.split(" / ")[1] || card.querySelector(".price > span:not(.offer-price)")?.textContent.replace("/", "").trim() || "";
    activeOrder = { plan, amount, duration };
    checkoutPlan.textContent = duration ? `${plan} · ${duration}` : plan;
    checkoutAmount.textContent = `₹${amount}`;
    document.getElementById("checkout-details-status").textContent = "";
    const checkoutEmail = document.getElementById("checkout-customer-email");
    checkoutEmail.value = currentUser?.email || "";
    checkoutEmail.readOnly = Boolean(currentUser?.emailVerified);
    document.getElementById("checkout-customer-name").value = currentUser?.displayName || "";
    document.getElementById("checkout-whatsapp").value = "";
    activePaymentId = null;
    showCheckoutStep("checkout-details-step");
    void readPaymentSettings().then(updatePaymentConfigUI);
    checkoutModal.classList.add("open"); checkoutModal.setAttribute("aria-hidden", "false"); document.body.classList.add("checkout-open");
  });
});

document.getElementById("checkout-details-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = document.getElementById("checkout-customer-name");
  const phone = document.getElementById("checkout-whatsapp");
  const digits = phone.value.replace(/\D/g, "");
  const status = document.getElementById("checkout-details-status");
  if (!form.reportValidity() || name.value.trim().length < 2 || digits.length < 10 || digits.length > 15) { status.textContent = "Enter your full name and a valid WhatsApp number (10–15 digits)."; return; }
  activeOrder.customerName = name.value.trim(); activeOrder.whatsapp = digits;
  activeOrder.email = document.getElementById("checkout-customer-email").value.trim();
  document.getElementById("payment-plan-label").textContent = `${activeOrder.plan}${activeOrder.duration ? ` · ${activeOrder.duration}` : ""}`;
  document.getElementById("payment-amount-label").textContent = `₹${activeOrder.amount}`;
  updatePaymentConfigUI(); showCheckoutStep("checkout-payment-step");
});

document.getElementById("copy-upi")?.addEventListener("click", async (event) => {
  try { await navigator.clipboard.writeText(paymentSettings.upiId); event.currentTarget.textContent = "Copied"; setTimeout(() => { event.currentTarget.textContent = "Copy"; }, 1500); }
  catch { event.currentTarget.textContent = paymentSettings.upiId; }
});

const renderPaymentStatus = (paymentId, data) => {
  activePaymentId = paymentId;
  const values = [
    ["Order ID", paymentId], ["Plan", `${data.plan || "Plan"}${data.duration ? ` · ${data.duration}` : ""}`],
    ["Amount", `₹${data.amount}`], ["Customer", data.customerName || ""], ["Email", data.email || ""],
    ["WhatsApp", data.whatsapp || ""],
    ["Status", data.status === "approved" ? "Payment successful" : data.status === "rejected" ? "Not approved" : "Under verification"]
  ];
  const approved = data.status === "approved";
  const target = document.getElementById(approved ? "checkout-success-details" : "checkout-review-details");
  target.replaceChildren(...values.map(([label, value]) => {
    const row = document.createElement("div"); const dt = document.createElement("dt"); const dd = document.createElement("dd");
    dt.textContent = label; dd.textContent = String(value); row.append(dt, dd); return row;
  }));
  if (approved) showCheckoutStep("checkout-success-step");
  else {
    showCheckoutStep("checkout-review-step");
    document.getElementById("review-status").textContent = data.status === "rejected" ? `This payment was not approved. ${data.rejectionReason || "Contact support if you need help."}` : "We’ll update this order after manual verification.";
  }
};

const refreshPaymentStatus = async () => {
  if (!activePaymentId || !currentUser?.emailVerified) return;
  const button = document.getElementById("refresh-payment-status"); button.disabled = true;
  try {
    await currentUser.reload(); await currentUser.getIdToken(true);
    const snapshot = await getDoc(doc(db, "paymentSubmissions", activePaymentId));
    if (!snapshot.exists() || snapshot.data().uid !== currentUser.uid) throw new Error("Submission unavailable");
    renderPaymentStatus(activePaymentId, snapshot.data());
  } catch { document.getElementById("review-status").textContent = "Could not refresh status. Check your connection and try again."; }
  finally { button.disabled = false; }
};
document.getElementById("refresh-payment-status")?.addEventListener("click", refreshPaymentStatus);

document.getElementById("confirm-whatsapp")?.addEventListener("click", (event) => {
  if (!activeOrder?.customerName) {
    event.preventDefault();
    return;
  }
  event.preventDefault();
  const whatsappWindow = window.open("about:blank", "_blank");
  if (!whatsappWindow) {
    document.getElementById("payment-instructions").textContent = "Allow pop-ups to continue to WhatsApp after submitting your order.";
    return;
  }
  const message = [
    "Hi StreamNest, I’ve completed my UPI payment and would like to confirm it.",
    `Customer name: ${activeOrder.customerName}`,
    `OTT plan: ${activeOrder.plan}`,
    `Subscription duration: ${activeOrder.duration || "Not specified"}`,
    `Total amount: ₹${activeOrder.amount}`,
    "Please confirm receipt of my payment."
  ].join("\n");
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  if (activePaymentId) {
    whatsappWindow.location.href = whatsappUrl;
    return;
  }
  const button = event.currentTarget;
  button.setAttribute("aria-busy", "true");
  button.style.pointerEvents = "none";
  void addDoc(collection(db, "paymentSubmissions"), {
    uid: currentUser?.emailVerified ? currentUser.uid : "",
    customerName: activeOrder.customerName,
    whatsapp: activeOrder.whatsapp,
    email: activeOrder.email || "",
    plan: activeOrder.plan,
    amount: Number(activeOrder.amount),
    currency: "INR",
    duration: activeOrder.duration || "",
    upiId: paymentSettings.upiId,
    status: "pending",
    subscriptionStatus: "pending",
    createdAt: serverTimestamp()
  }).then((submission) => {
    activePaymentId = submission.id;
    whatsappWindow.location.href = whatsappUrl;
  }).catch((error) => {
    console.error("Unable to submit the payment request:", error);
    whatsappWindow.close();
    document.getElementById("payment-instructions").textContent = "We couldn’t submit your payment request. Check your connection and try again.";
  }).finally(() => {
    button.removeAttribute("aria-busy");
    button.style.pointerEvents = "";
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
    closeCheckout();
    closeOrders();
    closeAuth();
    closeMobileMenu();
  }
});

document.querySelectorAll(".faq details").forEach((item) => {
  const summary = item.querySelector("summary");
  const answer = item.querySelector(".faq-answer");
  if (!summary || !answer) return;
  summary.setAttribute("aria-expanded", String(item.open));
  summary.addEventListener("click", (event) => {
    event.preventDefault();
    if (item.dataset.animating) return;
    const opening = !item.open;
    summary.setAttribute("aria-expanded", String(opening));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      item.open = opening;
      return;
    }

    item.dataset.animating = "true";
    const startHeight = opening ? 0 : answer.getBoundingClientRect().height;
    if (opening) item.open = true;
    answer.style.height = `${startHeight}px`;
    const endHeight = opening ? answer.scrollHeight : 0;
    const animation = answer.animate(
      [{ height: `${startHeight}px`, opacity: opening ? 0 : 1 }, { height: `${endHeight}px`, opacity: opening ? 1 : 0 }],
      { duration: 260, easing: "cubic-bezier(.2,.7,.2,1)" }
    );
    animation.onfinish = () => {
      if (!opening) item.open = false;
      answer.style.height = "";
      delete item.dataset.animating;
    };
  });
});

const pricingPlans = {
  "Netflix Premium": [["₹145", "1 MONTH"], ["₹330", "3 MONTHS"], ["₹649", "6 MONTHS"], ["₹1050", "YEARLY"]],
  "Amazon Prime Video": [["₹80", "1 MONTH"], ["₹350", "6 MONTHS"], ["₹549", "YEARLY"]],
  "JioHotstar Premium": [["₹150", "1 MONTH"], ["₹349", "3 MONTHS"], ["₹659", "6 MONTHS"], ["₹1050", "YEARLY"]],
  "Canva Pro": [["₹75", "1 MONTH"], ["₹249", "YEARLY"]],
  "ZEE5 4K": [["₹150", "1 MONTH"], ["₹169", "3 MONTHS"], ["₹269", "6 MONTHS"], ["₹359", "YEARLY"]],
  "SonyLIV Premium": [["₹99", "1 MONTH"], ["₹189", "3 MONTHS"], ["₹359", "6 MONTHS"], ["₹469", "YEARLY"]],
  "Spotify Premium": [["₹159", "3 MONTHS"], ["₹259", "6 MONTHS"], ["₹449", "YEARLY"]],
  "Crunchyroll Premium": [["₹99", "1 MONTH"], ["₹199", "3 MONTHS"], ["₹250", "YEARLY"]]
};
const monthlyOffers = {
  "Netflix Premium": { original: "₹165", discounted: "₹145", savings: "₹20" },
  "Amazon Prime Video": { original: "₹99", discounted: "₹80", savings: "₹19" },
  "JioHotstar Premium": { original: "₹169", discounted: "₹150", savings: "₹19" }
};
const fixedOffers = {
  "WWE 2K26": { original: "₹420", discounted: "₹350", savings: "₹70" },
  "FIFA 25": { original: "₹420", discounted: "₹350", savings: "₹70" }
};
const showOfferPrice = (card, price, offer, suffix = "") => {
  let badge = card.querySelector(".offer-badge");
  if (!badge) {
    badge = document.createElement("span");
    badge.className = "offer-badge";
    badge.textContent = "LIMITED OFFER";
    card.prepend(badge);
  }
  price.innerHTML = `<span class="offer-price"><s>${offer.original}</s><strong class="offer-price-value">${offer.discounted}</strong></span><small class="offer-saving">SAVE ${offer.savings}${suffix}</small>`;
};
const clearOfferPrice = (card, price) => {
  card.querySelector(".offer-badge")?.remove();
  price.classList.remove("offer-active");
};

document.querySelectorAll(".plan-card").forEach((card) => {
  const title = card.querySelector("h3")?.textContent.trim();
  const options = pricingPlans[title];
  const price = card.querySelector(".price");
  const button = card.querySelector("button[data-plan]");
  if (!title || !price || !button) return;
  const staticPrice = Number(price.textContent.replace(/[^0-9]/g, ""));
  const fixedOffer = fixedOffers[title] || (staticPrice === 320
    ? { original: "₹320", discounted: "₹250", savings: "₹70" }
    : null);
  if (fixedOffer) {
    showOfferPrice(card, price, fixedOffer);
    button.dataset.plan = `${title} - ${fixedOffer.discounted}`;
  }

  if (title === "Apple Music") {
    price.innerHTML = "₹530 <span>/ 6 MONTHS</span>";
    button.dataset.plan = "Apple Music - ₹530 / 6 MONTHS (ON YOUR EMAIL)";
    return;
  }
  if (!options) return;

  card.querySelector(".plan-duration")?.remove();
  const select = document.createElement("select");
  select.className = "plan-duration";
  select.id = `duration-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  select.setAttribute("aria-label", `Choose ${title} duration`);
  const yearlyOffer = title === "Crunchyroll Premium";
  options.forEach(([amount, duration]) => {
    const option = new Option(`${duration} — ${amount}`, `${amount} / ${duration}`);
    if (yearlyOffer && duration === "YEARLY") option.selected = true;
    select.add(option);
  });
  price.after(select);
  button.dataset.plan = title;
  button.dataset.durationSelect = select.id;

  const updatePrice = () => {
    const [amount, duration] = select.value.split(" / ");
    const monthlyOffer = monthlyOffers[title];
    if (monthlyOffer && duration === "1 MONTH") {
      showOfferPrice(card, price, monthlyOffer, " · 1 MONTH");
    } else if (yearlyOffer && duration === "YEARLY") {
      showOfferPrice(card, price, { original: "₹320", discounted: "₹250", savings: "₹70" }, " · YEARLY");
    } else {
      clearOfferPrice(card, price);
      price.innerHTML = `${amount} <span>/ ${duration}</span>`;
    }
    button.dataset.plan = title;
    button.dataset.durationSelect = select.id;
  };
  select.addEventListener("change", updatePrice);
  updatePrice();
});

const spotifyPlanCard = [...document.querySelectorAll(".plan-card")].find((card) => card.querySelector("h3")?.textContent.trim() === "Spotify Premium");
if (spotifyPlanCard) {
  spotifyPlanCard.classList.add("out-of-stock");
  const stockBadge = document.createElement("span");
  stockBadge.className = "out-of-stock-badge";
  stockBadge.textContent = "OUT OF STOCK";
  spotifyPlanCard.prepend(stockBadge);
  const spotifyButton = spotifyPlanCard.querySelector("button[data-plan]");
  if (spotifyButton) {
    spotifyButton.disabled = true;
    spotifyButton.textContent = "Currently Unavailable";
    spotifyButton.removeAttribute("data-plan");
    spotifyButton.removeAttribute("data-duration-select");
  }
}

// A public enquiry link lets visitors ask about a plan without signing in.
document.querySelectorAll(".plan-card").forEach((card) => {
  const buyButton = card.querySelector("button[data-plan]");
  if (!buyButton || buyButton.disabled || card.classList.contains("out-of-stock")) return;
  const link = document.createElement("a");
  link.className = "plan-enquiry";
  link.textContent = "Enquire on WhatsApp";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const updateLink = () => {
    const plan = card.querySelector("h3")?.textContent.trim() || "this plan";
    const duration = card.querySelector(".plan-duration")?.value;
    const message = `Hi StreamNest, I’d like to enquire about ${plan}${duration ? ` (${duration})` : ""}. Please share the details.`;
    link.href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  };
  updateLink();
  card.addEventListener("change", updateLink);
  buyButton.insertAdjacentElement("afterend", link);
});

// Keep the card as the single source of pricing, stock and checkout actions.
const preview = document.getElementById("product-preview");
const previewBuy = preview.querySelector(".preview-buy");
const previewSpecs = preview.querySelector(".preview-specs");
const previewEnquiry = preview.querySelector(".plan-enquiry");
let previewCard = null;

function refreshPreview() {
  const price = previewCard.querySelector(".price").cloneNode(true);
  price.removeAttribute("id");
  preview.querySelector(".preview-price").replaceChildren(price);
  const enquiry = previewCard.querySelector(".plan-enquiry");
  previewEnquiry.hidden = !enquiry;
  if (enquiry) previewEnquiry.href = enquiry.href;
  else previewEnquiry.removeAttribute("href");
}

let previewItems = [];
function openPreview(card) {
  if (!preview.open) previewItems = planCards.filter(item => !item.closest("[hidden]"));
  const position = previewItems.indexOf(card) + 1;
  preview.querySelector(".preview-position").textContent = `${position} / ${previewItems.length}`;
  preview.querySelectorAll("[data-step]").forEach(button => { button.disabled = previewItems.length < 2; });
  previewCard = card;
  const buy = card.querySelector("button[data-plan]");
  const artwork = card.querySelector(".service-logo, .combo-logo, .game-bundle-art");
  const category = card.closest(".game-plans") ? "PC games" :
    card.dataset.category === "ai-tools" ? "AI & creative tools" :
    card.dataset.category === "music" ? "Music" :
    card.querySelector(".combo-logo") ? "Combo offers" : "OTT platforms";
  preview.querySelector(".preview-category").textContent = buy ? category : "Out of stock";
  preview.querySelector("#preview-title").textContent = card.querySelector("h3").textContent;
  const art = preview.querySelector(".preview-art");
  art.hidden = !artwork;
  art.replaceChildren();
  if (artwork) {
    const copy = artwork.cloneNode(true);
    copy.style.background = getComputedStyle(artwork).background;
    art.append(copy);
  }
  preview.querySelector(".preview-features").replaceChildren(
    ...Array.from(card.querySelectorAll("ul li"), item => item.cloneNode(true))
  );
  const options = preview.querySelector(".preview-options");
  options.replaceChildren(options.querySelector("legend"));
  const duration = card.querySelector(".plan-duration");
  options.hidden = !duration || !buy;
  if (!options.hidden) {
    for (const option of duration.options) {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "preview-duration";
      radio.value = option.value;
      radio.checked = option.selected;
      const [amount, period] = option.value.split(" / ");
      const cost = document.createElement("strong");
      cost.textContent = amount;
      label.append(radio, period, cost);
      options.append(label);
    }
    options.onchange = event => {
      duration.value = event.target.value;
      duration.dispatchEvent(new Event("change", { bubbles:true }));
      refreshPreview();
    };
  }
  previewBuy.disabled = !buy || buy.disabled;
  previewBuy.textContent = previewBuy.disabled ? "Currently Unavailable" : buy.textContent;
  previewSpecs.hidden = !card.querySelector(".requirements-trigger");
  refreshPreview();
  if (!preview.open) preview.showModal();
  preview.querySelector(".preview-body").scrollTop = 0;
}

preview.querySelectorAll("[data-step]").forEach(button => {
  button.onclick = () => {
    const next = previewItems.indexOf(previewCard) + Number(button.dataset.step);
    openPreview(previewItems[(next + previewItems.length) % previewItems.length]);
  };
});
preview.querySelector(".preview-close").onclick = () => preview.close();
preview.addEventListener("click", event => {
  if (event.target !== preview) return;
  const bounds = preview.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) preview.close();
});
previewBuy.onclick = () => {
  const buy = previewCard.querySelector("button[data-plan]");
  if (!buy || buy.disabled) return;
  preview.close();
  buy.click();
};
previewSpecs.onclick = () => previewCard.querySelector(".requirements-trigger")?.click();

const categoryBar = document.querySelector(".category-bar");
const syncMobileCategoryOffset = () => {
  if (!categoryBar) return;
  if (window.matchMedia("(max-width:700px)").matches) {
    const header = document.querySelector("header");
    const headerHeight = header?.getBoundingClientRect().height || 174;
    categoryBar.style.setProperty("--mobile-category-top", `${Math.ceil(headerHeight + 24)}px`);
  } else {
    categoryBar.style.removeProperty("--mobile-category-top");
  }
};
syncMobileCategoryOffset();
window.addEventListener("resize", syncMobileCategoryOffset, { passive: true });
const categoryButtons = [...(categoryBar?.querySelectorAll(".category-btn") || [])];
// Duplicate the existing buttons for a seamless loop; clones stay decorative to
// assistive technology but remain usable as equivalent category controls.
if (categoryBar && categoryButtons.length) {
  const viewport = categoryBar.querySelector(".category-track");
  const track = categoryBar.querySelector(".category-loop");
  const useNativeMobileScroll = window.matchMedia("(max-width:700px)").matches;
  const originals = [...track.children];
  const appendCloneSet = () => originals.forEach((button) => {
    const clone = button.cloneNode(true);
    clone.dataset.loopClone = "true";
    clone.setAttribute("aria-hidden", "true");
    clone.tabIndex = -1;
    track.append(clone);
  });
  if (!useNativeMobileScroll) appendCloneSet();

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let groupWidth = 0;
  let offset = 0;
  let frame = 0;
  let lastFrame = 0;
  let dragging = false;
  let pointerId = null;
  let startX = 0;
  let startOffset = 0;
  let didDrag = false;
  let suppressClick = false;
  let resumeTimer = 0;
  let pauseReasons = new Set();

  const measure = () => {
    const first = track.children[0];
    const last = track.children[originals.length - 1];
    if (!first || !last) return;
    groupWidth = last.offsetLeft + last.offsetWidth - first.offsetLeft;
    // Keep enough repeated content beyond the viewport at every orientation.
    while (!useNativeMobileScroll && groupWidth && track.scrollWidth < viewport.clientWidth + groupWidth) appendCloneSet();
    offset = groupWidth ? offset % groupWidth : 0;
    track.style.transform = `translate3d(${-offset}px,0,0)`;
  };
  const stop = () => { if (frame) cancelAnimationFrame(frame); frame = 0; lastFrame = 0; };
  const tick = (time) => {
    if (useNativeMobileScroll || document.hidden || reducedMotion.matches || pauseReasons.size || dragging || !groupWidth) { stop(); return; }
    if (lastFrame) {
      const elapsed = time - lastFrame;
      offset += elapsed * 0.022;
    }
    lastFrame = time;
    offset %= groupWidth;
    track.style.transform = `translate3d(${-offset}px,0,0)`;
    frame = requestAnimationFrame(tick);
  };
  const start = () => { if (!useNativeMobileScroll && !frame && !reducedMotion.matches && !document.hidden && !pauseReasons.size && !dragging) frame = requestAnimationFrame(tick); };
  const pause = (reason) => { pauseReasons.add(reason); stop(); categoryBar.classList.add("is-paused"); };
  const resume = (reason) => { pauseReasons.delete(reason); if (!pauseReasons.size) { categoryBar.classList.remove("is-paused"); start(); } };
  const observer = new ResizeObserver(measure);
  observer.observe(categoryBar);
  window.addEventListener("resize", measure, { passive: true });
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  reducedMotion.addEventListener?.("change", () => reducedMotion.matches ? stop() : start());
  categoryBar.addEventListener("pointerdown", (event) => {
    if (useNativeMobileScroll) return;
    if (event.button !== undefined && event.button !== 0) return;
    clearTimeout(resumeTimer);
    pause("interaction");
    dragging = true;
    pointerId = event.pointerId;
    startX = event.clientX;
    startOffset = offset;
    didDrag = false;
  });
  window.addEventListener("pointermove", (event) => {
    if (!dragging || event.pointerId !== pointerId) return;
    const delta = event.clientX - startX;
    if (Math.abs(delta) > 6) didDrag = true;
    if (!didDrag || !groupWidth) return;
    offset = ((startOffset - delta) % groupWidth + groupWidth) % groupWidth;
    track.style.transform = `translate3d(${-offset}px,0,0)`;
  });
  const finishPointer = (event) => {
    if (!dragging || (event && event.pointerId !== pointerId)) return;
    dragging = false;
    pointerId = null;
    if (didDrag) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 350);
    }
    resumeTimer = setTimeout(() => resume("interaction"), 450);
    start();
  };
  window.addEventListener("pointerup", finishPointer);
  window.addEventListener("pointercancel", finishPointer);
  categoryBar.addEventListener("click", (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  measure();
  start();
}
const planCards = [...document.querySelectorAll(".plan-card")];
const planSections = [...document.querySelectorAll(".plans")];
const comboPlans = new Set(["Netflix + Prime", "Netflix + JioHotstar", "Ultimate Combo"]);
const musicPlans = new Set(["Spotify Premium", "Apple Music"]);

planCards.forEach((card) => {
  const section = card.closest(".plans");
  const title = card.querySelector("h3")?.textContent.trim();
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "preview-trigger";
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-label", `Preview ${title}`);
  trigger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg> Preview';
  card.querySelector("ul").after(trigger);
  card.addEventListener("click", event => {
    if (!trigger.contains(event.target) && event.target.closest("button,a,input,select,textarea,label")) return;
    if (!trigger.contains(event.target) && window.getSelection()?.toString()) return;
    trigger.focus({ preventScroll:true });
    openPreview(card);
  });
  card.dataset.category = section?.classList.contains("ai-plans")
    ? "ai-tools"
    : section?.classList.contains("game-plans")
      ? ["AAA Games Bundle", "Spider-Man Games Combo"].includes(title) ? "games combo" : "games"
      : comboPlans.has(title)
        ? "combo"
        : musicPlans.has(title)
          ? "music"
          : title === "Canva Pro" ? "ai-tools" : "ott";
});

const applyCategory = (category) => {
  planCards.forEach((card) => {
    card.hidden = category !== "all" && !card.dataset.category.split(/\s+/).includes(category);
  });
  planSections.forEach((section) => {
    const hasVisibleCards = Boolean(section.querySelector(".plan-card:not([hidden])"));
    section.hidden = category !== "all" && !section.contains(categoryBar) && !hasVisibleCards;
  });
};

const selectCategory = (category, scroll = true) => {
  const current = categoryButtons.find(item => item.dataset.category === category);
  if (!current) return;
  categoryBar.querySelectorAll(".category-btn").forEach((item) => {
    const selected = item.dataset.category === category;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-pressed", String(selected));
  });
  applyCategory(category);
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  const track = categoryBar.querySelector(".category-track");
  if (track && getComputedStyle(track).overflowX === "auto") {
    const distance = current.getBoundingClientRect().left - track.getBoundingClientRect().left;
    track.scrollBy({ left:distance + (current.offsetWidth - track.clientWidth) / 2, behavior });
  }
  if (!scroll) return;
  const destination = category === "ai-tools"
    ? document.querySelector(".ai-plans")
    : category === "games"
      ? document.querySelector(".game-plans")
      : document.querySelector("#plans");
  destination?.scrollIntoView({ behavior, block: "start" });
};
document.querySelectorAll("[data-menu-category], [data-browse]").forEach((control) => {
  control.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const { menuCategory, browse } = control.dataset;
    if (menuCategory) closeMobileMenu();
    // Hero links use their native section anchors after the filter is applied.
    selectCategory(menuCategory || browse, !browse);
  });
});
categoryBar?.addEventListener("click", (event) => {
  const button = event.target.closest(".category-btn");
  if (button) selectCategory(button.dataset.category);
});
const cardMotion = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
if (window.matchMedia("(pointer: fine)").matches) {
  document.querySelectorAll(".plan-card").forEach((card) => {
    let frame = 0;
    card.addEventListener("pointermove", (event) => {
      if (!cardMotion.matches || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        card.style.setProperty("--light-x", `${x * 100}%`);
        card.style.setProperty("--light-y", `${y * 100}%`);
        card.style.transform = `perspective(1100px) translateY(-5px) rotateX(${(0.5 - y) * 4}deg) rotateY(${(x - 0.5) * 4}deg)`;
      });
    });
    card.addEventListener("pointerleave", () => {
      cancelAnimationFrame(frame);
      frame = 0;
      card.style.transform = "";
    });
  });
}

// Reveal each main section gently as it enters the screen.
const revealSections = document.querySelectorAll(".plans, .about, .reviews, .faq, .contact, footer");
const sectionObserver = new IntersectionObserver((entries, observer) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("section-visible");
    observer.unobserve(entry.target);
  });
}, { threshold: 0, rootMargin: "0px 0px 60px" });

revealSections.forEach((section) => {
  section.classList.add("section-reveal");
  sectionObserver.observe(section);
});
const revealHashTarget = () => {
  if (!window.location.hash) return;
  const target = document.querySelector(window.location.hash);
  if (target?.classList.contains("section-reveal")) {
    target.classList.add("section-visible");
    sectionObserver.unobserve(target);
  }
};

revealHashTarget();
window.addEventListener("hashchange", revealHashTarget);

document.querySelector(".contact button")?.addEventListener("click", () => {
  const message = encodeURIComponent("Hi StreeamNest! I need help choosing a plan.");
  window.open(`https://wa.me/${whatsappNumber}?text=${message}`, "_blank", "noopener,noreferrer");
});
