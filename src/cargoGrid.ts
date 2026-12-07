import { COMMODITIES, HULLS, PARTS } from './data';
import {
  CargoGridItem,
  CommodityId,
  HullId,
  PlayerProfile,
  RarityTier,
  ShapeMatrix,
  SlotType,
} from './types';

let uidSeq = 0;

export function nextCargoUid(): string {
  uidSeq += 1;
  return `cg_${Date.now().toString(36)}_${uidSeq}`;
}

export const RARITY_META: Record<
  RarityTier,
  { label: string; border: string; bg: string; badgeBg: string; text: string }
> = {
  common: {
    label: 'COMMON',
    border: '#64748b',
    bg: 'rgba(30, 41, 59, 0.88)',
    badgeBg: '#1e293b',
    text: '#cbd5e1',
  },
  uncommon: {
    label: 'UNCOMMON',
    border: '#4ade80',
    bg: 'rgba(6, 78, 59, 0.65)',
    badgeBg: '#064e3b',
    text: '#86efac',
  },
  rare: {
    label: 'RARE',
    border: '#38bdf8',
    bg: 'rgba(12, 74, 110, 0.72)',
    badgeBg: '#0c4a6e',
    text: '#7dd3fc',
  },
  epic: {
    label: 'EPIC',
    border: '#c084fc',
    bg: 'rgba(59, 7, 100, 0.72)',
    badgeBg: '#3b0764',
    text: '#f0abfc',
  },
};

export interface CargoItemMeta {
  kind: 'commodity' | 'part';
  itemId: string;
  name: string;
  rarity: RarityTier;
  baseShape: ShapeMatrix;
  massPerUnit: number;
  maxStack: number;
  description: string;
  price: number;
  illegal?: boolean;
  recyclableFuel?: number;
  slot?: SlotType;
  tier?: number;
}

export function getItemMeta(kind: 'commodity' | 'part', itemId: string): CargoItemMeta | null {
  if (kind === 'commodity') {
    const c = COMMODITIES[itemId as CommodityId];
    if (!c) return null;
    return {
      kind: 'commodity',
      itemId: c.id,
      name: c.name,
      rarity: c.rarity,
      baseShape: c.shape,
      massPerUnit: c.mass,
      maxStack: c.maxStack,
      description: c.description,
      price: c.basePrice,
      illegal: c.illegal,
      recyclableFuel: c.recyclableFuel,
    };
  }
  const p = PARTS[itemId];
  if (!p) return null;
  return {
    kind: 'part',
    itemId: p.id,
    name: p.name,
    rarity: p.rarity,
    baseShape: p.shape,
    massPerUnit: p.mass,
    maxStack: 1,
    description: p.description,
    price: p.price,
    slot: p.slot,
    tier: p.tier,
  };
}

export function rotateShape(shape: ShapeMatrix, rotation: 0 | 1 | 2 | 3): ShapeMatrix {
  let cur = shape.map((r) => [...r]);
  for (let step = 0; step < rotation; step++) {
    const h = cur.length;
    const w = cur[0]?.length ?? 0;
    const next: ShapeMatrix = Array.from({ length: w }, () => Array(h).fill(0));
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        next[c][h - 1 - r] = cur[r][c];
      }
    }
    cur = next;
  }
  return cur;
}

export function getShapeBounds(shape: ShapeMatrix): { cols: number; rows: number } {
  return {
    rows: shape.length,
    cols: shape[0]?.length ?? 0,
  };
}

export function getShapeCells(shape: ShapeMatrix): Array<{ dc: number; dr: number }> {
  const cells: Array<{ dc: number; dr: number }> = [];
  for (let dr = 0; dr < shape.length; dr++) {
    for (let dc = 0; dc < (shape[dr]?.length ?? 0); dc++) {
      if (shape[dr][dc] === 1) cells.push({ dc, dr });
    }
  }
  return cells;
}

export function getShapeCellCount(shape: ShapeMatrix): number {
  let count = 0;
  for (const row of shape) {
    for (const v of row) {
      if (v === 1) count++;
    }
  }
  return count;
}

export function formatShapeLabel(shape: ShapeMatrix): string {
  const { cols, rows } = getShapeBounds(shape);
  const count = getShapeCellCount(shape);
  if (count === cols * rows) {
    return `${cols}×${rows}`;
  }
  if (count === 3 && cols === 2 && rows === 2) {
    return 'L-3';
  }
  if (count === 4 && ((cols === 3 && rows === 2) || (cols === 2 && rows === 3))) {
    return 'T-4';
  }
  return `${cols}×${rows} (${count})`;
}

export function getItemShape(kind: 'commodity' | 'part', itemId: string, rotation: 0 | 1 | 2 | 3): ShapeMatrix {
  const meta = getItemMeta(kind, itemId);
  if (!meta) return [[1]];
  return rotateShape(meta.baseShape, rotation);
}

export function buildOccupancyGrid(
  items: CargoGridItem[],
  cols: number,
  rows: number,
  ignoreUid?: string
): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (const item of items) {
    if (item.uid === ignoreUid) continue;
    const shape = getItemShape(item.kind, item.itemId, item.rotation);
    for (const { dc, dr } of getShapeCells(shape)) {
      const c = item.col + dc;
      const r = item.row + dr;
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        grid[r][c] = item.uid;
      }
    }
  }
  return grid;
}

export function canPlaceItemAt(
  items: CargoGridItem[],
  cols: number,
  rows: number,
  kind: 'commodity' | 'part',
  itemId: string,
  col: number,
  row: number,
  rotation: 0 | 1 | 2 | 3,
  ignoreUid?: string
): boolean {
  const occ = buildOccupancyGrid(items, cols, rows, ignoreUid);
  const shape = getItemShape(kind, itemId, rotation);
  for (const { dc, dr } of getShapeCells(shape)) {
    const c = col + dc;
    const r = row + dr;
    if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
    if (occ[r][c] !== null) return false;
  }
  return true;
}

function shapeSignature(shape: ShapeMatrix): string {
  return shape.map((r) => r.join('')).join('/');
}

