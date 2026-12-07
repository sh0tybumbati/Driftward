import {
  RARITY_META,
  autoEquipPartFromCargo,
  autoPackCargoGrid,
  buildOccupancyGrid,
  canPlaceItemAt,
  ensureEquipmentBays,
  findSingleBlockingItemInBay,
  formatShapeLabel,
  getCargoGridCellsUsed,
  getCargoMass,
  getItemMeta,
  getItemShape,
  getShapeBounds,
  getShapeCellCount,
  getShapeCells,
  moveCargoItem,
  placePartInEquipmentBay,
  rotateBayItem,
  rotateCargoItem,
  unequipBayItemToCargo,
} from '../cargoGrid';
import { CREW_ROSTER, HULLS, PARTS, computeShipStats } from '../data';
import { CargoGridItem, EquipmentBayDef, PlayerProfile, SlotType } from '../types';
import { bindFuelHoldEvents, renderFuelHoldHtml } from './fuelHoldUI';
import {
  getItemIconDataUrl,
  renderCrewIconHtml,
  renderItemIconHtml,
  renderMiniShapeHtml,
} from './icons';
import { drawShipPreview } from './shipPreview';

export interface ShipChassisUICallbacks {
  onClickSfx: () => void;
  onChanged: () => void;
  onRecycleItem: (uid: string) => void;
  onJettisonItem: (uid: string, qty: number) => void;
  onUseFuelHoldCell: () => void;
  onToggleAutoRefuel: () => void;
  onStoreFuelInHold: (uid?: string) => void;
  onUnloadFuelFromHold: () => void;
}

export interface ShipChassisUIState {
  selectedZone: 'cargo' | string | null;
  selectedUid: string | null;
  statusMsg: string;
}

const LOGICAL_W = 700;
const LOGICAL_H = 470;
const CELL_SIZE = 26;
const HEADER_H = 18;

const SLOT_THEME: Record<SlotType, { short: string; color: string; bg: string }> = {
  weapon: { short: 'WPN', color: '#f43f5e', bg: 'rgba(136, 19, 55, 0.34)' },
  shield: { short: 'SHD', color: '#38bdf8', bg: 'rgba(12, 74, 110, 0.34)' },
  armor: { short: 'ARM', color: '#94a3b8', bg: 'rgba(51, 65, 85, 0.38)' },
  engine: { short: 'ENG', color: '#f59e0b', bg: 'rgba(120, 53, 15, 0.36)' },
  supp: { short: 'AUX', color: '#2dd4bf', bg: 'rgba(17, 94, 89, 0.34)' },
  drone: { short: 'DRN', color: '#a78bfa', bg: 'rgba(76, 29, 149, 0.36)' },
};

export function formatPartStatChips(partId: string): string {
  const p = PARTS[partId];
  if (!p) return '';
  const chips: string[] = [];
  if (p.stats.damage) chips.push(`DMG ${p.stats.damage}${p.stats.spreadCount && p.stats.spreadCount > 1 ? `×${p.stats.spreadCount}` : ''}`);
  if (p.stats.fireRate) chips.push(`ROF ${p.stats.fireRate}/s`);
  if (p.stats.shieldMax) chips.push(`+${p.stats.shieldMax} SHD`);
  if (p.stats.shieldRegen) chips.push(`+${p.stats.shieldRegen}/s REGEN`);
  if (p.stats.hullBonus) chips.push(`+${p.stats.hullBonus} HULL`);
  if (p.stats.damageReduction) chips.push(`-${Math.round(p.stats.damageReduction * 100)}% DMG`);
  if (p.stats.speedBonus) chips.push(`+${p.stats.speedBonus} SPD`);
  if (p.stats.accelBonus) chips.push(`+${p.stats.accelBonus} ACC`);
  if (p.stats.droneDamage) chips.push(`DRN DMG ${p.stats.droneDamage}`);
  if (p.stats.droneHealRate) chips.push(`+${p.stats.droneHealRate}/s REPAIR`);
  if (p.stats.tractorRange) chips.push(`TRACTOR ${p.stats.tractorRange}m`);
  return chips.join(' • ');
}

