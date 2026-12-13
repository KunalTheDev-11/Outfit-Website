import {
  RING_FEEL,
  clamp,
  computeClassicPose,
  computeFrameHeight,
  computeRingPose,
  computeStageMetrics,
  mod,
  resolveVariantSelection,
  shortestDelta,
  stepClassicBody,
  stepRingSpring,
} from './runway-math.js';

const SHEET_TOKENS = [
  '--rw-panel',
  '--rw-text',
  '--rw-muted',
  '--rw-line',
  '--rw-accent',
  '--rw-on-accent',
  '--rw-btn-bg',
  '--rw-btn-fg',
  '--rw-btn-radius',
  '--rw-pill-radius',
  '--rw-bar-r',
  '--rw-thumb-radius',
  '--rw-pt-size',
  '--rw-price',
  '--rw-opt',
  '--rw-ease',
  '--rw-ease-sheet',
  '--rw-ease-spring',
];

export class RunwaySection extends HTMLElement {
  constructor() {
    super();
    this.bag = null;
    this.initialized = false;
  }

  setBag(bag) {
    this.bag = bag;
  }

  connectedCallback() {
    if (this.initialized) return;
    this.initialized = true;

    this.reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    this.finePointer = window.matchMedia(
      '(hover: hover) and (pointer: fine)',
    ).matches;

    this.feel = RING_FEEL[this.dataset.feel] || RING_FEEL.balanced;
    this.blurEnabled = this.dataset.blur !== 'false';
    this.dStyle = this.dataset.style || 'ring';
    this.mStyle = this.dataset.mstyle || 'classic';
    this.fit = this.dataset.fit !== 'false';
    this.heightMode = this.dataset.heightMode || 'original';
    this.heightVh = Number(this.dataset.heightVh) || 100;
    this.mHeightMode = this.dataset.mheightMode || 'custom';
    this.mHeightVh = Number(this.dataset.mheightVh) || 109;
    this.autoplayAttr = this.dataset.autoplay === 'true';
    this.speed = Number(this.dataset.speed) || 5000;
    this.msgChoose = this.dataset.msgChoose || 'Pick a size for: [items]';
    this.msgError =
      this.dataset.msgError || 'Couldn’t add to bag. Please try again.';
    this.msgSoldout = this.dataset.msgSoldout || 'Sold out';

    this.stage = this.querySelector('[data-rw-stage]');
    this.actorsEl = this.querySelector('[data-rw-actors]');
    this.heroes = Array.from(this.querySelectorAll('[data-rw-hero]'));
    this.ticks = Array.from(this.querySelectorAll('[data-rw-tick]'));
    this.panels = Array.from(this.querySelectorAll('[data-rw-panel]'));
    this.panelAside = this.querySelector('.rw__panel');
    this.liveEl = this.querySelector('[data-rw-live]');
    this.piecesEl = this.querySelector('[data-rw-pieces]');
    this.autoBtn = this.querySelector('[data-rw-auto]');
    this.cursorEl = this.querySelector('[data-rw-cursor]');
    this.lbEl = this.querySelector('[data-rw-lb]');
    this.lbStage = this.querySelector('[data-rw-lb-stage]');
    this.lbKicker = this.querySelector('[data-rw-lb-kicker]');
    this.lbName = this.querySelector('[data-rw-lb-name]');
    this.lbClose = this.querySelector('[data-rw-zoom-close]');

    this.n = this.heroes.length;
    this.bodyCount = this.n * Math.ceil(8 / this.n);

    this.index = 0;
    this.target = 0;
    const startOffset = this.reducedMotion ? 0 : 1.15;
    this.cur = -startOffset;
    this.vel = 0;
    this.still = false;
    this.visible = true;
    this.playing = false;
    this.engaged = false;
    this.panelHover = false;
    this.zoomed = false;
    this.dragging = false;
    this.suppressClickUntil = 0;
    this.wheelAcc = 0;
    this.wheelLockUntil = 0;

    this.raf = 0;
    this.lastTs = 0;
    this.autoTimer = 0;
    this.resizeTimer = 0;
    this.lbCloseTimer = 0;

    this.stageW = 0;
    this.stageH = 0;
    this.fs = 1.08;
    this.unit = 300;
    this.isMobile = window.innerWidth <= 749;
    this.mode = this.isMobile ? this.mStyle : this.dStyle;
    this.latchedVh = window.innerHeight;
    this.lastWinW = window.innerWidth;

    this.cursorState = {
      active: false,
      x: 0,
      y: 0,
      tx: 0,
      ty: 0,
      raf: 0,
    };

    this.sheetHost = null;
    this.activeSheet = null;
    this.pickerMap = new Map();

    this.setupBodies(startOffset);
    this.setupImages();
    this.setupFeetDetection();
    this.setupPickers();
    this.setupCursor();
    this.bindEvents();
    this.setupObservers();

    this.measure();
    this.setIndex(0, true);
    this.renderAll();

    if (this.reducedMotion) {
      this.setStill(true);
      this.renderAll();
    } else {
      this.kick();
    }

    const designMode = Boolean(
      typeof window.Shopify !== 'undefined' && window.Shopify?.designMode,
    );
    if (designMode) {
      this.classList.add('rw--design');
    }
    if (this.autoplayAttr && !this.reducedMotion && !designMode) {
      this.play(true);
    }
  }

