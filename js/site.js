const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MAC_SLIDE_MS = 600;

const SPACES = [
  { app: "Browser" },
  { app: "Terminal" },
  { app: "Editor" },
];

function setupTheme() {
  const root = document.documentElement;
  const systemLight = matchMedia("(prefers-color-scheme: light)");
  const buttons = $$("[data-theme-choice]");
  const favicon = $("[data-favicon]");
  const themeColor = $("meta[name='theme-color']");
  const choice = () => {
    const saved = localStorage.getItem("theme");
    return saved === "light" || saved === "dark" ? saved : "system";
  };
  const apply = () => {
    const selected = choice();
    const theme = selected === "system" ? (systemLight.matches ? "light" : "dark") : selected;
    root.dataset.theme = theme;
    const suffix = theme === "dark" ? "-dark" : "";
    $$("[data-icon]").forEach((image) => { image.src = `img/icon-${image.dataset.icon}${suffix}.png`; });
    favicon.href = `img/favicon${suffix}.png`;
    themeColor.content = theme === "dark" ? "#06080d" : "#f5f6fa";
    buttons.forEach((button) => {
      const on = button.dataset.themeChoice === selected;
      button.classList.toggle("on", on);
      button.setAttribute("aria-checked", on);
    });
  };
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const selected = button.dataset.themeChoice;
      if (selected === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", selected);
      apply();
    });
  }
  systemLight.addEventListener("change", apply);
  apply();
}

function setupHeader() {
  const nav = $(".nav");
  const update = () => nav.classList.toggle("scrolled", scrollY > 12);
  update();
  addEventListener("scroll", update, { passive: true });
}

function setupReveal() {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("in");
      observer.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -12% 0px" });
  $$("[data-reveal]").forEach((element) => observer.observe(element));
}

function setupCardGlow() {
  for (const card of $$(".card")) {
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      card.style.setProperty("--my", `${event.clientY - rect.top}px`);
    });
  }
}

function setupCopy() {
  for (const button of $$("[data-copy]")) {
    button.addEventListener("click", async () => {
      const label = $("[data-copy-label]", button);
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        label.textContent = "Copied";
      } catch {
        label.textContent = "Select it";
      }
      button.classList.add("copied");
      setTimeout(() => {
        label.textContent = "Copy";
        button.classList.remove("copied");
      }, 1800);
    });
  }
}

async function setupLatestRelease() {
  try {
    const response = await fetch("https://api.github.com/repos/leap-macos/leap/releases/latest");
    if (!response.ok) return;
    const release = await response.json();
    const dmg = release.assets?.find((asset) => asset.name.endsWith(".dmg"));
    if (!dmg) return;
    $$("[data-dmg]").forEach((link) => { link.href = dmg.browser_download_url; });
  } catch {
    return;
  }
}

function setupClock() {
  const clock = $("[data-clock]");
  if (!clock) return;
  const update = () => {
    clock.textContent = new Date().toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(",", "");
  };
  update();
  setInterval(update, 15000);
}

class Desktop {
  constructor(root) {
    this.root = root;
    this.track = $("[data-track]", root);
    this.appName = $("[data-app-name]", root);
    this.spaceNumber = $("[data-space-number]", root);
    this.leapItem = $(".mb-leap", root);
    this.keys = $("[data-keys]", root);
    this.switcher = $("[data-switcher]", root);
    this.swipe = $("[data-swipe]", root);
    this.dockApps = $$("[data-dock]", root);
    this.index = 0;
    this.mode = "leap";
    this.labelTimer = null;
  }

  get modifier() {
    return this.mode === "mac" ? "⌃" : "⌃⌥";
  }

  go(target) {
    const index = Math.max(0, Math.min(SPACES.length - 1, target));
    if (index === this.index) return false;
    this.index = index;
    const animated = this.mode === "mac" && !reducedMotion;
    this.track.classList.toggle("animated", animated);
    this.track.style.setProperty("--i", index);
    clearTimeout(this.labelTimer);
    this.labelTimer = setTimeout(() => this.updateLabels(), animated ? MAC_SLIDE_MS * 0.55 : 0);
    return true;
  }

  updateLabels() {
    this.appName.textContent = SPACES[this.index].app;
    this.spaceNumber.textContent = this.index + 1;
    this.leapItem.classList.add("flash");
    setTimeout(() => this.leapItem.classList.remove("flash"), 160);
  }

  async showKeys(labels, holdMs = 700) {
    this.keys.innerHTML = labels.map((label) => `<span class="key${label.length > 1 || "⌃⌘⌥⇧".includes(label) ? " wide" : ""}">${label}</span>`).join("");
    this.keys.classList.add("show");
    await wait(140);
    $$(".key", this.keys).forEach((key) => key.classList.add("down"));
    return () => setTimeout(() => this.keys.classList.remove("show"), holdMs);
  }

