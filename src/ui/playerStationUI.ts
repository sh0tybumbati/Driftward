import {
  RARITY_META,
  canFitAllItemsInHull,
  canFitInCargo,
  ensureEquipmentBays,
  ensureFuelHold,
  formatShapeLabel,
  getCargoMass,
} from '../cargoGrid';
import {
  COMMODITIES,
  FOUNDRY_RECIPES,
  HULLS,
  PARTS,
  STATION_MODULES,
  STATION_MODULE_LIST,
  computeShipStats,
  getDefaultCommodityOrder,
  getDefaultHullOrder,
  getDefaultPartOrder,
  getHullMarketValue,
  hydratePlayerStation,
} from '../data';
import {
  CargoGridItem,
  CommodityId,
  FoundryRecipeDef,
  HullId,
  PlayerProfile,
  PlayerStationDef,
  SlotType,
  StationModuleId,
  StationTradeOrder,
} from '../types';
import {
  renderHullIconHtml,
  renderItemIconHtml,
  renderMiniShapeHtml,
} from './icons';
import { formatPartStatChips } from './shipChassisUI';

export interface PlayerStationUIState {
  tradeSubTab: 'commodities' | 'parts_hulls';
  foundryFilter: 'all' | 'refine' | 'drone' | 'equipment' | 'hull';
  foundryRepeat: boolean;
}

export interface PlayerStationUICallbacks {
  onClickSfx: () => void;
  onSwitchTab: (tab: 'overview' | 'market' | 'foundry' | 'shipyard' | 'security') => void;
  onRerender: () => void;
  onRepairShip: (cost: number) => void;
  onRefuelShip: (cost: number) => void;
  onRefuelFromStationStock: (stationId: string) => void;
  onUpgradeModule: (stationId: string, moduleId: StationModuleId, useMaterials: boolean) => void;
  onCollectProfits: (stationId: string) => void;
  onTransferProfitsToFund: (stationId: string) => void;
  onDepositFund: (stationId: string, amount: number) => void;
  onWithdrawFund: (stationId: string, amount: number) => void;
  onRenameStation: (stationId: string, newName: string) => void;
  onTransferCommodity: (
    stationId: string,
    commodity: CommodityId,
    qty: number,
    dir: 'to_station' | 'to_ship'
  ) => void;
  onStockFuelFromHold: (stationId: string, qty: number) => void;
  onTransferPart: (
    stationId: string,
    partId: string,
    dir: 'to_station' | 'to_ship',
    cargoUid?: string,
    bayId?: string
  ) => void;
  onSwapHull: (stationId: string, hullId: HullId) => void;
  onSetCommodityOrder: (stationId: string, commodity: CommodityId, patch: Partial<StationTradeOrder>) => void;
  onSetPartOrder: (stationId: string, partId: string, patch: Partial<StationTradeOrder>) => void;
  onSetHullOrder: (stationId: string, hullId: HullId, patch: Partial<StationTradeOrder>) => void;
  onQueueFoundryRecipe: (stationId: string, recipeId: string, repeat: boolean, pullFromShip: boolean) => void;
  onCancelFoundryJob: (stationId: string, jobId: string) => void;
  onToggleFoundryJobRepeat: (stationId: string, jobId: string) => void;
  onStockAllOresToStation: (stationId: string) => void;
  onCollectAllResources: (stationId: string, commodity?: CommodityId) => void;
  onDispatchDefenseSweep: (stationId: string) => void;
}

function getTotalStationStored(station: PlayerStationDef): number {
  return Object.values(station.storedResources ?? {}).reduce((a, b) => a + (b ?? 0), 0);
}

function renderTreasuryBarHtml(station: PlayerStationDef, profile: PlayerProfile): string {
  const profits = Math.max(0, Math.round(station.pendingCredits ?? 0));
  const fund = Math.max(0, Math.round(station.operatingFund ?? 0));
  return `
    <div class="ps-treasury-bar">
      <div class="ps-treasury-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <span style="font-size:11px; color:#fbbf24; font-weight:700;">STATION PROFITS VAULT</span>
          <strong style="font-size:13px; color:#4ade80;">+${profits} CR</strong>
        </div>
        <div style="font-size:10px; color:#94a3b8;">
          ${station.lastTradeNote ? `Last Trade: ${station.lastTradeNote}` : 'NPC traders &amp; trade hubs deposit sales profits here.'}
        </div>
        <div class="btn-row">
          <button id="btn-ps-collect-profits" class="pixel-btn gold" ${profits <= 0 ? 'disabled' : ''}>COLLECT TO WALLET</button>
          <button id="btn-ps-profits-to-fund" class="pixel-btn primary" ${profits <= 0 ? 'disabled' : ''}>MOVE TO FUND</button>
        </div>
      </div>
      <div class="ps-treasury-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <span style="font-size:11px; color:#38bdf8; font-weight:700;">OPERATING FUND (BUY ORDERS)</span>
          <strong style="font-size:13px; color:#fde68a;">${fund} CR</strong>
        </div>
        <div style="font-size:10px; color:#94a3b8;">
          Used to pay NPC traders when they sell ore, goods, or gear to your station.
        </div>
        <div class="btn-row">
          <button class="pixel-btn primary btn-ps-deposit" data-amt="100" ${profile.credits < 100 ? 'disabled' : ''}>+100 CR</button>
          <button class="pixel-btn primary btn-ps-deposit" data-amt="500" ${profile.credits < 500 ? 'disabled' : ''}>+500 CR</button>
          <button class="pixel-btn btn-ps-withdraw" data-amt="250" ${fund <= 0 ? 'disabled' : ''}>WITHDRAW</button>
        </div>
      </div>
    </div>
  `;
}

function bindTreasuryBarEvents(
  container: HTMLElement,
  stationId: string,
  cb: PlayerStationUICallbacks
): void {
  container.querySelector('#btn-ps-collect-profits')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onCollectProfits(stationId);
  });
  container.querySelector('#btn-ps-profits-to-fund')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onTransferProfitsToFund(stationId);
  });
  container.querySelectorAll('.btn-ps-deposit').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onDepositFund(stationId, Number((btn as HTMLElement).dataset.amt ?? 100));
    });
  });
  container.querySelectorAll('.btn-ps-withdraw').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onWithdrawFund(stationId, Number((btn as HTMLElement).dataset.amt ?? 250));
    });
  });
}