  disconnectedCallback() {
    if (!this.initialized) return;
    window.cancelAnimationFrame(this.raf);
    window.cancelAnimationFrame(this.cursorState.raf);
    window.clearTimeout(this.autoTimer);
    window.clearTimeout(this.resizeTimer);
    window.clearTimeout(this.lbCloseTimer);

    if (this.visObserver) this.visObserver.disconnect();
    if (this.revealObserver) this.revealObserver.disconnect();
    if (this.resizeObserver) this.resizeObserver.disconnect();

    window.removeEventListener('resize', this.onWindowResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.dockAllSheets();
    if (this.sheetHost) {
      this.sheetHost.remove();
      this.sheetHost = null;
    }
  }

  setupBodies(startOffset) {
    const originals = Array.from(this.querySelectorAll('[data-rw-model]'));
    const allEls = [...originals];

    for (let a = originals.length; a < this.bodyCount; a += 1) {
      const src = originals[a % this.n];
      const clone = src.cloneNode(true);
      clone.setAttribute('data-rw-clone', '');
      clone.setAttribute('data-index', String(a % this.n));
      clone.setAttribute('aria-hidden', 'true');
      const img = clone.querySelector('img');
      if (img) img.setAttribute('loading', 'lazy');
      this.actorsEl.appendChild(clone);
      allEls.push(clone);
    }

    this.bodies = allEls.map((el, a) => {
      const goal = mod(a, this.bodyCount);
      return {
        bodyIndex: a,
        lookIndex: a % this.n,
        el,
        img: el.querySelector('img'),
        hit: el.querySelector('[data-rw-go]'),
        w: 0,
        lastBlur: -1,
        classic: {
          x: goal + startOffset,
          v: 0,
          g: goal + startOffset,
          goal,
          trip: false,
          from: goal + startOffset,
        },
      };
    });
  }

  setupImages() {
    const imgs = this.querySelectorAll('[data-model-image]');
    imgs.forEach((img) => {
      const markDecoded = () => {
        if (img.naturalWidth > 0) {
          img.classList.add('is-decoded');
        }
      };

      if (img.complete && img.naturalWidth > 0) {
        img.classList.add('is-decoded');
        return;
      }

      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => img.classList.add('is-decoded'))
          .catch(markDecoded);
      }
      img.addEventListener('load', markDecoded, { once: true });
    });
  }

  setupFeetDetection() {
    this.heroes.forEach((hero, lookIndex) => {
      const probeUrl = hero.dataset.probe;
      if (!probeUrl) return;
      const probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onload = () => {
        try {
          const w = 48;
          const h = Math.max(
            1,
            Math.round((w * probe.naturalHeight) / (probe.naturalWidth || 1)),
          );
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(probe, 0, 0, w, h);
          const { data } = ctx.getImageData(0, 0, w, h);
          let lastRow = h - 1;
          outer: for (let y = h - 1; y >= 0; y -= 1) {
            const rowOffset = y * w * 4;
            for (let x = 0; x < w; x += 1) {
              if (data[rowOffset + x * 4 + 3] > 40) {
                lastRow = y;
                break outer;
              }
            }
          }
          const foot = clamp((h - 1 - lastRow) / h, 0, 0.4);
          const val = foot.toFixed(4);
          hero.style.setProperty('--rw-foot', val);
          this.bodies.forEach((b) => {
            if (b.lookIndex === lookIndex) {
              b.el.style.setProperty('--rw-foot', val);
            }
          });
        } catch {
          // Silently keep default offset 0 if canvas is tainted
        }
      };
      probe.src = probeUrl;
    });
  }

  setupPickers() {
    const cards = this.querySelectorAll('[data-rw-card]');
    cards.forEach((card) => {
      const picker = card.querySelector('[data-rw-picker]');
      if (!picker) return;
      const script = picker.querySelector('[data-rw-variants]');
      let variants = [];
      if (script) {
        try {
          variants = JSON.parse(script.textContent || '[]');
        } catch {
          variants = [];
        }
      }
      this.pickerMap.set(picker, { card, picker, variants });
      card._rwPicker = picker;
      this.syncPicker(card, picker, false);
    });
  }

  syncPicker(card, picker, markTouched) {
    const entry = this.pickerMap.get(picker);
    if (!entry) return;
    const { variants } = entry;

    const fieldsets = Array.from(picker.querySelectorAll('.rw__opt'));
    const selectedValues = fieldsets.map((fs) => {
      const checked = fs.querySelector('input[type="radio"]:checked');
      return checked ? checked.value : '';
    });

    const { match, available, isValueAvailable } = resolveVariantSelection(
      variants,
      selectedValues,
    );

    fieldsets.forEach((fs, optIdx) => {
      fs.querySelectorAll('.rw__pill').forEach((pill) => {
        const input = pill.querySelector('input[type="radio"]');
        if (!input) return;
        const ok = isValueAvailable(optIdx, input.value);
        pill.classList.toggle('is-unavailable', !ok);
      });
    });

    const confirmBtn = picker.querySelector('[data-rw-confirm]');
    const confirmLabel = picker.querySelector('[data-rw-confirm-label]');
    if (confirmBtn) {
      confirmBtn.disabled = !available;
    }
    if (confirmLabel) {
      confirmLabel.textContent = available
        ? confirmLabel.dataset.add || 'Add to bag'
        : this.msgSoldout;
    }

    if (match && available) {
      card.dataset.selected = String(match.id);
    } else {
      delete card.dataset.selected;
    }

    if (markTouched) {
      card.dataset.touched = '1';
    }
  }

  setupCursor() {
    if (!this.cursorEl) return;
    if (!this.finePointer) {
      this.cursorEl.remove();
      this.cursorEl = null;
      return;
    }

    this.classList.add('rw--cursor');

    const stepCursor = () => {
      this.cursorState.raf = 0;
      const factor = this.reducedMotion ? 1 : 0.18;
      const dx = this.cursorState.tx - this.cursorState.x;
      const dy = this.cursorState.ty - this.cursorState.y;
      this.cursorState.x += dx * factor;
      this.cursorState.y += dy * factor;
      this.cursorEl.style.transform = `translate3d(${this.cursorState.x.toFixed(1)}px, ${this.cursorState.y.toFixed(1)}px, 0)`;

      if (Math.hypot(dx, dy) >= 0.2 && this.cursorState.active) {
        this.cursorState.raf = window.requestAnimationFrame(stepCursor);
      }
    };

    const updateCursorTarget = (event) => {
      if (event.pointerType !== 'mouse') return;
      const rect = this.stage.getBoundingClientRect();
      this.cursorState.tx = event.clientX - rect.left;
      this.cursorState.ty = event.clientY - rect.top;

      if (!this.cursorState.active) {
        this.cursorState.active = true;
        this.cursorState.x = this.cursorState.tx;
        this.cursorState.y = this.cursorState.ty;
        this.cursorEl.style.transform = `translate3d(${this.cursorState.x.toFixed(1)}px, ${this.cursorState.y.toFixed(1)}px, 0)`;
        this.cursorEl.classList.add('is-on');
      } else if (!this.cursorState.raf) {
        this.cursorState.raf = window.requestAnimationFrame(stepCursor);
      }

      const target = event.target;
      const isZoom =
        !this.dragging && Boolean(target && target.closest('[data-rw-zoom]'));
      const isLink =
        !this.dragging &&
        Boolean(target && target.closest('[data-rw-pin], [data-rw-go]'));

      this.cursorEl.classList.toggle('is-view', isZoom);
      this.cursorEl.classList.toggle('is-link', !isZoom && isLink);
    };

    this.stage.addEventListener('pointermove', updateCursorTarget);
    this.stage.addEventListener('pointerenter', updateCursorTarget);
    this.stage.addEventListener('pointerleave', () => {
      this.cursorState.active = false;
      this.cursorEl.classList.remove('is-on', 'is-link', 'is-view');
      window.cancelAnimationFrame(this.cursorState.raf);
      this.cursorState.raf = 0;
    });
  }

  setupObservers() {
    this.classList.add('rw--js');
    if (this.reducedMotion) {
      this.classList.add('is-revealed');
    } else if ('IntersectionObserver' in window) {
      this.revealObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(() => {
                this.classList.add('is-revealed');
                this.kick();
              });
            });
            this.revealObserver.disconnect();
            this.revealObserver = null;
          }
        },
        { threshold: 0, rootMargin: '0px 0px -22% 0px' },
      );
      this.revealObserver.observe(this);
    } else {
      this.classList.add('is-revealed');
    }

    if ('IntersectionObserver' in window) {
      this.visObserver = new IntersectionObserver(
        (entries) => {
          this.visible = entries.some((e) => e.isIntersecting);
          if (this.visible) {
            this.kick();
          }
        },
        { threshold: 0 },
      );
      this.visObserver.observe(this);
    }

    if ('ResizeObserver' in window && this.stage) {
      this.resizeObserver = new ResizeObserver(() => {
        this.measure();
      });
      this.resizeObserver.observe(this.stage);
    }
  }

  measureHeaderHeight() {
    const selectors =
      '.shopify-section-group-header-group, #shopify-section-header, #shopify-section-announcement-bar';
    let total = 0;
    document.querySelectorAll(selectors).forEach((el) => {
      if (el.contains(this)) return;
      const rect = el.getBoundingClientRect();
      if (rect.height > 0) {
        total += rect.height;
      }
    });
    return total;
  }

  measure() {
    const wasMobile = this.isMobile;
    this.isMobile = window.innerWidth <= 749;

    if (
      window.innerWidth !== this.lastWinW ||
      Math.abs(window.innerHeight - this.latchedVh) >= 160
    ) {
      this.latchedVh = window.innerHeight;
      this.lastWinW = window.innerWidth;
    }

    if (wasMobile && !this.isMobile) {
      this.dockAllSheets();
    }

    const headerHeight = this.measureHeaderHeight();
    const frameH = computeFrameHeight({
      isMobile: this.isMobile,
      innerHeight: window.innerHeight,
      headerHeight,
      fit: this.fit,
      heightMode: this.heightMode,
      heightVh: this.heightVh,
      mHeightMode: this.mHeightMode,
      mHeightVh: this.mHeightVh,
      latchedVh: this.latchedVh,
    });
    this.style.setProperty('--rw-frame-h', `${frameH}px`);

    const prevMode = this.mode;
    this.mode = this.isMobile ? this.mStyle : this.dStyle;

    const rect = this.stage.getBoundingClientRect();
    this.stageW = rect.width;
    this.stageH = rect.height;

    const metrics = computeStageMetrics({
      stageW: this.stageW,
      stageH: this.stageH,
      isMobile: this.isMobile,
      mode: this.mode,
    });

    this.fs = metrics.fs;
    this.unit = metrics.unit;
    this.stage.style.setProperty('--rw-fs', String(metrics.fs));
    this.stage.style.setProperty('--rw-model-h', `${metrics.modelH}px`);
    this.stage.style.setProperty('--rw-hx', `${metrics.hx}px`);
    this.stage.style.setProperty('--rw-hy', `${metrics.hy}px`);
    this.style.setProperty('--rw-ax', `${metrics.axPercent.toFixed(2)}%`);

    this.bodies.forEach((b) => {
      b.w = b.el.offsetWidth || Math.round(metrics.modelH * 0.5625);
    });

    if (prevMode !== this.mode) {
      this.syncModeState();
      this.updateBodyAccessibility();
    }

    if (this.zoomed) {
      this.sizeLightboxModel();
    }

    this.renderAll();
    this.kick();
  }

  syncModeState() {
    const roundTarget = Math.round(this.target);
    if (this.mode === 'ring') {
      this.cur = this.target;
      this.vel = 0;
    } else {
      this.bodies.forEach((b) => {
        const goal = mod(b.bodyIndex - roundTarget, this.bodyCount);
        b.classic.x = goal;
        b.classic.g = goal;
        b.classic.goal = goal;
        b.classic.v = 0;
        b.classic.trip = false;
        b.classic.from = goal;
      });
    }
  }

  setStill(isStill) {
    if (this.still === isStill) return;
    this.still = isStill;
    this.classList.toggle('rw--still', isStill);
  }

  put(b, x, bottom, scale, opacity, blur, z) {
    const halfW = (b.w * scale) / 2;
    let op = opacity;
    if (x + halfW < -4 || x - halfW > this.stageW + 4) {
      op = 0;
    }
    const style = b.el.style;
    style.transform = `translate3d(${x.toFixed(2)}px, ${(-bottom).toFixed(2)}px, 0) translateX(-50%) scale(${scale.toFixed(4)})`;
    style.opacity = op.toFixed(3);
    style.zIndex = String(z);
    style.visibility = op < 0.01 ? 'hidden' : 'visible';
    style.pointerEvents = op < 0.5 ? 'none' : 'auto';

    const br = blur <= 0.05 ? 0 : Math.round(blur * 10) / 10;
    if (br !== b.lastBlur) {
      b.lastBlur = br;
      style.filter = br === 0 ? '' : `blur(${br}px)`;
    }
  }

  renderAll() {
    if (this.stageW <= 0 || this.stageH <= 0) return;

    if (this.mode === 'ring') {
      for (const b of this.bodies) {
        const pose = computeRingPose({
          bodyIndex: b.bodyIndex,
          cur: this.cur,
          bodyCount: this.bodyCount,
          stageW: this.stageW,
          stageH: this.stageH,
          isMobile: this.isMobile,
          fs: this.fs,
          still: this.still,
          blurEnabled: this.blurEnabled,
        });
        this.put(
          b,
          pose.x,
          pose.bottom,
          pose.scale,
          pose.opacity,
          pose.blur,
          pose.z,
        );
      }
    } else {
      for (const b of this.bodies) {
        const pose = computeClassicPose({
          state: b.classic,
          stageW: this.stageW,
          isMobile: this.isMobile,
          still: this.still,
          blurEnabled: this.blurEnabled,
        });
        this.put(
          b,
          pose.x,
          pose.bottom,
          pose.scale,
          pose.opacity,
          pose.blur,
          pose.z,
        );
      }
    }
  }

  kick() {
    if (this.raf || !this.visible || document.hidden) return;
    this.lastTs = 0;
    this.raf = window.requestAnimationFrame((now) => this.loop(now));
  }

  loop(now) {
    this.raf = 0;
    if (!this.visible || document.hidden) return;

    const dt = this.lastTs ? Math.min(0.034, (now - this.lastTs) / 1000) : 1 / 60;
    this.lastTs = now;

    let allSettled = true;

    if (this.mode === 'ring') {
      const next = stepRingSpring({
        cur: this.cur,
        vel: this.vel,
        target: this.target,
        dt,
        K: this.feel.K,
        C: this.feel.C,
        reducedMotion: this.reducedMotion,
      });
      this.cur = next.cur;
      this.vel = next.vel;
      allSettled = next.settled;
    } else {
      for (const b of this.bodies) {
        const goal = mod(b.bodyIndex - this.target, this.bodyCount);
        const next = stepClassicBody({
          state: b.classic,
          goal,
          bodyCount: this.bodyCount,
          dt,
          dragging: this.dragging,
          K: this.feel.K,
          C: this.feel.C,
          lag: this.feel.lag,
          reducedMotion: this.reducedMotion,
        });
        b.classic = next;
        if (!next.settled) allSettled = false;
      }
    }

    if (this.dragging || !allSettled) {
      this.setStill(false);
      this.renderAll();
      this.raf = window.requestAnimationFrame((t) => this.loop(t));
    } else {
      this.setStill(true);
      this.renderAll();
    }
  }

  updateBodyAccessibility() {
    const roundTarget = Math.round(this.target);
    this.bodies.forEach((b) => {
      let rank = mod(b.bodyIndex - roundTarget, this.bodyCount);
      if (this.mode === 'ring' && rank > this.bodyCount / 2) {
        rank -= this.bodyCount;
      }
      const interactive =
        this.mode === 'ring'
          ? rank !== 0 && Math.abs(rank) <= 2
          : rank !== 0 && rank <= 3;

      if (interactive) {
        b.el.removeAttribute('aria-hidden');
        if (b.hit) {
          b.hit.tabIndex = 0;
          b.hit.setAttribute('aria-hidden', 'false');
        }
      } else {
        b.el.setAttribute('aria-hidden', 'true');
        if (b.hit) {
          b.hit.tabIndex = -1;
          b.hit.removeAttribute('aria-hidden');
        }
      }
    });
  }

  setIndex(rawIndex, silent = false) {
    const nextIndex = mod(rawIndex, this.n);
    const prevIndex = this.index;
    const changed = nextIndex !== prevIndex;
    this.index = nextIndex;
    this.kick();
    this.updateBodyAccessibility();

    const progress = ((nextIndex + 1) / this.n).toFixed(3);
    this.style.setProperty('--rw-progress', progress);

    const activePanel = this.panels[nextIndex];
    const piecesTpl = activePanel?.querySelector('[data-rw-pieces-text]');
    const piecesText = piecesTpl ? piecesTpl.content.textContent.trim() : '';

    if (silent) {
      if (this.piecesEl && piecesText) {
        this.piecesEl.textContent = piecesText;
      }
      this.ticks.forEach((tick, j) => {
        tick.setAttribute('aria-current', j === nextIndex ? 'true' : 'false');
        tick.classList.toggle('is-past', j < nextIndex);
      });
      this.heroes.forEach((hero, j) => {
        const on = j === nextIndex;
        hero.classList.toggle('is-on', on);
        hero.setAttribute('aria-hidden', on ? 'false' : 'true');
        const zoomBtn = hero.querySelector('[data-rw-zoom]');
        if (zoomBtn) zoomBtn.tabIndex = on ? 0 : -1;
      });
      return;
    }

    if (!changed) return;

    if (this.zoomed) {
      this.closeZoom();
    }
    if (this.isMobile) {
      this.dockAllSheets();
    }

    this.heroes.forEach((hero, j) => {
      const on = j === nextIndex;
      const was = j === prevIndex;
      hero.classList.toggle('is-on', on);
      hero.classList.toggle('was', was);
      hero.setAttribute('aria-hidden', on ? 'false' : 'true');
      const zoomBtn = hero.querySelector('[data-rw-zoom]');
      if (zoomBtn) zoomBtn.tabIndex = on ? 0 : -1;
    });

    if (!this.reducedMotion && this.stage) {
      this.stage.classList.remove('is-sweep');
      void this.stage.offsetWidth;
      this.stage.classList.add('is-sweep');
    }

    const activeHero = this.heroes[nextIndex];
    if (this.liveEl && activeHero) {
      this.liveEl.textContent = activeHero.dataset.label || '';
    }

    this.ticks.forEach((tick, j) => {
      tick.setAttribute('aria-current', j === nextIndex ? 'true' : 'false');
      tick.classList.toggle('is-past', j < nextIndex);
    });

    this.panels.forEach((panel, j) => {
      panel.hidden = j !== nextIndex;
      panel.classList.remove('is-in');
    });
    if (activePanel) {
      void activePanel.offsetWidth;
      activePanel.classList.add('is-in');
    }

    if (this.piecesEl && piecesText) {
      this.piecesEl.textContent = piecesText;
      this.piecesEl.classList.remove('is-swap');
      void this.piecesEl.offsetWidth;
      this.piecesEl.classList.add('is-swap');
    }

    this.clearHot();
    this.restartAutoplay();
  }

  moveTo(nextTarget) {
    this.target = nextTarget;
    this.setStill(false);
    this.setIndex(Math.round(nextTarget), false);
    this.kick();
  }

  next() {
    this.moveTo(Math.round(this.target) + 1);
  }

  prev() {
    this.moveTo(Math.round(this.target) - 1);
  }

  go(targetIndex) {
    const delta = shortestDelta(this.index, targetIndex, this.n);
    if (delta === 0) return;
    this.moveTo(Math.round(this.target) + delta);
  }

  play(on) {
    this.playing = Boolean(on);
    this.classList.toggle('is-playing', this.playing);
    if (this.autoBtn) {
      this.autoBtn.setAttribute('aria-pressed', this.playing ? 'true' : 'false');
    }
    if (this.playing) {
      this.restartAutoplay();
    } else {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = 0;
      this.ticks.forEach((t) => t.classList.remove('is-run'));
    }
  }

  restartAutoplay() {
    window.clearTimeout(this.autoTimer);
    this.autoTimer = 0;
    this.ticks.forEach((t) => t.classList.remove('is-run'));
    if (!this.playing) return;

    const currentTick = this.ticks[this.index];
    if (currentTick) {
      void currentTick.offsetWidth;
      currentTick.classList.add('is-run');
    }

    this.autoTimer = window.setTimeout(() => {
      if (
        this.playing &&
        this.visible &&
        !this.dragging &&
        !document.hidden &&
        !this.panelHover &&
        !this.zoomed &&
        !this.engaged
      ) {
        this.next();
      } else if (this.playing) {
        this.restartAutoplay();
      }
    }, this.speed);
  }

  engage() {
    this.engaged = true;
    this.play(false);
  }

  clearHot() {
    this.querySelectorAll('.is-hot').forEach((el) =>
      el.classList.remove('is-hot'),
    );
  }

  hot(pinNumber, shouldScroll = false) {
    this.clearHot();
    const nStr = String(pinNumber);

    const pinScope = this.zoomed ? this.lbStage : this.heroes[this.index];
    const pin = pinScope?.querySelector(`[data-rw-pin="${nStr}"]`);
    if (pin) pin.classList.add('is-hot');

    const activePanel = this.panels[this.index];
    const card = activePanel?.querySelector(`[data-rw-card="${nStr}"]`);
    if (card) {
      card.classList.add('is-hot');
      if (shouldScroll) {
        this.revealCard(card);
      }
    }
  }

  revealCard(card) {
    const list = card.closest('.rw__items');
    const behavior = this.reducedMotion ? 'auto' : 'smooth';
    if (list) {
      if (list.scrollWidth > list.clientWidth + 2) {
        const listRect = list.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        list.scrollTo({
          left: list.scrollLeft + (cardRect.left - listRect.left) - 20,
          behavior,
        });
        return;
      }
      if (list.scrollHeight > list.clientHeight + 2) {
        list.scrollTo({
          top: card.offsetTop - list.offsetTop - 12,
          behavior,
        });
        return;
      }
    }
    const rect = card.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight - 140) {
      window.scrollBy({
        top: rect.top - 0.3 * window.innerHeight,
        behavior,
      });
    }
  }

  sizeLightboxModel() {
    const modelWrap = this.lbStage?.querySelector('.rw__lb-model');
    if (!modelWrap) return;
    const rect = this.lbStage.getBoundingClientRect();
    const h = Math.max(160, Math.min(rect.height, rect.width / 0.5625));
    modelWrap.style.setProperty('--rw-model-h', `${Math.round(h)}px`);
    const img = modelWrap.querySelector('img');
    if (img) {
      img.setAttribute('sizes', `${Math.round(h * 0.5625)}px`);
    }
  }

  openZoom() {
    if (this.zoomed || !this.lbEl || !this.lbStage) return;
    this.engage();
    this.clearHot();
    window.clearTimeout(this.lbCloseTimer);

    const activeHero = this.heroes[this.index];
    if (!activeHero) return;

    const runwayFigure = activeHero.querySelector('.rw__figure');
    const fromRect = runwayFigure ? runwayFigure.getBoundingClientRect() : null;

    const wrapper = document.createElement('div');
    wrapper.className = 'rw__lb-model';

    const foot = activeHero.style.getPropertyValue('--rw-foot');
    if (foot) {
      wrapper.style.setProperty('--rw-foot', foot);
    }

    const shadow = activeHero.querySelector('.rw__shadow');
    if (shadow) wrapper.appendChild(shadow.cloneNode(true));

    if (runwayFigure) {
      const figClone = runwayFigure.cloneNode(true);
      const zoomBtn = figClone.querySelector('[data-rw-zoom]');
      if (zoomBtn) zoomBtn.remove();

      figClone.querySelectorAll('[data-rw-pin]').forEach((pin) => {
        pin.tabIndex = 0;
      });
      figClone.querySelectorAll('img').forEach((img) => {
        img.setAttribute('loading', 'eager');
        img.classList.add('is-decoded');
      });
      wrapper.appendChild(figClone);
    }

    this.lbStage.replaceChildren(wrapper);
    this.sizeLightboxModel();

    const word = this.lbEl.dataset.word || 'Look';
    const padNum = String(this.index + 1).padStart(2, '0');
    if (this.lbKicker) this.lbKicker.textContent = `${word} ${padNum}`;
    if (this.lbName) this.lbName.textContent = activeHero.dataset.name || '';

    this.zoomed = true;
    this.classList.add('rw--zoom');
    this.lbEl.setAttribute('aria-hidden', 'false');

    if (!this.reducedMotion && fromRect && fromRect.height > 0) {
      const toFigure = wrapper.querySelector('.rw__figure');
      const toRect = toFigure ? toFigure.getBoundingClientRect() : null;
      if (toRect && toRect.height > 0) {
        const dx = fromRect.left - toRect.left;
        const dy = fromRect.bottom - toRect.bottom;
        const sc = fromRect.height / toRect.height;
        wrapper.style.transformOrigin = '0 100%';
        wrapper.style.transition = 'none';
        wrapper.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
        void wrapper.offsetWidth;
        wrapper.style.transition = '';
        wrapper.style.transform = '';
      }
    }

    if (this.lbClose) {
      this.lbClose.focus({ preventScroll: true });
    }
  }

  closeZoom() {
    if (!this.zoomed || !this.lbEl || !this.lbStage) return;
    const focusWasInside = this.lbEl.contains(document.activeElement);
    const wrapper = this.lbStage.querySelector('.rw__lb-model');

    if (!this.reducedMotion && wrapper) {
      const activeHero = this.heroes[this.index];
      const runwayFigure = activeHero?.querySelector('.rw__figure');
      const toFigure = wrapper.querySelector('.rw__figure');
      if (runwayFigure && toFigure) {
        const fromRect = runwayFigure.getBoundingClientRect();
        const toRect = toFigure.getBoundingClientRect();
        if (fromRect.height > 0 && toRect.height > 0) {
          const dx = fromRect.left - toRect.left;
          const dy = fromRect.bottom - toRect.bottom;
          const sc = fromRect.height / toRect.height;
          wrapper.style.transformOrigin = '0 100%';
          wrapper.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
        }
      }
    }

    this.zoomed = false;
    this.classList.remove('rw--zoom');
    this.lbEl.setAttribute('aria-hidden', 'true');
    this.clearHot();

    if (focusWasInside && this.stage) {
      this.stage.focus({ preventScroll: true });
    }

    window.clearTimeout(this.lbCloseTimer);
    this.lbCloseTimer = window.setTimeout(
      () => {
        if (!this.zoomed && this.lbStage) {
          this.lbStage.replaceChildren();
        }
      },
      this.reducedMotion ? 0 : 950,
    );
  }

  ensureSheetHost() {
    if (this.sheetHost) return this.sheetHost;
    const host = document.createElement('div');
    host.className = 'rw-sheet-host';

    const scrim = document.createElement('button');
    scrim.type = 'button';
    scrim.className = 'rw__pick-scrim';
    scrim.setAttribute('data-rw-pick-close', '');
    scrim.tabIndex = -1;
    scrim.setAttribute('aria-hidden', 'true');
    host.appendChild(scrim);

    host.addEventListener('click', (event) => this.handleClick(event));
    host.addEventListener('change', (event) => this.handleOptionChange(event));
    host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closeActiveSheet(true);
      }
    });

    document.body.appendChild(host);
    this.sheetHost = host;
    return host;
  }

  syncSheetTokens(host) {
    const computed = window.getComputedStyle(this);
    SHEET_TOKENS.forEach((token) => {
      const value = computed.getPropertyValue(token).trim();
      if (value) host.style.setProperty(token, value);
    });
    host.style.fontFamily = computed.fontFamily;
    host.style.color = computed.color;
  }

  openPicker(card, focusRadio = true) {
    if (card.classList.contains('is-added')) return;
    const picker = card._rwPicker;
    const addBtn = card.querySelector('[data-rw-add]');
    if (!picker) return;

    if (this.isMobile) {
      this.dockAllSheets();
      const host = this.ensureSheetHost();
      this.syncSheetTokens(host);
      picker.hidden = false;
      host.appendChild(picker);
      void host.offsetWidth;
      host.classList.add('is-open');
      this.activeSheet = { card, picker };
      this.classList.add('rw--picking');
    } else {
      picker.hidden = false;
      this.revealCard(card);
    }

    card.classList.add('is-picking');
    if (addBtn) addBtn.setAttribute('aria-expanded', 'true');

    if (focusRadio) {
      const checked = picker.querySelector('input[type="radio"]:checked');
      if (checked) checked.focus({ preventScroll: true });
    }
  }

  closePicker(card, restoreFocus = false) {
    const picker = card._rwPicker;
    const addBtn = card.querySelector('[data-rw-add]');
    if (!picker) return;

    if (this.activeSheet && this.activeSheet.picker === picker) {
      this.sheetHost?.classList.remove('is-open');
      card.appendChild(picker);
      this.activeSheet = null;
      this.classList.remove('rw--picking');
    }

    picker.hidden = true;
    card.classList.remove('is-picking');
    if (addBtn && !card.classList.contains('is-added')) {
      addBtn.setAttribute('aria-expanded', 'false');
    }
    if (restoreFocus && addBtn) {
      addBtn.focus({ preventScroll: true });
    }
  }

  closeActiveSheet(restoreFocus = false) {
    if (!this.activeSheet) return;
    this.closePicker(this.activeSheet.card, restoreFocus);
  }

  dockAllSheets() {
    if (this.activeSheet) {
      this.closePicker(this.activeSheet.card, false);
    }
    this.pickerMap.forEach(({ card, picker }) => {
      if (picker.parentElement !== card) {
        card.appendChild(picker);
        picker.hidden = true;
        card.classList.remove('is-picking');
        const addBtn = card.querySelector('[data-rw-add]');
        if (addBtn && !card.classList.contains('is-added')) {
          addBtn.setAttribute('aria-expanded', 'false');
        }
      }
    });
    this.sheetHost?.classList.remove('is-open');
    this.classList.remove('rw--picking');
    this.activeSheet = null;
  }

  markCardAdded(card) {
    card.classList.remove('is-loading', 'is-picking');
    card.classList.add('is-added');
    this.closePicker(card, false);
    const addBtn = card.querySelector('[data-rw-add]');
    if (addBtn) {
      if (addBtn.dataset.addedLabel) {
        addBtn.setAttribute('aria-label', addBtn.dataset.addedLabel);
      }
      addBtn.removeAttribute('aria-expanded');
    }

    if (
      this.isMobile &&
      !this.reducedMotion &&
      typeof navigator.vibrate === 'function'
    ) {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore vibrate failure
      }
    }

    this.checkPanelCompletion(card.closest('[data-rw-panel]'));
  }

  checkPanelCompletion(panel) {
    if (!panel) return;
    const cards = Array.from(panel.querySelectorAll('[data-rw-card]'));
    if (
      cards.length >= 2 &&
      cards.every((c) => c.classList.contains('is-added'))
    ) {
      panel.classList.add('is-complete');
      const msg = panel.querySelector('[data-rw-msg]');
      if (msg) msg.textContent = '';
    }
  }

  setPanelMessage(panel, text) {
    const msg = panel?.querySelector('[data-rw-msg]');
    if (!msg) return;
    msg.textContent = text;
  }

  async addSingleCard(card) {
    if (
      card.classList.contains('is-added') ||
      card.classList.contains('is-loading')
    ) {
      return;
    }
    const picker = card._rwPicker;
    const panel = card.closest('[data-rw-panel]');
    if (picker) {
      this.syncPicker(card, picker, true);
    }

    const variantId = Number(card.dataset.variantId || card.dataset.selected);
    if (!variantId || !this.bag) {
      this.setPanelMessage(panel, this.msgError);
      return;
    }

    this.setPanelMessage(panel, '');
    card.classList.add('is-loading');

    try {
      await this.bag.add([{ id: variantId, quantity: 1 }]);
      this.markCardAdded(card);
    } catch {
      card.classList.remove('is-loading');
      this.setPanelMessage(panel, this.msgError);
    }
  }

  async addFullLook(panel) {
    if (!panel || panel.classList.contains('is-complete')) return;
    const cta = panel.querySelector('[data-rw-all]');
    if (!cta || cta.classList.contains('is-loading')) return;

    this.setPanelMessage(panel, '');

    const remaining = Array.from(panel.querySelectorAll('[data-rw-card]')).filter(
      (card) => !card.classList.contains('is-added'),
    );

    const readyCards = [];
    const pendingCards = [];

    for (const card of remaining) {
      const directId = card.dataset.variantId;
      const selectedId = card.dataset.selected;
      if (directId) {
        readyCards.push({ card, id: Number(directId) });
      } else if (card.dataset.touched === '1' && selectedId) {
        readyCards.push({ card, id: Number(selectedId) });
      } else {
        pendingCards.push(card);
      }
    }

    if (readyCards.length > 0 && this.bag) {
      cta.classList.add('is-loading');
      readyCards.forEach(({ card }) => card.classList.add('is-loading'));
      try {
        await this.bag.add(
          readyCards.map(({ id }) => ({ id, quantity: 1 })),
        );
        readyCards.forEach(({ card }) => this.markCardAdded(card));
      } catch {
        readyCards.forEach(({ card }) => card.classList.remove('is-loading'));
        this.setPanelMessage(panel, this.msgError);
      } finally {
        cta.classList.remove('is-loading');
      }
    }

    if (pendingCards.length > 0) {
      if (this.isMobile) {
        this.openPicker(pendingCards[0], true);
      } else {
        pendingCards.forEach((card, idx) => this.openPicker(card, idx === 0));
        this.revealCard(pendingCards[0]);
      }
      const names = pendingCards
        .map((c) => c.dataset.title || '')
        .filter(Boolean)
        .join(', ');
      this.setPanelMessage(
        panel,
        this.msgChoose.replace('[items]', names),
      );
    }
  }

  handleOptionChange(event) {
    const input = event.target.closest('input[data-rw-option]');
    if (!input) return;
    const picker = input.closest('[data-rw-picker]');
    const entry = picker ? this.pickerMap.get(picker) : null;
    if (!entry) return;
    this.engage();
    this.syncPicker(entry.card, picker, true);
  }

  handleClick(event) {
    if (Date.now() < this.suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    const target = event.target;
    if (!(target instanceof Element)) return;

    // Panel engagement check
    if (
      this.panelAside &&
      this.panelAside.contains(target) &&
      target.closest('button, a, input, select, label')
    ) {
      this.engage();
    }

    // 1. pick-close
    const pickClose = target.closest('[data-rw-pick-close]');
    if (pickClose) {
      const picker = pickClose.closest('[data-rw-picker]');
      if (picker && this.pickerMap.has(picker)) {
        this.closePicker(this.pickerMap.get(picker).card, true);
      } else {
        this.closeActiveSheet(true);
      }
      return;
    }

    // 2. popup close button
    if (target.closest('[data-rw-zoom-close]')) {
      this.closeZoom();
      return;
    }

    // 3. click on popup backdrop or popup stage beside model
    if (
      this.zoomed &&
      (target === this.lbEl || target === this.lbStage)
    ) {
      this.closeZoom();
      return;
    }

    // 4. [data-rw-zoom] opens popup
    if (target.closest('[data-rw-zoom]')) {
      this.openZoom();
      return;
    }

    // 5. next
    if (target.closest('[data-rw-next]')) {
      this.next();
      return;
    }

    // 6. prev
    if (target.closest('[data-rw-prev]')) {
      this.prev();
      return;
    }

    // 7. tick
    const tick = target.closest('[data-rw-tick]');
    if (tick) {
      this.go(Number(tick.dataset.rwTick));
      return;
    }

    // 8. autoplay toggle
    if (target.closest('[data-rw-auto]')) {
      if (!this.playing) {
        this.engaged = false;
      }
      this.play(!this.playing);
      return;
    }

    // 9. pin
    const pin = target.closest('[data-rw-pin]');
    if (pin) {
      this.engage();
      this.hot(pin.dataset.rwPin, true);
      return;
    }

    // 10. queue body [data-rw-go]
    const goBtn = target.closest('[data-rw-go]');
    if (goBtn) {
      const bodyEl = goBtn.closest('[data-rw-model]');
      const body = this.bodies.find((b) => b.el === bodyEl);
      if (body) {
        const roundTarget = Math.round(this.target);
        let rank = mod(body.bodyIndex - roundTarget, this.bodyCount);
        if (this.mode === 'ring' && rank > this.bodyCount / 2) {
          rank -= this.bodyCount;
        }
        if (rank === 0) {
          this.openZoom();
        } else if (Math.abs(rank) < 6) {
          this.moveTo(roundTarget + rank);
        }
      }
      return;
    }

    // 11. size confirm
    const confirmBtn = target.closest('[data-rw-confirm]');
    if (confirmBtn) {
      const picker = confirmBtn.closest('[data-rw-picker]');
      const entry = picker ? this.pickerMap.get(picker) : null;
      if (entry) {
        this.engage();
        this.addSingleCard(entry.card);
      }
      return;
    }

    // 12. plus button
    const addBtn = target.closest('[data-rw-add]');
    if (addBtn) {
      const card = addBtn.closest('[data-rw-card]');
      if (!card || card.classList.contains('is-added')) return;
      this.engage();
      if (card.classList.contains('is-picking')) {
        this.closePicker(card, false);
      } else {
        this.openPicker(card, true);
      }
      return;
    }

    // 13. add full look
    const allBtn = target.closest('[data-rw-all]');
    if (allBtn) {
      const panel = allBtn.closest('[data-rw-panel]');
      if (panel) {
        this.engage();
        this.addFullLook(panel);
      }
    }
  }

  bindEvents() {
    this.addEventListener('click', (event) => this.handleClick(event));
    this.addEventListener(
      'click',
      (event) => {
        if (Date.now() < this.suppressClickUntil) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      true,
    );

    this.addEventListener('change', (event) => this.handleOptionChange(event));

    // Keyboard
    this.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (this.activeSheet) {
          event.preventDefault();
          this.closeActiveSheet(true);
        } else if (this.zoomed) {
          event.preventDefault();
          this.closeZoom();
        }
        return;
      }

      if (document.activeElement === this.stage) {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          this.next();
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          this.prev();
        }
      }
    });

    // Panel hover pauses autoplay & row hover links pins
    if (this.panelAside) {
      this.panelAside.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') {
          this.panelHover = true;
        }
      });
      this.panelAside.addEventListener('pointerleave', (event) => {
        if (event.pointerType === 'mouse') {
          this.panelHover = false;
          this.restartAutoplay();
        }
      });
      this.panelAside.addEventListener('pointerover', (event) => {
        if (event.pointerType !== 'mouse') return;
        const card = event.target.closest('[data-rw-card]');
        if (card) {
          this.hot(card.dataset.rwCard, false);
        }
      });
      this.panelAside.addEventListener('pointerout', (event) => {
        if (event.pointerType !== 'mouse') return;
        const card = event.target.closest('[data-rw-card]');
        if (card && !card.contains(event.relatedTarget)) {
          this.clearHot();
        }
      });
    }

    // Trackpad horizontal wheel
    this.stage.addEventListener(
      'wheel',
      (event) => {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
        event.preventDefault();
        const now = Date.now();
        if (now < this.wheelLockUntil) return;
        this.wheelAcc += event.deltaX;
        if (Math.abs(this.wheelAcc) > 45) {
          if (this.wheelAcc > 0) {
            this.next();
          } else {
            this.prev();
          }
          this.wheelAcc = 0;
          this.wheelLockUntil = now + 520;
        }
      },
      { passive: false },
    );

    // Pointer drag / swipe on stage
    let drag = null;

    const finishDrag = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const wasDragging = drag.active;
      const dx = event.clientX - drag.startX;
      const startTarget = drag.startTarget;
      const samples = drag.samples;
      drag = null;

      if (!wasDragging) return;

      this.dragging = false;
      this.classList.remove('is-dragging');
      try {
        this.stage.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if capture was already released
      }

      let vx = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dtMs = last.time - first.time;
        if (dtMs > 0) {
          vx = (last.x - first.x) / dtMs;
        }
      }

      const sign = -1;
      const from = Math.round(startTarget);

      if (this.isMobile) {
        if (Math.abs(dx) > 30 || Math.abs(vx) > 0.3) {
          const dir = dx > 0 ? 1 : -1;
          this.moveTo(from + sign * dir);
        } else {
          this.moveTo(from);
        }
      } else {
        let dest = Math.round(this.target + (sign * vx * 160) / this.unit);
        if (dest === from && Math.abs(vx) > 0.3) {
          dest = from + sign * (vx > 0 ? 1 : -1);
        }
        dest = clamp(dest, from - 2, from + 2);
        this.moveTo(dest);
      }

      this.suppressClickUntil = Date.now() + 60;
    };

    this.stage.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (this.zoomed) return;
      drag = {
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        startX: event.clientX,
        startY: event.clientY,
        startTarget: this.target,
        active: false,
        abandoned: false,
        samples: [{ x: event.clientX, time: performance.now() }],
      };
    });

    this.stage.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointerId || drag.abandoned) return;
      if (drag.pointerType === 'mouse' && (event.buttons & 1) === 0) {
        finishDrag(event);
        return;
      }

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (!drag.active) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          drag.abandoned = true;
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) > 1.2 * Math.abs(dy)) {
          drag.active = true;
          this.dragging = true;
          this.classList.add('is-dragging');
          try {
            this.stage.setPointerCapture(event.pointerId);
          } catch {
            // Ignore
          }
        } else {
          return;
        }
      }

      drag.samples.push({ x: event.clientX, time: performance.now() });
      if (drag.samples.length > 6) drag.samples.shift();

      this.target = drag.startTarget - dx / this.unit;
      this.setStill(false);
      this.kick();
    });

    this.stage.addEventListener('pointerup', finishDrag);
    this.stage.addEventListener('pointercancel', finishDrag);

    this.onWindowResize = () => {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.measure(), 120);
    };
    window.addEventListener('resize', this.onWindowResize);

    this.onVisibilityChange = () => {
      if (!document.hidden && this.visible) {
        this.kick();
        this.restartAutoplay();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }
}

if (!customElements.get('runway-section')) {
  customElements.define('runway-section', RunwaySection);
}
