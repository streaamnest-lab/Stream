(() => {
  // Values from the linked Steam PC listings. Missing fields are not inferred.
  const specs = {
    "God of War Ragnarök": {
      source: "https://store.steampowered.com/app/2322010/",
      minimum: ["Windows 10 20H1", "Intel i5-4670K / AMD Ryzen 3 1200", "8 GB", "GTX 1060 6 GB / RX 5500 XT 8 GB / Intel Arc A750", "12", "190 GB"],
      recommended: ["Windows 10 20H1", "Intel i5-8600 / AMD Ryzen 5 3600", "16 GB", "RTX 2060 Super / RX 5700 / Intel Arc A770", "12", "190 GB"]
    },
    "Days Gone": {
      source: "https://store.steampowered.com/app/1259420/",
      minimum: ["Windows 10 64-bit", "Intel Core i5-2500K / AMD FX 6300", "8 GB", "GTX 780 3 GB / Radeon R9 290 4 GB", "11", "70 GB"],
      recommended: ["Windows 10 64-bit", "Intel Core i7-4770K / Ryzen 5 1500X", "16 GB", "GTX 1060 6 GB / RX 580 8 GB", "11", "70 GB"]
    },
    "Spider-Man 2": {
      source: "https://store.steampowered.com/app/2651280/",
      minimum: ["Windows 10/11 1909+", "Intel Core i3-8100 / AMD Ryzen 3 3100", "16 GB", "GTX 1650 / RX 5500 XT", null, "140 GB SSD"],
      recommended: ["Windows 10/11 1909+", "Intel Core i5-8400 / AMD Ryzen 5 3600", "16 GB", "RTX 3060 / RX 5700", null, "140 GB SSD"]
    }
  };
  Object.assign(specs, window.streemNestGameRequirements || {});
  // Titles visible in the bundle artwork. The artwork repeats God of War.
  const bundleGames = [
    "Spider-Man Remastered", "Spider-Man Miles Morales", "Spider-Man 2",
    "God of War Ragnarök", "Uncharted 4: A Thief’s End", "The Last of Us Part I",
    "The Last of Us Part II", "Ghost of Tsushima", "Days Gone",
    "Horizon Zero Dawn", "Horizon Forbidden West"
  ];
  const spiderManComboGames = ["Spider-Man 2", "Spider-Man Miles Morales", "Spider-Man Remastered"];
  const dialog = document.createElement("dialog");
  dialog.className = "requirements-dialog";
  dialog.setAttribute("aria-labelledby", "requirements-title");
  document.body.append(dialog);
  function closeDialog() {
    if (dialog.classList.contains("requirements-closing")) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return;
    }
    dialog.classList.add("requirements-closing");
    setTimeout(() => {
      dialog.close();
      dialog.classList.remove("requirements-closing");
    }, 160);
  }
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeDialog();
  });
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) closeDialog();
  });
  function openRequirements(title, fromBundle = false) {
    const spec = specs[title];
    dialog.replaceChildren();
    const close = document.createElement("button");
    close.type = "button";
    close.className = "requirements-close";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close requirements");
    close.onclick = closeDialog;
    const heading = document.createElement("h2");
    heading.id = "requirements-title";
    heading.textContent = title;
    const label = document.createElement("p");
    label.className = "requirements-label";
    label.textContent = "SYSTEM REQUIREMENTS";
    dialog.append(close, heading, label);
    if (title === "AAA Games Bundle" || title === "Spider-Man Games Combo") {
      const games = title === "Spider-Man Games Combo" ? spiderManComboGames : bundleGames;
      const note = document.createElement("p");
      note.textContent = "Select an included game to view its PC requirements.";
      const list = document.createElement("div");
      list.className = "bundle-requirements-list";
      games.forEach(game => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = game;
        button.onclick = () => openRequirements(game, title);
        list.append(button);
      });
      dialog.append(note, list);
      if (title === "AAA Games Bundle") {
        const caveat = document.createElement("p");
        caveat.className = "bundle-requirements-note";
        caveat.textContent = "The artwork repeats God of War and shows Uncharted: Legacy of Thieves Collection. Its PC requirements cover the collection.";
        dialog.append(caveat);
      }
    } else if (!spec) {
      const message = document.createElement("p");
      message.textContent = "Requirements currently unavailable";
      dialog.append(message);
    } else {
      const fields = [
        ["Operating System", '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>'],
        ["Processor", '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>'],
        ["RAM", '<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 10v4m4-4v4m4-4v4m4-4v4M6 17v3m4-3v3m4-3v3m4-3v3"/>'],
        ["Graphics Card", '<rect x="4" y="6" width="17" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M2 4v16m6-2v3h8v-3"/>'],
        ["DirectX", '<path d="m12 3 9 9-9 9-9-9zM9 9l6 6m0-6-6 6"/>'],
        ["Storage", '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 14h18m-5 3h2"/>']
      ];
      const tabs = document.createElement("div");
      tabs.className = "requirements-tabs";
      tabs.setAttribute("role", "tablist");
      tabs.setAttribute("aria-label", "Requirement level");
      const panel = document.createElement("div");
      panel.className = "requirements-panel";
      panel.id = "requirements-panel";
      panel.setAttribute("role", "tabpanel");
      const buttons = [];
      function select(key) {
        buttons.forEach(button => {
          const active = button.dataset.level === key;
          button.setAttribute("aria-selected", String(active));
          button.tabIndex = active ? 0 : -1;
          if (active) panel.setAttribute("aria-labelledby", button.id);
        });
        panel.replaceChildren();
        fields.forEach(([field, icon], i) => {
          const card = document.createElement("div");
          card.className = "requirement-spec";
          const symbol = document.createElement("span");
          symbol.className = "spec-icon";
          symbol.setAttribute("aria-hidden", "true");
          symbol.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + icon + '</svg>';
          const content = document.createElement("div");
          const name = document.createElement("span");
          name.className = "spec-name";
          name.textContent = field;
          const value = document.createElement("strong");
          value.textContent = spec[key][i] ?? "Not listed by source";
          content.append(name, value);
          card.append(symbol, content);
          panel.append(card);
        });
        panel.classList.remove("specs-enter");
        requestAnimationFrame(() => panel.classList.add("specs-enter"));
      }
      for (const [key, label] of [["minimum","Minimum Requirements"],["recommended","Recommended Requirements"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.id = "requirements-tab-" + key;
        button.dataset.level = key;
        button.textContent = label;
        button.setAttribute("role", "tab");
        button.setAttribute("aria-controls", panel.id);
        button.onclick = () => select(key);
        button.onkeydown = event => {
          if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - buttons.indexOf(button);
          buttons[next].focus();
          select(buttons[next].dataset.level);
        };
        buttons.push(button);
        tabs.append(button);
      }
      const source = document.createElement("a");
      source.href = spec.source;
      source.textContent = title.startsWith("Uncharted") ? "Source: Steam Legacy of Thieves Collection listing" : "Source: Steam PC listing";
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      dialog.append(tabs, panel, source);
      select("recommended");
    }
    if (fromBundle) {
      const back = document.createElement("button");
      back.type = "button";
      back.className = "requirements-back";
      back.textContent = "← Back to bundle";
      back.onclick = () => openRequirements(fromBundle);
      dialog.prepend(back);
    }
    if (!dialog.open) dialog.showModal();
    else dialog.scrollTop = 0;
  }
  document.querySelectorAll('#game-plans .plan-card, [data-product-category="games"] .plan-card').forEach(card => {
    const title = card.querySelector("h3")?.textContent.trim();
    if (!title) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "requirements-trigger";
    button.textContent = "System requirements";
    button.onclick = () => openRequirements(title);
    card.append(button);
  });
})();
