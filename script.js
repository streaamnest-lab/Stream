const whatsappNumber = "918921945009";
const dismissSplash = () => {
  const splash = document.getElementById("splash-screen");
  if (!splash) {
    document.body.classList.remove("splash-active");
    return;
  }
  splash.classList.add("hide");
  document.body.classList.remove("splash-active");
};

// Start the splash timer when the page markup is ready; waiting for every
// image/font to load can otherwise leave scrolling locked indefinitely.
const startSplashTimer = () => window.setTimeout(dismissSplash, 1800);
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startSplashTimer, { once: true });
} else {
  startSplashTimer();
}
// Keep a recovery path for unusual cases where DOMContentLoaded never fires.
window.setTimeout(dismissSplash, 5000);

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

document.addEventListener("keydown", (event) => { if (event.key === "Escape") { closeCheckout(); closeMobileNav(); } });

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

const addPlanFilter = (container, { label, categories, categoryMap, fallback }) => {
  if (!container) return;

  const categoryBar = document.createElement("div");
  categoryBar.className = "category-bar";
  categoryBar.setAttribute("aria-label", `${label} filters`);
  categoryBar.innerHTML = [
    `<button type="button" class="category-btn active" data-category="all">${label}</button>`,
    ...categories.map(({ id, name, target }) => `<button type="button" class="category-btn" data-category="${id}"${target ? ` data-target="${target}"` : ""}>${name}</button>`)
  ].join("");
  container.before(categoryBar);

  const cards = [...container.querySelectorAll(".plan-card")];
  cards.forEach((card) => {
    const title = card.querySelector("h3")?.textContent.trim();
    card.dataset.category = categoryMap[title] || fallback;
  });

  categoryBar.addEventListener("click", (event) => {
    const button = event.target.closest(".category-btn");
    if (!button) return;
    categoryBar.querySelectorAll(".category-btn").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    if (button.dataset.target) {
      document.querySelector(button.dataset.target)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const category = button.dataset.category;
    cards.forEach((card) => {
      card.hidden = category !== "all" && card.dataset.category !== category;
    });
  });
};

const ottCategories = [
  { id: "ott", name: "OTT PLATFORMS" },
  { id: "combo", name: "COMBO OFFERS" },
  { id: "music", name: "MUSIC" },
  { id: "ai-tools", name: "AI TOOLS", target: ".ai-plans" },
  { id: "games", name: "GAMES", target: ".game-plans" }
];
const ottCategoryMap = {
  "Netflix Premium": "ott",
  "Amazon Prime Video": "ott",
  "JioHotstar Premium": "ott",
  "Canva Pro": "ott",
  "ZEE5 Premium": "ott",
  "SonyLIV Premium": "ott",
  "Crunchyroll Premium": "ott",
  "Netflix + Prime": "combo",
  "Netflix + JioHotstar": "combo",
  "Ultimate Combo": "combo",
  "Spotify Premium": "music",
  "Apple Music": "music"
};
addPlanFilter(document.querySelector("#plans > .plan-container"), {
  label: "ALL PLANS",
  categories: ottCategories,
  categoryMap: ottCategoryMap,
  fallback: "ott"
});

addPlanFilter(document.querySelector(".ai-plans .plan-container"), {
  label: "ALL AI TOOLS",
  categories: [
    { id: "assistants", name: "AI ASSISTANTS" },
    { id: "creative", name: "CREATIVE TOOLS" },
    { id: "productivity", name: "PRODUCTIVITY" }
  ],
  categoryMap: {
    "Claude Pro": "assistants",
    "GPT Plus": "assistants",
    "Grok Plus": "assistants",
    "Gemini": "assistants",
    "Canva Pro": "creative",
    "Lovable Pro Lite": "creative",
    "Picsart": "creative",
    "ElevenLabs": "creative",
    "Alight Motion": "creative",
    "Grammarly": "productivity",
    "Duolingo Super Plan": "productivity"
  },
  fallback: "assistants"
});

addPlanFilter(document.querySelector(".game-plans .plan-container"), {
  label: "ALL GAMES",
  categories: [
    { id: "adventure", name: "ACTION & ADVENTURE" },
    { id: "open-world", name: "OPEN WORLD" },
    { id: "sports", name: "SPORTS" }
  ],
  categoryMap: {
    "GTA 5": "open-world",
    "Spider-Man 2": "adventure",
    "God of War Ragnarök": "adventure",
    "Red Dead Redemption 2": "open-world",
    "Days Gone": "adventure",
    "WWE 2K26": "sports",
    "Hogwarts Legacy": "adventure",
    "FIFA 25": "sports"
  },
  fallback: "adventure"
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

const mobileNavToggle = document.querySelector(".mobile-nav-toggle");
const primaryNav = document.getElementById("primary-nav");
const closeMobileNav = () => {
  primaryNav?.classList.remove("is-open");
  mobileNavToggle?.setAttribute("aria-expanded", "false");
};
mobileNavToggle?.addEventListener("click", () => {
  const isOpen = mobileNavToggle.getAttribute("aria-expanded") === "true";
  mobileNavToggle.setAttribute("aria-expanded", String(!isOpen));
  primaryNav?.classList.toggle("is-open", !isOpen);
});
primaryNav?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", closeMobileNav);
});
document.querySelector(".contact button")?.addEventListener("click", () => {
  const message = encodeURIComponent("Hi StreamNest! I need help choosing a plan.");
  window.open(`https://wa.me/${whatsappNumber}?text=${message}`, "_blank", "noopener,noreferrer");
});