export function findFirstFit(
  items: CargoGridItem[],
  cols: number,
  rows: number,
  kind: 'commodity' | 'part',
  itemId: string,
  allowRotate = true
): { col: number; row: number; rotation: 0 | 1 | 2 | 3 } | null {
  const meta = getItemMeta(kind, itemId);
  if (!meta) return null;

  const rotations: Array<0 | 1 | 2 | 3> = [0];
  if (allowRotate) {
    const seen = new Set<string>([shapeSignature(meta.baseShape)]);
    for (const r of [1, 2, 3] as const) {
      const rot = rotateShape(meta.baseShape, r);
      const sig = shapeSignature(rot);
      if (!seen.has(sig)) {
        seen.add(sig);
        rotations.push(r);
      }
    }
  }

  const occ = buildOccupancyGrid(items, cols, rows);

  for (const rot of rotations) {
    const shape = rotateShape(meta.baseShape, rot);
    const { cols: sw, rows: sh } = getShapeBounds(shape);
    const cells = getShapeCells(shape);
    for (let r = 0; r <= rows - sh; r++) {
      for (let c = 0; c <= cols - sw; c++) {
        let fits = true;
        for (const { dc, dr } of cells) {
          if (occ[r + dr][c + dc] !== null) {
            fits = false;
            break;
          }
        }
        if (fits) {
          return { col: c, row: r, rotation: rot };
        }
      }
    }
  }
  return null;
}

export function getCargoMass(items: CargoGridItem[]): number {
  let total = 0;
  for (const item of items) {
    const meta = getItemMeta(item.kind, item.itemId);
    if (!meta) continue;
    total += meta.massPerUnit * Math.max(1, item.qty);
  }
  return Math.round(total * 10) / 10;
}

export function getCargoGridCellsUsed(items: CargoGridItem[]): number {
  let used = 0;
  for (const item of items) {
    const shape = getItemShape(item.kind, item.itemId, item.rotation);
    used += getShapeCellCount(shape);
  }
  return used;
}

export function getMaxAddableQty(
  profile: PlayerProfile,
  kind: 'commodity' | 'part',
  itemId: string,
  desiredQty: number
): number {
  if (desiredQty <= 0) return 0;
  const meta = getItemMeta(kind, itemId);
  if (!meta) return 0;
  const hull = HULLS[profile.hullId];
  const grid = profile.cargoGrid ?? [];

  const currentMass = getCargoMass(grid);
  const remainingMass = Math.max(0, hull.maxMass - currentMass);
  const maxByMass =
    meta.massPerUnit <= 0
      ? desiredQty
      : Math.floor((remainingMass + 1e-6) / meta.massPerUnit);

  let remaining = Math.min(desiredQty, maxByMass);
  if (remaining <= 0) return 0;

  // Simulate adding into existing stacks, then new placements
  let added = 0;
  if (meta.maxStack > 1) {
    for (const item of grid) {
      if (item.kind === kind && item.itemId === itemId && item.qty < meta.maxStack) {
        const take = Math.min(remaining, meta.maxStack - item.qty);
        added += take;
        remaining -= take;
        if (remaining <= 0) return added;
      }
    }
  }

  const simGrid = grid.map((it) => ({ ...it }));
  while (remaining > 0) {
    const fit = findFirstFit(simGrid, hull.cargoCols, hull.cargoRows, kind, itemId, true);
    if (!fit) break;
    const take = meta.maxStack > 1 ? Math.min(remaining, meta.maxStack) : 1;
    simGrid.push({
      uid: `sim_${simGrid.length}`,
      kind,
      itemId,
      col: fit.col,
      row: fit.row,
      rotation: fit.rotation,
      qty: take,
    });
    added += take;
    remaining -= take;
  }

  return added;
}

export function canFitInCargo(
  profile: PlayerProfile,
  kind: 'commodity' | 'part',
  itemId: string,
  qty = 1
): { ok: boolean; fitQty: number; reason?: 'mass' | 'grid' | 'both' } {
  const meta = getItemMeta(kind, itemId);
  if (!meta) return { ok: false, fitQty: 0, reason: 'grid' };
  const hull = HULLS[profile.hullId];
  const grid = profile.cargoGrid ?? [];

  const currentMass = getCargoMass(grid);
  const massOk = currentMass + meta.massPerUnit * qty <= hull.maxMass + 1e-6;

  // Check grid space ignoring mass
  let gridSpaceAvail = 0;
  if (meta.maxStack > 1) {
    for (const item of grid) {
      if (item.kind === kind && item.itemId === itemId && item.qty < meta.maxStack) {
        gridSpaceAvail += meta.maxStack - item.qty;
      }
    }
  }
  const simGrid = grid.map((it) => ({ ...it }));
  while (gridSpaceAvail < qty) {
    const fit = findFirstFit(simGrid, hull.cargoCols, hull.cargoRows, kind, itemId, true);
    if (!fit) break;
    const chunk = meta.maxStack > 1 ? meta.maxStack : 1;
    simGrid.push({
      uid: `sim_${simGrid.length}`,
      kind,
      itemId,
      col: fit.col,
      row: fit.row,
      rotation: fit.rotation,
      qty: chunk,
    });
    gridSpaceAvail += chunk;
  }
  const gridOk = gridSpaceAvail >= qty;
  const fitQty = getMaxAddableQty(profile, kind, itemId, qty);

  if (fitQty >= qty) {
    return { ok: true, fitQty };
  }
  const reason = !massOk && !gridOk ? 'both' : !massOk ? 'mass' : 'grid';
  return { ok: false, fitQty, reason };
}

export function syncEquippedFromBays(profile: PlayerProfile): void {
  const hull = HULLS[profile.hullId];
  const equipped: Record<SlotType, string[]> = {
    weapon: [],
    shield: [],
    armor: [],
    engine: [],
    supp: [],
    drone: [],
  };
  const bays = profile.equippedBays ?? {};
  for (const bay of hull.equipmentBays) {
    const list = bays[bay.id] ?? [];
    for (const item of list) {
      if (item.kind === 'part' && PARTS[item.itemId]) {
        equipped[bay.slot].push(item.itemId);
      }
    }
  }
  profile.equipped = equipped;
}

