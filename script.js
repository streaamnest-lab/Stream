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
    const card = button.closest(".plan-card");
    const plan = card.querySelector("h3")?.textContent.trim() || button.dataset.plan;
    const selectedDuration = card.querySelector(".plan-duration")?.value || "";
    const priceText = selectedDuration || card.querySelector(".price")?.textContent || "";
    const amount = priceText.match(/\d+/)?.[0] || "0";
    const duration = selectedDuration.split(" / ")[1] || card.querySelector(".price span")?.textContent.replace("/", "").trim() || "";
    activeOrder = { plan, amount, duration };
    checkoutPlan.textContent = duration ? `${plan} · ${duration}` : plan;
    checkoutAmount.textContent = `₹${amount}`;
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

document.getElementById("payment-confirm")?.addEventListener("click", () => {
  if (!activeOrder) return;
  const duration = activeOrder.duration ? ` (${activeOrder.duration})` : "";
  const message = encodeURIComponent(
    `Hi StreamNest!\n\nI have paid for: ${activeOrder.plan}${duration}\nAmount: ₹${activeOrder.amount}\nUPI ID: ${upiId}\n\nI will attach my payment screenshot here. Please confirm my order.`
  );
  window.open(`https://wa.me/${whatsappNumber}?text=${message}`, "_blank", "noopener,noreferrer");
  closeCheckout();
});

document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeCheckout(); });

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
  "Netflix Premium": [["₹199", "1 MONTH"], ["₹330", "3 MONTHS"], ["₹649", "6 MONTHS"], ["₹1050", "YEARLY"]],
  "Amazon Prime Video": [["₹120", "1 MONTH"], ["₹350", "6 MONTHS"], ["₹549", "YEARLY"]],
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
const categoryTrack = categoryBar?.querySelector(".category-track");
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
if (categoryTrack) {
  const originalButtons = [...categoryTrack.querySelectorAll(".category-btn")];
  const marquee = document.createElement("div");
  marquee.className = "category-marquee";
  const firstGroup = document.createElement("div");
  firstGroup.className = "category-group";
  firstGroup.append(...originalButtons);
  marquee.append(firstGroup);
  for (let copy = 0; copy < 2; copy += 1) {
    const clone = firstGroup.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    clone.querySelectorAll(".category-btn").forEach((button) => button.setAttribute("tabindex", "-1"));
    marquee.append(clone);
  }
  categoryTrack.replaceChildren(marquee);
}
let mobileTickerFrame = 0;
let mobileTickerResumeTimer = 0;
const stopMobileTicker = () => {
  window.cancelAnimationFrame(mobileTickerFrame);
  mobileTickerFrame = 0;
};
const startMobileTicker = () => {
  stopMobileTicker();
  if (!categoryTrack || !categoryTrack.firstElementChild || !window.matchMedia("(max-width:700px)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return;
  const marquee = categoryTrack.firstElementChild;
  const firstGroup = marquee.firstElementChild;
  const tick = () => {
    if (categoryTrack.scrollLeft >= firstGroup.offsetWidth) categoryTrack.scrollLeft -= firstGroup.offsetWidth;
    categoryTrack.scrollLeft += 0.45;
    mobileTickerFrame = window.requestAnimationFrame(tick);
  };
  mobileTickerFrame = window.requestAnimationFrame(tick);
};
const resumeMobileTickerSoon = () => {
  window.clearTimeout(mobileTickerResumeTimer);
  mobileTickerResumeTimer = window.setTimeout(startMobileTicker, 1800);
};
categoryTrack?.addEventListener("pointerdown", stopMobileTicker);
categoryTrack?.addEventListener("pointerup", resumeMobileTickerSoon);
categoryTrack?.addEventListener("touchstart", stopMobileTicker, { passive: true, capture: true });
categoryTrack?.addEventListener("touchmove", stopMobileTicker, { passive: true, capture: true });
categoryTrack?.addEventListener("touchend", resumeMobileTickerSoon, { passive: true });
categoryTrack?.addEventListener("touchcancel", resumeMobileTickerSoon, { passive: true });
startMobileTicker();
window.addEventListener("resize", startMobileTicker, { passive: true });
document.addEventListener("visibilitychange", () => document.hidden ? stopMobileTicker() : startMobileTicker());
const categoryButtons = [...(categoryBar?.querySelectorAll(".category-btn") || [])];
const categoryMonkey = document.getElementById("category-monkey");
const categoryMonkeyTrack = categoryBar?.querySelector(".category-monkey-track");
let monkeyFollowTimer = 0;
let monkeyMomentTimer = 0;
const placeCategoryMonkey = () => {
  if (!categoryBar || !categoryMonkey || !categoryMonkeyTrack || !categoryButtons.length) return;
  const trackRect = categoryMonkeyTrack.getBoundingClientRect();
  const activeCategory = categoryButtons.find((button) => button.getAttribute("aria-pressed") === "true")?.dataset.category || "all";
  const candidates = categoryButtons.filter((button) => button.dataset.category === activeCategory);
  const visible = candidates.filter((button) => {
    const rect = button.getBoundingClientRect();
    return rect.right > trackRect.left && rect.left < trackRect.right;
  });
  const pool = visible.length ? visible : candidates;
  if (!pool.length) return;
  const center = (trackRect.left + trackRect.right) / 2;
  const target = pool.reduce((best, button) => {
    const rect = button.getBoundingClientRect();
    return Math.abs(rect.left + rect.width / 2 - center) < Math.abs(best.getBoundingClientRect().left + best.getBoundingClientRect().width / 2 - center) ? button : best;
  });
  const rect = target.getBoundingClientRect();
  const x = rect.left + rect.width / 2 - trackRect.left - categoryMonkey.offsetWidth / 2;
  categoryMonkey.style.setProperty("--monkey-x", `${Math.max(0, Math.min(trackRect.width - categoryMonkey.offsetWidth, x))}px`);
};
const stopMonkeyFollowing = () => {
  window.clearInterval(monkeyFollowTimer);
  monkeyFollowTimer = 0;
};
const startMonkeyFollowing = () => {
  stopMonkeyFollowing();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden || categoryBar?.classList.contains("is-paused")) return;
  monkeyFollowTimer = window.setInterval(placeCategoryMonkey, 50);
};
const showMonkeyMoment = (type) => {
  if (!categoryMonkey || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  categoryMonkey.classList.remove("blink", "wave");
  void categoryMonkey.offsetWidth;
  categoryMonkey.classList.add(type);
  window.setTimeout(() => categoryMonkey.classList.remove(type), type === "blink" ? 220 : 1250);
};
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
    section.hidden = category !== "all" && !section.querySelector(".plan-card:not([hidden])");
  });
};

