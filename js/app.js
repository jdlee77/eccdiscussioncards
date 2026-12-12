(() => {
  "use strict";

  const TOPICS = window.TOPICS;
  const byId = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
  const $ = (s) => document.querySelector(s);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
  const CHECK_SVG = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  // In the single-file build, images are embedded in window.ASSETS.
  const asset = (path) => (window.ASSETS && window.ASSETS[path]) || path;
  const iconSrc = (t) => asset(t.custom ? "assets/icons/custom.svg" : `assets/icons/${t.id}.png`);
  const MAX_LEN = 280;

  // ---------------------------------------------------------------- user-written cards
  const STORE_KEY = "ecc-discussion-cards:custom";
  let customs = loadCustoms();
  function loadCustoms() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
      return Array.isArray(v) ? v.filter((c) => c && byId[c.topic] && typeof c.text === "string") : [];
    } catch { return []; }
  }
  function saveCustoms() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(customs)); return true; }
    catch { return false; }
  }
  // ---------------------------------------------------------------- setup: branding + pop-up text
  // Settings live in the #agency-config block of the file itself.
  //  - Editable file: has Setup. Changes are kept in this browser (per file)
  //    until they are saved into a new editable file.
  //  - Locked staff file ("locked": true): no Setup, so pop-up text can't change.
  const IO = window.CardIO;
  const TIMER_CHOICES = [60, 120, 180, 300, 600];
  const clampSeconds = (n) => (TIMER_CHOICES.includes(+n) ? +n : 120);
  const LOGO_RE = /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
  const MAX_LOGO = 600 * 1024;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function sanitizeSetup(v) {
    v = v && typeof v === "object" ? v : {};
    const notes = {};
    if (v.notes && typeof v.notes === "object") {
      for (const [k, t] of Object.entries(v.notes)) {
        if (!/^[a-z0-9-]{1,60}$/i.test(k) || typeof t !== "string") continue;
        const n = IO.cleanNote(t).slice(0, IO.MAX_NOTE);
        if (n) notes[k] = n;
      }
    }
    const cards = Array.isArray(v.cards) ? v.cards
      .filter((c) => c && byId[c.topic] && typeof c.text === "string" && /^agency-\d+$/.test(c.id))
      .map((c) => ({ id: c.id, topic: c.topic, text: c.text.slice(0, MAX_LEN) })) : [];
    const t = v.timer && typeof v.timer === "object" ? v.timer : null;
    return {
      name: String(v.name || "").trim().slice(0, 80),
      logo: typeof v.logo === "string" && v.logo.length <= MAX_LOGO && LOGO_RE.test(v.logo) ? v.logo : "",
      color: /^#[0-9a-f]{6}$/i.test(v.color || "") ? v.color.toLowerCase() : "",
      popupTitle: String(v.popupTitle || "").trim().slice(0, 40),
      notes,
      cards,
      timer: t ? { auto: !!t.auto, seconds: clampSeconds(t.seconds), sound: t.sound !== false } : null,
    };
  }
  const fileConfig = (() => {
    let raw = {};
    try { raw = JSON.parse(document.getElementById("agency-config")?.textContent || "{}") || {}; } catch { /* ignore */ }
    return {
      locked: raw.locked === true,
      fileId: /^[a-z0-9-]{4,40}$/i.test(raw.fileId || "") ? raw.fileId : "base",
      savedAt: String(raw.savedAt || ""),
      setup: sanitizeSetup(raw),
    };
  })();
  const LOCKED = fileConfig.locked;
  const DRAFT_KEY = `ecc-discussion-cards:setup:${fileConfig.fileId}`;
  const sameSetup = (a, b) => JSON.stringify(sanitizeSetup(a)) === JSON.stringify(sanitizeSetup(b));
  let savedSetup = fileConfig.setup; // what the last saved file holds
  let setup = (() => {
    if (!LOCKED) {
      try {
        const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
        if (d && d.base === fileConfig.savedAt && d.setup) {
          savedSetup = sanitizeSetup(d.saved || fileConfig.setup);
          return sanitizeSetup(d.setup);
        }
      } catch { /* ignore */ }
    }
    return clone(fileConfig.setup);
  })();
  function storeDraft() {
    if (LOCKED) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ base: fileConfig.savedAt, setup, saved: savedSetup })); } catch { /* ignore */ }
  }
  const isDirty = () => !LOCKED && !sameSetup(setup, savedSetup);
  const popupTitle = () => setup.popupTitle || "Agency notes";

  // All cards for a topic: the printed prompts, the agency's cards, then the user's own.
  // Every card has a stable key, used for its pop-up text:
  //   printed: "<topic>-<n>"   agency: "agency-<n>"   user's: "my-<uid>"
  function cardsFor(id) {
    const builtIn = byId[id].prompts.map((text, i) => ({ id, i, text, key: `${id}-${i + 1}` }));
    const ag = setup.cards.filter((c) => c.topic === id)
      .map((c, k) => ({ id, i: 50 + k, text: c.text, key: c.id, agency: true }));
    const agTexts = new Set(ag.map((c) => c.text.toLowerCase()));
    const mine = customs.filter((c) => c.topic === id && !agTexts.has(c.text.toLowerCase()))
      .map((c, k) => ({ id, i: 100 + k, text: c.text, custom: true, uid: c.uid, key: `my-${c.uid}` }));
    return builtIn.concat(ag, mine).map((c) => ({ ...c, note: (setup.notes[c.key] || "").trim() }));
  }
  const allCards = () => TOPICS.flatMap((t) => cardsFor(t.id));
  const hasCards = (id) => cardsFor(id).length > 0;

  // Front face markup, shared by the table, the discard pile, and the writer preview.
  const INFO_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.01"/></svg>';
  function frontHTML(t, text, custom, note = "") {
    const len = text.length + (note ? 40 : 0);
    const size = len > 190 ? "xlong" : len > 130 ? "long" : "";
    return `
      <div class="front-head">
        <div class="tag"><small>CISA.GOV/NCSWIC</small><strong>${esc(t.label)}</strong></div>
        <img class="front-ico" src="${iconSrc(t)}" alt="">
      </div>
      <p class="prompt ${size}">${esc(text)}</p>
      ${note ? `<button type="button" class="note-btn" data-note>${INFO_SVG}<span>${esc(popupTitle())}</span></button>` : ""}
      ${custom ? '<span class="mine-badge">&#9998; Your card</span>' : ""}
      <div class="front-foot${setup.logo ? " has-brand" : ""}">
        ${setup.logo ? `<img class="front-brand" src="${setup.logo}" alt="${esc(setup.name)}">` : ""}
        <img class="front-logo" src="${asset("assets/ncswic-logo.png")}" alt="NCSWIC">
      </div>`;
  }

  const state = {
    selected: new Set(),
    mode: "selected", // "selected" | "random"
    deck: [],
    pos: -1,
    busy: false,
    card: null, // current card element
  };

  // ---------------------------------------------------------------- home
  const list = $("#topic-list");
  TOPICS.forEach((t, i) => {
    const li = document.createElement("li");
    li.style.setProperty("--i", i);
    li.innerHTML = `
      <button type="button" class="topic" aria-pressed="false" data-id="${t.id}"
        style="--c:${t.color};--tint:${t.tint}">
        <span class="ico"><img src="${iconSrc(t)}" alt=""></span>
        <span class="name">${t.name}<br><span class="count"></span></span>
        <span class="check">${CHECK_SVG}</span>
      </button>`;
    list.appendChild(li);
  });

  list.addEventListener("click", (e) => {
    const btn = e.target.closest(".topic");
    if (!btn) return;
    const id = btn.dataset.id;
    state.selected.has(id) ? state.selected.delete(id) : state.selected.add(id);
    btn.classList.remove("pop");
    void btn.offsetWidth;
    btn.classList.add("pop");
    syncPicker();
  });
  $("#select-all").onclick = () => { TOPICS.forEach((t) => hasCards(t.id) && state.selected.add(t.id)); syncPicker(); };
  $("#select-none").onclick = () => { state.selected.clear(); syncPicker(); };

  function syncPicker() {
    let n = 0;
    list.querySelectorAll(".topic").forEach((b) => {
      const id = b.dataset.id;
      const total = cardsFor(id).length;
      const mine = cardsFor(id).filter((c) => c.custom).length;
      b.closest("li").hidden = total === 0;
      if (total === 0) state.selected.delete(id);
      const on = state.selected.has(id);
      b.setAttribute("aria-pressed", on);
      b.querySelector(".count").textContent =
        `${total} card${total === 1 ? "" : "s"}` + (mine && !byId[id].custom ? ` · ${mine} yours` : "");
      if (on) n += total;
    });
    const m = customs.length;
    $("#my-count").textContent = m ? `${m} written` : "";
    const k = state.selected.size;
    $("#start-selected").disabled = k === 0;
    $("#selected-count").textContent = k === 0 ? "Pick a topic" :
      `${k} topic${k > 1 ? "s" : ""} · ${n} cards`;
  }

  $("#start-selected").onclick = () => startGame("selected");
  $("#start-random").onclick = () => startGame("random");

  // ---------------------------------------------------------------- views
  function showView(id) {
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("is-active", v.id === id));
    document.body.classList.toggle("playing", id === "play");
    window.scrollTo(0, 0);
  }

  $("#back-home").onclick = goHome;
  $("#finish-home").onclick = goHome;
  function goHome() {
    stopTimer(true);
    clearTable();
    showView("home");
  }

  // ---------------------------------------------------------------- deck
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildDeck() {
    const ids = state.mode === "random" ? TOPICS.map((t) => t.id) : [...state.selected];
    const cards = [];
    ids.forEach((id) => cards.push(...cardsFor(id)));
    return shuffle(cards);
  }

  async function startGame(mode) {
    state.mode = mode;
    if (prefs.sound) window.Sounds.unlock(); // browsers only allow sound after a tap
    $("#timer-length").value = String(prefs.seconds);
    resetTimer();
    showView("play");
    updateModeLabel();
    await newRound();
  }
  function updateModeLabel() {
    const base = state.mode === "random" ? "Random mode" :
      state.selected.size === 1 ? byId[[...state.selected][0]].name : `${state.selected.size} topics`;
    $("#mode-label").textContent = prefs.auto ? `${base} · ${minutes(prefs.seconds)} timer` : base;
  }

  async function newRound() {
    state.busy = true;
    $("#finish").hidden = true;
    clearTable();
    state.deck = buildDeck();
    state.pos = -1;
    updateCounter();
    renderDrawPile(state.deck.length);
    renderDiscardPile();
    await shuffleAnimation();
    state.busy = false;
    await deal(0, "forward");
  }

  function clearTable() {
    $("#slot").innerHTML = "";
    state.card = null;
    document.querySelectorAll(".confetti").forEach((c) => c.remove());
    $("#roulette").classList.remove("is-on");
  }

  $("#reshuffle").onclick = async () => {
    if (state.busy) return;
    state.busy = true;
    stopTimer(true);
    if (state.card) await returnToPile(state.card);
    state.busy = false;
    await newRound();
  };
  $("#finish-again").onclick = () => newRound();

  // ---------------------------------------------------------------- piles
  const drawPile = $("#draw-pile");
  const discardPile = $("#discard-pile");

  function renderDrawPile(remaining) {
    const n = Math.min(remaining, 7);
    drawPile.innerHTML = "";
    for (let k = 0; k < n; k++) {
      const m = document.createElement("div");
      m.className = "mini";
      m.style.transform = `translate(${k * 1.2}px, ${-k * 2.2}px)`;
      drawPile.appendChild(m);
    }
  }

  function renderDiscardPile() {
    discardPile.innerHTML = "";
    const done = state.deck.slice(0, Math.max(0, state.pos)).slice(-5);
    done.forEach((c, k) => {
      const t = byId[c.id];
      const m = document.createElement("div");
      m.className = "mini";
      const r = ((c.i * 37 + c.id.length * 13) % 14) - 7;
      m.style.cssText = `--tint:${t.tint};--c:${t.color};--tc:${t.labelColor || "#fff"};` +
        `transform:translate(${k}px,${-k * 2}px) rotate(${r}deg)`;
      // only the top card is visible, so only it gets the full face
      if (k === done.length - 1) m.innerHTML = frontHTML(t, c.text, c.custom, c.note);
      discardPile.appendChild(m);
    });
  }

  async function shuffleAnimation() {
    const minis = [...drawPile.children];
    if (reduceMotion || minis.length < 2) return;
    const w = drawPile.offsetWidth;
    for (let round = 0; round < 2; round++) {
      await Promise.all(minis.map((m, k) => {
        const side = k % 2 ? 1 : -1;
        const base = m.style.transform;
        return m.animate([
          { transform: base },
          { transform: `${base} translateX(${side * w * 0.55}px) rotate(${side * 10}deg)`, offset: 0.4 },
          { transform: `${base} translate(${side * w * 0.2}px, ${-8 - k * 3}px) rotate(${side * 3}deg)`, offset: 0.7 },
          { transform: base },
        ], { duration: 650, delay: k * 25, easing: "cubic-bezier(.4,0,.2,1)" }).finished;
      }));
    }
  }

  // FLIP helper: transform that places the slot-sized card over `el`
  function placeOver(el) {
    const s = $("#slot").getBoundingClientRect();
    const p = el.getBoundingClientRect();
    if (!p.width || getComputedStyle(el).display === "none") return null;
    const dx = p.left + p.width / 2 - (s.left + s.width / 2);
    const dy = p.top + p.height / 2 - (s.top + s.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${p.width / s.width})`;
  }

  // ---------------------------------------------------------------- cards
  function makeCard(c) {
    const t = byId[c.id];
    const el = document.createElement("div");
    el.className = "card";
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.style.cssText = `--c:${t.color};--tint:${t.tint};--tc:${t.labelColor || "#fff"}`;
    el.innerHTML = `
      <div class="card-inner">
        <div class="face back"></div>
        <div class="face front">${frontHTML(t, c.text, c.custom, c.note)}</div>
      </div>`;
    setCardLabel(el, false, t, c);
    attachGestures(el);
    return el;
  }

  function setCardLabel(el, flipped, t, c) {
    el.setAttribute("aria-label", flipped ? `${t.name}: ${c.text}` : "Face-down card. Press to flip.");
  }

  function flip(force) {
    const el = state.card;
    if (!el || state.busy) return;
    const on = force ?? !el.classList.contains("is-flipped");
    el.classList.toggle("is-flipped", on);
    const c = state.deck[state.pos];
    setCardLabel(el, on, byId[c.id], c);
    $("#flip span").textContent = on ? "Flip back" : "Flip card";
    if (on) autoStartTimer();
  }

  async function deal(i, dir) {
    state.busy = true;
    stopTimer(true);
    state.pos = i;
    const c = state.deck[i];
    const t = byId[c.id];
    const el = makeCard(c);
    const fromDiscard = dir === "back";
    if (fromDiscard) el.classList.add("is-flipped");
    $("#flip span").textContent = fromDiscard ? "Flip back" : "Flip card";
    $("#slot").appendChild(el);
    state.card = el;

    // update piles first so the animation source is right
    renderDrawPile(state.deck.length - i - 1);
    // moving forward, the discard pile updates when the tossed card lands (see next())
    if (dir !== "forward" || i === 0) renderDiscardPile();
    updateCounter();
    document.documentElement.style.setProperty("--accent", t.color === "#000000" ? "#888" : t.color);

    const source = fromDiscard ? discardPile : drawPile;
    const from = placeOver(source) || (fromDiscard ? "translateX(-120vw) rotate(-20deg)" : "translateY(-30px) scale(.9)");
    await el.animate([
      { transform: `${from} rotate(${fromDiscard ? 6 : -6}deg)`, opacity: placeOver(source) ? 1 : 0 },
      { transform: "translate(0,-18px) scale(1.04) rotate(1deg)", offset: 0.7, opacity: 1 },
      { transform: "none", opacity: 1 },
    ], { duration: reduceMotion ? 1 : 560, easing: "cubic-bezier(.2,.8,.2,1)" }).finished;

    if (!fromDiscard) {
      if (state.mode === "random") await roulette(t);
      else await wait(120);
      state.busy = false;
      flip(true);
    } else {
      $("#flip span").textContent = "Flip back";
      state.busy = false;
      autoStartTimer();
    }
    if (state.mode !== "random") $("#roulette").classList.remove("is-on");
    el.focus({ preventScroll: true });
  }

  async function discard(el, dragX = 0) {
    const to = placeOver(discardPile);
    const start = el.style.transform || "none";
    el.style.transform = "";
    const end = to ? `${to} rotate(${(Math.random() * 14 - 7).toFixed(1)}deg)`
      : `translate(${dragX < 0 ? "-" : ""}130vw, -40px) rotate(${dragX < 0 ? -30 : 30}deg)`;
    await el.animate([
      { transform: start },
      { transform: `translate(${dragX * 0.5}px,-40px) rotate(${dragX < 0 ? -8 : 8}deg) scale(1.03)`, offset: 0.3 },
      { transform: end },
    ], { duration: reduceMotion ? 1 : 520, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" }).finished;
    el.remove();
  }

  async function returnToPile(el) {
    el.classList.remove("is-flipped");
    const to = placeOver(drawPile) || "translateX(-130vw)";
    const start = el.style.transform || "none";
    el.style.transform = "";
    await wait(reduceMotion ? 0 : 250);
    await el.animate([{ transform: start }, { transform: `${to} rotate(-4deg)` }],
      { duration: reduceMotion ? 1 : 480, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" }).finished;
    el.remove();
  }

  async function next(dragX) {
    if (state.busy || !state.card) return;
    state.busy = true;
    const el = state.card;
    state.card = null;
    if (state.pos >= state.deck.length - 1) {
      state.pos = state.deck.length;
      await discard(el, dragX ?? -1);
      renderDiscardPile();
      updateCounter();
      state.busy = false;
      finish();
      return;
    }
    const p = discard(el, dragX ?? -1).then(renderDiscardPile);
    await wait(140);
    state.busy = false;
    await Promise.all([p, deal(state.pos + 1, "forward")]);
  }

  async function prev() {
    if (state.busy || state.pos <= 0 || !state.card) return;
    state.busy = true;
    const el = state.card;
    state.card = null;
    const i = state.pos - 1;
    state.pos = i; // so the discard pile no longer shows the card we pull back
    renderDiscardPile();
    await returnToPile(el);
    state.busy = false;
    await deal(i, "back");
  }

  function updateCounter() {
    const n = state.deck.length;
    const shown = Math.min(state.pos + 1, n);
    $("#counter").textContent = `${Math.max(shown, 0)} / ${n}`;
    $("#progress-bar").style.width = n ? `${(shown / n) * 100}%` : "0";
    $("#prev").disabled = state.pos <= 0 || state.pos >= n;
    $("#next").disabled = state.pos >= n;
    $("#flip").disabled = state.pos >= n;
  }

  // ---------------------------------------------------------------- random-mode roulette
  async function roulette(target) {
    const box = $("#roulette");
    const name = $("#roulette-name");
    box.classList.add("is-on");
    name.classList.remove("landed");
    const ticks = reduceMotion ? 0 : 16;
    let k = Math.floor(Math.random() * TOPICS.length);
    for (let s = 0; s < ticks; s++) {
      k = (k + 1) % TOPICS.length;
      paintRoulette(TOPICS[k]);
      await wait(35 + s * s * 0.6);
    }
    paintRoulette(target);
    void name.offsetWidth;
    name.classList.add("landed");
    await wait(260);
  }
  function paintRoulette(t) {
    const name = $("#roulette-name");
    name.textContent = t.label.length > 16 ? t.name.replace(/\s*\(.*\)/, "") : t.label;
    name.style.setProperty("--rc", t.color);
    name.style.setProperty("--rt", t.labelColor || "#fff");
  }

  // ---------------------------------------------------------------- finish + confetti
  function finish() {
    $("#flip span").textContent = "Flip card";
    $("#finish-text").textContent =
      `You worked through all ${state.deck.length} card${state.deck.length > 1 ? "s" : ""}. Great discussion!`;
    $("#finish").hidden = false;
    $("#roulette").classList.remove("is-on");
    if (reduceMotion) return;
    const colors = TOPICS.map((t) => t.color).concat("#ffffff");
    const table = $("#table");
    for (let k = 0; k < 70; k++) {
      const p = document.createElement("div");
      p.className = "confetti";
      p.style.background = colors[k % colors.length];
      table.appendChild(p);
      const ang = Math.random() * Math.PI * 2;
      const dist = 160 + Math.random() * 320;
      p.animate([
        { transform: "translate(-50%,-50%) rotate(0)", opacity: 1 },
        { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist - 120}px) rotate(${Math.random() * 720}deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${Math.cos(ang) * dist * 1.1}px, ${Math.sin(ang) * dist + 220}px) rotate(${Math.random() * 1080}deg)`, opacity: 0 },
      ], { duration: 1800 + Math.random() * 900, easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" })
        .finished.then(() => p.remove());
    }
  }

  // ---------------------------------------------------------------- input
  $("#flip").onclick = () => flip();
  $("#next").onclick = () => next();
  $("#prev").onclick = () => prev();

  document.addEventListener("keydown", (e) => {
    if (!$("#play").classList.contains("is-active")) return;
    if (document.querySelector("dialog[open]")) return; // the dialog handles its own keys
    if (e.target.matches("select")) return;
    const onButton = e.target.matches("button, a, input, textarea");
    if (e.key === "i" || e.key === "I") { if (!e.target.matches("input, textarea")) openNoteForCurrent(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    else if ((e.key === " " || e.key === "Enter") && !onButton) { e.preventDefault(); flip(); }
    else if (e.key === "Escape") goHome();
  });

  function attachGestures(el) {
    let x0 = null, y0 = 0, dx = 0, id = null;
    el.addEventListener("pointerdown", (e) => {
      if (state.busy || e.button > 0 || e.target.closest("a, button")) return;
      x0 = e.clientX; y0 = e.clientY; dx = 0; id = e.pointerId;
      el.setPointerCapture(id);
    });
    el.addEventListener("pointermove", (e) => {
      if (x0 === null || e.pointerId !== id) return;
      dx = e.clientX - x0;
      const dy = (e.clientY - y0) * 0.2;
      if (Math.abs(dx) > 6) el.classList.add("is-dragging");
      el.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
    });
    const end = (e) => {
      if (x0 === null || e.pointerId !== id) return;
      x0 = null;
      el.classList.remove("is-dragging");
      if (Math.abs(dx) < 6) { el.style.transform = ""; flip(); return; }
      if (dx < -90) { next(dx); return; }
      if (dx > 90 && state.pos > 0) { prev(); return; }
      const start = el.style.transform;
      el.style.transform = "";
      el.animate([{ transform: start }, { transform: "none" }], { duration: 400, easing: "cubic-bezier(.34,1.56,.64,1)" });
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  // ---------------------------------------------------------------- timer
  // Timed mode (set on the home screen): the timer starts by itself when a
  // card is turned face up. Otherwise it starts when you tap it.
  const PREFS_KEY = "ecc-discussion-cards:prefs";
  const prefs = (() => {
    const base = setup.timer || { auto: false, seconds: 120, sound: true };
    try {
      const v = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
      // sounds are on unless someone turned them off (the old "chime" setting was off by default, so it's ignored)
      if (v && typeof v === "object") return { auto: !!v.auto, seconds: clampSeconds(v.seconds), sound: v.sound !== false };
    } catch { /* ignore */ }
    return { ...base };
  })();
  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
  }
  const minutes = (sec) => `${sec / 60} min`;

  const timedOn = $("#timed-on");
  const timedSound = $("#timed-sound");
  function syncTimedUI() {
    timedOn.checked = prefs.auto;
    timedSound.checked = prefs.sound;
    const sb = $("#sound-btn");
    sb.setAttribute("aria-pressed", String(prefs.sound));
    sb.setAttribute("aria-label", prefs.sound ? "Timer sounds on" : "Timer sounds off");
    sb.classList.toggle("muted", !prefs.sound);
    $("#timed").classList.toggle("is-on", prefs.auto);
    document.querySelectorAll('input[name="timed-len"]').forEach((r) => {
      r.checked = +r.value === prefs.seconds;
      r.disabled = !prefs.auto;
    });
    $("#timed-desc").textContent = prefs.auto
      ? `${minutes(prefs.seconds)} per card, starts when the card is flipped`
      : "Off: start the timer yourself";
    $("#timer-length").value = String(prefs.seconds);
  }
  timedOn.onchange = () => { prefs.auto = timedOn.checked; savePrefs(); syncTimedUI(); };
  function setSound(on) {
    prefs.sound = on;
    savePrefs();
    syncTimedUI();
    if (on) { window.Sounds.unlock(); window.Sounds.playNow("warn"); } // a preview, played during the tap
  }
  timedSound.onchange = () => setSound(timedSound.checked);
  $("#sound-btn").onclick = () => setSound(!prefs.sound);
  // Keep audio unlocked: iPhones and iPads only allow it to start during a tap or key press.
  ["pointerdown", "touchend", "keydown"].forEach((ev) =>
    document.addEventListener(ev, () => { if (prefs.sound) window.Sounds.unlock(); }, { capture: true, passive: true }));
  document.querySelectorAll('input[name="timed-len"]').forEach((r) => {
    r.onchange = () => { prefs.seconds = +r.value; savePrefs(); syncTimedUI(); };
  });

  const CIRC = 97.4;
  const timer = { left: 0, total: 0, id: null };
  // "time is low" point: 15 seconds for short timers, 30 for 3 minutes or more
  const warnAt = () => (timer.total >= 180 ? 30 : 15);
  const sound = (name) => { if (prefs.sound) window.Sounds.playNow(name); };
  const timerEl = $("#timer");
  const ring = $("#timer-ring");

  function paintTimer() {
    const s = Math.max(0, timer.left);
    $("#timer-text").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    ring.style.strokeDashoffset = timer.total ? CIRC * (1 - s / timer.total) : 0;
    timerEl.classList.toggle("warn", !!timer.id && s <= warnAt() && s > 0);
  }
  function resetTimer() {
    timer.total = timer.left = +$("#timer-length").value;
    timerEl.classList.remove("done", "warn", "running");
    state.card?.classList.remove("time-up");
    paintTimer();
    $("#timer-btn").setAttribute("aria-label", `Start a ${timer.total / 60} minute discussion timer`);
  }
  function stopTimer(reset) {
    clearInterval(timer.id);
    timer.id = null;
    timerEl.classList.remove("running");
    if (reset) resetTimer();
  }
  function startTimer() {
    if (timer.id || timer.left <= 0) return;
    timerEl.classList.add("running");
    timerEl.classList.remove("done");
    $("#timer-btn").setAttribute("aria-label", "Pause timer");
    if (!reduceMotion) timerEl.animate([{ transform: "scale(1.25)" }, { transform: "none" }], { duration: 400, easing: "cubic-bezier(.34,1.56,.64,1)" });
    timer.id = setInterval(() => {
      timer.left--;
      paintTimer();
      if (timer.left === warnAt()) {
        sound("warn");
        if (!reduceMotion) timerEl.animate([{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 500, iterations: 2 });
      } else if (timer.left > 0 && timer.left <= 5) sound("tick");
      if (timer.left <= 0) {
        stopTimer(false);
        timerEl.classList.add("done");
        state.card?.classList.add("time-up");
        $("#timer-btn").setAttribute("aria-label", "Time is up. Reset timer");
        sound("buzzer");
      }
    }, 1000);
  }
  // In timed mode, start counting the first time a card shows its face.
  function autoStartTimer() {
    if (prefs.auto && !timer.id && timer.left === timer.total) startTimer();
  }
  $("#timer-btn").onclick = () => {
    if (timerEl.classList.contains("done")) return resetTimer();
    if (timer.id) { stopTimer(false); $("#timer-btn").setAttribute("aria-label", "Resume timer"); return; }
    startTimer();
  };
  $("#timer-length").onchange = () => {
    prefs.seconds = clampSeconds($("#timer-length").value);
    savePrefs();
    syncTimedUI();
    stopTimer(true);
    updateModeLabel();
    if (state.card?.classList.contains("is-flipped")) autoStartTimer();
  };

  // ---------------------------------------------------------------- writer (user-made cards)
  const writer = $("#writer");
  const wText = $("#w-text");
  const wTopics = $("#w-topics");
  const wPreview = $("#w-preview");
  const myList = $("#my-list");
  const writerState = { topic: null, editing: null };

  TOPICS.forEach((t) => {
    const lab = document.createElement("label");
    lab.className = "w-topic";
    lab.style.cssText = `--c:${t.color};--tint:${t.tint};--tc:${t.labelColor || "#fff"}`;
    lab.innerHTML = `<input type="radio" name="w-topic" value="${t.id}">
      <img src="${iconSrc(t)}" alt=""><span>${esc(t.custom ? t.name : t.label === "EMERGENCY COMMUNICATIONS ECOSYSTEMS" ? "Ecosystems" : t.label)}</span>`;
    wTopics.appendChild(lab);
  });
  wTopics.addEventListener("change", (e) => {
    writerState.topic = e.target.value;
    paintPreview(true);
  });

  function paintPreview(bump) {
    const t = byId[writerState.topic];
    const text = wText.value.trim();
    wPreview.style.cssText = `--c:${t.color};--tint:${t.tint};--tc:${t.labelColor || "#fff"}`;
    wPreview.innerHTML = frontHTML(t, text || "Your discussion prompt will appear here…", true);
    wPreview.classList.toggle("is-empty", !text);
    $("#w-chars").textContent = `${wText.value.length} / ${MAX_LEN}`;
    $("#w-chars").classList.toggle("near", wText.value.length > MAX_LEN - 30);
    if (bump && !reduceMotion) {
      wPreview.animate([{ transform: "rotateY(0)" }, { transform: "rotateY(-14deg) scale(.97)" }, { transform: "none" }],
        { duration: 450, easing: "cubic-bezier(.34,1.56,.64,1)" });
    }
  }
  wText.addEventListener("input", () => { $("#w-error").textContent = ""; paintPreview(false); });

  function setTopic(id) {
    writerState.topic = id;
    wTopics.querySelector(`input[value="${id}"]`).checked = true;
  }

  function openWriter() {
    resetForm();
    setStatus("");
    renderMyList();
    writer.showModal();
    if (!reduceMotion) writer.animate([{ opacity: 0, transform: "translateY(24px) scale(.97)" }, { opacity: 1, transform: "none" }],
      { duration: 350, easing: "cubic-bezier(.2,.8,.2,1)" });
    wText.focus();
  }
  function closeWriter() {
    writer.close();
    syncPicker();
  }
  $("#write-card").onclick = openWriter;
  $("#writer-close").onclick = closeWriter;
  writer.addEventListener("cancel", () => setTimeout(syncPicker));
  writer.addEventListener("click", (e) => { if (e.target === writer) closeWriter(); });

  function resetForm() {
    writerState.editing = null;
    wText.value = "";
    // keep the last topic used, or the first selected topic, or "My Cards"
    const first = [...state.selected][0];
    setTopic(writerState.topic || first || "custom");
    $("#w-save span").textContent = "Add to deck";
    $("#w-cancel-edit").hidden = true;
    $("#w-error").textContent = "";
    myList.querySelectorAll(".is-editing").forEach((li) => li.classList.remove("is-editing"));
    paintPreview(false);
  }
  $("#w-cancel-edit").onclick = () => { resetForm(); wText.focus(); };

  $("#writer-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = wText.value.trim().replace(/\s+/g, " ");
    if (text.length < 5) {
      $("#w-error").textContent = "Write a prompt of at least a few words.";
      wText.focus();
      if (!reduceMotion) wText.animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "none" }], { duration: 300 });
      return;
    }
    let uid;
    if (writerState.editing) {
      const c = customs.find((x) => x.uid === writerState.editing);
      c.text = text; c.topic = writerState.topic; c.updated = Date.now();
      uid = c.uid;
    } else {
      uid = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      customs.push({ uid, topic: writerState.topic, text, created: Date.now() });
    }
    if (!saveCustoms()) $("#w-error").textContent = "Your browser blocked saving, so this card will be lost when you close the page.";
    state.selected.add(writerState.topic);
    renderMyList(uid);
    syncPicker();
    await flyPreviewTo(myList.querySelector(`[data-uid="${uid}"]`));
    const topic = writerState.topic;
    resetForm();
    setTopic(topic);
    paintPreview(false);
    wText.focus();
  });

  // The preview card shrinks and flies into its spot in the "Your cards" list.
  async function flyPreviewTo(target) {
    if (!target || reduceMotion) return;
    const from = wPreview.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const ghost = wPreview.cloneNode(true);
    const d = writer.getBoundingClientRect();
    ghost.classList.add("ghost");
    ghost.style.left = `${from.left - d.left + writer.scrollLeft}px`;
    ghost.style.top = `${from.top - d.top + writer.scrollTop}px`;
    ghost.style.width = `${from.width}px`;
    ghost.style.height = `${from.height}px`;
    writer.appendChild(ghost);
    target.style.opacity = "0";
    const dx = to.left + 28 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    await ghost.animate([
      { transform: "none", opacity: 1 },
      { transform: `translate(${dx * 0.3}px, ${dy * 0.3 - 40}px) rotate(-8deg) scale(.6)`, opacity: 1, offset: 0.4 },
      { transform: `translate(${dx}px, ${dy}px) rotate(0) scale(.12)`, opacity: 0.2 },
    ], { duration: 700, easing: "cubic-bezier(.5,0,.3,1)" }).finished;
    ghost.remove();
    target.style.opacity = "";
    target.animate([{ transform: "scale(.9)", background: "#fff6c8" }, { transform: "none", background: "#fff" }],
      { duration: 900, easing: "cubic-bezier(.34,1.56,.64,1)" });
  }

  function renderMyList() {
    myList.innerHTML = "";
    $("#my-empty").hidden = customs.length > 0;
    $("#w-count").textContent = customs.length ? `(${customs.length})` : "";
    $("#export-json").disabled = $("#export-csv").disabled = customs.length === 0;
    [...customs].reverse().forEach((c) => {
      const t = byId[c.topic];
      const li = document.createElement("li");
      li.dataset.uid = c.uid;
      li.style.cssText = `--c:${t.color};--tint:${t.tint}`;
      if (c.uid === writerState.editing) li.classList.add("is-editing");
      li.innerHTML = `
        <span class="my-ico"><img src="${iconSrc(t)}" alt=""></span>
        <span class="my-text"><small>${esc(t.label)}</small>${esc(c.text)}</span>
        <span class="my-actions">
          <button type="button" class="mini-btn" data-act="edit">Edit</button>
          <button type="button" class="mini-btn danger" data-act="delete">Delete</button>
        </span>`;
      myList.appendChild(li);
    });
  }

  // ---------------------------------------------------------------- export / import
  const ioStatus = $("#io-status");

  function setStatus(msg, kind) {
    ioStatus.textContent = msg;
    ioStatus.className = `io-status ${kind || ""}`;
    if (msg && !reduceMotion) ioStatus.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 300 });
  }

  function download(text, name, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const stamp = () => new Date().toISOString().slice(0, 10);

  $("#export-json").onclick = () => {
    download(IO.toJSON(customs, TOPICS), `ecc-discussion-cards-${stamp()}.json`, "application/json");
    setStatus(`Exported ${customs.length} card${customs.length === 1 ? "" : "s"} as JSON.`, "ok");
  };
  $("#export-csv").onclick = () => {
    download(IO.toCSV(customs, TOPICS), `ecc-discussion-cards-${stamp()}.csv`, "text/csv;charset=utf-8");
    setStatus(`Exported ${customs.length} card${customs.length === 1 ? "" : "s"} as CSV.`, "ok");
  };
  $("#csv-template").onclick = () => {
    download(IO.csvTemplate(TOPICS), "ecc-discussion-cards-template.csv", "text/csv;charset=utf-8");
    setStatus("Downloaded the template. Put one card per row, then import the file.", "ok");
  };

  $("#import-btn").onclick = () => $("#import-file").click();
  $("#import-file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) importFile(f);
  };

  async function importFile(file) {
    if (!/\.(json|csv|txt)$/i.test(file.name) && !/json|csv|text/.test(file.type)) {
      return setStatus(`“${file.name}” isn’t a JSON or CSV file.`, "err");
    }
    if (file.size > 1024 * 1024) return setStatus("That file is over 1 MB, which is too big for a card file.", "err");
    let result;
    try {
      result = IO.importText(await file.text(), file.name, TOPICS, customs);
    } catch (err) {
      return setStatus(err.message, "err");
    }
    const now = Date.now();
    const fresh = result.cards.map((c, k) => ({
      uid: now.toString(36) + k.toString(36) + Math.random().toString(36).slice(2, 6),
      topic: c.topic, text: c.text, created: now,
    }));
    customs = customs.concat(fresh);
    const saved = saveCustoms();
    renderMyList();
    syncPicker();
    setStatus(IO.summarize(result.report) + (saved ? "" : " Your browser blocked saving, so these will be lost when you close the page."),
      result.report.added ? "ok" : "warn");
    // new cards deal into the list one after another
    if (!reduceMotion) {
      fresh.slice(0, 25).forEach((c, k) => {
        const li = myList.querySelector(`[data-uid="${c.uid}"]`);
        li?.animate([{ opacity: 0, transform: "translateY(-14px) rotate(-2deg) scale(.96)" }, { opacity: 1, transform: "none" }],
          { duration: 420, delay: k * 60, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "backwards" });
      });
    }
  }

  // drag a file anywhere onto the dialog
  let dragDepth = 0;
  const dropZone = $("#drop-zone");
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  writer.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; dropZone.classList.add("is-on"); });
  writer.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  writer.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; dropZone.classList.remove("is-on"); } });
  writer.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dropZone.classList.remove("is-on");
    const f = e.dataTransfer.files[0];
    if (f) importFile(f);
  });

  myList.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const li = btn.closest("li");
    const c = customs.find((x) => x.uid === li.dataset.uid);
    if (!c) return;
    if (btn.dataset.act === "edit") {
      writerState.editing = c.uid;
      setTopic(c.topic);
      wText.value = c.text;
      $("#w-save span").textContent = "Save changes";
      $("#w-cancel-edit").hidden = false;
      myList.querySelectorAll(".is-editing").forEach((x) => x.classList.remove("is-editing"));
      li.classList.add("is-editing");
      paintPreview(true);
      wText.focus();
      writer.querySelector(".writer-body").scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
      return;
    }
    // delete: two-step confirm
    if (!btn.classList.contains("confirm")) {
      btn.classList.add("confirm");
      btn.textContent = "Confirm?";
      setTimeout(() => { if (btn.isConnected) { btn.classList.remove("confirm"); btn.textContent = "Delete"; } }, 3000);
      return;
    }
    if (!reduceMotion) {
      await li.animate([{ transform: "none", opacity: 1 }, { transform: "translateX(60px) rotate(4deg)", opacity: 0 }],
        { duration: 300, easing: "ease-in", fill: "forwards" }).finished;
    }
    customs = customs.filter((x) => x.uid !== c.uid);
    saveCustoms();
    if (writerState.editing === c.uid) resetForm();
    renderMyList();
    syncPicker();
  });

  // ---------------------------------------------------------------- branding
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  function statusIn(el, msg, kind) {
    el.textContent = msg;
    el.className = `io-status ${kind || ""}`;
    if (msg && !reduceMotion) el.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 300 });
  }
  const showImg = (img, src) => { img.hidden = !src; if (src) img.src = src; else img.removeAttribute("src"); };

  function applyBranding() {
    const name = setup.name;
    document.documentElement.style.setProperty("--brand", setup.color || "#000066");
    document.title = name ? `${name} · ECC Discussion Cards` : "ECC Discussion Cards";
    $("#brand-banner").hidden = !name && !setup.logo;
    $("#brand-banner-name").textContent = name || "Your agency";
    showImg($("#brand-banner-logo"), setup.logo);
    showImg($("#play-logo"), setup.logo);
    $("#brand-credit").hidden = !name;
    $("#brand-credit").textContent = name ? `Pop-up text from ${name} · ` : "";
    const dot = $("#setup-dirty-dot");
    if (dot) dot.hidden = !isDirty();
  }

  // ---------------------------------------------------------------- pop-up notes (game board)
  const notePop = $("#note-pop");
  let noteOrigin = null;

  // Plain text in, safe HTML out: blank lines make paragraphs, "- " lines make bullets.
  function noteHTML(text) {
    return text.split(/\n\s*\n/).map((block) => {
      const lines = block.split("\n");
      const isList = (l) => /^\s*([-*•])\s+/.test(l);
      const out = [];
      let list = [];
      const flush = () => { if (list.length) { out.push(`<ul>${list.map((l) => `<li>${esc(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`); list = []; } };
      let para = [];
      const flushPara = () => { if (para.length) { out.push(`<p>${para.map(esc).join("<br>")}</p>`); para = []; } };
      for (const l of lines) {
        if (isList(l)) { flushPara(); list.push(l); } else { flush(); para.push(l); }
      }
      flushPara(); flush();
      return out.join("");
    }).join("");
  }

  function openNote(card, fromEl) {
    if (!card || !card.note) return;
    const t = byId[card.id];
    $("#note-pop-title").textContent = popupTitle();
    $("#note-pop-topic").textContent = t.custom ? t.name : t.label;
    showImg($("#note-pop-logo"), setup.logo);
    $("#note-pop-body").innerHTML = noteHTML(card.note);
    $("#note-pop-foot").textContent = setup.name ? `From ${setup.name}` : "";
    notePop.style.setProperty("--c", t.color);
    notePop.showModal();
    $("#note-pop-body").scrollTop = 0;
    noteOrigin = fromEl || null;
    if (!reduceMotion) {
      const r = notePop.getBoundingClientRect();
      const o = fromEl?.getBoundingClientRect();
      const dx = o ? o.left + o.width / 2 - (r.left + r.width / 2) : 0;
      const dy = o ? o.top + o.height / 2 - (r.top + r.height / 2) : 40;
      notePop.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0 },
        { transform: "translate(0, -6px) scale(1.02)", opacity: 1, offset: 0.7 },
        { transform: "none", opacity: 1 },
      ], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
  async function closeNote() {
    if (!notePop.open) return;
    if (!reduceMotion) {
      await notePop.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(16px) scale(.94)", opacity: 0 }],
        { duration: 200, easing: "ease-in" }).finished;
    }
    notePop.close();
    noteOrigin?.focus?.({ preventScroll: true });
  }
  $("#note-pop-close").onclick = closeNote;
  notePop.addEventListener("cancel", (e) => { e.preventDefault(); closeNote(); });
  notePop.addEventListener("click", (e) => { if (e.target === notePop) closeNote(); });

  function openNoteForCurrent() {
    const c = state.deck[state.pos];
    if (!c || !c.note || !state.card?.classList.contains("is-flipped")) return;
    openNote(c, state.card.querySelector(".note-btn"));
  }
  $("#slot").addEventListener("click", (e) => {
    const btn = e.target.closest(".note-btn");
    if (!btn) return;
    e.stopPropagation();
    openNoteForCurrent();
  });

  // ---------------------------------------------------------------- setup view
  if (LOCKED) {
    document.body.classList.add("locked");
    $("#setup-open").remove();
    $("#setup").remove();
  } else {
    const tabs = ["brand", "notes", "save"];
    let notesDraftTimer = null;
    const changed = (deferStore) => {
      if (deferStore) { clearTimeout(notesDraftTimer); notesDraftTimer = setTimeout(storeDraft, 400); } else storeDraft();
      applyBranding();
      renderSaveState();
    };

    function renderSaveState() {
      const dirty = isDirty();
      const el = $("#save-state");
      el.textContent = dirty ? "Unsaved changes (kept in this browser)" : fileConfig.savedAt || !sameSetup(setup, {}) ? "All changes saved to a file" : "";
      el.classList.toggle("dirty", dirty);
      const n = allCards().filter((c) => c.note).length;
      $("#notes-count").textContent = n ? n : "";
    }

    function selectTab(name, focus) {
      tabs.forEach((t) => {
        const on = t === name;
        const tab = $(`#tab-${t}`);
        tab.setAttribute("aria-selected", on);
        tab.tabIndex = on ? 0 : -1;
        $(`#panel-${t}`).hidden = !on;
        if (on) {
          if (focus) tab.focus();
          const ink = $("#tab-ink");
          ink.style.width = `${tab.offsetWidth}px`;
          ink.style.transform = `translateX(${tab.offsetLeft}px)`;
          if (!reduceMotion) $(`#panel-${t}`).animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "ease-out" });
        }
      });
      if (name === "notes") renderNoteList();
      if (name === "save") renderSaveTab();
    }
    tabs.forEach((t, i) => {
      const tab = $(`#tab-${t}`);
      tab.onclick = () => selectTab(t);
      tab.onkeydown = (e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length], true); }
      };
    });

    $("#setup-open").onclick = () => {
      showView("setup");
      renderBrandForm();
      renderSaveState();
      selectTab("brand");
    };
    $("#setup-done").onclick = async () => {
      if (isDirty()) {
        const choice = await promptSave("Your changes are kept in this browser for now. Save an editable file so you can keep editing later, on any computer.");
        if (choice === "cancel") return;
        if (choice === "save" && !(await saveFile(false))) return;
      }
      showView("home");
      syncPicker();
    };
    window.addEventListener("beforeunload", (e) => {
      if (isDirty()) { e.preventDefault(); e.returnValue = ""; }
    });

    // ---------- 1. branding
    const SWATCHES = ["#000066", "#c90000", "#005288", "#5e9732", "#4f1e6b", "#8c1d5a", "#b35c00", "#222222"];
    SWATCHES.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.setAttribute("role", "radio");
      b.dataset.color = c;
      b.style.background = c;
      b.setAttribute("aria-label", c);
      b.onclick = () => { setup.color = c; renderBrandForm(); changed(); };
      $("#swatches").appendChild(b);
    });
    $("#brand-color").oninput = (e) => { setup.color = e.target.value.toLowerCase(); renderBrandForm(true); changed(); };
    $("#brand-name").oninput = (e) => { setup.name = e.target.value.slice(0, 80); renderPreview(); changed(true); };
    $("#brand-name").onchange = (e) => { setup.name = e.target.value.trim().slice(0, 80); changed(); };

    function renderBrandForm(keepPicker) {
      $("#brand-name").value = setup.name;
      const color = setup.color || "#000066";
      if (!keepPicker) $("#brand-color").value = color;
      document.querySelectorAll(".swatch").forEach((b) => b.setAttribute("aria-checked", b.dataset.color === color));
      showImg($("#logo-preview"), setup.logo);
      $("#logo-empty").hidden = !!setup.logo;
      $("#logo-remove").hidden = !setup.logo;
      renderPreview();
    }
    function renderPreview() {
      $("#pv-name").textContent = setup.name || "Your agency";
      showImg($("#pv-logo"), setup.logo);
      showImg($("#pv-pop-logo"), setup.logo);
      $("#pv-pop-title").textContent = popupTitle();
    }

    // Logos are shrunk to fit 480 x 240 so the saved files stay small.
    async function readLogo(file) {
      if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
        if (file.size > 200 * 1024) throw new Error("That SVG is over 200 KB. Try a simpler file or a PNG.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return `data:image/svg+xml;base64,${btoa(bin)}`;
      }
      if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error("Use a PNG, JPG, or SVG image.");
      if (file.size > 15 * 1024 * 1024) throw new Error("That image is over 15 MB.");
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Couldn't read that image.")); i.src = url; });
        const scale = Math.min(1, 480 / img.naturalWidth, 240 / img.naturalHeight);
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const cv = Object.assign(document.createElement("canvas"), { width: w, height: h });
        cv.getContext("2d").drawImage(img, 0, 0, w, h);
        let out = cv.toDataURL("image/png");
        if (out.length > MAX_LOGO) {
          const ctx = cv.getContext("2d");
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, w, h);
          out = cv.toDataURL("image/jpeg", 0.85);
        }
        if (out.length > MAX_LOGO) throw new Error("That image is too detailed to use as a logo. Try a simpler one.");
        return out;
      } finally { URL.revokeObjectURL(url); }
    }
    async function useLogo(file) {
      try {
        setup.logo = await readLogo(file);
        statusIn($("#logo-status"), "Logo added. It appears on the home screen, the cards, and the pop-ups.", "ok");
        renderBrandForm();
        changed();
        if (!reduceMotion) $("#logo-preview").animate([{ transform: "scale(.6) rotate(-6deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 450, easing: "cubic-bezier(.34,1.56,.64,1)" });
      } catch (err) {
        statusIn($("#logo-status"), err.message, "err");
      }
    }
    $("#logo-choose").onclick = () => $("#logo-file").click();
    $("#logo-drop").onclick = () => $("#logo-file").click();
    $("#logo-file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) useLogo(f); };
    $("#logo-remove").onclick = () => { setup.logo = ""; statusIn($("#logo-status"), ""); renderBrandForm(); changed(); };
    dropTarget($("#logo-drop"), null, useLogo);

    // ---------- 2. pop-up text
    $("#popup-title").oninput = (e) => { setup.popupTitle = e.target.value.slice(0, 40); renderPreview(); changed(true); };
    const topicSel = $("#notes-topic");
    function fillTopicSelect() {
      const cur = topicSel.value;
      topicSel.innerHTML = `<option value="">All topics</option>` + TOPICS.filter((t) => hasCards(t.id))
        .map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("");
      topicSel.value = [...topicSel.options].some((o) => o.value === cur) ? cur : "";
    }
    ["input", "change"].forEach((ev) => {
      $("#notes-search").addEventListener(ev, () => renderNoteList(true));
      topicSel.addEventListener(ev, () => renderNoteList(true));
      $("#notes-empty-only").addEventListener(ev, () => renderNoteList(true));
    });

    const grow = (ta) => { ta.style.height = "auto"; ta.style.height = `${Math.min(ta.scrollHeight + 2, 420)}px`; };
    function renderNoteList(filterOnly) {
      if (!filterOnly) { fillTopicSelect(); $("#popup-title").value = setup.popupTitle; }
      const q = $("#notes-search").value.trim().toLowerCase();
      const topic = topicSel.value;
      const emptyOnly = $("#notes-empty-only").checked;
      const cards = allCards().filter((c) => (!topic || c.id === topic) &&
        (!q || c.text.toLowerCase().includes(q) || (setup.notes[c.key] || "").toLowerCase().includes(q)) &&
        (!emptyOnly || !(setup.notes[c.key] || "").trim()));
      const list = $("#note-list");
      list.innerHTML = "";
      cards.forEach((c, k) => {
        const t = byId[c.id];
        const li = document.createElement("li");
        li.className = "note-item";
        li.style.cssText = `--c:${t.color};--tint:${t.tint};--tc:${t.labelColor || "#fff"};--i:${Math.min(k, 12)}`;
        const val = setup.notes[c.key] || "";
        li.classList.toggle("has-note", !!val.trim());
        li.innerHTML = `
          <div class="note-card">
            <span class="note-tag">${esc(t.custom ? t.name : t.label)}</span>
            <p>${esc(c.text)}</p>
            <small>${esc(c.key)}${c.agency ? " · agency card" : c.custom ? " · written in this browser" : ""}</small>
          </div>
          <div class="note-edit">
            <label class="sr-only" for="note-${c.key}">Pop-up text for: ${esc(c.text)}</label>
            <textarea id="note-${c.key}" rows="3" maxlength="${IO.MAX_NOTE}"
              placeholder="Free text staff will see in the pop-up: the SOP number, where the binder is, who to call…"></textarea>
            <div class="note-meta">
              <span class="note-chars">${val.length} / ${IO.MAX_NOTE}</span>
              <button type="button" class="mini-btn" data-preview ${val.trim() ? "" : "disabled"}>Preview pop-up</button>
            </div>
          </div>`;
        const ta = li.querySelector("textarea");
        ta.value = val;
        ta.addEventListener("input", () => {
          if (ta.value.trim()) setup.notes[c.key] = ta.value; else delete setup.notes[c.key];
          li.classList.toggle("has-note", !!ta.value.trim());
          li.querySelector(".note-chars").textContent = `${ta.value.length} / ${IO.MAX_NOTE}`;
          li.querySelector("[data-preview]").disabled = !ta.value.trim();
          grow(ta);
          changed(true);
        });
        ta.addEventListener("blur", () => {
          const cleaned = IO.cleanNote(ta.value);
          if (cleaned !== ta.value) { ta.value = cleaned; ta.dispatchEvent(new Event("input")); }
        });
        li.querySelector("[data-preview]").onclick = (e) => openNote({ ...c, note: IO.cleanNote(ta.value) }, e.currentTarget);
        list.appendChild(li);
        requestAnimationFrame(() => grow(ta));
      });
      $("#note-list-empty").hidden = cards.length > 0;
    }

    $("#notes-download").onclick = () => {
      const cards = allCards().map((c) => ({ key: c.key, topic: c.id, text: c.text }));
      download(IO.notesCSV(cards, setup.notes, TOPICS), `${slug(setup.name) || "ecc"}-popup-text.csv`, "text/csv;charset=utf-8");
      statusIn($("#notes-status"), `Downloaded a spreadsheet with ${cards.length} cards. Type in the popup_text column (line breaks are fine), save it, then upload it here.`, "ok");
    };
    $("#notes-upload").onclick = () => $("#notes-file").click();
    $("#notes-file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) importNotesFile(f); };
    dropTarget($("#panel-notes"), $("#notes-drop"), importNotesFile);

    async function importNotesFile(file) {
      const st = $("#notes-status");
      if (file.size > 5 * 1024 * 1024) return statusIn(st, "That file is over 5 MB, which is too big for this spreadsheet.", "err");
      let result;
      try {
        const rows = await window.SheetReader.readSheetFile(file);
        result = IO.importNotes(rows, allCards().map((c) => ({ key: c.key, topic: c.id, text: c.text, agency: !!c.agency, note: c.note })), TOPICS);
      } catch (err) {
        return statusIn(st, err.message || "Couldn't read that file.", "err");
      }
      for (const [k, v] of Object.entries(result.notes)) { if (v) setup.notes[k] = v; else delete setup.notes[k]; }
      for (const [k, text] of Object.entries(result.edits)) { const c = setup.cards.find((x) => x.id === k); if (c) c.text = text; }
      let n = setup.cards.reduce((m, c) => Math.max(m, +c.id.split("-")[1] || 0), 0);
      for (const c of result.newCards) {
        const id = `agency-${++n}`;
        setup.cards.push({ id, topic: c.topic, text: c.text });
        if (c.note) setup.notes[id] = c.note;
      }
      changed();
      syncPicker();
      renderNoteList();
      statusIn(st, IO.summarizeNotes(result.report), result.report.set || result.report.newCards || result.report.cleared ? "ok" : "warn");
      if (!reduceMotion) document.querySelectorAll(".note-item.has-note").forEach((li, k) => {
        if (k < 20) li.animate([{ background: "#fff6c8" }, { background: "#fff" }], { duration: 1400, delay: k * 40 });
      });
    }

    // ---------- 3. save & share
    function renderSaveTab() {
      const cards = allCards();
      const withNotes = cards.filter((c) => c.note).length;
      const bits = [
        `<strong>${esc(setup.name || "No agency name yet")}</strong>`,
        setup.logo ? "logo added" : "no logo",
        `${withNotes} of ${cards.length} cards have pop-up text`,
        setup.cards.length ? `${setup.cards.length} agency card${setup.cards.length === 1 ? "" : "s"}` : "",
      ].filter(Boolean);
      $("#save-summary").innerHTML = `${bits.join(" · ")}${isDirty() ? '<span class="pill-warn">Unsaved changes</span>' : ""}`;
      $("#lock-my-count").textContent = customs.length;
      $("#lock-my-row").hidden = customs.length === 0;
      $("#lock-timer-desc").textContent = `${prefs.auto ? `timed, ${minutes(prefs.seconds)}` : "not timed"}, sounds ${prefs.sound ? "on" : "off"}`;
    }

    // Builds a copy of this app with the settings baked in: { html, cfg, base }, or null.
    let savedThisSession = false;
    async function buildCopy(locked) {
      const st = $("#save-status");
      const src = await appSource();
      if (!src) { statusIn(st, "Saving needs the single-file version of the app (ecc-discussion-cards.html). Open that file and try again.", "err"); selectTab("save"); return null; }
      const cfg = sanitizeSetup(setup);
      if (locked) {
        if ($("#lock-timer").checked) cfg.timer = { ...prefs };
        if ($("#lock-my-cards").checked && customs.length) {
          let n = cfg.cards.reduce((m, c) => Math.max(m, +c.id.split("-")[1] || 0), 0);
          for (const c of customs) {
            const same = cfg.cards.find((x) => x.topic === c.topic && x.text.toLowerCase() === c.text.toLowerCase());
            const id = same ? same.id : `agency-${++n}`;
            if (!same) cfg.cards.push({ id, topic: c.topic, text: c.text });
            if (cfg.notes[`my-${c.uid}`] && !cfg.notes[id]) cfg.notes[id] = cfg.notes[`my-${c.uid}`];
          }
        }
        for (const k of Object.keys(cfg.notes)) if (k.startsWith("my-")) delete cfg.notes[k];
      }
      const out = {
        version: 2,
        locked,
        fileId: locked ? undefined : (fileConfig.fileId === "base" ? `f-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` : fileConfig.fileId),
        savedAt: new Date().toISOString(),
        ...cfg,
      };
      const json = JSON.stringify(out).replace(/</g, "\\u003c");
      const block = /(<script id="agency-config" type="application\/json">)[\s\S]*?(<\/script>)/;
      if (!block.test(src)) { statusIn(st, "This copy of the app can't be saved (its settings block is missing).", "err"); return null; }
      let html = src.replace(block, (m, a, b) => a + json + b);
      html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${cfg.name ? `${esc(cfg.name)} · ` : ""}ECC Discussion Cards</title>`);
      return { html, cfg, base: slug(cfg.name) || "agency" };
    }

    // Saves the editable file, or the locked single-file staff copy. Returns the file name, or null.
    async function saveFile(locked) {
      const st = $("#save-status");
      const copy = await buildCopy(locked);
      if (!copy) return null;
      const file = locked ? `${copy.base}-ecc-discussion-cards.html` : `${copy.base}-ecc-cards-EDITABLE.html`;
      download(copy.html, file, "text/html;charset=utf-8");
      if (!locked) {
        savedSetup = clone(setup);
        savedThisSession = true;
        storeDraft();
        applyBranding();
        renderSaveState();
        statusIn(st, `Saved ${file}. Keep it somewhere safe: open it any time to change your branding and pop-up text.`, "ok");
      } else {
        statusIn(st, `Exported ${file} for staff. Its pop-up text can't be changed. To make changes, open your editable file, update it, and export again.`, "ok");
      }
      renderSaveTab();
      return file;
    }

    // The staff version as website files: index.html, manifest, icons (+ instructions for the zip).
    async function buildSite({ instructions = true } = {}) {
      const copy = await buildCopy(true);
      if (!copy) return null;
      const { cfg, base } = copy;
      const color = cfg.color || "#000066";
      const title = cfg.name ? `${cfg.name} ECC Discussion Cards` : "ECC Discussion Cards";
      const head = [
        '<link rel="manifest" href="manifest.webmanifest">',
        '<link rel="apple-touch-icon" href="icon-180.png">',
        '<meta name="apple-mobile-web-app-capable" content="yes">',
        '<meta name="mobile-web-app-capable" content="yes">',
        `<meta name="apple-mobile-web-app-title" content="${esc(cfg.name ? cfg.name.slice(0, 24) : "ECC Cards")}">`,
      ].map((l) => "  " + l).join("\n");
      const html = copy.html
        .replace(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${color}">`)
        .replace("</head>", `${head}\n</head>`);
      const manifest = {
        name: title,
        short_name: cfg.name ? cfg.name.slice(0, 24) : "ECC Cards",
        description: "Discussion cards for Emergency Communication Center staff.",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: color,
        icons: [
          { src: "icon-180.png", sizes: "180x180", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        ],
      };
      let icons;
      try { icons = await makeIcons(cfg); } catch { icons = null; }
      const files = [
        { name: "index.html", data: html },
        { name: "manifest.webmanifest", data: JSON.stringify(manifest, null, 2) + "\n" },
        ...(icons ? [{ name: "icon-180.png", data: icons[180] }, { name: "icon-512.png", data: icons[512] }] : []),
      ];
      if (instructions) files.push({ name: "HOW-TO-HOST.html", data: window.Hosting.page({ name: cfg.name, color: cfg.color, zip: `${base}-ecc-cards-website.zip` }) });
      return { files, base, cfg };
    }

    // The staff version as a website folder (.zip) to put on a web server or GitHub Pages.
    async function saveSite() {
      const st = $("#save-status");
      statusIn(st, "Building the website…", "");
      const site = await buildSite();
      if (!site) return null;
      const zip = await window.Zip.make(site.files);
      const file = `${site.base}-ecc-cards-website.zip`;
      download(zip, file, "application/zip");
      statusIn(st, `Downloaded ${file}. Unzip it and put all the files on your web server or GitHub Pages. The zip includes HOW-TO-HOST.html with step-by-step instructions.`, "ok");
      renderSaveTab();
      return file;
    }

    // Home-screen icons: the agency logo (or the NCSWIC logo) on a white tile edged in the brand color.
    async function makeIcons(cfg) {
      const src = cfg.logo || asset("assets/ncswic-logo.png");
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
      const draw = (size) => {
        const c = Object.assign(document.createElement("canvas"), { width: size, height: size });
        const g = c.getContext("2d");
        g.fillStyle = cfg.color || "#000066";
        g.fillRect(0, 0, size, size);
        const pad = size * 0.06, r = size * 0.16;
        g.fillStyle = "#fff";
        g.beginPath();
        g.roundRect ? g.roundRect(pad, pad, size - pad * 2, size - pad * 2, r) : g.rect(pad, pad, size - pad * 2, size - pad * 2);
        g.fill();
        const box = size * 0.68;
        const w = img.naturalWidth || img.width || box, h = img.naturalHeight || img.height || box;
        const k = Math.min(box / w, box / h);
        g.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
        return new Promise((res) => c.toBlob(res, "image/png"));
      };
      return { 180: await draw(180), 512: await draw(512) };
    }

    // Before a locked export: offer to save the editable file first. Returns false to cancel.
    async function offerSaveFirst(skipLabel) {
      if (!isDirty() && savedThisSession) return true;
      const choice = await promptSave(isDirty()
        ? "The staff version is locked, so its pop-up text can't be changed later. Save an editable file first so you can come back and make changes."
        : "The staff version is locked, so its pop-up text can't be changed later. If you don't have an editable file yet, save one now so you can come back and make changes.",
      skipLabel);
      if (choice === "cancel") return false;
      if (choice === "save" && !(await saveFile(false))) return false;
      return true;
    }

    $("#save-editable").onclick = () => saveFile(false);
    $("#export-locked").onclick = async () => { if (await offerSaveFirst("Export staff file only")) await saveFile(true); };
    $("#export-site").onclick = async () => { if (await offerSaveFirst("Download website only")) await saveSite(); };

    // Hosting instructions
    const hostDlg = $("#hosting");
    $("#hosting-open").onclick = () => {
      $("#hosting-body").innerHTML = window.Hosting.content({ name: setup.name, zip: `${slug(setup.name) || "agency"}-ecc-cards-website.zip` });
      hostDlg.showModal();
      $("#hosting-body").scrollTop = 0;
      if (!reduceMotion) hostDlg.animate([{ opacity: 0, transform: "translateY(16px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    };
    $("#hosting-close").onclick = () => hostDlg.close();
    hostDlg.addEventListener("click", (e) => { if (e.target === hostDlg) hostDlg.close(); });
    $("#hosting-download").onclick = () => {
      const base = slug(setup.name) || "agency";
      download(window.Hosting.page({ name: setup.name, color: setup.color, zip: `${base}-ecc-cards-website.zip` }), "HOW-TO-HOST.html", "text/html;charset=utf-8");
    };
    $("#hosting-site").onclick = async () => { hostDlg.close(); if (await offerSaveFirst("Download website only")) await saveSite(); };

    // ---------- Publish to GitHub Pages (token pasted by the user; never stored)
    const GH_KEY = "ecc-discussion-cards:github";
    const ghLast = () => { try { return JSON.parse(localStorage.getItem(GH_KEY)) || null; } catch { return null; } };
    const ghDlg = $("#gh-pub");
    const ghTok = $("#gh-token"), ghRepo = $("#gh-repo"), ghSt = $("#gh-status");
    let ghBusy = false, ghConfirmed = "";

    function renderGhLast() {
      const last = ghLast();
      const el = $("#gh-last");
      el.hidden = !last;
      if (last) el.innerHTML = `Published to <a href="${esc(last.url)}" target="_blank" rel="noopener">${esc(last.url.replace(/^https:\/\//, ""))}</a>`;
    }
    function ghPreview() {
      const repo = ghRepo.value.trim();
      const owner = ghLast()?.owner || "your-name";
      $("#gh-url-preview").textContent = repo ? `https://${owner}.github.io/${repo}/` : "";
    }
    function ghSteps(reset) {
      const list = $("#gh-steps");
      if (reset) { list.hidden = false; list.querySelectorAll("li").forEach((li) => { li.className = ""; li.querySelector("small")?.remove(); }); }
      return (step, state, detail) => {
        const li = list.querySelector(`[data-step="${step}"]`);
        if (!li) return;
        li.className = state;
        li.querySelector("small")?.remove();
        if (detail && state !== "active" && step !== "pages") li.insertAdjacentHTML("beforeend", `<small>${esc(detail === "building" ? "Still building: the link may take another minute or two to work." : detail === "live" ? "Live" : detail)}</small>`);
      };
    }
    function ghLock(on) {
      ghBusy = on;
      $("#gh-go").disabled = on;
      [ghTok, ghRepo, $("#gh-public")].forEach((el) => { el.disabled = on; });
    }
    function ghReset() {
      ghTok.value = "";
      ghConfirmed = "";
      ghSt.textContent = ""; ghSt.className = "io-status";
      $("#gh-steps").hidden = true;
      $("#gh-done").hidden = true;
      $("#gh-go").hidden = false;
      $("#gh-go span").textContent = "Publish";
      ghLock(false);
    }

    $("#gh-open").onclick = async () => {
      if (!(await offerSaveFirst("Publish without saving"))) return;
      ghReset();
      const last = ghLast();
      ghRepo.value = last?.repo || `${slug(setup.name) || "agency"}-ecc-cards`.slice(0, 100);
      $("#gh-public").checked = false;
      ghPreview();
      ghDlg.showModal();
      ghDlg.querySelector(".hosting-body").scrollTop = 0;
      if (!reduceMotion) ghDlg.animate([{ opacity: 0, transform: "translateY(16px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    };
    ghRepo.addEventListener("input", () => {
      ghRepo.value = ghRepo.value.replace(/\s+/g, "-").replace(/[^A-Za-z0-9._-]/g, "");
      ghConfirmed = "";
      $("#gh-go span").textContent = "Publish";
      ghPreview();
    });
    const ghClose = () => { if (ghBusy) return; ghTok.value = ""; ghDlg.close(); };
    $("#gh-close").onclick = ghClose;
    $("#gh-cancel").onclick = ghClose;
    ghDlg.addEventListener("cancel", (e) => { e.preventDefault(); ghClose(); });
    ghDlg.addEventListener("click", (e) => { if (e.target === ghDlg) ghClose(); });
    $("#gh-copy").onclick = async () => {
      const url = $("#gh-site-link").href;
      try { await navigator.clipboard.writeText(url); $("#gh-copy").textContent = "Copied"; }
      catch { $("#gh-copy").textContent = "Select and copy the link"; }
      setTimeout(() => { $("#gh-copy").textContent = "Copy link"; }, 2000);
    };

    $("#gh-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (ghBusy) return;
      const token = ghTok.value.trim();
      const repo = ghRepo.value.trim();
      if (!token || !repo || !$("#gh-public").checked) return;
      const GH = window.GHPublish;
      ghLock(true);
      statusIn(ghSt, "Checking…", "");
      try {
        // Publishing into a repository that already exists replaces its files: ask once, unless we published there before.
        const chk = await GH.check({ token, repo });
        const last = ghLast();
        const ours = last && last.owner === chk.login && last.repo === repo;
        if (chk.exists && !ours && ghConfirmed !== repo) {
          ghConfirmed = repo;
          statusIn(ghSt, `${chk.login}/${repo} already exists on GitHub. Publishing will replace index.html, manifest.webmanifest, and the icons in it. Click "Replace and publish" to go ahead, or choose another site name.`, "warn");
          $("#gh-go span").textContent = "Replace and publish";
          ghLock(false);
          return;
        }
        statusIn(ghSt, "", "");
        const site = await buildSite({ instructions: false });
        if (!site) throw Object.assign(new Error("build"), { friendly: "Couldn't build the website. Try Download website (.zip) instead." });
        const enc = new TextEncoder();
        const files = await Promise.all(site.files.map(async (f) => ({
          path: f.name,
          bytes: typeof f.data === "string" ? enc.encode(f.data) : new Uint8Array(await f.data.arrayBuffer()),
        })));
        const res = await GH.publish({
          token, repo, files,
          description: `${site.cfg.name ? site.cfg.name + " " : ""}ECC Discussion Cards`,
          onStep: (() => {
            const set = ghSteps(true);
            const body = ghDlg.querySelector(".hosting-body");
            body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
            return set;
          })(),
        });
        localStorage.setItem(GH_KEY, JSON.stringify({ owner: res.owner, repo: res.repo, url: res.url, at: new Date().toISOString() }));
        ghTok.value = "";
        $("#gh-site-link").href = res.url;
        $("#gh-site-link").textContent = res.url;
        $("#gh-done-note").textContent = res.built ? "It's live now." : "GitHub is still building it. If the link shows a 404 page, wait a minute and refresh.";
        $("#gh-done").hidden = false;
        $("#gh-go").hidden = true;
        const body = ghDlg.querySelector(".hosting-body");
        body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
        renderGhLast();
        statusIn($("#save-status"), `Published to ${res.url}`, "ok");
        ghBusy = false;
      } catch (err) {
        statusIn(ghSt, err.friendly || (window.GHPublish.explain(err)), "err");
        ghLock(false);
      }
    });
    renderGhLast();

    // Two-step confirm, then reset.
    let resetArmed = null;
    $("#setup-reset").onclick = (e) => {
      const btn = e.currentTarget;
      if (!resetArmed) {
        btn.textContent = "Click again to clear";
        btn.classList.add("confirm");
        resetArmed = setTimeout(() => { resetArmed = null; btn.textContent = "Clear setup in this browser"; btn.classList.remove("confirm"); }, 3000);
        return;
      }
      clearTimeout(resetArmed); resetArmed = null;
      btn.textContent = "Clear setup in this browser"; btn.classList.remove("confirm");
      setup = sanitizeSetup({});
      changed();
      syncPicker();
      renderBrandForm();
      renderSaveTab();
      statusIn($("#save-status"), "Setup cleared in this browser.", "ok");
    };
  }

  // The "save your file for later editing" prompt. Resolves "save", "skip", or "cancel".
  function promptSave(text, skipLabel = "Not now") {
    const dlg = $("#save-prompt");
    $("#save-prompt-text").textContent = text;
    $("#sp-skip span").textContent = skipLabel;
    return new Promise((resolve) => {
      const done = (v) => { dlg.close(); resolve(v); };
      $("#sp-save").onclick = () => done("save");
      $("#sp-skip").onclick = () => done("skip");
      dlg.oncancel = (e) => { e.preventDefault(); done("cancel"); };
      dlg.onclick = (e) => { if (e.target === dlg) done("cancel"); };
      dlg.showModal();
      if (!reduceMotion) dlg.animate([{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "cubic-bezier(.34,1.56,.64,1)" });
      $("#sp-save").focus();
    });
  }

  // Drag a file onto an element. `zone` is an optional overlay shown while dragging.
  function dropTarget(el, zone, onFile) {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
    const on = (v) => { (zone || el).classList.toggle(zone ? "is-on" : "drag-over", v); };
    el.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; on(true); });
    el.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
    el.addEventListener("dragleave", () => { if (--depth <= 0) { depth = 0; on(false); } });
    el.addEventListener("drop", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      on(false);
      const f = e.dataTransfer.files[0];
      if (f) onFile(f);
    });
  }

  // the HTML of this app, used as the starting point for a saved copy
  async function appSource() {
    if (window.__APP_SOURCE) return window.__APP_SOURCE;
    try { // running from the source files: use the built single file next to them
      const r = await fetch("ecc-discussion-cards.html", { cache: "no-store" });
      if (r.ok) return await r.text();
    } catch { /* ignore */ }
    return null;
  }

  // ---- copy link: the address this copy is being served from right now
  function currentLink() {
    const loc = window.location;
    if (!/^https?:$/.test(loc.protocol)) return null;
    // drop #hash and ?query; share the folder rather than ".../index.html"
    return loc.origin + loc.pathname.replace(/\/index\.html?$/i, "/");
  }
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch { /* fall through */ }
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
  let copyTimer = 0;
  function copyMsg(text) {
    const m = $("#copy-link-msg");
    m.textContent = text; m.hidden = !text;
  }
  $("#copy-link").addEventListener("click", async () => {
    clearTimeout(copyTimer);
    const label = $("#copy-link-label");
    const url = currentLink();
    if (!url) {
      copyMsg(LOCKED
        ? "This copy was opened from a file, so there's no web link to copy. Ask your administrator for the agency's link."
        : "This copy was opened from a file, so there's no web link to copy. To get one, put the cards online: Setup > Save & share.");
      copyTimer = setTimeout(() => copyMsg(""), 8000);
      return;
    }
    if (await copyText(url)) {
      const sub = $("#copy-link-sub");
      label.textContent = "Link copied!";
      sub.textContent = url;
      $("#copy-link").classList.add("copied");
      copyMsg("");
      copyTimer = setTimeout(() => {
        label.textContent = "Copy link";
        sub.textContent = "Share these cards with your team";
        $("#copy-link").classList.remove("copied");
      }, 2500);
    } else {
      copyMsg("Couldn't copy automatically. The link is: " + url);
      copyTimer = setTimeout(() => copyMsg(""), 12000);
    }
  });

  applyBranding();
  syncTimedUI();
  resetTimer();
  syncPicker();
})();
