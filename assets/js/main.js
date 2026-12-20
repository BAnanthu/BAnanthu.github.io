(() => {
  "use strict";
  const root = document.documentElement;
  root.classList.remove("no-js");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---------- Load-in ---------- */
  const markLoaded = () => requestAnimationFrame(() => document.body.classList.add("is-loaded"));
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(markLoaded);
  setTimeout(markLoaded, 1200);

  /* ---------- Nav state + progress ---------- */
  const nav = $("#nav");
  const bar = $(".progress span");
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      nav.classList.toggle("is-scrolled", y > 30);
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      ticking = false;
    });
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  const toggle = $(".nav__toggle");
  const menu = $("#menu");
  const setMenu = (open) => {
    document.body.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.setAttribute("aria-hidden", String(!open));
  };
  toggle.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
  $$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
  addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

  /* ---------- Reveal on scroll (with sibling stagger) ---------- */
  const reveals = $$(".reveal");
  reveals.forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains("reveal"));
    const i = sibs.indexOf(el);
    if (i > 0) el.style.setProperty("--d", `${Math.min(i, 6) * 0.08}s`);
  });
  if ("IntersectionObserver" in window && !reduced) {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-in"));
  }

  /* ---------- Counters ---------- */
  const counters = $$("[data-count]");
  const runCount = (el) => {
    const target = +el.dataset.count;
    if (reduced) { el.textContent = target; return; }
    const t0 = performance.now(), dur = 1800;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const cio = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { runCount(e.target); cio.unobserve(e.target); }
  }), { threshold: 0.6 });
  counters.forEach((c) => cio.observe(c));

  /* ---------- Active nav link ---------- */
  const links = $$(".nav__links a");
  const sio = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) {
      links.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === `#${e.target.id}`));
    }
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("section[id]").forEach((s) => sio.observe(s));

  /* ---------- Spotlight on cards ---------- */
  $$(".spot").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  });

  /* ---------- Custom cursor + magnetic buttons ---------- */
  if (finePointer && !reduced) {
    const cursor = $(".cursor"), dot = $(".cursor__dot"), ring = $(".cursor__ring");
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
    addEventListener("pointermove", (e) => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px)`;
    }, { passive: true });
    const loop = () => {
      rx += (mx - rx) * 0.16; ry += (my - ry) * 0.16;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      requestAnimationFrame(loop);
    };
    loop();
    document.addEventListener("pointerover", (e) => {
      cursor.classList.toggle("is-hover", !!e.target.closest("a, button, .mini, .cap, .chips span"));
    });
    document.addEventListener("pointerleave", () => (cursor.style.opacity = 0));
    document.addEventListener("pointerenter", () => (cursor.style.opacity = 1));

    $$(".magnetic").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.25;
        const y = (e.clientY - r.top - r.height / 2) * 0.35;
        el.style.transform = `translate(${x}px, ${y}px)`;
      });
      el.addEventListener("pointerleave", () => {
        el.style.transition = "transform .6s cubic-bezier(.2,.7,.1,1)";
        el.style.transform = "";
        setTimeout(() => (el.style.transition = ""), 600);
      });
    });
  }

  /* ---------- Shifa booking grid (live-ish slot simulation) ---------- */
  const grid = $(".slots__grid");
  if (grid) {
    const NS = "http://www.w3.org/2000/svg";
    const cols = 8, rows = 4, w = 39, h = 44, gap = 6.4;
    const slots = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const mins = 6 * 60 + i * 30;
        const g = document.createElementNS(NS, "g");
        g.setAttribute("transform", `translate(${c * (w + gap)} ${r * (h + gap)})`);
        const rect = document.createElementNS(NS, "rect");
        rect.setAttribute("width", w); rect.setAttribute("height", h); rect.setAttribute("rx", 6);
        rect.setAttribute("class", "slot");
        const t = document.createElementNS(NS, "text");
        t.setAttribute("x", 5); t.setAttribute("y", 14); t.setAttribute("class", "slot-t");
        t.textContent = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${mins % 60 ? "30" : "00"}`;
        g.append(rect, t);
        grid.append(g);
        slots.push(rect);
      }
    }
    // seed a realistic day
    [3, 4, 5, 10, 11, 18, 19, 20, 26].forEach((i) => slots[i].classList.add("is-booked"));
    if (!reduced) {
      let visible = false;
      new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(grid.ownerSVGElement);
      setInterval(() => {
        if (!visible) return;
        const free = slots.filter((s) => !s.classList.contains("is-booked") && !s.classList.contains("is-hold"));
        const booked = slots.filter((s) => s.classList.contains("is-booked"));
        if (free.length < 12 && booked.length) {
          booked[Math.floor(Math.random() * booked.length)].classList.remove("is-booked");
          return;
        }
        const s = free[Math.floor(Math.random() * free.length)];
        if (!s) return;
        s.classList.add("is-hold");
        setTimeout(() => { s.classList.remove("is-hold"); s.classList.add("is-booked"); }, 1300);
      }, 1100);
    }
  }

  /* ---------- Reduced motion: freeze SMIL ---------- */
  if (reduced) $$("svg").forEach((s) => s.pauseAnimations && s.pauseAnimations());

  /* ---------- Clock + year ---------- */
  const clock = $("#clock");
  const fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const tick = () => (clock.textContent = fmt.format(new Date()));
  tick(); setInterval(tick, 15000);
  $("#year").textContent = new Date().getFullYear();
})();
