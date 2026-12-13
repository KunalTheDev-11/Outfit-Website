export const RING_FEEL = {
  balanced: { K: 95, C: 2 * Math.sqrt(95), lag: 0.04 },
  snappy: { K: 140, C: 2 * Math.sqrt(140), lag: 0.025 },
  silky: { K: 65, C: 2 * Math.sqrt(65), lag: 0.055 },
};

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function mod(value, n) {
  return ((value % n) + n) % n;
}

export function wrapAngle(rad) {
  const twoPi = Math.PI * 2;
  let wrapped = ((rad % twoPi) + twoPi) % twoPi;
  if (wrapped > Math.PI) wrapped -= twoPi;
  return wrapped;
}

export function shortestDelta(fromIndex, toIndex, count) {
  let d = mod(toIndex - fromIndex, count);
  if (d > count / 2) d -= count;
  return d;
}

export function computeFrameHeight({
  isMobile,
  innerHeight,
  headerHeight,
  fit,
  heightMode,
  heightVh,
  mHeightMode,
  mHeightVh,
  latchedVh,
}) {
  if (isMobile) {
    const vh = latchedVh || innerHeight;
    if (mHeightMode === 'custom') {
      return Math.round((vh * clamp(mHeightVh, 50, 120)) / 100);
    }
    return Math.max(380, Math.round(vh - (fit ? headerHeight : 0)));
  }
  if (heightMode === 'custom') {
    return Math.round((innerHeight * clamp(heightVh, 50, 120)) / 100);
  }
  return Math.max(380, Math.round(innerHeight - (fit ? headerHeight : 0)));
}

export function computeStageMetrics({ stageW, stageH, isMobile, mode }) {
  const fs = mode === 'ring' ? 1.08 : 1;
  let modelH;
  let hx;
  let hy;

  if (mode === 'ring') {
    modelH = Math.max(200, Math.round((stageH - 34 - 18) / fs));
    hx = 0.5 * stageW;
    hy = 34;
  } else {
    const bottomPad = isMobile ? 24 : 36;
    modelH = Math.max(200, Math.round(stageH - bottomPad - 18));
    hx = (isMobile ? 0.3 : 0.4) * stageW;
    hy = isMobile ? 22 : 36;
  }

  const unit =
    mode === 'ring'
      ? Math.max(isMobile ? 90 : 120, 0.3 * stageW)
      : Math.max(isMobile ? 90 : 120, stageW * (isMobile ? 0.32 : 0.125) * 1.6);

  const axPercent = stageW > 0 ? (hx / stageW) * 100 : 40;

  return { fs, modelH, hx, hy, unit, axPercent };
}

export function computeRingPose({
  bodyIndex,
  cur,
  bodyCount,
  stageW,
  stageH,
  isMobile,
  fs,
  still,
  blurEnabled,
}) {
  const cx = 0.5 * stageW;
  const R = (isMobile ? 0.72 : 0.62) * stageW;
  const P = (isMobile ? 1.9 : 1.65) * stageW;
  const floor = stageH - 34;
  const horizon = 0.36 * stageH;
  const step = (Math.PI * 2) / bodyCount;

  const phi = wrapAngle((bodyIndex - cur) * step);
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const depth = R * (1 - cosPhi);
  const persp = P / (P + depth);
  const sl = Math.abs(phi) / step;
  const scale = persp * (1 + (fs - 1) * clamp(1 - sl, 0, 1));
  const x = cx + R * sinPhi * persp;
  const feet = horizon + (floor - horizon) * persp;
  const bottom = stageH - feet;
  const blur = blurEnabled
    ? sl <= 1
      ? 1.8 * sl
      : Math.min(1.8 + (sl - 1) * 2, 6.5)
    : 0;
  let opacity = clamp((cosPhi + 0.55) / 0.3, 0, 1);
  if (still && sl < 0.02) {
    opacity = 0;
  }
  const z = Math.round(scale * 1000);
  const signedSlot = Math.round(phi / step);

  return { x, bottom, scale, opacity, blur, z, sl, signedSlot };
}

export function stepRingSpring({ cur, vel, target, dt, K, C, reducedMotion }) {
  if (reducedMotion) {
    return { cur: target, vel: 0, settled: true };
  }
  const h = dt / 3;
  let nextCur = cur;
  let nextVel = vel;
  for (let i = 0; i < 3; i += 1) {
    const acc = -K * (nextCur - target) - C * nextVel;
    nextVel += acc * h;
    nextCur += nextVel * h;
  }
  if (Math.abs(nextCur - target) <= 0.0005 && Math.abs(nextVel) <= 0.0005) {
    return { cur: target, vel: 0, settled: true };
  }
  return { cur: nextCur, vel: nextVel, settled: false };
}

