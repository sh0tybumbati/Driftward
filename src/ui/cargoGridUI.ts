import {
  RARITY_META,
  autoPackCargoGrid,
  canPlaceItemAt,
  formatShapeLabel,
  getCargoGridCellsUsed,
  getCargoMass,
  getItemMeta,
  getItemShape,
  getShapeBounds,
  getShapeCellCount,
  getShapeCells,
  moveCargoItem,
  rotateCargoItem,
} from '../cargoGrid';
import { COMMODITIES, HULLS } from '../data';
import { CargoGridItem, PlayerProfile, SlotType } from '../types';
import { bindFuelHoldEvents, renderFuelHoldHtml } from './fuelHoldUI';
import { getItemIconDataUrl, renderItemIconHtml, renderMiniShapeHtml } from './icons';

export interface CargoGridUICallbacks {
  onClickSfx: () => void;
  onGridChanged: () => void;
  onRecycleItem: (uid: string) => void;
  onJettisonItem: (uid: string, qty: number) => void;
  onMountPartFromCargo: (uid: string, partId: string, slot: SlotType) => void;
  onUseFuelHoldCell?: () => void;
  onToggleAutoRefuel?: () => void;
  onStoreFuelInHold?: (uid?: string) => void;
  onUnloadFuelFromHold?: () => void;
}

export interface CargoGridUIState {
  selectedUid: string | null;
  moveMode: boolean;
  statusMsg: string;
}

