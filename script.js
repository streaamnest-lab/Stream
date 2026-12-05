import {
  addDoc,
  auth,
  authPersistenceReady,
  collection,
  db,
  doc,
  functions,
  getDocs,
  getDoc,
  limit,
  orderBy,
  httpsCallable,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithCustomToken,
  serverTimestamp,
  signInWithEmailAndPassword,
  signOut
} from "./firebase.js";

const whatsappNumber = "918921945009";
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

const upiId = "nazin@fam";
const checkoutModal = document.getElementById("checkout-modal");
const checkoutPlan = document.getElementById("checkout-plan");
const checkoutAmount = document.getElementById("checkout-amount");
const paymentQr = document.getElementById("payment-qr");
let activeOrder = null;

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
let currentUser = null;
let authReady = false;
let authMode = "signin";
let pendingSignup = null;
let resendTimer = null;
let resendSeconds = 0;
const requestEmailOtp = httpsCallable(functions, "requestEmailOtp");
const verifyEmailOtp = httpsCallable(functions, "verifyEmailOtp");
const authOtpView = document.getElementById("auth-otp-view");
const authOtpForm = document.getElementById("auth-otp-form");
const authOtpCode = document.getElementById("auth-otp-code");
const authOtpEmail = document.getElementById("auth-otp-email");
const authOtpSubmit = document.getElementById("auth-otp-submit");
const authOtpResend = document.getElementById("auth-otp-resend");
const authOtpCancel = document.getElementById("auth-otp-cancel");
const authExistingOtpForm = document.getElementById("auth-existing-otp-form");
const authExistingOtpCode = document.getElementById("auth-existing-otp-code");
const authExistingOtpSubmit = document.getElementById("auth-existing-otp-submit");
const authResendVerification = document.getElementById("auth-resend-verification");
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
    .then(() => {
      if (currentUser?.uid !== user.uid) return;
      renderAccountDetails(user);
      authVerification.hidden = user.emailVerified;
      accountDetailStatus.textContent = "Active";
      accountDetailStatus.dataset.state = "success";
      return getDoc(doc(db, "users", user.uid)).then((snapshot) => {
        if (snapshot.exists()) renderAccountProfile(user, snapshot.data());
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
  authOtpView.hidden = true;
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
    authOtpView.hidden = true;
    authAccountView.hidden = false;
  } else if (pendingSignup) {
    authFormView.hidden = true;
    authOtpView.hidden = false;
    authAccountView.hidden = true;
    authOtpEmail.textContent = pendingSignup.email;
  } else {
    authFormView.hidden = false;
    authOtpView.hidden = true;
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
  currentUser = user;
  authReady = true;
  authTrigger.disabled = false;
  signupTrigger.disabled = false;
  authTrigger.textContent = user ? "Account" : "Login";
  signupTrigger.hidden = Boolean(user);
  if (user) {
    document.getElementById("auth-account-email").textContent = user.email || "Signed in";
    authVerification.hidden = user.emailVerified;
    authFormView.hidden = true;
    authOtpView.hidden = true;
    authAccountView.hidden = false;
    loadAccountDetails(user);
  } else {
    authFormView.hidden = false;
    authOtpView.hidden = true;
    authAccountView.hidden = true;
    setAuthMode("signin");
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
    status.textContent = typeof order.status === "string" && order.status
      ? order.status.replace(/[_-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
      : "Status unavailable";
    footer.append(status);
    if (typeof order.duration === "string" && order.duration.trim()) {
      const duration = document.createElement("span");
      duration.textContent = order.duration;
      footer.append(duration);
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
    const ordersQuery = query(
      collection(db, "users", user.uid, "orders"),
      orderBy("createdAt", "desc"),
      limit(30)
    );
    const result = await getDocs(ordersQuery);
    if (currentUser?.uid !== user.uid) return;
    renderOrders(result.docs);
  } catch {
    if (currentUser?.uid !== user.uid) return;
    renderOrderState("We couldn’t load your orders. Check your connection and try again.", "orders-error");
    ordersRetry.hidden = false;
  }
};

const openOrders = () => {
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
  if (authMode === "signup") {
    pendingSignup = null;
    authPassword.value = "";
    if (resendTimer) clearInterval(resendTimer);
    resendTimer = null;
  }
  setAuthMode(authMode === "signup" ? "signin" : "signup");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!authForm.reportValidity()) return;
  authSubmit.disabled = true;
  setAuthMessage(authMode === "signup" ? "Sending your verification code…" : "Signing in…");
  try {
    await authPersistenceReady;
    const email = authEmail.value.trim();
    if (authMode === "signup") {
      pendingSignup = { email, name: authName.value.trim(), password: authPassword.value };
      await requestEmailOtp({ flow: "signup", email: pendingSignup.email, name: pendingSignup.name });
      authOtpEmail.textContent = pendingSignup.email;
      authFormView.hidden = true;
      authOtpView.hidden = false;
      authOtpCode.value = "";
      authPassword.value = "";
      startOtpResendCooldown(authOtpResend);
      setAuthMessage("A verification code was sent. Check your inbox and spam folder.", "success");
      authOtpCode.focus();
    } else {
      const credential = await signInWithEmailAndPassword(auth, email, authPassword.value);
      updateAuthState(credential.user);
      setAuthMessage(credential.user.emailVerified ? "You’re signed in." : "Please verify your email before ordering.", credential.user.emailVerified ? "success" : "");
    }
    authPassword.value = "";
  } catch (error) {
    const messages = {
      "auth/email-already-in-use": "An account already exists for this email. Sign in instead.",
      "auth/invalid-credential": "The email or password is incorrect.",
      "auth/invalid-email": "Enter a valid email address.",
      "auth/weak-password": "Use a stronger password with at least 6 characters.",
      "auth/too-many-requests": "Too many attempts. Wait a while and try again."
    };
    const callableMessages = {
      "functions/already-exists": "An account already exists for this email. Sign in instead.",
      "functions/resource-exhausted": error.message,
      "functions/invalid-argument": error.message,
      "functions/failed-precondition": error.message,
      "functions/unavailable": error.message
    };
    if (authMode === "signup") pendingSignup = null;
    setAuthMessage(callableMessages[error.code] || messages[error.code] || "We couldn’t complete that request. Please try again.", "error");
  } finally {
    authSubmit.disabled = false;
  }
});

function startOtpResendCooldown(button) {
  if (resendTimer) clearInterval(resendTimer);
  resendSeconds = 60;
  button.disabled = true;
  const update = () => {
    button.textContent = resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : "Resend code";
    if (resendSeconds <= 0) {
      clearInterval(resendTimer);
      resendTimer = null;
      button.disabled = false;
      return;
    }
    resendSeconds -= 1;
  };
  update();
  resendTimer = setInterval(update, 1000);
}

authOtpForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!pendingSignup || !authOtpForm.reportValidity()) return;
  authOtpSubmit.disabled = true;
  setAuthMessage("Checking your code…");
  try {
    const result = await verifyEmailOtp({
      flow: "signup", email: pendingSignup.email, password: pendingSignup.password, otp: authOtpCode.value.trim()
    });
    await authPersistenceReady;
    const credential = await signInWithCustomToken(auth, result.data.customToken);
    pendingSignup = null;
    authOtpCode.value = "";
    updateAuthState(credential.user);
    setAuthMessage("Email verified and account created. You’re signed in.", "success");
  } catch (error) {
    const messages = {
      "functions/invalid-argument": error.message,
      "functions/failed-precondition": error.message,
      "functions/already-exists": "An account already exists for this email. Sign in instead."
    };
    setAuthMessage(messages[error.code] || "We couldn’t verify that code. Please try again.", "error");
  } finally {
    authOtpSubmit.disabled = false;
  }
});

authOtpResend.addEventListener("click", async () => {
  if (!pendingSignup || authOtpResend.disabled) return;
  authOtpResend.disabled = true;
  try {
    await requestEmailOtp({ flow: "signup", email: pendingSignup.email, name: pendingSignup.name });
    startOtpResendCooldown(authOtpResend);
    setAuthMessage("A new code was sent to your email.", "success");
  } catch (error) {
    authOtpResend.disabled = false;
    setAuthMessage(error.code === "functions/resource-exhausted" ? error.message : "We couldn’t send another code yet. Please try again shortly.", "error");
  }
});

authOtpCancel.addEventListener("click", () => {
  pendingSignup = null;
  authOtpCode.value = "";
  authPassword.value = "";
  if (resendTimer) clearInterval(resendTimer);
  resendTimer = null;
  setAuthMode("signup");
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
  if (!auth.currentUser) return;
  authResendVerification.disabled = true;
  try {
    await requestEmailOtp({ flow: "existing" });
    authExistingOtpForm.hidden = false;
    startOtpResendCooldown(authResendVerification);
    authExistingOtpCode.focus();
    setAuthMessage("A verification code was sent. Check your inbox and spam folder.", "success");
  } catch (error) {
    authResendVerification.disabled = false;
    setAuthMessage(error.code === "functions/resource-exhausted" || error.code === "functions/failed-precondition" ? error.message : "We couldn’t send a verification code. Please try again later.", "error");
  }
});

authExistingOtpForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!authExistingOtpForm.reportValidity()) return;
  authExistingOtpSubmit.disabled = true;
  if (!auth.currentUser) {
    authExistingOtpSubmit.disabled = false;
    return;
  }
  try {
    await verifyEmailOtp({ flow: "existing", otp: authExistingOtpCode.value.trim() });
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    updateAuthState(auth.currentUser);
    authExistingOtpCode.value = "";
    authExistingOtpForm.hidden = true;
    setAuthMessage("Email verified. You can place an order.", "success");
  } catch (error) {
    setAuthMessage(error.code === "functions/failed-precondition" ? error.message : "We couldn’t verify that code. Please try again.", "error");
  } finally {
    authExistingOtpSubmit.disabled = false;
  }
});