export function stepClassicBody({
  state,
  goal,
  bodyCount,
  dt,
  dragging,
  K,
  C,
  lag,
  reducedMotion,
}) {
  if (reducedMotion) {
    return {
      x: goal,
      v: 0,
      g: goal,
      goal,
      trip: false,
      from: goal,
      settled: true,
    };
  }

  let { x, v, g, trip, from } = state;
  const prevGoal = state.goal;

  if (Math.abs(goal - prevGoal) > bodyCount / 2) {
    trip = true;
    from = x;
  }

  const tau = dragging ? 0.016 : trip ? 0.1 : 0.03 + lag * Math.min(goal, 4);
  g += (goal - g) * (1 - Math.exp(-dt / tau));

  const h = dt / 3;
  for (let i = 0; i < 3; i += 1) {
    const acc = -K * (x - g) - C * v;
    v += acc * h;
    x += v * h;
  }

  if (trip && Math.abs(x - goal) < 0.02) {
    trip = false;
  }

  const settled =
    !trip &&
    Math.abs(x - goal) <= 0.0006 &&
    Math.abs(g - goal) <= 0.0006 &&
    Math.abs(v) <= 0.0006;

  if (settled) {
    x = goal;
    g = goal;
    v = 0;
  }

  return { x, v, g, goal, trip, from, settled };
}

export function computeClassicPose({
  state,
  stageW,
  isMobile,
  still,
  blurEnabled,
}) {
  const cfg = isMobile
    ? { ax: 0.3, ay: 22, sx: 0.32, sy: 22, sr: 0.76, ex: 0.55, d: 4 }
    : { ax: 0.4, ay: 36, sx: 0.125, sy: 58, sr: 0.76, ex: 0.38, d: 5 };

  let k = state.x;
  let e = -1;

  if (state.trip) {
    const span = Math.abs(state.goal - state.from) || 1;
    const u = clamp(Math.abs(state.x - state.from) / span, 0, 1);
    if (state.goal > state.from) {
      if (u < 0.5) {
        e = 2 * u * 1.4;
      } else {
        k = state.goal + 2 * (1 - u);
      }
    } else if (u < 0.5) {
      k = state.from + 2 * u;
    } else {
      e = 2 * (1 - u) * 1.4;
    }
  } else if (k < 0) {
    e = Math.min(-k, 1.4);
  }

  if (e >= 0) {
    return {
      x: stageW * (cfg.ax - cfg.ex * e),
      bottom: cfg.ay - 22 * e,
      scale: 1 + 0.14 * e,
      opacity: Math.max(0, 1 - 1.05 * e),
      blur: blurEnabled ? 4 * Math.min(e, 1) : 0,
      z: 1100,
    };
  }

  const x = stageW * (cfg.ax + cfg.sx * k);
  const bottom = cfg.ay + cfg.sy * k;
  const scale = Math.pow(cfg.sr, k);
  let opacity =
    k <= cfg.d - 1
      ? 1 - 0.13 * k
      : Math.max(0, (1 - 0.13 * (cfg.d - 1)) * (cfg.d - k));

  if (still && Math.abs(k) < 0.02) {
    opacity = 0;
  }

  const blur = blurEnabled ? Math.min(0.9 * k, 3.2) : 0;
  const z = 1000 - Math.round(10 * k);

  return { x, bottom, scale, opacity, blur, z };
}

export function resolveVariantSelection(variants, selectedValues) {
  const match =
    variants.find(
      (variant) =>
        variant.o.length === selectedValues.length &&
        variant.o.every((value, idx) => value === selectedValues[idx]),
    ) || null;

  const isValueAvailable = (optIndex, candidateValue) =>
    variants.some((variant) => {
      if (!variant.a || variant.o[optIndex] !== candidateValue) return false;
      return selectedValues.every(
        (selected, idx) => idx === optIndex || variant.o[idx] === selected,
      );
    });

  return {
    match,
    available: Boolean(match && match.a),
    isValueAvailable,
  };
}

export function formatMoneyUSD(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

export function sanitizeStoredEntries(raw) {
  if (!Array.isArray(raw)) return [];
  const clean = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const id = Number(entry.id);
    const quantity = Number(entry.quantity);
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(quantity)) continue;
    if (quantity < 1 || quantity > 20) continue;
    clean.push({ id, quantity });
    if (clean.length >= 50) break;
  }
  return clean;
}

export function buildShortlistText(entries, byVariant) {
  const parts = [
    'RUNWAY — STYLING SHORTLIST',
    'Reference prices; no order or payment has been placed.',
    '',
  ];
  for (const entry of entries) {
    const found = byVariant.get(entry.id);
    if (!found) continue;
    const size = found.variant.o.join(' / ');
    parts.push(
      `${found.item.name} · Size ${size} · Quantity ${entry.quantity}\n${found.item.url}`,
    );
  }
  return parts.join('\n\n');
}
