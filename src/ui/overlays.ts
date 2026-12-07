import {
  RARITY_META,
  canFitAllItemsInHull,
  canFitInCargo,
  ensureEquipmentBays,
  ensureFuelHold,
  formatShapeLabel,
  getCargoGridCellsUsed,
  getCargoMass,
  getCargoPartCount,
  getItemMeta,
} from '../cargoGrid';
import {
  COMMODITIES,
  CREW_ROSTER,
  FACTIONS,
  HULLS,
  PARTS,
  STATION_MODULES,
  STATION_MODULE_LIST,
  computeShipStats,
  generateHubContracts,
  getMarketCommodityPrice,
  getPartSellPrice,
  getShipyardPartsForLevel,
} from '../data';
import {
  CargoGridItem,
  CommodityId,
  ContractDef,
  EquipmentBayDef,
  FactionId,
  HullId,
  OrbitTierDef,
  OrbitTierId,
  PlanetDef,
  PlayerProfile,
  PlayerStationDef,
  SlotType,
  StarSystemDef,
  StarSystemId,
  StationDef,
  StationModuleId,
  StationTradeOrder,
  WaypointTarget,
} from '../types';
import { bindFuelHoldEvents, renderFuelHoldHtml } from './fuelHoldUI';
import {
  getItemIconDataUrl,
  renderCrewIconHtml,
  renderHullIconHtml,
  renderItemIconHtml,
  renderMiniShapeHtml,
} from './icons';
import { LiveStationPos, NavigationMapState, renderNavigationMap } from './mapOverlay';
import {
  PlayerStationUIState,
  renderPlayerStationFoundryPanel,
  renderPlayerStationOverviewPanel,
  renderPlayerStationSecuritySummaryHtml,
  renderPlayerStationTradePanel,
} from './playerStationUI';
import { ShipChassisUIState, formatPartStatChips, renderShipChassisPanel } from './shipChassisUI';

export type BuildStationTarget =
  | { kind: 'orbit'; planet: PlanetDef; tier: OrbitTierDef }
  | { kind: 'deep_space'; system: StarSystemDef; x: number; y: number };

export interface OverlayCallbacks {
  onLaunchGame: (fresh: boolean) => void;
  onCloseModal: () => void;
  onClickSfx: () => void;
  onProfileMutated: () => void;
  onRepairShip: (cost: number) => void;
  onRefuelShip: (cost: number) => void;
  onBuyPart: (partId: string, price: number) => void;
  onSellCargoPart: (uid: string, price: number) => void;
  onSellEquippedPart: (bayId: string, uid: string, price: number) => void;
  onStowEquippedPart: (bayId: string, uid: string) => void;
  onEquipPart: (partId: string, slot: SlotType, cargoUid?: string) => void;
  onUnequipSlot: (slot: SlotType, index: number) => void;
  onBuyHull: (hullId: HullId, netCost: number) => void;
  onBuyCommodity: (commodity: CommodityId, qty: number, unitPrice: number) => void;
  onSellCommodity: (commodity: CommodityId, qty: number, unitPrice: number) => void;
  onRecycleItem: (uid: string) => void;
  onJettisonItem: (uid: string, qty: number) => void;
  onUseFuelHoldCell: () => void;
  onToggleAutoRefuel: () => void;
  onStoreFuelInHold: (uid?: string) => void;
  onUnloadFuelFromHold: () => void;
  onCargoGridChanged: () => void;
  onAcceptContract: (contract: ContractDef) => void;
  onTurnInContract: (contractId: string) => void;
  onHireCrew: (crewId: string) => void;
  onPlanetHarvestComplete: (commodity: CommodityId, qty: number, fuelCost: number) => void;
  onRespawnTow: () => void;
  onFreshRun: () => void;
  onSetWaypoint: (wp: WaypointTarget | null) => void;
  onWarpToSystem: (targetSystemId: StarSystemId, viaGate: boolean) => void;
  onBuildPlayerStation: (
    target: { kind: 'orbit'; planetId: string; tier: OrbitTierId } | { kind: 'deep_space'; x: number; y: number },
    name: string,
    moduleId: StationModuleId,
    useMaterials: boolean
  ) => void;
  onUpgradePlayerStationModule: (stationId: string, moduleId: StationModuleId, useMaterials: boolean) => void;
  onCollectStationProfits: (stationId: string) => void;
  onTransferProfitsToFund: (stationId: string) => void;
  onDepositStationFund: (stationId: string, amount: number) => void;
  onWithdrawStationFund: (stationId: string, amount: number) => void;
  onTransferStationCommodity: (
    stationId: string,
    commodity: CommodityId,
    qty: number,
    dir: 'to_station' | 'to_ship'
  ) => void;
  onStockFuelFromHoldToStation: (stationId: string, qty: number) => void;
  onTransferStationPart: (
    stationId: string,
    partId: string,
    dir: 'to_station' | 'to_ship',
    cargoUid?: string,
    bayId?: string
  ) => void;
  onSwapStationHull: (stationId: string, hullId: HullId) => void;
  onSetStationCommodityOrder: (stationId: string, commodity: CommodityId, patch: Partial<StationTradeOrder>) => void;
  onSetStationPartOrder: (stationId: string, partId: string, patch: Partial<StationTradeOrder>) => void;
  onSetStationHullOrder: (stationId: string, hullId: HullId, patch: Partial<StationTradeOrder>) => void;
  onQueueFoundryRecipe: (stationId: string, recipeId: string, repeat: boolean, pullFromShip: boolean) => void;
  onCancelFoundryJob: (stationId: string, jobId: string) => void;
  onToggleFoundryJobRepeat: (stationId: string, jobId: string) => void;
  onStockAllOresToStation: (stationId: string) => void;
  onRefuelFromStationStock: (stationId: string) => void;
  onCollectStationResources: (stationId: string, commodity?: CommodityId) => void;
  onRenamePlayerStation: (stationId: string, newName: string) => void;
  onDispatchDefenseSweep: (stationId: string) => void;
}

export class GameOverlayUI {
  private root: HTMLElement;
  private cb: OverlayCallbacks;
  private stationTab: 'market' | 'shipyard' | 'contracts' | 'crew' = 'market';
  private playerStationTab: 'overview' | 'market' | 'foundry' | 'shipyard' | 'security' = 'overview';
  private playerStationUiState: PlayerStationUIState = {
    tradeSubTab: 'commodities',
    foundryFilter: 'all',
    foundryRepeat: false,
  };
  private planetTab: 'harvest' | 'city_market' | 'city_contracts' | 'city_services' = 'harvest';
  private marketTab: 'commodities' | 'equipment' = 'commodities';
  private mapUiState: NavigationMapState = {
    tab: 'system',
    selectedBodyId: 'gate_sol',
    selectedSystemId: 'proxima',
  };
  private hubContracts = new Map<string, ContractDef[]>();
  private cargoGridCleanup: (() => void) | null = null;
  private chassisUiState: ShipChassisUIState = {
    selectedZone: 'cargo',
    selectedUid: null,
    statusMsg: '',
  };

  // Interactive planetary surface harvest state
  private harvestActive = false;
  private harvestZoneIdx = 0;
  private harvestCursor = 0;
  private harvestDir = 1;
  private harvestRaf = 0;
  private harvestResultMsg = '';

  constructor(cb: OverlayCallbacks) {
    const el = document.getElementById('ui-overlay');
    if (!el) throw new Error('Missing #ui-overlay');
    this.root = el;
    this.cb = cb;
  }

  private cleanupCargoGrid(): void {
    if (this.cargoGridCleanup) {
      this.cargoGridCleanup();
      this.cargoGridCleanup = null;
    }
  }