function renderPlacedItemsHtml(
  items: CargoGridItem[],
  zoneId: string,
  selectedZone: string | null,
  selectedUid: string | null
): string {
  return items
    .map((item) => {
      const meta = getItemMeta(item.kind, item.itemId);
      if (!meta) return '';
      const rmeta = RARITY_META[meta.rarity];
      const shape = getItemShape(item.kind, item.itemId, item.rotation);
      const bounds = getShapeBounds(shape);
      const isSelected = selectedZone === zoneId && item.uid === selectedUid;
      const cells = getShapeCells(shape);
      const shapeSet = new Set(cells.map(({ dc, dr }) => `${dc},${dr}`));

      const subCellsHtml = cells
        .map(({ dc, dr }) => {
          const bTop = !shapeSet.has(`${dc},${dr - 1}`);
          const bBottom = !shapeSet.has(`${dc},${dr + 1}`);
          const bLeft = !shapeSet.has(`${dc - 1},${dr}`);
          const bRight = !shapeSet.has(`${dc + 1},${dr}`);
          const borderColor = isSelected ? '#fde047' : rmeta.border;
          const borderStyle = [
            bTop ? `border-top:2px solid ${borderColor};` : 'border-top:1px dashed rgba(255,255,255,0.08);',
            bBottom ? `border-bottom:2px solid ${borderColor};` : 'border-bottom:1px dashed rgba(255,255,255,0.08);',
            bLeft ? `border-left:2px solid ${borderColor};` : 'border-left:1px dashed rgba(255,255,255,0.08);',
            bRight ? `border-right:2px solid ${borderColor};` : 'border-right:1px dashed rgba(255,255,255,0.08);',
          ].join('');

          return `
            <div class="cargo-poly-cell chassis-poly-cell ${isSelected ? 'selected' : ''}"
                 data-zone="${zoneId}"
                 data-uid="${item.uid}"
                 data-dc="${dc}"
                 data-dr="${dr}"
                 style="
                   left:${dc * CELL_SIZE}px;
                   top:${dr * CELL_SIZE}px;
                   width:${CELL_SIZE}px;
                   height:${CELL_SIZE}px;
                   background:${rmeta.bg};
                   ${borderStyle}
                 ">
            </div>
          `;
        })
        .join('');

      const isRect = cells.length === bounds.cols * bounds.rows;
      const bw = bounds.cols * CELL_SIZE;
      const bh = bounds.rows * CELL_SIZE;
      const iconW = isRect ? Math.round(bw * 0.78) : Math.round(bw * 0.84);
      const iconH = isRect ? Math.round(bh * 0.78) : Math.round(bh * 0.84);
      const avgDc = isRect ? bounds.cols / 2 : cells.reduce((s, p) => s + p.dc + 0.5, 0) / Math.max(1, cells.length);
      const avgDr = isRect ? bounds.rows / 2 : cells.reduce((s, p) => s + p.dr + 0.5, 0) / Math.max(1, cells.length);
      const iconX = Math.max(0, Math.min(bw - iconW, Math.round(avgDc * CELL_SIZE - iconW / 2)));
      const iconY = Math.max(0, Math.min(bh - iconH, Math.round(avgDr * CELL_SIZE - iconH / 2)));
      const iconUrl = getItemIconDataUrl(item.kind, item.itemId, item.rotation);

      const clipRects = cells
        .map(({ dc, dr }) => `<rect x="${dc * CELL_SIZE + 1}" y="${dr * CELL_SIZE + 1}" width="${CELL_SIZE - 2}" height="${CELL_SIZE - 2}" />`)
        .join('');
      const clipId = `cclip_${zoneId}_${item.uid}`.replace(/[^a-zA-Z0-9_-]/g, '_');

      const badgeCell = cells[cells.length - 1] ?? { dc: 0, dr: 0 };
      const stackHtml =
        meta.maxStack > 1 || item.qty > 1
          ? `<span class="cargo-stack-badge" style="left:${(badgeCell.dc + 1) * CELL_SIZE - 2}px; top:${(badgeCell.dr + 1) * CELL_SIZE - 2}px; font-size:9px; padding:0 3px;">x${item.qty}</span>`
          : '';

      const partTagHtml =
        item.kind === 'part' && zoneId === 'cargo'
          ? `<span class="cargo-part-badge" style="left:${(cells[0]?.dc ?? 0) * CELL_SIZE + 2}px; top:${(cells[0]?.dr ?? 0) * CELL_SIZE + 2}px; color:${rmeta.text};">${SLOT_THEME[meta.slot ?? 'supp'].short}</span>`
          : '';

      return `
        <div class="cargo-item-wrap chassis-item-wrap"
             data-zone="${zoneId}"
             data-uid="${item.uid}"
             style="
               left:${item.col * CELL_SIZE}px;
               top:${item.row * CELL_SIZE}px;
               width:${bw}px;
               height:${bh}px;
             ">
          ${subCellsHtml}
          <svg width="${bw}" height="${bh}" viewBox="0 0 ${bw} ${bh}"
               style="position:absolute; inset:0; pointer-events:none; z-index:4; image-rendering:pixelated;">
            <defs>
              <clipPath id="${clipId}">${clipRects}</clipPath>
            </defs>
            <image href="${iconUrl}"
                   x="${iconX}" y="${iconY}"
                   width="${iconW}" height="${iconH}"
                   preserveAspectRatio="xMidYMid meet"
                   clip-path="url(#${clipId})"
                   style="image-rendering:pixelated;" />
          </svg>
          ${partTagHtml}
          ${stackHtml}
        </div>
      `;
    })
    .join('');
}

