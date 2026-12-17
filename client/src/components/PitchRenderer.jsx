// ════════════════════════════════════════════════════════════
// src/components/PitchRenderer.jsx
// ════════════════════════════════════════════════════════════
// Professional Canvas Renderer for all 7 spatial event types:
//
//  Pass         → Steel-blue directional arrow vectors
//  Cross        → Cyan curved arc with arrowhead (wide delivery)
//  Shot         → Yellow circle (goal) / Crimson circle (miss), xG-sized
//  Dribble      → Orange thick arrow (short, progressive carry)
//  Clearance    → Purple arrow (defensive, backwards bias)
//  Tackle       → Red diamond marker (point event, no endpoint)
//  Interception → Amber triangle marker (point event, no endpoint)
//  Heatmap      → Inferno/Magma Gaussian KDE density visualization
// ════════════════════════════════════════════════════════════

import React, { useRef, useEffect } from 'react';

/**
 * @param {object} props
 * @param {Array}  props.events          - Scaled events (startPx, startPy, endPx, endPy, ...)
 * @param {number} props.width           - Container width in CSS pixels
 * @param {number} props.height          - Container height in CSS pixels
 * @param {string} [props.renderMode]    - 'events' | 'heatmap'
 * @param {string} [props.playerPosition] - e.g. 'LW', 'CAM', 'GK' for position-biased heatmap
 */
export default function PitchRenderer({ events = [], width, height, renderMode = 'events', playerPosition = null }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0 || height === 0) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    canvas.width  = width  * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#0d0d0d';
    ctx.fillRect(0, 0, width, height);

    // Pitch markings (subtle, under events)
    drawPitchMarkings(ctx, width, height);

    if (renderMode === 'heatmap') {
      drawHeatmap(ctx, events, width, height, playerPosition);
      drawPitchMarkings(ctx, width, height, 0.28);
      return;
    }

    // Bucket events by type
    const passes = [], crosses = [], shots = [], dribbles = [], clearances = [], tackles = [], interceptions = [];
    for (const e of events) {
      switch (e.event_type) {
        case 'Pass':          passes.push(e);        break;
        case 'Cross':         crosses.push(e);       break;
        case 'Shot':          shots.push(e);         break;
        case 'Dribble':       dribbles.push(e);      break;
        case 'Clearance':     clearances.push(e);    break;
        case 'Tackle':        tackles.push(e);       break;
        case 'Interception':  interceptions.push(e); break;
        default: break;
      }
    }

    // Layer order: backgrounds first, foreground markers on top
    drawClearances(ctx, clearances);
    drawPasses(ctx, passes);
    drawCrosses(ctx, crosses);
    drawDribbles(ctx, dribbles);
    drawTackles(ctx, tackles);
    drawInterceptions(ctx, interceptions);
    drawShots(ctx, shots);

  }, [events, width, height, renderMode, playerPosition]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className="absolute inset-0 rounded-xl"
    />
  );
}

// ════════════════════════════════════════════════════════════
// PITCH MARKINGS
// ════════════════════════════════════════════════════════════