  async press(labels, target) {
    const release = await this.showKeys(labels);
    this.go(target);
    release();
  }

  async swipeTo(right) {
    this.swipe.classList.toggle("right", !right);
    this.swipe.classList.remove("show");
    void this.swipe.offsetWidth;
    this.swipe.classList.add("show");
    await wait(260);
    this.go(this.index + (right ? 1 : -1));
    await wait(420);
    this.swipe.classList.remove("show");
  }

  async switchApp(target) {
    const tiles = $$(".app", this.switcher);
    let selected = this.index;
    const select = () => tiles.forEach((tile, i) => tile.classList.toggle("sel", i === selected));
    select();
    this.switcher.classList.add("show");
    await wait(200);
    while (selected !== target) {
      await wait(360);
      selected = (selected + 1) % SPACES.length;
      select();
    }
    await wait(480);
    this.switcher.classList.remove("show");
    this.go(target);
    const dockApp = this.dockApps[target];
    dockApp?.classList.remove("bounce");
    void dockApp?.offsetWidth;
    dockApp?.classList.add("bounce");
  }
}

function setupDesktop() {
  const root = $("[data-desktop]");
  if (!root) return;
  const desktop = new Desktop(root);
  let userActiveUntil = 0;
  let visible = true;

  const userAction = (action) => {
    userActiveUntil = Date.now() + 7000;
    action();
  };

  addEventListener("keydown", (event) => {
    if (!visible || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.closest("input, textarea, select, summary")) return;
    const number = Number(event.key);
    if (event.key === "ArrowRight") {
      event.preventDefault();
      userAction(() => desktop.press(["→"], desktop.index + 1));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      userAction(() => desktop.press(["←"], desktop.index - 1));
    } else if (number >= 1 && number <= SPACES.length) {
      userAction(() => desktop.press([String(number)], number - 1));
    }
  });

  let touchX = null;
  root.addEventListener("pointerdown", (event) => { touchX = event.clientX; });
  root.addEventListener("pointerup", (event) => {
    if (touchX === null) return;
    const dx = event.clientX - touchX;
    touchX = null;
    if (Math.abs(dx) < 40) return;
    userAction(() => desktop.swipeTo(dx < 0));
  });

  const segment = $(".seg");
  const thumb = $(".seg-thumb", segment);
  const placeThumb = () => {
    const on = $("button.on", segment);
    segment.style.setProperty("--w", `${on.offsetWidth}px`);
    segment.style.setProperty("--x", `${on.offsetLeft - 4}px`);
  };
  for (const button of $$("button", segment)) {
    button.addEventListener("click", () => {
      $$("button", segment).forEach((other) => other.classList.toggle("on", other === button));
      desktop.mode = button.dataset.mode;
      placeThumb();
      userAction(() => desktop.press([desktop.modifier, desktop.index < SPACES.length - 1 ? "→" : "←"], desktop.index < SPACES.length - 1 ? desktop.index + 1 : desktop.index - 1));
    });
  }
  placeThumb();
  addEventListener("resize", placeThumb);
  thumb.style.transition = "none";
  requestAnimationFrame(() => { thumb.style.transition = ""; });

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.3 }).observe(root);

  const script = [
    () => desktop.press([desktop.modifier, "→"], 1),
    () => desktop.press([desktop.modifier, "→"], 2),
    () => desktop.press([desktop.modifier, "1"], 0),
    () => desktop.swipeTo(true),
    () => desktop.switchApp(2),
    () => desktop.press([desktop.modifier, "←"], 1),
    () => desktop.switchApp(0),
  ];

  const autoplay = async () => {
    await wait(2200);
    let step = 0;
    for (;;) {
      if (visible && Date.now() > userActiveUntil && !document.hidden) {
        await script[step % script.length]();
        step += 1;
      }
      await wait(2000);
    }
  };
  if (!reducedMotion) autoplay();
}

function setupDuel() {
  const duel = $("[data-duel]");
  if (!duel) return;
  const minis = $$("[data-mini]", duel);
  const meters = { mac: $("[data-meter='mac']"), leap: $("[data-meter='leap']") };
  const durations = { mac: MAC_SLIDE_MS, leap: 40 };
  let index = 0;
  let visible = false;

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.35 }).observe(duel);

  const tick = () => {
    if (!visible || document.hidden) return;
    index = (index + 1) % 3;
    minis.forEach((mini) => mini.firstElementChild.style.setProperty("--i", index));
    for (const [kind, meter] of Object.entries(meters)) {
      meter.classList.remove("run");
      meter.style.setProperty("--t", `${durations[kind]}ms`);
      void meter.offsetWidth;
      meter.classList.add("run");
    }
  };
  if (!reducedMotion) setInterval(tick, 2200);
}

setupTheme();
setupHeader();
setupReveal();
setupCardGlow();
setupCopy();
setupClock();
setupDesktop();
setupDuel();
setupLatestRelease();