  public clear(): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    this.root.innerHTML = '';
  }

  private stopHarvestLoop(): void {
    if (this.harvestRaf) {
      cancelAnimationFrame(this.harvestRaf);
      this.harvestRaf = 0;
    }
    this.harvestActive = false;
  }

  public showTitle(hasSave: boolean): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    const isTouchPrimary =
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches) ||
      ((typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0) > 0 &&
        !(typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)')?.matches));

    const controlsHtml = isTouchPrimary
      ? `
        <div class="title-controls-grid">
          <div><span class="ctrl-key">Left Stick</span> : Thrust &amp; Maneuver</div>
          <div><span class="ctrl-key">Right Stick</span> : Aim, Face &amp; Fire</div>
          <div><span class="ctrl-key">BOOST / MINE</span> : Thruster Boost / Mining</div>
          <div><span class="ctrl-key">DOCK / ORBIT</span> : Station Dock, Land &amp; Orbit</div>
          <div><span class="ctrl-key">MAP / GEAR</span> : Star Map &amp; Ship Loadout</div>
          <div><span class="ctrl-key">DRONES / DAMP</span> : Drones &amp; Inertial Dampener</div>
        </div>
      `
      : `
        <div class="title-controls-grid">
          <div><span class="ctrl-key">WASD / Arrows</span> : Thrust &amp; Maneuver</div>
          <div><span class="ctrl-key">Mouse / R-Stick</span> : Aim Ship &amp; Weapons</div>
          <div><span class="ctrl-key">L-Click / Space</span> : Fire Primary Lasers</div>
          <div><span class="ctrl-key">R-Click / Shift</span> : Mining Laser / Boost</div>
          <div><span class="ctrl-key">N</span> : Solar System &amp; Star Map</div>
          <div><span class="ctrl-key">O / B</span> : Cycle Orbits / Build Station</div>
          <div><span class="ctrl-key">E / Z</span> : Dock or Land / Dampener</div>
          <div><span class="ctrl-key">Tab / F</span> : Ship &amp; Cargo / Drones</div>
        </div>
      `;

    this.root.innerHTML = `
      <div class="title-screen">
        <div class="title-badge">16-BIT SPACE ROGUELIKE</div>
        <h1 class="title-heading">DRIFTWARD</h1>
        <p class="title-sub">
          Pilot an upgradable vessel across the Sol System and distant stars. Trade in bustling lanes,
          lock into planetary orbits, hunt pirate bounties, and build your own modular orbital stations.
        </p>
        ${controlsHtml}
        <div class="title-actions">
          <button id="btn-launch" class="pixel-btn primary">${hasSave ? 'RESUME FLIGHT' : 'LAUNCH SHIP'}</button>
          ${hasSave ? '<button id="btn-new-run" class="pixel-btn gold">NEW RUN</button>' : ''}
        </div>
      </div>
    `;

    this.root.querySelector('#btn-launch')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onLaunchGame(false);
    });
    this.root.querySelector('#btn-new-run')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onLaunchGame(true);
    });
  }

  public showMap(
    system: StarSystemDef,
    profile: PlayerProfile,
    playerPos: { x: number; y: number; rot: number },
    liveStations: LiveStationPos[],
    activeWaypoint: WaypointTarget | null,
    nearbyWarpGate: boolean,
    initialTab?: 'system' | 'interstellar'
  ): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    if (initialTab) {
      this.mapUiState.tab = initialTab;
    }
    const validIds = new Set([
      system.warpGate.id,
      `star_${system.id}`,
      ...system.planets.map((p) => p.id),
      ...system.stations.map((s) => s.id),
      ...system.asteroidBelts.map((b) => b.id),
      ...(profile.playerStations ?? []).filter((ps) => ps.systemId === system.id).map((ps) => ps.id),
    ]);
    if (!validIds.has(this.mapUiState.selectedBodyId)) {
      this.mapUiState.selectedBodyId = system.planets[2]?.id ?? system.warpGate.id;
    }
    if (this.mapUiState.selectedSystemId === system.id && system.warpGate.linkedSystems.length > 0) {
      this.mapUiState.selectedSystemId = system.warpGate.linkedSystems[0];
    }

    const rerender = () => {
      renderNavigationMap(
        this.root,
        system,
        profile,
        playerPos,
        liveStations,
        activeWaypoint,
        nearbyWarpGate,
        this.mapUiState,
        {
          onClose: () => this.cb.onCloseModal(),
          onClickSfx: () => this.cb.onClickSfx(),
          onSwitchTab: (tab) => {
            this.mapUiState.tab = tab;
            rerender();
          },
          onSelectBody: (bodyId) => {
            this.mapUiState.selectedBodyId = bodyId;
            rerender();
          },
          onSelectSystem: (systemId) => {
            this.mapUiState.selectedSystemId = systemId;
            rerender();
          },
          onSetWaypoint: (wp) => {
            this.cb.onSetWaypoint(wp);
          },
          onWarpToSystem: (targetSystemId, viaGate) => {
            this.cb.onWarpToSystem(targetSystemId, viaGate);
          },
        }
      );
    };

    rerender();
  }

  public showBuildStation(target: BuildStationTarget, profile: PlayerProfile): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    const ore = profile.cargo.ore ?? 0;
    const crystals = profile.cargo.crystals ?? 0;
    const isDeep = target.kind === 'deep_space';
    const defaultName = isDeep
      ? `${target.system.name.split(' ')[0]} Deep Outpost ${(profile.playerStations?.length ?? 0) + 1}`
      : `${target.planet.name.replace(' (Terra Prime)', '')} ${target.tier.shortLabel} Base`;

    const subtitleHtml = isDeep
      ? `DEEP SPACE SECTOR &bull; <strong style="color:#5eead4">${target.system.name.toUpperCase()}</strong> (${Math.round(target.x)}, ${Math.round(target.y)}) &bull; Outside Planetary Influence`
      : `${target.planet.name.toUpperCase()} &bull; <strong style="color:#5eead4">${target.tier.label.toUpperCase()}</strong> (Radius ${target.tier.radius}m) &bull; Empty Orbital Slot`;

    const cardsHtml = STATION_MODULE_LIST.map((mod) => {
      const canMat =
        profile.credits >= mod.matCreditCost &&
        ore >= mod.matOreCost &&
        crystals >= mod.matCrystalCost;
      const canCred = profile.credits >= mod.buildCreditCost;
      const matStr = `${mod.matCreditCost} CR + ${mod.matOreCost} Ore${mod.matCrystalCost > 0 ? ` + ${mod.matCrystalCost} Cry` : ''}`;

      return `
        <div class="item-card">
          <div>
            <div class="item-head">
              <span style="color:${mod.color}">${mod.name}</span>
              <span class="tag" style="border-color:${mod.color}; color:${mod.color}">${mod.shortName}</span>
            </div>
            <div class="item-desc" style="margin-top:6px;">${mod.summary}</div>
          </div>
          <div class="btn-row" style="margin-top:6px;">
            <button class="pixel-btn primary btn-build-mat" data-mod="${mod.id}" ${!canMat ? 'disabled' : ''}>
              ${matStr}
            </button>
            <button class="pixel-btn gold btn-build-cred" data-mod="${mod.id}" ${!canCred ? 'disabled' : ''}>
              ${mod.buildCreditCost} CR
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="pixel-box modal-shell">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>DEPLOY ${isDeep ? 'DEEP SPACE' : 'ORBITAL'} STATION</h2>
            <div class="modal-subtitle">${subtitleHtml}</div>
          </div>
          <div class="modal-stats-strip">
            <span class="stat-pill" style="color:#fbbf24;">${profile.credits} CR</span>
            <span class="stat-pill" style="color:#cbd5e1;">ORE ${ore}</span>
            <span class="stat-pill" style="color:#38bdf8;">CRYSTALS ${crystals}</span>
            <button id="btn-close-build" class="pixel-btn danger">CANCEL [ESC]</button>
          </div>
        </div>
        <div class="modal-body">
          <div class="service-bar">
            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:10px; width:100%;">
              <label for="station-name-input" style="font-size:12px; color:#5eead4;">STATION DESIGNATION:</label>
              <input id="station-name-input" class="pixel-input" type="text" maxlength="26" value="${defaultName}" />
              <span style="font-size:11px; color:#94a3b8;">
                ${isDeep ? 'Stations in deep space attract NPC traders, deploy mining drones, refine ore in a Foundry, and defend the sector.' : 'Choose your starting module below. Additional modules can be combined later!'}
              </span>
            </div>
          </div>
          <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));">${cardsHtml}</div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-build')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCloseModal();
    });

    const getName = (): string => {
      const inp = this.root.querySelector('#station-name-input') as HTMLInputElement | null;
      const val = inp?.value.trim() ?? '';
      return val || defaultName;
    };

    const payloadTarget =
      target.kind === 'deep_space'
        ? { kind: 'deep_space' as const, x: target.x, y: target.y }
        : { kind: 'orbit' as const, planetId: target.planet.id, tier: target.tier.tier };

    this.root.querySelectorAll('.btn-build-mat').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modId = (btn as HTMLElement).dataset.mod as StationModuleId;
        this.cb.onClickSfx();
        this.cb.onBuildPlayerStation(payloadTarget, getName(), modId, true);
      });
    });

    this.root.querySelectorAll('.btn-build-cred').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modId = (btn as HTMLElement).dataset.mod as StationModuleId;
        this.cb.onClickSfx();
        this.cb.onBuildPlayerStation(payloadTarget, getName(), modId, false);
      });
    });
  }

  public showPlayerStation(
    station: PlayerStationDef,
    planet: PlanetDef | undefined,
    profile: PlayerProfile
  ): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    const stats = computeShipStats(profile);
    const cargoUsed = getCargoGridCellsUsed(profile.cargoGrid ?? []);
    const cargoMass = getCargoMass(profile.cargoGrid ?? []);
    const installedCount = (Object.keys(station.modules) as StationModuleId[]).filter(
      (m) => (station.modules[m] ?? 0) > 0
    ).length;

    const moduleBadges = (Object.keys(station.modules) as StationModuleId[])
      .filter((m) => (station.modules[m] ?? 0) > 0)
      .map((m) => {
        const def = STATION_MODULES[m];
        return `<span class="tag" style="color:${def.color}; border-color:${def.color};">${def.shortName} LV${station.modules[m]}</span>`;
      })
      .join(' ');

    const locText = station.isDeepSpace
      ? `DEEP SPACE (${Math.round(station.x ?? 0)}, ${Math.round(station.y ?? 0)})`
      : planet
        ? `${planet.name} (${station.orbitTier.toUpperCase()} Orbit)`
        : station.orbitTier.toUpperCase();

    this.root.innerHTML = `
      <div class="pixel-box modal-shell">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>${station.name.toUpperCase()}</h2>
            <div class="modal-subtitle">
              PLAYER MODULAR BASE &bull; ${locText} &bull; ${installedCount}/5 Modules ${moduleBadges}
            </div>
          </div>
          <div class="modal-stats-strip">
            <span class="stat-pill" style="color:#fbbf24;">${profile.credits} CR</span>
            <span class="stat-pill" style="color:#4ade80;">HULL ${Math.round(profile.hullHp)}/${stats.maxHull}</span>
            <span class="stat-pill" style="color:#38bdf8;">GRID ${cargoUsed}/${stats.cargoCap}</span>
            <span class="stat-pill" style="color:#a7f3d0;">MASS ${cargoMass}/${stats.maxMass}t</span>
            <button id="btn-undock-ps" class="pixel-btn gold">UNDOCK [ESC / E]</button>
          </div>
        </div>
        <div class="modal-tabs">
          <button class="tab-btn ${this.playerStationTab === 'overview' ? 'active' : ''}" data-tab="overview">COMMAND</button>
          <button class="tab-btn ${this.playerStationTab === 'market' ? 'active' : ''}" data-tab="market">STOCK &amp; ORDERS</button>
          <button class="tab-btn ${this.playerStationTab === 'foundry' ? 'active' : ''}" data-tab="foundry">FOUNDRY &amp; DRONES</button>
          <button class="tab-btn ${this.playerStationTab === 'shipyard' ? 'active' : ''}" data-tab="shipyard">SHIPYARD</button>
          <button class="tab-btn ${this.playerStationTab === 'security' ? 'active' : ''}" data-tab="security">SECURITY</button>
        </div>
        <div class="modal-body" id="player-station-body"></div>
      </div>
    `;

    this.root.querySelector('#btn-undock-ps')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCloseModal();
    });

    this.root.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSfx();
        this.playerStationTab = (btn as HTMLElement).dataset.tab as typeof this.playerStationTab;
        this.showPlayerStation(station, planet, profile);
      });
    });

    const body = this.root.querySelector('#player-station-body') as HTMLElement;
    const shipyardLv = station.modules.shipyard ?? 0;
    const milLv = station.modules.military ?? 0;

    const psCallbacks = {
      onClickSfx: () => this.cb.onClickSfx(),
      onSwitchTab: (tab: typeof this.playerStationTab) => {
        this.playerStationTab = tab;
        this.showPlayerStation(station, planet, profile);
      },
      onRerender: () => this.showPlayerStation(station, planet, profile),
      onRepairShip: (cost: number) => this.cb.onRepairShip(cost),
      onRefuelShip: (cost: number) => this.cb.onRefuelShip(cost),
      onRefuelFromStationStock: (sid: string) => this.cb.onRefuelFromStationStock(sid),
      onUpgradeModule: (sid: string, mid: StationModuleId, useMat: boolean) =>
        this.cb.onUpgradePlayerStationModule(sid, mid, useMat),
      onCollectProfits: (sid: string) => this.cb.onCollectStationProfits(sid),
      onTransferProfitsToFund: (sid: string) => this.cb.onTransferProfitsToFund(sid),
      onDepositFund: (sid: string, amt: number) => this.cb.onDepositStationFund(sid, amt),
      onWithdrawFund: (sid: string, amt: number) => this.cb.onWithdrawStationFund(sid, amt),
      onRenameStation: (sid: string, name: string) => this.cb.onRenamePlayerStation(sid, name),
      onTransferCommodity: (sid: string, cid: CommodityId, qty: number, dir: 'to_station' | 'to_ship') =>
        this.cb.onTransferStationCommodity(sid, cid, qty, dir),
      onStockFuelFromHold: (sid: string, qty: number) => this.cb.onStockFuelFromHoldToStation(sid, qty),
      onTransferPart: (sid: string, pid: string, dir: 'to_station' | 'to_ship', uid?: string, bayId?: string) =>
        this.cb.onTransferStationPart(sid, pid, dir, uid, bayId),
      onSwapHull: (sid: string, hid: HullId) => this.cb.onSwapStationHull(sid, hid),
      onSetCommodityOrder: (sid: string, cid: CommodityId, patch: Partial<StationTradeOrder>) =>
        this.cb.onSetStationCommodityOrder(sid, cid, patch),
      onSetPartOrder: (sid: string, pid: string, patch: Partial<StationTradeOrder>) =>
        this.cb.onSetStationPartOrder(sid, pid, patch),
      onSetHullOrder: (sid: string, hid: HullId, patch: Partial<StationTradeOrder>) =>
        this.cb.onSetStationHullOrder(sid, hid, patch),
      onQueueFoundryRecipe: (sid: string, rid: string, rep: boolean, pull: boolean) =>
        this.cb.onQueueFoundryRecipe(sid, rid, rep, pull),
      onCancelFoundryJob: (sid: string, jid: string) => this.cb.onCancelFoundryJob(sid, jid),
      onToggleFoundryJobRepeat: (sid: string, jid: string) => this.cb.onToggleFoundryJobRepeat(sid, jid),
      onStockAllOresToStation: (sid: string) => this.cb.onStockAllOresToStation(sid),
      onCollectAllResources: (sid: string, cid?: CommodityId) => this.cb.onCollectStationResources(sid, cid),
      onDispatchDefenseSweep: (sid: string) => this.cb.onDispatchDefenseSweep(sid),
    };

    if (this.playerStationTab === 'overview') {
      renderPlayerStationOverviewPanel(body, station, profile, psCallbacks);
    } else if (this.playerStationTab === 'market') {
      renderPlayerStationTradePanel(body, station, profile, this.playerStationUiState, psCallbacks);
    } else if (this.playerStationTab === 'foundry') {
      renderPlayerStationFoundryPanel(body, station, profile, this.playerStationUiState, psCallbacks);
    } else if (this.playerStationTab === 'shipyard') {
      if (shipyardLv <= 0) {
        body.innerHTML = `
          <div class="service-bar">
            <span><strong>SHIPYARD REQUIRED:</strong> Build a Shipyard module under Command to buy hulls, parts, and get free repairs. (You can still craft &amp; swap hulls in Foundry / Stock!)</span>
            <button id="btn-go-overview" class="pixel-btn primary">GO TO COMMAND</button>
          </div>
        `;
        body.querySelector('#btn-go-overview')?.addEventListener('click', () => {
          this.cb.onClickSfx();
          this.playerStationTab = 'overview';
          this.showPlayerStation(station, planet, profile);
        });
      } else {
        this.renderShipyard(body, getShipyardPartsForLevel(shipyardLv), 'guild', profile, true);
      }
    } else {
      const summaryHtml = renderPlayerStationSecuritySummaryHtml(station);
      if (milLv <= 0) {
        body.innerHTML = summaryHtml;
        body.querySelector('#btn-sec-go-cmd')?.addEventListener('click', () => {
          this.cb.onClickSfx();
          this.playerStationTab = 'overview';
          this.showPlayerStation(station, planet, profile);
        });
      } else {
        body.innerHTML = `${summaryHtml}<div id="ps-security-contracts" style="display:flex; flex-direction:column; gap:10px;"></div>`;
        body.querySelector('#btn-sec-sweep')?.addEventListener('click', () => {
          this.cb.onClickSfx();
          this.cb.onDispatchDefenseSweep(station.id);
        });
        const secWrap = body.querySelector('#ps-security-contracts') as HTMLElement | null;
        if (secWrap) {
          this.renderContracts(secWrap, station.id, station.name, 'navy', profile);
        }
      }
    }
  }

  public showGameOver(profile: PlayerProfile): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    const towCost = Math.floor(profile.credits * 0.25);
    this.root.innerHTML = `
      <div class="title-screen" style="border-color: #f43f5e;">
        <div class="title-badge" style="color:#fda4af; border-color:#f43f5e;">HULL BREACH</div>
        <h1 class="title-heading" style="color:#fda4af; text-shadow: 0 4px 0 #4c0519;">SHIP LOST</h1>
        <p class="title-sub">
          Score: <strong>${profile.score}</strong> &bull; Kills: <strong>${profile.kills}</strong> &bull; Asteroids Mined: <strong>${profile.minedCount}</strong>
        </p>
        <div class="title-actions">
          <button id="btn-tow" class="pixel-btn primary">EMERGENCY TOW (-${towCost} CR)</button>
          <button id="btn-restart" class="pixel-btn danger">NEW CORSAIR RUN</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-tow')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onRespawnTow();
    });
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onFreshRun();
    });
  }

  public showLoadout(profile: PlayerProfile): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    const stats = computeShipStats(profile);
    const hull = HULLS[profile.hullId];
    const cargoUsed = getCargoGridCellsUsed(profile.cargoGrid ?? []);
    const cargoMass = getCargoMass(profile.cargoGrid ?? []);

    this.root.innerHTML = `
      <div class="pixel-box modal-shell chassis-shell">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>SHIP &amp; CARGO CHASSIS</h2>
            <div class="modal-subtitle">${hull.name} &bull; ${hull.role} &bull; Drag parts between Cargo Hold and Equipment Bays ([R] or Right-Click to Rotate)</div>
          </div>
          <div class="modal-stats-strip">
            <span class="stat-pill" style="color:#fbbf24;">${profile.credits} CR</span>
            <span class="stat-pill" style="color:#4ade80;">FUEL ${Math.round(profile.fuel)}/${profile.maxFuel}</span>
            <span class="stat-pill" style="color:#38bdf8;">HOLD ${cargoUsed}/${stats.cargoCap}</span>
            <span class="stat-pill" style="color:#a7f3d0;">MASS ${cargoMass}/${stats.maxMass}t</span>
            <button id="btn-close-modal" class="pixel-btn danger">CLOSE [ESC / TAB]</button>
          </div>
        </div>
        <div class="modal-body" id="loadout-body" style="padding:10px 12px;"></div>
      </div>
    `;

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCloseModal();
    });

    const body = this.root.querySelector('#loadout-body') as HTMLElement;
    this.cargoGridCleanup = renderShipChassisPanel(body, profile, this.chassisUiState, {
      onClickSfx: () => this.cb.onClickSfx(),
      onChanged: () => this.cb.onCargoGridChanged(),
      onRecycleItem: (uid) => this.cb.onRecycleItem(uid),
      onJettisonItem: (uid, qty) => this.cb.onJettisonItem(uid, qty),
      onUseFuelHoldCell: () => this.cb.onUseFuelHoldCell(),
      onToggleAutoRefuel: () => this.cb.onToggleAutoRefuel(),
      onStoreFuelInHold: (uid) => this.cb.onStoreFuelInHold(uid),
      onUnloadFuelFromHold: () => this.cb.onUnloadFuelFromHold(),
    });
  }

  public showStation(station: StationDef, profile: PlayerProfile): void {
    this.stopHarvestLoop();
    this.cleanupCargoGrid();
    const stats = computeShipStats(profile);
    const cargoUsed = getCargoGridCellsUsed(profile.cargoGrid ?? []);
    const cargoMass = getCargoMass(profile.cargoGrid ?? []);
    const rep = profile.reputation[station.faction] ?? 0;
    const fac = FACTIONS[station.faction];
    const kindBadge = station.kind === 'moon' ? 'LUNAR BASE' : 'ORBITAL STATION';

    this.root.innerHTML = `
      <div class="pixel-box modal-shell">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>${station.name.toUpperCase()}</h2>
            <div class="modal-subtitle">${kindBadge} &bull; ${station.subtitle} &bull; <span style="color:${fac.color}">${fac.name} (Rep ${rep >= 0 ? '+' : ''}${rep})</span></div>
          </div>
          <div class="modal-stats-strip">
            <span class="stat-pill" style="color:#fbbf24;">${profile.credits} CR</span>
            <span class="stat-pill" style="color:#4ade80;">HULL ${Math.round(profile.hullHp)}/${stats.maxHull}</span>
            <span class="stat-pill" style="color:#38bdf8;">GRID ${cargoUsed}/${stats.cargoCap}</span>
            <span class="stat-pill" style="color:#a7f3d0;">MASS ${cargoMass}/${stats.maxMass}t</span>
            <button id="btn-undock" class="pixel-btn gold">UNDOCK [ESC / E]</button>
          </div>
        </div>
        <div class="modal-tabs">
          <button class="tab-btn ${this.stationTab === 'market' ? 'active' : ''}" data-tab="market">COMMODITY MARKET</button>
          <button class="tab-btn ${this.stationTab === 'shipyard' ? 'active' : ''}" data-tab="shipyard">SHIPYARD &amp; PARTS</button>
          <button class="tab-btn ${this.stationTab === 'contracts' ? 'active' : ''}" data-tab="contracts">CONTRACTS</button>
          <button class="tab-btn ${this.stationTab === 'crew' ? 'active' : ''}" data-tab="crew">CREW &amp; FACTIONS</button>
        </div>
        <div class="modal-body" id="station-body"></div>
      </div>
    `;

    this.root.querySelector('#btn-undock')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCloseModal();
    });

    this.root.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSfx();
        this.stationTab = (btn as HTMLElement).dataset.tab as typeof this.stationTab;
        this.showStation(station, profile);
      });
    });

    const body = this.root.querySelector('#station-body') as HTMLElement;
    if (this.stationTab === 'market') {
      this.renderMarket(body, station.priceMults, station.faction, profile, false);
    } else if (this.stationTab === 'shipyard') {
      this.renderShipyard(body, station.stockParts, station.faction, profile, false);
    } else if (this.stationTab === 'contracts') {
      this.renderContracts(body, station.id, station.name, station.faction, profile);
    } else {
      this.renderCrewAndFactions(body, profile);
    }
  }

  public showPlanet(planet: PlanetDef, profile: PlayerProfile): void {
    this.cleanupCargoGrid();
    const stats = computeShipStats(profile);
    const cargoUsed = getCargoGridCellsUsed(profile.cargoGrid ?? []);
    const cargoMass = getCargoMass(profile.cargoGrid ?? []);
    const rep = profile.reputation[planet.faction] ?? 0;
    const fac = FACTIONS[planet.faction];

    this.root.innerHTML = `
      <div class="pixel-box modal-shell">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>${planet.name.toUpperCase()} &mdash; ${planet.cityName.toUpperCase()}</h2>
            <div class="modal-subtitle">${planet.subtitle} &bull; <span style="color:${fac.color}">${fac.name} (Rep ${rep >= 0 ? '+' : ''}${rep})</span></div>
          </div>
          <div class="modal-stats-strip">
            <span class="stat-pill" style="color:#fbbf24;">${profile.credits} CR</span>
            <span class="stat-pill" style="color:#4ade80;">FUEL ${Math.round(profile.fuel)}/${profile.maxFuel}</span>
            <span class="stat-pill" style="color:#38bdf8;">GRID ${cargoUsed}/${stats.cargoCap}</span>
            <span class="stat-pill" style="color:#a7f3d0;">MASS ${cargoMass}/${stats.maxMass}t</span>
            <button id="btn-takeoff" class="pixel-btn gold">LAUNCH TO ORBIT [ESC]</button>
          </div>
        </div>
        <div class="modal-tabs">
          <button class="tab-btn ${this.planetTab === 'harvest' ? 'active' : ''}" data-tab="harvest">SURFACE HARVEST</button>
          <button class="tab-btn ${this.planetTab === 'city_market' ? 'active' : ''}" data-tab="city_market">CITY MARKET</button>
          <button class="tab-btn ${this.planetTab === 'city_contracts' ? 'active' : ''}" data-tab="city_contracts">CITY CONTRACTS</button>
          <button class="tab-btn ${this.planetTab === 'city_services' ? 'active' : ''}" data-tab="city_services">CITY OUTFITTER &amp; CREW</button>
        </div>
        <div class="modal-body" id="planet-body"></div>
      </div>
    `;

    this.root.querySelector('#btn-takeoff')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCloseModal();
    });

    this.root.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSfx();
        this.stopHarvestLoop();
        this.planetTab = (btn as HTMLElement).dataset.tab as typeof this.planetTab;
        this.showPlanet(planet, profile);
      });
    });

    const body = this.root.querySelector('#planet-body') as HTMLElement;
    if (this.planetTab === 'harvest') {
      this.renderPlanetHarvest(body, planet, profile);
    } else if (this.planetTab === 'city_market') {
      this.renderMarket(body, planet.priceMults, planet.faction, profile, false);
    } else if (this.planetTab === 'city_contracts') {
      this.renderContracts(body, planet.id, planet.cityName, planet.faction, profile);
    } else {
      this.renderShipyard(body, planet.stockParts, planet.faction, profile, false);
      const crewWrap = document.createElement('div');
      crewWrap.style.marginTop = '8px';
      crewWrap.style.display = 'flex';
      crewWrap.style.flexDirection = 'column';
      crewWrap.style.gap = '10px';
      body.appendChild(crewWrap);
      this.renderCrewAndFactions(crewWrap, profile);
    }
  }

  private renderPlanetHarvest(container: HTMLElement, planet: PlanetDef, profile: PlayerProfile): void {
    const zone = planet.harvestYields[this.harvestZoneIdx] ?? planet.harvestYields[0];
    const fitCheck = canFitInCargo(profile, 'commodity', zone.commodity, 1);
    const cargoFull = !fitCheck.ok;
    const fuelCost = 4;
    const reserveFuel = profile.autoRefuel !== false ? (profile.fuelHold ?? 0) * (COMMODITIES.fuel.recyclableFuel ?? 25) : 0;
    const hasFuelForDrill = profile.fuel + reserveFuel >= fuelCost;
    const fullReason =
      fitCheck.reason === 'mass'
        ? 'Cargo mass limit reached! Sell, jettison, or recycle cargo first.'
        : 'No cargo grid space left! Sell, pack, or recycle cargo first.';

    container.innerHTML = `
      <div style="position:relative; border:2px solid #35527d; overflow:hidden; min-height:165px; background:#050814;">
        <img src="assets/backgrounds/planet_surface.png" alt="${planet.name} surface" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; image-rendering:pixelated; opacity:0.95;" />
        <div style="position:relative; z-index:1; background:linear-gradient(180deg, rgba(6,10,24,0.82) 0%, rgba(6,10,24,0.28) 55%, rgba(6,10,24,0.85) 100%); padding:12px 14px; min-height:165px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
          <div>
            <div style="font-size:14px; font-weight:700; color:#5eead4; text-shadow:0 2px 4px #000;">${planet.name.toUpperCase()} SURFACE EXPEDITION</div>
            <div style="font-size:11px; color:#f1f5f9; text-shadow:0 1px 3px #000;">Select a resource seam and strike the green/gold pulse window to extract raw materials!</div>
          </div>
          <div class="btn-row">
            ${planet.harvestYields
              .map(
                (y, idx) => `
                <button class="pixel-btn ${idx === this.harvestZoneIdx ? 'primary' : ''} btn-zone" data-idx="${idx}" style="display:inline-flex; align-items:center; gap:6px;">
                  <img src="${getItemIconDataUrl('commodity', y.commodity, 0)}" alt="${COMMODITIES[y.commodity].name}" style="width:16px; height:16px; image-rendering:pixelated;" />
                  <span>${y.label} (${COMMODITIES[y.commodity].name})</span>
                </button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="item-card" style="padding:14px;">
        <div class="item-head">
          <span>EXTRACTION DRILL: ${zone.label.toUpperCase()}</span>
          <span class="tag cyan">Yield: ${zone.minQty}-${zone.maxQty} ${COMMODITIES[zone.commodity].name} (${COMMODITIES[zone.commodity].mass}t ea) &bull; Cost: ${fuelCost} Fuel</span>
        </div>
        <div style="position:relative; height:28px; background:#070c1a; border:2px solid #334e78; margin:6px 0;">
          <div style="position:absolute; left:30%; width:40%; top:0; bottom:0; background:rgba(74,222,128,0.28); border-left:2px solid #4ade80; border-right:2px solid #4ade80;"></div>
          <div style="position:absolute; left:44%; width:12%; top:0; bottom:0; background:rgba(251,191,36,0.45); border-left:2px solid #fbbf24; border-right:2px solid #fbbf24;"></div>
          <div id="harvest-needle" style="position:absolute; left:${this.harvestCursor}%; top:-2px; bottom:-2px; width:6px; background:#f8fafc; box-shadow:0 0 8px #38bdf8;"></div>
        </div>
        <div class="item-foot">
          <span id="harvest-status" style="font-size:12px; color:#fbbf24;">${this.harvestResultMsg || (cargoFull ? fullReason : 'Press STRIKE DRILL when needle crosses green/gold!')}</span>
          <div class="btn-row">
            <button id="btn-strike-drill" class="pixel-btn primary" ${cargoFull || !hasFuelForDrill ? 'disabled' : ''}>STRIKE DRILL (-${fuelCost} FUEL)</button>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-zone').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSfx();
        this.harvestZoneIdx = Number((btn as HTMLElement).dataset.idx);
        this.harvestResultMsg = '';
        this.showPlanet(planet, profile);
      });
    });

    this.stopHarvestLoop();
    this.harvestActive = true;
    const tick = () => {
      if (!this.harvestActive) return;
      this.harvestCursor += this.harvestDir * 1.45;
      if (this.harvestCursor >= 98) {
        this.harvestCursor = 98;
        this.harvestDir = -1;
      } else if (this.harvestCursor <= 1) {
        this.harvestCursor = 1;
        this.harvestDir = 1;
      }
      const needle = container.querySelector('#harvest-needle') as HTMLElement | null;
      if (needle) needle.style.left = `${this.harvestCursor}%`;
      this.harvestRaf = requestAnimationFrame(tick);
    };
    this.harvestRaf = requestAnimationFrame(tick);

    container.querySelector('#btn-strike-drill')?.addEventListener('click', () => {
      const pos = this.harvestCursor;
      let qty = zone.minQty;
      let tag = 'Standard Extraction';
      if (pos >= 44 && pos <= 56) {
        qty = zone.maxQty + 1;
        tag = 'CRITICAL VEIN JACKPOT!';
      } else if (pos >= 30 && pos <= 70) {
        qty = zone.maxQty;
        tag = 'Clean High-Yield Strike!';
      }
      this.harvestResultMsg = `${tag} Extracted +${qty} ${COMMODITIES[zone.commodity].name}.`;
      this.cb.onPlanetHarvestComplete(zone.commodity, qty, fuelCost);
    });
  }

  private renderCargoLimitStripHtml(profile: PlayerProfile): string {
    const hull = HULLS[profile.hullId];
    const cellsUsed = getCargoGridCellsUsed(profile.cargoGrid ?? []);
    const massUsed = getCargoMass(profile.cargoGrid ?? []);
    const gridPct = Math.min(100, Math.round((cellsUsed / Math.max(1, hull.cargoCap)) * 100));
    const massPct = Math.min(100, Math.round((massUsed / Math.max(1, hull.maxMass)) * 100));
    const gridCol = gridPct >= 95 ? '#f43f5e' : gridPct >= 75 ? '#fbbf24' : '#38bdf8';
    const massCol = massPct >= 95 ? '#f43f5e' : massPct >= 75 ? '#fbbf24' : '#4ade80';

    return `
      <div class="cargo-limits-bar" style="grid-template-columns: 1fr 1fr; padding:8px 12px;">
        <div class="cargo-limit-meter">
          <div class="cargo-limit-head">
            <span>CARGO BAY (${hull.cargoCols}×${hull.cargoRows} GRID)</span>
            <strong style="color:${gridCol};">${cellsUsed} / ${hull.cargoCap} SLOTS</strong>
          </div>
          <div class="cargo-meter-track">
            <div class="cargo-meter-fill" style="width:${gridPct}%; background:${gridCol};"></div>
          </div>
        </div>
        <div class="cargo-limit-meter">
          <div class="cargo-limit-head">
            <span>CARGO MASS</span>
            <strong style="color:${massCol};">${massUsed} / ${hull.maxMass} t</strong>
          </div>
          <div class="cargo-meter-track">
            <div class="cargo-meter-fill" style="width:${massPct}%; background:${massCol};"></div>
          </div>
        </div>
      </div>
    `;
  }

  private getOwnedEquipmentLists(profile: PlayerProfile): {
    cargoParts: CargoGridItem[];
    fittedParts: Array<{ bay: EquipmentBayDef; item: CargoGridItem }>;
  } {
    const hull = HULLS[profile.hullId];
    const bays = ensureEquipmentBays(profile);
    const cargoParts = (profile.cargoGrid ?? []).filter((it) => it.kind === 'part' && PARTS[it.itemId]);
    const fittedParts: Array<{ bay: EquipmentBayDef; item: CargoGridItem }> = [];
    for (const bay of hull.equipmentBays) {
      for (const item of bays[bay.id] ?? []) {
        if (item.kind === 'part' && PARTS[item.itemId]) {
          fittedParts.push({ bay, item });
        }
      }
    }
    return { cargoParts, fittedParts };
  }

  private renderMarket(
    container: HTMLElement,
    priceMults: Partial<Record<CommodityId, number>>,
    faction: FactionId,
    profile: PlayerProfile,
    freeServices: boolean
  ): void {
    const stats = computeShipStats(profile);
    const rep = profile.reputation[faction] ?? 0;
    const fuelHold = ensureFuelHold(profile);

    const hull = HULLS[profile.hullId];
    const missingHull = Math.max(0, Math.ceil(stats.maxHull - profile.hullHp));
    const repairCost = freeServices ? 0 : Math.ceil(missingHull * 1.5);
    const missingFuel = Math.max(0, Math.ceil(profile.maxFuel - profile.fuel));
    const refuelCost = freeServices ? 0 : Math.ceil(missingFuel * 1.2);

    const { cargoParts, fittedParts } = this.getOwnedEquipmentLists(profile);

    const commodityRows = (Object.keys(COMMODITIES) as CommodityId[])
      .map((cid) => {
        const def = COMMODITIES[cid];
        const rmeta = RARITY_META[def.rarity];
        const buyPrice = getMarketCommodityPrice(priceMults, cid, rep, stats.tradeMult, true);
        const sellPrice = getMarketCommodityPrice(priceMults, cid, rep, stats.tradeMult, false);
        const cargoOwned = profile.cargo[cid] ?? 0;
        const totalOwned = cid === 'fuel' ? cargoOwned + fuelHold : cargoOwned;
        const mult = priceMults[cid] ?? 1;
        const trend =
          mult <= 0.85
            ? '<span class="tag green">CHEAP</span>'
            : mult >= 1.2
              ? '<span class="tag gold">HIGH DEMAND</span>'
              : '<span class="tag">NORMAL</span>';

        const fit1 = canFitInCargo(profile, 'commodity', cid, 1);
        const fit5 = canFitInCargo(profile, 'commodity', cid, 5);
        const fuelHoldFree = cid === 'fuel' ? Math.max(0, hull.fuelHoldCap - fuelHold) : 0;
        const canBuy1 = profile.credits >= buyPrice && (fit1.ok || fuelHoldFree >= 1);
        const canBuy5 = profile.credits >= buyPrice * 5 && (fit5.ok || fuelHoldFree + fit5.fitQty >= 5);
        const limitWarn =
          cid !== 'data_drive' && !fit1.ok && fuelHoldFree <= 0
            ? `<span class="tag red" style="font-size:9px;">${fit1.reason === 'mass' ? 'OVER MASS' : fit1.reason === 'both' ? 'FULL &amp; HEAVY' : 'NO GRID'}</span>`
            : '';

        const ownedDisplay =
          cid === 'fuel' && fuelHold > 0
            ? `<strong>${cargoOwned}</strong> <span class="tag gold" style="font-size:9px;">+${fuelHold} FH</span>`
            : `<strong>${cargoOwned}</strong>`;

        return `
          <tr>
            <td>
              <div class="market-item-cell">
                ${renderItemIconHtml('commodity', cid, 40, def.rarity)}
                <div style="min-width:0;">
                  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:5px;">
                    <strong style="color:${rmeta.text};">${def.name}</strong>
                    <span class="tag" style="font-size:9px; border-color:${rmeta.border}; color:${rmeta.text};">${rmeta.label}</span>
                    ${renderMiniShapeHtml(def.shape, def.rarity)}
                    <span class="tag" style="font-size:9px;">${formatShapeLabel(def.shape)}${def.maxStack > 1 ? ` ×${def.maxStack}` : ''} &bull; ${def.mass}t</span>
                    ${def.illegal ? '<span class="tag red">ILLEGAL</span>' : ''}
                  </div>
                  <div style="font-size:10px; color:#94a3b8; margin-top:2px;">${def.description}</div>
                </div>
              </div>
            </td>
            <td>${trend}</td>
            <td style="color:#fbbf24;">${cid === 'data_drive' ? '—' : `${buyPrice} CR`}</td>
            <td style="color:#4ade80;">${sellPrice} CR</td>
            <td>${ownedDisplay}</td>
            <td>
              <div class="btn-row" style="align-items:center;">
                ${cid !== 'data_drive' ? `<button class="pixel-btn primary btn-buy-com" data-cid="${cid}" data-qty="1" data-price="${buyPrice}" ${!canBuy1 ? 'disabled' : ''}>BUY 1</button>` : ''}
                ${cid !== 'data_drive' && def.maxStack > 1 ? `<button class="pixel-btn primary btn-buy-com" data-cid="${cid}" data-qty="5" data-price="${buyPrice}" ${!canBuy5 ? 'disabled' : ''}>+5</button>` : ''}
                ${limitWarn}
                <button class="pixel-btn gold btn-sell-com" data-cid="${cid}" data-price="${sellPrice}" ${totalOwned <= 0 ? 'disabled' : ''}>SELL 1</button>
                ${totalOwned > 1 ? `<button class="pixel-btn gold btn-sell-all" data-cid="${cid}" data-price="${sellPrice}" data-qty="${totalOwned}">ALL</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    const equipmentRows = [
      ...cargoParts.map((item) => {
        const p = PARTS[item.itemId];
        const rmeta = RARITY_META[p.rarity];
        const sellPrice = getPartSellPrice(item.itemId, rep, stats.tradeMult);
        const statStr = formatPartStatChips(item.itemId);
        const hasBay = hull.slots[p.slot] > 0;
        return `
          <tr>
            <td>
              <div class="market-item-cell">
                ${renderItemIconHtml('part', item.itemId, 40, p.rarity)}
                <div style="min-width:0;">
                  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:5px;">
                    <strong style="color:${rmeta.text};">${p.name}</strong>
                    <span class="tag" style="font-size:9px; border-color:${rmeta.border}; color:${rmeta.text};">${rmeta.label}</span>
                    <span class="tag cyan" style="font-size:9px;">${p.slot.toUpperCase()} T${p.tier}</span>
                    ${renderMiniShapeHtml(p.shape, p.rarity)}
                    <span class="tag" style="font-size:9px;">${formatShapeLabel(p.shape)} &bull; ${p.mass}t</span>
                  </div>
                  <div style="font-size:10px; color:#94a3b8; margin-top:2px;">${statStr ? `<span style="color:#5eead4;">${statStr}</span> &bull; ` : ''}${p.description}</div>
                </div>
              </div>
            </td>
            <td><span class="tag cyan">CARGO HOLD</span></td>
            <td style="color:#94a3b8;">${p.price} CR</td>
            <td style="color:#4ade80;"><strong>${sellPrice} CR</strong></td>
            <td>
              <div class="btn-row">
                ${hasBay ? `<button class="pixel-btn primary btn-mkt-mount-part" data-pid="${item.itemId}" data-slot="${p.slot}" data-uid="${item.uid}">MOUNT</button>` : ''}
                <button class="pixel-btn gold btn-mkt-sell-cargo-part" data-uid="${item.uid}" data-price="${sellPrice}">SELL +${sellPrice} CR</button>
              </div>
            </td>
          </tr>
        `;
      }),
      ...fittedParts.map(({ bay, item }) => {
        const p = PARTS[item.itemId];
        const rmeta = RARITY_META[p.rarity];
        const sellPrice = getPartSellPrice(item.itemId, rep, stats.tradeMult);
        const statStr = formatPartStatChips(item.itemId);
        return `
          <tr>
            <td>
              <div class="market-item-cell">
                ${renderItemIconHtml('part', item.itemId, 40, p.rarity)}
                <div style="min-width:0;">
                  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:5px;">
                    <strong style="color:${rmeta.text};">${p.name}</strong>
                    <span class="tag" style="font-size:9px; border-color:${rmeta.border}; color:${rmeta.text};">${rmeta.label}</span>
                    <span class="tag cyan" style="font-size:9px;">${p.slot.toUpperCase()} T${p.tier}</span>
                    ${renderMiniShapeHtml(p.shape, p.rarity)}
                    <span class="tag" style="font-size:9px;">${formatShapeLabel(p.shape)} &bull; ${p.mass}t</span>
                  </div>
                  <div style="font-size:10px; color:#94a3b8; margin-top:2px;">${statStr ? `<span style="color:#5eead4;">${statStr}</span> &bull; ` : ''}${p.description}</div>
                </div>
              </div>
            </td>
            <td><span class="tag green">FITTED: ${bay.label}</span></td>
            <td style="color:#94a3b8;">${p.price} CR</td>
            <td style="color:#4ade80;"><strong>${sellPrice} CR</strong></td>
            <td>
              <div class="btn-row">
                <button class="pixel-btn btn-mkt-stow-part" data-bay="${bay.id}" data-uid="${item.uid}">STOW</button>
                <button class="pixel-btn gold btn-mkt-sell-eq-part" data-bay="${bay.id}" data-uid="${item.uid}" data-price="${sellPrice}">SELL +${sellPrice} CR</button>
              </div>
            </td>
          </tr>
        `;
      }),
    ].join('');

    const marketContentHtml =
      this.marketTab === 'commodities'
        ? `
          <table class="market-table">
            <thead>
              <tr>
                <th>COMMODITY (ICON &bull; SHAPE &bull; MASS)</th>
                <th>DEMAND</th>
                <th>BUY</th>
                <th>SELL</th>
                <th>IN HOLD</th>
                <th>TRADE</th>
              </tr>
            </thead>
            <tbody>${commodityRows}</tbody>
          </table>
          ${
            cargoParts.length > 0
              ? `
                <div class="service-bar" style="border-color:#fbbf24;">
                  <span><strong style="color:#fbbf24;">SPARE EQUIPMENT IN HOLD (${cargoParts.length}):</strong> Sell salvaged weapons, shields, engines, armor, aux gear, and drones for credits.</span>
                  <button id="btn-jump-sell-eq" class="pixel-btn gold">SELL EQUIPMENT (${cargoParts.length})</button>
                </div>
              `
              : ''
          }
        `
        : `
          <div style="font-size:11px; color:#cbd5e1;">
            Sell spare ship equipment from your Cargo Hold or fitted modules directly from ship bays. Sold gear may enter local station stock.
          </div>
          ${
            equipmentRows.length === 0
              ? '<div class="item-card"><div class="item-desc">No ship equipment in Cargo Hold or fitted bays to sell.</div></div>'
              : `
                <table class="market-table">
                  <thead>
                    <tr>
                      <th>EQUIPMENT (ICON &bull; SHAPE &bull; MASS)</th>
                      <th>LOCATION</th>
                      <th>RETAIL</th>
                      <th>SELL PRICE</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>${equipmentRows}</tbody>
                </table>
              `
          }
        `;

    container.innerHTML = `
      <div class="service-bar">
        <div>
          <strong>DOCK SERVICES</strong> &bull; ${hull.name}
        </div>
        <div class="btn-row">
          <button id="btn-repair" class="pixel-btn primary" ${missingHull <= 0 || profile.credits < repairCost ? 'disabled' : ''}>
            ${missingHull <= 0 ? 'HULL 100%' : freeServices ? 'FREE REPAIR' : `REPAIR HULL (${repairCost} CR)`}
          </button>
          <button id="btn-refuel" class="pixel-btn primary" ${missingFuel <= 0 || profile.credits < refuelCost ? 'disabled' : ''}>
            ${missingFuel <= 0 ? 'FUEL FULL' : freeServices ? 'FREE REFUEL' : `REFUEL (${refuelCost} CR)`}
          </button>
        </div>
      </div>
      ${this.renderCargoLimitStripHtml(profile)}
      ${renderFuelHoldHtml(profile, true)}
      <div class="subtab-bar">
        <button class="pixel-btn ${this.marketTab === 'commodities' ? 'primary' : ''}" data-mtab="commodities">COMMODITIES</button>
        <button class="pixel-btn ${this.marketTab === 'equipment' ? 'gold' : ''}" data-mtab="equipment">
          SELL EQUIPMENT (${cargoParts.length} IN HOLD${fittedParts.length > 0 ? ` &bull; ${fittedParts.length} FITTED` : ''})
        </button>
      </div>
      ${marketContentHtml}
    `;

    container.querySelector('#btn-repair')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onRepairShip(repairCost);
    });
    container.querySelector('#btn-refuel')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onRefuelShip(refuelCost);
    });
    bindFuelHoldEvents(container, {
      onClickSfx: () => this.cb.onClickSfx(),
      onUseFuelHoldCell: () => this.cb.onUseFuelHoldCell(),
      onToggleAutoRefuel: () => this.cb.onToggleAutoRefuel(),
      onStoreFuelInHold: () => this.cb.onStoreFuelInHold(),
      onUnloadFuelFromHold: () => this.cb.onUnloadFuelFromHold(),
    });
    container.querySelectorAll('[data-mtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSfx();
        this.marketTab = (btn as HTMLElement).dataset.mtab as 'commodities' | 'equipment';
        this.renderMarket(container, priceMults, faction, profile, freeServices);
      });
    });
    container.querySelector('#btn-jump-sell-eq')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.marketTab = 'equipment';
      this.renderMarket(container, priceMults, faction, profile, freeServices);
    });
    container.querySelectorAll('.btn-buy-com').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onBuyCommodity(el.dataset.cid as CommodityId, Number(el.dataset.qty ?? 1), Number(el.dataset.price));
      });
    });
    container.querySelectorAll('.btn-sell-com').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onSellCommodity(el.dataset.cid as CommodityId, 1, Number(el.dataset.price));
      });
    });
    container.querySelectorAll('.btn-sell-all').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onSellCommodity(el.dataset.cid as CommodityId, Number(el.dataset.qty), Number(el.dataset.price));
      });
    });
    container.querySelectorAll('.btn-mkt-mount-part').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onEquipPart(el.dataset.pid!, el.dataset.slot as SlotType, el.dataset.uid);
      });
    });
    container.querySelectorAll('.btn-mkt-sell-cargo-part').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onSellCargoPart(el.dataset.uid!, Number(el.dataset.price));
      });
    });
    container.querySelectorAll('.btn-mkt-stow-part').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onStowEquippedPart(el.dataset.bay!, el.dataset.uid!);
      });
    });
    container.querySelectorAll('.btn-mkt-sell-eq-part').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onSellEquippedPart(el.dataset.bay!, el.dataset.uid!, Number(el.dataset.price));
      });
    });
  }

  private renderShipyard(
    container: HTMLElement,
    stockParts: string[],
    faction: FactionId,
    profile: PlayerProfile,
    freeServices: boolean
  ): void {
    const stats = computeShipStats(profile);
    const rep = profile.reputation[faction] ?? 0;
    const hull = HULLS[profile.hullId];
    const missingHull = Math.max(0, Math.ceil(stats.maxHull - profile.hullHp));
    const missingFuel = Math.max(0, Math.ceil(profile.maxFuel - profile.fuel));
    const repairCost = freeServices ? 0 : Math.ceil(missingHull * 1.5);
    const refuelCost = freeServices ? 0 : Math.ceil(missingFuel * 1.2);

    const { cargoParts, fittedParts } = this.getOwnedEquipmentLists(profile);

    const ownedPartCards = [
      ...cargoParts.map((item) => {
        const p = PARTS[item.itemId];
        const rmeta = RARITY_META[p.rarity];
        const sellPrice = getPartSellPrice(item.itemId, rep, stats.tradeMult);
        const statStr = formatPartStatChips(item.itemId);
        const hasBay = hull.slots[p.slot] > 0;
        return `
          <div class="item-card" style="border-color:${rmeta.border};">
            <div class="card-head-with-icon">
              ${renderItemIconHtml('part', item.itemId, 40, p.rarity)}
              <div style="flex:1; min-width:0;">
                <div class="item-head">
                  <span style="color:${rmeta.text};">${p.name}</span>
                  <span class="tag cyan">IN HOLD</span>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center; margin-top:4px;">
                  <span class="tag" style="font-size:9px; border-color:${rmeta.border}; color:${rmeta.text};">${rmeta.label}</span>
                  <span class="tag" style="font-size:9px;">${p.slot.toUpperCase()} T${p.tier}</span>
                  ${renderMiniShapeHtml(p.shape, p.rarity)}
                  <span style="font-size:10px; color:#cbd5e1;">${formatShapeLabel(p.shape)} &bull; ${p.mass}t</span>
                </div>
              </div>
            </div>
            <div class="item-desc">${statStr ? `<strong style="color:#5eead4;">${statStr}</strong><br/>` : ''}${p.description}</div>
            <div class="item-foot">
              <span class="tag green">SELL: +${sellPrice} CR</span>
              <div class="btn-row">
                ${hasBay ? `<button class="pixel-btn primary btn-sy-mount-owned" data-pid="${item.itemId}" data-slot="${p.slot}" data-uid="${item.uid}">MOUNT</button>` : ''}
                <button class="pixel-btn gold btn-sy-sell-cargo" data-uid="${item.uid}" data-price="${sellPrice}">SELL +${sellPrice} CR</button>
              </div>
            </div>
          </div>
        `;
      }),
      ...fittedParts.map(({ bay, item }) => {
        const p = PARTS[item.itemId];
        const rmeta = RARITY_META[p.rarity];
        const sellPrice = getPartSellPrice(item.itemId, rep, stats.tradeMult);
        const statStr = formatPartStatChips(item.itemId);
        return `
          <div class="item-card equipped" style="border-color:#2dd4bf;">
            <div class="card-head-with-icon">
              ${renderItemIconHtml('part', item.itemId, 40, p.rarity)}
              <div style="flex:1; min-width:0;">
                <div class="item-head">
                  <span style="color:${rmeta.text};">${p.name}</span>
                  <span class="tag green">FITTED</span>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center; margin-top:4px;">
                  <span class="tag cyan" style="font-size:9px;">${bay.label}</span>
                  <span class="tag" style="font-size:9px;">${p.slot.toUpperCase()} T${p.tier}</span>
                  ${renderMiniShapeHtml(p.shape, p.rarity)}
                  <span style="font-size:10px; color:#cbd5e1;">${formatShapeLabel(p.shape)} &bull; ${p.mass}t</span>
                </div>
              </div>
            </div>
            <div class="item-desc">${statStr ? `<strong style="color:#5eead4;">${statStr}</strong><br/>` : ''}${p.description}</div>
            <div class="item-foot">
              <span class="tag green">SELL: +${sellPrice} CR</span>
              <div class="btn-row">
                <button class="pixel-btn btn-sy-stow" data-bay="${bay.id}" data-uid="${item.uid}">STOW</button>
                <button class="pixel-btn gold btn-sy-sell-eq" data-bay="${bay.id}" data-uid="${item.uid}" data-price="${sellPrice}">SELL +${sellPrice} CR</button>
              </div>
            </div>
          </div>
        `;
      }),
    ].join('');

    const hullCards = (Object.keys(HULLS) as HullId[])
      .map((hid) => {
        const h = HULLS[hid];
        const current = HULLS[profile.hullId];
        const tradeIn = Math.floor(current.price * 0.65);
        const netCost = Math.max(0, h.price - tradeIn);
        const isCurrent = profile.hullId === hid;

        // Check if current cargo + any excess equipped parts would fit in the target hull
        const excessParts: string[] = [];
        (Object.keys(h.slots) as SlotType[]).forEach((slot) => {
          const eq = profile.equipped[slot] ?? [];
          if (eq.length > h.slots[slot]) {
            excessParts.push(...eq.slice(h.slots[slot]));
          }
        });
        const hullFit = isCurrent ? { ok: true } : canFitAllItemsInHull(profile, hid, excessParts);
        const hullWarn = !hullFit.ok
          ? `<span class="tag red">${hullFit.reason === 'mass' ? 'CARGO TOO HEAVY' : 'CARGO WON\'T FIT'}</span>`
          : '';

        return `
          <div class="item-card ${isCurrent ? 'equipped' : ''}">
            <div class="card-head-with-icon">
              ${renderHullIconHtml(hid, 50)}
              <div style="flex:1; min-width:0;">
                <div class="item-head">
                  <span>${h.name}</span>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:4px;">
                  <span class="tag cyan">${h.cargoCols}×${h.cargoRows} GRID (${h.cargoCap})</span>
                  <span class="tag green">MAX ${h.maxMass}t</span>
                  <span class="tag gold">FUEL HOLD ${h.fuelHoldCap}</span>
                  ${hullWarn}
                </div>
              </div>
            </div>
            <div class="item-desc">${h.description}<br/>Bays: ${h.slots.weapon}W / ${h.slots.shield}S / ${h.slots.armor}A / ${h.slots.engine}E / ${h.slots.supp} Aux / ${h.slots.drone} Drn</div>
            <div class="item-foot">
              <span class="tag gold">${isCurrent ? 'CURRENT HULL' : `${netCost} CR (w/ trade-in)`}</span>
              <button class="pixel-btn primary btn-buy-hull" data-hid="${hid}" data-cost="${netCost}" ${isCurrent || profile.credits < netCost || !hullFit.ok ? 'disabled' : ''}>
                ${isCurrent ? 'ACTIVE' : 'COMMISSION'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const partCards = stockParts
      .map((pid) => {
        const p = PARTS[pid];
        if (!p) return '';
        const rmeta = RARITY_META[p.rarity];
        const spareInCargo = getCargoPartCount(profile, pid);
        const equippedCount = (profile.equipped[p.slot] ?? []).filter((id) => id === pid).length;
        const fit = canFitInCargo(profile, 'part', pid, 1);
        const canBuy = profile.credits >= p.price && fit.ok;
        const cargoUid = (profile.cargoGrid ?? []).find((it) => it.kind === 'part' && it.itemId === pid)?.uid;
        const sellPrice = getPartSellPrice(pid, rep, stats.tradeMult);

        return `
          <div class="item-card ${equippedCount > 0 ? 'equipped' : ''}" style="border-color:${equippedCount > 0 ? '#2dd4bf' : rmeta.border};">
            <div class="card-head-with-icon">
              ${renderItemIconHtml('part', pid, 40, p.rarity)}
              <div style="flex:1; min-width:0;">
                <div class="item-head">
                  <span style="color:${rmeta.text};">${p.name}</span>
                  <span class="tag">${p.slot.toUpperCase()} T${p.tier}</span>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center; margin-top:4px;">
                  <span class="tag" style="font-size:9px; border-color:${rmeta.border}; color:${rmeta.text};">${rmeta.label}</span>
                  ${renderMiniShapeHtml(p.shape, p.rarity)}
                  <span style="font-size:10px; color:#cbd5e1;">${formatShapeLabel(p.shape)} &bull; ${p.mass}t</span>
                  ${!fit.ok ? `<span class="tag red" style="font-size:9px;">${fit.reason === 'mass' ? 'OVER MASS' : 'NO GRID'}</span>` : ''}
                </div>
              </div>
            </div>
            <div class="item-desc">${p.description}</div>
            <div class="item-foot">
              <span class="tag gold">${p.price} CR (Hold: ${spareInCargo} &bull; Fit: ${equippedCount})</span>
              <div class="btn-row">
                <button class="pixel-btn primary btn-buy-part" data-pid="${pid}" data-price="${p.price}" ${!canBuy ? 'disabled' : ''}>BUY</button>
                ${spareInCargo > 0 && cargoUid ? `<button class="pixel-btn primary btn-mount-part" data-pid="${pid}" data-slot="${p.slot}" data-uid="${cargoUid}">MOUNT</button>` : ''}
                ${spareInCargo > 0 && cargoUid ? `<button class="pixel-btn gold btn-sy-sell-cargo" data-uid="${cargoUid}" data-price="${sellPrice}">SELL +${sellPrice}</button>` : ''}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="service-bar">
        <span><strong>MAINTENANCE BAY</strong> &bull; Hold Parts: <strong style="color:#fbbf24;">${cargoParts.length}</strong> &bull; Fitted: <strong style="color:#5eead4;">${fittedParts.length}</strong></span>
        <div class="btn-row">
          <button id="btn-sy-repair" class="pixel-btn primary" ${missingHull <= 0 || profile.credits < repairCost ? 'disabled' : ''}>
            ${missingHull <= 0 ? 'HULL 100%' : freeServices ? 'FREE REPAIR' : `REPAIR (${repairCost} CR)`}
          </button>
          <button id="btn-sy-refuel" class="pixel-btn primary" ${missingFuel <= 0 || profile.credits < refuelCost ? 'disabled' : ''}>
            ${missingFuel <= 0 ? 'FUEL FULL' : freeServices ? 'FREE REFUEL' : `REFUEL (${refuelCost} CR)`}
          </button>
        </div>
      </div>
      ${this.renderCargoLimitStripHtml(profile)}
      ${renderFuelHoldHtml(profile, true)}
      <div style="font-size:12px; color:#fbbf24; font-weight:700; margin-top:4px;">YOUR EQUIPMENT &amp; SALVAGE (SELL / MOUNT / STOW)</div>
      <div class="card-grid">${ownedPartCards || '<div class="item-card"><div class="item-desc">No spare or fitted equipment onboard.</div></div>'}</div>
      <div style="font-size:12px; color:#38bdf8; font-weight:700; margin-top:4px;">STARSHIP HULLS</div>
      <div class="card-grid">${hullCards}</div>
      <div style="font-size:12px; color:#38bdf8; font-weight:700; margin-top:6px;">LOCAL OUTFITTER STOCK</div>
      <div class="card-grid">${partCards}</div>
    `;

    container.querySelector('#btn-sy-repair')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onRepairShip(repairCost);
    });
    container.querySelector('#btn-sy-refuel')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onRefuelShip(refuelCost);
    });
    bindFuelHoldEvents(container, {
      onClickSfx: () => this.cb.onClickSfx(),
      onUseFuelHoldCell: () => this.cb.onUseFuelHoldCell(),
      onToggleAutoRefuel: () => this.cb.onToggleAutoRefuel(),
      onStoreFuelInHold: () => this.cb.onStoreFuelInHold(),
      onUnloadFuelFromHold: () => this.cb.onUnloadFuelFromHold(),
    });
    container.querySelectorAll('.btn-buy-hull').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onBuyHull(el.dataset.hid as HullId, Number(el.dataset.cost));
      });
    });
    container.querySelectorAll('.btn-buy-part').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onBuyPart(el.dataset.pid!, Number(el.dataset.price));
      });
    });
    container.querySelectorAll('.btn-mount-part, .btn-sy-mount-owned').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onEquipPart(el.dataset.pid!, el.dataset.slot as SlotType, el.dataset.uid);
      });
    });
    container.querySelectorAll('.btn-sy-sell-cargo').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onSellCargoPart(el.dataset.uid!, Number(el.dataset.price));
      });
    });
    container.querySelectorAll('.btn-sy-stow').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onStowEquippedPart(el.dataset.bay!, el.dataset.uid!);
      });
    });
    container.querySelectorAll('.btn-sy-sell-eq').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.cb.onClickSfx();
        this.cb.onSellEquippedPart(el.dataset.bay!, el.dataset.uid!, Number(el.dataset.price));
      });
    });
  }

  private renderContracts(
    container: HTMLElement,
    hubId: string,
    hubName: string,
    faction: FactionId,
    profile: PlayerProfile
  ): void {
    if (!this.hubContracts.has(hubId)) {
      this.hubContracts.set(hubId, generateHubContracts(hubName, hubId, faction, profile.currentSystemId));
    }
    const available = this.hubContracts.get(hubId)!;

    const activeHtml = profile.activeContracts
      .map((c) => {
        const fac = FACTIONS[c.faction];
        let ready = false;
        let progText = '';
        if (c.type === 'delivery' || c.type === 'smuggle') {
          const have = profile.cargo[c.requiredCommodity!] ?? 0;
          const req = c.requiredAmount ?? 1;
          ready = have >= req && (!c.targetStationId || c.targetStationId === hubId || true);
          progText = `Cargo: ${have}/${req} ${COMMODITIES[c.requiredCommodity!].name}`;
        } else {
          const req = c.targetKills ?? 1;
          ready = c.progress >= req;
          progText = `Progress: ${c.progress}/${req}`;
        }
        return `
          <div class="item-card equipped">
            <div class="item-head">
              <span>${c.title}</span>
              <span class="tag" style="color:${fac.color}; border-color:${fac.color}">${fac.name}</span>
            </div>
            <div class="item-desc">${c.description}<br/><strong>${progText}</strong></div>
            <div class="item-foot">
              <span class="tag gold">+${c.rewardCredits} CR / +${c.rewardRep} Rep</span>
              <button class="pixel-btn primary btn-turnin" data-cid="${c.id}" ${!ready ? 'disabled' : ''}>
                ${ready ? 'CLAIM REWARD' : 'IN PROGRESS'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const availHtml = available
      .map((c) => {
        const fac = FACTIONS[c.faction];
        const already = profile.activeContracts.some((a) => a.id === c.id);
        return `
          <div class="item-card">
            <div class="item-head">
              <span>${c.title}</span>
              <span class="tag" style="color:${fac.color}; border-color:${fac.color}">${c.type.toUpperCase()}</span>
            </div>
            <div class="item-desc">${c.description}</div>
            <div class="item-foot">
              <span class="tag gold">+${c.rewardCredits} CR / +${c.rewardRep} Rep</span>
              <button class="pixel-btn gold btn-accept" data-cid="${c.id}" ${already || profile.activeContracts.length >= 4 ? 'disabled' : ''}>
                ${already ? 'ACCEPTED' : 'ACCEPT'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div style="font-size:12px; color:#2dd4bf; font-weight:700;">ACTIVE CONTRACTS (${profile.activeContracts.length}/4)</div>
      <div class="card-grid">${activeHtml || '<div class="item-card"><div class="item-desc">No active contracts. Accept freelance work below!</div></div>'}</div>
      <div style="font-size:12px; color:#fbbf24; font-weight:700; margin-top:6px;">AVAILABLE BOARD AT ${hubName.toUpperCase()}</div>
      <div class="card-grid">${availHtml}</div>
    `;

    container.querySelectorAll('.btn-accept').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = (btn as HTMLElement).dataset.cid!;
        const found = available.find((c) => c.id === cid);
        if (!found) return;
        this.cb.onClickSfx();
        this.cb.onAcceptContract({ ...found });
        this.hubContracts.set(
          hubId,
          available.filter((c) => c.id !== cid)
        );
      });
    });

    container.querySelectorAll('.btn-turnin').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSfx();
        this.cb.onTurnInContract((btn as HTMLElement).dataset.cid!);
      });
    });
  }

  private renderCrewAndFactions(container: HTMLElement, profile: PlayerProfile): void {
    const facCards = (Object.keys(FACTIONS) as FactionId[])
      .map((fid) => {
        const f = FACTIONS[fid];
        const rep = profile.reputation[fid] ?? 0;
        const standing =
          rep >= 30 ? 'ALLIED' : rep >= 10 ? 'FRIENDLY' : rep <= -15 ? 'HOSTILE' : 'NEUTRAL';
        return `
          <div class="item-card">
            <div class="item-head">
              <span style="color:${f.color}">${f.name}</span>
              <span class="tag">${standing} (${rep >= 0 ? '+' : ''}${rep})</span>
            </div>
            <div class="item-desc">${f.summary}</div>
          </div>
        `;
      })
      .join('');

    const crewCards = CREW_ROSTER.map((m) => {
      const hired = profile.crew.includes(m.id);
      const reqOk = !m.factionReq || (profile.reputation[m.factionReq.faction] ?? 0) >= m.factionReq.minRep;
      return `
        <div class="item-card ${hired ? 'equipped' : ''}">
          <div class="card-head-with-icon">
            ${renderCrewIconHtml(m.id, m.name, 46)}
            <div style="flex:1; min-width:0;">
              <div class="item-head">
                <span>${m.name}</span>
              </div>
              <div style="margin-top:4px;">
                <span class="tag cyan">${m.role}</span>
              </div>
            </div>
          </div>
          <div class="item-desc">${m.bonusText}${m.factionReq ? `<br/>Req: ${FACTIONS[m.factionReq.faction].name} +${m.factionReq.minRep}` : ''}</div>
          <div class="item-foot">
            <span class="tag gold">${hired ? 'ON ROSTER' : `${m.hireCost} CR`}</span>
            <button class="pixel-btn primary btn-hire" data-mid="${m.id}" ${hired || !reqOk || profile.credits < m.hireCost ? 'disabled' : ''}>
              ${hired ? 'HIRED' : 'HIRE'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div style="font-size:12px; color:#38bdf8; font-weight:700;">SECTOR FACTIONS &amp; STANDING</div>
      <div class="card-grid">${facCards}</div>
      <div style="font-size:12px; color:#2dd4bf; font-weight:700; margin-top:6px;">SPECIALIST CREW LOUNGE</div>
      <div class="card-grid">${crewCards}</div>
    `;

    container.querySelectorAll('.btn-hire').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSfx();
        this.cb.onHireCrew((btn as HTMLElement).dataset.mid!);
      });
    });
  }
}
