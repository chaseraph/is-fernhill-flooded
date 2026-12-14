document.addEventListener('DOMContentLoaded', () => {
    const PAGE_URL = 'https://isfernhillflooded.newsinthegrove.com/';
    const NWS_URL = 'https://www.weather.gov/safety/flood-turn-around-dont-drown';
    const TZ = 'America/Los_Angeles';

    // ------------------------------------------------------------------
    // 1. STATUS
    // ------------------------------------------------------------------
    const statusText = document.getElementById('status-text');
    const statusSince = document.getElementById('status-since');
    const statusImage = document.getElementById('status-image');
    const statusChanged = document.getElementById('status-changed');
    const daysSince = document.getElementById('days-since');

    document.getElementById('footer-year').textContent = new Date().getFullYear();

    // The YES/NO and photo are already in the HTML (flip.py writes them), so the page
    // still answers if config.js fails. The script adds the times and fixes a mismatch
    // left by a hand edit of config.js.
    const cfg = (typeof CONFIG !== 'undefined') ? CONFIG : null;
    if (!cfg) console.error('config.js did not load.');
    const flooded = cfg ? !!cfg.isFlooded : statusText.textContent.trim() === 'YES';

    // statusSince must carry its offset, e.g. 2026-03-18T10:55:00-07:00; anything else shows "unknown".
    const sinceRaw = cfg && typeof cfg.statusSince === 'string' ? cfg.statusSince : '';
    const since = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)$/.test(sinceRaw) ? new Date(sinceRaw) : null;
    const sinceValid = !!since && !isNaN(since.getTime());

    function formatWhen(d) {
        return d.toLocaleString('en-US', {
            timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
            hour: 'numeric', minute: '2-digit'
        });
    }
    function formatDay(d) {
        return d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    }
    // Whole calendar days between two instants, counted in Pacific time.
    function pacificDayNumber(d) {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric' })
            .formatToParts(d).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
        return Math.floor(Date.UTC(+parts.year, +parts.month - 1, +parts.day) / 86400000);
    }
    const daysElapsed = sinceValid ? pacificDayNumber(new Date()) - pacificDayNumber(since) : null;

    statusChanged.textContent = sinceValid ? formatWhen(since) : 'unknown';

    const look = flooded
        ? { text: 'YES', cls: 'yes', src: 'status-flooded.jpg', w: 1600, h: 1019, alt: 'Fern Hill Road under floodwater' }
        : { text: 'NO', cls: 'no', src: 'status-dry.jpg', w: 1600, h: 1205, alt: 'Fern Hill Road, dry' };
    statusText.textContent = look.text;
    statusText.className = look.cls;
    if (statusImage.getAttribute('src') !== look.src) {
        statusImage.src = look.src;
        statusImage.width = look.w;
        statusImage.height = look.h;
        statusImage.alt = look.alt;
    }

    if (sinceValid) {
        statusSince.textContent = (flooded ? 'Flooded since ' : 'Dry since ') + formatDay(since) + '.';
        if (daysElapsed >= 1) {
            if (flooded) {
                daysSince.textContent = 'Day ' + (daysElapsed + 1) + ' of this flood. The ducks are thrilled.';
            } else {
                daysSince.innerHTML = 'Days since this page last said YES: <strong>' + daysElapsed.toLocaleString('en-US') + '</strong>';
            }
            daysSince.classList.remove('hidden');
        }
    }

    // ------------------------------------------------------------------
    // 2. CAMS (refresh every 5 minutes while the tab is visible)
    // ------------------------------------------------------------------
    function updateCams() {
        if (!cfg || document.hidden) return;
        const timestamp = Date.now();
        const buildUrl = (url) => url + (url.includes('?') ? '&' : '?') + 't=' + timestamp;
        ['cam1', 'cam2', 'cam3'].forEach((id) => {
            if (cfg[id]) document.getElementById(id).src = buildUrl(cfg[id]);
        });
    }
    updateCams();
    setInterval(updateCams, 300000);
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) hiddenAt = Date.now();
        else if (Date.now() - hiddenAt > 300000) updateCams();
    });

    // ------------------------------------------------------------------
    // 3. SHARING
    // ------------------------------------------------------------------
    // The button itself shows what happened (turns green with a check), plus a line under it.
    function flashButton(btn, label) {
        if (!btn.dataset.label) btn.dataset.label = btn.textContent;
        clearTimeout(btn._flashTimer);
        btn.textContent = label;
        btn.classList.remove('copied');
        void btn.offsetWidth; // restart the pop animation
        btn.classList.add('copied');
        btn._flashTimer = setTimeout(() => {
            btn.textContent = btn.dataset.label;
            btn.classList.remove('copied');
        }, 2500);
    }

    async function shareOrCopy(text, noteEl, btn) {
        const data = { title: 'Is Fern Hill Road Flooded?', text: text, url: PAGE_URL };
        if (noteEl) noteEl.textContent = '';
        if (navigator.share) {
            try { await navigator.share(data); flashButton(btn, '\u2713 Thanks for sharing'); return; }
            catch (e) { if (e && e.name === 'AbortError') return; }
        }
        try {
            await navigator.clipboard.writeText(text + ' ' + PAGE_URL);
            flashButton(btn, '\u2713 Link copied');
            if (noteEl) noteEl.textContent = 'Paste it anywhere: a text, Facebook, an email.';
        } catch (e) {
            if (noteEl) noteEl.textContent = 'Copy this link: ' + PAGE_URL;
        }
    }
    const shareBtn = document.getElementById('share-btn');
    shareBtn.addEventListener('click', () => {
        const text = flooded
            ? 'Is Fern Hill Road flooded? Yes. Live cams here:'
            : 'Is Fern Hill Road flooded? Not right now. Live cams here:';
        shareOrCopy(text, document.getElementById('share-note'), shareBtn);
    });

    // ------------------------------------------------------------------
    // 4. FLOOD SIMULATOR
    //    There is no way through. The only win is the TURN AROUND button,
    //    and it stops working once the car starts to float (12 inches).
    // ------------------------------------------------------------------
    const W = 300, H = 500;
    const ROAD_LEFT = 60, ROAD_RIGHT = 240;
    const FLOAT_DEPTH = 12, SWEPT_DEPTH = 24;

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const gameContainer = document.getElementById('game-container');
    const startBtn = document.getElementById('start-game-btn');
    const driveBtn = document.getElementById('drive-btn');
    const turnBtn = document.getElementById('turn-btn');
    const instructions = document.querySelector('.game-instructions');
    const modal = document.getElementById('game-over-modal');

    const car = { x: 130, y: 380, w: 40, h: 64, vx: 0, tilt: 0 };
    let state = 'off'; // off | intro | playing | over
    let t = 0, lastTs = 0, depth = 0, distance = 0;
    let obstacles = [], ducks = [], ripples = [];
    let roadDucks = [], feathers = [], duckPopup = null, nextDuckAt = 0; // ducks on the roadway (harmless to the car)
    let ducksKilled = 0, lastDuckLine = -1;
    // Chas's lines, word for word. The first duck always gets FIRST_DUCK_LINE; after that a random
    // one from DUCK_LINES, never the same one twice in a row.
    const FIRST_DUCK_LINE = "You monster, you've just killed a duck";
    const DUCK_LINES = [
        'Quack',
        'That duck had a family',
        'Stop running over innocent birds',
        'Not very "feathered friends" of you',
        'That duck was a piller of their community'
    ];
    function nextDuckLine() {
        if (ducksKilled === 1) return FIRST_DUCK_LINE;
        let i;
        do { i = Math.floor(Math.random() * DUCK_LINES.length); } while (i === lastDuckLine);
        lastDuckLine = i;
        return DUCK_LINES[i];
    }
    let nextLogAt = 0, currentDir = 1, gustTimer = 0;
    let steer = 0; // -1 left, 0 none, 1 right
    const keysHeld = { left: false, right: false };
    let rafId = 0;
    let banner = null; // { text, until }
    let shownBanners = {};
    let losses = 0;
    let sink = null; // { reason, t, bubbles, rings, pushDir } while the car goes under

    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gameLive = document.getElementById('game-live');

    function depthAt(time) { return 1 + time * 0.9; } // 6 in at ~5.5 s, 12 in at ~12 s, 24 in at ~25.5 s
    function grip() { return Math.max(0, Math.min(1, 1 - (depth - 6) / 7)); } // full grip to 6 in, none by 13 in
    function edgeVisibility() { return Math.max(0, 1 - (depth - 2) / 6); } // road edge gone by 8 in

    function makeDucks() {
        ducks = [];
        for (let i = 0; i < 4; i++) {
            const leftSide = i % 2 === 0;
            ducks.push({
                x: leftSide ? 12 + Math.random() * 30 : 258 + Math.random() * 30,
                y: 60 + i * 110 + Math.random() * 40,
                bob: Math.random() * Math.PI * 2,
                dir: leftSide ? 1 : -1
            });
        }
    }

    function resetGame() {
        t = 0; depth = depthAt(0); distance = 0;
        car.x = 130; car.vx = 0; car.tilt = 0;
        obstacles = []; ripples = [];
        roadDucks = []; feathers = []; duckPopup = null; nextDuckAt = 1.5; ducksKilled = 0; lastDuckLine = -1;
        nextLogAt = 2.5; currentDir = Math.random() < 0.5 ? -1 : 1; gustTimer = 0;
        steer = 0; keysHeld.left = keysHeld.right = false; banner = null; shownBanners = {}; sink = null;
        makeDucks();
    }

    function openGame() {
        gameContainer.classList.remove('hidden');
        startBtn.classList.add('hidden');
        modal.classList.add('hidden');
        resetGame();
        state = 'intro';
        driveBtn.classList.remove('hidden');
        turnBtn.disabled = false;
        turnBtn.textContent = 'TURN AROUND';
        instructions.innerHTML = 'Fern Hill Road is closed for high water.<br>It doesn\'t look that deep. Your call.';
        gameLive.textContent = '';
        document.getElementById('modal-share-note').textContent = '';
        canvas.classList.remove('playing');
        gameContainer.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        lastTs = 0;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
    }

    function closeGame() {
        state = 'off';
        cancelAnimationFrame(rafId);
        canvas.classList.remove('playing');
        gameContainer.classList.add('hidden');
        modal.classList.add('hidden');
        startBtn.classList.remove('hidden');
        startBtn.focus({ preventScroll: true });
    }

    function startDriving() {
        if (state !== 'intro') return;
        state = 'playing';
        canvas.classList.add('playing'); // blocks page scrolling on the canvas only during a run
        driveBtn.classList.add('hidden');
        turnBtn.focus({ preventScroll: true });
        instructions.innerHTML = isTouch
            ? 'Hold the left or right side of the road to steer.<br>Stay on the pavement.'
            : 'Hold the Left/Right arrow keys to steer.<br>Stay on the pavement.';
    }

    function showBanner(key, text) {
        if (shownBanners[key]) return;
        shownBanners[key] = true;
        banner = { text: text, until: t + 3.2 };
        gameLive.textContent = text;
    }

    // --- Controls ---
    startBtn.addEventListener('click', openGame);
    document.getElementById('close-game-btn').addEventListener('click', closeGame);
    document.getElementById('quit-btn').addEventListener('click', closeGame);
    document.getElementById('restart-btn').addEventListener('click', openGame);
    driveBtn.addEventListener('click', startDriving);
    turnBtn.addEventListener('click', () => {
        if (state === 'intro') return win(true);
        if (state === 'playing' && depth < FLOAT_DEPTH) return win(false);
    });
    document.getElementById('modal-signup-btn').addEventListener('click', () => {
        closeGame();
        document.getElementById('signup').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const modalShareBtn = document.getElementById('modal-share-btn');
    modalShareBtn.addEventListener('click', () => {
        shareOrCopy('I turned around on Fern Hill Road. Can you?', document.getElementById('modal-share-note'), modalShareBtn);
    });

    // Keyboard: the most recent arrow held wins; releasing it falls back to the other if still held.
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && state !== 'off') { closeGame(); return; }
        if (state !== 'playing') return;
        if (e.key === 'ArrowLeft') { keysHeld.left = true; steer = -1; e.preventDefault(); }
        if (e.key === 'ArrowRight') { keysHeld.right = true; steer = 1; e.preventDefault(); }
    });
    document.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft') { keysHeld.left = false; steer = keysHeld.right ? 1 : 0; }
        if (e.key === 'ArrowRight') { keysHeld.right = false; steer = keysHeld.left ? -1 : 0; }
    });

    function pointerSteer(clientX) {
        const rect = canvas.getBoundingClientRect();
        steer = (clientX - rect.left) < rect.width / 2 ? -1 : 1;
    }
    canvas.addEventListener('touchstart', (e) => {
        if (state !== 'playing') return;
        e.preventDefault();
        pointerSteer(e.touches[e.touches.length - 1].clientX);
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
        if (state !== 'playing') return;
        e.preventDefault();
        pointerSteer(e.touches[e.touches.length - 1].clientX);
    }, { passive: false });
    // Steer by the newest finger still down; lifting one finger keeps steering with the other.
    function touchRelease(e) {
        if (state !== 'playing') return;
        e.preventDefault();
        if (e.touches.length) pointerSteer(e.touches[e.touches.length - 1].clientX);
        else steer = 0;
    }
    canvas.addEventListener('touchend', touchRelease, { passive: false });
    canvas.addEventListener('touchcancel', () => { steer = 0; });
    canvas.addEventListener('mousedown', (e) => { if (state === 'playing') pointerSteer(e.clientX); });
    window.addEventListener('mouseup', () => { steer = 0; });

    // --- Game loop (time-based, so it runs the same on 60 Hz and 120 Hz screens) ---
    function loop(ts) {
        if (state === 'off') return;
        const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
        lastTs = ts;
        if (state === 'playing') update(dt);
        if (state === 'sinking') updateSinking(dt);
        updateDecor(dt);
        draw();
        if (state === 'intro' || state === 'playing' || state === 'sinking') rafId = requestAnimationFrame(loop);
    }

    function update(dt) {
        t += dt;
        depth = depthAt(t);
        const speed = Math.max(25, 130 - depth * 4); // px/s, slows as the water deepens
        distance += speed * dt * 0.25;               // 4 px = 1 ft

        // Depth milestones (National Weather Service numbers)
        if (depth >= 6) showBanner('6', '6 INCHES of fast-moving water can knock over an adult');
        if (depth >= FLOAT_DEPTH) {
            showBanner('12', '12 INCHES of rushing water can carry away most cars');
            turnBtn.disabled = true;
            turnBtn.textContent = 'TOO LATE. YOU\'RE FLOATING.';
        }
        if (depth >= 18) showBanner('18', 'You can\'t steer. The current has you.');

        // Steering loses grip as the water rises
        const g = grip();
        car.vx += steer * 900 * g * dt;
        car.vx *= Math.pow(0.02, dt); // friction

        // The current pushes the car sideways, harder as it gets deeper
        gustTimer -= dt;
        if (gustTimer <= 0) {
            gustTimer = 1.5 + Math.random() * 2;
            if (Math.random() < 0.3) currentDir *= -1;
        }
        const push = Math.max(0, depth - 4) * 3.2;
        car.x += (car.vx + currentDir * push) * dt;
        car.tilt = depth >= FLOAT_DEPTH ? Math.sin(t * 3) * 0.12 + currentDir * 0.08 : 0;

        // Logs
        if (t >= nextLogAt) {
            const w = 32 + Math.random() * 22;
            obstacles.push({ x: ROAD_LEFT + Math.random() * (ROAD_RIGHT - ROAD_LEFT - w), y: -30, w: w, h: 16, rot: (Math.random() - 0.5) * 0.4 });
            nextLogAt = t + Math.max(1.0, 2.4 - depth * 0.05);
        }
        for (const o of obstacles) {
            o.y += speed * dt * 1.2;
            o.x += currentDir * push * 0.6 * dt;
            o.alpha = Math.max(0.25, 1 - depth / 30); // logs get harder to see in deeper, muddier water
        }
        obstacles = obstacles.filter((o) => o.y < H + 40);

        // Ducks on the roadway: hitting one makes a puff of feathers, nothing else
        if (t >= nextDuckAt) {
            roadDucks.push({ x: ROAD_LEFT + 14 + Math.random() * (ROAD_RIGHT - ROAD_LEFT - 28), y: -20,
                bob: Math.random() * Math.PI * 2, dir: Math.random() < 0.5 ? -1 : 1 });
            nextDuckAt = t + 2.2 + Math.random() * 2.5;
        }
        for (const d of roadDucks) {
            d.y += speed * dt * 1.2;
            d.x += (currentDir * push * 0.6 + d.dir * 8) * dt; // drifts, paddles a little
        }
        for (const d of roadDucks) {
            if (!d.hit && d.x + 12 > car.x && d.x - 12 < car.x + car.w && d.y + 7 > car.y && d.y - 9 < car.y + car.h) {
                d.hit = true;
                featherPuff(d.x, d.y);
                ducksKilled++;
                duckPopup = { x: d.x, y: d.y - 80, life: 0, text: nextDuckLine() }; // above the puff, so the feathers show
                gameLive.textContent = duckPopup.text;
            }
        }
        roadDucks = roadDucks.filter((d) => !d.hit && d.y < H + 20);

        // Ripples
        if (Math.random() < dt * 6) ripples.push({ x: Math.random() * W, y: -10, r: 6 + Math.random() * 10 });
        for (const r of ripples) r.y += speed * dt * 1.2;
        ripples = ripples.filter((r) => r.y < H + 20);

        // Deaths
        if (car.x < ROAD_LEFT - 12 || car.x + car.w > ROAD_RIGHT + 12) {
            return lose(depth >= FLOAT_DEPTH ? 'swept' : 'ditch'); // a floating car doesn't slide off, it's carried off
        }
        for (const o of obstacles) {
            if (car.x + 4 < o.x + o.w && car.x + car.w - 4 > o.x && car.y + 6 < o.y + o.h && car.y + car.h > o.y) {
                return lose('log');
            }
        }
        if (depth >= SWEPT_DEPTH) return lose('swept');
    }

    // The car goes under (about 1.8 s) before the loss screen.
    const SINK_TIME = reduceMotion ? 0.6 : 1.8;
    function startSinking(reason) {
        state = 'sinking';
        steer = 0;
        keysHeld.left = keysHeld.right = false;
        banner = null;
        turnBtn.disabled = true;
        turnBtn.textContent = 'TOO LATE.';
        const pushDir = car.x + car.w / 2 < W / 2 ? -1 : 1;
        sink = { reason: reason, t: 0, bubbles: [], rings: [], nextBubble: 0, nextRing: 0, pushDir: pushDir };
        gameLive.textContent = 'Your car is sinking.';
    }

    function updateSinking(dt) {
        sink.t += dt;
        const k = Math.min(1, sink.t / SINK_TIME);
        // How the car moves while it goes under
        if (sink.reason === 'ditch') {
            car.x += sink.pushDir * 40 * (1 - k) * dt;    // slides on into the ditch, slowing down
            car.tilt += sink.pushDir * 0.5 * (1 - k) * dt;
        } else if (sink.reason === 'swept') {
            car.x += currentDir * 70 * dt;                // carried off by the current
            car.tilt += currentDir * 1.2 * dt;
        } else {
            car.tilt = Math.sin(sink.t * 9) * 0.04 * (1 - k); // stalled: a shudder, then still
        }
        // Bubbles and rings
        sink.nextBubble -= dt;
        if (sink.nextBubble <= 0 && k < 0.95) {
            sink.nextBubble = 0.05;
            sink.bubbles.push({ x: car.x + car.w / 2 + (Math.random() - 0.5) * car.w, y: car.y + car.h / 2 + (Math.random() - 0.5) * car.h * 0.6,
                r: 2 + Math.random() * 4, vy: -30 - Math.random() * 40, life: 0 });
        }
        for (const b of sink.bubbles) { b.y += b.vy * dt; b.life += dt; }
        sink.bubbles = sink.bubbles.filter((b) => b.life < 0.9);
        sink.nextRing -= dt;
        if (sink.nextRing <= 0) {
            sink.nextRing = 0.45;
            sink.rings.push({ x: car.x + car.w / 2, y: car.y + car.h / 2, life: 0 });
        }
        for (const r of sink.rings) r.life += dt;
        sink.rings = sink.rings.filter((r) => r.life < 1.4);
        // Ripples drift slowly past
        for (const r of ripples) r.y += 15 * dt;

        if (sink.t >= SINK_TIME) showLoss(sink.reason);
    }

    function drawSinkEffects() {
        if (!sink) return;
        for (const r of sink.rings) {
            const a = 0.5 * (1 - r.life / 1.4);
            ctx.strokeStyle = 'rgba(255,255,255,' + a + ')';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(r.x, r.y, 20 + r.life * 45, (20 + r.life * 45) * 0.6, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        for (const b of sink.bubbles) {
            ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - b.life / 0.9)) + ')';
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
        }
    }

    function updateDecor(dt) {
        for (const d of ducks) {
            d.bob += dt * 3;
            if (state === 'playing') d.y += 20 * dt;
            if (d.y > H + 20) d.y = -20;
        }
        for (const d of roadDucks) d.bob += dt * 3;
        for (const f of feathers) {
            f.x += f.vx * dt; f.y += f.vy * dt;
            f.vx *= Math.pow(0.15, dt); f.vy = f.vy * Math.pow(0.15, dt) + 25 * dt; // burst, then drift down
            f.rot += f.vr * dt; f.life += dt;
        }
        feathers = feathers.filter((f) => f.life < 1.3);
        if (duckPopup) {
            duckPopup.life += dt;
            if (duckPopup.life > 2.2) duckPopup = null;
        }
    }

    function featherPuff(x, y) {
        const colors = ['#ffffff', '#f1ece2', '#8d6e63', '#6d4c41', '#2e7d32'];
        for (let i = 0; i < 26; i++) {
            const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 140;
            feathers.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: Math.random() * 6,
                vr: (Math.random() - 0.5) * 8, life: 0, color: colors[i % colors.length] });
        }
    }

    // --- Drawing ---
    function draw() {
        // Water gets darker and muddier as it rises
        const k = Math.min(1, depth / SWEPT_DEPTH);
        ctx.fillStyle = 'rgb(' + Math.round(70 - 30 * k) + ',' + Math.round(110 - 40 * k) + ',' + Math.round(130 - 50 * k) + ')';
        ctx.fillRect(0, 0, W, H);

        // Ripples
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1.5;
        for (const r of ripples) {
            ctx.beginPath();
            ctx.ellipse(r.x, r.y, r.r, r.r * 0.35, 0, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Road edges and center line, fading as the water rises
        const vis = edgeVisibility();
        if (vis > 0) {
            const off = (distance * 4) % 40;
            ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * vis) + ')';
            ctx.lineWidth = 3;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(ROAD_LEFT, 0); ctx.lineTo(ROAD_LEFT, H);
            ctx.moveTo(ROAD_RIGHT, 0); ctx.lineTo(ROAD_RIGHT, H);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(240,200,40,' + (0.8 * vis) + ')';
            ctx.setLineDash([20, 20]);
            ctx.lineDashOffset = -off;
            ctx.beginPath();
            ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Ducks (they love this)
        for (const d of ducks) drawDuck(d);
        for (const d of roadDucks) drawDuck(d);

        // Logs
        for (const o of obstacles) {
            ctx.save();
            ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
            ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
            ctx.rotate(o.rot);
            ctx.fillStyle = '#6b4a2f';
            ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
            ctx.fillStyle = '#c8a27a';
            ctx.beginPath(); ctx.ellipse(o.w / 2, 0, 4, o.h / 2, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }

        drawCar();

        // Feathers
        for (const f of feathers) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - f.life / 1.3);
            ctx.translate(f.x, f.y); ctx.rotate(f.rot);
            ctx.fillStyle = f.color;
            ctx.beginPath(); ctx.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }

        // Depth gauge
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(6, 8, 92, 46);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px "Courier New", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('WATER: ' + Math.floor(depth) + ' in', 12, 26);
        ctx.fillText('DIST: ' + Math.floor(distance) + ' ft', 12, 44);
        const barX = W - 22, barY = 10, barH = 140;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(barX - 4, barY - 4, 20, barH + 8);
        const fill = Math.min(1, depth / SWEPT_DEPTH) * barH;
        ctx.fillStyle = depth >= FLOAT_DEPTH ? '#e53935' : depth >= 6 ? '#fbc02d' : '#4fc3f7';
        ctx.fillRect(barX, barY + barH - fill, 12, fill);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        [6, 12, 24].forEach((mark) => {
            const y = barY + barH - (mark / SWEPT_DEPTH) * barH;
            ctx.beginPath(); ctx.moveTo(barX - 4, y); ctx.lineTo(barX + 16, y); ctx.stroke();
        });

        // Banner
        if (banner && t < banner.until && state === 'playing') {
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(0, 190, W, 50);
            ctx.fillStyle = '#ffeb3b';
            ctx.font = 'bold 13px "Courier New", monospace';
            ctx.textAlign = 'center';
            wrapText(banner.text, W / 2, 211, W - 20, 16);
        }

        // Duck popup: rises and fades
        if (duckPopup) {
            const a = duckPopup.life < 1.6 ? 1 : Math.max(0, 1 - (duckPopup.life - 1.6) / 0.6);
            const y = Math.max(70, duckPopup.y - duckPopup.life * 25);
            ctx.save();
            ctx.globalAlpha = a;
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(20, y - 18, W - 40, 44);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 13px "Courier New", monospace';
            ctx.textAlign = 'center';
            const oneLine = ctx.measureText(duckPopup.text).width <= W - 60;
            wrapText(duckPopup.text, W / 2, oneLine ? y + 8 : y, W - 60, 16); // one line sits mid-box
            ctx.restore();
        }

        // Intro card
        if (state === 'intro') {
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillRect(20, 140, W - 40, 150);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.font = 'bold 18px "Courier New", monospace';
            ctx.fillText('ROAD CLOSED', W / 2, 172);
            ctx.font = '13px "Courier New", monospace';
            wrapText('HIGH WATER. The car in front of you made it. Probably.', W / 2, 200, W - 70, 17);
            ctx.fillStyle = '#ffeb3b';
            ctx.font = 'bold 13px "Courier New", monospace';
            ctx.fillText('Drive in, or turn around?', W / 2, 272);
        }

    }

    function drawCar() {
        const k = sink ? Math.min(1, sink.t / SINK_TIME) : 0; // 0 = afloat, 1 = under
        ctx.save();
        ctx.translate(car.x + car.w / 2, car.y + car.h / 2);
        ctx.rotate(car.tilt);
        ctx.scale(1 - 0.3 * k, 1 - 0.3 * k);    // smaller as it goes down
        ctx.globalAlpha = 1 - 0.7 * k;           // and fainter under the water
        const w = car.w, h = car.h;
        // Water line around the car once it's deep
        if (depth >= 6) {
            ctx.strokeStyle = 'rgba(255,255,255,0.35)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(0, 0, w * 0.75, h * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = '#d32f2f';
        roundRect(-w / 2, -h / 2, w, h, 8); ctx.fill();
        ctx.fillStyle = '#9fd3ff';
        roundRect(-w / 2 + 6, -h / 2 + 10, w - 12, 14, 3); ctx.fill(); // windshield
        roundRect(-w / 2 + 6, h / 2 - 18, w - 12, 10, 3); ctx.fill();  // rear window
        ctx.fillStyle = '#fff59d';
        ctx.fillRect(-w / 2 + 4, -h / 2 + 1, 8, 4); ctx.fillRect(w / 2 - 12, -h / 2 + 1, 8, 4); // headlights
        if (k > 0) {                              // muddy water closing over it
            ctx.globalAlpha = 0.65 * k;
            ctx.fillStyle = '#2b3e50';
            roundRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 9); ctx.fill();
        }
        ctx.restore();
        drawSinkEffects();
    }

    function drawDuck(d) {
        const bobY = Math.sin(d.bob) * 2;
        ctx.save();
        ctx.translate(d.x, d.y + bobY);
        ctx.scale(d.dir, 1);
        ctx.fillStyle = '#6d4c41';
        ctx.beginPath(); ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2); ctx.fill();   // body
        ctx.fillStyle = '#2e7d32';
        ctx.beginPath(); ctx.arc(8, -6, 4.5, 0, Math.PI * 2); ctx.fill();          // green head
        ctx.fillStyle = '#ffb300';
        ctx.beginPath(); ctx.moveTo(12, -6); ctx.lineTo(17, -5); ctx.lineTo(12, -4); ctx.fill(); // bill
        ctx.restore();
    }

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    function wrapText(text, x, y, maxW, lineH) {
        const words = text.split(' ');
        let line = '', yy = y;
        for (const word of words) {
            const test = line ? line + ' ' + word : word;
            if (ctx.measureText(test).width > maxW && line) {
                ctx.fillText(line, x, yy);
                line = word; yy += lineH;
            } else {
                line = test;
            }
        }
        if (line) ctx.fillText(line, x, yy);
    }

    // --- Endings ---
    const LOSSES = {
        ditch: {
            title: 'OFF THE ROAD',
            message: 'You couldn\'t see the edge of the road. You slid into the ditch and your car submerged.',
            color: '#4dd0e1'
        },
        log: {
            title: 'STALLED',
            message: 'You hit a log hiding under the water. Your engine stalled, and the water is still rising.',
            color: '#ffb74d'
        },
        swept: {
            title: 'SWEPT AWAY',
            message: 'The water got deep enough to lift your car, and the current carried it off the road.',
            color: '#ef5350'
        }
    };

    // Both quotes are word for word from the NWS page at NWS_URL (checked Dec 14, 2026).
    function setFact(d) {
        const link = '<a href="' + NWS_URL + '" target="_blank">Turn Around Don\'t Drown</a>';
        const fact = d >= FLOAT_DEPTH
            ? { quote: 'It takes just 12 inches of rushing water to carry away most cars and just 2 feet of rushing water can carry away SUVs and trucks.',
                source: 'National Weather Service, ' + link }
            : { quote: 'Over half of all flood-related drownings occur when a vehicle is driven into hazardous flood water.',
                source: 'Centers for Disease Control and Prevention, quoted by the National Weather Service, ' + link };
        document.getElementById('modal-fact').innerHTML =
            '<p>"' + fact.quote + '"</p><p class="fact-source">' + fact.source + '</p>';
    }

    function lose(reason) {
        startSinking(reason);
    }

    function showLoss(reason) {
        state = 'over';
        losses++;
        steer = 0;
        const info = LOSSES[reason];
        const title = document.getElementById('modal-title');
        title.textContent = info.title;
        title.style.color = info.color;
        document.getElementById('modal-message').textContent = info.message;
        document.getElementById('modal-stats').textContent =
            'You made it ' + Math.floor(distance) + ' feet, in ' + Math.floor(depth) + ' inches of water.';
        const ducksEl = document.getElementById('modal-ducks');
        ducksEl.textContent = 'Ducks killed: ' + ducksKilled;
        ducksEl.classList.remove('hidden');
        document.getElementById('rescue-link-container').classList.toggle('hidden', reason !== 'ditch');
        setFact(depth);
        document.getElementById('modal-lesson').textContent =
            'There was never a way through. There never is. The only way to win is to turn around.';
        const hint = document.getElementById('modal-hint');
        hint.textContent = 'Hint: look for the yellow button.';
        hint.classList.toggle('hidden', losses < 2);
        document.getElementById('modal-share-btn').classList.add('hidden');
        document.getElementById('restart-btn').textContent = 'TRY AGAIN';
        showModal();
    }

    function win(beforeDrivingIn) {
        state = 'over';
        steer = 0;
        const title = document.getElementById('modal-title');
        title.textContent = 'YOU WIN';
        title.style.color = '#66bb6a';
        document.getElementById('modal-message').textContent = beforeDrivingIn
            ? 'You turned around before you ever drove in. Perfect score. That\'s the only way to win, on this road or any other flooded one.'
            : 'You turned around. That\'s the only way to win, on this road or any other flooded one.';
        document.getElementById('modal-stats').textContent = beforeDrivingIn
            ? ''
            : 'You turned back after ' + Math.floor(distance) + ' feet, in ' + Math.floor(depth) +
              ' inches of water. Good call. Even better: don\'t drive in at all.';
        document.getElementById('modal-ducks').classList.add('hidden');
        document.getElementById('rescue-link-container').classList.add('hidden');
        setFact(0);
        document.getElementById('modal-lesson').textContent = 'Turn around. Don\'t drown.';
        document.getElementById('modal-hint').classList.add('hidden');
        document.getElementById('modal-share-btn').classList.remove('hidden');
        document.getElementById('restart-btn').textContent = 'PLAY AGAIN';
        showModal();
        if (!reduceMotion) launchConfetti();
    }

    function showModal() {
        canvas.classList.remove('playing');
        modal.classList.remove('hidden');
        modal.querySelector('.modal-content').focus({ preventScroll: true });
    }

    // Confetti on its own full-screen layer, above the win screen
    function launchConfetti() {
        const fx = document.createElement('canvas');
        fx.className = 'confetti-layer';
        fx.width = window.innerWidth * dpr;
        fx.height = window.innerHeight * dpr;
        document.body.appendChild(fx);
        const c2 = fx.getContext('2d');
        c2.scale(dpr, dpr);
        const colors = ['#e53935', '#fbc02d', '#43a047', '#1e88e5', '#ffffff'];
        const vw = window.innerWidth, vh = window.innerHeight;
        let bits = [];
        for (let i = 0; i < 150; i++) {
            bits.push({
                x: vw / 2, y: vh * 0.45,
                vx: (Math.random() - 0.5) * vw * 1.6, vy: -200 - Math.random() * vh * 0.9,
                rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
                color: colors[i % colors.length]
            });
        }
        let last = 0;
        function frame(ts) {
            const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
            last = ts;
            c2.clearRect(0, 0, vw, vh);
            for (const b of bits) {
                b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 900 * dt; b.vx *= Math.pow(0.4, dt); b.rot += b.vr * dt;
                c2.save();
                c2.translate(b.x, b.y); c2.rotate(b.rot);
                c2.fillStyle = b.color;
                c2.fillRect(-5, -3, 10, 6);
                c2.restore();
            }
            bits = bits.filter((b) => b.y < vh + 20);
            if (bits.length) requestAnimationFrame(frame);
            else fx.remove();
        }
        requestAnimationFrame(frame);
    }
});