export function syncDerivedCargoCounts(profile: PlayerProfile): void {
  const cargoMap: Partial<Record<CommodityId, number>> = {};
  const spareParts: string[] = [];

  for (const item of profile.cargoGrid) {
    if (item.qty <= 0) continue;
    if (item.kind === 'commodity') {
      const cid = item.itemId as CommodityId;
      if (COMMODITIES[cid]) {
        cargoMap[cid] = (cargoMap[cid] ?? 0) + item.qty;
      }
    } else if (item.kind === 'part' && PARTS[item.itemId]) {
      for (let i = 0; i < item.qty; i++) {
        spareParts.push(item.itemId);
      }
    }
  }

  profile.cargo = cargoMap;

  const equippedParts = [
    ...(profile.equipped.weapon ?? []),
    ...(profile.equipped.shield ?? []),
    ...(profile.equipped.armor ?? []),
    ...(profile.equipped.engine ?? []),
    ...(profile.equipped.supp ?? []),
    ...(profile.equipped.drone ?? []),
  ];
  profile.ownedParts = [...equippedParts, ...spareParts];
}

export function addToCargoGrid(
  profile: PlayerProfile,
  kind: 'commodity' | 'part',
  itemId: string,
  desiredQty = 1
): number {
  const meta = getItemMeta(kind, itemId);
  if (!meta) return 0;
  if (!Array.isArray(profile.cargoGrid)) profile.cargoGrid = [];

  let remaining = getMaxAddableQty(profile, kind, itemId, desiredQty);
  if (remaining <= 0) return 0;

  const hull = HULLS[profile.hullId];
  let added = 0;

  // Stack onto existing matching items first
  if (meta.maxStack > 1) {
    for (const item of profile.cargoGrid) {
      if (item.kind === kind && item.itemId === itemId && item.qty < meta.maxStack) {
        const take = Math.min(remaining, meta.maxStack - item.qty);
        item.qty += take;
        added += take;
        remaining -= take;
        if (remaining <= 0) break;
      }
    }
  }

  // Place new items/stacks in free grid cells
  while (remaining > 0) {
    const fit = findFirstFit(profile.cargoGrid, hull.cargoCols, hull.cargoRows, kind, itemId, true);
    if (!fit) break;
    const take = meta.maxStack > 1 ? Math.min(remaining, meta.maxStack) : 1;
    profile.cargoGrid.push({
      uid: nextCargoUid(),
      kind,
      itemId,
      col: fit.col,
      row: fit.row,
      rotation: fit.rotation,
      qty: take,
    });
    added += take;
    remaining -= take;
  }

  syncDerivedCargoCounts(profile);
  return added;
}

export function removeCommodityFromCargoGrid(
  profile: PlayerProfile,
  cid: CommodityId,
  qty: number
): number {
  if (qty <= 0) return 0;
  // Remove from smallest stacks first so fuller stacks remain intact
  const matches = profile.cargoGrid
    .filter((it) => it.kind === 'commodity' && it.itemId === cid && it.qty > 0)
    .sort((a, b) => a.qty - b.qty);

  let remaining = qty;
  let removed = 0;
  for (const item of matches) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, item.qty);
    item.qty -= take;
    removed += take;
    remaining -= take;
  }

  profile.cargoGrid = profile.cargoGrid.filter((it) => it.qty > 0);
  syncDerivedCargoCounts(profile);
  return removed;
}

export function removePartFromCargoGrid(profile: PlayerProfile, partId: string): boolean {
  const idx = profile.cargoGrid.findIndex(
    (it) => it.kind === 'part' && it.itemId === partId && it.qty > 0
  );
  if (idx < 0) return false;
  profile.cargoGrid.splice(idx, 1);
  syncDerivedCargoCounts(profile);
  return true;
}

export function removeItemByUid(profile: PlayerProfile, uid: string, qty?: number): boolean {
  const idx = profile.cargoGrid.findIndex((it) => it.uid === uid);
  if (idx < 0) return false;
  const item = profile.cargoGrid[idx];
  if (qty === undefined || qty >= item.qty) {
    profile.cargoGrid.splice(idx, 1);
  } else if (qty > 0) {
    item.qty -= qty;
  }
  syncDerivedCargoCounts(profile);
  return true;
}

export function removeEquippedBayItem(
  profile: PlayerProfile,
  bayId: string,
  uid: string
): CargoGridItem | null {
  const bays = ensureEquipmentBays(profile);
  const list = bays[bayId];
  if (!list) return null;
  const idx = list.findIndex((it) => it.uid === uid && it.kind === 'part');
  if (idx < 0) return null;
  const [removed] = list.splice(idx, 1);
  syncEquippedFromBays(profile);
  syncDerivedCargoCounts(profile);
  return removed;
}

export function ensureFuelHold(profile: PlayerProfile): number {
  const hull = HULLS[profile.hullId] ?? HULLS.scout;
  const raw = Number.isFinite(profile.fuelHold) ? Math.floor(profile.fuelHold) : 0;
  profile.fuelHold = Math.max(0, Math.min(hull.fuelHoldCap, raw));
  if (profile.autoRefuel === undefined) {
    profile.autoRefuel = true;
  }
  return profile.fuelHold;
}

export function addFuelCellsToFuelHold(profile: PlayerProfile, qty: number): number {
  if (qty <= 0) return 0;
  const hull = HULLS[profile.hullId] ?? HULLS.scout;
  const cur = ensureFuelHold(profile);
  const free = Math.max(0, hull.fuelHoldCap - cur);
  const take = Math.min(qty, free);
  profile.fuelHold = cur + take;
  return take;
}