document.getElementById("auth-signout").addEventListener("click", async () => {
  try {
    await signOut(auth);
    setAuthMessage("You’re signed out.", "success");
  } catch {
    setAuthMessage("We couldn’t sign out. Please try again.", "error");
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
  checkoutModal?.classList.remove("open");
  checkoutModal?.setAttribute("aria-hidden", "true");
  document.body.classList.remove("checkout-open");
};

document.querySelectorAll("[data-close-checkout]").forEach((button) => {
  button.addEventListener("click", closeCheckout);
});

document.querySelectorAll("[data-plan]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!authReady) {
      openAuth("Checking your sign-in status. Try again in a moment.");
      return;
    }
    if (!currentUser) {
      openAuth("Sign in and verify your email to place an order.");
      return;
    }
    if (!currentUser.emailVerified) {
      openAuth("Verify your email before placing an order.");
      return;
    }
    const card = button.closest(".plan-card");
    const plan = card.querySelector("h3")?.textContent.trim() || button.dataset.plan;
    const selectedDuration = card.querySelector(".plan-duration")?.value || "";
    const priceText = selectedDuration || card.querySelector(".price")?.textContent || "";
    const amount = priceText.replace(/,/g, "").match(/\d+/)?.[0] || "0";
    const duration = selectedDuration.split(" / ")[1] || card.querySelector(".price span")?.textContent.replace("/", "").trim() || "";
    activeOrder = { plan, amount, duration };
    checkoutPlan.textContent = duration ? `${plan} · ${duration}` : plan;
    checkoutAmount.textContent = `₹${amount}`;
    document.getElementById("order-save-status").textContent = "";
    paymentQr.src = "assets/payment-qr.png";
    paymentQr.alt = `UPI QR code for ${plan}, ₹${amount}`;
    checkoutModal.classList.add("open");
    checkoutModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("checkout-open");
  });
});