export function renderCargoGridPanel(
  container: HTMLElement,
  profile: PlayerProfile,
  uiState: CargoGridUIState,
  cb: CargoGridUICallbacks
): () => void {
  const hull = HULLS[profile.hullId];
  const cols = hull.cargoCols;
  const rows = hull.cargoRows;
  const cellSize = cols <= 5 ? 54 : cols <= 7 ? 46 : 42;
  const items = profile.cargoGrid ?? [];

  const cellsUsed = getCargoGridCellsUsed(items);
  const cellsCap = hull.cargoCap;
  const gridPct = Math.min(100, Math.round((cellsUsed / Math.max(1, cellsCap)) * 100));

  const massUsed = getCargoMass(items);
  const maxMass = hull.maxMass;
  const massPct = Math.min(100, Math.round((massUsed / Math.max(1, maxMass)) * 100));

  const gridBarColor = gridPct >= 95 ? '#f43f5e' : gridPct >= 75 ? '#fbbf24' : '#38bdf8';
  const massBarColor = massPct >= 95 ? '#f43f5e' : massPct >= 75 ? '#fbbf24' : '#4ade80';

  if (uiState.selectedUid && !items.some((it) => it.uid === uiState.selectedUid)) {
    uiState.selectedUid = items[0]?.uid ?? null;
    uiState.moveMode = false;
  } else if (!uiState.selectedUid && items.length > 0) {
    uiState.selectedUid = items[0].uid;
  }

  const selectedItem = items.find((it) => it.uid === uiState.selectedUid) ?? null;

  // Build background grid cells
  const bgCellsHtml: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bgCellsHtml.push(
        `<div class="cargo-bg-cell${uiState.moveMode ? ' move-target' : ''}" data-col="${c}" data-row="${r}" style="width:${cellSize}px; height:${cellSize}px;"></div>`
      );
    }
  }

  // Build placed item overlays
  const itemsHtml = items
    .map((item) => {
      const meta = getItemMeta(item.kind, item.itemId);
      if (!meta) return '';
      const rmeta = RARITY_META[meta.rarity];
      const shape = getItemShape(item.kind, item.itemId, item.rotation);
      const bounds = getShapeBounds(shape);
      const isSelected = item.uid === uiState.selectedUid;
      const shapeSet = new Set(getShapeCells(shape).map(({ dc, dr }) => `${dc},${dr}`));

      const subCellsHtml = getShapeCells(shape)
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
            <div class="cargo-poly-cell ${isSelected ? 'selected' : ''}"
                 data-uid="${item.uid}"
                 data-dc="${dc}"
                 data-dr="${dr}"
                 title="${meta.name} (${rmeta.label}) • ${meta.massPerUnit}t"
                 style="
                   left:${dc * cellSize}px;
                   top:${dr * cellSize}px;
                   width:${cellSize}px;
                   height:${cellSize}px;
                   background:${rmeta.bg};
                   ${borderStyle}
                 ">
            </div>
          `;
        })
        .join('');

      // Visual center & proportional icon sizing clipped strictly to occupied polyomino cells
      const cells = getShapeCells(shape);
      const isRect = cells.length === bounds.cols * bounds.rows;
      const bw = bounds.cols * cellSize;
      const bh = bounds.rows * cellSize;
      const iconW = isRect ? Math.round(bw * 0.78) : Math.round(bw * 0.84);
      const iconH = isRect ? Math.round(bh * 0.78) : Math.round(bh * 0.84);
      const avgDc = isRect ? bounds.cols / 2 : cells.reduce((s, p) => s + p.dc + 0.5, 0) / Math.max(1, cells.length);
      const avgDr = isRect ? bounds.rows / 2 : cells.reduce((s, p) => s + p.dr + 0.5, 0) / Math.max(1, cells.length);
      const iconX = Math.max(0, Math.min(bw - iconW, Math.round(avgDc * cellSize - iconW / 2)));
      const iconY = Math.max(0, Math.min(bh - iconH, Math.round(avgDr * cellSize - iconH / 2)));
      const iconUrl = getItemIconDataUrl(item.kind, item.itemId, item.rotation);

      const clipRects = cells
        .map(({ dc, dr }) => `<rect x="${dc * cellSize + 1}" y="${dr * cellSize + 1}" width="${cellSize - 2}" height="${cellSize - 2}" />`)
        .join('');
      const clipId = `clip_${item.uid.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

      // Anchor stack badge on last occupied cell
      const badgeCell = cells[cells.length - 1] ?? { dc: 0, dr: 0 };
      const stackHtml =
        meta.maxStack > 1 || item.qty > 1
          ? `<span class="cargo-stack-badge" style="left:${(badgeCell.dc + 1) * cellSize - 4}px; top:${(badgeCell.dr + 1) * cellSize - 3}px;">x${item.qty}</span>`
          : '';

      const partTagHtml =
        item.kind === 'part'
          ? `<span class="cargo-part-badge" style="left:${(cells[0]?.dc ?? 0) * cellSize + 3}px; top:${(cells[0]?.dr ?? 0) * cellSize + 2}px; color:${rmeta.text};">EQ</span>`
          : '';

      return `
        <div class="cargo-item-wrap"
             data-uid="${item.uid}"
             style="
               left:${item.col * cellSize}px;
               top:${item.row * cellSize}px;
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

  // Inspector panel for selected item
  let inspectorHtml = `
    <div class="cargo-inspector-empty">
      <div style="color:#5eead4; font-weight:700; margin-bottom:6px;">CARGO BAY INSPECTOR</div>
      <div style="font-size:11px; color:#94a3b8; line-height:1.45;">
        Click an item to inspect.<br/>
        Drag &amp; drop to reposition or stack.<br/>
        Press <strong>R</strong> or <strong>Right-Click</strong> to rotate.<br/>
        Use <strong>AUTO-PACK</strong> to optimize space.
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
      const eqCap = selectedItem.kind === 'part' && meta.slot ? hull.slots[meta.slot] : 0;

      inspectorHtml = `
        <div class="cargo-inspector-card" style="border-color:${rmeta.border};">
          <div style="display:flex; gap:10px; align-items:center;">
            ${renderItemIconHtml(selectedItem.kind, selectedItem.itemId, 46, meta.rarity)}
            <div style="min-width:0; flex:1;">
              <div style="font-size:13px; font-weight:700; color:${rmeta.text};">${meta.name}</div>
              <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center; margin-top:4px;">
                <span class="tag" style="border-color:${rmeta.border}; color:${rmeta.text}; background:${rmeta.badgeBg};">${rmeta.label}</span>
                ${meta.slot ? `<span class="tag cyan">${meta.slot.toUpperCase()} T${meta.tier}</span>` : ''}
                ${meta.illegal ? `<span class="tag red">ILLEGAL</span>` : ''}
              </div>
            </div>
          </div>

          <div class="cargo-inspector-stats">
            <div><span style="color:#94a3b8;">FOOTPRINT:</span> ${renderMiniShapeHtml(curShape, meta.rarity)} <strong>${formatShapeLabel(curShape)}</strong></div>
            <div><span style="color:#94a3b8;">MASS:</span> <strong>${totalMass} t</strong>${selectedItem.qty > 1 ? ` (${meta.massPerUnit}t ea)` : ''}</div>
            <div><span style="color:#94a3b8;">STACK:</span> <strong>${selectedItem.qty}${meta.maxStack > 1 ? `/${meta.maxStack}` : ' (Single)'}</strong></div>
            <div><span style="color:#94a3b8;">VALUE:</span> <strong style="color:#fbbf24;">~${meta.price * selectedItem.qty} CR</strong></div>
          </div>

          <div class="item-desc">${meta.description}</div>

          <div class="btn-row">
            ${canRotate ? `<button id="btn-cargo-rotate" class="pixel-btn">ROTATE [R]</button>` : ''}
            <button id="btn-cargo-move" class="pixel-btn ${uiState.moveMode ? 'gold' : ''}">
              ${uiState.moveMode ? 'CLICK CELL...' : 'MOVE'}
            </button>
            ${
              selectedItem.kind === 'part' && meta.slot && eqCap > 0
                ? `<button id="btn-cargo-mount" class="pixel-btn primary">MOUNT</button>`
                : ''
            }
            ${
              meta.recyclableFuel
                ? `<button id="btn-cargo-recycle" class="pixel-btn primary">+FUEL (${meta.recyclableFuel})</button>`
                : ''
            }
            ${
              selectedItem.kind === 'commodity' && selectedItem.itemId === 'fuel' && (profile.fuelHold ?? 0) < hull.fuelHoldCap && cb.onStoreFuelInHold
                ? `<button id="btn-cargo-to-fuel-hold" class="pixel-btn gold">TO FUEL HOLD</button>`
                : ''
            }
            <button id="btn-cargo-jettison-one" class="pixel-btn danger">
              ${selectedItem.qty > 1 ? 'JETTISON 1' : 'JETTISON'}
            </button>
            ${
              selectedItem.qty > 1
                ? `<button id="btn-cargo-jettison-all" class="pixel-btn danger">DROP STACK (${selectedItem.qty})</button>`
                : ''
            }
          </div>
        </div>
      `;
    }
  }

  const fuelHoldHtml = cb.onUseFuelHoldCell ? renderFuelHoldHtml(profile, true) : '';

  container.innerHTML = `
    <div class="cargo-limits-bar">
      <div class="cargo-limit-meter">
        <div class="cargo-limit-head">
          <span>GRID SPACE (${cols}×${rows} BAY)</span>
          <strong style="color:${gridBarColor};">${cellsUsed} / ${cellsCap} SLOTS</strong>
        </div>
        <div class="cargo-meter-track">
          <div class="cargo-meter-fill" style="width:${gridPct}%; background:${gridBarColor};"></div>
        </div>
      </div>

      <div class="cargo-limit-meter">
        <div class="cargo-limit-head">
          <span>TOTAL MASS</span>
          <strong style="color:${massBarColor};">${massUsed} / ${maxMass} t</strong>
        </div>
        <div class="cargo-meter-track">
          <div class="cargo-meter-fill" style="width:${massPct}%; background:${massBarColor};"></div>
        </div>
      </div>

      <div class="cargo-limit-actions">
        <button id="btn-cargo-autopack" class="pixel-btn primary" ${items.length === 0 ? 'disabled' : ''}>AUTO-PACK</button>
      </div>
    </div>

    ${fuelHoldHtml}

    <div class="cargo-rarity-legend">
      <span class="rarity-chip" style="border-color:${RARITY_META.common.border}; color:${RARITY_META.common.text};">COMMON</span>
      <span class="rarity-chip" style="border-color:${RARITY_META.uncommon.border}; color:${RARITY_META.uncommon.text};">UNCOMMON</span>
      <span class="rarity-chip" style="border-color:${RARITY_META.rare.border}; color:${RARITY_META.rare.text};">RARE</span>
      <span class="rarity-chip" style="border-color:${RARITY_META.epic.border}; color:${RARITY_META.epic.text};">EPIC</span>
      <span style="margin-left:auto; font-size:10px; color:#fbbf24;">${uiState.statusMsg || 'Drag items • [R] or Right-Click to rotate'}</span>
    </div>

    <div class="cargo-bay-layout">
      <div class="cargo-grid-outer">
        <div id="cargo-grid-stage"
             class="cargo-grid-stage"
             style="
               width:${cols * cellSize}px;
               height:${rows * cellSize}px;
               grid-template-columns:repeat(${cols}, ${cellSize}px);
               grid-template-rows:repeat(${rows}, ${cellSize}px);
             ">
          ${bgCellsHtml.join('')}
          ${itemsHtml}
          <div id="cargo-ghost-layer" class="cargo-ghost-layer"></div>
        </div>
      </div>
      <div class="cargo-inspector-col">
        ${inspectorHtml}
      </div>
    </div>
  `;

  // Wire buttons
  container.querySelector('#btn-cargo-autopack')?.addEventListener('click', () => {
    cb.onClickSfx();
    uiState.moveMode = false;
    const ok = autoPackCargoGrid(profile);
    uiState.statusMsg = ok ? 'Cargo bay auto-packed!' : 'Unable to optimize further.';
    cb.onGridChanged();
  });

  container.querySelector('#btn-cargo-rotate')?.addEventListener('click', () => {
    if (!selectedItem) return;
    cb.onClickSfx();
    const ok = rotateCargoItem(profile, selectedItem.uid);
    uiState.statusMsg = ok ? 'Rotated 90°.' : 'No room to rotate here — move to open cells first.';
    cb.onGridChanged();
  });

  container.querySelector('#btn-cargo-move')?.addEventListener('click', () => {
    cb.onClickSfx();
    uiState.moveMode = !uiState.moveMode;
    uiState.statusMsg = uiState.moveMode ? 'Click any grid cell to place item.' : '';
    cb.onGridChanged();
  });

  container.querySelector('#btn-cargo-mount')?.addEventListener('click', () => {
    if (!selectedItem || selectedItem.kind !== 'part') return;
    const meta = getItemMeta('part', selectedItem.itemId);
    if (!meta?.slot) return;
    cb.onClickSfx();
    uiState.moveMode = false;
    cb.onMountPartFromCargo(selectedItem.uid, selectedItem.itemId, meta.slot);
  });

  container.querySelector('#btn-cargo-recycle')?.addEventListener('click', () => {
    if (!selectedItem) return;
    cb.onClickSfx();
    uiState.moveMode = false;
    cb.onRecycleItem(selectedItem.uid);
  });

  container.querySelector('#btn-cargo-to-fuel-hold')?.addEventListener('click', () => {
    if (!selectedItem) return;
    cb.onClickSfx();
    uiState.moveMode = false;
    cb.onStoreFuelInHold?.(selectedItem.uid);
  });

  container.querySelector('#btn-cargo-jettison-one')?.addEventListener('click', () => {
    if (!selectedItem) return;
    cb.onClickSfx();
    uiState.moveMode = false;
    cb.onJettisonItem(selectedItem.uid, 1);
  });

  container.querySelector('#btn-cargo-jettison-all')?.addEventListener('click', () => {
    if (!selectedItem) return;
    cb.onClickSfx();
    uiState.moveMode = false;
    cb.onJettisonItem(selectedItem.uid, selectedItem.qty);
  });

  if (cb.onUseFuelHoldCell && cb.onToggleAutoRefuel && cb.onStoreFuelInHold && cb.onUnloadFuelFromHold) {
    bindFuelHoldEvents(container, {
      onClickSfx: () => cb.onClickSfx(),
      onUseFuelHoldCell: () => cb.onUseFuelHoldCell!(),
      onToggleAutoRefuel: () => cb.onToggleAutoRefuel!(),
      onStoreFuelInHold: () => cb.onStoreFuelInHold!(),
      onUnloadFuelFromHold: () => cb.onUnloadFuelFromHold!(),
    });
  }

  // Grid interactions: Drag & Drop, Click-to-Select, Click-to-Move, Right-Click Rotate, & R Key Rotate
  const stage = container.querySelector('#cargo-grid-stage') as HTMLElement | null;
  const ghostLayer = container.querySelector('#cargo-ghost-layer') as HTMLElement | null;

  let dragItem: CargoGridItem | null = null;
  let dragGrabDc = 0;
  let dragGrabDr = 0;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragActive = false;
  let dragRot: 0 | 1 | 2 | 3 = 0;
  let hoverCol = -1;
  let hoverRow = -1;

  const drawGhost = (targetCol: number, targetRow: number, rot: 0 | 1 | 2 | 3, item: CargoGridItem) => {
    if (!ghostLayer) return;
    const shape = getItemShape(item.kind, item.itemId, rot);
    const cells = getShapeCells(shape);
    const meta = getItemMeta(item.kind, item.itemId);

    // Check if stacking onto matching 1x1 stack
    let canStackMerge = false;
    if (meta && meta.maxStack > 1 && cells.length === 1 && targetCol >= 0 && targetCol < cols && targetRow >= 0 && targetRow < rows) {
      const target = items.find(
        (other) =>
          other.uid !== item.uid &&
          other.col === targetCol &&
          other.row === targetRow &&
          other.kind === item.kind &&
          other.itemId === item.itemId &&
          other.qty < meta.maxStack
      );
      if (target) canStackMerge = true;
    }

    const valid =
      canStackMerge ||
      canPlaceItemAt(items, cols, rows, item.kind, item.itemId, targetCol, targetRow, rot, item.uid);

    ghostLayer.innerHTML = cells
      .map(({ dc, dr }) => {
        const c = targetCol + dc;
        const r = targetRow + dr;
        if (c < 0 || c >= cols || r < 0 || r >= rows) return '';
        return `
          <div class="cargo-ghost-cell ${valid ? 'valid' : 'invalid'}"
               style="left:${c * cellSize}px; top:${r * cellSize}px; width:${cellSize}px; height:${cellSize}px;">
          </div>
        `;
      })
      .join('');
  };

  const clearGhost = () => {
    if (ghostLayer) ghostLayer.innerHTML = '';
  };

  const getCellFromClient = (clientX: number, clientY: number): { col: number; row: number } => {
    if (!stage) return { col: -1, row: -1 };
    const rect = stage.getBoundingClientRect();
    const col = Math.floor((clientX - rect.left) / cellSize);
    const row = Math.floor((clientY - rect.top) / cellSize);
    return { col, row };
  };

  const onStageContextMenu = (ev: MouseEvent) => {
    const cellEl = (ev.target as HTMLElement | null)?.closest('.cargo-poly-cell') as HTMLElement | null;
    if (!cellEl) return;
    ev.preventDefault();
    const uid = cellEl.dataset.uid;
    if (!uid) return;
    cb.onClickSfx();
    uiState.selectedUid = uid;
    uiState.moveMode = false;
    const ok = rotateCargoItem(profile, uid);
    uiState.statusMsg = ok ? 'Rotated 90°.' : 'Blocked — cannot rotate in current spot.';
    cb.onGridChanged();
  };

  const onStagePointerDown = (ev: PointerEvent) => {
    if (ev.button === 2) return; // handled by contextmenu
    const polyCell = (ev.target as HTMLElement | null)?.closest('.cargo-poly-cell') as HTMLElement | null;
    const bgCell = (ev.target as HTMLElement | null)?.closest('.cargo-bg-cell') as HTMLElement | null;

    if (uiState.moveMode && uiState.selectedUid && (bgCell || polyCell)) {
      const { col, row } = getCellFromClient(ev.clientX, ev.clientY);
      const sel = items.find((it) => it.uid === uiState.selectedUid);
      if (sel && col >= 0 && row >= 0) {
        cb.onClickSfx();
        const moved = moveCargoItem(profile, sel.uid, col, row, sel.rotation);
        uiState.moveMode = false;
        uiState.statusMsg = moved ? 'Item relocated.' : 'Cannot place item there.';
        cb.onGridChanged();
        return;
      }
    }

    if (!polyCell) return;
    const uid = polyCell.dataset.uid;
    const found = items.find((it) => it.uid === uid);
    if (!found) return;

    ev.preventDefault();
    dragItem = found;
    dragGrabDc = Number(polyCell.dataset.dc ?? 0);
    dragGrabDr = Number(polyCell.dataset.dr ?? 0);
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    dragActive = false;
    dragRot = found.rotation;
    hoverCol = found.col;
    hoverRow = found.row;
  };

  const onWindowPointerMove = (ev: PointerEvent) => {
    if (!dragItem) return;
    const dist = Math.hypot(ev.clientX - dragStartX, ev.clientY - dragStartY);
    if (!dragActive && dist > 5) {
      dragActive = true;
      uiState.selectedUid = dragItem.uid;
      uiState.moveMode = false;
      const wrap = stage?.querySelector(`.cargo-item-wrap[data-uid="${dragItem.uid}"]`) as HTMLElement | null;
      if (wrap) wrap.style.opacity = '0.38';
    }
    if (!dragActive) return;

    const { col, row } = getCellFromClient(ev.clientX, ev.clientY);
    hoverCol = col - dragGrabDc;
    hoverRow = row - dragGrabDr;
    drawGhost(hoverCol, hoverRow, dragRot, dragItem);
  };

  const onWindowPointerUp = () => {
    if (!dragItem) return;
    const item = dragItem;
    const wasDragging = dragActive;
    dragItem = null;
    dragActive = false;
    clearGhost();

    if (!wasDragging) {
      // Simple click -> select item
      cb.onClickSfx();
      uiState.selectedUid = item.uid;
      uiState.moveMode = false;
      uiState.statusMsg = '';
      cb.onGridChanged();
      return;
    }

    const moved = moveCargoItem(profile, item.uid, hoverCol, hoverRow, dragRot);
    if (moved) {
      cb.onClickSfx();
      uiState.statusMsg = 'Item moved.';
    } else {
      uiState.statusMsg = 'Invalid drop location.';
    }
    cb.onGridChanged();
  };

  const onWindowKeyDown = (ev: KeyboardEvent) => {
    if (ev.code !== 'KeyR') return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (dragItem && dragActive) {
      ev.preventDefault();
      const meta = getItemMeta(dragItem.kind, dragItem.itemId);
      if (meta && getShapeCellCount(meta.baseShape) > 1) {
        dragRot = ((dragRot + 1) % 4) as 0 | 1 | 2 | 3;
        cb.onClickSfx();
        drawGhost(hoverCol, hoverRow, dragRot, dragItem);
      }
      return;
    }

    if (uiState.selectedUid) {
      ev.preventDefault();
      cb.onClickSfx();
      const ok = rotateCargoItem(profile, uiState.selectedUid);
      uiState.statusMsg = ok ? 'Rotated 90°.' : 'Blocked — move item to open cells to rotate.';
      cb.onGridChanged();
    }
  };

  stage?.addEventListener('contextmenu', onStageContextMenu);
  stage?.addEventListener('pointerdown', onStagePointerDown);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('keydown', onWindowKeyDown);

  return () => {
    stage?.removeEventListener('contextmenu', onStageContextMenu);
    stage?.removeEventListener('pointerdown', onStagePointerDown);
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('keydown', onWindowKeyDown);
  };
}
