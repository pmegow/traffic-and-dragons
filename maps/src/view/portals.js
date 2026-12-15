// view/portals.js — CLICKABLE CARTOGRAPHIC PORTAL BADGES (TODO row 108):
// Draws crisp zoom-independent medallions (`▼` / `▲` / `⇄`) beside linked cross-sheet entrances in the canvas overlay
// (never polluting SVG exports or Nano Banana crops) and supports exact click & hover hit-testing in editor & play.html.

const GLYPH = { down: "▼", up: "▲", both: "⇄" };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function drawPortals(ctx, portals, toScreen, size, { pal, hoverId = null, selectedIds = null } = {}) {
  const badges = [];
  if (!portals || !portals.length) return badges;
  const ink = (pal && pal.ink) || "#222";
  const paper = (pal && pal.paper) || "#f5efe1";
  const soft = (pal && pal.soft) || "#666";
  const selSet = selectedIds ? new Set(selectedIds) : null;

  ctx.save();
  ctx.textBaseline = "middle";
  for (const p of portals) {
    const [sx, sy] = toScreen(p.x, p.y);
    if (sx < -32 || sx > size.w + 32 || sy < -32 || sy > size.h + 32) continue;
    const active = p.id === hoverId || (selSet && selSet.has(p.id));
    const cx = sx + 14, cy = sy - 14, r = 9;
    const glyph = GLYPH[p.dir] || "⇄";

    // Subtle leader tick connecting entrance spot to badge
    ctx.strokeStyle = soft;
    ctx.globalAlpha = active ? 0.85 : 0.45;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx + 4, sy - 4);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.stroke();

    // Expanded destination pill when hovered or selected
    let box = [cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2];
    if (active && p.label) {
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      const text = glyph + " " + p.label;
      const tw = ctx.measureText(text).width;
      const pw = tw + 14, ph = 20;
      const px = Math.max(4, Math.min(size.w - pw - 4, cx - r));
      const py = Math.max(4, Math.min(size.h - ph - 4, cy - ph / 2));
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = "#000";
      roundRect(ctx, px + 1, py + 2, pw, ph, 10);
      ctx.fill();
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = ink;
      roundRect(ctx, px, py, pw, ph, 10);
      ctx.fill();
      ctx.strokeStyle = paper;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = paper;
      ctx.textAlign = "left";
      ctx.fillText(text, px + 7, py + ph / 2 + 0.5);
      box = [px - 2, py - 2, px + pw + 2, py + ph + 2];
    } else {
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = "#000";
      ctx.beginPath(); ctx.arc(cx + 1, cy + 1.5, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = paper;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = "700 10px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(glyph, cx, cy + 0.5);
    }
    badges.push({ portal: p, cx, cy, r, box });
  }
  ctx.restore();
  return badges;
}

export function portalHitAt(badges, sx, sy) {
  if (!badges || !badges.length) return null;
  for (let i = badges.length - 1; i >= 0; i--) {
    const b = badges[i];
    if (sx >= b.box[0] && sx <= b.box[2] && sy >= b.box[1] && sy <= b.box[3]) return b;
  }
  return null;
}
