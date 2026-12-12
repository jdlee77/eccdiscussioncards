(() => {
  "use strict";

  const TOPICS = window.TOPICS;
  const byId = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
  const $ = (s) => document.querySelector(s);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
  const CHECK_SVG = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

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
        <span class="ico"><img src="assets/icons/${t.id}.png" alt=""></span>
        <span class="name">${t.name}<br><span class="count">${t.prompts.length} cards</span></span>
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
  $("#select-all").onclick = () => { TOPICS.forEach((t) => state.selected.add(t.id)); syncPicker(); };
  $("#select-none").onclick = () => { state.selected.clear(); syncPicker(); };

  function syncPicker() {
    let n = 0;
    list.querySelectorAll(".topic").forEach((b) => {
      const on = state.selected.has(b.dataset.id);
      b.setAttribute("aria-pressed", on);
      if (on) n += byId[b.dataset.id].prompts.length;
    });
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
    ids.forEach((id) => byId[id].prompts.forEach((p, i) => cards.push({ id, i, text: p })));
    return shuffle(cards);
  }

  async function startGame(mode) {
    state.mode = mode;
    showView("play");
    $("#mode-label").textContent = mode === "random" ? "Random mode" :
      state.selected.size === 1 ? byId[[...state.selected][0]].name : `${state.selected.size} topics`;
    await newRound();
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
      m.style.cssText = `--tint:${t.tint};--c:${t.color};transform:translate(${k}px,${-k * 2}px) rotate(${r}deg)`;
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
    const len = c.text.length;
    const size = len > 190 ? "xlong" : len > 130 ? "long" : "";
    el.style.cssText = `--c:${t.color};--tint:${t.tint};--tc:${t.labelColor || "#fff"}`;
    el.innerHTML = `
      <div class="card-inner">
        <div class="face back"></div>
        <div class="face front">
          <div class="front-head">
            <div class="tag"><small>CISA.GOV/NCSWIC</small><strong>${t.label}</strong></div>
            <img class="front-ico" src="assets/icons/${t.id}.png" alt="">
          </div>
          <p class="prompt ${size}">${c.text}</p>
          <img class="front-logo" src="assets/ncswic-logo.png" alt="NCSWIC">
        </div>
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
    renderDiscardPile();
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
    const p = discard(el, dragX ?? -1);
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
    if (e.target.matches("select")) return;
    const onButton = e.target.matches("button");
    if (e.key === "ArrowRight") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    else if ((e.key === " " || e.key === "Enter") && !onButton) { e.preventDefault(); flip(); }
    else if (e.key === "Escape") goHome();
  });

  function attachGestures(el) {
    let x0 = null, y0 = 0, dx = 0, id = null;
    el.addEventListener("pointerdown", (e) => {
      if (state.busy || e.button > 0) return;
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
  const CIRC = 97.4;
  const timer = { left: 0, total: 0, id: null };
  const timerEl = $("#timer");
  const ring = $("#timer-ring");

  function paintTimer() {
    const s = Math.max(0, timer.left);
    $("#timer-text").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    ring.style.strokeDashoffset = timer.total ? CIRC * (1 - s / timer.total) : 0;
    timerEl.classList.toggle("warn", timer.id && s <= 15 && s > 0);
  }
  function resetTimer() {
    timer.total = timer.left = +$("#timer-length").value;
    timerEl.classList.remove("done", "warn", "running");
    paintTimer();
    $("#timer-btn").setAttribute("aria-label", `Start a ${timer.total / 60} minute discussion timer`);
  }
  function stopTimer(reset) {
    clearInterval(timer.id);
    timer.id = null;
    timerEl.classList.remove("running");
    if (reset) resetTimer();
  }
  $("#timer-btn").onclick = () => {
    if (timerEl.classList.contains("done")) return resetTimer();
    if (timer.id) { stopTimer(false); $("#timer-btn").setAttribute("aria-label", "Resume timer"); return; }
    timerEl.classList.add("running");
    $("#timer-btn").setAttribute("aria-label", "Pause timer");
    timer.id = setInterval(() => {
      timer.left--;
      paintTimer();
      if (timer.left <= 0) {
        stopTimer(false);
        timerEl.classList.add("done");
        $("#timer-btn").setAttribute("aria-label", "Time is up. Reset timer");
      }
    }, 1000);
  };
  $("#timer-length").onchange = () => stopTimer(true);
  resetTimer();
  syncPicker();
})();