export function consumeFuelCellFromFuelHold(profile: PlayerProfile, count = 1): number {
  const cur = ensureFuelHold(profile);
  if (cur <= 0 || count <= 0) return 0;
  const use = Math.min(cur, count);
  const fuelPerCell = COMMODITIES.fuel.recyclableFuel ?? 25;
  const before = profile.fuel;
  profile.fuelHold = cur - use;
  profile.fuel = Math.min(profile.maxFuel, profile.fuel + fuelPerCell * use);
  return Math.max(0, profile.fuel - before);
}

export function moveFuelCellCargoToHold(profile: PlayerProfile, qty = 1): number {
  if (qty <= 0) return 0;
  const hull = HULLS[profile.hullId] ?? HULLS.scout;
  const cur = ensureFuelHold(profile);
  const free = Math.max(0, hull.fuelHoldCap - cur);
  const inCargo = profile.cargo.fuel ?? 0;
  const want = Math.min(qty, free, inCargo);
  if (want <= 0) return 0;
  const removed = removeCommodityFromCargoGrid(profile, 'fuel', want);
  profile.fuelHold = cur + removed;
  return removed;
}

export function moveFuelCellHoldToCargo(profile: PlayerProfile, qty = 1): number {
  if (qty <= 0) return 0;
  const cur = ensureFuelHold(profile);
  const want = Math.min(qty, cur);
  if (want <= 0) return 0;
  const added = addToCargoGrid(profile, 'commodity', 'fuel', want);
  if (added <= 0) return 0;
  profile.fuelHold = cur - added;
  return added;
}

export function moveCargoItem(
  profile: PlayerProfile,
  uid: string,
  targetCol: number,
  targetRow: number,
  targetRotation?: 0 | 1 | 2 | 3
): boolean {
  const item = profile.cargoGrid.find((it) => it.uid === uid);
  if (!item) return false;
  const meta = getItemMeta(item.kind, item.itemId);
  if (!meta) return false;
  const hull = HULLS[profile.hullId];
  const rot = targetRotation ?? item.rotation;

  // Check if dropping a 1x1 stackable item directly onto another stack of same item
  if (meta.maxStack > 1 && getShapeCellCount(meta.baseShape) === 1) {
    const occ = buildOccupancyGrid(profile.cargoGrid, hull.cargoCols, hull.cargoRows, uid);
    if (targetRow >= 0 && targetRow < hull.cargoRows && targetCol >= 0 && targetCol < hull.cargoCols) {
      const targetUid = occ[targetRow][targetCol];
      if (targetUid) {
        const targetItem = profile.cargoGrid.find((it) => it.uid === targetUid);
        if (
          targetItem &&
          targetItem.kind === item.kind &&
          targetItem.itemId === item.itemId &&
          targetItem.qty < meta.maxStack
        ) {
          const space = meta.maxStack - targetItem.qty;
          const transfer = Math.min(space, item.qty);
          targetItem.qty += transfer;
          item.qty -= transfer;
          if (item.qty <= 0) {
            profile.cargoGrid = profile.cargoGrid.filter((it) => it.uid !== uid);
          }
          syncDerivedCargoCounts(profile);
          return true;
        }
      }
    }
  }

  if (
    canPlaceItemAt(
      profile.cargoGrid,
      hull.cargoCols,
      hull.cargoRows,
      item.kind,
      item.itemId,
      targetCol,
      targetRow,
      rot,
      uid
    )
  ) {
    item.col = targetCol;
    item.row = targetRow;
    item.rotation = rot;
    return true;
  }

  return false;
}

export function rotateCargoItem(profile: PlayerProfile, uid: string): boolean {
  const item = profile.cargoGrid.find((it) => it.uid === uid);
  if (!item) return false;
  const meta = getItemMeta(item.kind, item.itemId);
  if (!meta) return false;
  const hull = HULLS[profile.hullId];
  const nextRot = ((item.rotation + 1) % 4) as 0 | 1 | 2 | 3;

  // Skip rotation if shape doesn't visually/geometrically change? Still allow 90deg step for non-1x1
  if (getShapeCellCount(meta.baseShape) === 1) return false;

  const nudges = [
    { dc: 0, dr: 0 },
    { dc: -1, dr: 0 },
    { dc: 0, dr: -1 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: -1, dr: -1 },
  ];

  for (const { dc, dr } of nudges) {
    const nc = item.col + dc;
    const nr = item.row + dr;
    if (
      canPlaceItemAt(
        profile.cargoGrid,
        hull.cargoCols,
        hull.cargoRows,
        item.kind,
        item.itemId,
        nc,
        nr,
        nextRot,
        uid
      )
    ) {
      item.col = nc;
      item.row = nr;
      item.rotation = nextRot;
      return true;
    }
  }
  return false;
}

function packItemsIntoGrid(
  rawItems: CargoGridItem[],
  cols: number,
  rows: number
): CargoGridItem[] | null {
  // First consolidate stackables
  const consolidated: CargoGridItem[] = [];
  for (const src of rawItems) {
    const meta = getItemMeta(src.kind, src.itemId);
    if (!meta || src.qty <= 0) continue;
    let rem = src.qty;
    if (meta.maxStack > 1) {
      for (const existing of consolidated) {
        if (existing.kind === src.kind && existing.itemId === src.itemId && existing.qty < meta.maxStack) {
          const take = Math.min(rem, meta.maxStack - existing.qty);
          existing.qty += take;
          rem -= take;
          if (rem <= 0) break;
        }
      }
    }
    while (rem > 0) {
      const take = meta.maxStack > 1 ? Math.min(rem, meta.maxStack) : 1;
      consolidated.push({
        uid: rem === src.qty ? src.uid : nextCargoUid(),
        kind: src.kind,
        itemId: src.itemId,
        col: 0,
        row: 0,
        rotation: 0,
        qty: take,
      });
      rem -= take;
    }
  }

  // Sort largest/most irregular shapes first for tight packing
  const rarityWeight: Record<RarityTier, number> = { epic: 4, rare: 3, uncommon: 2, common: 1 };
  consolidated.sort((a, b) => {
    const ma = getItemMeta(a.kind, a.itemId);
    const mb = getItemMeta(b.kind, b.itemId);
    const ca = ma ? getShapeCellCount(ma.baseShape) : 1;
    const cb = mb ? getShapeCellCount(mb.baseShape) : 1;
    if (cb !== ca) return cb - ca;
    const ba = ma ? ma.baseShape.length * (ma.baseShape[0]?.length ?? 1) : 1;
    const bb = mb ? mb.baseShape.length * (mb.baseShape[0]?.length ?? 1) : 1;
    if (bb !== ba) return bb - ba;
    const ra = ma ? rarityWeight[ma.rarity] : 0;
    const rb = mb ? rarityWeight[mb.rarity] : 0;
    if (rb !== ra) return rb - ra;
    return (ma?.name ?? '').localeCompare(mb?.name ?? '');
  });

  const packed: CargoGridItem[] = [];
  for (const item of consolidated) {
    const fit = findFirstFit(packed, cols, rows, item.kind, item.itemId, true);
    if (!fit) return null;
    packed.push({
      ...item,
      col: fit.col,
      row: fit.row,
      rotation: fit.rotation,
    });
  }
  return packed;
}