export function renderPlayerStationOverviewPanel(
  container: HTMLElement,
  station: PlayerStationDef,
  profile: PlayerProfile,
  cb: PlayerStationUICallbacks
): void {
  hydratePlayerStation(station);
  const stats = computeShipStats(profile);
  const shipOre = profile.cargo.ore ?? 0;
  const shipCrys = profile.cargo.crystals ?? 0;
  const ore = shipOre + (station.storedResources.ore ?? 0);
  const crystals = shipCrys + (station.storedResources.crystals ?? 0);
  const hasShipyard = (station.modules.shipyard ?? 0) > 0;
  const missingHull = Math.max(0, Math.ceil(stats.maxHull - profile.hullHp));
  const missingFuel = Math.max(0, Math.ceil(profile.maxFuel - profile.fuel));
  const repairCost = hasShipyard ? 0 : Math.ceil(missingHull * 1.1);
  const refuelCost = hasShipyard ? 0 : Math.ceil(missingFuel * 0.9);
  const stationFuelCells = station.storedResources.fuel ?? 0;

  const totalStored = getTotalStationStored(station);
  const miningLv = station.modules.mining ?? 0;
  const foundryLv = station.modules.foundry ?? 0;
  const milLv = station.modules.military ?? 0;
  const activeDrones = miningLv > 0 ? miningLv + (station.extraMiningDrones ?? 0) : 0;

  const moduleCards = STATION_MODULE_LIST.map((mod) => {
    const lv = station.modules[mod.id] ?? 0;
    const isInstalled = lv > 0;
    const isMax = lv >= 3;

    let statusDetail = mod.summary;
    if (mod.id === 'trade' && isInstalled) {
      const incomeRate = lv === 1 ? 16 : lv === 2 ? 34 : 58;
      statusDetail = `Active Lv${lv}: +${incomeRate} CR/10s trade lane income • Attracts visiting NPC traders.`;
    } else if (mod.id === 'mining' && isInstalled) {
      statusDetail = `Active Lv${lv}: ${activeDrones} Mining Drone${activeDrones !== 1 ? 's' : ''} • Depot Storage ${totalStored}/${station.storageCap}.`;
    } else if (mod.id === 'foundry' && isInstalled) {
      const spd = lv === 1 ? '1.0x' : lv === 2 ? '1.45x' : '2.0x';
      statusDetail = `Active Lv${lv}: ${spd} Smelt Speed • Tier 1-${lv >= 3 ? '3+' : lv} Fuel, Parts &amp; Hulls.`;
    } else if (mod.id === 'military' && isInstalled) {
      statusDetail = `Active Lv${lv}: ${lv} Defense Turret${lv > 1 ? 's' : ''} &amp; ${lv} Patrol Fighter${lv > 1 ? 's' : ''} • ${station.piratesCleared ?? 0} Hostiles Cleared.`;
    } else if (mod.id === 'shipyard' && isInstalled) {
      statusDetail = `Active Lv${lv}: Free Repairs &amp; Refuel • Tier ${lv >= 3 ? '1-4' : lv === 2 ? '1-3' : '1-2'} Parts &amp; Hulls.`;
    }

    let actionHtml = '<span class="tag green">MAX LEVEL (LV 3)</span>';
    if (!isInstalled) {
      const canMat =
        profile.credits >= mod.matCreditCost &&
        ore >= mod.matOreCost &&
        crystals >= mod.matCrystalCost;
      const canCred = profile.credits >= mod.buildCreditCost;
      actionHtml = `
        <div class="btn-row">
          <button class="pixel-btn primary btn-mod-mat" data-mod="${mod.id}" ${!canMat ? 'disabled' : ''}>
            ADD (${mod.matCreditCost} CR + ${mod.matOreCost} Ore${mod.matCrystalCost > 0 ? ` + ${mod.matCrystalCost} Cry` : ''})
          </button>
          <button class="pixel-btn gold btn-mod-cred" data-mod="${mod.id}" ${!canCred ? 'disabled' : ''}>
            ADD (${mod.buildCreditCost} CR)
          </button>
        </div>
      `;
    } else if (!isMax) {
      const nextLv = lv + 1;
      const mult = lv === 1 ? 1 : 1.6;
      const upgCredOnly = Math.round(mod.upgradeBaseCredits * mult);
      const upgMatCred = Math.round(upgCredOnly * 0.65);
      const upgOre = mod.upgradeOreCost * lv;
      const canMat = profile.credits >= upgMatCred && ore >= upgOre;
      const canCred = profile.credits >= upgCredOnly;
      actionHtml = `
        <div class="btn-row">
          <button class="pixel-btn primary btn-mod-mat" data-mod="${mod.id}" ${!canMat ? 'disabled' : ''}>
            LV${nextLv} (${upgMatCred} CR + ${upgOre} Ore)
          </button>
          <button class="pixel-btn gold btn-mod-cred" data-mod="${mod.id}" ${!canCred ? 'disabled' : ''}>
            LV${nextLv} (${upgCredOnly} CR)
          </button>
        </div>
      `;
    }

    return `
      <div class="item-card ${isInstalled ? 'equipped' : ''}">
        <div>
          <div class="item-head">
            <span style="color:${mod.color}">${mod.name}</span>
            <span class="tag ${isInstalled ? 'green' : ''}">${isInstalled ? `LEVEL ${lv}` : 'NOT BUILT'}</span>
          </div>
          <div class="item-desc" style="margin-top:6px;">${statusDetail}</div>
        </div>
        <div class="item-foot" style="margin-top:6px;">
          ${actionHtml}
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    ${renderTreasuryBarHtml(station, profile)}

    <div class="service-bar">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
        <strong style="color:#4ade80;">DOCK SERVICES</strong>
        <span class="tag cyan">STORAGE ${totalStored}/${station.storageCap}</span>
        ${foundryLv > 0 ? `<span class="tag" style="border-color:#fb923c; color:#fdba74;">FOUNDRY LV${foundryLv} (${station.productionQueue?.length ?? 0} QUEUED)</span>` : ''}
        ${milLv > 0 ? `<span class="tag red">DEFENSE LV${milLv}</span>` : ''}
      </div>
      <div class="btn-row">
        <button id="btn-ps-repair" class="pixel-btn primary" ${missingHull <= 0 || profile.credits < repairCost ? 'disabled' : ''}>
          ${missingHull <= 0 ? 'HULL 100%' : hasShipyard ? 'FREE REPAIR' : `REPAIR (${repairCost} CR)`}
        </button>
        <button id="btn-ps-refuel" class="pixel-btn primary" ${missingFuel <= 0 || profile.credits < refuelCost ? 'disabled' : ''}>
          ${missingFuel <= 0 ? 'FUEL FULL' : hasShipyard ? 'FREE REFUEL' : `REFUEL (${refuelCost} CR)`}
        </button>
        ${!hasShipyard && missingFuel > 0 && stationFuelCells > 0 ? `<button id="btn-ps-refuel-stock" class="pixel-btn gold">USE STATION CELL (${stationFuelCells})</button>` : ''}
      </div>
    </div>

    <div class="service-bar" style="padding:8px 10px;">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
        <span style="font-size:11px; color:#94a3b8;">RENAME BASE:</span>
        <input id="ps-rename-input" class="pixel-input" type="text" maxlength="26" value="${station.name}" />
        <button id="btn-ps-rename" class="pixel-btn">SAVE NAME</button>
      </div>
      <span style="font-size:11px; color:#94a3b8;">Available (Ship+Base): Ore ${ore} &bull; Crystals ${crystals}</span>
    </div>

    <div style="font-size:12px; color:#5eead4; font-weight:700;">MODULAR STATION EXPANSIONS (COMBINE UP TO ALL 5)</div>
    <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));">${moduleCards}</div>
  `;

  bindTreasuryBarEvents(container, station.id, cb);

  container.querySelector('#btn-ps-repair')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onRepairShip(repairCost);
  });
  container.querySelector('#btn-ps-refuel')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onRefuelShip(refuelCost);
  });
  container.querySelector('#btn-ps-refuel-stock')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onRefuelFromStationStock(station.id);
  });
  container.querySelector('#btn-ps-rename')?.addEventListener('click', () => {
    const inp = container.querySelector('#ps-rename-input') as HTMLInputElement | null;
    const val = inp?.value.trim();
    if (val) {
      cb.onClickSfx();
      cb.onRenameStation(station.id, val);
    }
  });
  container.querySelectorAll('.btn-mod-mat').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onUpgradeModule(station.id, (btn as HTMLElement).dataset.mod as StationModuleId, true);
    });
  });
  container.querySelectorAll('.btn-mod-cred').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onUpgradeModule(station.id, (btn as HTMLElement).dataset.mod as StationModuleId, false);
    });
  });
}

