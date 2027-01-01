// Wind in the tree. A gust pushes the swing and shakes a leaf loose; the leaves gather by the roots,
// and a tap on the pile sends a breeze that carries them off. The tree image is swapped for a live
// copy (images/tree-live.svg) after the page has loaded, and for another when the season is changed. Nothing runs unless something is moving,
// and nothing happens at all for visitors who ask for reduced motion.
(() => {
  const holder = document.querySelector('.profile-photo');
  const P = window.treePile; // the pile's drawing, defined inline in the page so it can paint with the tree
  const season = window.treeSeason; // the season being shown, set inline in the page
  if (!holder || !P || !season || !window.fetch || !window.DOMParser) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const NS = 'http://www.w3.org/2000/svg';
  const FPS = 8; // drawn in steps, like hand animation
  const SWING_DEG = 8, SEAT_TIP = 0.5, PERIOD = 2.3, DAMPING = 0.1;
  const GUST_GAP = 1.3, MAX_LEAVES = P.max, KEY = 'tree-leaves';
  const ROPE_X = [620.6, 717.6], ROPE_Y = 541, ROPE_LEN = 203, SEAT_X = 669, SEAT_Y = 556;
  const PILE_X = P.x, GROUND_Y = P.y;
  // One leaf, drawn four ways: face on, three-quarter, edge on, curled.
  const LEAF = '<g><path class="leaf-shape" d="M0 -30C20 -18 22 12 0 30C-22 12 -20 -18 0 -30Z"/><path class="leaf-rib" d="M0 -20L0 20"/></g>'
    + '<g><path class="leaf-shape" d="M-4 -30C18 -20 16 14 4 30C-10 14 -14 -14 -4 -30Z"/><path class="leaf-rib" d="M-2 -20C4 -6 4 8 3 20"/></g>'
    + '<g><path class="leaf-shape" d="M-3 -30C9 -12 9 12 3 30C-1 12 -1 -12 -3 -30Z"/></g>'
    + '<g><path class="leaf-shape" d="M-8 -28C14 -24 20 2 6 14C-2 22 -10 26 -14 30C-12 16 -18 -8 -8 -28Z"/><path class="leaf-rib" d="M-6 -19C4 -8 2 8 -9 22"/></g>';
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const unit = (v) => Math.max(0, Math.min(1, v));
  const K = Math.pow(2 * Math.PI / PERIOD, 2), C = 2 * DAMPING * Math.sqrt(K), FORCE = SWING_DEG * Math.sqrt(K) * 2.1;

  let svg, seat, ropes, pile, falling, gust, lines, sweepLine, pileHit;
  let angle = 0, speed = 0, frameId = 0, lastNow = 0, lastTick = -1, clock = 0;
  let queued = false, nextGustAt = 0, lastAsk = 0, power = 1, dropped = 0, landed = 0, clearing = null;
  const gusts = [], leaves = [], flyers = [];
  // Tell the visitor counter, at most once per page view, that someone played with the tree.
  const counted = {};
  const count = (name) => { if (!counted[name] && window.umami) { counted[name] = true; try { window.umami.track(name); } catch (e) {} } };
  const save = (n) => { try { localStorage.setItem(KEY, String(n)); } catch (e) {} };

  // ---- leaves and the pile

  const moundScale = P.scale, spot = (i) => P.spot(i);
  // A season can give its leaves several colours (data-leaves on its drawing); each leaf picks one.
  let palette = [];
  const darker = (hex) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.86).toString(16).padStart(2, '0')).join('');
  function makeLeaf(parent, i) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'leaf'); g.setAttribute('visibility', 'hidden');
    if (palette.length) {
      const colour = palette[Math.floor(Math.random() * palette.length)];
      g.style.setProperty('--tree-leaf', colour); g.style.setProperty('--tree-leaf-back', darker(colour));
    }
    g.innerHTML = P.poses ? P.poses(i || 0) : LEAF; // a season can drop something other than leaves
    parent.appendChild(g);
    return g;
  }
  function setLeaf(node, x, y, rot, pose, flip, back, size) {
    node.setAttribute('visibility', 'visible');
    node.setAttribute('class', back ? 'leaf back' : 'leaf');
    node.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + rot.toFixed(0) + ') scale(' + (flip * size).toFixed(2) + ' ' + size.toFixed(2) + ')');
    for (let i = 0; i < node.children.length; i++) node.children[i].setAttribute('visibility', i === pose ? 'inherit' : 'hidden');
  }
  // Draw the pile for n leaves with the newest (index top) lying on it. `sink` (0..1) draws only a shrunken mound.
  function renderPile(n, top, sink) {
    pile.innerHTML = P.draw(n, top, sink);
    const there = n > 0 && sink === undefined;
    pileHit.setAttribute('class', there ? 'hit pile-hit has' : 'hit pile-hit');
    pileHit.setAttribute('pointer-events', there ? 'all' : 'none');
  }

  // ---- the swing: the seat keeps its shape, moves along the arc and tips half as far as the ropes lean

  function setSwing(a) {
    const r = a * Math.PI / 180, dx = ROPE_LEN * Math.sin(r), dy = -ROPE_LEN * (1 - Math.cos(r));
    const tip = -a * SEAT_TIP, tr = tip * Math.PI / 180, cs = Math.cos(tr), sn = Math.sin(tr);
    if (a) seat.setAttribute('transform', 'translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ') rotate(' + tip.toFixed(2) + ' ' + SEAT_X + ' ' + SEAT_Y + ')');
    else seat.removeAttribute('transform');
    ropes.forEach((rope, i) => {
      const ax = ROPE_X[i] - SEAT_X, ay = ROPE_Y - SEAT_Y;
      rope.setAttribute('x2', (SEAT_X + dx + ax * cs - ay * sn).toFixed(2));
      rope.setAttribute('y2', (SEAT_Y + dy + ax * sn + ay * cs).toFixed(2));
    });
  }

  // ---- gusts

  const wake = () => { if (!frameId && svg.isConnected) { lastNow = performance.now(); frameId = requestAnimationFrame(frame); } };
  // No backlog: asking again and again keeps the wind going, and it stops with the gust that is playing.
  function request() { queued = true; lastAsk = clock; wake(); }

  function startGust() {
    queued = false;
    nextGustAt = clock + GUST_GAP;
    gusts.push(clock);
    power = rand(0.75, 1.25);
    const i = dropped++;
    // Every leaf falls a little differently.
    leaves.push({ t0: clock + rand(0.25, 0.95), i, spot: spot(i), x0: rand(745, 785), amp: rand(34, 54), swings: [3, 4, 5, 5, 6][Math.floor(Math.random() * 5)],
      dur: rand(2.4, 3.9), dir: Math.random() < 0.5 ? -1 : 1, lift: rand(28, 50), tip: rand(45, 65), node: makeLeaf(falling, i) });
  }

  // A falling leaf slips out from under the canopy, then swings down in U shapes like a pirate-ship ride:
  // low and flat through the middle, lifted and tipped at the ends, turning over there to show its other side.
  function leafPose(tl, L) {
    if (tl < 0) return null;
    if (tl < 0.5) { const a = tl / 0.5; return [L.x0, 318 + 40 * a * a, 20 + 70 * a, 1, 1, false, 0]; }
    const f = Math.min((tl - 0.5) / L.dur, 1), w = L.swings * Math.PI * f, calm = 1 - 0.35 * f;
    const settle = Math.max(0, (f - 0.88) / 0.12);
    const sw = L.dir * Math.sin(w), cw = L.dir * Math.cos(w), fast = Math.abs(cw);
    return [L.x0 + (L.spot.x - L.x0) * f + L.amp * sw * calm, 372 + (L.spot.y - 372) * f - L.lift * sw * sw * calm * (1 - settle),
      90 - L.tip * sw * calm * (1 - settle) + (L.spot.rot - 90) * settle,
      settle > 0.3 ? 1 : fast > 0.7 ? 0 : fast > 0.25 ? 1 : 2,
      settle > 0.3 ? L.spot.flip : cw < 0 ? -1 : 1,
      !(settle > 0.3 || cw >= 0), f];
  }

  function land(L, t) {
    L.node.remove();
    if (clearing) { fly(L.spot, t, 0, false); return; }
    landed = Math.min(landed + 1, MAX_LEAVES); save(landed);
    renderPile(landed, L.i);
  }

  // ---- clearing the pile: a breeze from the right catches each leaf as it passes and it drifts off behind the trunk

  function fly(at, t, delay, hidden) {
    const F = { t0: t + delay, at, hidden, dur: rand(1.2, 2.2), hop: rand(0, 24), curl: rand(6, 18), endX: rand(400, 450), endY: rand(350, 560),
      spin: rand(110, 240), way: Math.random() < 0.25 ? 1 : -1, node: makeLeaf(falling, at.i) };
    flyers.push(F);
    return F;
  }

  function sweep() {
    if (clearing || !landed) return;
    clearing = { t0: Math.ceil(clock * FPS) / FPS, total: landed };
    landed = 0; save(0);
    // A gust that was only just set off gives way to the sweep.
    queued = false;
    while (gusts.length && clock - gusts[gusts.length - 1] < 0.25) gusts.pop();
    // The breeze takes the leaves that are still falling too, so nothing lands on the cleared ground afterwards.
    leaves.forEach((L) => {
      const pose = leafPose(clock - L.t0, L);
      L.node.remove();
      if (pose) fly({ x: pose[0], y: pose[1], rot: pose[2], flip: pose[4], i: L.i }, clearing.t0, rand(0, 0.2), false);
    });
    leaves.length = 0;
    dropped = 0;
    wake();
  }

  function dash(line, p) {
    if (p <= 0 || p >= 1) { line.setAttribute('visibility', 'hidden'); return; }
    const len = line.len || (line.len = line.getTotalLength()), seg = len * 0.45;
    line.setAttribute('visibility', 'visible');
    line.setAttribute('stroke-dasharray', seg + ' ' + (len + seg));
    line.setAttribute('stroke-dashoffset', seg - p * (len + seg));
  }

  function drawSweep(t) {
    const a = t - clearing.t0, n = clearing.total;
    if (a < 0) return;
    dash(sweepLine, a / 1.2);
    if (!clearing.fl) {
      const m = n > 2 ? moundScale(n) : 0, from = [];
      if (n > 2) from.push(spot(n - 1));
      for (let i = n > 2 ? 1 : 0; i < n; i++) from.push(P.poses ? spot(i) : n > 2 ? { x: PILE_X + rand(-85, 85) * m, y: GROUND_Y - rand(6, 50) * m, rot: rand(55, 125), flip: Math.random() < 0.5 ? -1 : 1 } : spot(i));
      // Each leaf goes when the front of the breeze line reaches it, give or take, and one goes last.
      const reach = (at) => 1.1 * Math.max(0, (855 - at.x) / 409);
      from.sort((p, q) => q.x - p.x);
      clearing.fl = from.map((at, i) => fly(at, t, reach(at) + rand(0, 0.3) + (n > 2 && i === n - 1 ? 0.35 : 0), true));
    }
    // The pile becomes leaves as they go: each one takes its share of the mound over its first moments.
    let left = 0;
    clearing.fl.forEach((F) => { left += 1 - unit((t - F.t0) / 0.4); });
    left /= n;
    if (n > 2) renderPile(n, -1, left > 0.02 ? Math.sqrt(left) : 0);
    else {
      renderPile(0, -1, 0);
      clearing.fl.forEach((F) => { if (t < F.t0) setLeaf(makeLeaf(pile, F.at.i), F.at.x, F.at.y, F.at.rot, 1, F.at.flip, false, 1); });
    }
    if (!left && !flyers.length) clearing = null;
  }

  // ---- drawing, eight times a second

  function draw(t) {
    const moving = Math.abs(angle) > 0.3 || Math.abs(speed) > 1;
    setSwing(moving ? angle + (Math.random() - 0.5) * 0.4 : 0);
    gust.setAttribute('transform', 'translate(' + (Math.random() * 4 - 2).toFixed(1) + ' ' + (Math.random() * 4 - 2).toFixed(1) + ')');
    const age = gusts.length ? t - gusts[gusts.length - 1] : 99;
    lines.forEach((line, i) => dash(line, (age - i * 0.2) / 0.9));

    for (let n = leaves.length - 1; n >= 0; n--) {
      const L = leaves[n], pose = leafPose(t - L.t0, L);
      if (!pose) continue;
      if (pose[6] === 1) { leaves.splice(n, 1); land(L, t); continue; }
      setLeaf(L.node, pose[0], pose[1], pose[2] + (P.spin || 0) * L.dir * (1 - pose[6]) + Math.random() * 10 - 5, pose[3], pose[4], pose[5], 1);
    }

    if (clearing) drawSweep(t);
    for (let n = flyers.length - 1; n >= 0; n--) {
      const F = flyers[n], q = (t - F.t0) / F.dur;
      if (q < 0) { if (!F.hidden) setLeaf(F.node, F.at.x, F.at.y, F.at.rot, 1, F.at.flip, false, 1); continue; }
      if (q >= 1) { F.node.remove(); flyers.splice(n, 1); continue; }
      // Caught with a small jolt, then a long slow drift up and to the left, one lazy curl, turning over as it goes.
      const jolt = 1 - Math.pow(1 - Math.min(q / 0.12, 1), 2), glide = q * q * (3 - 2 * q), swirl = q * 2 * Math.PI;
      const x = F.at.x - (F.at.x - F.endX) * (0.14 * jolt + 0.86 * Math.pow(q, 1.25)) + F.way * F.curl * Math.sin(swirl);
      const y = F.at.y + (F.endY - F.at.y) * (0.16 * jolt + 0.84 * glide) - F.hop * Math.sin(q * Math.PI) - F.curl * (1 - Math.cos(swirl)) * 0.5;
      const turn = F.spin * (0.15 * jolt + 0.85 * q);
      const grown = F.hidden ? Math.min(1, 0.45 + 0.55 * (t - F.t0) / 0.4) : 1;
      setLeaf(F.node, x, y, F.at.rot + F.way * turn, q < 0.04 ? 1 : [0, 1, 2, 1, 3, 1][(n + Math.floor(q * 9)) % 6], F.at.flip,
        Math.floor((turn + 60) / 180) % 2 === 1, q < 0.9 ? grown : Math.max(0, 1 - (q - 0.9) / 0.1));
    }
  }

  function frame(now) {
    if (!svg.isConnected) { frameId = 0; return; } // the photo is showing instead of the tree
    const dt = Math.min((now - lastNow) / 1000, 0.032);
    lastNow = now; clock += dt;
    if (queued && clock >= nextGustAt) { if (clock - lastAsk < 0.6) startGust(); else queued = false; }
    while (gusts.length && clock - gusts[0] > 1.3) gusts.shift();
    let wind = 0;
    gusts.forEach((t0) => { const a = clock - t0; if (a > 0.3 && a < 0.85) wind += FORCE * power; });
    speed += (-K * angle - C * speed + wind) * dt;
    angle += speed * dt;
    const tick = Math.floor(clock * FPS);
    if (tick !== lastTick) { lastTick = tick; draw(tick / FPS); }
    if (!queued && !gusts.length && !leaves.length && !flyers.length && !clearing && Math.abs(angle) < 0.05 && Math.abs(speed) < 0.1) {
      angle = 0; speed = 0; frameId = 0;
      setSwing(0);
      return;
    }
    frameId = requestAnimationFrame(frame);
  }

  // ---- putting the live tree in place of the image

  // The image stays in the page, hidden, so its box is still there for anything that measures it.
  // The "human" link swaps the image for a photo and back; follow it.
  function mount() {
    const img = holder.querySelector('img');
    const tree = !!img && /tree/.test(img.getAttribute('src') || '');
    // The pile drawn at first paint is only a stand-in; the live tree draws its own.
    holder.querySelectorAll('.tree-pile-first').forEach((first) => first.remove());
    if (tree && !holder.contains(svg)) holder.appendChild(svg);
    holder.classList.toggle('tree-on', tree);
    if (tree && (queued || gusts.length || leaves.length || flyers.length || clearing || angle)) wake();
  }

  // Build the live tree for a season. If another one is showing, everything in motion carries on in the
  // new one: the swing keeps its sway, what is in the air keeps falling, and the old tree fades away on top.
  function build(text) {
    const old = svg, parsed = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    if (!parsed || parsed.nodeName !== 'svg') return;
    const next = document.importNode(parsed, true);
    if (!next.querySelector('.seat-rigid') || next.querySelectorAll('.rope').length !== 2 || !['.pile', '.falling', '.gust', '.sweep', '.pile-hit'].every((c) => next.querySelector(c))) return;
    svg = next;
    svg.setAttribute('data-season', season.name); // style.css colours the leaves and the pile to match
    palette = (svg.getAttribute('data-leaves') || '').split(',').filter((c) => /^#[0-9a-f]{6}$/i.test(c));
    seat = svg.querySelector('.seat-rigid'); ropes = [...svg.querySelectorAll('.rope')];
    pile = svg.querySelector('.pile'); falling = svg.querySelector('.falling');
    gust = svg.querySelector('.gust'); lines = [...gust.querySelectorAll('.wind')];
    sweepLine = svg.querySelector('.sweep'); pileHit = svg.querySelector('.pile-hit');

    if (!old) try { // the pile is remembered on this device, so a returning visitor finds the leaves they left
      landed = Math.max(0, Math.min(MAX_LEAVES, parseInt(localStorage.getItem(KEY), 10) || 0));
      dropped = landed;
    } catch (e) {}
    renderPile(landed, landed - 1);
    leaves.forEach((L) => { L.spot = spot(L.i); L.node = makeLeaf(falling, L.i); });
    flyers.forEach((F) => { F.node = makeLeaf(falling, F.at.i); });
    if (frameId) draw(Math.floor(clock * FPS) / FPS); else setSwing(0);

    // A mouse sends a gust by moving onto the tree; a finger by tapping it. Tapping the pile clears it.
    svg.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') { request(); count('tree-gust'); } });
    svg.addEventListener('pointerdown', (event) => { if (event.pointerType !== 'mouse') { request(); count('tree-gust'); } });
    pileHit.addEventListener('pointerdown', (event) => { event.stopPropagation(); if (landed && !clearing) count('tree-clear'); sweep(); });
    // Quick repeated taps must not double-tap zoom the page. CSS asks for this too (touch-action);
    // cancelling the second tap's default covers browsers that zoom anyway.
    let lastTouch = 0;
    svg.addEventListener('touchend', (event) => {
      const now = Date.now();
      if (now - lastTouch < 450 && event.cancelable) event.preventDefault();
      lastTouch = now;
    }, { passive: false });

    if (old && holder.contains(old)) {
      old.style.pointerEvents = 'none';
      old.after(svg);
      holder.append(old); // on top, fading
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-out', fill: 'forwards' }).onfinish = () => old.remove();
    }
    mount();
    if (old) return;
    new MutationObserver(mount).observe(holder, { childList: true });
    // One gust on its own, a few seconds in.
    setTimeout(() => { if (!clock) request(); }, 2500 + Math.random() * 2500);
  }

  const files = {};
  const get = (file) => files[file] || (files[file] = fetch(file + '?v=18').then((r) => (r.ok ? r.text() : Promise.reject()))
    .catch((e) => { delete files[file]; throw e; }));
  function show() {
    const { name, live } = season;
    get(live).then((text) => {
      if (season.name === name && (!svg || svg.getAttribute('data-season') !== name)) build(text);
    }).catch(() => {});
  }

  season.onChange(show);
  season.warm = () => ['', '-spring', '-fall', '-winter'].forEach((s) => get('images/tree-live' + s + '.svg').catch(() => {}));
  const whenIdle = () => (window.requestIdleCallback ? window.requestIdleCallback(show, { timeout: 2000 }) : setTimeout(show, 200));
  if (document.readyState === 'complete') whenIdle(); else window.addEventListener('load', whenIdle, { once: true });
})();