document.getElementById("copy-upi")?.addEventListener("click", async (event) => {
  try {
    await navigator.clipboard.writeText(upiId);
    event.currentTarget.textContent = "Copied";
    setTimeout(() => { event.currentTarget.textContent = "Copy"; }, 1500);
  } catch {
    event.currentTarget.textContent = upiId;
  }
});

document.getElementById("payment-confirm")?.addEventListener("click", async (event) => {
  if (!activeOrder || !currentUser?.emailVerified) return;
  const duration = activeOrder.duration ? ` (${activeOrder.duration})` : "";
  const message = encodeURIComponent(
    `Hi StreeamNest!\n\nI have paid for: ${activeOrder.plan}${duration}\nAmount: ₹${activeOrder.amount}\nUPI ID: ${upiId}\n\nI will attach my payment screenshot here. Please confirm my order.`
  );
  const confirmButton = event.currentTarget;
  const status = document.getElementById("order-save-status");
  const whatsappWindow = window.open("about:blank", "_blank");
  if (whatsappWindow) whatsappWindow.opener = null;
  confirmButton.disabled = true;
  status.textContent = "Saving your order…";
  try {
    await addDoc(collection(db, "users", currentUser.uid, "orders"), {
      plan: activeOrder.plan,
      amount: Number(activeOrder.amount),
      currency: "INR",
      duration: activeOrder.duration,
      status: "submitted",
      createdAt: serverTimestamp()
    });
    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${message}`;
    if (whatsappWindow) {
      whatsappWindow.location.replace(whatsappUrl);
    } else {
      window.location.assign(whatsappUrl);
    }
    closeCheckout();
  } catch {
    whatsappWindow?.close();
    status.textContent = "We couldn’t save your order. Check your connection and try again.";
  } finally {
    confirmButton.disabled = false;
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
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
  "Netflix Premium": [["₹165", "1 MONTH"], ["₹330", "3 MONTHS"], ["₹649", "6 MONTHS"], ["₹1050", "YEARLY"]],
  "Amazon Prime Video": [["₹99", "1 MONTH"], ["₹350", "6 MONTHS"], ["₹549", "YEARLY"]],
  "JioHotstar Premium": [["₹169", "1 MONTH"], ["₹349", "3 MONTHS"], ["₹659", "6 MONTHS"], ["₹1050", "YEARLY"]],
  "Canva Pro": [["₹75", "1 MONTH"], ["₹249", "YEARLY"]],
  "ZEE5 Premium": [["₹75", "1 MONTH"], ["₹169", "3 MONTHS"], ["₹269", "6 MONTHS"], ["₹359", "YEARLY"]],
  "SonyLIV Premium": [["₹99", "1 MONTH"], ["₹189", "3 MONTHS"], ["₹359", "6 MONTHS"], ["₹469", "YEARLY"]],
  "Spotify Premium": [["₹159", "3 MONTHS"], ["₹259", "6 MONTHS"], ["₹449", "YEARLY"]],
  "Crunchyroll Premium": [["₹99", "1 MONTH"], ["₹199", "3 MONTHS"], ["₹320", "YEARLY"]]
};

document.querySelectorAll(".plan-card").forEach((card) => {
  const title = card.querySelector("h3")?.textContent.trim();
  const options = pricingPlans[title];
  const price = card.querySelector(".price");
  const button = card.querySelector("button[data-plan]");
  if (!title || !price || !button) return;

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
  options.forEach(([amount, duration]) => {
    const option = new Option(`${duration} — ${amount}`, `${amount} / ${duration}`);
    select.add(option);
  });
  price.after(select);
  button.dataset.plan = title;
  button.dataset.durationSelect = select.id;

  const updatePrice = () => {
    const [amount, duration] = select.value.split(" / ");
    price.innerHTML = `${amount} <span>/ ${duration}</span>`;
  };
  select.addEventListener("change", updatePrice);
  updatePrice();
});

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
  const originals = [...track.children];
  const appendCloneSet = () => originals.forEach((button) => {
    const clone = button.cloneNode(true);
    clone.dataset.loopClone = "true";
    clone.setAttribute("aria-hidden", "true");
    clone.tabIndex = -1;
    track.append(clone);
  });
  appendCloneSet();

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const monkey = categoryBar.querySelector(".category-monkey");
  let groupWidth = 0;
  let offset = 0;
  let monkeyOffset = 0;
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
    while (groupWidth && track.scrollWidth < viewport.clientWidth + groupWidth) appendCloneSet();
    offset = groupWidth ? offset % groupWidth : 0;
    track.style.transform = `translate3d(${-offset}px,0,0)`;
  };
  const stop = () => { if (frame) cancelAnimationFrame(frame); frame = 0; lastFrame = 0; };
  const tick = (time) => {
    if (document.hidden || reducedMotion.matches || pauseReasons.size || dragging || !groupWidth) { stop(); return; }
    if (lastFrame) {
      const elapsed = time - lastFrame;
      offset += elapsed * 0.022;
      monkeyOffset += elapsed * 0.035;
    }
    lastFrame = time;
    offset %= groupWidth;
    track.style.transform = `translate3d(${-offset}px,0,0)`;
    if (monkey) monkey.style.transform = `translate3d(${monkeyOffset % Math.max(1, categoryBar.clientWidth - 24)}px,0,0)`;
    frame = requestAnimationFrame(tick);
  };
  const start = () => { if (!frame && !reducedMotion.matches && !document.hidden && !pauseReasons.size && !dragging) frame = requestAnimationFrame(tick); };
  const pause = (reason) => { pauseReasons.add(reason); stop(); categoryBar.classList.add("is-paused"); };
  const resume = (reason) => { pauseReasons.delete(reason); if (!pauseReasons.size) { categoryBar.classList.remove("is-paused"); start(); } };
  const observer = new ResizeObserver(measure);
  observer.observe(categoryBar);
  window.addEventListener("resize", measure, { passive: true });
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  reducedMotion.addEventListener?.("change", () => reducedMotion.matches ? stop() : start());
  categoryBar.addEventListener("pointerdown", (event) => {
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
  card.dataset.category = section?.classList.contains("ai-plans")
    ? "ai-tools"
    : section?.classList.contains("game-plans")
      ? "games"
      : comboPlans.has(title)
        ? "combo"
        : musicPlans.has(title)
          ? "music"
          : title === "Canva Pro" ? "ai-tools" : "ott";
});

const applyCategory = (category) => {
  planCards.forEach((card) => {
    card.hidden = category !== "all" && card.dataset.category !== category;
  });
  planSections.forEach((section) => {
    const hasVisibleCards = Boolean(section.querySelector(".plan-card:not([hidden])"));
    section.hidden = category !== "all" && !section.contains(categoryBar) && !hasVisibleCards;
  });
};

categoryBar?.addEventListener("click", (event) => {
  const button = event.target.closest(".category-btn");
  if (!button) return;
  categoryBar.querySelectorAll(".category-btn").forEach((item) => {
    const selected = item.dataset.category === button.dataset.category;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-pressed", String(selected));
  });
  applyCategory(button.dataset.category);
  const destination = button.dataset.category === "ai-tools"
    ? document.querySelector(".ai-plans")
    : button.dataset.category === "games"
      ? document.querySelector(".game-plans")
      : document.querySelector("#plans");
  destination?.scrollIntoView({ behavior: "smooth", block: "start" });
});
if (window.matchMedia("(pointer: fine)").matches) {
  document.querySelectorAll(".plan-card").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) translateY(-10px) scale(1.012) rotateX(${-y * 7}deg) rotateY(${x * 7}deg)`;
    });
    card.addEventListener("pointerleave", () => {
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
}, { threshold: 0.12 });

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