function drawPitchMarkings(ctx, w, h, strokeOpacity = 0.2) {
  ctx.strokeStyle = `rgba(255, 255, 255, ${strokeOpacity})`;
  ctx.lineWidth = 1.2;

  // Outer touchlines
  ctx.strokeRect(1, 1, w - 2, h - 2);

  // Halfway line
  const midX = w / 2;
  ctx.beginPath();
  ctx.moveTo(midX, 0);
  ctx.lineTo(midX, h);
  ctx.stroke();

  // Center circle
  const centerRadius = w * 0.076;
  ctx.beginPath();
  ctx.arc(midX, h / 2, centerRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Center dot
  ctx.fillStyle = `rgba(255, 255, 255, ${strokeOpacity * 1.5})`;
  ctx.beginPath();
  ctx.arc(midX, h / 2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas (16.5m × 40.32m scaled)
  const penW = w * 0.1375;
  const penH = h * 0.504;
  const penY = (h - penH) / 2;

  // 6-yard boxes (5.5m × 18.32m scaled)
  const sixW = w * 0.0458;
  const sixH = h * 0.229;
  const sixY = (h - sixH) / 2;

  // Goal lines
  const goalW = w * 0.015;
  const goalH = h * 0.12;
  const goalY = (h - goalH) / 2;

  // Left goal area
  ctx.strokeRect(0, penY, penW, penH);
  ctx.strokeRect(0, sixY, sixW, sixH);
  ctx.strokeRect(-goalW, goalY, goalW, goalH);
  ctx.beginPath(); ctx.arc(w * 0.0916, h / 2, 2, 0, Math.PI * 2); ctx.fill();

  // Right goal area
  ctx.strokeRect(w - penW, penY, penW, penH);
  ctx.strokeRect(w - sixW, sixY, sixW, sixH);
  ctx.strokeRect(w, goalY, goalW, goalH);
  ctx.beginPath(); ctx.arc(w * (1 - 0.0916), h / 2, 2, 0, Math.PI * 2); ctx.fill();

  // Corner arcs
  const cornerR = w * 0.012;
  ctx.beginPath(); ctx.arc(0, 0,  cornerR, 0,              Math.PI / 2);  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, h,  cornerR, -Math.PI / 2,   0);            ctx.stroke();
  ctx.beginPath(); ctx.arc(w, 0,  cornerR, Math.PI / 2,    Math.PI);      ctx.stroke();
  ctx.beginPath(); ctx.arc(w, h,  cornerR, Math.PI,        -Math.PI / 2); ctx.stroke();
}

// ════════════════════════════════════════════════════════════
// SHARED VECTOR HELPERS
// ════════════════════════════════════════════════════════════

/**
 * Draw a directional arrowhead at (ex, ey) pointing in direction `angle`.
 * Uses a cleaner isosceles triangle shape.
 */
function drawArrowhead(ctx, ex, ey, angle, size, color, alpha = 0.92) {
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size * 1.1, -size * 0.45);
  ctx.lineTo(-size * 0.6, 0);
  ctx.lineTo(-size * 1.1,  size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw a vector from (sx,sy)→(ex,ey):
 *  - Small filled circle origin dot
 *  - Anti-aliased line
 *  - Arrowhead at endpoint
 */
function drawVector(ctx, sx, sy, ex, ey, color, lineWidth = 1.2, lineAlpha = 0.6, arrowSize = 5.5) {
  const dx = ex - sx, dy = ey - sy;
  if (Math.hypot(dx, dy) < 2) return;
  const angle = Math.atan2(dy, dx);

  // Origin dot — subtle ring
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(sx, sy, 2, 0, Math.PI * 2);
  ctx.stroke();

  // Line
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = lineAlpha;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Arrowhead
  drawArrowhead(ctx, ex, ey, angle, arrowSize, color, 0.88);
  ctx.globalAlpha = 1.0;
}

// ════════════════════════════════════════════════════════════
// EVENT RENDERERS
// ════════════════════════════════════════════════════════════

/**
 * PASSES — Steel-blue directional arrows.
 * Progressive passes (is_progressive) drawn slightly brighter.
 */
function drawPasses(ctx, passes) {
  if (!passes?.length) return;
  for (const p of passes) {
    if (p.startPx == null || p.endPx == null || isNaN(p.startPx) || isNaN(p.endPx)) continue;
    const color = p.is_progressive ? '#60a5fa' : '#3b82f6';
    const alpha = p.outcome === 'unsuccessful' ? 0.35 : 0.65;
    drawVector(ctx, p.startPx, p.startPy, p.endPx, p.endPy, color, 1.3, alpha, 6.5);
  }
  ctx.globalAlpha = 1.0;
}

/**
 * CROSSES — Cyan arcs with arrowhead. Drawn as a quadratic bezier curve
 * to distinguish from flat passes. The control point curves toward the goal.
 */
function drawCrosses(ctx, crosses) {
  if (!crosses?.length) return;
  for (const c of crosses) {
    if (c.startPx == null || c.endPx == null || isNaN(c.startPx) || isNaN(c.endPx)) continue;

    const sx = c.startPx, sy = c.startPy;
    const ex = c.endPx,   ey = c.endPy;
    const dx = ex - sx,   dy = ey - sy;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;

    // Control point: perpendicular to the line, bulging inward (toward center of pitch)
    const cx = (sx + ex) / 2 - dy * 0.3;
    const cy = (sy + ey) / 2 + dx * 0.3;

    const color = '#22d3ee';
    const alpha = c.outcome === 'unsuccessful' ? 0.35 : 0.7;

    // Origin dot
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Curved line
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    // Arrow at endpoint — use tangent from control point to endpoint
    const tangentAngle = Math.atan2(ey - cy, ex - cx);
    drawArrowhead(ctx, ex, ey, tangentAngle, 6, color, 0.95);
  }
  ctx.globalAlpha = 1.0;
}

/**
 * DRIBBLES — Orange thick arrows. Short progressive carries.
 * Successful dribbles drawn solid; unsuccessful dashed.
 */
function drawDribbles(ctx, dribbles) {
  if (!dribbles?.length) return;
  for (const d of dribbles) {
    if (d.startPx == null || d.endPx == null || isNaN(d.startPx) || isNaN(d.endPx)) continue;

    const color = '#f97316'; // orange
    const successful = d.outcome === 'successful';
    const alpha = successful ? 0.75 : 0.35;

    if (!successful) {
      ctx.setLineDash([4, 3]); // dashed for unsuccessful
    }
    drawVector(ctx, d.startPx, d.startPy, d.endPx, d.endPy, color, 2.0, alpha, 5.5);
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1.0;
}

/**
 * CLEARANCES — Purple/violet arrows. Defensive, often headed away.
 * These typically go from the defending box backwards/sideways.
 */
function drawClearances(ctx, clearances) {
  if (!clearances?.length) return;
  for (const cl of clearances) {
    if (cl.startPx == null || cl.endPx == null || isNaN(cl.startPx) || isNaN(cl.endPx)) continue;
    drawVector(ctx, cl.startPx, cl.startPy, cl.endPx, cl.endPy, '#a855f7', 1.4, 0.55, 6);
  }
  ctx.globalAlpha = 1.0;
}

/**
 * TACKLES — Red diamond markers at the tackle location.
 * No endpoint (point event). Size varies by duel_won.
 */
function drawTackles(ctx, tackles) {
  if (!tackles?.length) return;
  for (const t of tackles) {
    if (t.startPx == null || isNaN(t.startPx)) continue;

    const x = t.startPx, y = t.startPy;
    const won = t.duel_won !== false; // default to won if null
    const size = won ? 6 : 4;
    const color = '#ef4444'; // red
    const alpha = won ? 0.9 : 0.5;

    // Diamond shape
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4); // 45° rotation makes square → diamond
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(-size / 2, -size / 2, size, size);

    // White border
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-size / 2, -size / 2, size, size);
    ctx.restore();
  }
  ctx.globalAlpha = 1.0;
}

/**
 * INTERCEPTIONS — Amber upward triangle markers.
 * No endpoint. Filled solid = intercepted; outline = failed.
 */
function drawInterceptions(ctx, interceptions) {
  if (!interceptions?.length) return;
  for (const inter of interceptions) {
    if (inter.startPx == null || isNaN(inter.startPx)) continue;

    const x = inter.startPx, y = inter.startPy;
    const won = inter.duel_won !== false;
    const size = won ? 7 : 5;
    const color = '#f59e0b'; // amber
    const alpha = won ? 0.9 : 0.5;

    // Upward-pointing equilateral triangle
    ctx.beginPath();
    ctx.moveTo(x,            y - size);
    ctx.lineTo(x + size * 0.866, y + size * 0.5);
    ctx.lineTo(x - size * 0.866, y + size * 0.5);
    ctx.closePath();

    ctx.fillStyle = color;
    ctx.globalAlpha = won ? alpha : 0;
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = alpha;
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;
}

/**
 * SHOTS — Yellow solid circle (goal) / Crimson circle (miss).
 *
 * Radius is xG-scaled but kept small and proportional:
 *   miss:  3px (low xG) → 7px (high xG)
 *   goal:  4px → 8px  (+1 bonus for prominence, not domination)
 *
 * shadowBlur is kept tight (5px) so the glow accent doesn't bloat the circle.
 */
function drawShots(ctx, shots) {
  if (!shots?.length) return;

  for (const shot of shots) {
    if (shot.startPx == null || isNaN(shot.startPx)) continue;

    const xg = (shot.xg != null && !isNaN(shot.xg)) ? shot.xg : 0.05;

    // Compact radius: min=3, max≈7.5 for a penalty (xg=0.76)
    // Formula: 1.5 + sqrt(xg) * 6  →  xg=0.05→3, xg=0.25→4.5, xg=0.76→6.7
    const radius = Math.max(3, 1.5 + Math.sqrt(xg) * 6);

    // Only trust explicit goal flags — no heuristics
    const isGoal =
      shot.is_goal === true ||
      shot.outcome === 'Goal'  ||
      shot.outcome === 'goal'  ||
      shot.shot_outcome === 'Goal' ||
      shot.shot_result === 'goal';

    const x = shot.startPx;
    const y = shot.startPy;

    if (isGoal) {
      // Bright yellow with a tight glow accent (not a bloated halo)
      ctx.save();
      ctx.shadowColor = '#FFE600';
      ctx.shadowBlur  = 5;
      ctx.fillStyle   = '#FFE600';
      ctx.beginPath();
      ctx.arc(x, y, radius + 1, 0, Math.PI * 2); // +1, not +2
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth   = 1.5;
      ctx.stroke();
    } else {
      // Crimson — opacity scales with xG
      ctx.fillStyle = `rgba(239, 68, 68, ${Math.min(0.88, 0.45 + xg * 0.7)})`;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth   = 0.8;
      ctx.stroke();
    }
  }
}



// ════════════════════════════════════════════════════════════
// KDE HEATMAP — Position-biased Gaussian KDE, Inferno palette
// ════════════════════════════════════════════════════════════

/**
 * Position → natural zone in pixel-space fraction [0..1].
 * xFrac = fraction along pitch length, yFrac = fraction along pitch width.
 * Used to seed phantom heat points biasing toward the real position area.
 *
 * StatsBomb: x=0 (own goal) → x=1 (opp goal), y=0 (top) → y=1 (bottom).
 * LW = high x (attacking), low y (left/top touchline).
 * RW = high x, high y (right/bottom touchline).
 * GK = very low x, center y.
 * CM = middle x, spread y.
 */
const POSITION_HEAT_SEEDS = {
  'GK':  { cx: 0.08, cy: 0.50, rx: 0.07, ry: 0.30 },
  'CB':  { cx: 0.18, cy: 0.50, rx: 0.10, ry: 0.28 },
  'LCB': { cx: 0.18, cy: 0.33, rx: 0.10, ry: 0.22 },
  'RCB': { cx: 0.18, cy: 0.67, rx: 0.10, ry: 0.22 },
  'SW':  { cx: 0.14, cy: 0.50, rx: 0.08, ry: 0.28 },
  'LB':  { cx: 0.35, cy: 0.16, rx: 0.20, ry: 0.14 },
  'RB':  { cx: 0.35, cy: 0.84, rx: 0.20, ry: 0.14 },
  'LWB': { cx: 0.45, cy: 0.12, rx: 0.22, ry: 0.11 },
  'RWB': { cx: 0.45, cy: 0.88, rx: 0.22, ry: 0.11 },
  'CDM': { cx: 0.38, cy: 0.50, rx: 0.13, ry: 0.28 },
  'DM':  { cx: 0.38, cy: 0.50, rx: 0.13, ry: 0.28 },
  'CM':  { cx: 0.50, cy: 0.50, rx: 0.18, ry: 0.35 },
  'LCM': { cx: 0.50, cy: 0.32, rx: 0.16, ry: 0.24 },
  'RCM': { cx: 0.50, cy: 0.68, rx: 0.16, ry: 0.24 },
  'CAM': { cx: 0.62, cy: 0.50, rx: 0.16, ry: 0.26 },
  'AM':  { cx: 0.62, cy: 0.50, rx: 0.16, ry: 0.26 },
  'LM':  { cx: 0.52, cy: 0.18, rx: 0.20, ry: 0.16 },
  'RM':  { cx: 0.52, cy: 0.82, rx: 0.20, ry: 0.16 },
  'LW':  { cx: 0.72, cy: 0.14, rx: 0.18, ry: 0.13 },
  'RW':  { cx: 0.72, cy: 0.86, rx: 0.18, ry: 0.13 },
  'LWF': { cx: 0.72, cy: 0.14, rx: 0.18, ry: 0.13 },
  'RWF': { cx: 0.72, cy: 0.86, rx: 0.18, ry: 0.13 },
  'SS':  { cx: 0.72, cy: 0.50, rx: 0.14, ry: 0.28 },
  'CF':  { cx: 0.82, cy: 0.50, rx: 0.12, ry: 0.26 },
  'ST':  { cx: 0.82, cy: 0.50, rx: 0.12, ry: 0.26 },
  'FW':  { cx: 0.82, cy: 0.50, rx: 0.12, ry: 0.26 },
  // Broad group fallbacks
  'Goalkeeper': { cx: 0.08, cy: 0.50, rx: 0.07, ry: 0.30 },
  'Defender':   { cx: 0.22, cy: 0.50, rx: 0.14, ry: 0.34 },
  'Midfield':   { cx: 0.50, cy: 0.50, rx: 0.20, ry: 0.38 },
  'Attack':     { cx: 0.75, cy: 0.50, rx: 0.15, ry: 0.32 },
};

/**
 * Generate N random points within an elliptical zone.
 * cx/cy = center fraction, rx/ry = radius fraction.
 * Returns array of {x, y} in pixel coords.
 */
function generateSeedPoints(cx, cy, rx, ry, n, w, h, rng) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    // Use Box-Muller to sample from Gaussian within the ellipse
    const angle = rng() * Math.PI * 2;
    const r = Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) * 0.4;
    const px = (cx + Math.cos(angle) * rx * Math.min(1.4, r)) * w;
    const py = (cy + Math.sin(angle) * ry * Math.min(1.4, r)) * h;
    if (px >= 0 && px <= w && py >= 0 && py <= h) pts.push({ x: px, y: py });
  }
  return pts;
}