categoryBar?.addEventListener("click", (event) => {
  const button = event.target.closest(".category-btn");
  if (!button) return;
  categoryButtons.forEach((item) => {
    const selected = item.dataset.category === button.dataset.category;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-pressed", String(selected));
  });
  placeCategoryMonkey();
  categoryMonkey?.classList.remove("jump");
  if (categoryMonkey && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    void categoryMonkey.offsetWidth;
    categoryMonkey.classList.add("jump");
    window.setTimeout(() => categoryMonkey.classList.remove("jump"), 460);
  }
  if (!window.matchMedia("(max-width:700px)").matches) categoryBar.classList.add("is-paused");
  applyCategory(button.dataset.category);
  const destination = button.dataset.category === "ai-tools"
    ? document.querySelector(".ai-plans")
    : button.dataset.category === "games"
      ? document.querySelector(".game-plans")
      : document.querySelector("#plans");
  destination?.scrollIntoView({ behavior: "smooth", block: "start" });
});
categoryBar?.addEventListener("pointerenter", stopMonkeyFollowing);
categoryBar?.addEventListener("pointerleave", () => { placeCategoryMonkey(); startMonkeyFollowing(); });
categoryBar?.addEventListener("focusin", stopMonkeyFollowing);
categoryBar?.addEventListener("focusout", () => { placeCategoryMonkey(); startMonkeyFollowing(); });
categoryBar?.addEventListener("scroll", placeCategoryMonkey, { passive: true });
window.addEventListener("resize", placeCategoryMonkey, { passive: true });
document.addEventListener("visibilitychange", () => document.hidden ? stopMonkeyFollowing() : startMonkeyFollowing());
placeCategoryMonkey();
window.setTimeout(placeCategoryMonkey, 250);
startMonkeyFollowing();
const scheduleMonkeyMoment = () => {
  window.clearTimeout(monkeyMomentTimer);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  monkeyMomentTimer = window.setTimeout(() => {
    if (!document.hidden && !categoryBar?.matches(":hover, :focus-within")) showMonkeyMoment(Math.random() < .65 ? "blink" : "wave");
    scheduleMonkeyMoment();
  }, 5200 + Math.random() * 4800);
};
scheduleMonkeyMoment();
window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (event) => event.matches ? stopMonkeyFollowing() : startMonkeyFollowing());
categoryBar?.addEventListener("touchstart", () => categoryBar.classList.add("touch-paused"), { passive: true });
categoryBar?.addEventListener("touchend", () => {
  window.setTimeout(() => categoryBar.classList.remove("touch-paused"), 1200);
}, { passive: true });
categoryBar?.addEventListener("touchcancel", () => categoryBar.classList.remove("touch-paused"), { passive: true });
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
  const message = encodeURIComponent("Hi StreamNest! I need help choosing a plan.");
  window.open(`https://wa.me/${whatsappNumber}?text=${message}`, "_blank", "noopener,noreferrer");
});