export function renderPlayerStationTradePanel(
  container: HTMLElement,
  station: PlayerStationDef,
  profile: PlayerProfile,
  uiState: PlayerStationUIState,
  cb: PlayerStationUICallbacks
): void {
  hydratePlayerStation(station);
  const hull = HULLS[profile.hullId];
  const fuelHold = ensureFuelHold(profile);
  const totalStored = getTotalStationStored(station);
  const tradeLv = station.modules.trade ?? 0;

  const subTabsHtml = `
    <div class="subtab-bar">
      <button class="pixel-btn ${uiState.tradeSubTab === 'commodities' ? 'primary' : ''}" data-ps-trtab="commodities">
        COMMODITIES, ORE &amp; FUEL
      </button>
      <button class="pixel-btn ${uiState.tradeSubTab === 'parts_hulls' ? 'gold' : ''}" data-ps-trtab="parts_hulls">
        EQUIPMENT PARTS &amp; HULLS
      </button>
      <span style="margin-left:auto; font-size:10px; color:${tradeLv > 0 ? '#4ade80' : '#fbbf24'};">
        ${tradeLv > 0 ? `Trading Hub Lv${tradeLv}: NPC Traders Active` : 'NPCs trade active orders'}
      </span>
    </div>
  `;

  let contentHtml = '';

  if (uiState.tradeSubTab === 'commodities') {
    const rows = (Object.keys(COMMODITIES) as CommodityId[])
      .map((cid) => {
        const def = COMMODITIES[cid];
        const rmeta = RARITY_META[def.rarity];
        const order = station.commodityOrders?.[cid] ?? getDefaultCommodityOrder(cid);
        const stQty = station.storedResources[cid] ?? 0;
        const shipCargoQty = profile.cargo[cid] ?? 0;
        const shipTotalQty = cid === 'fuel' ? shipCargoQty + fuelHold : shipCargoQty;
        const canStock = shipCargoQty > 0 && totalStored < station.storageCap;
        const canTake = stQty > 0 && (canFitInCargo(profile, 'commodity', cid, 1).ok || (cid === 'fuel' && fuelHold < hull.fuelHoldCap));

        return `
          <tr>
            <td>
              <div class="market-item-cell">
                ${renderItemIconHtml('commodity', cid, 34, def.rarity)}
                <div style="min-width:0;">
                  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:4px;">
                    <strong style="color:${rmeta.text}; font-size:12px;">${def.name}</strong>
                    ${renderMiniShapeHtml(def.shape, def.rarity)}
                  </div>
                  <div style="font-size:10px; color:#94a3b8;">
                    Base ${def.basePrice} CR &bull; Ship: <strong style="color:#7dd3fc;">${shipCargoQty}</strong>${cid === 'fuel' && fuelHold > 0 ? ` (+${fuelHold} FH)` : ''}
                  </div>
                </div>
              </div>
            </td>
            <td>
              <strong style="color:#fde68a; font-size:13px;">x${stQty}</strong>
            </td>
            <td>
              <div class="btn-row">
                <button class="pixel-btn primary btn-st-stock" data-cid="${cid}" data-qty="1" ${!canStock ? 'disabled' : ''}>+1</button>
                ${shipCargoQty > 1 ? `<button class="pixel-btn primary btn-st-stock" data-cid="${cid}" data-qty="${shipCargoQty}" ${!canStock ? 'disabled' : ''}>ALL</button>` : ''}
                ${cid === 'fuel' && fuelHold > 0 ? `<button class="pixel-btn btn-st-stock-fh" data-qty="1" ${totalStored >= station.storageCap ? 'disabled' : ''}>+FH</button>` : ''}
                <button class="pixel-btn gold btn-st-take" data-cid="${cid}" data-qty="1" ${!canTake ? 'disabled' : ''}>-1</button>
                ${stQty > 1 ? `<button class="pixel-btn gold btn-st-take" data-cid="${cid}" data-qty="${stQty}" ${!canTake ? 'disabled' : ''}>TAKE</button>` : ''}
              </div>
            </td>
            <td>
              <div style="display:flex; flex-direction:column; gap:4px;">
                <div class="price-step-group">
                  <button class="pixel-btn order-toggle-btn ${order.buyEnabled ? 'on' : 'off'} btn-ord-com-toggle" data-cid="${cid}" data-side="buy">
                    ${order.buyEnabled ? 'BUY ON' : 'BUY OFF'}
                  </button>
                  <button class="pixel-btn price-step-btn btn-ord-com-step" data-cid="${cid}" data-side="buy" data-delta="-5">-</button>
                  <span class="price-readout">${order.buyPrice} CR</span>
                  <button class="pixel-btn price-step-btn btn-ord-com-step" data-cid="${cid}" data-side="buy" data-delta="5">+</button>
                </div>
              </div>
            </td>
            <td>
              <div style="display:flex; flex-direction:column; gap:4px;">
                <div class="price-step-group">
                  <button class="pixel-btn order-toggle-btn ${order.sellEnabled ? 'on' : 'off'} btn-ord-com-toggle" data-cid="${cid}" data-side="sell">
                    ${order.sellEnabled ? 'SELL ON' : 'SELL OFF'}
                  </button>
                  <button class="pixel-btn price-step-btn btn-ord-com-step" data-cid="${cid}" data-side="sell" data-delta="-5">-</button>
                  <span class="price-readout" style="color:#4ade80;">${order.sellPrice} CR</span>
                  <button class="pixel-btn price-step-btn btn-ord-com-step" data-cid="${cid}" data-side="sell" data-delta="5">+</button>
                </div>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    contentHtml = `
      <div class="service-bar" style="padding:8px 10px;">
        <span style="font-size:11px; color:#cbd5e1;">
          <strong>STATION WAREHOUSE:</strong> ${totalStored} / ${station.storageCap} Units &bull; Configure what NPC traders buy/sell and transfer stock freely.
        </span>
        <div class="btn-row">
          <button id="btn-st-stock-ores" class="pixel-btn primary" ${(profile.cargo.ore ?? 0) + (profile.cargo.crystals ?? 0) <= 0 ? 'disabled' : ''}>STOCK SHIP ORES</button>
          <button id="btn-st-take-all" class="pixel-btn gold" ${totalStored <= 0 ? 'disabled' : ''}>TAKE ALL TO HOLD</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="market-table">
          <thead>
            <tr>
              <th>COMMODITY</th>
              <th>STATION STOCK</th>
              <th>TRANSFER (SHIP &harr; BASE)</th>
              <th>NPC BUY ORDER (WE PAY)</th>
              <th>NPC SELL ORDER (WE CHARGE)</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  } else {
    // Equipment Parts & Hulls tab
    const bays = ensureEquipmentBays(profile);
    const cargoParts = (profile.cargoGrid ?? []).filter((it) => it.kind === 'part' && PARTS[it.itemId]);
    const fittedParts: Array<{ bayId: string; bayLabel: string; item: CargoGridItem }> = [];
    for (const b of hull.equipmentBays) {
      for (const it of bays[b.id] ?? []) {
        if (it.kind === 'part' && PARTS[it.itemId]) {
          fittedParts.push({ bayId: b.id, bayLabel: b.label, item: it });
        }
      }
    }

    const relevantPartIds = new Set<string>([
      ...Object.keys(station.storedParts ?? {}).filter((pid) => (station.storedParts?.[pid] ?? 0) > 0),
      ...Object.keys(station.partOrders ?? {}),
      ...cargoParts.map((c) => c.itemId),
      ...Object.keys(PARTS),
    ]);

    const partRows = Array.from(relevantPartIds)
      .filter((pid) => Boolean(PARTS[pid]))
      .map((pid) => {
        const p = PARTS[pid];
        const rmeta = RARITY_META[p.rarity];
        const stQty = station.storedParts?.[pid] ?? 0;
        const cargoMatch = cargoParts.find((c) => c.itemId === pid);
        const shipQty = cargoParts.filter((c) => c.itemId === pid).length;
        const order = station.partOrders?.[pid] ?? getDefaultPartOrder(pid);
        const canTake = stQty > 0 && canFitInCargo(profile, 'part', pid, 1).ok;
        const step = Math.max(10, Math.round(p.price * 0.05));
        const statStr = formatPartStatChips(pid);

        return `
          <tr>
            <td>
              <div class="market-item-cell">
                ${renderItemIconHtml('part', pid, 34, p.rarity)}
                <div style="min-width:0;">
                  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:4px;">
                    <strong style="color:${rmeta.text}; font-size:12px;">${p.name}</strong>
                    <span class="tag cyan" style="font-size:9px;">${p.slot.toUpperCase()} T${p.tier}</span>
                    ${renderMiniShapeHtml(p.shape, p.rarity)}
                  </div>
                  <div style="font-size:10px; color:#94a3b8;">
                    ${statStr ? `${statStr} &bull; ` : ''}Retail ${p.price} CR &bull; Hold: ${shipQty}
                  </div>
                </div>
              </div>
            </td>
            <td><strong style="color:#fde68a;">x${stQty}</strong></td>
            <td>
              <div class="btn-row">
                <button class="pixel-btn primary btn-pt-stock" data-pid="${pid}" data-uid="${cargoMatch?.uid ?? ''}" ${!cargoMatch ? 'disabled' : ''}>STOCK 1</button>
                <button class="pixel-btn gold btn-pt-take" data-pid="${pid}" ${!canTake ? 'disabled' : ''}>TAKE 1</button>
              </div>
            </td>
            <td>
              <div class="price-step-group">
                <button class="pixel-btn order-toggle-btn ${order.buyEnabled ? 'on' : 'off'} btn-ord-part-toggle" data-pid="${pid}" data-side="buy">
                  ${order.buyEnabled ? 'BUY ON' : 'BUY OFF'}
                </button>
                <button class="pixel-btn price-step-btn btn-ord-part-step" data-pid="${pid}" data-side="buy" data-delta="${-step}">-</button>
                <span class="price-readout">${order.buyPrice}</span>
                <button class="pixel-btn price-step-btn btn-ord-part-step" data-pid="${pid}" data-side="buy" data-delta="${step}">+</button>
              </div>
            </td>
            <td>
              <div class="price-step-group">
                <button class="pixel-btn order-toggle-btn ${order.sellEnabled ? 'on' : 'off'} btn-ord-part-toggle" data-pid="${pid}" data-side="sell">
                  ${order.sellEnabled ? 'SELL ON' : 'SELL OFF'}
                </button>
                <button class="pixel-btn price-step-btn btn-ord-part-step" data-pid="${pid}" data-side="sell" data-delta="${-step}">-</button>
                <span class="price-readout" style="color:#4ade80;">${order.sellPrice}</span>
                <button class="pixel-btn price-step-btn btn-ord-part-step" data-pid="${pid}" data-side="sell" data-delta="${step}">+</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    const hullCards = (Object.keys(HULLS) as HullId[])
      .map((hid) => {
        const h = HULLS[hid];
        const stQty = station.storedHulls?.[hid] ?? 0;
        const isCurrent = profile.hullId === hid;
        const order = station.hullOrders?.[hid] ?? getDefaultHullOrder(hid);
        const marketVal = getHullMarketValue(hid);
        const step = Math.max(50, Math.round(marketVal * 0.05));

        const excessParts: string[] = [];
        (Object.keys(h.slots) as SlotType[]).forEach((slot) => {
          const eq = profile.equipped[slot] ?? [];
          if (eq.length > h.slots[slot]) {
            excessParts.push(...eq.slice(h.slots[slot]));
          }
        });
        const fitOk = isCurrent ? false : canFitAllItemsInHull(profile, hid, excessParts).ok;

        return `
          <div class="item-card ${stQty > 0 ? 'equipped' : ''}">
            <div class="card-head-with-icon">
              ${renderHullIconHtml(hid, 46)}
              <div style="flex:1; min-width:0;">
                <div class="item-head">
                  <span>${h.name}</span>
                  <span class="tag gold">HANGAR x${stQty}</span>
                </div>
                <div style="font-size:10px; color:#94a3b8; margin-top:3px;">
                  ${h.cargoCols}×${h.cargoRows} Grid &bull; ${h.maxMass}t &bull; Est. Value ${marketVal} CR
                </div>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:5px; margin-top:4px;">
              <div class="price-step-group" style="justify-content:space-between;">
                <button class="pixel-btn order-toggle-btn ${order.sellEnabled ? 'on' : 'off'} btn-ord-hull-toggle" data-hid="${hid}" data-side="sell">
                  ${order.sellEnabled ? 'NPC SELL ON' : 'NPC SELL OFF'}
                </button>
                <div class="price-step-group">
                  <button class="pixel-btn price-step-btn btn-ord-hull-step" data-hid="${hid}" data-side="sell" data-delta="${-step}">-</button>
                  <span class="price-readout" style="color:#4ade80;">${order.sellPrice} CR</span>
                  <button class="pixel-btn price-step-btn btn-ord-hull-step" data-hid="${hid}" data-side="sell" data-delta="${step}">+</button>
                </div>
              </div>
              <div class="price-step-group" style="justify-content:space-between;">
                <button class="pixel-btn order-toggle-btn ${order.buyEnabled ? 'on' : 'off'} btn-ord-hull-toggle" data-hid="${hid}" data-side="buy">
                  ${order.buyEnabled ? 'NPC BUY ON' : 'NPC BUY OFF'}
                </button>
                <div class="price-step-group">
                  <button class="pixel-btn price-step-btn btn-ord-hull-step" data-hid="${hid}" data-side="buy" data-delta="${-step}">-</button>
                  <span class="price-readout">${order.buyPrice} CR</span>
                  <button class="pixel-btn price-step-btn btn-ord-hull-step" data-hid="${hid}" data-side="buy" data-delta="${step}">+</button>
                </div>
              </div>
            </div>
            <div class="item-foot">
              <span class="tag ${isCurrent ? 'cyan' : ''}">${isCurrent ? 'ACTIVE SHIP' : fitOk ? 'READY TO SWAP' : stQty > 0 ? 'CARGO TOO HEAVY' : 'CRAFT IN FOUNDRY'}</span>
              <button class="pixel-btn primary btn-swap-hull" data-hid="${hid}" ${isCurrent || stQty <= 0 || !fitOk ? 'disabled' : ''}>
                ${isCurrent ? 'PILOTING' : 'SWAP HULL'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const fittedBarHtml =
      fittedParts.length > 0
        ? `
          <div class="service-bar" style="padding:8px 10px;">
            <span style="font-size:11px; color:#cbd5e1;"><strong>STOW FITTED GEAR TO STATION:</strong></span>
            <div class="btn-row">
              ${fittedParts
                .map(
                  ({ bayId, bayLabel, item }) => `
                  <button class="pixel-btn btn-pt-stock-fitted" data-pid="${item.itemId}" data-uid="${item.uid}" data-bay="${bayId}">
                    ${PARTS[item.itemId].name} (${bayLabel})
                  </button>`
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    contentHtml = `
      <div style="font-size:12px; color:#38bdf8; font-weight:700;">STARSHIP HULL HANGAR &amp; HULL TRADE ORDERS</div>
      <div class="card-grid">${hullCards}</div>
      ${fittedBarHtml}
      <div style="font-size:12px; color:#5eead4; font-weight:700; margin-top:4px;">EQUIPMENT INVENTORY &amp; NPC PART ORDERS</div>
      <div style="overflow-x:auto;">
        <table class="market-table">
          <thead>
            <tr>
              <th>EQUIPMENT PART</th>
              <th>IN BASE</th>
              <th>TRANSFER</th>
              <th>NPC BUY ORDER</th>
              <th>NPC SELL ORDER</th>
            </tr>
          </thead>
          <tbody>${partRows}</tbody>
        </table>
      </div>
    `;
  }

  container.innerHTML = `
    ${renderTreasuryBarHtml(station, profile)}
    ${subTabsHtml}
    ${contentHtml}
  `;

  bindTreasuryBarEvents(container, station.id, cb);

  container.querySelectorAll('[data-ps-trtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      uiState.tradeSubTab = (btn as HTMLElement).dataset.psTrtab as PlayerStationUIState['tradeSubTab'];
      cb.onRerender();
    });
  });

  container.querySelector('#btn-st-stock-ores')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onStockAllOresToStation(station.id);
  });
  container.querySelector('#btn-st-take-all')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onCollectAllResources(station.id);
  });
  container.querySelectorAll('.btn-st-stock').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onTransferCommodity(station.id, el.dataset.cid as CommodityId, Number(el.dataset.qty ?? 1), 'to_station');
    });
  });
  container.querySelectorAll('.btn-st-stock-fh').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onStockFuelFromHold(station.id, Number(el.dataset.qty ?? 1));
    });
  });
  container.querySelectorAll('.btn-st-take').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onTransferCommodity(station.id, el.dataset.cid as CommodityId, Number(el.dataset.qty ?? 1), 'to_ship');
    });
  });
  container.querySelectorAll('.btn-ord-com-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      const cid = el.dataset.cid as CommodityId;
      const order = station.commodityOrders?.[cid] ?? getDefaultCommodityOrder(cid);
      cb.onClickSfx();
      if (el.dataset.side === 'buy') {
        cb.onSetCommodityOrder(station.id, cid, { buyEnabled: !order.buyEnabled });
      } else {
        cb.onSetCommodityOrder(station.id, cid, { sellEnabled: !order.sellEnabled });
      }
    });
  });
  container.querySelectorAll('.btn-ord-com-step').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      const cid = el.dataset.cid as CommodityId;
      const delta = Number(el.dataset.delta ?? 0);
      const order = station.commodityOrders?.[cid] ?? getDefaultCommodityOrder(cid);
      cb.onClickSfx();
      if (el.dataset.side === 'buy') {
        cb.onSetCommodityOrder(station.id, cid, { buyPrice: Math.max(5, order.buyPrice + delta) });
      } else {
        cb.onSetCommodityOrder(station.id, cid, { sellPrice: Math.max(5, order.sellPrice + delta) });
      }
    });
  });

  // Parts & Hulls events
  container.querySelectorAll('.btn-pt-stock').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onTransferPart(station.id, el.dataset.pid!, 'to_station', el.dataset.uid || undefined);
    });
  });
  container.querySelectorAll('.btn-pt-stock-fitted').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onTransferPart(station.id, el.dataset.pid!, 'to_station', el.dataset.uid, el.dataset.bay);
    });
  });
  container.querySelectorAll('.btn-pt-take').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onTransferPart(station.id, el.dataset.pid!, 'to_ship');
    });
  });
  container.querySelectorAll('.btn-ord-part-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      const pid = el.dataset.pid!;
      const order = station.partOrders?.[pid] ?? getDefaultPartOrder(pid);
      cb.onClickSfx();
      if (el.dataset.side === 'buy') {
        cb.onSetPartOrder(station.id, pid, { buyEnabled: !order.buyEnabled });
      } else {
        cb.onSetPartOrder(station.id, pid, { sellEnabled: !order.sellEnabled });
      }
    });
  });
  container.querySelectorAll('.btn-ord-part-step').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      const pid = el.dataset.pid!;
      const delta = Number(el.dataset.delta ?? 0);
      const order = station.partOrders?.[pid] ?? getDefaultPartOrder(pid);
      cb.onClickSfx();
      if (el.dataset.side === 'buy') {
        cb.onSetPartOrder(station.id, pid, { buyPrice: Math.max(20, order.buyPrice + delta) });
      } else {
        cb.onSetPartOrder(station.id, pid, { sellPrice: Math.max(20, order.sellPrice + delta) });
      }
    });
  });
  container.querySelectorAll('.btn-swap-hull').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onSwapHull(station.id, el.dataset.hid as HullId);
    });
  });
  container.querySelectorAll('.btn-ord-hull-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      const hid = el.dataset.hid as HullId;
      const order = station.hullOrders?.[hid] ?? getDefaultHullOrder(hid);
      cb.onClickSfx();
      if (el.dataset.side === 'buy') {
        cb.onSetHullOrder(station.id, hid, { buyEnabled: !order.buyEnabled });
      } else {
        cb.onSetHullOrder(station.id, hid, { sellEnabled: !order.sellEnabled });
      }
    });
  });
  container.querySelectorAll('.btn-ord-hull-step').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      const hid = el.dataset.hid as HullId;
      const delta = Number(el.dataset.delta ?? 0);
      const order = station.hullOrders?.[hid] ?? getDefaultHullOrder(hid);
      cb.onClickSfx();
      if (el.dataset.side === 'buy') {
        cb.onSetHullOrder(station.id, hid, { buyPrice: Math.max(100, order.buyPrice + delta) });
      } else {
        cb.onSetHullOrder(station.id, hid, { sellPrice: Math.max(100, order.sellPrice + delta) });
      }
    });
  });
}

export function renderPlayerStationFoundryPanel(
  container: HTMLElement,
  station: PlayerStationDef,
  profile: PlayerProfile,
  uiState: PlayerStationUIState,
  cb: PlayerStationUICallbacks
): void {
  hydratePlayerStation(station);
  const miningLv = station.modules.mining ?? 0;
  const foundryLv = station.modules.foundry ?? 0;
  const totalStored = getTotalStationStored(station);
  const activeDrones = miningLv > 0 ? miningLv + (station.extraMiningDrones ?? 0) : 0;

  const stOre = station.storedResources.ore ?? 0;
  const stCrys = station.storedResources.crystals ?? 0;
  const stFuel = station.storedResources.fuel ?? 0;
  const shipOre = profile.cargo.ore ?? 0;
  const shipCrys = profile.cargo.crystals ?? 0;

  const queue = station.productionQueue ?? [];
  const activeJob = queue[0];
  const activeRecipe = activeJob ? FOUNDRY_RECIPES.find((r) => r.id === activeJob.recipeId) : undefined;
  const activePct = activeJob
    ? Math.min(100, Math.max(0, Math.round(((activeJob.totalSec - activeJob.remainingSec) / Math.max(0.1, activeJob.totalSec)) * 100)))
    : 0;

  const queueHtml =
    queue.length === 0
      ? `<div style="font-size:11px; color:#94a3b8;">Production queue idle. Select a refining or manufacturing blueprint below!</div>`
      : `
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${queue
            .map((job, idx) => {
              const rec = FOUNDRY_RECIPES.find((r) => r.id === job.recipeId);
              const pct = Math.min(100, Math.max(0, Math.round(((job.totalSec - job.remainingSec) / Math.max(0.1, job.totalSec)) * 100)));
              return `
                <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; background:#091022; border:1px solid ${idx === 0 ? '#fb923c' : '#26395c'}; padding:6px 8px;">
                  <strong style="font-size:11px; color:${idx === 0 ? '#fdba74' : '#cbd5e1'};">${idx === 0 ? 'ACTIVE:' : `#${idx + 1}:`} ${rec?.name ?? job.recipeId}</strong>
                  ${
                    idx === 0
                      ? `<div class="foundry-progress-track"><div id="foundry-active-fill" class="foundry-progress-fill" style="width:${pct}%;"></div></div>
                         <span id="foundry-active-sec" style="font-size:11px; color:#fde68a; min-width:44px;">${Math.max(0, job.remainingSec).toFixed(1)}s</span>`
                      : `<span class="tag">${job.totalSec}s</span>`
                  }
                  <button class="pixel-btn order-toggle-btn ${job.repeat ? 'on' : 'off'} btn-job-repeat" data-jid="${job.id}">
                    ${job.repeat ? 'AUTO: ON' : 'AUTO: OFF'}
                  </button>
                  <button class="pixel-btn danger btn-job-cancel" data-jid="${job.id}" style="padding:3px 8px; font-size:10px;">CANCEL</button>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

  const recipeMatchesFilter = (r: FoundryRecipeDef): boolean => {
    if (uiState.foundryFilter === 'all') return true;
    return r.category === uiState.foundryFilter;
  };

  const isRecipeUnlocked = (r: FoundryRecipeDef): boolean => {
    return r.reqModules.some((m) => (station.modules[m] ?? 0) >= r.reqLevel);
  };

  const renderRecipeIcon = (r: FoundryRecipeDef): string => {
    if (r.outputKind === 'commodity') {
      return renderItemIconHtml('commodity', r.outputId, 38, COMMODITIES[r.outputId as CommodityId]?.rarity ?? 'common');
    }
    if (r.outputKind === 'part') {
      return renderItemIconHtml('part', r.outputId, 38, PARTS[r.outputId]?.rarity ?? 'common');
    }
    if (r.outputKind === 'hull') {
      return renderHullIconHtml(r.outputId as HullId, 38);
    }
    return renderItemIconHtml('part', 'dr_mining', 38, 'uncommon');
  };

  const recipeCards = FOUNDRY_RECIPES.filter(recipeMatchesFilter)
    .map((r) => {
      const unlocked = isRecipeUnlocked(r);
      const droneCapReached = r.outputKind === 'station_drone' && (station.extraMiningDrones ?? 0) >= 3;
      const inputEntries = Object.entries(r.inputs) as Array<[CommodityId, number]>;
      let hasInStation = true;
      let hasWithShip = true;
      for (const [cid, req] of inputEntries) {
        const stHave = station.storedResources[cid] ?? 0;
        const shHave = profile.cargo[cid] ?? 0;
        if (stHave < req) hasInStation = false;
        if (stHave + shHave < req) hasWithShip = false;
      }
      const inputBadges = inputEntries
        .map(([cid, req]) => {
          const stHave = station.storedResources[cid] ?? 0;
          const ok = stHave >= req;
          return `<span class="tag ${ok ? 'green' : 'red'}">${req} ${COMMODITIES[cid].name} (Base: ${stHave})</span>`;
        })
        .join(' ');
      const reqText = `${r.reqModules.map((m) => `${STATION_MODULES[m].shortName} Lv${r.reqLevel}`).join(' or ')}`;

      return `
        <div class="item-card ${unlocked ? '' : ''}" style="${unlocked ? '' : 'opacity:0.65;'}">
          <div class="card-head-with-icon">
            ${renderRecipeIcon(r)}
            <div style="flex:1; min-width:0;">
              <div class="item-head">
                <span style="color:#fdba74;">${r.name}${r.outputQty > 1 ? ` ×${r.outputQty}` : ''}</span>
                <span class="tag cyan">${r.craftSeconds}s</span>
              </div>
              <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:4px;">
                ${inputBadges}
              </div>
            </div>
          </div>
          <div class="item-desc">${r.description}</div>
          <div class="item-foot">
            <span class="tag ${unlocked ? 'green' : 'red'}">${unlocked ? reqText : `REQ: ${reqText}`}</span>
            <div class="btn-row">
              ${
                droneCapReached
                  ? '<span class="tag gold">MAX DRONES (+3)</span>'
                  : `
                    <button class="pixel-btn primary btn-queue-recipe" data-rid="${r.id}" data-pull="0" ${!unlocked || !hasInStation ? 'disabled' : ''}>
                      QUEUE
                    </button>
                    ${
                      !hasInStation && hasWithShip && unlocked
                        ? `<button class="pixel-btn gold btn-queue-recipe" data-rid="${r.id}" data-pull="1">STOCK &amp; QUEUE</button>`
                        : ''
                    }
                  `
              }
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="service-bar">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
        <strong style="color:#fbbf24;">WAREHOUSE &amp; MINING DEPOT</strong>
        <span class="tag cyan">STOCK: ${totalStored}/${station.storageCap}</span>
        <span class="tag">ORE ${stOre}</span>
        <span class="tag">CRYSTALS ${stCrys}</span>
        <span class="tag gold">FUEL CELLS ${stFuel}</span>
        ${miningLv > 0 ? `<span class="tag green">${activeDrones} MINING DRONES ACTIVE</span>` : `<span class="tag">NO MINING DEPOT</span>`}
      </div>
      <div class="btn-row">
        <button id="btn-fnd-stock-ores" class="pixel-btn primary" ${shipOre + shipCrys <= 0 || totalStored >= station.storageCap ? 'disabled' : ''}>
          STOCK SHIP ORES (${shipOre + shipCrys})
        </button>
        <button id="btn-fnd-take-all" class="pixel-btn gold" ${totalStored <= 0 ? 'disabled' : ''}>
          TAKE ALL TO SHIP
        </button>
      </div>
    </div>

    ${
      foundryLv <= 0 && miningLv <= 0
        ? `
          <div class="service-bar" style="border-color:#fb923c;">
            <span><strong>FOUNDRY OR MINING DEPOT REQUIRED:</strong> Install a <strong>Foundry &amp; Refinery</strong> or <strong>Mining Depot</strong> under Command to refine Fuel Cells, Mining Drones, Equipment, and Hulls.</span>
            <button id="btn-go-cmd-mods" class="pixel-btn primary">GO TO COMMAND</button>
          </div>
        `
        : ''
    }

    <div class="ps-treasury-card" style="border-color:#fb923c;">
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px;">
        <span style="font-size:12px; color:#fb923c; font-weight:700;">
          PRODUCTION QUEUE ${foundryLv > 0 ? `(FOUNDRY LV${foundryLv})` : '(MINING DRONE BAY)'}
        </span>
        <button id="btn-fnd-repeat-mode" class="pixel-btn order-toggle-btn ${uiState.foundryRepeat ? 'on' : 'off'}">
          QUEUE AUTO-REPEAT: ${uiState.foundryRepeat ? 'ON' : 'OFF'}
        </button>
      </div>
      ${queueHtml}
    </div>

    <div class="subtab-bar">
      <button class="pixel-btn ${uiState.foundryFilter === 'all' ? 'primary' : ''}" data-fnd-flt="all">ALL BLUEPRINTS</button>
      <button class="pixel-btn ${uiState.foundryFilter === 'refine' ? 'primary' : ''}" data-fnd-flt="refine">FUEL &amp; MATERIALS</button>
      <button class="pixel-btn ${uiState.foundryFilter === 'drone' ? 'primary' : ''}" data-fnd-flt="drone">MINING &amp; DRONES</button>
      <button class="pixel-btn ${uiState.foundryFilter === 'equipment' ? 'primary' : ''}" data-fnd-flt="equipment">SHIP PARTS</button>
      <button class="pixel-btn ${uiState.foundryFilter === 'hull' ? 'primary' : ''}" data-fnd-flt="hull">SHIP HULLS</button>
    </div>

    <div class="card-grid">${recipeCards}</div>
  `;

  if (activeJob && activeRecipe) {
    const fill = container.querySelector('#foundry-active-fill') as HTMLElement | null;
    if (fill) fill.style.width = `${activePct}%`;
  }

  container.querySelector('#btn-go-cmd-mods')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onSwitchTab('overview');
  });
  container.querySelector('#btn-fnd-stock-ores')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onStockAllOresToStation(station.id);
  });
  container.querySelector('#btn-fnd-take-all')?.addEventListener('click', () => {
    cb.onClickSfx();
    cb.onCollectAllResources(station.id);
  });
  container.querySelector('#btn-fnd-repeat-mode')?.addEventListener('click', () => {
    cb.onClickSfx();
    uiState.foundryRepeat = !uiState.foundryRepeat;
    cb.onRerender();
  });
  container.querySelectorAll('[data-fnd-flt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      uiState.foundryFilter = (btn as HTMLElement).dataset.fndFlt as PlayerStationUIState['foundryFilter'];
      cb.onRerender();
    });
  });
  container.querySelectorAll('.btn-queue-recipe').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn as HTMLElement;
      cb.onClickSfx();
      cb.onQueueFoundryRecipe(station.id, el.dataset.rid!, uiState.foundryRepeat, el.dataset.pull === '1');
    });
  });
  container.querySelectorAll('.btn-job-cancel').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onCancelFoundryJob(station.id, (btn as HTMLElement).dataset.jid!);
    });
  });
  container.querySelectorAll('.btn-job-repeat').forEach((btn) => {
    btn.addEventListener('click', () => {
      cb.onClickSfx();
      cb.onToggleFoundryJobRepeat(station.id, (btn as HTMLElement).dataset.jid!);
    });
  });
}