export function autoPackCargoGrid(profile: PlayerProfile): boolean {
  const hull = HULLS[profile.hullId];
  const packed = packItemsIntoGrid(profile.cargoGrid, hull.cargoCols, hull.cargoRows);
  if (!packed) return false;
  profile.cargoGrid = packed;
  syncDerivedCargoCounts(profile);
  return true;
}

export function canFitAllItemsInHull(
  profile: PlayerProfile,
  targetHullId: HullId,
  extraPartsToStow: string[] = []
): { ok: boolean; reason?: 'mass' | 'grid' } {
  const targetHull = HULLS[targetHullId];
  const candidateItems: CargoGridItem[] = profile.cargoGrid.map((it) => ({ ...it }));
  for (const pid of extraPartsToStow) {
    if (!PARTS[pid]) continue;
    candidateItems.push({
      uid: nextCargoUid(),
      kind: 'part',
      itemId: pid,
      col: 0,
      row: 0,
      rotation: 0,
      qty: 1,
    });
  }
  const mass = getCargoMass(candidateItems);
  if (mass > targetHull.maxMass + 1e-6) {
    return { ok: false, reason: 'mass' };
  }
  const packed = packItemsIntoGrid(candidateItems, targetHull.cargoCols, targetHull.cargoRows);
  if (!packed) {
    return { ok: false, reason: 'grid' };
  }
  return { ok: true };
}

export function repackCargoForHull(profile: PlayerProfile, targetHullId: HullId): boolean {
  const targetHull = HULLS[targetHullId];
  const packed = packItemsIntoGrid(profile.cargoGrid, targetHull.cargoCols, targetHull.cargoRows);
  if (!packed) return false;
  profile.cargoGrid = packed;
  syncDerivedCargoCounts(profile);
  return true;
}

export function getCargoPartCount(profile: PlayerProfile, partId: string): number {
  let count = 0;
  for (const item of profile.cargoGrid) {
    if (item.kind === 'part' && item.itemId === partId) {
      count += item.qty;
    }
  }
  return count;
}

export function ensureEquipmentBays(profile: PlayerProfile): Record<string, CargoGridItem[]> {
  const hull = HULLS[profile.hullId] ?? HULLS.scout;
  if (!profile.equippedBays) profile.equippedBays = {};
  for (const bay of hull.equipmentBays) {
    if (!Array.isArray(profile.equippedBays[bay.id])) {
      profile.equippedBays[bay.id] = [];
    }
  }
  return profile.equippedBays;
}

export function hydrateEquipmentBays(profile: PlayerProfile): void {
  const hull = HULLS[profile.hullId] ?? HULLS.scout;
  if (!profile.equipped.drone) profile.equipped.drone = [];

  const hasValidBays =
    profile.equippedBays &&
    typeof profile.equippedBays === 'object' &&
    hull.equipmentBays.some((b) => Array.isArray(profile.equippedBays![b.id]));

  if (hasValidBays) {
    const cleanBays: Record<string, CargoGridItem[]> = {};
    const overflow: string[] = [];
    for (const bay of hull.equipmentBays) {
      cleanBays[bay.id] = [];
    }
    for (const bay of hull.equipmentBays) {
      const rawList = profile.equippedBays?.[bay.id] ?? [];
      for (const raw of rawList) {
        if (!raw || raw.kind !== 'part') continue;
        const p = PARTS[raw.itemId];
        if (!p || p.slot !== bay.slot) continue;
        const rot = ([0, 1, 2, 3].includes(raw.rotation) ? raw.rotation : 0) as 0 | 1 | 2 | 3;
        const col = Number.isFinite(raw.col) ? Math.floor(raw.col) : 0;
        const row = Number.isFinite(raw.row) ? Math.floor(raw.row) : 0;
        if (canPlaceItemAt(cleanBays[bay.id], bay.cols, bay.rows, 'part', p.id, col, row, rot)) {
          cleanBays[bay.id].push({
            uid: raw.uid || nextCargoUid(),
            kind: 'part',
            itemId: p.id,
            col,
            row,
            rotation: rot,
            qty: 1,
          });
        } else {
          const fit = findFirstFit(cleanBays[bay.id], bay.cols, bay.rows, 'part', p.id, true);
          if (fit) {
            cleanBays[bay.id].push({
              uid: raw.uid || nextCargoUid(),
              kind: 'part',
              itemId: p.id,
              col: fit.col,
              row: fit.row,
              rotation: fit.rotation,
              qty: 1,
            });
          } else {
            overflow.push(p.id);
          }
        }
      }
    }
    profile.equippedBays = cleanBays;
    for (const pid of overflow) {
      addToCargoGrid(profile, 'part', pid, 1);
    }
    syncEquippedFromBays(profile);
    syncDerivedCargoCounts(profile);
    return;
  }

  // Migrate from legacy flat profile.equipped lists
  const nextBays: Record<string, CargoGridItem[]> = {};
  for (const bay of hull.equipmentBays) {
    nextBays[bay.id] = [];
  }
  const slotTypes: SlotType[] = ['weapon', 'shield', 'armor', 'engine', 'supp', 'drone'];
  const overflow: string[] = [];
  for (const slot of slotTypes) {
    const list = profile.equipped[slot] ?? [];
    const matchingBays = hull.equipmentBays.filter((b) => b.slot === slot);
    for (const pid of list) {
      const p = PARTS[pid];
      if (!p) continue;
      let placed = false;
      for (const bay of matchingBays) {
        const fit = findFirstFit(nextBays[bay.id], bay.cols, bay.rows, 'part', pid, true);
        if (fit) {
          nextBays[bay.id].push({
            uid: nextCargoUid(),
            kind: 'part',
            itemId: pid,
            col: fit.col,
            row: fit.row,
            rotation: fit.rotation,
            qty: 1,
          });
          placed = true;
          break;
        }
      }
      if (!placed) overflow.push(pid);
    }
  }
  profile.equippedBays = nextBays;
  for (const pid of overflow) {
    addToCargoGrid(profile, 'part', pid, 1);
  }
  syncEquippedFromBays(profile);
  syncDerivedCargoCounts(profile);
}

