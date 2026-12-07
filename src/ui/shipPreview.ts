import { HULLS, PARTS } from '../data';
import { HullId, PlayerProfile, SlotType } from '../types';
import { getHullSpriteUrl, getHullTextureSource } from './icons';

const fallbackImgCache = new Map<HullId, HTMLImageElement>();

const SLOT_COLORS: Record<SlotType, string> = {
  weapon: '#f43f5e',
  shield: '#38bdf8',
  armor: '#94a3b8',
  engine: '#f59e0b',
  supp: '#2dd4bf',
  drone: '#a78bfa',
};

function getFallbackHullImage(hullId: HullId, onLoad: () => void): HTMLImageElement {
  const cached = fallbackImgCache.get(hullId);
  if (cached) {
    if (!cached.complete) {
      cached.addEventListener('load', onLoad, { once: true });
    }
    return cached;
  }
  const img = new Image();
  img.addEventListener('load', onLoad, { once: true });
  img.src = getHullSpriteUrl(hullId);
  fallbackImgCache.set(hullId, img);
  return img;
}

function hexToCss(color: number, alpha = 1): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ChassisDrawOptions {
  cellSize?: number;
  headerHeight?: number;
  highlightSlot?: SlotType | null;
}

export function drawShipPreview(
  canvas: HTMLCanvasElement,
  profile: PlayerProfile,
  opts: ChassisDrawOptions = {}
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const hull = HULLS[profile.hullId];
  const registeredSource = getHullTextureSource(profile.hullId);
  const fallbackImg = registeredSource
    ? null
    : getFallbackHullImage(profile.hullId, () => drawShipPreview(canvas, profile, opts));

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;

  // Radial blueprint backdrop glow
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 24, w * 0.5, h * 0.5, w * 0.58);
  bgGrad.addColorStop(0, 'rgba(14, 34, 72, 0.92)');
  bgGrad.addColorStop(0.65, 'rgba(7, 13, 30, 0.96)');
  bgGrad.addColorStop(1, 'rgba(4, 7, 18, 1)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Crisp blueprint grid lines
  const gridStep = 26;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(w, gy + 0.5);
    ctx.stroke();
  }

  // Centerline & crosshairs
  const cx = Math.round(w * 0.51);
  const cy = Math.round(h * 0.5);
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.14)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(20, cy);
  ctx.lineTo(w - 20, cy);
  ctx.moveTo(cx, 18);
  ctx.lineTo(cx, h - 18);
  ctx.stroke();
  ctx.setLineDash([]);

  // Large chassis sprite centered in schematic
  const spriteDrawSize = Math.min(w * 0.62, h * 0.9);
  const spriteScale = spriteDrawSize / 256;
  const worldToChassis = spriteScale * 3.85;

  // Shield aura bubble
  const shieldPart = PARTS[profile.equipped.shield[0] ?? ''];
  if (shieldPart) {
    const shCol = shieldPart.stats.shieldColor ?? 0x38bdf8;
    const r = hull.shieldRadius * worldToChassis * 1.05;
    ctx.strokeStyle = hexToCss(shCol, 0.5);
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = hexToCss(shCol, 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Engine thruster plumes
  const enginePart = PARTS[profile.equipped.engine[0] ?? ''];
  const thrusterColor = enginePart?.stats.thrusterColor ?? 0x38bdf8;
  for (const mount of hull.thrusterMounts) {
    const mx = cx + mount.x * worldToChassis;
    const my = cy + mount.y * worldToChassis;
    const grad = ctx.createRadialGradient(mx - 18, my, 3, mx - 18, my, 38);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, hexToCss(thrusterColor, 0.85));
    grad.addColorStop(1, hexToCss(thrusterColor, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mx - 18, my, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Base hull sprite
  const drawImg = registeredSource ?? (fallbackImg && fallbackImg.complete && fallbackImg.naturalWidth > 0 ? fallbackImg : null);
  if (drawImg) {
    ctx.save();
    ctx.globalAlpha = 0.94;
    ctx.drawImage(
      drawImg,
      cx - spriteDrawSize / 2,
      cy - spriteDrawSize / 2,
      spriteDrawSize,
      spriteDrawSize
    );
    ctx.restore();
  }

  // Armor trim overlay on chassis
  const armorPart = PARTS[profile.equipped.armor[0] ?? ''];
  if (armorPart && armorPart.tier >= 2) {
    ctx.strokeStyle = armorPart.tier === 3 ? 'rgba(251, 191, 36, 0.7)' : 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 56, cy - 42, 112, 84);
  }

  // Equipped weapon turrets on hull mounts
  profile.equipped.weapon.forEach((wpId, idx) => {
    const wp = PARTS[wpId];
    const mount = hull.weaponMounts[idx] ?? hull.weaponMounts[0];
    if (!wp || !mount) return;
    const mx = cx + mount.x * worldToChassis;
    const my = cy + mount.y * worldToChassis;
    const col = hexToCss(wp.stats.projectileColor ?? 0x38bdf8, 1);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(mx - 10, my - 7, 20, 14);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.strokeRect(mx - 10, my - 7, 20, 14);

    ctx.fillStyle = col;
    if ((wp.stats.spreadCount ?? 1) >= 2) {
      ctx.fillRect(mx + 8, my - 6, 18, 4);
      ctx.fillRect(mx + 8, my + 2, 18, 4);
    } else {
      ctx.fillRect(mx + 8, my - 2, 22, 4);
    }
  });

  // Circuit leader lines from each Equipment Bay to its hull mount point
  const cellSize = opts.cellSize ?? 26;
  const headerH = opts.headerHeight ?? 0;
  for (const bay of hull.equipmentBays) {
    const bayW = bay.cols * cellSize + 6;
    const bayH = bay.rows * cellSize + headerH + 6;
    const bx = bay.layoutX + bayW / 2;
    const by = bay.layoutY + bayH / 2;
    const tx = bay.mountX;
    const ty = bay.mountY;
    const midX = bx + (tx - bx) * 0.55;
    const isHi = opts.highlightSlot === bay.slot;
    const col = SLOT_COLORS[bay.slot] ?? '#38bdf8';

    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = isHi ? 0.92 : 0.45;
    ctx.lineWidth = isHi ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(midX, by);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    // Glowing mount port circle on chassis
    ctx.globalAlpha = isHi ? 1 : 0.85;
    ctx.fillStyle = '#040711';
    ctx.beginPath();
    ctx.arc(tx, ty, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
