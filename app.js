(() => {
  'use strict';

  const DATA = window.TETANGGA_MAP_DATA;
  if (!DATA) {
    console.error('TETANGGA_MAP_DATA tidak ditemukan. Jalankan scripts/sync_poi.py terlebih dahulu.');
    return;
  }

  const CFG = DATA.config || {};
  const IS_DRIVE = CFG.travelMode === 'drive' || (CFG.routing && CFG.routing.mode === 'drive');
  const VEHICLE_FACES_LEFT = Boolean(CFG.vehicleFacesLeft);
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Apply dynamic brand theme & metadata from config.json
  function applyBrandConfig() {
    if (CFG.pageTitle) document.title = CFG.pageTitle;
    if (CFG.colors) {
      const root = document.documentElement.style;
      if (CFG.colors.primary) root.setProperty('--brand-blue', CFG.colors.primary);
      if (CFG.colors.primaryDeep) root.setProperty('--brand-blue-deep', CFG.colors.primaryDeep);
      if (CFG.colors.primarySoft) root.setProperty('--brand-blue-soft', CFG.colors.primarySoft);
      if (CFG.colors.primaryTint) root.setProperty('--brand-blue-tint', CFG.colors.primaryTint);
      if (CFG.colors.accent) root.setProperty('--brand-yellow', CFG.colors.accent);
      if (CFG.colors.accentSoft) root.setProperty('--brand-yellow-soft', CFG.colors.accentSoft);
    }
    const walkerImg = document.getElementById('walker-img');
    if (walkerImg && CFG.vehicleIcon) {
      walkerImg.setAttribute('href', CFG.vehicleIcon);
    }
    const ctaEl = document.getElementById('booking-cta');
    if (ctaEl && CFG.whatsappNumber) {
      const msg = encodeURIComponent(CFG.whatsappMessage || `Halo ${CFG.propertyName || ''}, saya tertarik untuk booking!`);
      ctaEl.href = `https://wa.me/${String(CFG.whatsappNumber).replace(/[^\d]/g, '')}?text=${msg}`;
      const txtEl = ctaEl.querySelector('.booking-cta__text');
      if (txtEl && CFG.bookingButtonText) txtEl.textContent = CFG.bookingButtonText;
    }
  }

  // ==================== CARTOON SOUND EFFECTS (Web Audio API — 0 KB!) ====================
  const SoundFX = (() => {
    let ctx = null;
    let enabled = true;
    try {
      const saved = localStorage.getItem('tetangga_sfx_enabled');
      if (saved === 'false') enabled = false;
    } catch (_) {}

    function ensureCtx() {
      if (!enabled) return null;
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function playClick() {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.065);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    function playStep(stepIndex) {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const isRight = stepIndex % 2 === 1;
      const osc = c.createOscillator();
      const gain = c.createGain();
      if (IS_DRIVE) {
        // Playful cartoon SUV putt-putt / engine hum pulse
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isRight ? 165 : 145, now);
        osc.frequency.exponentialRampToValueAtTime(isRight ? 120 : 108, now + 0.075);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.09);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isRight ? 540 : 460, now);
        osc.frequency.exponentialRampToValueAtTime(isRight ? 330 : 280, now + 0.048);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.056);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    }

    function playArrive() {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const notes = [
        { freq: 783.99, start: 0.0, dur: 0.16, vol: 0.12 },
        { freq: 1046.5, start: 0.085, dur: 0.28, vol: 0.14 },
      ];
      for (const n of notes) {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.001, now + n.start);
        gain.gain.linearRampToValueAtTime(n.vol, now + n.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      }
    }

    function playBack() {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.11);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.1, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    return {
      isEnabled: () => enabled,
      toggle() {
        enabled = !enabled;
        try {
          localStorage.setItem('tetangga_sfx_enabled', String(enabled));
        } catch (_) {}
        if (enabled) playClick();
        return enabled;
      },
      playClick,
      playStep,
      playArrive,
      playBack,
    };
  })();

  // ==================== DOM REFERENCES ====================
  const topBar = document.getElementById('top-bar');
  const topBarText = document.getElementById('top-bar-text');
  const filterChipsContainer = document.getElementById('filter-chips');
  const mapStage = document.getElementById('map-stage');
  const mapSvg = document.getElementById('map-svg');
  const roadsCasingGroup = document.getElementById('roads-casing');
  const roadsFillGroup = document.getElementById('roads-fill');
  const routePreviewPath = document.getElementById('route-preview');
  const routeGlowPath = document.getElementById('route-glow');
  const routeMainPath = document.getElementById('route-main');
  const routeCorePath = document.getElementById('route-core');
  const streetLabelsLayer = document.getElementById('street-labels-layer');
  const homeLayer = document.getElementById('home-layer');
  const poisLayer = document.getElementById('pois-layer');
  const walkerLayer = document.getElementById('walker-layer');
  const walkerBob = document.getElementById('walker-bob');

  const detailBackdrop = document.getElementById('detail-backdrop');
  const poiDetail = document.getElementById('poi-detail');
  const detailIcon = document.getElementById('detail-icon');
  const detailCategory = document.getElementById('detail-category');
  const detailDistance = document.getElementById('detail-distance');
  const detailName = document.getElementById('detail-name');
  const detailDesc = document.getElementById('detail-desc');
  const detailGmapsLink = document.getElementById('detail-gmaps-link');
  const detailThumb = document.getElementById('detail-thumb');
  const detailGmapsTitle = document.getElementById('detail-gmaps-title');
  const detailGmapsAddr = document.getElementById('detail-gmaps-addr');
  const detailGmapsDomain = document.getElementById('detail-gmaps-domain');
  const detailWalkNote = document.getElementById('detail-walk-note');

  const bottomPillText = document.getElementById('bottom-pill-text');
  const soundBtn = document.getElementById('sound-btn');
  const soundIconOn = document.getElementById('sound-icon-on');
  const soundIconOff = document.getElementById('sound-icon-off');

  // ==================== FILTER GROUPING (from config.json) ====================
  const FILTER_GROUPS = (CFG.filterGroups && CFG.filterGroups.length)
    ? CFG.filterGroups
    : [
        { id: 'all', label: 'Semua' },
        { id: 'minuman', label: 'Minuman', cats: ['kopi', 'yogurt'] },
        { id: 'makan', label: 'Makan', cats: ['masakan_indonesia', 'masakan_internasional', 'bakmi', 'bubur', 'dimsum', 'sate', 'kebab'] },
        { id: 'kue', label: 'Kue & Jajan', cats: ['kue', 'roti', 'jajanan'] },
        { id: 'belanja', label: 'Belanja', cats: ['belanja'] },
        { id: 'taman', label: 'Taman', cats: ['taman'] },
        { id: 'masjid', label: 'Masjid', cats: ['masjid'] },
        { id: 'apotek', label: 'Apotek', cats: ['apotek'] },
      ];

  // Application State
  const state = {
    mode: 'home', // 'home' | 'walking' | 'detail'
    activeFilter: 'all',
    activePoi: null,
    walkAnimId: null,
    walkDelayTimer: null,
    camAnimId: null,
    viewBox: { x: 0, y: 0, w: 1200, h: 1200 },
    homeViewBox: { x: 0, y: 0, w: 1200, h: 1200 },
    isDragging: false,
    dragMoved: false,
    dragStart: null,
    dragStartVB: null,
    pointers: new Map(),
    pinchStartDist: 0,
    pinchStartVB: null,
  };

  const poiElements = new Map();
  const poiLabelMeta = new Map(); // id -> { labelGroup, w, h }
  let activeFiltersList = [];

  // Helpers
  function elSvg(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function pointsToPath(pts) {
    if (!pts || pts.length < 2) return '';
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i][0]} ${pts[i][1]}`;
    }
    return d;
  }

  function formatCategory(cat) {
    return (cat || '').replace(/_/g, ' ');
  }

  function formatDistanceKm(poi) {
    const km = poi.distanceKm;
    if (typeof km !== 'number') return '';
    const formatted = km < 1 ? km.toFixed(2).replace('.', ',') : km.toFixed(2).replace(/0$/, '').replace('.', ',');
    const shortName = CFG.shortName || CFG.propertyName || 'Home';
    return `${formatted} km dari ${shortName}`;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function poiMatchesFilter(poi, filterId) {
    if (filterId === 'all') return true;
    const grp = activeFiltersList.find((f) => f.id === filterId);
    if (!grp) return true;
    const catLow = (poi.category || '').toLowerCase();
    return grp.cats ? grp.cats.includes(catLow) : true;
  }

  // Compute responsive home viewBox framing TeTangGa Bandung & visible POIs tightly and cleanly
  function computeHomeViewBox(filterId = state.activeFilter) {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(400, window.innerHeight);
    const aspect = vw / vh;
    const [cx, cy] = DATA.meta.center;
    const maxRoadHalf = (DATA.meta.svgSize / 2) - 24;

    const visiblePois = DATA.pois.filter((p) => poiMatchesFilter(p, filterId));
    const targetPois = visiblePois.length > 0 ? visiblePois : DATA.pois;

    // On portrait phones, frame the bounding box of Home + visible POIs nicely so icons look crisp and big
    const xs = [cx, ...targetPois.map((p) => p.displayX)];
    const ys = [cy, ...targetPois.map((p) => p.displayY)];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const padX = filterId === 'all' ? 62 : 95;
    const padY = filterId === 'all' ? 92 : 115;

    let viewCenterX, viewCenterY, halfW, halfH;
    if (aspect >= 0.95) {
      // Desktop/Landscape: keep TeTangGa Bandung prominently centered
      const symHalfX = Math.max(210, ...targetPois.map((p) => Math.abs(p.displayX - cx))) + padX;
      const symHalfY = Math.max(190, ...targetPois.map((p) => Math.abs(p.displayY - cy))) + padY;
      viewCenterX = cx;
      viewCenterY = cy;
      if (symHalfX / symHalfY > aspect) {
        halfW = symHalfX;
        halfH = halfW / aspect;
      } else {
        halfH = symHalfY;
        halfW = halfH * aspect;
      }
    } else {
      // Mobile Portrait: center smoothly on the visible cluster (keeping Home clearly visible!) so POIs aren't tiny
      viewCenterX = (minX + maxX) / 2;
      viewCenterY = (minY + maxY) / 2;
      const spanHalfX = Math.max(170, (maxX - minX) / 2 + padX);
      const spanHalfY = Math.max(200, (maxY - minY) / 2 + padY);
      if (spanHalfX / spanHalfY > aspect) {
        halfW = spanHalfX;
        halfH = halfW / aspect;
      } else {
        halfH = spanHalfY;
        halfW = halfH * aspect;
      }
    }

    // Clamp to road network edges so roads always fill 100% of screen edge-to-edge
    if (halfH > maxRoadHalf) {
      halfH = maxRoadHalf;
      halfW = halfH * aspect;
    }
    if (halfW > maxRoadHalf) {
      halfW = maxRoadHalf;
      halfH = halfW / aspect;
    }

    // Account for top corporate header + filter bar
    const topBarOffsetRatio = (topBar.offsetHeight || 96) / vh;
    const yShift = -(halfH * topBarOffsetRatio * 0.35);

    return {
      x: viewCenterX - halfW,
      y: viewCenterY - halfH + yShift,
      w: halfW * 2,
      h: halfH * 2,
    };
  }

  function computePoiZoomViewBox(poi) {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(400, window.innerHeight);
    const aspect = vw / vh;
    const baseSpan = vw < 640 ? 270 : 320;
    let w, h;
    if (aspect >= 1) {
      h = baseSpan;
      w = h * aspect;
    } else {
      w = baseSpan;
      h = w / aspect;
    }
    const yOffset = h * 0.16;
    return {
      x: poi.x - w / 2,
      y: poi.y - h / 2 + yOffset,
      w,
      h,
    };
  }

  function applyViewBox(vb) {
    state.viewBox = { ...vb };
    mapSvg.setAttribute('viewBox', `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`);
  }

  function animateCameraTo(targetVB, duration = 640, onDone = null) {
    if (state.camAnimId) {
      cancelAnimationFrame(state.camAnimId);
      state.camAnimId = null;
    }
    const startVB = { ...state.viewBox };
    const startTime = performance.now();

    function step(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const e = easeInOutCubic(t);
      applyViewBox({
        x: startVB.x + (targetVB.x - startVB.x) * e,
        y: startVB.y + (targetVB.y - startVB.y) * e,
        w: startVB.w + (targetVB.w - startVB.w) * e,
        h: startVB.h + (targetVB.h - startVB.h) * e,
      });
      if (t < 1) {
        state.camAnimId = requestAnimationFrame(step);
      } else {
        state.camAnimId = null;
        if (onDone) onDone();
      }
    }
    state.camAnimId = requestAnimationFrame(step);
  }

  // ==================== SMART 4-DIRECTION LABEL PLACEMENT (Bottom / Right / Top / Left) ====================
  function boxesOverlapArea(a, b) {
    const ox = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
    const oy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
    return ox * oy;
  }

  function layoutVisibleLabels(filterId = state.activeFilter) {
    const visiblePois = DATA.pois.filter((p) => poiMatchesFilter(p, filterId));
    const isFiltered = filterId !== 'all';
    const iconRadius = isFiltered ? 14.5 : 11.5;

    // Obstacles: Home icon + IG pill + every visible POI icon
    const h = DATA.home;
    const iconObstacles = [
      { x1: h.x - 16, y1: h.y - 16, x2: h.x + 16, y2: h.y + 15 },
      { x1: h.x - 48, y1: h.y + 12, x2: h.x + 36, y2: h.y + 30 },
    ];
    for (const p of visiblePois) {
      iconObstacles.push({
        id: p.id,
        x1: p.displayX - iconRadius,
        y1: p.displayY - iconRadius,
        x2: p.displayX + iconRadius,
        y2: p.displayY + iconRadius,
      });
    }

    const placedLabelBoxes = [];

    // Sort from densest central POIs outward so tight clusters get first pick of open sides
    const ordered = [...visiblePois].sort((a, b) => {
      const da = Math.hypot(a.displayX - h.x, a.displayY - h.y);
      const db = Math.hypot(b.displayX - h.x, b.displayY - h.y);
      return da - db;
    });

    for (const p of ordered) {
      const meta = poiLabelMeta.get(p.id);
      if (!meta) continue;
      const { labelGroup, w, h: lh } = meta;
      const gap = isFiltered ? 16 : 13;

      // Candidate offsets (cx, cy) relative to the POI's center (displayX, displayY):
      // Strict non-overlapping placement across Bottom, Left, Right, Top, and clean side-diagonals
      let candidates = [
        { ox: 0, oy: gap + lh / 2, bias: 0 },                                  // Bottom
        { ox: gap + w / 2, oy: 0, bias: 4 },                                   // Right
        { ox: 0, oy: -(gap + lh / 2), bias: 6 },                               // Top
        { ox: -(gap + w / 2), oy: 0, bias: 8 },                                // Left
        { ox: -(gap + w / 2), oy: gap * 0.65 + lh / 2, bias: 11 },             // Left-Down
        { ox: gap + w / 2, oy: gap * 0.65 + lh / 2, bias: 12 },                // Right-Down
        { ox: -(gap + w / 2), oy: -(gap * 0.65 + lh / 2), bias: 14 },          // Left-Up
        { ox: gap + w / 2, oy: -(gap * 0.65 + lh / 2), bias: 15 },             // Right-Up
        { ox: -(gap + w / 2 + 8), oy: lh * 0.4, bias: 18 },                    // Far-Left-Down
        { ox: 0, oy: gap + lh * 1.4, bias: 22 },                               // Far-Bottom
      ];

      // Optional per-POI anchor overrides from config.json (keeps template generic for any Airbnb!)
      const overrides = CFG.labelAnchorOverrides || {};
      const ov = overrides[p.id];
      let lockedAnchor = null;
      if (ov) {
        if (ov.side === 'south') {
          lockedAnchor = { ox: ov.ox || 0, oy: gap + lh / 2 + (ov.oyBonus || 0) };
        } else if (ov.side === 'north') {
          lockedAnchor = { ox: ov.ox || 0, oy: -(gap + lh / 2 + (ov.oyBonus || 0)) };
        } else if (ov.side === 'west') {
          lockedAnchor = { ox: -(gap + w / 2 - 1) + (ov.ox || 0), oy: ov.oy || 0 };
        } else if (ov.side === 'east') {
          lockedAnchor = { ox: (gap + w / 2 + 1) + (ov.ox || 0), oy: ov.oy || 0 };
        }
      }

      let bestCand = lockedAnchor || candidates[0];
      if (!lockedAnchor) {
        let bestScore = Infinity;

        for (const c of candidates) {
          const bx1 = p.displayX + c.ox - w / 2 - 2.5;
          const by1 = p.displayY + c.oy - lh / 2 - 2.5;
          const bx2 = p.displayX + c.ox + w / 2 + 2.5;
          const by2 = p.displayY + c.oy + lh / 2 + 2.5;
          const box = { x1: bx1, y1: by1, x2: bx2, y2: by2 };

          let score = c.bias;
          for (const obs of iconObstacles) {
            if (obs.id === p.id) continue;
            const area = boxesOverlapArea(box, obs);
            if (area > 0) score += 900 + area * 12;
          }
          for (const pl of placedLabelBoxes) {
            const area = boxesOverlapArea(box, pl);
            if (area > 0) score += 800 + area * 12;
          }
          if (score < bestScore) {
            bestScore = score;
            bestCand = c;
            if (score === c.bias) break; // Perfect zero-overlap spot found!
          }
        }
      }

      placedLabelBoxes.push({
        x1: p.displayX + bestCand.ox - w / 2 - 2,
        y1: p.displayY + bestCand.oy - lh / 2 - 2,
        x2: p.displayX + bestCand.ox + w / 2 + 2,
        y2: p.displayY + bestCand.oy + lh / 2 + 2,
      });

      labelGroup.setAttribute('transform', `translate(${bestCand.ox.toFixed(1)}, ${bestCand.oy.toFixed(1)})`);
    }
  }

  // ==================== BUILD FILTER CHIPS ====================
  function renderFilterChips() {
    const knownCats = new Set();
    for (const g of FILTER_GROUPS) {
      if (g.cats) g.cats.forEach((c) => knownCats.add(c));
    }

    const extraGroups = [];
    const seenExtra = new Set();
    for (const p of DATA.pois) {
      const c = (p.category || '').toLowerCase();
      if (c && !knownCats.has(c) && !seenExtra.has(c)) {
        seenExtra.add(c);
        extraGroups.push({ id: `cat-${c}`, label: formatCategory(p.category), cats: [c] });
      }
    }

    activeFiltersList = [...FILTER_GROUPS, ...extraGroups].filter((grp) => {
      if (grp.id === 'all') return true;
      return DATA.pois.some((p) => grp.cats.includes((p.category || '').toLowerCase()));
    });

    filterChipsContainer.innerHTML = '';
    for (const grp of activeFiltersList) {
      const count = grp.id === 'all'
        ? DATA.pois.length
        : DATA.pois.filter((p) => grp.cats.includes((p.category || '').toLowerCase())).length;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-chip${grp.id === state.activeFilter ? ' is-active' : ''}`;
      btn.dataset.filterId = grp.id;
      btn.innerHTML = `<span>${grp.label}</span><span class="filter-chip__count">${count}</span>`;

      btn.addEventListener('click', () => {
        if (state.mode !== 'home') return;
        SoundFX.playClick();
        setFilter(grp.id);
      });
      filterChipsContainer.appendChild(btn);
    }
  }

  function setFilter(filterId) {
    state.activeFilter = filterId;
    const isFiltered = filterId !== 'all';

    mapStage.classList.toggle('is-filtered', isFiltered);
    mapStage.classList.toggle('is-all-icons-only', !isFiltered);

    filterChipsContainer.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.filterId === filterId);
    });

    for (const poi of DATA.pois) {
      const visible = poiMatchesFilter(poi, filterId);
      const el = poiElements.get(poi.id);
      if (el) el.classList.toggle('is-filtered-out', !visible);
    }

    // Recompute clean 4-direction label anchors for the currently visible POIs
    layoutVisibleLabels(filterId);

    state.homeViewBox = computeHomeViewBox(filterId);
    animateCameraTo(state.homeViewBox, 520);

    bottomPillText.textContent = isFiltered
      ? 'Ketuk ikon untuk lihat rute'
      : 'Ketuk ikon atau pilih kategori';
  }

  // ==================== RENDER ROADS, HOME, POIS ====================
  function renderRoads() {
    const tierOrder = { path: 0, alley: 1, minor: 2, medium: 3, major: 4 };
    const sorted = [...DATA.roads].sort((a, b) => (tierOrder[a.tier] ?? 2) - (tierOrder[b.tier] ?? 2));

    const casingFrag = document.createDocumentFragment();
    const fillFrag = document.createDocumentFragment();

    for (const r of sorted) {
      const d = pointsToPath(r.pts);
      if (!d) continue;
      casingFrag.appendChild(elSvg('path', { d, class: `road-casing--${r.tier}` }));
      fillFrag.appendChild(elSvg('path', { d, class: `road-fill--${r.tier}` }));
    }

    roadsCasingGroup.appendChild(casingFrag);
    roadsFillGroup.appendChild(fillFrag);
  }

  function renderHome() {
    const h = DATA.home;
    const propName = CFG.propertyName || 'Villaito Dago';
    const g = elSvg('g', {
      class: 'home-marker',
      transform: `translate(${h.x}, ${h.y})`,
      role: 'button',
      tabindex: '0',
      'aria-label': `${propName} (${CFG.igHandle || DATA.meta.igHandle})`,
    });

    const inner = elSvg('g', { class: 'home-marker__inner' });

    // Dual looping radar ripples so the compact house stays unmistakably the center of the map!
    inner.appendChild(elSvg('circle', { cx: 0, cy: 0, r: 15, class: 'home-ripple' }));
    inner.appendChild(elSvg('circle', { cx: 0, cy: 0, r: 15, class: 'home-ripple--delayed' }));

    // Compact house icon (26x26) with gentle looping heartbeat pulse — keeps Jl. Muararajeun Baru 100% visible!
    const housePulse = elSvg('g', { class: 'home-house-pulse' });
    housePulse.appendChild(elSvg('image', {
      href: h.icon || 'assets/icons/home.png',
      x: -13,
      y: -14,
      width: 26,
      height: 26,
      filter: 'url(#marker-shadow)',
    }));
    inner.appendChild(housePulse);

    const handle = CFG.igHandle || DATA.meta.igHandle || '@tetangga.bandung';
    const igUsername = handle.replace(/^@/, '');
    const igUrl = CFG.igUrl || `https://www.instagram.com/${igUsername}/`;
    const pillW = Math.max(78, handle.length * 4.2 + 18);
    const pillX = -pillW / 2;
    const pillY = 13;

    const accentColor = (CFG.colors && CFG.colors.accent) || '#FFB804';
    const igLink = elSvg('a', {
      href: igUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
      class: 'home-ig-link',
      'aria-label': `Buka Instagram ${handle}`,
    });

    igLink.appendChild(elSvg('rect', {
      x: pillX,
      y: pillY,
      width: pillW,
      height: 13,
      rx: 6.5,
      class: 'home-pill-bg',
    }));

    const igIcon = elSvg('g', {
      transform: `translate(${(pillX + 5).toFixed(1)}, ${(pillY + 2.7).toFixed(1)}) scale(0.31)`,
      fill: 'none',
      stroke: accentColor,
      'stroke-width': '2.6',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    igIcon.appendChild(elSvg('rect', { x: 2, y: 2, width: 20, height: 20, rx: 5, ry: 5 }));
    igIcon.appendChild(elSvg('circle', { cx: 12, cy: 12, r: 4.5 }));
    igIcon.appendChild(elSvg('circle', { cx: 17.5, cy: 6.5, r: 1.3, fill: accentColor, stroke: 'none' }));
    igLink.appendChild(igIcon);

    const txt = elSvg('text', {
      x: pillX + pillW / 2 + 4.2,
      y: pillY + 8.9,
      'text-anchor': 'middle',
      class: 'home-pill-text',
    });
    txt.textContent = handle;
    igLink.appendChild(txt);

    igLink.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.dragMoved) {
        e.preventDefault();
        return;
      }
      SoundFX.playClick();
    });

    inner.appendChild(igLink);
    g.appendChild(inner);

    g.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.dragMoved) return;
      if (state.mode !== 'home') {
        returnToHome();
      } else {
        SoundFX.playClick();
        window.open(igUrl, '_blank', 'noopener,noreferrer');
      }
    });

    homeLayer.appendChild(g);
  }

  function renderPois() {
    const iconSize = 20;
    const halfIcon = iconSize / 2;

    for (const poi of DATA.pois) {
      const dx = poi.displayX;
      const dy = poi.displayY;

      const g = elSvg('g', {
        class: 'poi-marker',
        transform: `translate(${dx}, ${dy})`,
        role: 'button',
        tabindex: '0',
        'data-poi-id': poi.id,
        'aria-label': `${poi.displayName} — ${poi.description}`,
      });

      // Icon container (scales up cleanly on filter / hover)
      const iconWrap = elSvg('g', { class: 'poi-icon-wrap' });
      iconWrap.appendChild(elSvg('circle', { cx: 0, cy: 0, r: 13.5, class: 'poi-target-ring' }));
      iconWrap.appendChild(elSvg('image', {
        href: poi.icon,
        x: -halfIcon,
        y: -halfIcon,
        width: iconSize,
        height: iconSize,
        filter: 'url(#marker-shadow)',
      }));
      g.appendChild(iconWrap);

      // Compact label group (positioned dynamically in 4 directions around the icon!)
      const name = poi.displayName;
      let lines = [name];
      if (name.length > 16 && name.includes(' ')) {
        const words = name.split(' ');
        const mid = Math.ceil(words.length / 2);
        lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
      }
      const maxChars = Math.max(...lines.map((l) => l.length));
      const boxW = Math.max(42, maxChars * 4.9 + 12);
      const boxH = lines.length === 1 ? 15 : 24.5;

      const labelGroup = elSvg('g', {
        class: 'poi-label-group',
        transform: `translate(0, ${(halfIcon + 4 + boxH / 2).toFixed(1)})`,
      });

      labelGroup.appendChild(elSvg('rect', {
        x: -boxW / 2,
        y: -boxH / 2,
        width: boxW,
        height: boxH,
        rx: 5.5,
        class: 'poi-label-bg',
      }));

      lines.forEach((line, idx) => {
        const yOff = lines.length === 1 ? 3.1 : (-2.1 + idx * 10.2);
        const t = elSvg('text', {
          x: 0,
          y: yOff,
          'text-anchor': 'middle',
          class: 'poi-label-text',
        });
        t.textContent = line;
        labelGroup.appendChild(t);
      });

      g.appendChild(labelGroup);
      poiLabelMeta.set(poi.id, { labelGroup, w: boxW, h: boxH });

      const handleSelect = (e) => {
        e.stopPropagation();
        if (state.dragMoved) return;
        if (!poiMatchesFilter(poi, state.activeFilter)) return;
        SoundFX.playClick();
        if (state.mode === 'walking' && state.activePoi && state.activePoi.id === poi.id) {
          finishWalkImmediately(poi);
          return;
        }
        startWalkToPoi(poi);
      };

      g.addEventListener('click', handleSelect);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSelect(e);
        }
      });

      poisLayer.appendChild(g);
      poiElements.set(poi.id, g);
    }
  }

  // ==================== WALKING ANIMATION & STREET LABELS ====================
  function buildPolylineSampler(pts) {
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      cum.push(total);
    }
    return {
      total: total || 1,
      sample(progress) {
        const targetDist = Math.max(0, Math.min(1, progress)) * (total || 1);
        let idx = 1;
        while (idx < cum.length - 1 && cum[idx] < targetDist) {
          idx++;
        }
        const segStart = cum[idx - 1];
        const segEnd = cum[idx];
        const segLen = segEnd - segStart || 1;
        const localT = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));
        const p0 = pts[idx - 1];
        const p1 = pts[idx];
        const x = p0[0] + (p1[0] - p0[0]) * localT;
        const y = p0[1] + (p1[1] - p0[1]) * localT;
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        return { x, y, dx, dy, segIndex: idx, partialPts: [...pts.slice(0, idx), [x, y]] };
      },
    };
  }

  function clearRouteVisuals() {
    routePreviewPath.setAttribute('d', '');
    routeGlowPath.setAttribute('d', '');
    routeMainPath.setAttribute('d', '');
    routeCorePath.setAttribute('d', '');
    streetLabelsLayer.innerHTML = '';
    walkerLayer.classList.add('is-hidden');
  }

  function createStreetLabels(poi) {
    streetLabelsLayer.innerHTML = '';
    const labelNodes = [];
    const placed = [];

    for (const s of poi.streetLabels || []) {
      const textStr = s.name;
      const w = Math.max(48, textStr.length * 5.2 + 14);
      const h = 17;

      let sx = s.x;
      let sy = s.y;
      for (let attempt = 0; attempt < 8; attempt++) {
        const hit = placed.find(
          (prev) =>
            Math.abs(sx - prev.x) < (w + prev.w) / 2 + 6 &&
            Math.abs(sy - prev.y) < h + 5
        );
        if (!hit) break;
        sy += (attempt % 2 === 0 ? -1 : 1) * (h + 6) * (Math.floor(attempt / 2) + 1);
      }
      placed.push({ x: sx, y: sy, w, h });

      const outer = elSvg('g', { transform: `translate(${sx}, ${sy})` });
      const g = elSvg('g', { class: 'street-label' });

      g.appendChild(elSvg('rect', {
        x: -w / 2,
        y: -h / 2,
        width: w,
        height: h,
        rx: 5.5,
        class: 'street-label__bg',
      }));

      const txt = elSvg('text', {
        x: 0,
        y: 3.1,
        'text-anchor': 'middle',
        class: 'street-label__text',
      });
      txt.textContent = textStr;
      g.appendChild(txt);

      outer.appendChild(g);
      streetLabelsLayer.appendChild(outer);
      labelNodes.push({ el: g, trigger: s.trigger, shown: false });
    }
    return labelNodes;
  }

  function updatePoiVisualStates(activeId, isOpened = false) {
    for (const poi of DATA.pois) {
      const el = poiElements.get(poi.id);
      if (!el) continue;
      el.classList.remove('is-dimmed', 'is-target', 'is-opened');
      if (activeId) {
        if (poi.id === activeId) {
          el.classList.add(isOpened ? 'is-opened' : 'is-target');
          el.setAttribute('transform', `translate(${poi.x}, ${poi.y})`);
        } else {
          el.classList.add('is-dimmed');
          el.setAttribute('transform', `translate(${poi.displayX}, ${poi.displayY})`);
        }
      } else {
        el.setAttribute('transform', `translate(${poi.displayX}, ${poi.displayY})`);
      }
    }
  }

  function computeRouteFrameViewBox(poi) {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(400, window.innerHeight);
    const aspect = vw / vh;
    const pts = poi.routePoints || [[DATA.home.x, DATA.home.y], [poi.x, poi.y]];

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const spanX = Math.max(155, (maxX - minX) + 115);
    const spanY = Math.max(175, (maxY - minY) + 135);

    let w, h;
    if (spanX / spanY > aspect) {
      w = spanX;
      h = w / aspect;
    } else {
      h = spanY;
      w = h * aspect;
    }
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  function startWalkToPoi(poi) {
    if (state.walkAnimId) {
      cancelAnimationFrame(state.walkAnimId);
      state.walkAnimId = null;
    }
    if (state.walkDelayTimer) {
      clearTimeout(state.walkDelayTimer);
      state.walkDelayTimer = null;
    }

    closeDetailPanelVisuals();

    state.mode = 'walking';
    state.activePoi = poi;
    mapStage.classList.remove('is-detail');
    mapStage.classList.add('is-walking');

    topBar.classList.add('is-hidden');

    updatePoiVisualStates(poi.id, false);
    bottomPillText.textContent = IS_DRIVE
      ? `Berkendara menuju ${poi.displayName}...`
      : `Berjalan menuju ${poi.displayName}...`;

    const pts = poi.routePoints && poi.routePoints.length >= 2
      ? poi.routePoints
      : [[DATA.home.x, DATA.home.y], [poi.x, poi.y]];

    const fullPathD = pointsToPath(pts);
    routePreviewPath.setAttribute('d', fullPathD);
    routeGlowPath.setAttribute('d', '');
    routeMainPath.setAttribute('d', '');
    routeCorePath.setAttribute('d', '');

    const labelNodes = createStreetLabels(poi);
    const sampler = buildPolylineSampler(pts);

    // Smoothly pan & zoom camera back to frame Home -> new POI route
    const routeVB = computeRouteFrameViewBox(poi);
    const camShiftDist = Math.hypot(
      (routeVB.x + routeVB.w / 2) - (state.viewBox.x + state.viewBox.w / 2),
      (routeVB.y + routeVB.h / 2) - (state.viewBox.y + state.viewBox.h / 2)
    );
    const camDur = camShiftDist > 120 ? 680 : 540;
    animateCameraTo(routeVB, camDur);

    walkerLayer.setAttribute('transform', `translate(${pts[0][0]}, ${pts[0][1]})`);
    walkerLayer.classList.remove('is-hidden');

    const duration = Math.min(3100, Math.max(1900, 1600 + (poi.distanceMeters || 350) * 1.05));
    // Give a brief 240ms cinematic moment when panning back from a distant zoomed-in area
    const leadInMs = camShiftDist > 120 ? 240 : 60;

    state.walkDelayTimer = setTimeout(() => {
      state.walkDelayTimer = null;
      if (state.mode !== 'walking' || state.activePoi !== poi) return;

      const startTime = performance.now();
      let facingLeft = false;
      let lastStepCount = -1;

      function tick(now) {
        if (state.mode !== 'walking' || state.activePoi !== poi) return;

        const rawT = Math.min(1, (now - startTime) / duration);
        const progress = rawT < 0.1
          ? (rawT / 0.1) * 0.08
          : rawT > 0.92
            ? 0.94 + ((rawT - 0.92) / 0.08) * 0.06
            : 0.08 + ((rawT - 0.1) / 0.82) * 0.86;

        const sample = sampler.sample(progress);

        const trailD = pointsToPath(sample.partialPts);
        routeGlowPath.setAttribute('d', trailD);
        routeMainPath.setAttribute('d', trailD);
        routeCorePath.setAttribute('d', trailD);

        if (Math.abs(sample.dx) > 0.3) {
          facingLeft = sample.dx < 0;
        }

        const elapsed = now - startTime;
        const stepPeriodMs = IS_DRIVE ? 185 : 215;
        const stepCount = Math.floor(elapsed / stepPeriodMs);
        if (stepCount > lastStepCount && rawT < 0.97) {
          lastStepCount = stepCount;
          SoundFX.playStep(stepCount);
        }

        const stepPhase = (elapsed / stepPeriodMs) * Math.PI;
        const bobY = IS_DRIVE
          ? -Math.abs(Math.sin(stepPhase)) * 1.1
          : -Math.abs(Math.sin(stepPhase)) * 4.8;
        const tilt = IS_DRIVE
          ? Math.sin(stepPhase) * 2.0
          : Math.sin(stepPhase) * 6.8;
        const scaleX = VEHICLE_FACES_LEFT
          ? (facingLeft ? 1 : -1)
          : (facingLeft ? -1 : 1);

        walkerLayer.setAttribute('transform', `translate(${sample.x.toFixed(2)}, ${sample.y.toFixed(2)})`);
        walkerBob.setAttribute('transform', `translate(0, ${bobY.toFixed(2)}) rotate(${tilt.toFixed(1)}, 0, ${IS_DRIVE ? -7 : -18}) scale(${scaleX}, 1)`);

        for (const lbl of labelNodes) {
          if (!lbl.shown && progress >= lbl.trigger) {
            lbl.shown = true;
            lbl.el.classList.add('is-visible');
          }
        }

        if (rawT < 1) {
          state.walkAnimId = requestAnimationFrame(tick);
        } else {
          state.walkAnimId = null;
          onArriveAtPoi(poi, labelNodes, fullPathD);
        }
      }

      state.walkAnimId = requestAnimationFrame(tick);
    }, leadInMs);
  }

  function finishWalkImmediately(poi) {
    if (state.walkDelayTimer) {
      clearTimeout(state.walkDelayTimer);
      state.walkDelayTimer = null;
    }
    if (state.walkAnimId) {
      cancelAnimationFrame(state.walkAnimId);
      state.walkAnimId = null;
    }
    const pts = poi.routePoints || [[DATA.home.x, DATA.home.y], [poi.x, poi.y]];
    const fullPathD = pointsToPath(pts);
    const labelNodes = Array.from(streetLabelsLayer.querySelectorAll('.street-label')).map((el) => ({ el, shown: false }));
    onArriveAtPoi(poi, labelNodes, fullPathD);
  }

  function onArriveAtPoi(poi, labelNodes, fullPathD) {
    state.mode = 'detail';
    mapStage.classList.remove('is-walking');
    mapStage.classList.add('is-detail');

    SoundFX.playArrive();

    routeGlowPath.setAttribute('d', fullPathD);
    routeMainPath.setAttribute('d', fullPathD);
    routeCorePath.setAttribute('d', fullPathD);
    for (const lbl of labelNodes) {
      lbl.el.classList.add('is-visible');
    }

    walkerLayer.classList.add('is-hidden');
    updatePoiVisualStates(poi.id, true);

    const zoomVB = computePoiZoomViewBox(poi);
    animateCameraTo(zoomVB, 580);

    detailIcon.src = poi.icon;
    detailIcon.alt = poi.displayName;
    detailCategory.textContent = formatCategory(poi.category);
    detailDistance.textContent = formatDistanceKm(poi);
    detailName.textContent = poi.displayName;
    detailDesc.textContent = poi.description;

    detailGmapsLink.href = poi.mapsUrl;
    detailGmapsTitle.textContent = poi.gmapsTitle || poi.displayName;
    detailGmapsAddr.textContent = poi.gmapsAddress || 'Dago, Kota Bandung';
    if (detailGmapsDomain) {
      detailGmapsDomain.textContent = (poi.mapsUrl || '').includes('maps.app.goo.gl')
        ? 'maps.app.goo.gl'
        : 'maps.google.com';
    }
    if (poi.thumbnail) {
      detailThumb.src = poi.thumbnail;
      detailThumb.alt = `Foto ${poi.displayName}`;
      detailThumb.parentElement.style.display = 'block';
    } else {
      detailThumb.parentElement.style.display = 'none';
    }

    const etaMins = IS_DRIVE
      ? (poi.driveMinutes || Math.max(2, Math.round((poi.distanceMeters || 500) / 360)))
      : poi.walkMinutes;
    const travelLabel = IS_DRIVE ? 'berkendara' : 'jalan kaki';
    if (poi.streetLabels && poi.streetLabels.length > 0) {
      const via = poi.streetLabels.map((s) => s.name).join(' → ');
      detailWalkNote.textContent = `Estimasi ~${etaMins} menit ${travelLabel} • Lewat ${via}`;
    } else {
      const handle = CFG.igHandle || DATA.meta.igHandle || 'Home';
      detailWalkNote.textContent = `Estimasi ~${etaMins} menit ${travelLabel} dari ${handle}`;
    }

    detailBackdrop.classList.add('is-open');
    detailBackdrop.setAttribute('aria-hidden', 'false');
    poiDetail.classList.add('is-open');
    poiDetail.setAttribute('aria-hidden', 'false');

    bottomPillText.textContent = 'Ketuk luar kartu untuk tutup';
  }

  function closeDetailPanelVisuals() {
    detailBackdrop.classList.remove('is-open');
    detailBackdrop.setAttribute('aria-hidden', 'true');
    poiDetail.classList.remove('is-open');
    poiDetail.setAttribute('aria-hidden', 'true');
  }

  // Dismiss POI detail / cancel walk while STAYING in the current camera spot & zoom level!
  function returnToHome() {
    if (state.walkDelayTimer) {
      clearTimeout(state.walkDelayTimer);
      state.walkDelayTimer = null;
    }
    if (state.walkAnimId) {
      cancelAnimationFrame(state.walkAnimId);
      state.walkAnimId = null;
    }

    SoundFX.playBack();
    closeDetailPanelVisuals();
    clearRouteVisuals();
    updatePoiVisualStates(null, false);

    state.mode = 'home';
    state.activePoi = null;

    mapStage.classList.remove('is-walking', 'is-detail');
    topBar.classList.remove('is-hidden');

    layoutVisibleLabels(state.activeFilter);

    // Stay right at the current area & zoom level so the user can keep exploring nearby icons!
    bottomPillText.textContent = state.activeFilter === 'all'
      ? 'Ketuk ikon atau pilih kategori'
      : 'Ketuk ikon untuk lihat rute';
  }

  // ==================== PAN & ZOOM ====================
  function setupPanZoom() {
    mapSvg.addEventListener('pointerdown', (e) => {
      if (state.mode !== 'home') return;
      state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      state.dragMoved = false;

      if (state.pointers.size === 1) {
        state.isDragging = true;
        state.dragStart = { x: e.clientX, y: e.clientY };
        state.dragStartVB = { ...state.viewBox };
      } else if (state.pointers.size === 2) {
        state.isDragging = false;
        const pts = Array.from(state.pointers.values());
        state.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        state.pinchStartMid = {
          x: (pts[0].x + pts[1].x) / 2,
          y: (pts[0].y + pts[1].y) / 2,
        };
        state.pinchStartVB = { ...state.viewBox };
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!state.pointers.has(e.pointerId)) return;
      state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.mode !== 'home') return;

      if (state.pointers.size === 2 && state.pinchStartDist > 0) {
        const pts = Array.from(state.pointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const factor = Math.max(0.18, Math.min(2.6, state.pinchStartDist / Math.max(10, dist)));
        const vb = state.pinchStartVB;
        // Allow up to ~3x deeper zoom (min viewBox width 75) so users can inspect icons super clearly!
        const newW = Math.max(75, Math.min(DATA.meta.svgSize * 1.1, vb.w * factor));
        const newH = newW * (vb.h / vb.w);
        const rect = mapSvg.getBoundingClientRect();
        const curMidX = (pts[0].x + pts[1].x) / 2;
        const curMidY = (pts[0].y + pts[1].y) / 2;
        const startRelX = (state.pinchStartMid.x - rect.left) / rect.width;
        const startRelY = (state.pinchStartMid.y - rect.top) / rect.height;
        const curRelX = (curMidX - rect.left) / rect.width;
        const curRelY = (curMidY - rect.top) / rect.height;
        const anchorWorldX = vb.x + vb.w * startRelX;
        const anchorWorldY = vb.y + vb.h * startRelY;
        applyViewBox({
          x: anchorWorldX - newW * curRelX,
          y: anchorWorldY - newH * curRelY,
          w: newW,
          h: newH,
        });
        state.dragMoved = true;
        return;
      }

      if (state.isDragging && state.dragStart && state.dragStartVB) {
        const dxPx = e.clientX - state.dragStart.x;
        const dyPx = e.clientY - state.dragStart.y;
        if (Math.hypot(dxPx, dyPx) > 6) {
          state.dragMoved = true;
          const scaleX = state.dragStartVB.w / mapSvg.clientWidth;
          const scaleY = state.dragStartVB.h / mapSvg.clientHeight;
          applyViewBox({
            x: state.dragStartVB.x - dxPx * scaleX,
            y: state.dragStartVB.y - dyPx * scaleY,
            w: state.dragStartVB.w,
            h: state.dragStartVB.h,
          });
        }
      }
    });

    const endPointer = (e) => {
      state.pointers.delete(e.pointerId);
      if (state.pointers.size < 2) state.pinchStartDist = 0;
      if (state.pointers.size === 0) {
        state.isDragging = false;
        setTimeout(() => { state.dragMoved = false; }, 30);
      }
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);

    mapSvg.addEventListener('wheel', (e) => {
      if (state.mode !== 'home') return;
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.88;
      const vb = state.viewBox;
      const newW = Math.max(75, Math.min(DATA.meta.svgSize * 1.1, vb.w * factor));
      const newH = newW * (vb.h / vb.w);
      const rect = mapSvg.getBoundingClientRect();
      const mx = (e.clientX - rect.left) / rect.width;
      const my = (e.clientY - rect.top) / rect.height;
      const focusX = vb.x + vb.w * mx;
      const focusY = vb.y + vb.h * my;
      applyViewBox({
        x: focusX - newW * mx,
        y: focusY - newH * my,
        w: newW,
        h: newH,
      });
    }, { passive: false });
  }

  // ==================== SOUND TOGGLE & GLOBAL EVENTS ====================
  function updateSoundButtonUI() {
    const on = SoundFX.isEnabled();
    soundBtn.classList.toggle('is-muted', !on);
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', on ? 'Efek suara aktif' : 'Efek suara dimatikan');
    soundIconOn.classList.toggle('is-hidden', !on);
    soundIconOff.classList.toggle('is-hidden', on);
  }

  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    SoundFX.toggle();
    updateSoundButtonUI();
  });

  const bookingCta = document.getElementById('booking-cta');
  if (bookingCta) {
    bookingCta.addEventListener('click', (e) => {
      e.stopPropagation();
      SoundFX.playClick();
    });
  }

  detailBackdrop.addEventListener('click', () => {
    if (state.mode === 'detail') returnToHome();
  });

  mapSvg.addEventListener('click', () => {
    if (state.mode === 'walking' || state.mode === 'detail') {
      returnToHome();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.mode !== 'home') {
      returnToHome();
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      state.homeViewBox = computeHomeViewBox(state.activeFilter);
      if (state.mode === 'home') {
        applyViewBox(state.homeViewBox);
      } else if (state.mode === 'detail' && state.activePoi) {
        applyViewBox(computePoiZoomViewBox(state.activePoi));
      }
    }, 120);
  });

  // ==================== INIT ====================
  function init() {
    applyBrandConfig();
    if (CFG.topBarText || (DATA.meta && DATA.meta.topBarText)) {
      topBarText.textContent = CFG.topBarText || DATA.meta.topBarText;
    }
    mapStage.classList.add('is-all-icons-only');
    updateSoundButtonUI();
    renderFilterChips();
    renderRoads();
    renderHome();
    renderPois();
    layoutVisibleLabels('all');
    setupPanZoom();

    state.homeViewBox = computeHomeViewBox('all');
    applyViewBox(state.homeViewBox);
    bottomPillText.textContent = 'Ketuk ikon atau pilih kategori';
  }

  init();
})();