export function findSingleBlockingItemInBay(
  bayItems: CargoGridItem[],
  cols: number,
  rows: number,
  partId: string,
  targetCol: number,
  targetRow: number,
  rot: 0 | 1 | 2 | 3,
  ignoreUid?: string
): CargoGridItem | null {
  const occ = buildOccupancyGrid(bayItems, cols, rows, ignoreUid);
  const shape = getItemShape('part', partId, rot);
  const blockerUids = new Set<string>();
  for (const { dc, dr } of getShapeCells(shape)) {
    const c = targetCol + dc;
    const r = targetRow + dr;
    if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
    const uid = occ[r][c];
    if (uid) blockerUids.add(uid);
  }
  if (blockerUids.size !== 1) return null;
  const blockerUid = Array.from(blockerUids)[0];
  return bayItems.find((it) => it.uid === blockerUid) ?? null;
}

export function placePartInEquipmentBay(
  profile: PlayerProfile,
  source: { zone: 'cargo' | string; uid: string },
  targetBayId: string,
  targetCol: number,
  targetRow: number,
  targetRot: 0 | 1 | 2 | 3
): { ok: boolean; swapped?: boolean; reason?: string } {
  const hull = HULLS[profile.hullId];
  const bay = hull.equipmentBays.find((b) => b.id === targetBayId);
  if (!bay) return { ok: false, reason: 'Invalid bay.' };
  const bays = ensureEquipmentBays(profile);
  const bayItems = bays[bay.id];

  // Locate dragged item
  let dragged: CargoGridItem | undefined;
  if (source.zone === 'cargo') {
    dragged = profile.cargoGrid.find((it) => it.uid === source.uid);
  } else {
    dragged = bays[source.zone]?.find((it) => it.uid === source.uid);
  }
  if (!dragged) return { ok: false, reason: 'Item not found.' };
  if (dragged.kind !== 'part') return { ok: false, reason: 'Only ship equipment can be mounted in bays.' };
  const part = PARTS[dragged.itemId];
  if (!part) return { ok: false, reason: 'Unknown equipment.' };
  if (part.slot !== bay.slot) {
    return { ok: false, reason: `Requires ${part.slot.toUpperCase()} bay.` };
  }

  const ignoreUid = source.zone === targetBayId ? dragged.uid : undefined;

  if (canPlaceItemAt(bayItems, bay.cols, bay.rows, 'part', part.id, targetCol, targetRow, targetRot, ignoreUid)) {
    if (source.zone === 'cargo') {
      const idx = profile.cargoGrid.findIndex((it) => it.uid === dragged!.uid);
      if (idx >= 0) profile.cargoGrid.splice(idx, 1);
      bayItems.push({
        uid: dragged.uid,
        kind: 'part',
        itemId: part.id,
        col: targetCol,
        row: targetRow,
        rotation: targetRot,
        qty: 1,
      });
    } else if (source.zone === targetBayId) {
      dragged.col = targetCol;
      dragged.row = targetRow;
      dragged.rotation = targetRot;
    } else {
      const srcList = bays[source.zone];
      const idx = srcList.findIndex((it) => it.uid === dragged!.uid);
      if (idx >= 0) srcList.splice(idx, 1);
      bayItems.push({
        uid: dragged.uid,
        kind: 'part',
        itemId: part.id,
        col: targetCol,
        row: targetRow,
        rotation: targetRot,
        qty: 1,
      });
    }
    syncEquippedFromBays(profile);
    syncDerivedCargoCounts(profile);
    return { ok: true };
  }

  // Try 1-for-1 swap if dragging from Cargo Hold onto a single blocking item
  if (source.zone === 'cargo') {
    const blocker = findSingleBlockingItemInBay(bayItems, bay.cols, bay.rows, part.id, targetCol, targetRow, targetRot);
    if (blocker) {
      const blockerPart = PARTS[blocker.itemId];
      if (!blockerPart) return { ok: false, reason: 'Bay slot occupied.' };
      // Check if blocker fits back into cargo (after removing dragged item)
      const simCargo = profile.cargoGrid.filter((it) => it.uid !== dragged!.uid);
      const newMass = getCargoMass(simCargo) + blockerPart.mass;
      if (newMass > hull.maxMass + 1e-6) {
        return { ok: false, reason: 'Cargo hold too heavy to swap out existing module!' };
      }
      // Prefer placing blocker at dragged's vacated position, else first fit
      const canVacated = canPlaceItemAt(
        simCargo,
        hull.cargoCols,
        hull.cargoRows,
        'part',
        blockerPart.id,
        dragged.col,
        dragged.row,
        blocker.rotation
      );
      const fitCargo = canVacated
        ? { col: dragged.col, row: dragged.row, rotation: blocker.rotation }
        : findFirstFit(simCargo, hull.cargoCols, hull.cargoRows, 'part', blockerPart.id, true);
      if (!fitCargo) {
        return { ok: false, reason: 'No grid space in Cargo Hold to swap out existing module!' };
      }

      // Perform swap
      profile.cargoGrid = simCargo;
      const bIdx = bayItems.findIndex((it) => it.uid === blocker.uid);
      if (bIdx >= 0) bayItems.splice(bIdx, 1);
      bayItems.push({
        uid: dragged.uid,
        kind: 'part',
        itemId: part.id,
        col: targetCol,
        row: targetRow,
        rotation: targetRot,
        qty: 1,
      });
      profile.cargoGrid.push({
        uid: blocker.uid,
        kind: 'part',
        itemId: blockerPart.id,
        col: fitCargo.col,
        row: fitCargo.row,
        rotation: fitCargo.rotation,
        qty: 1,
      });
      syncEquippedFromBays(profile);
      syncDerivedCargoCounts(profile);
      return { ok: true, swapped: true };
    }
  }

  return { ok: false, reason: 'Bay cells occupied or out of bounds.' };
}

