/**
 * Static site utilities:
 * - Theme toggle (persisted)
 * - Mobile nav
 * - Open/closed badge based on configured hours
 * - Gallery lightbox
 * - Demo contact form (mailto)
 */
(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const THEME_KEY = "kiosk_theme";
  const root = document.documentElement;

  const setTheme = (theme) => {
    root.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
    const label = $('[data-theme-toggle] .theme__label');
    if (label) label.textContent = theme === "light" ? "Light" : "Dark";
  };

  const initTheme = () => {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return setTheme(stored);

    const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)")?.matches;
    setTheme(prefersLight ? "light" : "dark");
  };

  const initThemeToggle = () => {
    const btn = $("[data-theme-toggle]");
    if (!btn) return;
    btn.addEventListener("click", () => {
      setTheme(root.dataset.theme === "light" ? "dark" : "light");
    });
  };

  const initNav = () => {
    const toggle = $("[data-nav-toggle]");
    const menu = $("[data-nav-menu]");
    if (!toggle || !menu) return;

    const close = () => {
      toggle.setAttribute("aria-expanded", "false");
      menu.dataset.open = "false";
    };

    toggle.addEventListener("click", () => {
      const open = menu.dataset.open === "true";
      toggle.setAttribute("aria-expanded", open ? "false" : "true");
      menu.dataset.open = open ? "false" : "true";
    });

    $$('a[href^="#"]', menu).forEach((a) => a.addEventListener("click", close));
    document.addEventListener("click", (e) => {
      if (!menu.contains(e.target) && !toggle.contains(e.target)) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
  };

  const parseTimeToMinutes = (hhmm) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (Number.isNaN(h) || Number.isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  };

  const minutesNowLocal = () => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  };

  const weekdayIndexMon0 = () => {
    const d = new Date();
    const js = d.getDay(); // 0=Sun..6=Sat
    return (js + 6) % 7; // 0=Mon..6=Sun
  };

  /**
   * Öffnungszeiten hier anpassen.
   * Mehrere Intervalle pro Tag möglich: [["08:00","13:00"],["14:00","23:00"]]
   * Leeres Array = geschlossen.
   */
  const HOURS = [
    [["08:00", "23:00"]], // Mo
    [["08:00", "23:00"]], // Di
    [["08:00", "23:00"]], // Mi
    [["08:00", "23:00"]], // Do
    [["08:00", "01:00"]], // Fr (über Mitternacht)
    [["10:00", "01:00"]], // Sa (über Mitternacht)
    [["10:00", "22:00"]], // So
  ];

  const isOpenNow = () => {
    const day = weekdayIndexMon0();
    const now = minutesNowLocal();

    const inIntervals = (intervals, nowMin) => {
      for (const [start, end] of intervals) {
        const s = parseTimeToMinutes(start);
        const e = parseTimeToMinutes(end);
        if (s === null || e === null) continue;

        if (s <= e) {
          if (nowMin >= s && nowMin < e) return true;
        } else {
          if (nowMin >= s || nowMin < e) return true;
        }
      }
      return false;
    };

    if (inIntervals(HOURS[day], now)) return true;

    const prev = (day + 6) % 7;
    const prevIntervals = HOURS[prev]
      .map(([s, e]) => [s, e])
      .filter(([s, e]) => {
        const sm = parseTimeToMinutes(s);
        const em = parseTimeToMinutes(e);
        return sm !== null && em !== null && sm > em;
      });

    return inIntervals(prevIntervals, now);
  };

  const nextChangeText = () => {
    const day = weekdayIndexMon0();
    const now = minutesNowLocal();

    const fmt = (dIdx, hhmm) => {
      const days = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
      return `${days[dIdx]} ${hhmm}`;
    };

    const candidates = [];
    for (let offset = 0; offset < 8; offset++) {
      const dIdx = (day + offset) % 7;
      for (const [start, end] of HOURS[dIdx]) {
        const s = parseTimeToMinutes(start);
        const e = parseTimeToMinutes(end);
        if (s === null || e === null) continue;

        if (offset === 0) {
          if (s <= e) {
            if (now < s) candidates.push({ offset, t: s, label: fmt(dIdx, start) });
            if (now < e) candidates.push({ offset, t: e, label: fmt(dIdx, end) });
          } else {
            if (now < e) candidates.push({ offset, t: e, label: fmt(dIdx, end) });
            candidates.push({ offset, t: s, label: fmt(dIdx, start) });
          }
        } else {
          candidates.push({ offset, t: s, label: fmt(dIdx, start) });
          candidates.push({ offset, t: e, label: fmt(dIdx, end) });
        }
      }
    }

    candidates.sort((a, b) => (a.offset - b.offset) || (a.t - b.t));
    return candidates[0]?.label ?? null;
  };

  const initOpenBadge = () => {
    const badgeText = $("[data-open-badge] .badge__text");
    const dot = $("[data-open-badge] .badge__dot");
    const openText = $("[data-open-text]");
    if (!badgeText || !dot) return;

    const open = isOpenNow();
    const next = nextChangeText();

    if (open) {
      badgeText.textContent = next ? `Geöffnet – schließt: ${next}` : "Geöffnet";
      dot.style.background = "rgba(34,197,94,.95)";
      dot.style.boxShadow = "0 0 0 4px rgba(34,197,94,.18)";
      if (openText) openText.textContent = next ? `Aktuell geöffnet · nächster Wechsel: ${next}` : "Aktuell geöffnet";
    } else {
      badgeText.textContent = next ? `Geschlossen – öffnet: ${next}` : "Geschlossen";
      dot.style.background = "rgba(244,63,94,.95)";
      dot.style.boxShadow = "0 0 0 4px rgba(244,63,94,.18)";
      if (openText) openText.textContent = next ? `Aktuell geschlossen · nächster Wechsel: ${next}` : "Aktuell geschlossen";
    }
  };

  const initLightbox = () => {
    const dialog = $("[data-lightbox]");
    const img = $("[data-lightbox] .lightbox__img");
    if (!dialog || !img) return;

    $$("[data-gallery] [data-shot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const src = btn.getAttribute("data-shot");
        img.src = src || "";
        img.alt = btn.querySelector("img")?.alt || "Bild";
        dialog.showModal();
      });
    });

    dialog.addEventListener("click", (e) => {
      const rect = dialog.getBoundingClientRect();
      const inDialog =
        rect.top <= e.clientY &&
        e.clientY <= rect.bottom &&
        rect.left <= e.clientX &&
        e.clientX <= rect.right;

      if (!inDialog) dialog.close();
    });
  };

  const initForm = () => {
    const form = $("[data-form]");
    const note = $("[data-form-note]");
    if (!form || !note) return;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get("name") || "").trim();
      const message = String(fd.get("message") || "").trim();

      if (!message) {
        note.textContent = "Bitte eine Nachricht eingeben.";
        return;
      }

      const mailto = new URL("mailto:hello@kiosk-rudower.de");
      mailto.searchParams.set("subject", `Anfrage – ${name || "Kunde"}`);
      mailto.searchParams.set("body", message);

      note.textContent = "Öffne dein Mail-Programm…";
      window.location.href = mailto.toString();
    });
  };

  const initYear = () => {
    const y = $("[data-year]");
    if (y) y.textContent = String(new Date().getFullYear());
  };

  initTheme();
  initThemeToggle();
  initNav();
  initOpenBadge();
  initLightbox();
  initForm();
  initYear();
})();