/**
 * Position-biased Gaussian KDE heatmap.
 *
 * Combines two layers:
 *   1. Real event positions (high-intensity core)
 *   2. Phantom seed points derived from playerPosition (low-intensity position bias)
 *
 * This ensures a LW shows heat on the left flank even with sparse events,
 * and a CAM shows heat in the attacking midfield zone.
 */
function drawHeatmap(ctx, events, width, height, playerPosition = null) {
  if (!events?.length && !playerPosition) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const radius = Math.min(width, height) * 0.11;
  const n      = events.length;

  // ── Layer 1: Real event positions ────────────────────────
  if (n > 0) {
    const baseIntensity = Math.max(0.10, Math.min(0.50, 10 / Math.sqrt(n)));

    for (const e of events) {
      if (e.startPx == null || isNaN(e.startPx)) continue;
      paintKernel(ctx, e.startPx, e.startPy, radius, baseIntensity);
    }
  }

  // ── Layer 2: Position-bias phantom seeds ──────────────────
  // Seed 18 low-intensity ghost points in the player's natural zone
  // so the heatmap shows their positional tendency even with few events.
  const seed = playerPosition ? POSITION_HEAT_SEEDS[playerPosition] : null;
  if (seed) {
    // Deterministic pseudo-RNG seeded with position string (for stable renders)
    let rngState = playerPosition.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 1337) % 1e9;
    const rng = () => { rngState = (rngState * 1664525 + 1013904223) & 0x7fffffff; return rngState / 0x7fffffff; };

    const phantomPts = generateSeedPoints(seed.cx, seed.cy, seed.rx, seed.ry, 18, width, height, rng);
    // Phantom intensity is 35% of real — adds bias without overwhelming real data
    const phantomIntensity = Math.max(0.04, Math.min(0.14, 0.35 * (n > 0 ? (10 / Math.sqrt(n)) : 0.20)));

    for (const pt of phantomPts) {
      paintKernel(ctx, pt.x, pt.y, radius * 1.3, phantomIntensity);
    }
  }

  ctx.restore();
}

/**
 * Paint one Gaussian KDE kernel at (x, y) with the given intensity.
 * Uses an Inferno-style colormap: white core → orange → magenta → dark purple.
 */
function paintKernel(ctx, x, y, radius, intensity) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  const i = intensity;
  g.addColorStop(0.00, `rgba(255, 248, 200, ${Math.min(0.95, i * 2.2).toFixed(3)})`);
  g.addColorStop(0.18, `rgba(255, 190,  50, ${Math.min(0.9,  i * 1.8).toFixed(3)})`);
  g.addColorStop(0.38, `rgba(255,  80,  20, ${Math.min(0.8,  i * 1.4).toFixed(3)})`);
  g.addColorStop(0.60, `rgba(200,  30,  90, ${Math.min(0.6,  i * 1.0).toFixed(3)})`);
  g.addColorStop(0.82, `rgba( 80,   8, 110, ${Math.min(0.35, i * 0.6).toFixed(3)})`);
  g.addColorStop(1.00, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}