export function unequipBayItemToCargo(
  profile: PlayerProfile,
  bayId: string,
  itemUid: string,
  targetCol?: number,
  targetRow?: number,
  targetRot?: 0 | 1 | 2 | 3
): { ok: boolean; reason?: string } {
  const hull = HULLS[profile.hullId];
  const bays = ensureEquipmentBays(profile);
  const bayItems = bays[bayId];
  if (!bayItems) return { ok: false, reason: 'Bay not found.' };
  const idx = bayItems.findIndex((it) => it.uid === itemUid);
  if (idx < 0) return { ok: false, reason: 'Item not found.' };
  const item = bayItems[idx];
  const part = PARTS[item.itemId];
  if (!part) return { ok: false, reason: 'Unknown part.' };

  const curMass = getCargoMass(profile.cargoGrid);
  if (curMass + part.mass > hull.maxMass + 1e-6) {
    return { ok: false, reason: 'Cargo Hold mass limit reached!' };
  }

  let placement: { col: number; row: number; rotation: 0 | 1 | 2 | 3 } | null = null;
  if (targetCol !== undefined && targetRow !== undefined) {
    const rot = targetRot ?? item.rotation;
    if (canPlaceItemAt(profile.cargoGrid, hull.cargoCols, hull.cargoRows, 'part', part.id, targetCol, targetRow, rot)) {
      placement = { col: targetCol, row: targetRow, rotation: rot };
    } else {
      return { ok: false, reason: 'Target Cargo Hold cells blocked.' };
    }
  } else {
    placement = findFirstFit(profile.cargoGrid, hull.cargoCols, hull.cargoRows, 'part', part.id, true);
    if (!placement) {
      return { ok: false, reason: 'No grid space in Cargo Hold!' };
    }
  }

  bayItems.splice(idx, 1);
  profile.cargoGrid.push({
    uid: item.uid,
    kind: 'part',
    itemId: part.id,
    col: placement.col,
    row: placement.row,
    rotation: placement.rotation,
    qty: 1,
  });
  syncEquippedFromBays(profile);
  syncDerivedCargoCounts(profile);
  return { ok: true };
}

export function rotateBayItem(profile: PlayerProfile, bayId: string, uid: string): boolean {
  const hull = HULLS[profile.hullId];
  const bay = hull.equipmentBays.find((b) => b.id === bayId);
  if (!bay) return false;
  const bays = ensureEquipmentBays(profile);
  const bayItems = bays[bay.id];
  const item = bayItems.find((it) => it.uid === uid);
  if (!item) return false;
  const meta = getItemMeta('part', item.itemId);
  if (!meta || getShapeCellCount(meta.baseShape) === 1) return false;
  const nextRot = ((item.rotation + 1) % 4) as 0 | 1 | 2 | 3;

  const nudges = [
    { dc: 0, dr: 0 },
    { dc: -1, dr: 0 },
    { dc: 0, dr: -1 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: -1, dr: -1 },
  ];
  for (const { dc, dr } of nudges) {
    const nc = item.col + dc;
    const nr = item.row + dr;
    if (canPlaceItemAt(bayItems, bay.cols, bay.rows, 'part', item.itemId, nc, nr, nextRot, uid)) {
      item.col = nc;
      item.row = nr;
      item.rotation = nextRot;
      return true;
    }
  }
  return false;
}

export function autoEquipPartFromCargo(
  profile: PlayerProfile,
  partId: string,
  slot: SlotType,
  cargoUid?: string
): { ok: boolean; swapped?: boolean; reason?: string } {
  const hull = HULLS[profile.hullId];
  const bays = ensureEquipmentBays(profile);
  const targetItem = cargoUid
    ? profile.cargoGrid.find((it) => it.uid === cargoUid && it.kind === 'part')
    : profile.cargoGrid.find((it) => it.kind === 'part' && it.itemId === partId);
  if (!targetItem) return { ok: false, reason: 'Part not in cargo.' };

  const matchingBays = hull.equipmentBays.filter((b) => b.slot === slot);
  for (const bay of matchingBays) {
    const fit = findFirstFit(bays[bay.id], bay.cols, bay.rows, 'part', targetItem.itemId, true);
    if (fit) {
      return placePartInEquipmentBay(
        profile,
        { zone: 'cargo', uid: targetItem.uid },
        bay.id,
        fit.col,
        fit.row,
        fit.rotation
      );
    }
  }

  // Fallback: swap with first existing item in first matching bay
  const fallbackBay = matchingBays[0];
  if (fallbackBay && bays[fallbackBay.id].length > 0) {
    const firstExisting = bays[fallbackBay.id][0];
    const oldPart = PARTS[firstExisting.itemId];
    if (oldPart) {
      const simCargo = profile.cargoGrid.filter((it) => it.uid !== targetItem.uid);
      const newMass = getCargoMass(simCargo) + oldPart.mass;
      if (newMass > hull.maxMass + 1e-6) {
        return { ok: false, reason: 'Hold too heavy to swap out existing module!' };
      }
      const res = placePartInEquipmentBay(
        profile,
        { zone: 'cargo', uid: targetItem.uid },
        fallbackBay.id,
        0,
        0,
        0
      );
      if (res.ok) return { ...res, swapped: true };
      // Try rotated
      const resRot = placePartInEquipmentBay(
        profile,
        { zone: 'cargo', uid: targetItem.uid },
        fallbackBay.id,
        0,
        0,
        1
      );
      if (resRot.ok) return { ...resRot, swapped: true };
    }
  }

  return { ok: false, reason: `No room in ${slot.toUpperCase()} bay!` };
}