export function renderPlayerStationSecuritySummaryHtml(station: PlayerStationDef): string {
  const milLv = station.modules.military ?? 0;
  if (milLv <= 0) {
    return `
      <div class="service-bar" style="border-color:#f43f5e;">
        <span><strong>MILITARY BASE REQUIRED:</strong> Install a Military Base module under Command to mount defense turrets, deploy patrol fighters, earn pirate bounties, and unlock defense contracts.</span>
        <button id="btn-sec-go-cmd" class="pixel-btn primary">GO TO COMMAND</button>
      </div>
    `;
  }
  const patrolCount = milLv;
  const turretCount = milLv;
  const cleared = station.piratesCleared ?? 0;
  const bounties = station.defenseBountiesEarned ?? 0;
  return `
    <div class="service-bar" style="border-color:#f43f5e;">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
        <strong style="color:#fb7185;">STATION DEFENSE GRID (LV${milLv})</strong>
        <span class="tag red">${turretCount} TURRET${turretCount > 1 ? 'S' : ''}</span>
        <span class="tag cyan">${patrolCount} PATROL FIGHTER${patrolCount > 1 ? 'S' : ''}</span>
        <span class="tag green">${cleared} PIRATES CLEARED</span>
        <span class="tag gold">+${bounties} CR BOUNTIES EARNED</span>
      </div>
      <button id="btn-sec-sweep" class="pixel-btn danger">DEPLOY SECURITY SWEEP</button>
    </div>
  `;
}

export function getShipyardCanSwapInfo(profile: PlayerProfile, targetHull: HullId): { ok: boolean; reason?: string } {
  const h = HULLS[targetHull];
  const excessParts: string[] = [];
  (Object.keys(h.slots) as SlotType[]).forEach((slot) => {
    const eq = profile.equipped[slot] ?? [];
    if (eq.length > h.slots[slot]) {
      excessParts.push(...eq.slice(h.slots[slot]));
    }
  });
  return canFitAllItemsInHull(profile, targetHull, excessParts);
}

export function getCargoMassSafe(profile: PlayerProfile): number {
  return getCargoMass(profile.cargoGrid ?? []);
}
