/* Site motion. Every page is complete without this file; it only adds movement.
   Needs gsap, ScrollTrigger and lenis (assets/js/vendor). */
(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  if (!window.gsap || !window.ScrollTrigger) {
    root.classList.remove("js", "intro", "arrive");
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  gsap.defaults({ ease: "expo.out", duration: 1 });

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} },
    drop: (k) => { try { sessionStorage.removeItem(k); } catch {} }
  };

  /* ---------- Smooth scroll ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.11 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const scrollToEl = (el, now) => {
    if (lenis) lenis.scrollTo(el, { immediate: now, force: true });
    else el.scrollIntoView();
  };

  /* ---------- Helpers ---------- */
  // One span per letter. The full text stays available to screen readers.
  const letters = (el, text = el.textContent, label = true) => {
    if (label) el.setAttribute("aria-label", text);
    el.replaceChildren(...Array.from(text).map((c) => {
      const s = document.createElement("span");
      s.textContent = c;
      if (label) s.setAttribute("aria-hidden", "true");
      return s;
    }));
    return Array.from(el.children);
  };

  // One masked span per word, so words can rise out of a line.
  const words = (el) => {
    const out = [];
    const parts = el.textContent.trim().split(/\s+/);
    el.replaceChildren();
    parts.forEach((w, i) => {
      const mask = document.createElement("span");
      const inner = document.createElement("span");
      mask.className = "w";
      inner.textContent = w;
      mask.append(inner);
      if (i) el.append(" ");
      el.append(mask);
      out.push(inner);
    });
    return out;
  };

  // Letters get lighter near the pointer (variable font weight).
  const kinetic = (area, spans) => {
    if (reduce || !matchMedia("(hover: hover)").matches) return;
    gsap.set(spans, { "--w": 600 });
    const to = (s, w) => gsap.to(s, { "--w": w, duration: 0.5, ease: "power3.out", overwrite: "auto" });
    area.addEventListener("pointermove", (e) => {
      spans.forEach((s) => {
        const r = s.getBoundingClientRect();
        const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
        const reach = r.height * 0.95;
        to(s, Math.round(600 - 460 * Math.exp(-(d * d) / (reach * reach))));
      });
    });
    area.addEventListener("pointerleave", () => spans.forEach((s) => to(s, 600)));
  };

  const loaded = (imgs, ms) =>
    Promise.race([
      Promise.all([document.fonts?.ready, ...imgs.map((i) => i.decode().catch(() => {}))]),
      new Promise((r) => setTimeout(r, ms))
    ]);

  /* ---------- Curtain ---------- */
  const curtain = $(".curtain");
  const shape = (d) => { curtain.style.clipPath = `path("${d}")`; };
  // Rises off the page; the middle hangs behind the edges.
  const lift = (p) => {
    const w = innerWidth, h = innerHeight, y = h * (1 - p), sag = Math.sin(Math.PI * p) * h * 0.55;
    shape(`M0 0H${w}V${y}Q${w / 2} ${y + sag} 0 ${y}Z`);
  };
  // Comes up from below; the middle leads.
  const cover = (p) => {
    const w = innerWidth, h = innerHeight, y = h * (1 - p), arch = Math.sin(Math.PI * p) * h * 0.45;
    shape(`M0 ${y}Q${w / 2} ${y - arch} ${w} ${y}V${h}H0Z`);
  };
  const liftTween = (duration) => {
    const s = { p: 0 };
    return gsap.to(s, { p: 1, duration, ease: "power3.inOut", onUpdate: () => lift(s.p) });
  };
  const curtainDone = () => {
    root.classList.remove("intro", "arrive", "leave");
    curtain.classList.remove("live");
    curtain.replaceChildren();
    curtain.style.clipPath = "";
  };
  const curtainWord = (text) => {
    curtain.replaceChildren();
    if (!text) return;
    const el = document.createElement("div");
    el.className = "curtain-word";
    el.textContent = text;
    curtain.append(el);
  };

  const plain = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

  /* ---------- Page changes ---------- */
  const initLinks = () => {
    const pagePath = (u) => u.pathname.replace(/index\.html$/, "");
    const internal = (a) => {
      if (!a || a.target || a.hasAttribute("download")) return null;
      const u = new URL(a.href, location.href);
      return u.origin === location.origin && /(\/|\.html)$/.test(u.pathname) ? u : null;
    };

    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || !plain(e)) return;
      const a = e.target.closest("a[href]");
      const u = internal(a);
      if (!u) return;

      if (pagePath(u) === pagePath(location)) {
        const target = u.hash ? $(u.hash) : document.body;
        if (!target || a.classList.contains("skip")) return;
        e.preventDefault();
        if (u.hash) history.replaceState(null, "", u.hash);
        scrollToEl(target);
        return;
      }
      if (reduce) return;
      e.preventDefault();
      const label = a.dataset.go || "";
      const s = { p: 0 };
      curtainWord(label);
      cover(0);
      root.classList.add("leave");
      gsap.to(s, {
        p: 1, duration: 0.75, ease: "power3.inOut", onUpdate: () => cover(s.p),
        onComplete: () => { store.set("arrive", label); location.href = u.href; }
      });
    });

    // Fetch a page as soon as someone looks likely to open it.
    const asked = new Set();
    document.addEventListener("pointerover", (e) => {
      const u = internal(e.target.closest?.("a[href]"));
      if (!u || asked.has(u.pathname) || pagePath(u) === pagePath(location)) return;
      asked.add(u.pathname);
      const l = document.createElement("link");
      l.rel = "prefetch";
      l.href = u.pathname;
      document.head.append(l);
    }, { passive: true });

    // Back button can restore the page with the curtain still down.
    addEventListener("pageshow", (e) => { if (e.persisted) { store.drop("arrive"); curtainDone(); } });
  };

  /* ---------- Hero ---------- */
  const initHero = () => {
    const hero = $(".hero");
    if (!hero) return null;
    const name = $(".hero-name", hero);
    const nameText = name.textContent.trim();
    const spans = letters(name, nameText);
    const cards = $$(".hcard", hero);

    const settle = () => {
      if (reduce) return;
      kinetic(hero, spans);

      cards.forEach((c, i) => {
        gsap.to(c, {
          yPercent: -45 - (i % 4) * 38, ease: "none",
          scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true }
        });
        gsap.to($("a", c), { y: i % 2 ? 9 : -9, duration: 3 + i * 0.35, ease: "sine.inOut", yoyo: true, repeat: -1 });
      });
      gsap.to(name, {
        yPercent: 55, ease: "none",
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true }
      });

      if (matchMedia("(hover: hover)").matches) {
        const move = cards.map((c, i) => ({
          x: gsap.quickTo(c, "x", { duration: 1.1, ease: "power3" }),
          y: gsap.quickTo(c, "y", { duration: 1.1, ease: "power3" }),
          depth: 14 + ((i * 3) % 5) * 9
        }));
        hero.addEventListener("pointermove", (e) => {
          const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
          move.forEach((m) => { m.x(-nx * m.depth); m.y(-ny * m.depth); });
        });
      }
    };

    return { hero, name, nameText, cards, settle };
  };

  // Words flick past, each dropping its photo on a pile. The last photo is the
  // portrait, which lands with the hero title itself, so when the curtain lifts
  // the name is already in place and the pile scatters into the hero.
  const playIntro = async ({ name, nameText, cards, settle }) => {
    history.scrollRestoration = "manual";
    scrollTo(0, 0);
    lenis?.stop();
    curtain.classList.add("live");
    const links = cards.map((c) => $("a", c));
    await loaded(cards.map((c) => $("img", c)), 2500);

    const top = name.getBoundingClientRect().top;
    const word = document.createElement("div");
    word.className = "hero-name";
    word.style.top = `${top}px`;
    curtain.append(word);
    const say = (t) => {
      word.style.fontSize = "";
      letters(word, t, false);
      const over = word.offsetWidth / (innerWidth * 0.94);
      if (over > 1) word.style.fontSize = `${parseFloat(getComputedStyle(word).fontSize) / over}px`;
    };

    const pileY = Math.max(top * 0.54, 110);
    const pileH = Math.min(top * 0.72, 360);
    const start = cards.map((c, i) => {
      const r = c.getBoundingClientRect();
      const dx = innerWidth / 2 - (r.left + r.width / 2);
      const dy = pileY - (r.top + r.height / 2);
      const a = (parseFloat(getComputedStyle(c).rotate) || 0) * (Math.PI / 180); // the card is already tilted
      return {
        x: dx * Math.cos(a) + dy * Math.sin(a),
        y: -dx * Math.sin(a) + dy * Math.cos(a),
        scale: Math.min(pileH / c.offsetHeight, (innerWidth * 0.66) / c.offsetWidth),
        rotation: [-3, 5, -6, 4, -4, 7, -2][i % 7]
      };
    });

    const step = 0.28;
    const tl = gsap.timeline({
      onComplete: () => {
        curtainDone();
        gsap.set(links, { clearProps: "all" });
        lenis?.start();
        ScrollTrigger.refresh();
        settle();
        store.set("seen", "1");
      }
    });

    cards.forEach((c, i) => {
      const at = i === 0 ? 0 : 0.5 + (i - 1) * step;
      const s = start[i];
      tl.call(() => say(c.dataset.word || nameText), null, at)
        .fromTo(links[i],
          { autoAlpha: 1, x: s.x, y: s.y + 40, scale: s.scale * 0.8, rotation: s.rotation * 2.5 },
          { immediateRender: false, y: s.y, scale: s.scale, rotation: s.rotation, duration: 0.55 }, at);
    });
    tl.from(word, { opacity: 0, duration: 0.35, ease: "none" }, 0);

    const end = 0.5 + (cards.length - 1) * step;
    const go = end + 0.7;
    tl.add(liftTween(1.2), go)
      .to(links, { x: 0, y: 0, scale: 1, rotation: 0, duration: 1.35, ease: "expo.inOut", stagger: 0.035 }, go - 0.1)
      .from([".hero-sub", ".hero-cta"], { y: 34, opacity: 0, duration: 1, stagger: 0.09 }, go + 0.75)
      .from(".head", { yPercent: -100, duration: 0.9 }, go + 0.85);
  };

  /* ---------- Bio: words light up as you read ---------- */
  const initBio = () => {
    const p = $(".bio p");
    if (!p || reduce) return;
    const bits = [];
    Array.from(p.childNodes).forEach((n) => {
      if (n.nodeType === 1) return bits.push(n);
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((t) => {
        if (!t.trim()) return frag.append(t);
        const s = document.createElement("span");
        s.textContent = t;
        bits.push(s);
        frag.append(s);
      });
      n.replaceWith(frag);
    });
    const tl = gsap.timeline({ scrollTrigger: { trigger: p, start: "top 78%", end: "bottom 48%", scrub: true } });
    bits.forEach((b, i) => {
      if (b.classList.contains("pill")) {
        tl.fromTo(b, { clipPath: "inset(0 50% 0 50% round 99px)" }, { clipPath: "inset(0 0% 0 0% round 99px)", duration: 4, ease: "power2.out" }, i * 0.7);
      } else {
        tl.fromTo(b, { opacity: 0.16 }, { opacity: 1, duration: 1.6, ease: "none" }, i * 0.7);
      }
    });
  };

  /* ---------- Projects ---------- */
  const initWork = () => {
    const work = $(".work");
    if (!work) return;
    const links = $$(".work-list a", work);
    const imgs = $$(".work-frame img", work);
    const frame = $(".work-frame", work);
    const note = $(".work-note", work);
    const view = $(".view");
    let on = 0, z = 1, busy = false, openIdx = -1;

    const activate = (i) => {
      if (i === on || busy || openIdx > -1) return;
      const dir = i > on ? 1 : -1;
      links[on].classList.remove("on");
      links[i].classList.add("on");
      on = i;
      const img = imgs[i];
      gsap.set(img, { zIndex: ++z, autoAlpha: 1 });
      if (reduce) { note.textContent = links[i].dataset.kind; return; }
      gsap.fromTo(img,
        { clipPath: dir > 0 ? "inset(100% 0% 0% 0%)" : "inset(0% 0% 100% 0%)", scale: 1.25 },
        { clipPath: "inset(0% 0% 0% 0%)", scale: 1, duration: 0.95, overwrite: true });
      gsap.timeline({ overwrite: true })
        .to(note, { opacity: 0, y: -8 * dir, duration: 0.14, ease: "power2.in" })
        .call(() => { note.textContent = links[on].dataset.kind; })
        .fromTo(note, { y: 10 * dir }, { opacity: 1, y: 0, duration: 0.5 });
    };

    links.forEach((a, i) => {
      a.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") activate(i); });
      a.addEventListener("focus", () => activate(i));
      a.addEventListener("click", (e) => { if (plain(e)) { e.preventDefault(); open(i); } });
    });
    frame.addEventListener("click", () => open(on));

    if (!reduce) {
      let last = 0;
      ScrollTrigger.create({
        trigger: work, start: "top top", end: () => `+=${innerHeight * links.length * 0.42}`,
        pin: true, invalidateOnRefresh: true,
        onUpdate: (st) => {
          const i = Math.min(links.length - 1, Math.floor(st.progress * links.length));
          if (i !== last) { last = i; activate(i); }
        }
      });
      gsap.from(frame, {
        clipPath: "inset(100% 0% 0% 0% round 14px)", duration: 1.2,
        scrollTrigger: { trigger: work, start: "top 55%" }
      });
      gsap.from(links, {
        yPercent: 60, opacity: 0, stagger: 0.06, duration: 0.9, clearProps: "transform,opacity",
        scrollTrigger: { trigger: work, start: "top 45%" }
      });
    }

    /* Shared-element view */
    const title = $(".view-title", view);
    const shot = $(".view-shot", view);
    const body = $(".view-body", view);
    const bg = $(".view-bg", view);
    const close = $(".view-close", view);
    const outside = $$("body > :not(.view):not(script)");
    const src = (i) => $("span", links[i]);

    // Transform that puts `el` exactly over `from`.
    const over = (el, from, scale) => {
      const a = from.getBoundingClientRect(), b = el.getBoundingClientRect();
      const s = scale ?? a.width / b.width;
      return { x: a.left - b.left, y: a.top - b.top + (scale ? (a.height - b.height * s) / 2 : 0), scale: s };
    };
    const fontRatio = (i) => parseFloat(getComputedStyle(links[i]).fontSize) / parseFloat(getComputedStyle(title).fontSize);

    const open = (i) => {
      if (busy || openIdx > -1) return;
      if (i !== on) {
        gsap.set(imgs[i], { zIndex: ++z, autoAlpha: 1, clipPath: "none", scale: 1 });
        links[on].classList.remove("on");
        links[i].classList.add("on");
        on = i;
        note.textContent = links[i].dataset.kind;
      }
      busy = true;
      openIdx = i;
      lenis?.stop();
      title.textContent = src(i).textContent;
      const pic = imgs[i].cloneNode();
      pic.removeAttribute("style");
      pic.style.setProperty("--op", imgs[i].style.getPropertyValue("--op") || "50% 0%");
      pic.removeAttribute("loading");
      pic.sizes = "(max-width: 1100px) 94vw, 1056px";
      shot.replaceChildren(pic);
      body.replaceChildren($(`#${links[i].dataset.view}`).content.cloneNode(true));
      view.classList.add("open");
      view.scrollTop = 0;
      outside.forEach((el) => (el.inert = true));
      close.focus({ preventScroll: true });

      if (reduce) { gsap.set(bg, { opacity: 1 }); busy = false; return; }
      const parts = [...$$(".view-text > *", body), $(".view-more", body)].filter(Boolean);
      gsap.set([src(i), frame], { opacity: 0 });
      gsap.timeline({ onComplete: () => { busy = false; } })
        .to(bg, { opacity: 1, duration: 0.45, ease: "power2.out" }, 0)
        .fromTo(shot, over(shot, frame), { x: 0, y: 0, scale: 1, duration: 1.05, ease: "expo.inOut" }, 0)
        .fromTo(title, over(title, src(i), fontRatio(i)), { x: 0, y: 0, scale: 1, duration: 1.05, ease: "expo.inOut" }, 0.04)
        .fromTo(parts, { y: 46, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.07, duration: 0.9 }, 0.72)
        .fromTo(close, { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.6 }, 0.7);
    };

    const shut = () => {
      if (busy || openIdx < 0) return;
      busy = true;
      const i = openIdx;
      const done = () => {
        view.classList.remove("open");
        gsap.set([title, shot, bg, close], { clearProps: "transform,opacity" });
        gsap.set([src(i), frame], { clearProps: "opacity" });
        outside.forEach((el) => (el.inert = false));
        links[i].focus({ preventScroll: true });
        openIdx = -1;
        busy = false;
        lenis?.start();
      };
      if (reduce) return done();
      gsap.timeline({ onComplete: done })
        .to([body, close], { opacity: 0, duration: 0.25, ease: "power2.out" }, 0)
        .to(shot, { ...over(shot, frame), duration: 0.85, ease: "expo.inOut" }, 0.05)
        .to(title, { ...over(title, src(i), fontRatio(i)), duration: 0.85, ease: "expo.inOut" }, 0.05)
        .to(bg, { opacity: 0, duration: 0.4, ease: "power2.inOut" }, 0.55)
        .set(body, { opacity: 1 });
    };

    close.addEventListener("click", shut);
    addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
  };

  /* ---------- Wins: sideways on wide screens, swipe on phones ---------- */
  const initWins = () => {
    const wins = $(".wins");
    if (!wins || reduce) return;
    gsap.matchMedia().add("(min-width: 768px)", () => {
      const track = $(".wins-track", wins);
      const dist = () => track.scrollWidth - innerWidth;
      root.classList.add("has-pan");
      wins.classList.add("is-pan");
      const pan = gsap.to(track, {
        x: () => -dist(), ease: "none",
        scrollTrigger: { trigger: wins, start: "top top", end: () => `+=${dist()}`, pin: true, scrub: true, invalidateOnRefresh: true }
      });
      $$(".win", track).forEach((w) => {
        gsap.fromTo($("img", w), { xPercent: -6 }, {
          xPercent: 6, ease: "none",
          scrollTrigger: { trigger: w, containerAnimation: pan, start: "left right", end: "right left", scrub: true }
        });
      });
      // Tabbing to a card brings it on screen.
      const onFocus = (e) => {
        if (!e.target.matches(":focus-visible")) return;
        wins.scrollLeft = 0;
        const st = pan.scrollTrigger, card = e.target.closest(".win");
        const at = gsap.utils.clamp(0, 1, (card.offsetLeft - innerWidth * 0.25) / dist());
        lenis?.scrollTo(st.start + at * (st.end - st.start), { force: true });
      };
      track.addEventListener("focusin", onFocus);
      return () => {
        track.removeEventListener("focusin", onFocus);
        root.classList.remove("has-pan");
        wins.classList.remove("is-pan");
      };
    });
  };

  /* ---------- Latest post opens up to full width ---------- */
  const initLatest = () => {
    const stage = $(".latest-stage");
    if (!stage || reduce) return;
    const st = { trigger: stage, start: "top 85%", end: "top top", scrub: true };
    gsap.fromTo(".latest-pic", { clipPath: "inset(26% 33% 26% 33% round 14px)" }, { clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "none", scrollTrigger: st });
    gsap.fromTo(".latest-pic img", { scale: 1.3 }, { scale: 1, ease: "none", scrollTrigger: { ...st } });
  };

  /* ---------- Shared page pieces ---------- */
  const initPage = (delay) => {
    const foot = $(".foot-name");
    if (foot) {
      const spans = letters(foot);
      if (!reduce) {
        gsap.from(spans, { yPercent: 105, stagger: 0.04, duration: 1.2, scrollTrigger: { trigger: foot, start: "top 96%" } });
        kinetic(foot, spans);
      }
    }
    if (reduce) return;

    // Header leaves on the way down and returns on the way up.
    const head = $(".head");
    ScrollTrigger.create({
      start: 0, end: "max",
      onUpdate: (st) => head.classList.toggle("away", st.direction === 1 && st.scroll() > 120)
    });

    const h1 = $("[data-rise]");
    if (h1) {
      gsap.from(words(h1), { yPercent: 110, stagger: 0.055, duration: 1.15, delay });
      gsap.from($$(".art-meta, .art-lede"), { opacity: 0, y: 20, duration: 0.9, delay: delay + 0.3, stagger: 0.08 });
    }
    const pic = $(".art-hero");
    if (pic) {
      gsap.from(pic, { clipPath: "inset(100% 0% 0% 0% round 14px)", duration: 1.4, ease: "expo.inOut", delay, clearProps: "clipPath" });
      gsap.fromTo($("img", pic), { scale: 1.05 }, { scale: 1, ease: "none", scrollTrigger: { trigger: pic, start: "top bottom", end: "bottom 20%", scrub: true } });
    }
    const bar = $(".progress");
    if (bar) gsap.to(bar, { scaleX: 1, ease: "none", scrollTrigger: { trigger: ".prose", start: "top bottom", end: "bottom bottom", scrub: true } });

    $$("[data-reveal]").forEach((el) => {
      const img = $("img", el);
      const tl = gsap.timeline({ delay: el.closest(".post:first-child") ? delay : 0, scrollTrigger: { trigger: el, start: "top 90%" } });
      tl.from(el, { clipPath: "inset(100% 0% 0% 0% round 14px)", duration: 1.25, ease: "expo.inOut", clearProps: "clipPath" });
      if (img) tl.from(img, { scale: 1.3, duration: 1.5, clearProps: "scale,transform" }, 0.1);
    });
    $$("[data-up]").forEach((el) => {
      gsap.from(el.children.length > 1 ? el.children : el, {
        y: 40, opacity: 0, stagger: 0.07, duration: 1, clearProps: "transform,opacity",
        scrollTrigger: { trigger: el, start: "top 88%" }
      });
    });
  };

  /* ---------- Start ---------- */
  const playing = root.classList.contains("intro");
  const arriving = root.classList.contains("arrive");
  const hero = initHero();
  initLinks();
  initBio();
  initWork();
  initWins();
  initLatest();
  initPage(arriving ? 0.55 : 0.1);

  if (playing && hero) {
    playIntro(hero).catch(() => { curtainDone(); lenis?.start(); });
  } else {
    hero?.settle();
    if (arriving) {
      const label = store.get("arrive");
      store.drop("arrive");
      curtain.classList.add("live");
      curtainWord(label);
      lift(0);
      liftTween(0.95).eventCallback("onComplete", curtainDone);
    }
    if (location.hash) {
      const jump = () => { const t = $(location.hash); if (t) { ScrollTrigger.refresh(); scrollToEl(t, true); } };
      jump();
      addEventListener("load", jump, { once: true });
    }
  }
})();