export function repackEquipmentForHull(profile: PlayerProfile, targetHullId: HullId): void {
  const targetHull = HULLS[targetHullId];
  const allEquipped: string[] = [
    ...(profile.equipped.weapon ?? []),
    ...(profile.equipped.shield ?? []),
    ...(profile.equipped.armor ?? []),
    ...(profile.equipped.engine ?? []),
    ...(profile.equipped.supp ?? []),
    ...(profile.equipped.drone ?? []),
  ];
  const nextBays: Record<string, CargoGridItem[]> = {};
  for (const bay of targetHull.equipmentBays) {
    nextBays[bay.id] = [];
  }
  const overflow: string[] = [];
  for (const pid of allEquipped) {
    const p = PARTS[pid];
    if (!p) continue;
    const matching = targetHull.equipmentBays.filter((b) => b.slot === p.slot);
    let placed = false;
    for (const bay of matching) {
      const fit = findFirstFit(nextBays[bay.id], bay.cols, bay.rows, 'part', pid, true);
      if (fit) {
        nextBays[bay.id].push({
          uid: nextCargoUid(),
          kind: 'part',
          itemId: pid,
          col: fit.col,
          row: fit.row,
          rotation: fit.rotation,
          qty: 1,
        });
        placed = true;
        break;
      }
    }
    if (!placed) overflow.push(pid);
  }
  profile.equippedBays = nextBays;
  syncEquippedFromBays(profile);
  for (const pid of overflow) {
    profile.cargoGrid.push({
      uid: nextCargoUid(),
      kind: 'part',
      itemId: pid,
      col: 0,
      row: 0,
      rotation: 0,
      qty: 1,
    });
  }
}

export function hydrateProfileCargo(profile: PlayerProfile): void {
  const hull = HULLS[profile.hullId] ?? HULLS.scout;
  if (Array.isArray(profile.cargoGrid)) {
    // Validate existing grid items against current definitions & bounds
    const valid: CargoGridItem[] = [];
    for (const raw of profile.cargoGrid) {
      if (!raw || typeof raw !== 'object') continue;
      const meta = getItemMeta(raw.kind, raw.itemId);
      if (!meta || !Number.isFinite(raw.qty) || raw.qty <= 0) continue;
      const rot = ([0, 1, 2, 3].includes(raw.rotation) ? raw.rotation : 0) as 0 | 1 | 2 | 3;
      const col = Number.isFinite(raw.col) ? Math.floor(raw.col) : 0;
      const row = Number.isFinite(raw.row) ? Math.floor(raw.row) : 0;
      const qty = meta.maxStack > 1 ? Math.min(meta.maxStack, Math.floor(raw.qty)) : 1;
      if (canPlaceItemAt(valid, hull.cargoCols, hull.cargoRows, raw.kind, raw.itemId, col, row, rot)) {
        valid.push({
          uid: raw.uid || nextCargoUid(),
          kind: raw.kind,
          itemId: raw.itemId,
          col,
          row,
          rotation: rot,
          qty,
        });
      } else {
        const fit = findFirstFit(valid, hull.cargoCols, hull.cargoRows, raw.kind, raw.itemId, true);
        if (fit) {
          valid.push({
            uid: raw.uid || nextCargoUid(),
            kind: raw.kind,
            itemId: raw.itemId,
            col: fit.col,
            row: fit.row,
            rotation: fit.rotation,
            qty,
          });
        }
      }
    }
    profile.cargoGrid = valid;
    hydrateEquipmentBays(profile);
    ensureFuelHold(profile);
    return;
  }

  // Legacy save migration: convert cargo map + unequipped ownedParts into cargoGrid
  profile.cargoGrid = [];
  const legacyCargo = profile.cargo ?? {};
  for (const [cid, qty] of Object.entries(legacyCargo)) {
    if (typeof qty === 'number' && qty > 0 && COMMODITIES[cid as CommodityId]) {
      // Force-place up to grid capacity without mass-blocking legacy saves
      let rem = Math.floor(qty);
      const meta = getItemMeta('commodity', cid);
      if (!meta) continue;
      while (rem > 0) {
        const fit = findFirstFit(profile.cargoGrid, hull.cargoCols, hull.cargoRows, 'commodity', cid, true);
        if (!fit) break;
        const take = meta.maxStack > 1 ? Math.min(rem, meta.maxStack) : 1;
        profile.cargoGrid.push({
          uid: nextCargoUid(),
          kind: 'commodity',
          itemId: cid,
          col: fit.col,
          row: fit.row,
          rotation: fit.rotation,
          qty: take,
        });
        rem -= take;
      }
    }
  }

  // Compute unequipped ownedParts
  const eqCounts = new Map<string, number>();
  for (const list of Object.values(profile.equipped ?? {})) {
    for (const pid of list) {
      eqCounts.set(pid, (eqCounts.get(pid) ?? 0) + 1);
    }
  }
  for (const pid of profile.ownedParts ?? []) {
    const eq = eqCounts.get(pid) ?? 0;
    if (eq > 0) {
      eqCounts.set(pid, eq - 1);
      continue;
    }
    if (!PARTS[pid]) continue;
    const fit = findFirstFit(profile.cargoGrid, hull.cargoCols, hull.cargoRows, 'part', pid, true);
    if (fit) {
      profile.cargoGrid.push({
        uid: nextCargoUid(),
        kind: 'part',
        itemId: pid,
        col: fit.col,
        row: fit.row,
        rotation: fit.rotation,
        qty: 1,
      });
    }
  }

  hydrateEquipmentBays(profile);
  ensureFuelHold(profile);
}
