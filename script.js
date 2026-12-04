import {
  addDoc,
  auth,
  authPersistenceReady,
  collection,
  createUserWithEmailAndPassword,
  db,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  serverTimestamp,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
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
    authAccountView.hidden = false;
    loadAccountDetails(user);
  } else {
    authFormView.hidden = false;
    authAccountView.hidden = true;
    setAuthMode("signin");
  }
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
authModeToggle.addEventListener("click", () => setAuthMode(authMode === "signup" ? "signin" : "signup"));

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
      await updateProfile(credential.user, { displayName: authName.value.trim() });
      await sendEmailVerification(credential.user);
      updateAuthState(credential.user);
      setAuthMessage("Account created. Check your email and verify it before ordering.", "success");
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
    setAuthMessage(messages[error.code] || "We couldn’t complete that request. Please try again.", "error");
  } finally {
    authSubmit.disabled = false;
  }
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

document.getElementById("auth-resend-verification").addEventListener("click", async () => {
  if (!auth.currentUser) return;
  try {
    await sendEmailVerification(auth.currentUser);
    setAuthMessage("Verification email sent. Check your inbox.", "success");
  } catch {
    setAuthMessage("We couldn’t send a verification email. Please wait a moment and try again.", "error");
  }
});

document.getElementById("auth-refresh-verification").addEventListener("click", async () => {
  if (!auth.currentUser) return;
  try {
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    updateAuthState(auth.currentUser);
    setAuthMessage(auth.currentUser.emailVerified ? "Email verified. You can place an order." : "We haven’t received verification yet. Open the email link, then try again.", auth.currentUser.emailVerified ? "success" : "");
  } catch {
    setAuthMessage("We couldn’t refresh your account status. Try again.", "error");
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
    closeAuth();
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