export function renderShipChassisPanel(
  container: HTMLElement,
  profile: PlayerProfile,
  uiState: ShipChassisUIState,
  cb: ShipChassisUICallbacks
): () => void {
  const hull = HULLS[profile.hullId];
  const stats = computeShipStats(profile);
  const bays = ensureEquipmentBays(profile);
  const cargoItems = profile.cargoGrid ?? [];

  const cellsUsed = getCargoGridCellsUsed(cargoItems);
  const cellsCap = hull.cargoCap;
  const gridPct = Math.min(100, Math.round((cellsUsed / Math.max(1, cellsCap)) * 100));

  const massUsed = getCargoMass(cargoItems);
  const maxMass = hull.maxMass;
  const massPct = Math.min(100, Math.round((massUsed / Math.max(1, maxMass)) * 100));

  const gridBarColor = gridPct >= 95 ? '#f43f5e' : gridPct >= 75 ? '#fbbf24' : '#38bdf8';
  const massBarColor = massPct >= 95 ? '#f43f5e' : massPct >= 75 ? '#fbbf24' : '#4ade80';

  const findItemInZone = (zone: string | null, uid: string | null): CargoGridItem | null => {
    if (!zone || !uid) return null;
    if (zone === 'cargo') return cargoItems.find((it) => it.uid === uid) ?? null;
    return bays[zone]?.find((it) => it.uid === uid) ?? null;
  };

  let selectedItem = findItemInZone(uiState.selectedZone, uiState.selectedUid);
  if (!selectedItem) {
    if (cargoItems.length > 0) {
      uiState.selectedZone = 'cargo';
      uiState.selectedUid = cargoItems[0].uid;
      selectedItem = cargoItems[0];
    } else {
      const firstBay = hull.equipmentBays.find((b) => (bays[b.id]?.length ?? 0) > 0);
      if (firstBay) {
        uiState.selectedZone = firstBay.id;
        uiState.selectedUid = bays[firstBay.id][0].uid;
        selectedItem = bays[firstBay.id][0];
      } else {
        uiState.selectedZone = null;
        uiState.selectedUid = null;
      }
    }
  }

  // Build Cargo Hold box positioned centrally on the ship cutaway
  const cargoGridW = hull.cargoCols * CELL_SIZE;
  const cargoGridH = hull.cargoRows * CELL_SIZE;
  const cargoBoxW = cargoGridW + 6;
  const cargoBoxH = cargoGridH + 6;
  const cargoX = Math.round(335 - cargoBoxW / 2);
  const cargoY = Math.round(238 - cargoBoxH / 2);

  const cargoBgCells: string[] = [];
  for (let r = 0; r < hull.cargoRows; r++) {
    for (let c = 0; c < hull.cargoCols; c++) {
      cargoBgCells.push(
        `<div class="cargo-bg-cell" data-zone="cargo" data-col="${c}" data-row="${r}" style="width:${CELL_SIZE}px; height:${CELL_SIZE}px;"></div>`
      );
    }
  }

  const cargoHtml = `
    <div class="chassis-bay-box chassis-cargo-box"
         data-zone="cargo"
         style="left:${cargoX}px; top:${cargoY}px; width:${cargoBoxW}px; height:${cargoBoxH}px;">
      <div class="chassis-bay-head" style="height:${HEADER_H - 2}px; border-color:#38bdf8; color:#38bdf8;">
        <span>CARGO HOLD</span>
        <span style="color:#94a3b8;">${hull.cargoCols}×${hull.cargoRows}</span>
      </div>
      <div class="chassis-grid-surface"
           id="zone-grid-cargo"
           data-zone="cargo"
           data-cols="${hull.cargoCols}"
           data-rows="${hull.cargoRows}"
           style="
             width:${cargoGridW}px;
             height:${cargoGridH}px;
             grid-template-columns:repeat(${hull.cargoCols}, ${CELL_SIZE}px);
             grid-template-rows:repeat(${hull.cargoRows}, ${CELL_SIZE}px);
           ">
        ${cargoBgCells.join('')}
        ${renderPlacedItemsHtml(cargoItems, 'cargo', uiState.selectedZone, uiState.selectedUid)}
        <div class="cargo-ghost-layer" id="ghost-cargo"></div>
      </div>
    </div>
  `;

  // Build Equipment Bays overlaid on the ship chassis
  const baysHtml = hull.equipmentBays
    .map((bay) => {
      const theme = SLOT_THEME[bay.slot];
      const gridW = bay.cols * CELL_SIZE;
      const gridH = bay.rows * CELL_SIZE;
      const boxW = gridW + 6;
      const boxH = gridH + 6;
      const bayItems = bays[bay.id] ?? [];

      const bgCells: string[] = [];
      for (let r = 0; r < bay.rows; r++) {
        for (let c = 0; c < bay.cols; c++) {
          bgCells.push(
            `<div class="cargo-bg-cell chassis-eq-cell" data-zone="${bay.id}" data-col="${c}" data-row="${r}" style="width:${CELL_SIZE}px; height:${CELL_SIZE}px; background:${theme.bg};"></div>`
          );
        }
      }

      return `
        <div class="chassis-bay-box chassis-eq-box"
             data-zone="${bay.id}"
             data-slot="${bay.slot}"
             style="left:${bay.layoutX}px; top:${bay.layoutY}px; width:${boxW}px; height:${boxH}px; border-color:${theme.color};">
          <div class="chassis-bay-head" style="height:${HEADER_H - 2}px; border-color:${theme.color}; color:${theme.color};">
            <span>${bay.label}</span>
            <span style="opacity:0.85;">${bay.cols}×${bay.rows}</span>
          </div>
          <div class="chassis-grid-surface"
               id="zone-grid-${bay.id}"
               data-zone="${bay.id}"
               data-slot="${bay.slot}"
               data-cols="${bay.cols}"
               data-rows="${bay.rows}"
               style="
                 width:${gridW}px;
                 height:${gridH}px;
                 grid-template-columns:repeat(${bay.cols}, ${CELL_SIZE}px);
                 grid-template-rows:repeat(${bay.rows}, ${CELL_SIZE}px);
               ">
            ${bgCells.join('')}
            ${renderPlacedItemsHtml(bayItems, bay.id, uiState.selectedZone, uiState.selectedUid)}
            <div class="cargo-ghost-layer" id="ghost-${bay.id}"></div>
          </div>
        </div>
      `;
    })
    .join('');

  // Inspector panel
  let inspectorHtml = `
    <div class="cargo-inspector-empty">
      <div style="color:#5eead4; font-weight:700;">CHASSIS INSPECTOR</div>
      <div style="font-size:11px; color:#94a3b8; line-height:1.45;">
        Drag parts directly between the <strong>Cargo Hold</strong> and <strong>Equipment Bays</strong>.<br/>
        Press <strong>R</strong> or <strong>Right-Click</strong> to rotate.<br/>
        Hover any item or bay for full stats.
      </div>
    </div>
  `;

  if (selectedItem) {
    const meta = getItemMeta(selectedItem.kind, selectedItem.itemId);
    if (meta) {
      const rmeta = RARITY_META[meta.rarity];
      const totalMass = Math.round(meta.massPerUnit * selectedItem.qty * 10) / 10;
      const curShape = getItemShape(selectedItem.kind, selectedItem.itemId, selectedItem.rotation);
      const canRotate = getShapeCellCount(meta.baseShape) > 1;
      const isInCargo = uiState.selectedZone === 'cargo';
      const statLine = selectedItem.kind === 'part' ? formatPartStatChips(selectedItem.itemId) : '';
      const bayTag =
        selectedItem.kind === 'part' && meta.slot
          ? `<span class="tag cyan">${meta.slot.toUpperCase()} BAY T${meta.tier}</span>`
          : `<span class="tag">CARGO</span>`;

      inspectorHtml = `
        <div class="cargo-inspector-card" style="border-color:${rmeta.border}; padding:10px; gap:8px;">
          <div style="display:flex; gap:10px; align-items:center;">
            ${renderItemIconHtml(selectedItem.kind, selectedItem.itemId, 42, meta.rarity)}
            <div style="min-width:0; flex:1;">
              <div style="font-size:12px; font-weight:700; color:${rmeta.text};">${meta.name}</div>
              <div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center; margin-top:3px;">
                <span class="tag" style="font-size:9px; border-color:${rmeta.border}; color:${rmeta.text}; background:${rmeta.badgeBg};">${rmeta.label}</span>
                ${bayTag}
                ${meta.illegal ? `<span class="tag red">ILLEGAL</span>` : ''}
              </div>
            </div>
          </div>

          <div class="cargo-inspector-stats" style="padding:6px 8px; gap:4px 8px; font-size:10px;">
            <div><span style="color:#94a3b8;">SHAPE:</span> ${renderMiniShapeHtml(curShape, meta.rarity)} <strong>${formatShapeLabel(curShape)}</strong></div>
            <div><span style="color:#94a3b8;">MASS:</span> <strong>${totalMass} t</strong></div>
            <div><span style="color:#94a3b8;">LOC:</span> <strong style="color:#5eead4;">${isInCargo ? 'CARGO HOLD' : 'EQUIPPED'}</strong></div>
            <div><span style="color:#94a3b8;">VAL:</span> <strong style="color:#fbbf24;">~${meta.price * selectedItem.qty} CR</strong></div>
          </div>

          ${statLine ? `<div style="font-size:10px; color:#5eead4; font-weight:700;">${statLine}</div>` : ''}
          <div class="item-desc" style="font-size:10px;">${meta.description}</div>

          <div class="btn-row">
            ${canRotate ? `<button id="btn-chassis-rotate" class="pixel-btn" style="font-size:10px; padding:5px 9px;">ROTATE [R]</button>` : ''}
            ${
              isInCargo && selectedItem.kind === 'part' && meta.slot
                ? `<button id="btn-chassis-mount" class="pixel-btn primary" style="font-size:10px; padding:5px 9px;">MOUNT</button>`
                : ''
            }
            ${
              !isInCargo
                ? `<button id="btn-chassis-unequip" class="pixel-btn gold" style="font-size:10px; padding:5px 9px;">STOW TO HOLD</button>`
                : ''
            }
            ${
              isInCargo && meta.recyclableFuel
                ? `<button id="btn-chassis-recycle" class="pixel-btn primary" style="font-size:10px; padding:5px 9px;">+FUEL (${meta.recyclableFuel})</button>`
                : ''
            }
            ${
              isInCargo && selectedItem.kind === 'commodity' && selectedItem.itemId === 'fuel' && (profile.fuelHold ?? 0) < hull.fuelHoldCap
                ? `<button id="btn-chassis-to-fuel-hold" class="pixel-btn gold" style="font-size:10px; padding:5px 9px;">TO FUEL HOLD</button>`
                : ''
            }
            ${
              isInCargo
                ? `<button id="btn-chassis-jettison-one" class="pixel-btn danger" style="font-size:10px; padding:5px 9px;">${selectedItem.qty > 1 ? 'JETTISON 1' : 'JETTISON'}</button>`
                : ''
            }
            ${
              isInCargo && selectedItem.qty > 1
                ? `<button id="btn-chassis-jettison-all" class="pixel-btn danger" style="font-size:10px; padding:5px 9px;">DROP ALL (${selectedItem.qty})</button>`
                : ''
            }
          </div>
        </div>
      `;
    }
  }

  // Crew & Drone badges
  const crewIconsHtml =
    profile.crew.length === 0
      ? '<span style="font-size:10px; color:#64748b;">None hired</span>'
      : profile.crew
          .map((cid) => {
            const member = CREW_ROSTER.find((c) => c.id === cid);
            if (!member) return '';
            return `
              <div style="display:flex; align-items:center; gap:5px; padding:2px 5px; background:#0b1224; border:1px solid #2b4166;" title="${member.name}: ${member.bonusText}">
                ${renderCrewIconHtml(member.id, member.name, 22)}
                <span style="font-size:9px; color:#e2e8f0;">${member.name.split(' ').slice(-1)[0]}</span>
              </div>
            `;
          })
          .join('');

  const droneListText =
    stats.equippedDrones.length > 0
      ? stats.equippedDrones.map((d) => d.toUpperCase()).join(', ') + ' [F]'
      : 'NONE';

  const dps = Math.round((stats.weaponDamage * stats.projectileCount * 1000) / stats.fireDelayMs);

  container.innerHTML = `
    <div class="chassis-unified-layout">
      <div class="chassis-left-col">
        <div class="cargo-limits-bar" style="padding:7px 10px; gap:10px;">
          <div class="cargo-limit-meter">
            <div class="cargo-limit-head" style="font-size:10px;">
              <span>HOLD SPACE (${hull.cargoCols}×${hull.cargoRows})</span>
              <strong style="color:${gridBarColor};">${cellsUsed}/${cellsCap}</strong>
            </div>
            <div class="cargo-meter-track" style="height:8px;">
              <div class="cargo-meter-fill" style="width:${gridPct}%; background:${gridBarColor};"></div>
            </div>
          </div>

          <div class="cargo-limit-meter">
            <div class="cargo-limit-head" style="font-size:10px;">
              <span>CARGO MASS</span>
              <strong style="color:${massBarColor};">${massUsed}/${maxMass}t</strong>
            </div>
            <div class="cargo-meter-track" style="height:8px;">
              <div class="cargo-meter-fill" style="width:${massPct}%; background:${massBarColor};"></div>
            </div>
          </div>

          <div style="display:flex; gap:6px; align-items:center;">
            <button id="btn-chassis-autopack" class="pixel-btn primary" style="font-size:10px; padding:6px 10px;" ${cargoItems.length === 0 ? 'disabled' : ''}>AUTO-PACK</button>
          </div>
        </div>

        <div class="cargo-rarity-legend" style="padding:2px 4px;">
          <span class="rarity-chip" style="border-color:${RARITY_META.common.border}; color:${RARITY_META.common.text};">COMMON</span>
          <span class="rarity-chip" style="border-color:${RARITY_META.uncommon.border}; color:${RARITY_META.uncommon.text};">UNCOMMON</span>
          <span class="rarity-chip" style="border-color:${RARITY_META.rare.border}; color:${RARITY_META.rare.text};">RARE</span>
          <span class="rarity-chip" style="border-color:${RARITY_META.epic.border}; color:${RARITY_META.epic.text};">EPIC</span>
          <span id="chassis-status-msg" style="margin-left:auto; font-size:10px; color:#fbbf24;">${uiState.statusMsg || 'Drag parts between Hold & Bays • [R] / R-Click to rotate'}</span>
        </div>

        <div class="chassis-viewport" id="chassis-viewport">
          <div class="chassis-stage" id="chassis-stage" style="width:${LOGICAL_W}px; height:${LOGICAL_H}px;">
            <canvas id="chassis-preview-canvas" width="${LOGICAL_W}" height="${LOGICAL_H}"></canvas>
            ${baysHtml}
            ${cargoHtml}
          </div>
        </div>
      </div>

      <div class="chassis-right-col">
        ${inspectorHtml}
        ${renderFuelHoldHtml(profile, true)}
        <div class="preview-box" style="padding:10px; gap:8px; align-items:stretch;">
          <div style="font-size:11px; color:#2dd4bf; font-weight:700; display:flex; justify-content:space-between;">
            <span>LIVE TELEMETRY</span>
            <span style="color:#94a3b8;">${hull.name.toUpperCase()}</span>
          </div>
          <div class="stat-list" style="font-size:10px; gap:3px 8px;">
            <span>Hull Integrity</span><strong style="color:#4ade80">${Math.round(profile.hullHp)} / ${stats.maxHull}</strong>
            <span>Shield Cap</span><strong style="color:#38bdf8">${stats.maxShield} (+${stats.shieldRegen.toFixed(0)}/s)</strong>
            <span>Armor Mitig.</span><strong>${Math.round(stats.damageReduction * 100)}%</strong>
            <span>Top Speed</span><strong style="color:#fbbf24">${stats.maxSpeed} u/s</strong>
            <span>Weapon DPS</span><strong style="color:#f43f5e">${dps}</strong>
            <span>Drone Bay</span><strong style="color:#c4b5fd">${droneListText}</strong>
            <span>Dampener</span><strong>${stats.hasDampener ? (profile.dampenerActive ? 'ACTIVE [Z]' : 'OFF') : 'NONE'}</strong>
            <span>Mining / Radar</span><strong>${stats.hasMiningLaser ? 'LASER' : '—'} / ${stats.scannerRange}m</strong>
            <span>Tractor Beam</span><strong style="color:${stats.tractorRange > 150 ? '#5eead4' : '#94a3b8'}">${stats.tractorRange > 150 ? `${stats.tractorRange}m` : 'BASE (150m)'}</strong>
            <span>Cloak / Hyper</span><strong>${stats.hasCloak ? '[Q]' : '—'} / ${stats.hasHyperdrive ? '[H]' : '—'}</strong>
            <span>Warp Drive</span><strong style="color:${stats.hasWarpDrive ? '#5eead4' : '#94a3b8'}">${stats.hasWarpDrive ? 'FITTED [N]' : 'NONE'}</strong>
          </div>
          <div style="border-top:1px solid #26395c; padding-top:6px;">
            <div style="font-size:9px; color:#5eead4; margin-bottom:4px; font-weight:700;">ACTIVE CREW</div>
            <div style="display:flex; flex-wrap:wrap; gap:4px;">${crewIconsHtml}</div>
          </div>
        </div>
      </div>
    </div>
    <div id="chassis-hover-tooltip" class="chassis-tooltip hidden"></div>
    <div id="chassis-drag-float" class="chassis-drag-float hidden"></div>
  `;

  // Draw the ship chassis cutaway canvas
  const previewCanvas = container.querySelector('#chassis-preview-canvas') as HTMLCanvasElement | null;
  if (previewCanvas) {
    drawShipPreview(previewCanvas, profile, { cellSize: CELL_SIZE, headerHeight: HEADER_H });
  }

  // Responsive scale so 700x470 stage never clips horizontally on smaller viewports
  const viewportEl = container.querySelector('#chassis-viewport') as HTMLElement | null;
  const stageEl = container.querySelector('#chassis-stage') as HTMLElement | null;
  const updateStageScale = () => {
    if (!viewportEl || !stageEl) return;
    const availW = viewportEl.clientWidth;
    if (availW <= 0) return;
    const scale = Math.min(1, availW / LOGICAL_W);
    stageEl.style.transform = `scale(${scale})`;
    stageEl.style.transformOrigin = 'top left';
    viewportEl.style.height = `${Math.round(LOGICAL_H * scale)}px`;
  };
  updateStageScale();
  const resizeObs = typeof ResizeObserver !== 'undefined' && viewportEl
    ? new ResizeObserver(() => updateStageScale())
    : null;
  if (resizeObs && viewportEl) resizeObs.observe(viewportEl);
  window.addEventListener('resize', updateStageScale);

  // Wire Inspector buttons
  container.querySelector('#btn-chassis-autopack')?.addEventListener('click', () => {
    cb.onClickSfx();
    const ok = autoPackCargoGrid(profile);
    uiState.statusMsg = ok ? 'Cargo hold auto-packed!' : 'Unable to optimize further.';
    cb.onChanged();
  });

  container.querySelector('#btn-chassis-rotate')?.addEventListener('click', () => {
    if (!selectedItem || !uiState.selectedZone) return;
    cb.onClickSfx();
    const ok =
      uiState.selectedZone === 'cargo'
        ? rotateCargoItem(profile, selectedItem.uid)
        : rotateBayItem(profile, uiState.selectedZone, selectedItem.uid);
    uiState.statusMsg = ok ? 'Rotated 90°.' : 'Blocked — move to open cells first.';
    cb.onChanged();
  });

  container.querySelector('#btn-chassis-mount')?.addEventListener('click', () => {
    if (!selectedItem || selectedItem.kind !== 'part' || uiState.selectedZone !== 'cargo') return;
    const meta = getItemMeta('part', selectedItem.itemId);
    if (!meta?.slot) return;
    cb.onClickSfx();
    const res = autoEquipPartFromCargo(profile, selectedItem.itemId, meta.slot, selectedItem.uid);
    uiState.statusMsg = res.ok
      ? res.swapped
        ? `Swapped ${meta.name} into bay!`
        : `Mounted ${meta.name}!`
      : res.reason ?? 'Cannot mount part.';
    if (res.ok) {
      const targetBay = hull.equipmentBays.find((b) =>
        b.slot === meta.slot && (bays[b.id] ?? []).some((it) => it.uid === selectedItem!.uid)
      );
      if (targetBay) {
        uiState.selectedZone = targetBay.id;
        uiState.selectedUid = selectedItem.uid;
      }
    }
    cb.onChanged();
  });

  container.querySelector('#btn-chassis-unequip')?.addEventListener('click', () => {
    if (!selectedItem || !uiState.selectedZone || uiState.selectedZone === 'cargo') return;
    cb.onClickSfx();
    const res = unequipBayItemToCargo(profile, uiState.selectedZone, selectedItem.uid);
    uiState.statusMsg = res.ok ? 'Module stowed in Cargo Hold.' : res.reason ?? 'Hold full!';
    if (res.ok) {
      uiState.selectedZone = 'cargo';
    }
    cb.onChanged();
  });

  container.querySelector('#btn-chassis-recycle')?.addEventListener('click', () => {
    if (!selectedItem || uiState.selectedZone !== 'cargo') return;
    cb.onClickSfx();
    cb.onRecycleItem(selectedItem.uid);
  });

  container.querySelector('#btn-chassis-to-fuel-hold')?.addEventListener('click', () => {
    if (!selectedItem || uiState.selectedZone !== 'cargo') return;
    cb.onClickSfx();
    cb.onStoreFuelInHold(selectedItem.uid);
  });

  container.querySelector('#btn-chassis-jettison-one')?.addEventListener('click', () => {
    if (!selectedItem || uiState.selectedZone !== 'cargo') return;
    cb.onClickSfx();
    cb.onJettisonItem(selectedItem.uid, 1);
  });

  container.querySelector('#btn-chassis-jettison-all')?.addEventListener('click', () => {
    if (!selectedItem || uiState.selectedZone !== 'cargo') return;
    cb.onClickSfx();
    cb.onJettisonItem(selectedItem.uid, selectedItem.qty);
  });

  bindFuelHoldEvents(container, {
    onClickSfx: () => cb.onClickSfx(),
    onUseFuelHoldCell: () => cb.onUseFuelHoldCell(),
    onToggleAutoRefuel: () => cb.onToggleAutoRefuel(),
    onStoreFuelInHold: () => cb.onStoreFuelInHold(),
    onUnloadFuelFromHold: () => cb.onUnloadFuelFromHold(),
  });

  // Tooltip & Drag-and-Drop controller
  const tooltipEl = container.querySelector('#chassis-hover-tooltip') as HTMLElement | null;
  const dragFloatEl = container.querySelector('#chassis-drag-float') as HTMLElement | null;
  const statusMsgEl = container.querySelector('#chassis-status-msg') as HTMLElement | null;

  const showTooltip = (html: string, clientX: number, clientY: number) => {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = html;
    tooltipEl.classList.remove('hidden');
    const pad = 14;
    const tw = tooltipEl.offsetWidth || 230;
    const th = tooltipEl.offsetHeight || 110;
    const left = Math.min(window.innerWidth - tw - 8, Math.max(8, clientX + pad));
    const top = Math.min(window.innerHeight - th - 8, Math.max(8, clientY + pad));
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  };

  const hideTooltip = () => {
    tooltipEl?.classList.add('hidden');
  };

  let dragState: {
    sourceZone: string;
    item: CargoGridItem;
    grabDc: number;
    grabDr: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    active: boolean;
    rot: 0 | 1 | 2 | 3;
    hoverZone: string | null;
    hoverCol: number;
    hoverRow: number;
  } | null = null;

  const clearAllGhosts = () => {
    container.querySelectorAll('.cargo-ghost-layer').forEach((g) => {
      g.innerHTML = '';
    });
  };

  const highlightCompatibleBays = (activePartSlot: SlotType | null) => {
    container.querySelectorAll('.chassis-eq-box').forEach((box) => {
      const el = box as HTMLElement;
      const slot = el.dataset.slot as SlotType | undefined;
      el.classList.toggle('bay-compatible', Boolean(activePartSlot && slot === activePartSlot));
      el.classList.toggle('bay-incompatible', Boolean(activePartSlot && slot !== activePartSlot));
    });
    if (previewCanvas) {
      drawShipPreview(previewCanvas, profile, {
        cellSize: CELL_SIZE,
        headerHeight: 0,
        highlightSlot: activePartSlot,
      });
    }
  };

  const renderDragFloat = (clientX: number, clientY: number) => {
    if (!dragFloatEl || !dragState) return;
    const meta = getItemMeta(dragState.item.kind, dragState.item.itemId);
    if (!meta) return;
    const rmeta = RARITY_META[meta.rarity];
    const shape = getItemShape(dragState.item.kind, dragState.item.itemId, dragState.rot);
    const bounds = getShapeBounds(shape);
    const cells = getShapeCells(shape);
    const bw = bounds.cols * CELL_SIZE;
    const bh = bounds.rows * CELL_SIZE;
    const iconUrl = getItemIconDataUrl(dragState.item.kind, dragState.item.itemId, dragState.rot);
    const iconW = Math.round(bw * 0.8);
    const iconH = Math.round(bh * 0.8);

    dragFloatEl.innerHTML = `
      <div style="position:relative; width:${bw}px; height:${bh}px;">
        ${cells
          .map(
            ({ dc, dr }) => `
              <div style="position:absolute; left:${dc * CELL_SIZE}px; top:${dr * CELL_SIZE}px; width:${CELL_SIZE}px; height:${CELL_SIZE}px; background:${rmeta.bg}; border:2px solid ${rmeta.border};"></div>
            `
          )
          .join('')}
        <img src="${iconUrl}" alt="${meta.name}" style="position:absolute; left:50%; top:50%; width:${iconW}px; height:${iconH}px; transform:translate(-50%,-50%); image-rendering:pixelated; pointer-events:none;" />
      </div>
    `;
    dragFloatEl.classList.remove('hidden');
    dragFloatEl.style.left = `${clientX - (dragState.grabDc + 0.5) * CELL_SIZE}px`;
    dragFloatEl.style.top = `${clientY - (dragState.grabDr + 0.5) * CELL_SIZE}px`;
  };

  const evaluateTarget = (
    zone: string,
    targetCol: number,
    targetRow: number,
    rot: 0 | 1 | 2 | 3,
    item: CargoGridItem,
    sourceZone: string
  ): { mode: 'valid' | 'swap' | 'invalid'; reason?: string } => {
    const meta = getItemMeta(item.kind, item.itemId);
    if (!meta) return { mode: 'invalid' };

    if (zone === 'cargo') {
      if (sourceZone !== 'cargo') {
        if (getCargoMass(cargoItems) + meta.massPerUnit > hull.maxMass + 1e-6) {
          return { mode: 'invalid', reason: 'Cargo Hold mass limit reached!' };
        }
        const ok = canPlaceItemAt(cargoItems, hull.cargoCols, hull.cargoRows, item.kind, item.itemId, targetCol, targetRow, rot);
        return ok ? { mode: 'valid' } : { mode: 'invalid', reason: 'Cargo Hold cells blocked' };
      }
      // Cargo -> Cargo (check stack merge or placement)
      const shape = getItemShape(item.kind, item.itemId, rot);
      const cells = getShapeCells(shape);
      if (meta.maxStack > 1 && cells.length === 1 && targetCol >= 0 && targetCol < hull.cargoCols && targetRow >= 0 && targetRow < hull.cargoRows) {
        const occ = buildOccupancyGrid(cargoItems, hull.cargoCols, hull.cargoRows, item.uid);
        const occUid = occ[targetRow][targetCol];
        if (occUid) {
          const targetItem = cargoItems.find((it) => it.uid === occUid);
          if (targetItem && targetItem.kind === item.kind && targetItem.itemId === item.itemId && targetItem.qty < meta.maxStack) {
            return { mode: 'valid' };
          }
        }
      }
      const ok = canPlaceItemAt(cargoItems, hull.cargoCols, hull.cargoRows, item.kind, item.itemId, targetCol, targetRow, rot, item.uid);
      return ok ? { mode: 'valid' } : { mode: 'invalid' };
    }

    const bay = hull.equipmentBays.find((b) => b.id === zone);
    if (!bay) return { mode: 'invalid' };
    if (item.kind !== 'part') return { mode: 'invalid', reason: 'Only equipment modules fit in ship bays' };
    if (meta.slot !== bay.slot) {
      return { mode: 'invalid', reason: `Requires ${meta.slot?.toUpperCase()} bay` };
    }

    const bayItems = bays[bay.id] ?? [];
    const ignoreUid = sourceZone === bay.id ? item.uid : undefined;
    if (canPlaceItemAt(bayItems, bay.cols, bay.rows, 'part', item.itemId, targetCol, targetRow, rot, ignoreUid)) {
      return { mode: 'valid' };
    }

    if (sourceZone === 'cargo') {
      const blocker = findSingleBlockingItemInBay(bayItems, bay.cols, bay.rows, item.itemId, targetCol, targetRow, rot);
      if (blocker) {
        const blockerPart = PARTS[blocker.itemId];
        if (blockerPart) {
          const simCargo = cargoItems.filter((it) => it.uid !== item.uid);
          if (getCargoMass(simCargo) + blockerPart.mass <= hull.maxMass + 1e-6) {
            return { mode: 'swap', reason: `Swap with ${blockerPart.name}` };
          }
          return { mode: 'invalid', reason: 'Cargo too heavy to swap!' };
        }
      }
    }

    return { mode: 'invalid', reason: 'Bay space blocked' };
  };

  const updateDragPreview = (clientX: number, clientY: number) => {
    if (!dragState) return;
    dragState.lastX = clientX;
    dragState.lastY = clientY;
    renderDragFloat(clientX, clientY);
    clearAllGhosts();

    const shape = getItemShape(dragState.item.kind, dragState.item.itemId, dragState.rot);
    const bounds = getShapeBounds(shape);
    const cells = getShapeCells(shape);

    // Hit-test grid surfaces (allow 4px rim tolerance around grid edges)
    const surfaces = Array.from(container.querySelectorAll('.chassis-grid-surface')) as HTMLElement[];
    let hitZone: string | null = null;
    let hitCol = -1;
    let hitRow = -1;
    let gridCols = 0;
    let gridRows = 0;

    for (const surf of surfaces) {
      const rect = surf.getBoundingClientRect();
      if (clientX >= rect.left - 4 && clientX <= rect.right + 4 && clientY >= rect.top - 4 && clientY <= rect.bottom + 4) {
        hitZone = surf.dataset.zone ?? null;
        gridCols = Number(surf.dataset.cols ?? 1);
        gridRows = Number(surf.dataset.rows ?? 1);
        const c = Math.max(0, Math.min(gridCols - 1, Math.floor(((clientX - rect.left) / Math.max(1, rect.width)) * gridCols)));
        const r = Math.max(0, Math.min(gridRows - 1, Math.floor(((clientY - rect.top) / Math.max(1, rect.height)) * gridRows)));
        hitCol = c - dragState.grabDc;
        hitRow = r - dragState.grabDr;
        if (bounds.cols <= gridCols) {
          hitCol = Math.max(0, Math.min(gridCols - bounds.cols, hitCol));
        }
        if (bounds.rows <= gridRows) {
          hitRow = Math.max(0, Math.min(gridRows - bounds.rows, hitRow));
        }
        break;
      }
    }

    dragState.hoverZone = hitZone;
    dragState.hoverCol = hitCol;
    dragState.hoverRow = hitRow;

    if (!hitZone) return;

    const ghostLayer = container.querySelector(`#ghost-${hitZone}`) as HTMLElement | null;
    if (!ghostLayer) return;

    const res = evaluateTarget(hitZone, hitCol, hitRow, dragState.rot, dragState.item, dragState.sourceZone);
    if (statusMsgEl && res.reason) {
      statusMsgEl.textContent = res.reason;
    }

    const cls = res.mode === 'valid' ? 'valid' : res.mode === 'swap' ? 'swap' : 'invalid';
    ghostLayer.innerHTML = cells
      .map(({ dc, dr }) => {
        const c = hitCol + dc;
        const r = hitRow + dr;
        if (c < 0 || c >= gridCols || r < 0 || r >= gridRows) return '';
        return `
          <div class="cargo-ghost-cell ${cls}"
               style="left:${c * CELL_SIZE}px; top:${r * CELL_SIZE}px; width:${CELL_SIZE}px; height:${CELL_SIZE}px;">
          </div>
        `;
      })
      .join('');
  };

  const rotateActiveDrag = () => {
    if (!dragState || !dragState.active) return;
    const meta = getItemMeta(dragState.item.kind, dragState.item.itemId);
    if (!meta || getShapeCellCount(meta.baseShape) <= 1) return;
    const prevShape = getItemShape(dragState.item.kind, dragState.item.itemId, dragState.rot);
    const prevRows = prevShape.length;
    // Rotate grab offset 90deg clockwise inside shape bounds: (dc, dr) -> (prevRows - 1 - dr, dc)
    const nextDc = Math.max(0, prevRows - 1 - dragState.grabDr);
    const nextDr = dragState.grabDc;
    dragState.grabDc = nextDc;
    dragState.grabDr = nextDr;
    dragState.rot = ((dragState.rot + 1) % 4) as 0 | 1 | 2 | 3;
    cb.onClickSfx();
  };

  const onStagePointerDown = (ev: PointerEvent) => {
    if (ev.button === 2) {
      if (dragState && dragState.active) {
        ev.preventDefault();
        rotateActiveDrag();
        updateDragPreview(ev.clientX, ev.clientY);
      }
      return;
    }
    const polyCell = (ev.target as HTMLElement | null)?.closest('.chassis-poly-cell') as HTMLElement | null;
    if (!polyCell) return;
    const zone = polyCell.dataset.zone;
    const uid = polyCell.dataset.uid;
    if (!zone || !uid) return;
    const found = findItemInZone(zone, uid);
    if (!found) return;

    ev.preventDefault();
    hideTooltip();
    dragState = {
      sourceZone: zone,
      item: found,
      grabDc: Number(polyCell.dataset.dc ?? 0),
      grabDr: Number(polyCell.dataset.dr ?? 0),
      startX: ev.clientX,
      startY: ev.clientY,
      lastX: ev.clientX,
      lastY: ev.clientY,
      active: false,
      rot: found.rotation,
      hoverZone: zone,
      hoverCol: found.col,
      hoverRow: found.row,
    };
  };

  const onStageContextMenu = (ev: MouseEvent) => {
    if (dragState && dragState.active) {
      ev.preventDefault();
      rotateActiveDrag();
      updateDragPreview(ev.clientX, ev.clientY);
      return;
    }
    const polyCell = (ev.target as HTMLElement | null)?.closest('.chassis-poly-cell') as HTMLElement | null;
    if (!polyCell) return;
    ev.preventDefault();
    const zone = polyCell.dataset.zone;
    const uid = polyCell.dataset.uid;
    if (!zone || !uid) return;
    cb.onClickSfx();
    uiState.selectedZone = zone;
    uiState.selectedUid = uid;
    const ok = zone === 'cargo' ? rotateCargoItem(profile, uid) : rotateBayItem(profile, zone, uid);
    uiState.statusMsg = ok ? 'Rotated 90°.' : 'Blocked — cannot rotate in current spot.';
    cb.onChanged();
  };

  const onStagePointerMoveHover = (ev: PointerEvent) => {
    if (dragState) return;
    const target = ev.target as HTMLElement | null;
    const polyCell = target?.closest('.chassis-poly-cell') as HTMLElement | null;
    if (polyCell) {
      const zone = polyCell.dataset.zone ?? null;
      const uid = polyCell.dataset.uid ?? null;
      const item = findItemInZone(zone, uid);
      if (item) {
        const meta = getItemMeta(item.kind, item.itemId);
        if (meta) {
          const rmeta = RARITY_META[meta.rarity];
          const shape = getItemShape(item.kind, item.itemId, item.rotation);
          const statStr = item.kind === 'part' ? formatPartStatChips(item.itemId) : '';
          const compat =
            item.kind === 'part' && meta.slot
              ? `<span style="color:${SLOT_THEME[meta.slot].color};">FITS: ${meta.slot.toUpperCase()} BAY</span>`
              : `<span style="color:#38bdf8;">CARGO COMMODITY</span>`;
          showTooltip(
            `
              <div style="font-weight:700; color:${rmeta.text}; font-size:11px;">${meta.name}</div>
              <div style="font-size:9px; margin:3px 0; display:flex; gap:6px; flex-wrap:wrap;">
                <span style="color:${rmeta.border};">${rmeta.label}</span>
                ${compat}
              </div>
              <div style="font-size:9px; color:#cbd5e1; margin-bottom:3px;">
                Shape: <strong>${formatShapeLabel(shape)}</strong> &bull; Mass: <strong>${Math.round(meta.massPerUnit * item.qty * 10) / 10}t</strong> &bull; ~${meta.price * item.qty} CR
              </div>
              ${statStr ? `<div style="font-size:9px; color:#5eead4; margin-bottom:3px;">${statStr}</div>` : ''}
              <div style="font-size:9px; color:#94a3b8; line-height:1.35;">${meta.description}</div>
              <div style="font-size:8px; color:#64748b; margin-top:4px;">Drag to move/equip &bull; [R] or R-Click to rotate</div>
            `,
            ev.clientX,
            ev.clientY
          );
          return;
        }
      }
    }

    const eqBox = target?.closest('.chassis-eq-box') as HTMLElement | null;
    if (eqBox) {
      const bayId = eqBox.dataset.zone;
      const bay = hull.equipmentBays.find((b) => b.id === bayId);
      if (bay) {
        const theme = SLOT_THEME[bay.slot];
        showTooltip(
          `
            <div style="font-weight:700; color:${theme.color}; font-size:11px;">${bay.label} (${bay.cols}×${bay.rows})</div>
            <div style="font-size:9px; color:#cbd5e1; margin-top:3px;">Accepts <strong>${bay.slot.toUpperCase()}</strong> polyomino modules.</div>
            <div style="font-size:9px; color:#94a3b8; margin-top:2px;">Drag compatible parts from your Cargo Hold here.</div>
          `,
          ev.clientX,
          ev.clientY
        );
        return;
      }
    }

    hideTooltip();
  };

  const onWindowPointerMove = (ev: PointerEvent) => {
    if (!dragState) return;
    const dist = Math.hypot(ev.clientX - dragState.startX, ev.clientY - dragState.startY);
    if (!dragState.active && dist > 5) {
      dragState.active = true;
      uiState.selectedZone = dragState.sourceZone;
      uiState.selectedUid = dragState.item.uid;
      const wrap = container.querySelector(`.chassis-item-wrap[data-uid="${dragState.item.uid}"]`) as HTMLElement | null;
      if (wrap) wrap.style.opacity = '0.28';
      const meta = getItemMeta(dragState.item.kind, dragState.item.itemId);
      highlightCompatibleBays(dragState.item.kind === 'part' ? meta?.slot ?? null : null);
    }
    if (!dragState.active) return;
    updateDragPreview(ev.clientX, ev.clientY);
  };

  const onWindowPointerUp = () => {
    if (!dragState) return;
    const d = dragState;
    dragState = null;
    clearAllGhosts();
    dragFloatEl?.classList.add('hidden');
    highlightCompatibleBays(null);

    if (!d.active) {
      cb.onClickSfx();
      uiState.selectedZone = d.sourceZone;
      uiState.selectedUid = d.item.uid;
      uiState.statusMsg = '';
      cb.onChanged();
      return;
    }

    if (!d.hoverZone) {
      uiState.statusMsg = 'Drop cancelled.';
      cb.onChanged();
      return;
    }

    // Perform drop action
    if (d.hoverZone === 'cargo' && d.sourceZone === 'cargo') {
      const ok = moveCargoItem(profile, d.item.uid, d.hoverCol, d.hoverRow, d.rot);
      if (ok) cb.onClickSfx();
      uiState.statusMsg = ok ? 'Item repositioned.' : 'Cannot place item there.';
      cb.onChanged();
      return;
    }

    if (d.hoverZone === 'cargo' && d.sourceZone !== 'cargo') {
      const res = unequipBayItemToCargo(profile, d.sourceZone, d.item.uid, d.hoverCol, d.hoverRow, d.rot);
      if (res.ok) {
        cb.onClickSfx();
        uiState.selectedZone = 'cargo';
        uiState.selectedUid = d.item.uid;
        uiState.statusMsg = 'Module stowed in Cargo Hold.';
      } else {
        uiState.statusMsg = res.reason ?? 'Cannot stow module there.';
      }
      cb.onChanged();
      return;
    }

    // Target is an equipment bay
    const res = placePartInEquipmentBay(
      profile,
      { zone: d.sourceZone, uid: d.item.uid },
      d.hoverZone,
      d.hoverCol,
      d.hoverRow,
      d.rot
    );
    if (res.ok) {
      cb.onClickSfx();
      uiState.selectedZone = d.hoverZone;
      uiState.selectedUid = d.item.uid;
      const meta = getItemMeta('part', d.item.itemId);
      uiState.statusMsg = res.swapped
        ? `Swapped ${meta?.name ?? 'module'} into bay!`
        : `Equipped ${meta?.name ?? 'module'}!`;
    } else {
      uiState.statusMsg = res.reason ?? 'Cannot mount module in that bay.';
    }
    cb.onChanged();
  };

  const onWindowKeyDown = (ev: KeyboardEvent) => {
    if (ev.code !== 'KeyR' && ev.key.toLowerCase() !== 'r') return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (dragState && dragState.active) {
      ev.preventDefault();
      rotateActiveDrag();
      updateDragPreview(dragState.lastX, dragState.lastY);
      return;
    }

    if (uiState.selectedZone && uiState.selectedUid) {
      ev.preventDefault();
      cb.onClickSfx();
      const ok =
        uiState.selectedZone === 'cargo'
          ? rotateCargoItem(profile, uiState.selectedUid)
          : rotateBayItem(profile, uiState.selectedZone, uiState.selectedUid);
      uiState.statusMsg = ok ? 'Rotated 90°.' : 'Blocked — move item to open cells to rotate.';
      cb.onChanged();
    }
  };

  stageEl?.addEventListener('pointerdown', onStagePointerDown);
  stageEl?.addEventListener('contextmenu', onStageContextMenu);
  stageEl?.addEventListener('pointermove', onStagePointerMoveHover);
  stageEl?.addEventListener('pointerleave', hideTooltip);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('keydown', onWindowKeyDown);

  return () => {
    resizeObs?.disconnect();
    window.removeEventListener('resize', updateStageScale);
    stageEl?.removeEventListener('pointerdown', onStagePointerDown);
    stageEl?.removeEventListener('contextmenu', onStageContextMenu);
    stageEl?.removeEventListener('pointermove', onStagePointerMoveHover);
    stageEl?.removeEventListener('pointerleave', hideTooltip);
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('keydown', onWindowKeyDown);
  };
}
