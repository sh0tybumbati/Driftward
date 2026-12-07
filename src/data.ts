import {
  AsteroidBeltDef,
  CommodityDef,
  CommodityId,
  ComputedShipStats,
  ContractDef,
  CrewDef,
  DroneAbilityId,
  FactionId,
  FoundryRecipeDef,
  HullDef,
  HullId,
  OrbitTierDef,
  OrbitTierId,
  PartDef,
  PlanetDef,
  PlayerProfile,
  PlayerStationDef,
  StarSystemDef,
  StarSystemId,
  StationDef,
  StationModuleDef,
  StationModuleId,
  StationTradeOrder,
} from './types';

export const WORLD_WIDTH = 13000;
export const WORLD_HEIGHT = 13000;
export const WARP_DRIVE_FUEL_COST = 25;

export const STATION_MODULES: Record<StationModuleId, StationModuleDef> = {
  trade: {
    id: 'trade',
    name: 'Trading Hub',
    shortName: 'TRD',
    color: '#2dd4bf',
    colorNum: 0x2dd4bf,
    summary: 'Opens custom Buy/Sell orders for visiting NPC traders and generates passive trade profits.',
    buildCreditCost: 700,
    matCreditCost: 450,
    matOreCost: 4,
    matCrystalCost: 0,
    upgradeBaseCredits: 750,
    upgradeOreCost: 4,
  },
  mining: {
    id: 'mining',
    name: 'Mining Depot',
    shortName: 'MIN',
    color: '#fbbf24',
    colorNum: 0xfbbf24,
    summary: 'Launches autonomous mining drones to harvest asteroids/deep-space veins and build extra Mining Drones.',
    buildCreditCost: 650,
    matCreditCost: 400,
    matOreCost: 4,
    matCrystalCost: 0,
    upgradeBaseCredits: 700,
    upgradeOreCost: 4,
  },
  foundry: {
    id: 'foundry',
    name: 'Foundry & Refinery',
    shortName: 'FND',
    color: '#fb923c',
    colorNum: 0xfb923c,
    summary: 'Refines raw ore & crystals into Fuel Cells, Ship Equipment, Mining Drones, and Starship Hulls.',
    buildCreditCost: 750,
    matCreditCost: 500,
    matOreCost: 5,
    matCrystalCost: 1,
    upgradeBaseCredits: 800,
    upgradeOreCost: 5,
  },
  military: {
    id: 'military',
    name: 'Military Base',
    shortName: 'MIL',
    color: '#f43f5e',
    colorNum: 0xf43f5e,
    summary: 'Mounts defense turrets, deploys patrol fighters that earn pirate bounties, and posts defense contracts.',
    buildCreditCost: 800,
    matCreditCost: 550,
    matOreCost: 4,
    matCrystalCost: 1,
    upgradeBaseCredits: 850,
    upgradeOreCost: 5,
  },
  shipyard: {
    id: 'shipyard',
    name: 'Shipyard',
    shortName: 'SYD',
    color: '#38bdf8',
    colorNum: 0x38bdf8,
    summary: 'Provides free hull repair & refueling plus starship hull and equipment purchasing.',
    buildCreditCost: 900,
    matCreditCost: 600,
    matOreCost: 5,
    matCrystalCost: 1,
    upgradeBaseCredits: 950,
    upgradeOreCost: 5,
  },
};

export const STATION_MODULE_LIST: StationModuleDef[] = [
  STATION_MODULES.trade,
  STATION_MODULES.mining,
  STATION_MODULES.foundry,
  STATION_MODULES.military,
  STATION_MODULES.shipyard,
];

export const FOUNDRY_RECIPES: FoundryRecipeDef[] = [
  {
    id: 'ref_fuel',
    name: 'Refine Fuel Cells',
    category: 'refine',
    outputKind: 'commodity',
    outputId: 'fuel',
    outputQty: 2,
    inputs: { ore: 2 },
    craftSeconds: 5,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Smelts Raw Iron Ore into 2 compressed deuterium Fuel Cells.',
  },
  {
    id: 'ref_fuel_crys',
    name: 'Aether-Enriched Fuel',
    category: 'refine',
    outputKind: 'commodity',
    outputId: 'fuel',
    outputQty: 4,
    inputs: { ore: 1, crystals: 1 },
    craftSeconds: 5,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Catalyzes Aether Crystals with Ore to yield 4 high-density Fuel Cells.',
  },
  {
    id: 'ref_tech',
    name: 'Fabricate Tech Components',
    category: 'refine',
    outputKind: 'commodity',
    outputId: 'tech',
    outputQty: 1,
    inputs: { ore: 3, crystals: 1 },
    craftSeconds: 7,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Presses refined alloys and crystal micro-relays into valuable Tech Components.',
  },
  {
    id: 'ref_machinery',
    name: 'Assemble Mining Machinery',
    category: 'refine',
    outputKind: 'commodity',
    outputId: 'machinery',
    outputQty: 1,
    inputs: { ore: 5, crystals: 1 },
    craftSeconds: 10,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Forges heavy orbital drill rigs sought by colonies and frontier stations.',
  },
  {
    id: 'ref_reactors',
    name: 'Forge Fusion Reactor Core',
    category: 'refine',
    outputKind: 'commodity',
    outputId: 'reactors',
    outputQty: 1,
    inputs: { ore: 6, crystals: 3 },
    craftSeconds: 14,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Constructs a high-value Fusion Reactor Core for top-tier shipyard trade.',
  },
  {
    id: 'mfg_station_drone',
    name: 'Deploy Station Mining Drone',
    category: 'drone',
    outputKind: 'station_drone',
    outputId: 'station_drone',
    outputQty: 1,
    inputs: { ore: 4, crystals: 1 },
    craftSeconds: 8,
    reqModules: ['mining'],
    reqLevel: 1,
    description: 'Builds an extra autonomous Mining Drone permanently assigned to this station (max +3).',
  },
  {
    id: 'mfg_dr_mining',
    name: 'Prospector Mining Drone (Gear)',
    category: 'drone',
    outputKind: 'part',
    outputId: 'dr_mining',
    outputQty: 1,
    inputs: { ore: 3, crystals: 1 },
    craftSeconds: 9,
    reqModules: ['foundry', 'mining'],
    reqLevel: 1,
    description: 'Manufactures a ship-mountable Prospector Mining Drone for your bay or market sale.',
  },
  {
    id: 'mfg_dr_combat',
    name: 'Valkyrie Combat Drone',
    category: 'drone',
    outputKind: 'part',
    outputId: 'dr_combat',
    outputQty: 1,
    inputs: { ore: 5, crystals: 2 },
    craftSeconds: 11,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Builds an armed interceptor drone for ship deployment or high-margin market sale.',
  },
  {
    id: 'mfg_dr_repair',
    name: 'Nanite Repair Drone',
    category: 'drone',
    outputKind: 'part',
    outputId: 'dr_repair',
    outputQty: 1,
    inputs: { ore: 5, crystals: 3 },
    craftSeconds: 12,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Assembles a nanite repair drone capable of restoring ship hull and shields.',
  },
  {
    id: 'mfg_wp_pulse',
    name: 'Mk1 Pulse Laser',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'wp_pulse',
    outputQty: 1,
    inputs: { ore: 4 },
    craftSeconds: 8,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Fabricates a standard Mk1 Pulse Laser emitter from refined ore.',
  },
  {
    id: 'mfg_sh_deflector',
    name: 'Mk1 Deflector',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'sh_deflector',
    outputQty: 1,
    inputs: { ore: 3, crystals: 1 },
    craftSeconds: 8,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Winds crystal field coils into a civilian Mk1 Deflector shield unit.',
  },
  {
    id: 'mfg_ar_alloy',
    name: 'Alloy Plating',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'ar_alloy',
    outputQty: 1,
    inputs: { ore: 4 },
    craftSeconds: 7,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Rolls raw iron into reinforced Alloy Plating armor.',
  },
  {
    id: 'mfg_en_ion',
    name: 'Ion Thruster',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'en_ion',
    outputQty: 1,
    inputs: { ore: 3, crystals: 1 },
    craftSeconds: 8,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Machines an Ion Thruster drive unit for ship fitment or trade.',
  },
  {
    id: 'mfg_sup_mining',
    name: 'Mining Laser Rig',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'sup_mining',
    outputQty: 1,
    inputs: { ore: 3, crystals: 1 },
    craftSeconds: 8,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Focuses crystal lenses into an auxiliary Mining Laser Rig.',
  },
  {
    id: 'mfg_wp_repeater',
    name: 'Twin Repeater',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'wp_repeater',
    outputQty: 1,
    inputs: { ore: 6, crystals: 2 },
    craftSeconds: 11,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Machined rapid-cycle twin laser assembly.',
  },
  {
    id: 'mfg_sh_aegis',
    name: 'Aegis Barrier',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'sh_aegis',
    outputQty: 1,
    inputs: { ore: 5, crystals: 2 },
    craftSeconds: 11,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Guild-spec emerald barrier generator.',
  },
  {
    id: 'mfg_ar_reactive',
    name: 'Reactive Hull',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'ar_reactive',
    outputQty: 1,
    inputs: { ore: 7, crystals: 1 },
    craftSeconds: 11,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Layered reactive armor bulkhead.',
  },
  {
    id: 'mfg_en_afterburner',
    name: 'Afterburner Core',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'en_afterburner',
    outputQty: 1,
    inputs: { ore: 5, crystals: 2 },
    craftSeconds: 11,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'High-output amber plasma thruster core.',
  },
  {
    id: 'mfg_wp_plasma',
    name: 'Plasma Cannon',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'wp_plasma',
    outputQty: 1,
    inputs: { ore: 8, crystals: 3 },
    craftSeconds: 13,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Heavy amber plasma slug cannon.',
  },
  {
    id: 'mfg_wp_rail',
    name: 'Driftward Rail Lance',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'wp_rail',
    outputQty: 1,
    inputs: { ore: 12, crystals: 5 },
    craftSeconds: 16,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Hyper-velocity electromagnetic rail lance.',
  },
  {
    id: 'mfg_sh_flux',
    name: 'Solaris Flux Matrix',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'sh_flux',
    outputQty: 1,
    inputs: { ore: 8, crystals: 4 },
    craftSeconds: 14,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Military-grade golden capacitor shield matrix.',
  },
  {
    id: 'mfg_ar_titan',
    name: 'Titan Composite',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'ar_titan',
    outputQty: 1,
    inputs: { ore: 10, crystals: 2 },
    craftSeconds: 14,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Heavy warship composite armor.',
  },
  {
    id: 'mfg_en_vector',
    name: 'Vector Hyper-Drive',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'en_vector',
    outputQty: 1,
    inputs: { ore: 8, crystals: 4 },
    craftSeconds: 14,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Experimental violet gimbaled thruster.',
  },
  {
    id: 'mfg_sup_warp',
    name: 'Interstellar Warp Drive',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'sup_warp',
    outputQty: 1,
    inputs: { ore: 8, crystals: 5 },
    craftSeconds: 15,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Deep-space warp core for interstellar star jumps.',
  },
  {
    id: 'mfg_sup_tractor',
    name: 'Tractor Beam',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'sup_tractor',
    outputQty: 1,
    inputs: { ore: 4, crystals: 1 },
    craftSeconds: 9,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Assembles a graviton Tractor Beam that pulls dropped ores and crates from 480px.',
  },
  {
    id: 'mfg_sup_tractor_heavy',
    name: 'Heavy Tractor Beam',
    category: 'equipment',
    outputKind: 'part',
    outputId: 'sup_tractor_heavy',
    outputQty: 1,
    inputs: { ore: 6, crystals: 3 },
    craftSeconds: 13,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Constructs a Heavy Tractor Beam matching full 640px drone range.',
  },
  {
    id: 'mfg_hull_scout',
    name: 'Valkyrie Scout Hull',
    category: 'hull',
    outputKind: 'hull',
    outputId: 'scout',
    outputQty: 1,
    inputs: { ore: 10, crystals: 2 },
    craftSeconds: 15,
    reqModules: ['foundry'],
    reqLevel: 1,
    description: 'Manufactures a complete Valkyrie Scout starship hull for swap or market sale.',
  },
  {
    id: 'mfg_hull_freighter',
    name: 'Mule Hauler Hull',
    category: 'hull',
    outputKind: 'hull',
    outputId: 'freighter',
    outputQty: 1,
    inputs: { ore: 18, crystals: 4 },
    craftSeconds: 20,
    reqModules: ['foundry'],
    reqLevel: 2,
    description: 'Constructs a heavy Mule Hauler freighter chassis for swap or high-value export.',
  },
  {
    id: 'mfg_hull_corvette',
    name: 'Bastion Corvette Hull',
    category: 'hull',
    outputKind: 'hull',
    outputId: 'corvette',
    outputQty: 1,
    inputs: { ore: 26, crystals: 7 },
    craftSeconds: 26,
    reqModules: ['foundry'],
    reqLevel: 3,
    description: 'Forges an armored Bastion Corvette gunship hull for fleet command or lucrative sale.',
  },
];

export function getHullMarketValue(hullId: HullId): number {
  if (hullId === 'scout') return 850;
  return HULLS[hullId]?.price ?? 1000;
}

export function getDefaultCommodityOrder(cid: CommodityId): StationTradeOrder {
  const base = COMMODITIES[cid]?.basePrice ?? 50;
  const sellByDefault = cid === 'ore' || cid === 'crystals' || cid === 'fuel';
  return {
    buyEnabled: false,
    sellEnabled: sellByDefault,
    buyPrice: Math.max(8, Math.round(base * 0.85)),
    sellPrice: Math.max(10, Math.round(base * 1.15)),
  };
}

export function getDefaultPartOrder(partId: string): StationTradeOrder {
  const base = PARTS[partId]?.price ?? 200;
  return {
    buyEnabled: false,
    sellEnabled: true,
    buyPrice: Math.max(25, Math.round(base * 0.7)),
    sellPrice: Math.max(30, Math.round(base * 1.05)),
  };
}

export function getDefaultHullOrder(hullId: HullId): StationTradeOrder {
  const base = getHullMarketValue(hullId);
  return {
    buyEnabled: false,
    sellEnabled: true,
    buyPrice: Math.round(base * 0.75),
    sellPrice: Math.round(base * 1.1),
  };
}

export function computeStationStorageCap(ps: PlayerStationDef): number {
  const miningLv = ps.modules.mining ?? 0;
  const tradeLv = ps.modules.trade ?? 0;
  const foundryLv = ps.modules.foundry ?? 0;
  return 80 + miningLv * 60 + tradeLv * 40 + foundryLv * 50;
}

export function hydratePlayerStation(ps: PlayerStationDef): PlayerStationDef {
  if (typeof ps.operatingFund !== 'number' || Number.isNaN(ps.operatingFund)) {
    ps.operatingFund = 0;
  }
  if (!ps.storedResources) ps.storedResources = {};
  if (!ps.storedParts) ps.storedParts = {};
  if (!ps.storedHulls) ps.storedHulls = {};
  if (!ps.commodityOrders) ps.commodityOrders = {};
  for (const cid of Object.keys(COMMODITIES) as CommodityId[]) {
    if (!ps.commodityOrders[cid]) {
      ps.commodityOrders[cid] = getDefaultCommodityOrder(cid);
    }
  }
  if (!ps.partOrders) ps.partOrders = {};
  if (!ps.hullOrders) ps.hullOrders = {};
  for (const hid of Object.keys(HULLS) as HullId[]) {
    if (!ps.hullOrders[hid]) {
      ps.hullOrders[hid] = getDefaultHullOrder(hid);
    }
  }
  if (!Array.isArray(ps.productionQueue)) ps.productionQueue = [];
  if (typeof ps.extraMiningDrones !== 'number') ps.extraMiningDrones = 0;
  if (typeof ps.piratesCleared !== 'number') ps.piratesCleared = 0;
  if (typeof ps.defenseBountiesEarned !== 'number') ps.defenseBountiesEarned = 0;
  ps.storageCap = Math.max(ps.storageCap ?? 80, computeStationStorageCap(ps));
  return ps;
}

export function getPlanetOrbitTiers(planet: PlanetDef): OrbitTierDef[] {
  const mid = Math.max(planet.radiusPx + 185, planet.orbitRadiusPx);
  const low = Math.max(planet.radiusPx + 85, mid - 105);
  const high = mid + 110;
  return [
    { tier: 'low', label: 'Low Orbit', shortLabel: 'LOW', radius: low },
    { tier: 'mid', label: 'Mid Orbit', shortLabel: 'MID', radius: mid },
    { tier: 'high', label: 'High Orbit', shortLabel: 'HIGH', radius: high },
  ];
}

export function getSystemWorldSize(system: StarSystemDef): number {
  return system.worldSize ?? 8000;
}

export function getShipyardPartsForLevel(level: number): string[] {
  const all = Object.values(PARTS);
  const maxTier = level >= 3 ? 4 : level === 2 ? 3 : 2;
  return all.filter((p) => p.tier <= maxTier).map((p) => p.id);
}

export const HULLS: Record<HullId, HullDef> = {
  scout: {
    id: 'scout',
    name: 'Valkyrie Scout',
    role: 'Interceptor / Prospector',
    price: 0,
    spriteKey: 'ship_scout',
    displayScale: 0.25,
    cargoCols: 5,
    cargoRows: 4,
    cargoCap: 20,
    maxMass: 40,
    fuelHoldCap: 4,
    baseHull: 110,
    baseSpeed: 360,
    baseAccel: 560,
    turnRate: 9,
    slots: { weapon: 1, shield: 1, armor: 1, engine: 1, supp: 3, drone: 1 },
    equipmentBays: [
      { id: 'weapon_1', slot: 'weapon', label: 'NOSE HARDPOINT', cols: 3, rows: 2, layoutX: 540, layoutY: 198, mountX: 518, mountY: 235 },
      { id: 'shield_1', slot: 'shield', label: 'SHIELD CORE', cols: 3, rows: 2, layoutX: 148, layoutY: 20, mountX: 315, mountY: 165 },
      { id: 'armor_1', slot: 'armor', label: 'HULL PLATING', cols: 3, rows: 2, layoutX: 274, layoutY: 20, mountX: 390, mountY: 175 },
      { id: 'engine_1', slot: 'engine', label: 'THRUSTER BAY', cols: 2, rows: 3, layoutX: 38, layoutY: 185, mountX: 175, mountY: 235 },
      { id: 'supp_1', slot: 'supp', label: 'AUXILIARY DECK', cols: 3, rows: 3, layoutX: 155, layoutY: 354, mountX: 310, mountY: 290 },
      { id: 'drone_1', slot: 'drone', label: 'DRONE BAY', cols: 2, rows: 2, layoutX: 325, layoutY: 362, mountX: 405, mountY: 280 },
    ],
    weaponMounts: [{ x: 24, y: 0 }],
    thrusterMounts: [
      { x: -24, y: -11 },
      { x: -24, y: 11 },
    ],
    shieldRadius: 38,
    description: 'Nimble starfighter with a 5x4 cargo bay, 3x3 auxiliary deck, and twin thrusters.',
  },
  freighter: {
    id: 'freighter',
    name: 'Mule Hauler',
    role: 'Merchant / Heavy Miner',
    price: 1600,
    spriteKey: 'ship_freighter',
    displayScale: 0.30,
    cargoCols: 9,
    cargoRows: 6,
    cargoCap: 54,
    maxMass: 140,
    fuelHoldCap: 8,
    baseHull: 185,
    baseSpeed: 270,
    baseAccel: 390,
    turnRate: 6,
    slots: { weapon: 2, shield: 1, armor: 1, engine: 1, supp: 4, drone: 2 },
    equipmentBays: [
      { id: 'weapon_1', slot: 'weapon', label: 'PORT PYLON', cols: 3, rows: 2, layoutX: 486, layoutY: 44, mountX: 470, mountY: 165 },
      { id: 'weapon_2', slot: 'weapon', label: 'STBD PYLON', cols: 3, rows: 2, layoutX: 486, layoutY: 352, mountX: 470, mountY: 305 },
      { id: 'shield_1', slot: 'shield', label: 'SHIELD CORE', cols: 3, rows: 2, layoutX: 148, layoutY: 22, mountX: 285, mountY: 175 },
      { id: 'armor_1', slot: 'armor', label: 'HULL BULKHEAD', cols: 3, rows: 3, layoutX: 274, layoutY: 22, mountX: 385, mountY: 195 },
      { id: 'engine_1', slot: 'engine', label: 'NACELLE DRIVE', cols: 2, rows: 3, layoutX: 38, layoutY: 185, mountX: 165, mountY: 235 },
      { id: 'supp_1', slot: 'supp', label: 'AUXILIARY DECK', cols: 4, rows: 3, layoutX: 150, layoutY: 358, mountX: 295, mountY: 290 },
      { id: 'drone_1', slot: 'drone', label: 'DRONE HANGAR', cols: 3, rows: 2, layoutX: 325, layoutY: 366, mountX: 390, mountY: 290 },
    ],
    weaponMounts: [
      { x: 26, y: -14 },
      { x: 26, y: 14 },
    ],
    thrusterMounts: [
      { x: -30, y: -12 },
      { x: -30, y: 12 },
    ],
    shieldRadius: 46,
    description: 'Reinforced merchant vessel with a massive 9x6 hold, 4x3 utility bay, and 3x2 drone hangar.',
  },
  corvette: {
    id: 'corvette',
    name: 'Bastion Corvette',
    role: 'Gunship / Privateer',
    price: 3800,
    spriteKey: 'ship_corvette',
    displayScale: 0.34,
    cargoCols: 7,
    cargoRows: 5,
    cargoCap: 35,
    maxMass: 75,
    fuelHoldCap: 6,
    baseHull: 275,
    baseSpeed: 310,
    baseAccel: 460,
    turnRate: 7,
    slots: { weapon: 2, shield: 2, armor: 2, engine: 1, supp: 4, drone: 2 },
    equipmentBays: [
      { id: 'weapon_1', slot: 'weapon', label: 'PORT CANNON', cols: 3, rows: 2, layoutX: 486, layoutY: 44, mountX: 500, mountY: 185 },
      { id: 'weapon_2', slot: 'weapon', label: 'STBD CANNON', cols: 3, rows: 2, layoutX: 486, layoutY: 356, mountX: 500, mountY: 285 },
      { id: 'shield_1', slot: 'shield', label: 'SHIELD MATRIX', cols: 3, rows: 3, layoutX: 148, layoutY: 22, mountX: 295, mountY: 185 },
      { id: 'armor_1', slot: 'armor', label: 'TITAN PLATING', cols: 3, rows: 3, layoutX: 274, layoutY: 22, mountX: 390, mountY: 195 },
      { id: 'engine_1', slot: 'engine', label: 'QUAD THRUSTERS', cols: 2, rows: 3, layoutX: 38, layoutY: 185, mountX: 165, mountY: 235 },
      { id: 'supp_1', slot: 'supp', label: 'AUXILIARY DECK', cols: 4, rows: 3, layoutX: 150, layoutY: 358, mountX: 300, mountY: 285 },
      { id: 'drone_1', slot: 'drone', label: 'DRONE BAY', cols: 3, rows: 2, layoutX: 325, layoutY: 366, mountX: 395, mountY: 285 },
    ],
    weaponMounts: [
      { x: 34, y: -14 },
      { x: 34, y: 14 },
    ],
    thrusterMounts: [
      { x: -34, y: -15 },
      { x: -34, y: -5 },
      { x: -34, y: 5 },
      { x: -34, y: 15 },
    ],
    shieldRadius: 52,
    description: 'Armored warship with twin cannon pods, 3x3 defense matrices, 4x3 aux deck, and 3x2 drone bay.',
  },
};

export const PARTS: Record<string, PartDef> = {
  wp_pulse: {
    id: 'wp_pulse',
    name: 'Mk1 Pulse Laser',
    slot: 'weapon',
    price: 200,
    tier: 1,
    rarity: 'common',
    shape: [[1, 1]],
    mass: 4.0,
    description: 'Reliable cyan laser bolt emitter. Balanced rate and energy efficiency.',
    stats: { damage: 16, fireRate: 4.5, projectileSpeed: 760, projectileColor: 0x38bdf8, spreadCount: 1 },
  },
  wp_repeater: {
    id: 'wp_repeater',
    name: 'Twin Repeater',
    slot: 'weapon',
    price: 550,
    tier: 2,
    rarity: 'uncommon',
    shape: [
      [1, 1],
      [1, 0],
    ],
    mass: 6.0,
    description: 'Fires twin rapid-cycle bolts in parallel. Ideal for dogfighting.',
    stats: { damage: 13, fireRate: 6.2, projectileSpeed: 820, projectileColor: 0x2dd4bf, spreadCount: 2 },
  },
  wp_plasma: {
    id: 'wp_plasma',
    name: 'Plasma Cannon',
    slot: 'weapon',
    price: 980,
    tier: 3,
    rarity: 'rare',
    shape: [
      [1, 1],
      [1, 1],
    ],
    mass: 8.0,
    description: 'High-heat amber plasma slugs that shred shields and pirate hulls.',
    stats: { damage: 34, fireRate: 2.8, projectileSpeed: 690, projectileColor: 0xfbbf24, spreadCount: 1 },
  },
  wp_rail: {
    id: 'wp_rail',
    name: 'Driftward Rail Lance',
    slot: 'weapon',
    price: 1650,
    tier: 4,
    rarity: 'epic',
    shape: [[1, 1, 1]],
    mass: 9.5,
    description: 'Hyper-velocity crimson-violet slugs with devastating armor punch.',
    stats: { damage: 48, fireRate: 2.4, projectileSpeed: 1050, projectileColor: 0xf43f5e, spreadCount: 1 },
  },

  sh_deflector: {
    id: 'sh_deflector',
    name: 'Mk1 Deflector',
    slot: 'shield',
    price: 180,
    tier: 1,
    rarity: 'common',
    shape: [[1], [1]],
    mass: 3.5,
    description: 'Standard civilian energy barrier. +60 Shield, 5/s recharge.',
    stats: { shieldMax: 60, shieldRegen: 5, shieldColor: 0x38bdf8 },
  },
  sh_aegis: {
    id: 'sh_aegis',
    name: 'Aegis Barrier',
    slot: 'shield',
    price: 620,
    tier: 2,
    rarity: 'uncommon',
    shape: [
      [1, 1],
      [1, 1],
    ],
    mass: 6.5,
    description: 'Guild-spec emerald barrier. +110 Shield, 9/s recharge.',
    stats: { shieldMax: 110, shieldRegen: 9, shieldColor: 0x4ade80 },
  },
  sh_flux: {
    id: 'sh_flux',
    name: 'Solaris Flux Matrix',
    slot: 'shield',
    price: 1350,
    tier: 3,
    rarity: 'rare',
    shape: [
      [1, 1, 1],
      [0, 1, 0],
    ],
    mass: 8.0,
    description: 'Military golden capacitor shield. +175 Shield, 14/s recharge.',
    stats: { shieldMax: 175, shieldRegen: 14, shieldColor: 0xfbbf24 },
  },

  ar_alloy: {
    id: 'ar_alloy',
    name: 'Alloy Plating',
    slot: 'armor',
    price: 160,
    tier: 1,
    rarity: 'common',
    shape: [[1, 1]],
    mass: 5.0,
    description: 'Light hull reinforcement. +30 Max Hull, 8% damage reduction.',
    stats: { hullBonus: 30, damageReduction: 0.08 },
  },
  ar_reactive: {
    id: 'ar_reactive',
    name: 'Reactive Hull',
    slot: 'armor',
    price: 580,
    tier: 2,
    rarity: 'uncommon',
    shape: [
      [1, 1],
      [1, 1],
    ],
    mass: 9.0,
    description: 'Layered shock plates. +75 Max Hull, 16% damage reduction.',
    stats: { hullBonus: 75, damageReduction: 0.16 },
  },
  ar_titan: {
    id: 'ar_titan',
    name: 'Titan Composite',
    slot: 'armor',
    price: 1280,
    tier: 3,
    rarity: 'rare',
    shape: [
      [1, 1, 1],
      [1, 1, 1],
    ],
    mass: 14.0,
    description: 'Corvette-grade warship plating. +140 Max Hull, 25% damage reduction.',
    stats: { hullBonus: 140, damageReduction: 0.25 },
  },

  en_ion: {
    id: 'en_ion',
    name: 'Ion Thruster',
    slot: 'engine',
    price: 180,
    tier: 1,
    rarity: 'common',
    shape: [[1], [1]],
    mass: 4.0,
    description: 'Crisp blue ion drive. +30 Top Speed, +60 Accel.',
    stats: { speedBonus: 30, accelBonus: 60, thrusterColor: 0x38bdf8 },
  },
  en_afterburner: {
    id: 'en_afterburner',
    name: 'Afterburner Core',
    slot: 'engine',
    price: 640,
    tier: 2,
    rarity: 'uncommon',
    shape: [
      [1, 0],
      [1, 1],
    ],
    mass: 7.0,
    description: 'High-output amber plasma thrusters. +80 Top Speed, +150 Accel.',
    stats: { speedBonus: 80, accelBonus: 150, thrusterColor: 0xf59e0b },
  },
  en_vector: {
    id: 'en_vector',
    name: 'Vector Hyper-Drive',
    slot: 'engine',
    price: 1320,
    tier: 3,
    rarity: 'epic',
    shape: [
      [0, 1, 0],
      [1, 1, 1],
    ],
    mass: 8.5,
    description: 'Experimental violet gimbaled drive. +135 Top Speed, +240 Accel.',
    stats: { speedBonus: 135, accelBonus: 240, thrusterColor: 0xc084fc },
  },

  sup_dampener: {
    id: 'sup_dampener',
    name: 'Inertial Dampener',
    slot: 'supp',
    price: 220,
    tier: 1,
    rarity: 'common',
    shape: [[1]],
    mass: 2.0,
    description: 'Toggle [Z] between raw Newtonian inertia and crisp damped flight.',
    stats: { suppType: 'dampener' },
  },
  sup_mining: {
    id: 'sup_mining',
    name: 'Mining Laser Rig',
    slot: 'supp',
    price: 260,
    tier: 1,
    rarity: 'common',
    shape: [[1, 1]],
    mass: 3.5,
    description: 'Hold [Shift / Right-Click] to lock a high-yield extraction beam onto asteroids.',
    stats: { suppType: 'mining_laser' },
  },
  sup_scanner: {
    id: 'sup_scanner',
    name: 'Deep Space Radar',
    slot: 'supp',
    price: 420,
    tier: 2,
    rarity: 'uncommon',
    shape: [
      [1, 0],
      [1, 1],
    ],
    mass: 4.5,
    description: 'Doubles mini-map sensor sweep range and reveals hidden salvage pods.',
    stats: { suppType: 'scanner' },
  },
  sup_cloak: {
    id: 'sup_cloak',
    name: 'Phase Stealth Cloak',
    slot: 'supp',
    price: 920,
    tier: 3,
    rarity: 'epic',
    shape: [[1, 1]],
    mass: 4.0,
    description: 'Press [Q] to cloak for 7s, hiding contraband from Navy scans and breaking enemy lock.',
    stats: { suppType: 'cloak' },
  },
  sup_hyper: {
    id: 'sup_hyper',
    name: 'Micro-Hyperdrive',
    slot: 'supp',
    price: 1100,
    tier: 3,
    rarity: 'rare',
    shape: [
      [1, 1],
      [1, 1],
    ],
    mass: 6.5,
    description: 'Press [H] or boost to surge across in-system shipping lanes at massive speed.',
    stats: { suppType: 'hyperdrive', speedBonus: 35 },
  },
  sup_warp: {
    id: 'sup_warp',
    name: 'Interstellar Warp Drive',
    slot: 'supp',
    price: 1250,
    tier: 3,
    rarity: 'epic',
    shape: [
      [1, 1, 1],
      [0, 1, 0],
    ],
    mass: 9.0,
    description: 'Allows direct interstellar jumps from anywhere in space via the [N] Star Map (25 Fuel/jump).',
    stats: { suppType: 'warp_drive' },
  },
  sup_tractor: {
    id: 'sup_tractor',
    name: 'Tractor Beam',
    slot: 'supp',
    price: 380,
    tier: 2,
    rarity: 'uncommon',
    shape: [[1, 1]],
    mass: 3.0,
    description: 'Magnetic graviton emitter that pulls nearby dropped ores, salvage parts, and loot crates toward your ship from drone-scale range (480px).',
    stats: { suppType: 'tractor', tractorRange: 480, tractorSpeed: 320 },
  },
  sup_tractor_heavy: {
    id: 'sup_tractor_heavy',
    name: 'Heavy Tractor Beam',
    slot: 'supp',
    price: 860,
    tier: 3,
    rarity: 'rare',
    shape: [
      [1, 1],
      [1, 0],
    ],
    mass: 5.5,
    description: 'High-output industrial tractor array matching full drone range (640px) to rapidly reel in distant salvage, ores, and crates.',
    stats: { suppType: 'tractor', tractorRange: 640, tractorSpeed: 440 },
  },

  dr_mining: {
    id: 'dr_mining',
    name: 'Prospector Mining Drone',
    slot: 'drone',
    price: 340,
    tier: 1,
    rarity: 'common',
    shape: [[1, 1]],
    mass: 3.5,
    description: 'Press [F] in flight to deploy an autonomous mining drone that harvests nearby asteroids.',
    stats: { droneType: 'mining' },
  },
  dr_combat: {
    id: 'dr_combat',
    name: 'Valkyrie Combat Drone',
    slot: 'drone',
    price: 680,
    tier: 2,
    rarity: 'uncommon',
    shape: [
      [1, 1],
      [1, 0],
    ],
    mass: 4.5,
    description: 'Press [F] in flight to deploy an armed interceptor drone firing 14-dmg bolts at hostiles.',
    stats: { droneType: 'combat', droneDamage: 14, droneFireRate: 1.8 },
  },
  dr_repair: {
    id: 'dr_repair',
    name: 'Nanite Repair Drone',
    slot: 'drone',
    price: 760,
    tier: 2,
    rarity: 'rare',
    shape: [
      [1, 1],
      [1, 1],
    ],
    mass: 5.0,
    description: 'Press [F] in flight to deploy a support drone restoring +4 Hull/s & +4 Shield/s via nanite beam.',
    stats: { droneType: 'repair', droneHealRate: 4 },
  },
};

export const COMMODITIES: Record<CommodityId, CommodityDef> = {
  ore: {
    id: 'ore',
    name: 'Raw Iron Ore',
    basePrice: 36,
    rarity: 'common',
    shape: [[1]],
    mass: 1.5,
    maxStack: 20,
    recyclableFuel: 8,
    description: 'Mined asteroid or planetary ore. Recycle into +8 Fuel anytime.',
  },
  crystals: {
    id: 'crystals',
    name: 'Aether Crystals',
    basePrice: 95,
    rarity: 'uncommon',
    shape: [[1]],
    mass: 1.2,
    maxStack: 12,
    recyclableFuel: 16,
    description: 'Rare glowing crystals from deep belts & fissures. High demand or +16 Fuel.',
  },
  fuel: {
    id: 'fuel',
    name: 'Fuel Cells',
    basePrice: 44,
    rarity: 'common',
    shape: [[1]],
    mass: 1.0,
    maxStack: 15,
    recyclableFuel: 25,
    description: 'Compressed deuterium cells. Consume to restore +25 Fuel anytime.',
  },
  tech: {
    id: 'tech',
    name: 'Tech Components',
    basePrice: 135,
    rarity: 'uncommon',
    shape: [[1]],
    mass: 1.5,
    maxStack: 10,
    description: 'Avionics and micro-reactors prized by mining colonies.',
  },
  luxury: {
    id: 'luxury',
    name: 'Solaris Silks',
    basePrice: 185,
    rarity: 'rare',
    shape: [[1, 1]],
    mass: 4.0,
    maxStack: 1,
    description: 'Bulky sealed bolts of luxury trade cargo for planetary metropolis cities.',
  },
  contraband: {
    id: 'contraband',
    name: 'Contraband Spice',
    basePrice: 260,
    rarity: 'epic',
    shape: [[1], [1]],
    mass: 3.5,
    maxStack: 1,
    illegal: true,
    description: 'Illegal shielded crate. Navy patrols attack on sight unless cloaked!',
  },
  data_drive: {
    id: 'data_drive',
    name: 'Encrypted Data Drive',
    basePrice: 210,
    rarity: 'rare',
    shape: [[1]],
    mass: 0.5,
    maxStack: 6,
    description: 'Salvaged pirate telemetry. Sell at stations or cities for bounty payouts.',
  },
  machinery: {
    id: 'machinery',
    name: 'Mining Machinery',
    basePrice: 310,
    rarity: 'uncommon',
    shape: [
      [1, 0],
      [1, 1],
    ],
    mass: 8.5,
    maxStack: 1,
    description: 'L-frame orbital drill assembly valued by frontier refineries and colonies.',
  },
  reactors: {
    id: 'reactors',
    name: 'Fusion Reactor Core',
    basePrice: 490,
    rarity: 'epic',
    shape: [
      [1, 1, 1],
      [0, 1, 0],
    ],
    mass: 11.0,
    maxStack: 1,
    description: 'Heavy T-chassis experimental fusion core sought by high-tech shipyards.',
  },
};

export const FACTIONS: Record<
  FactionId,
  { id: FactionId; name: string; color: string; summary: string }
> = {
  guild: {
    id: 'guild',
    name: 'Starlight Trade Guild',
    color: '#2dd4bf',
    summary: 'Merchants and shipping lanes. High rep lowers market prices.',
  },
  navy: {
    id: 'navy',
    name: 'Solari System Navy',
    color: '#38bdf8',
    summary: 'Sector defense patrols. Rewards pirate bounties and lawfulness.',
  },
  corp: {
    id: 'corp',
    name: 'Helios Mining Corp',
    color: '#fbbf24',
    summary: 'Heavy industrialists seeking raw ore, crystals, and tech parts.',
  },
  pirates: {
    id: 'pirates',
    name: 'Crimson Corsairs',
    color: '#f43f5e',
    summary: 'Outlaws of Freeport Null. High smuggling payouts and black-market tech.',
  },
};

export const CREW_ROSTER: CrewDef[] = [
  {
    id: 'crew_nav',
    name: 'Lt. Mira Vance',
    role: 'Flight Navigator',
    hireCost: 420,
    bonusText: '+12% Top Speed & Accel',
    bonuses: { speedMult: 0.12 },
  },
  {
    id: 'crew_gunner',
    name: 'Jax "Spark" Rook',
    role: 'Ordnance Specialist',
    hireCost: 580,
    bonusText: '+15% Weapon Damage',
    bonuses: { weaponMult: 0.15 },
  },
  {
    id: 'crew_shield',
    name: 'Dr. Sera Lin',
    role: 'Field Harmonicist',
    hireCost: 540,
    bonusText: '+20% Max Shield & Regen',
    bonuses: { shieldMult: 0.2 },
  },
  {
    id: 'crew_broker',
    name: 'Varek Sol',
    role: 'Guild Quartermaster',
    hireCost: 650,
    factionReq: { faction: 'guild', minRep: 15 },
    bonusText: '12% Better Trade Prices & +25% Mining Yield',
    bonuses: { tradeDiscount: 0.12, miningMult: 0.25 },
  },
];

const SOL_SYSTEM: StarSystemDef = {
  id: 'sol',
  name: 'Sol System',
  spectralClass: 'G2V Yellow Dwarf',
  distanceLy: '0.0 ly',
  starColor: 0xfbbf24,
  starHex: '#fbbf24',
  nebulaTint: 0x38bdf8,
  faction: 'guild',
  chartX: 0.22,
  chartY: 0.54,
  worldSize: 13000,
  asteroidBeltRingRadius: 3450,
  description: 'Humanity’s cradle solar system. Eight worlds orbiting Sol from scorching Mercury to deep-blue Neptune, divided by the Main Asteroid Belt.',
  exoplanetNote: 'Sol • Mercury, Venus, Earth, Mars, Belt, Jupiter, Saturn, Uranus & Neptune',
  starX: 6500,
  starY: 6500,
  starRadius: 210,
  spawnX: 6340,
  spawnY: 4895,
  warpGate: {
    id: 'gate_sol',
    name: 'Sol Interstellar Gate',
    x: 10600,
    y: 6500,
    linkedSystems: ['proxima', 'tau_ceti'],
  },
  planets: [
    {
      id: 'mercury',
      name: 'Mercury',
      subtitle: 'Sun-Baked Cratered Innermost World (0.39 AU)',
      cityName: 'Caloris Solar Array',
      citySubtitle: 'Helios Corp Thermal Refinery',
      faction: 'corp',
      x: 7232,
      y: 6233,
      spriteKey: 'planet_mercury',
      displayScale: 0.56,
      radiusPx: 140,
      orbitRadiusPx: 325,
      atmosphereColor: 0xa8a29e,
      harvestYields: [
        { commodity: 'ore', label: 'Caloris Iron Basin', minQty: 3, maxQty: 5 },
        { commodity: 'fuel', label: 'Solar-Wind Helium-3 Trap', minQty: 1, maxQty: 3 },
        { commodity: 'crystals', label: 'Scorched Silicate Seam', minQty: 1, maxQty: 2 },
      ],
      priceMults: {
        ore: 0.65,
        crystals: 0.94,
        fuel: 0.85,
        tech: 1.42,
        luxury: 1.36,
        contraband: 0.9,
        data_drive: 1.1,
      },
      stockParts: ['wp_plasma', 'ar_reactive', 'en_afterburner', 'sup_mining', 'sup_dampener', 'sup_tractor'],
    },
    {
      id: 'venus',
      name: 'Venus',
      subtitle: 'Cloud-Shrouded Greenhouse World (0.72 AU)',
      cityName: 'Aphrodite Cloudhaven',
      citySubtitle: 'Floating Sulfuric Aerostat City',
      faction: 'guild',
      x: 5652,
      y: 7550,
      spriteKey: 'planet_venus',
      displayScale: 0.76,
      radiusPx: 190,
      orbitRadiusPx: 385,
      atmosphereColor: 0xfbbf24,
      harvestYields: [
        { commodity: 'fuel', label: 'Upper-Cloud Deuterium', minQty: 2, maxQty: 3 },
        { commodity: 'crystals', label: 'Sulfur-Quartz Vent', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Maxwell Basalt Ridge', minQty: 2, maxQty: 4 },
      ],
      priceMults: {
        ore: 1.05,
        crystals: 0.9,
        fuel: 0.78,
        tech: 1.24,
        luxury: 1.32,
        contraband: 1.05,
        data_drive: 1.15,
      },
      stockParts: ['wp_repeater', 'sh_aegis', 'ar_alloy', 'en_afterburner', 'sup_scanner'],
    },
    {
      id: 'earth',
      name: 'Earth (Terra Prime)',
      subtitle: 'Cradle Biosphere World (1.00 AU)',
      cityName: 'New Veridia Spire',
      citySubtitle: 'Core Guild Metropolis & Starport',
      faction: 'guild',
      x: 6500,
      y: 4450,
      spriteKey: 'planet_terra',
      displayScale: 0.96,
      radiusPx: 240,
      orbitRadiusPx: 445,
      atmosphereColor: 0x38bdf8,
      harvestYields: [
        { commodity: 'fuel', label: 'Deuterium Ocean Vapor', minQty: 1, maxQty: 2 },
        { commodity: 'ore', label: 'Coastal Basalt Seam', minQty: 2, maxQty: 3 },
        { commodity: 'crystals', label: 'Reef Quartz Deposit', minQty: 1, maxQty: 2 },
      ],
      priceMults: {
        ore: 1.24,
        crystals: 1.16,
        fuel: 0.92,
        tech: 0.84,
        luxury: 1.32,
        contraband: 0.55,
        data_drive: 1.2,
      },
      stockParts: ['wp_pulse', 'wp_repeater', 'sh_deflector', 'sh_aegis', 'ar_alloy', 'en_ion', 'sup_dampener', 'sup_mining', 'sup_scanner', 'sup_tractor'],
    },
    {
      id: 'mars',
      name: 'Mars',
      subtitle: 'Red Frontier Forge World (1.52 AU)',
      cityName: 'Olympus Foundry',
      citySubtitle: 'Helios Corp Megafoundry Dome',
      faction: 'corp',
      x: 9038,
      y: 7634,
      spriteKey: 'planet_mars',
      displayScale: 0.74,
      radiusPx: 185,
      orbitRadiusPx: 380,
      atmosphereColor: 0xf97316,
      harvestYields: [
        { commodity: 'ore', label: 'Valles Marineris Iron Rift', minQty: 3, maxQty: 5 },
        { commodity: 'crystals', label: 'Tharsis Basalt Geode', minQty: 1, maxQty: 3 },
        { commodity: 'fuel', label: 'Polar Cap Ice Melt', minQty: 1, maxQty: 3 },
      ],
      priceMults: {
        ore: 0.68,
        crystals: 0.92,
        fuel: 0.86,
        tech: 1.38,
        luxury: 1.3,
        contraband: 0.85,
        data_drive: 1.08,
      },
      stockParts: ['wp_plasma', 'ar_reactive', 'ar_titan', 'en_afterburner', 'sup_mining', 'sup_dampener', 'sup_tractor_heavy'],
    },
    {
      id: 'jupiter',
      name: 'Jupiter',
      subtitle: 'Colossal Banded Gas Giant (5.20 AU)',
      cityName: 'Red-Spot Aerostat',
      citySubtitle: 'Solari Navy Outer Fleet Command',
      faction: 'navy',
      x: 2971,
      y: 4130,
      spriteKey: 'planet_jupiter',
      displayScale: 1.28,
      radiusPx: 320,
      orbitRadiusPx: 545,
      atmosphereColor: 0xfb923c,
      harvestYields: [
        { commodity: 'fuel', label: 'Metallic Hydrogen Scoop', minQty: 2, maxQty: 4 },
        { commodity: 'crystals', label: 'High-Pressure Diamond Hail', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Captured Trojan Rock', minQty: 1, maxQty: 3 },
      ],
      priceMults: {
        ore: 1.12,
        crystals: 1.18,
        fuel: 0.68,
        tech: 0.95,
        luxury: 1.2,
        contraband: 0.42,
        data_drive: 1.48,
      },
      stockParts: ['wp_repeater', 'wp_rail', 'sh_aegis', 'sh_flux', 'ar_titan', 'en_afterburner', 'sup_scanner', 'sup_warp'],
    },
    {
      id: 'saturn',
      name: 'Saturn',
      subtitle: 'Ringed Gas Giant & Trade Hub (9.58 AU)',
      cityName: 'Kronos Sky-Port',
      citySubtitle: 'Ring-Harvester Free Trade Port',
      faction: 'guild',
      x: 9546,
      y: 10184,
      spriteKey: 'planet_saturn',
      displayScale: 1.35,
      radiusPx: 210,
      orbitRadiusPx: 460,
      hasRings: true,
      atmosphereColor: 0xfde047,
      harvestYields: [
        { commodity: 'crystals', label: 'Cassini Ice-Ring Shard', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Ring Deuterium Skimmer', minQty: 2, maxQty: 4 },
        { commodity: 'ore', label: 'Shepherd Moon Regolith', minQty: 1, maxQty: 3 },
      ],
      priceMults: {
        ore: 1.16,
        crystals: 0.76,
        fuel: 0.8,
        tech: 1.28,
        luxury: 1.44,
        contraband: 1.1,
        data_drive: 1.24,
      },
      stockParts: ['wp_repeater', 'wp_plasma', 'sh_aegis', 'sh_flux', 'en_vector', 'sup_hyper', 'sup_warp', 'sup_tractor_heavy'],
    },
    {
      id: 'uranus',
      name: 'Uranus',
      subtitle: 'Tilted Cyan-Teal Ice Giant (19.2 AU)',
      cityName: 'Miranda Cryo-Dome',
      citySubtitle: 'Sub-Zero Aether & Methane Outpost',
      faction: 'guild',
      x: 10866,
      y: 3640,
      spriteKey: 'planet_uranus',
      displayScale: 1.05,
      radiusPx: 210,
      orbitRadiusPx: 420,
      hasRings: true,
      atmosphereColor: 0x5eead4,
      harvestYields: [
        { commodity: 'crystals', label: 'Cryo-Diamond Mantle', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Methane-Helium Scoop', minQty: 2, maxQty: 4 },
        { commodity: 'ore', label: 'Oberon Silicate Core', minQty: 1, maxQty: 2 },
      ],
      priceMults: {
        ore: 1.18,
        crystals: 0.72,
        fuel: 0.92,
        tech: 1.34,
        luxury: 1.4,
        contraband: 1.12,
        data_drive: 1.22,
      },
      stockParts: ['wp_repeater', 'sh_aegis', 'en_vector', 'sup_scanner', 'sup_hyper', 'sup_warp'],
    },
    {
      id: 'neptune',
      name: 'Neptune',
      subtitle: 'Deep-Blue Supersonic Ice Giant (30.1 AU)',
      cityName: 'Triton Deep Citadel',
      citySubtitle: 'Outer Rim Navy & Warp Relay',
      faction: 'navy',
      x: 2115,
      y: 9915,
      spriteKey: 'planet_neptune',
      displayScale: 0.92,
      radiusPx: 225,
      orbitRadiusPx: 435,
      atmosphereColor: 0x60a5fa,
      harvestYields: [
        { commodity: 'crystals', label: 'Deep Nitrogen Cryo-Vein', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Triton Cryo-Hydrogen', minQty: 2, maxQty: 4 },
        { commodity: 'ore', label: 'Kuiper Capture Iron', minQty: 1, maxQty: 3 },
      ],
      priceMults: {
        ore: 1.22,
        crystals: 0.7,
        fuel: 0.98,
        tech: 1.36,
        luxury: 1.46,
        contraband: 0.78,
        data_drive: 1.45,
      },
      stockParts: ['wp_rail', 'sh_flux', 'ar_titan', 'en_vector', 'sup_cloak', 'sup_warp'],
    },
  ],
  stations: [
    {
      id: 'aegis_hub',
      name: 'Aegis Trade Hub',
      subtitle: 'Mid Orbit Station around Earth',
      kind: 'station',
      faction: 'guild',
      x: 6500,
      y: 4895,
      orbitPlanetId: 'earth',
      orbitTier: 'mid',
      orbitDistance: 445,
      orbitAngle: Math.PI * 0.5,
      orbitSpeed: 0.018,
      spriteKey: 'station_hub',
      spriteScale: 0.56,
      priceMults: {
        ore: 1.15,
        crystals: 1.1,
        fuel: 0.9,
        tech: 0.88,
        luxury: 1.22,
        contraband: 0.6,
        data_drive: 1.22,
      },
      stockParts: ['wp_pulse', 'wp_repeater', 'sh_deflector', 'sh_aegis', 'ar_alloy', 'en_ion', 'sup_dampener', 'sup_mining', 'sup_scanner', 'sup_tractor', 'sup_warp', 'dr_mining', 'dr_combat', 'dr_repair'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'luna_moon',
      name: 'Luna Relay Base',
      subtitle: 'Dockable Lunar Base orbiting Earth',
      kind: 'moon',
      faction: 'navy',
      x: 5930,
      y: 4050,
      orbitPlanetId: 'earth',
      orbitDistance: 700,
      orbitAngle: -Math.PI * 0.72,
      orbitSpeed: 0.014,
      spriteKey: 'moon_rock',
      spriteScale: 0.68,
      priceMults: {
        ore: 0.94,
        crystals: 1.06,
        fuel: 0.84,
        tech: 1.14,
        luxury: 1.05,
        contraband: 0.45,
        data_drive: 1.38,
      },
      stockParts: ['wp_repeater', 'sh_aegis', 'ar_reactive', 'sup_scanner', 'sup_dampener', 'sup_tractor', 'dr_combat', 'dr_repair'],
      services: ['Lunar Dock', 'Market', 'Outfitter', 'Contracts'],
    },
    {
      id: 'aphrodite_skyhub',
      name: 'Aphrodite Skyhub',
      subtitle: 'Mid Orbit Aerostat around Venus',
      kind: 'station',
      faction: 'guild',
      x: 5652,
      y: 7165,
      orbitPlanetId: 'venus',
      orbitTier: 'mid',
      orbitDistance: 385,
      orbitAngle: -Math.PI * 0.5,
      orbitSpeed: 0.017,
      spriteKey: 'station_hub',
      spriteScale: 0.50,
      priceMults: {
        ore: 1.08,
        crystals: 0.94,
        fuel: 0.82,
        tech: 1.18,
        luxury: 1.28,
        contraband: 1.0,
        data_drive: 1.15,
      },
      stockParts: ['wp_pulse', 'wp_repeater', 'sh_aegis', 'en_afterburner', 'sup_scanner', 'sup_tractor', 'dr_mining', 'dr_repair'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'ares_refinery',
      name: 'Ares Orbital Refinery',
      subtitle: 'Mid Orbit Foundry around Mars',
      kind: 'station',
      faction: 'corp',
      x: 8658,
      y: 7634,
      orbitPlanetId: 'mars',
      orbitTier: 'mid',
      orbitDistance: 380,
      orbitAngle: Math.PI,
      orbitSpeed: 0.02,
      spriteKey: 'station_outpost',
      spriteScale: 0.50,
      priceMults: {
        ore: 0.7,
        crystals: 0.88,
        fuel: 0.85,
        tech: 1.34,
        luxury: 1.24,
        contraband: 0.8,
        data_drive: 1.05,
      },
      stockParts: ['wp_plasma', 'ar_reactive', 'ar_titan', 'en_afterburner', 'sup_mining', 'sup_dampener', 'sup_tractor', 'sup_tractor_heavy'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'jovian_bastion',
      name: 'Jovian Naval Bastion',
      subtitle: 'Mid Orbit Fortress around Jupiter',
      kind: 'station',
      faction: 'navy',
      x: 3516,
      y: 4130,
      orbitPlanetId: 'jupiter',
      orbitTier: 'mid',
      orbitDistance: 545,
      orbitAngle: 0,
      orbitSpeed: 0.015,
      spriteKey: 'station_hub',
      spriteScale: 0.58,
      priceMults: {
        ore: 1.12,
        crystals: 1.2,
        fuel: 0.78,
        tech: 0.95,
        luxury: 1.12,
        contraband: 0.4,
        data_drive: 1.5,
      },
      stockParts: ['wp_repeater', 'wp_rail', 'sh_aegis', 'sh_flux', 'ar_titan', 'en_afterburner', 'sup_scanner', 'sup_warp'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'io_moon',
      name: 'Io Foundry Moon',
      subtitle: 'Volcanic Quarry Moon orbiting Jupiter',
      kind: 'moon',
      faction: 'corp',
      x: 2300,
      y: 4520,
      orbitPlanetId: 'jupiter',
      orbitDistance: 785,
      orbitAngle: 2.6,
      orbitSpeed: 0.016,
      spriteKey: 'moon_rock',
      spriteScale: 0.62,
      priceMults: {
        ore: 0.62,
        crystals: 0.88,
        fuel: 0.82,
        tech: 1.36,
        luxury: 1.15,
        contraband: 0.92,
        data_drive: 1.12,
      },
      stockParts: ['wp_plasma', 'ar_reactive', 'sup_mining', 'sup_tractor', 'en_afterburner'],
      services: ['Lunar Dock', 'Ore Exchange', 'Contracts'],
    },
    {
      id: 'europa_moon',
      name: 'Europa Cryo Moon',
      subtitle: 'Sub-Glacial Science Moon orbiting Jupiter',
      kind: 'moon',
      faction: 'guild',
      x: 3550,
      y: 3420,
      orbitPlanetId: 'jupiter',
      orbitDistance: 925,
      orbitAngle: -0.9,
      orbitSpeed: 0.011,
      spriteKey: 'moon_rock',
      spriteScale: 0.66,
      priceMults: {
        ore: 1.06,
        crystals: 0.78,
        fuel: 0.76,
        tech: 1.24,
        luxury: 1.28,
        contraband: 0.68,
        data_drive: 1.3,
      },
      stockParts: ['wp_repeater', 'sh_aegis', 'en_vector', 'sup_scanner', 'sup_warp'],
      services: ['Lunar Dock', 'Market', 'Outfitter', 'Contracts'],
    },
    {
      id: 'kronos_exchange',
      name: 'Kronos Ring Exchange',
      subtitle: 'Mid Orbit Trade Ring around Saturn',
      kind: 'station',
      faction: 'guild',
      x: 9546,
      y: 9724,
      orbitPlanetId: 'saturn',
      orbitTier: 'mid',
      orbitDistance: 460,
      orbitAngle: -Math.PI * 0.5,
      orbitSpeed: 0.016,
      spriteKey: 'station_hub',
      spriteScale: 0.54,
      priceMults: {
        ore: 1.14,
        crystals: 0.8,
        fuel: 0.85,
        tech: 1.26,
        luxury: 1.4,
        contraband: 1.08,
        data_drive: 1.22,
      },
      stockParts: ['wp_repeater', 'wp_plasma', 'sh_aegis', 'en_vector', 'sup_scanner', 'sup_hyper', 'sup_warp', 'sup_tractor_heavy'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'titan_moon',
      name: 'Titan Fuel Moon',
      subtitle: 'Hydrocarbon Fuel Moon orbiting Saturn',
      kind: 'moon',
      faction: 'corp',
      x: 10150,
      y: 10550,
      orbitPlanetId: 'saturn',
      orbitDistance: 720,
      orbitAngle: 0.55,
      orbitSpeed: 0.013,
      spriteKey: 'moon_rock',
      spriteScale: 0.68,
      priceMults: {
        ore: 0.96,
        crystals: 0.9,
        fuel: 0.65,
        tech: 1.28,
        luxury: 1.22,
        contraband: 0.9,
        data_drive: 1.18,
      },
      stockParts: ['wp_plasma', 'sh_aegis', 'en_afterburner', 'sup_mining', 'sup_hyper'],
      services: ['Lunar Dock', 'Fuel Depot', 'Contracts'],
    },
    {
      id: 'freeport_null',
      name: 'Freeport Null',
      subtitle: 'Crimson Corsair Black Market',
      kind: 'station',
      faction: 'pirates',
      x: 4250,
      y: 9100,
      spriteKey: 'station_outpost',
      spriteScale: 0.54,
      priceMults: {
        ore: 1.0,
        crystals: 1.22,
        fuel: 1.15,
        tech: 1.18,
        luxury: 0.82,
        contraband: 1.52,
        data_drive: 1.32,
      },
      stockParts: ['wp_plasma', 'wp_rail', 'en_vector', 'sup_cloak', 'sup_hyper', 'sup_warp', 'sup_tractor_heavy', 'sh_flux'],
      services: ['Market', 'Black Market', 'Contracts', 'Crew'],
    },
  ],
  asteroidBelts: [
    { id: 'belt_ceres', name: 'Ceres Quarry Sector (Main Belt)', x: 4908, y: 3441, radius: 480, count: 24, richness: 'gold' },
    { id: 'belt_vesta', name: 'Vesta Iron Field (Main Belt)', x: 8777, y: 3908, radius: 520, count: 24, richness: 'iron' },
    { id: 'belt_pallas', name: 'Pallas Crystal Cluster (Main Belt)', x: 6915, y: 9925, radius: 540, count: 24, richness: 'crystal' },
    { id: 'belt_hygiea', name: 'Hygiea Debris Field (Main Belt)', x: 3113, y: 7157, radius: 540, count: 24, richness: 'magma' },
  ],
};

const PROXIMA_SYSTEM: StarSystemDef = {
  id: 'proxima',
  name: 'Proxima Centauri',
  spectralClass: 'M5.5Ve Red Flare Dwarf',
  distanceLy: '4.24 ly',
  starColor: 0xff5a36,
  starHex: '#ff6b4a',
  nebulaTint: 0xf43f5e,
  faction: 'corp',
  chartX: 0.44,
  chartY: 0.30,
  description: 'Humanity’s nearest stellar neighbor, bathed in crimson flare radiation and rich heavy-metal belts.',
  exoplanetNote: 'Exoplanets: Proxima b, Proxima c & Proxima d',
  starX: 4000,
  starY: 4000,
  starRadius: 135,
  spawnX: 5510,
  spawnY: 3850,
  warpGate: {
    id: 'gate_proxima',
    name: 'Centauri Warp Gate',
    x: 5750,
    y: 3850,
    linkedSystems: ['sol', 'trappist1', 'tau_ceti'],
  },
  planets: [
    {
      id: 'proxima_d',
      name: 'Proxima d',
      subtitle: 'Inner Scorched Sub-Earth (0.029 AU)',
      cityName: 'Vulcan Spire',
      citySubtitle: 'Helios Corp Solar Smelter Colony',
      faction: 'corp',
      x: 3100,
      y: 3200,
      spriteKey: 'planet_arid',
      displayScale: 1.85,
      radiusPx: 320,
      orbitRadiusPx: 470,
      atmosphereColor: 0xff6b4a,
      harvestYields: [
        { commodity: 'ore', label: 'Tidal Magma Basalt', minQty: 3, maxQty: 5 },
        { commodity: 'crystals', label: 'Flare-Fused Quartz', minQty: 2, maxQty: 3 },
        { commodity: 'fuel', label: 'Solar-Wind Helium-3', minQty: 1, maxQty: 2 },
      ],
      priceMults: { ore: 0.62, crystals: 0.9, fuel: 0.88, tech: 1.44, luxury: 1.35, contraband: 0.9, data_drive: 1.1 },
      stockParts: ['wp_plasma', 'ar_reactive', 'ar_titan', 'en_afterburner', 'sup_mining', 'sup_tractor'],
    },
    {
      id: 'proxima_b',
      name: 'Proxima b',
      subtitle: 'Tidally Locked Frontier Super-Earth',
      cityName: 'Aurelia Haven',
      citySubtitle: 'Twilight-Belt Dome Metropolis',
      faction: 'guild',
      x: 4000,
      y: 2350,
      spriteKey: 'planet_terra',
      displayScale: 2.05,
      radiusPx: 385,
      orbitRadiusPx: 520,
      atmosphereColor: 0xfb923c,
      harvestYields: [
        { commodity: 'fuel', label: 'Terminator Glacier Melt', minQty: 2, maxQty: 3 },
        { commodity: 'crystals', label: 'Twilight Reef Geode', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Red-Shale Ridge', minQty: 2, maxQty: 4 },
      ],
      priceMults: { ore: 1.15, crystals: 1.05, fuel: 0.95, tech: 1.24, luxury: 1.38, contraband: 0.72, data_drive: 1.22 },
      stockParts: ['wp_repeater', 'wp_plasma', 'sh_aegis', 'en_afterburner', 'sup_scanner', 'sup_tractor', 'sup_warp'],
    },
    {
      id: 'proxima_c',
      name: 'Proxima c',
      subtitle: 'Outer Ringed Ice Super-Earth (1.49 AU)',
      cityName: 'Boreal Terminus',
      citySubtitle: 'Cryo-Gas & Aether Extractor',
      faction: 'navy',
      x: 5450,
      y: 5650,
      spriteKey: 'planet_ice',
      displayScale: 2.0,
      radiusPx: 380,
      orbitRadiusPx: 520,
      atmosphereColor: 0x38bdf8,
      harvestYields: [
        { commodity: 'crystals', label: 'Cryo-Methane Spire', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Frozen Deuterium Shelf', minQty: 2, maxQty: 4 },
        { commodity: 'ore', label: 'Sub-Glacial Iron', minQty: 1, maxQty: 3 },
      ],
      priceMults: { ore: 1.2, crystals: 0.7, fuel: 0.74, tech: 1.36, luxury: 1.42, contraband: 0.65, data_drive: 1.3 },
      stockParts: ['wp_rail', 'sh_flux', 'en_vector', 'sup_scanner', 'sup_warp'],
    },
  ],
  stations: [
    {
      id: 'proxima_skyhook',
      name: 'Proxima b Skyhook',
      subtitle: 'Orbital Anchor above Aurelia Haven',
      kind: 'station',
      faction: 'guild',
      x: 4000,
      y: 3060,
      orbitPlanetId: 'proxima_b',
      orbitDistance: 710,
      orbitAngle: Math.PI * 0.5,
      orbitSpeed: 0.017,
      spriteKey: 'station_hub',
      spriteScale: 0.56,
      priceMults: { ore: 1.08, crystals: 1.02, fuel: 0.92, tech: 1.18, luxury: 1.28, contraband: 0.7, data_drive: 1.25 },
      stockParts: ['wp_pulse', 'wp_repeater', 'sh_aegis', 'ar_reactive', 'en_afterburner', 'sup_scanner', 'sup_tractor', 'sup_warp', 'sup_hyper'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'centauri_beacon_moon',
      name: 'Centauri Beacon Moon',
      subtitle: 'Navy Relay Satellite of Proxima b',
      kind: 'moon',
      faction: 'navy',
      x: 3320,
      y: 1920,
      orbitPlanetId: 'proxima_b',
      orbitDistance: 810,
      orbitAngle: -2.6,
      orbitSpeed: 0.013,
      spriteKey: 'moon_rock',
      spriteScale: 0.65,
      priceMults: { ore: 1.0, crystals: 1.1, fuel: 0.85, tech: 1.15, luxury: 1.1, contraband: 0.45, data_drive: 1.48 },
      stockParts: ['wp_repeater', 'wp_rail', 'sh_aegis', 'ar_titan', 'sup_scanner'],
      services: ['Lunar Dock', 'Market', 'Outfitter', 'Contracts'],
    },
    {
      id: 'red_dwarf_foundry',
      name: 'Red Dwarf Foundry',
      subtitle: 'Orbital Refinery above Proxima d',
      kind: 'station',
      faction: 'corp',
      x: 2450,
      y: 3450,
      orbitPlanetId: 'proxima_d',
      orbitDistance: 660,
      orbitAngle: 2.8,
      orbitSpeed: 0.022,
      spriteKey: 'station_outpost',
      spriteScale: 0.52,
      priceMults: { ore: 0.66, crystals: 0.88, fuel: 0.9, tech: 1.42, luxury: 1.25, contraband: 0.9, data_drive: 1.05 },
      stockParts: ['wp_plasma', 'ar_reactive', 'ar_titan', 'en_afterburner', 'sup_mining', 'sup_tractor_heavy'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'flarewatch_bastion',
      name: 'Flarewatch Bastion',
      subtitle: 'Deep-Space Border Outpost',
      kind: 'station',
      faction: 'pirates',
      x: 2050,
      y: 5500,
      spriteKey: 'station_outpost',
      spriteScale: 0.52,
      priceMults: { ore: 0.95, crystals: 1.2, fuel: 1.12, tech: 1.2, luxury: 0.85, contraband: 1.52, data_drive: 1.32 },
      stockParts: ['wp_plasma', 'wp_rail', 'en_vector', 'sup_cloak', 'sup_warp'],
      services: ['Market', 'Black Market', 'Contracts', 'Crew'],
    },
  ],
  asteroidBelts: [
    { id: 'belt_centauri_iron', name: 'Centauri Iron Belt', x: 1850, y: 2450, radius: 560, count: 24, richness: 'iron' },
    { id: 'belt_proxima_oort', name: 'Proxima Oort Shard Field', x: 5250, y: 2250, radius: 580, count: 24, richness: 'crystal' },
  ],
};

const TAU_CETI_SYSTEM: StarSystemDef = {
  id: 'tau_ceti',
  name: 'Tau Ceti',
  spectralClass: 'G8V Sun-like Star',
  distanceLy: '11.9 ly',
  starColor: 0xfde047,
  starHex: '#fde047',
  nebulaTint: 0x2dd4bf,
  faction: 'guild',
  chartX: 0.46,
  chartY: 0.74,
  description: 'A stable Sun-like trade nexus surrounded by a massive debris disk rich in precious metals.',
  exoplanetNote: 'Exoplanets: Tau Ceti e & Tau Ceti f',
  starX: 4000,
  starY: 4000,
  starRadius: 150,
  spawnX: 5510,
  spawnY: 4150,
  warpGate: {
    id: 'gate_tau_ceti',
    name: 'Tau Ceti Warp Gate',
    x: 5750,
    y: 4150,
    linkedSystems: ['sol', 'proxima', 'kepler186'],
  },
  planets: [
    {
      id: 'tau_ceti_e',
      name: 'Tau Ceti e',
      subtitle: 'Warm Mercantile Super-Earth',
      cityName: 'Cetus Exchange',
      citySubtitle: 'Grand Guild Free-Trade Port',
      faction: 'guild',
      x: 4000,
      y: 2350,
      spriteKey: 'planet_terra',
      displayScale: 2.1,
      radiusPx: 400,
      orbitRadiusPx: 530,
      atmosphereColor: 0x2dd4bf,
      harvestYields: [
        { commodity: 'crystals', label: 'Amber Lagoon Shelf', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Tidal Plate Quarry', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Thermal Estuary Gas', minQty: 1, maxQty: 3 },
      ],
      priceMults: { ore: 1.25, crystals: 1.12, fuel: 0.88, tech: 0.82, luxury: 1.46, contraband: 0.65, data_drive: 1.2 },
      stockParts: ['wp_repeater', 'wp_plasma', 'sh_aegis', 'sh_flux', 'en_afterburner', 'sup_scanner', 'sup_tractor', 'sup_warp'],
    },
    {
      id: 'tau_ceti_f',
      name: 'Tau Ceti f',
      subtitle: 'Outer Temperate-Cool Super-Earth',
      cityName: 'Outer Reach Citadel',
      citySubtitle: 'Privateer & Survey Colony',
      faction: 'navy',
      x: 2250,
      y: 5450,
      spriteKey: 'planet_ice',
      displayScale: 1.95,
      radiusPx: 370,
      orbitRadiusPx: 510,
      atmosphereColor: 0x60a5fa,
      harvestYields: [
        { commodity: 'crystals', label: 'Permafrost Crystal Seam', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Cryo-Deuterium Ridge', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Basalt Shelf', minQty: 1, maxQty: 3 },
      ],
      priceMults: { ore: 1.15, crystals: 0.76, fuel: 0.8, tech: 1.28, luxury: 1.35, contraband: 0.5, data_drive: 1.42 },
      stockParts: ['wp_rail', 'sh_flux', 'ar_titan', 'en_vector', 'sup_hyper', 'sup_tractor_heavy', 'sup_warp'],
    },
  ],
  stations: [
    {
      id: 'cetus_ring',
      name: 'Cetus Mercantile Ring',
      subtitle: 'Guild Grand Exchange around Tau Ceti e',
      kind: 'station',
      faction: 'guild',
      x: 4000,
      y: 3080,
      orbitPlanetId: 'tau_ceti_e',
      orbitDistance: 730,
      orbitAngle: Math.PI * 0.5,
      orbitSpeed: 0.016,
      spriteKey: 'station_hub',
      spriteScale: 0.58,
      priceMults: { ore: 1.18, crystals: 1.08, fuel: 0.9, tech: 0.8, luxury: 1.38, contraband: 0.62, data_drive: 1.24 },
      stockParts: ['wp_pulse', 'wp_repeater', 'sh_aegis', 'sh_flux', 'en_afterburner', 'en_vector', 'sup_warp', 'sup_scanner', 'sup_tractor_heavy'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'cetus_relay_moon',
      name: 'Cetus Shepherd Moon',
      subtitle: 'Dockable Survey Moon orbiting Tau Ceti f',
      kind: 'moon',
      faction: 'navy',
      x: 1650,
      y: 4920,
      orbitPlanetId: 'tau_ceti_f',
      orbitDistance: 790,
      orbitAngle: -2.4,
      orbitSpeed: 0.014,
      spriteKey: 'moon_rock',
      spriteScale: 0.66,
      priceMults: { ore: 1.04, crystals: 0.95, fuel: 0.82, tech: 1.15, luxury: 1.1, contraband: 0.45, data_drive: 1.45 },
      stockParts: ['wp_rail', 'sh_aegis', 'ar_titan', 'sup_scanner', 'sup_tractor'],
      services: ['Lunar Dock', 'Market', 'Outfitter', 'Contracts'],
    },
    {
      id: 'cetus_outpost_9',
      name: 'Cetus Outpost 9',
      subtitle: 'Debris Disk Black Market Anchorage',
      kind: 'station',
      faction: 'pirates',
      x: 6150,
      y: 5750,
      spriteKey: 'station_outpost',
      spriteScale: 0.54,
      priceMults: { ore: 0.95, crystals: 1.24, fuel: 1.1, tech: 1.22, luxury: 0.8, contraband: 1.55, data_drive: 1.35 },
      stockParts: ['wp_plasma', 'wp_rail', 'en_vector', 'sup_cloak', 'sup_hyper', 'sup_warp', 'sh_flux'],
      services: ['Market', 'Black Market', 'Contracts', 'Crew'],
    },
  ],
  asteroidBelts: [
    { id: 'belt_cetus_debris', name: 'Tau Ceti Debris Disk', x: 5750, y: 2150, radius: 660, count: 28, richness: 'gold' },
    { id: 'belt_cetus_comet', name: 'Outer Cometary Ring', x: 1850, y: 2450, radius: 560, count: 22, richness: 'crystal' },
  ],
};

const TRAPPIST1_SYSTEM: StarSystemDef = {
  id: 'trappist1',
  name: 'TRAPPIST-1',
  spectralClass: 'M8V Ultra-Cool Red Dwarf',
  distanceLy: '40.7 ly',
  starColor: 0xe11d48,
  starHex: '#fb7185',
  nebulaTint: 0xc084fc,
  faction: 'guild',
  chartX: 0.70,
  chartY: 0.28,
  description: 'A compact resonant chain of seven worlds orbiting an ultra-cool crimson dwarf under violet nebulae.',
  exoplanetNote: 'Exoplanets: TRAPPIST-1e, TRAPPIST-1f & TRAPPIST-1g',
  starX: 4000,
  starY: 4000,
  starRadius: 125,
  spawnX: 5460,
  spawnY: 3900,
  warpGate: {
    id: 'gate_trappist1',
    name: 'TRAPPIST-1 Warp Gate',
    x: 5700,
    y: 3900,
    linkedSystems: ['proxima', 'kepler186'],
  },
  planets: [
    {
      id: 'trappist_1e',
      name: 'TRAPPIST-1e',
      subtitle: 'Temperate Habitable-Zone Ocean World',
      cityName: 'Pelagia Spire',
      citySubtitle: 'Resonant Archipelago Metropolis',
      faction: 'guild',
      x: 4000,
      y: 2550,
      spriteKey: 'planet_terra',
      displayScale: 2.0,
      radiusPx: 380,
      orbitRadiusPx: 505,
      atmosphereColor: 0x38bdf8,
      harvestYields: [
        { commodity: 'fuel', label: 'Deep Ocean Deuterium', minQty: 2, maxQty: 4 },
        { commodity: 'crystals', label: 'Resonant Coral Quartz', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Tectonic Ridge Ore', minQty: 1, maxQty: 3 },
      ],
      priceMults: { ore: 1.24, crystals: 1.12, fuel: 0.76, tech: 0.9, luxury: 1.44, contraband: 0.65, data_drive: 1.25 },
      stockParts: ['wp_repeater', 'sh_aegis', 'sh_flux', 'en_vector', 'sup_scanner', 'sup_tractor', 'sup_warp'],
    },
    {
      id: 'trappist_1f',
      name: 'TRAPPIST-1f',
      subtitle: 'Twilight Ice-Ocean Industrial World',
      cityName: 'Vespera Dock',
      citySubtitle: 'Sub-Ice Extractor Colony',
      faction: 'corp',
      x: 2300,
      y: 4750,
      spriteKey: 'planet_ice',
      displayScale: 1.9,
      radiusPx: 360,
      orbitRadiusPx: 495,
      atmosphereColor: 0xc084fc,
      harvestYields: [
        { commodity: 'crystals', label: 'Sub-Crust Aether Vein', minQty: 3, maxQty: 4 },
        { commodity: 'fuel', label: 'Cryo-Hydro Vent', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Frozen Core Basalt', minQty: 2, maxQty: 3 },
      ],
      priceMults: { ore: 0.85, crystals: 0.66, fuel: 0.78, tech: 1.38, luxury: 1.32, contraband: 0.95, data_drive: 1.15 },
      stockParts: ['wp_plasma', 'ar_reactive', 'en_afterburner', 'sup_mining', 'sup_hyper', 'sup_tractor_heavy'],
    },
    {
      id: 'trappist_1g',
      name: 'TRAPPIST-1g',
      subtitle: 'Massive Outer Frozen Frontier World',
      cityName: 'Hyperborea Vault',
      citySubtitle: 'Deep-Twilight Syndicate Haven',
      faction: 'pirates',
      x: 5650,
      y: 5750,
      spriteKey: 'planet_arid',
      displayScale: 2.05,
      radiusPx: 365,
      orbitRadiusPx: 510,
      atmosphereColor: 0xf43f5e,
      harvestYields: [
        { commodity: 'ore', label: 'Craton Iron Seam', minQty: 2, maxQty: 4 },
        { commodity: 'crystals', label: 'Crimson Rift Crystal', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Glacial Slush Pocket', minQty: 1, maxQty: 2 },
      ],
      priceMults: { ore: 0.92, crystals: 1.18, fuel: 1.12, tech: 1.24, luxury: 0.88, contraband: 1.52, data_drive: 1.32 },
      stockParts: ['wp_plasma', 'wp_rail', 'sup_cloak', 'sup_hyper', 'sup_warp'],
    },
  ],
  stations: [
    {
      id: 'trappist_resonance',
      name: 'Trappist Resonance Hub',
      subtitle: 'Orbital Exchange above TRAPPIST-1e',
      kind: 'station',
      faction: 'guild',
      x: 4000,
      y: 3250,
      orbitPlanetId: 'trappist_1e',
      orbitDistance: 700,
      orbitAngle: Math.PI * 0.5,
      orbitSpeed: 0.019,
      spriteKey: 'station_hub',
      spriteScale: 0.55,
      priceMults: { ore: 1.18, crystals: 1.05, fuel: 0.82, tech: 0.9, luxury: 1.36, contraband: 0.68, data_drive: 1.22 },
      stockParts: ['wp_repeater', 'wp_plasma', 'sh_aegis', 'sh_flux', 'en_vector', 'sup_scanner', 'sup_tractor_heavy', 'sup_warp'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'trappist_1f_relay',
      name: '1f Cryo-Relay',
      subtitle: 'Industrial Moon orbiting TRAPPIST-1f',
      kind: 'moon',
      faction: 'corp',
      x: 1650,
      y: 4320,
      orbitPlanetId: 'trappist_1f',
      orbitDistance: 770,
      orbitAngle: -2.5,
      orbitSpeed: 0.015,
      spriteKey: 'moon_rock',
      spriteScale: 0.64,
      priceMults: { ore: 0.78, crystals: 0.7, fuel: 0.82, tech: 1.34, luxury: 1.22, contraband: 0.9, data_drive: 1.12 },
      stockParts: ['wp_plasma', 'ar_titan', 'sup_mining', 'sup_tractor', 'en_afterburner'],
      services: ['Lunar Dock', 'Ore Exchange', 'Contracts'],
    },
    {
      id: 'crimson_haven',
      name: 'Crimson Haven',
      subtitle: 'Corsair Smuggling Anchorage',
      kind: 'station',
      faction: 'pirates',
      x: 6250,
      y: 2250,
      spriteKey: 'station_outpost',
      spriteScale: 0.54,
      priceMults: { ore: 1.02, crystals: 1.2, fuel: 1.14, tech: 1.18, luxury: 0.84, contraband: 1.58, data_drive: 1.38 },
      stockParts: ['wp_rail', 'en_vector', 'sup_cloak', 'sup_hyper', 'sup_warp', 'sh_flux'],
      services: ['Market', 'Black Market', 'Contracts', 'Crew'],
    },
  ],
  asteroidBelts: [
    { id: 'belt_trappist_res', name: 'Resonance Ring Belt', x: 2200, y: 2150, radius: 560, count: 24, richness: 'gold' },
    { id: 'belt_trappist_twi', name: 'Twilight Crystal Rift', x: 3750, y: 6050, radius: 600, count: 26, richness: 'crystal' },
  ],
};

const KEPLER186_SYSTEM: StarSystemDef = {
  id: 'kepler186',
  name: 'Kepler-186',
  spectralClass: 'M1V Red Dwarf',
  distanceLy: '582 ly',
  starColor: 0xf97316,
  starHex: '#fb923c',
  nebulaTint: 0xfbbf24,
  faction: 'navy',
  chartX: 0.78,
  chartY: 0.64,
  description: 'A distant frontier system anchored by Earth-sized habitable Kepler-186f and heavy Navy fortifications.',
  exoplanetNote: 'Exoplanets: Kepler-186c, Kepler-186d & Kepler-186f',
  starX: 4000,
  starY: 4000,
  starRadius: 145,
  spawnX: 5510,
  spawnY: 4050,
  warpGate: {
    id: 'gate_kepler186',
    name: 'Kepler-186 Warp Gate',
    x: 5750,
    y: 4050,
    linkedSystems: ['tau_ceti', 'trappist1'],
  },
  planets: [
    {
      id: 'kepler_186c',
      name: 'Kepler-186c',
      subtitle: 'Inner Scorched Silicate World',
      cityName: 'Pyroclast Forge',
      citySubtitle: 'Deep-Mantle Mining Citadel',
      faction: 'corp',
      x: 2850,
      y: 3050,
      spriteKey: 'planet_arid',
      displayScale: 1.9,
      radiusPx: 335,
      orbitRadiusPx: 485,
      atmosphereColor: 0xf97316,
      harvestYields: [
        { commodity: 'ore', label: 'Silicate Magma Vein', minQty: 3, maxQty: 5 },
        { commodity: 'crystals', label: 'Volcanic Ruby Seam', minQty: 2, maxQty: 3 },
        { commodity: 'fuel', label: 'Geothermal Vent Gas', minQty: 1, maxQty: 2 },
      ],
      priceMults: { ore: 0.6, crystals: 0.85, fuel: 0.86, tech: 1.46, luxury: 1.38, contraband: 0.9, data_drive: 1.15 },
      stockParts: ['wp_plasma', 'ar_titan', 'en_afterburner', 'sup_mining', 'sup_tractor'],
    },
    {
      id: 'kepler_186d',
      name: 'Kepler-186d',
      subtitle: 'Dense Rocky Frontier Super-Earth',
      cityName: 'Bastion Meridian',
      citySubtitle: 'Solari Navy Outer Garrison',
      faction: 'navy',
      x: 5350,
      y: 2350,
      spriteKey: 'planet_ice',
      displayScale: 1.95,
      radiusPx: 370,
      orbitRadiusPx: 505,
      atmosphereColor: 0x38bdf8,
      harvestYields: [
        { commodity: 'ore', label: 'High-Density Ferrum Core', minQty: 2, maxQty: 4 },
        { commodity: 'crystals', label: 'Polar Quartz Shelf', minQty: 2, maxQty: 3 },
        { commodity: 'fuel', label: 'Subsurface Deuterium', minQty: 2, maxQty: 3 },
      ],
      priceMults: { ore: 1.05, crystals: 1.18, fuel: 0.9, tech: 0.88, luxury: 1.22, contraband: 0.4, data_drive: 1.55 },
      stockParts: ['wp_rail', 'sh_flux', 'ar_titan', 'en_vector', 'sup_scanner', 'sup_warp'],
    },
    {
      id: 'kepler_186f',
      name: 'Kepler-186f',
      subtitle: 'Earth-Sized Habitable-Zone Exoplanet',
      cityName: 'Verdant Redoubt',
      citySubtitle: 'Crimson-Flora Colonial Capital',
      faction: 'guild',
      x: 4000,
      y: 5900,
      spriteKey: 'planet_terra',
      displayScale: 2.1,
      radiusPx: 400,
      orbitRadiusPx: 530,
      atmosphereColor: 0x4ade80,
      harvestYields: [
        { commodity: 'crystals', label: 'Crimson Canopy Geode', minQty: 2, maxQty: 4 },
        { commodity: 'fuel', label: 'Bio-Deuterium Basin', minQty: 2, maxQty: 3 },
        { commodity: 'ore', label: 'Highland Basalt', minQty: 2, maxQty: 3 },
      ],
      priceMults: { ore: 1.28, crystals: 1.16, fuel: 0.94, tech: 1.34, luxury: 1.52, contraband: 0.7, data_drive: 1.28 },
      stockParts: ['wp_repeater', 'wp_rail', 'sh_flux', 'en_vector', 'sup_hyper', 'sup_tractor_heavy', 'sup_warp'],
    },
  ],
  stations: [
    {
      id: 'kepler_horizon',
      name: 'Kepler Horizon Station',
      subtitle: 'Grand Orbital Hub above Kepler-186f',
      kind: 'station',
      faction: 'guild',
      x: 4000,
      y: 5180,
      orbitPlanetId: 'kepler_186f',
      orbitDistance: 720,
      orbitAngle: -Math.PI * 0.5,
      orbitSpeed: 0.017,
      spriteKey: 'station_hub',
      spriteScale: 0.58,
      priceMults: { ore: 1.2, crystals: 1.1, fuel: 0.9, tech: 1.26, luxury: 1.45, contraband: 0.65, data_drive: 1.3 },
      stockParts: ['wp_repeater', 'wp_plasma', 'wp_rail', 'sh_aegis', 'sh_flux', 'en_vector', 'sup_warp', 'sup_hyper', 'sup_tractor_heavy'],
      services: ['Market', 'Shipyard', 'Contracts', 'Crew'],
    },
    {
      id: 'kepler_186d_moon',
      name: '186d Quarry Moon',
      subtitle: 'Dockable Quarry Moon orbiting Kepler-186d',
      kind: 'moon',
      faction: 'corp',
      x: 4720,
      y: 1860,
      orbitPlanetId: 'kepler_186d',
      orbitDistance: 790,
      orbitAngle: -2.4,
      orbitSpeed: 0.014,
      spriteKey: 'moon_rock',
      spriteScale: 0.65,
      priceMults: { ore: 0.68, crystals: 0.9, fuel: 0.82, tech: 1.32, luxury: 1.2, contraband: 0.85, data_drive: 1.2 },
      stockParts: ['wp_plasma', 'ar_titan', 'sup_mining', 'sup_tractor', 'en_afterburner'],
      services: ['Lunar Dock', 'Ore Exchange', 'Contracts'],
    },
  ],
  asteroidBelts: [
    { id: 'belt_kepler_silicate', name: 'Kepler Silicate Belt', x: 1650, y: 4950, radius: 580, count: 24, richness: 'iron' },
    { id: 'belt_kepler_amber', name: 'Amber Aether Rift', x: 6150, y: 5850, radius: 600, count: 26, richness: 'magma' },
  ],
};

export const STAR_SYSTEMS: Record<StarSystemId, StarSystemDef> = {
  sol: SOL_SYSTEM,
  proxima: PROXIMA_SYSTEM,
  tau_ceti: TAU_CETI_SYSTEM,
  trappist1: TRAPPIST1_SYSTEM,
  kepler186: KEPLER186_SYSTEM,
};

export const STAR_SYSTEM_LIST: StarSystemDef[] = [
  SOL_SYSTEM,
  PROXIMA_SYSTEM,
  TAU_CETI_SYSTEM,
  TRAPPIST1_SYSTEM,
  KEPLER186_SYSTEM,
];

export const PLANETS: PlanetDef[] = SOL_SYSTEM.planets;
export const STATIONS: StationDef[] = SOL_SYSTEM.stations;
export const ASTEROID_BELTS: AsteroidBeltDef[] = SOL_SYSTEM.asteroidBelts;

export function getStarSystem(id: StarSystemId | undefined): StarSystemDef {
  return (id && STAR_SYSTEMS[id]) || SOL_SYSTEM;
}

export function findStationById(stationId: string): StationDef | undefined {
  for (const sys of STAR_SYSTEM_LIST) {
    const found = sys.stations.find((s) => s.id === stationId);
    if (found) return found;
  }
  return undefined;
}

export function findPlanetById(planetId: string): PlanetDef | undefined {
  for (const sys of STAR_SYSTEM_LIST) {
    const found = sys.planets.find((p) => p.id === planetId);
    if (found) return found;
  }
  return undefined;
}

export function createInitialProfile(): PlayerProfile {
  return {
    currentSystemId: 'sol',
    credits: 650,
    hullId: 'scout',
    hullHp: 140,
    shieldHp: 60,
    fuel: 100,
    maxFuel: 100,
    fuelHold: 1,
    autoRefuel: true,
    score: 0,
    kills: 0,
    minedCount: 0,
    dampenerActive: true,
    equipped: {
      weapon: ['wp_pulse'],
      shield: ['sh_deflector'],
      armor: ['ar_alloy'],
      engine: ['en_ion'],
      supp: ['sup_dampener', 'sup_mining'],
      drone: [],
    },
    equippedBays: {
      weapon_1: [{ uid: 'eq_wp_1', kind: 'part', itemId: 'wp_pulse', col: 0, row: 0, rotation: 0, qty: 1 }],
      shield_1: [{ uid: 'eq_sh_1', kind: 'part', itemId: 'sh_deflector', col: 0, row: 0, rotation: 0, qty: 1 }],
      armor_1: [{ uid: 'eq_ar_1', kind: 'part', itemId: 'ar_alloy', col: 0, row: 0, rotation: 0, qty: 1 }],
      engine_1: [{ uid: 'eq_en_1', kind: 'part', itemId: 'en_ion', col: 0, row: 0, rotation: 0, qty: 1 }],
      supp_1: [
        { uid: 'eq_sup_1', kind: 'part', itemId: 'sup_dampener', col: 0, row: 0, rotation: 0, qty: 1 },
        { uid: 'eq_sup_2', kind: 'part', itemId: 'sup_mining', col: 1, row: 0, rotation: 0, qty: 1 },
      ],
      drone_1: [],
    },
    ownedParts: ['wp_pulse', 'sh_deflector', 'ar_alloy', 'en_ion', 'sup_dampener', 'sup_mining', 'dr_mining'],
    cargo: { ore: 2 },
    cargoGrid: [
      { uid: 'init_ore', kind: 'commodity', itemId: 'ore', col: 0, row: 0, rotation: 0, qty: 2 },
      { uid: 'init_drone', kind: 'part', itemId: 'dr_mining', col: 1, row: 0, rotation: 0, qty: 1 },
    ],
    reputation: { guild: 10, navy: 5, corp: 5, pirates: -5 },
    crew: [],
    activeContracts: [
      {
        id: 'starter_delivery',
        title: 'Guild Prospecting Quota',
        faction: 'guild',
        type: 'mining',
        description: 'Mine 4 asteroids in the Main Asteroid Belt or harvest on Earth (Terra Prime).',
        rewardCredits: 320,
        rewardRep: 12,
        targetKills: 4,
        progress: 0,
      },
    ],
    playerStations: [],
    muted: false,
  };
}

export function getCargoUsed(cargo: Partial<Record<CommodityId, number>>): number {
  let total = 0;
  for (const qty of Object.values(cargo)) {
    if (typeof qty === 'number' && qty > 0) total += qty;
  }
  return total;
}

export function computeShipStats(profile: PlayerProfile): ComputedShipStats {
  const hull = HULLS[profile.hullId];
  let maxHull = hull.baseHull;
  let maxShield = 0;
  let shieldRegen = 0;
  let shieldColor = 0x38bdf8;
  let damageReduction = 0;
  let maxSpeed = hull.baseSpeed;
  let accel = hull.baseAccel;
  let thrusterColor = 0x38bdf8;

  let totalDmg = 0;
  let totalRate = 0;
  let weaponCount = 0;
  let projSpeed = 750;
  let projColor = 0x38bdf8;
  let projCount = 0;

  let hasDampener = false;
  let hasMiningLaser = false;
  let scannerRange = 2200;
  let tractorRange = 150;
  let tractorSpeed = 190;
  let hasCloak = false;
  let hasHyperdrive = false;
  let hasWarpDrive = false;
  const equippedDrones: DroneAbilityId[] = [];

  for (const pid of profile.equipped.weapon) {
    const p = PARTS[pid];
    if (!p) continue;
    const spread = Math.max(1, p.stats.spreadCount ?? 1);
    weaponCount++;
    totalDmg += (p.stats.damage ?? 14) * spread;
    totalRate += p.stats.fireRate ?? 4;
    projSpeed = Math.max(projSpeed, p.stats.projectileSpeed ?? 750);
    projColor = p.stats.projectileColor ?? projColor;
    projCount += spread;
  }
  if (weaponCount === 0) {
    totalDmg = 8;
    totalRate = 3.5;
    projCount = 1;
    weaponCount = 1;
  }

  for (const pid of profile.equipped.shield) {
    const p = PARTS[pid];
    if (!p) continue;
    maxShield += p.stats.shieldMax ?? 0;
    shieldRegen += p.stats.shieldRegen ?? 0;
    shieldColor = p.stats.shieldColor ?? shieldColor;
  }

  for (const pid of profile.equipped.armor) {
    const p = PARTS[pid];
    if (!p) continue;
    maxHull += p.stats.hullBonus ?? 0;
    damageReduction += p.stats.damageReduction ?? 0;
  }

  for (const pid of profile.equipped.engine) {
    const p = PARTS[pid];
    if (!p) continue;
    maxSpeed += p.stats.speedBonus ?? 0;
    accel += p.stats.accelBonus ?? 0;
    thrusterColor = p.stats.thrusterColor ?? thrusterColor;
  }

  for (const pid of profile.equipped.supp) {
    const p = PARTS[pid];
    if (!p) continue;
    if (p.stats.speedBonus) maxSpeed += p.stats.speedBonus;
    switch (p.stats.suppType) {
      case 'dampener':
        hasDampener = true;
        break;
      case 'mining_laser':
        hasMiningLaser = true;
        break;
      case 'scanner':
        scannerRange = 3600;
        break;
      case 'cloak':
        hasCloak = true;
        break;
      case 'hyperdrive':
        hasHyperdrive = true;
        break;
      case 'warp_drive':
        hasWarpDrive = true;
        break;
      case 'tractor':
        tractorRange = Math.max(tractorRange, p.stats.tractorRange ?? 480);
        tractorSpeed = Math.max(tractorSpeed, p.stats.tractorSpeed ?? 320);
        break;
    }
  }

  for (const pid of profile.equipped.drone ?? []) {
    const p = PARTS[pid];
    if (p?.stats.droneType) {
      equippedDrones.push(p.stats.droneType);
    }
  }

  let speedMult = 1;
  let weaponMult = 1;
  let shieldMult = 1;
  let tradeMult = 1;
  let miningRate = 1;

  for (const cid of profile.crew) {
    const c = CREW_ROSTER.find((m) => m.id === cid);
    if (!c) continue;
    if (c.bonuses.speedMult) speedMult += c.bonuses.speedMult;
    if (c.bonuses.weaponMult) weaponMult += c.bonuses.weaponMult;
    if (c.bonuses.shieldMult) shieldMult += c.bonuses.shieldMult;
    if (c.bonuses.tradeDiscount) tradeMult -= c.bonuses.tradeDiscount;
    if (c.bonuses.miningMult) miningRate += c.bonuses.miningMult;
  }

  const avgRate = totalRate / weaponCount;
  return {
    maxHull,
    maxShield: Math.round(maxShield * shieldMult),
    shieldRegen: shieldRegen * shieldMult,
    shieldColor,
    damageReduction: Math.min(0.6, damageReduction),
    maxSpeed: Math.round(maxSpeed * speedMult),
    accel: Math.round(accel * speedMult),
    thrusterColor,
    weaponDamage: Math.round((totalDmg / Math.max(1, projCount)) * weaponMult),
    fireDelayMs: Math.max(95, Math.round(1000 / avgRate)),
    projectileSpeed: projSpeed,
    projectileColor: projColor,
    projectileCount: Math.max(1, projCount),
    cargoCap: hull.cargoCap,
    cargoCols: hull.cargoCols,
    cargoRows: hull.cargoRows,
    maxMass: hull.maxMass,
    fuelHoldCap: hull.fuelHoldCap,
    hasDampener,
    hasMiningLaser,
    scannerRange,
    tractorRange,
    tractorSpeed,
    hasCloak,
    hasHyperdrive,
    hasWarpDrive,
    equippedDrones,
    tradeMult,
    miningRate,
  };
}

export function generateHubContracts(
  hubName: string,
  hubId: string,
  faction: FactionId,
  systemId: StarSystemId = 'sol'
): ContractDef[] {
  const sys = getStarSystem(systemId);
  const otherStations = sys.stations.filter((s) => s.id !== hubId);
  const dest = otherStations.length > 0 ? otherStations[Math.floor(Math.random() * otherStations.length)] : sys.stations[0];

  const list: ContractDef[] = [];

  if (faction === 'pirates') {
    list.push({
      id: `smuggle_${Date.now()}_1`,
      title: `Smuggle Spice to ${dest.name}`,
      faction: 'pirates',
      type: 'smuggle',
      description: `Deliver 3 Contraband Spice to ${dest.name}. Watch for Navy scans!`,
      rewardCredits: 920,
      rewardRep: 15,
      targetStationId: dest.id,
      requiredCommodity: 'contraband',
      requiredAmount: 3,
      progress: 0,
    });
    list.push({
      id: `corsair_raid_${Date.now()}_2`,
      title: 'Privateer Hunt',
      faction: 'pirates',
      type: 'bounty',
      description: 'Destroy 3 Patrol or Rival ships in the shipping lanes.',
      rewardCredits: 780,
      rewardRep: 14,
      targetKills: 3,
      progress: 0,
    });
  } else {
    list.push({
      id: `bounty_${hubId}_${Date.now()}`,
      title: 'Pirate Suppression Bounty',
      faction,
      type: 'bounty',
      description: 'Eliminate 3 Pirate Raiders threatening local trade lanes.',
      rewardCredits: 640,
      rewardRep: 14,
      targetKills: 3,
      progress: 0,
    });
    const cargoType: CommodityId = faction === 'corp' ? 'ore' : 'tech';
    const qty = faction === 'corp' ? 6 : 3;
    list.push({
      id: `supply_${hubId}_${Date.now()}`,
      title: `${COMMODITIES[cargoType].name} Supply`,
      faction,
      type: 'delivery',
      description: `Deliver ${qty}x ${COMMODITIES[cargoType].name} directly to ${hubName}.`,
      rewardCredits: faction === 'corp' ? 460 : 620,
      rewardRep: 12,
      targetStationId: hubId,
      requiredCommodity: cargoType,
      requiredAmount: qty,
      progress: 0,
    });
    list.push({
      id: `mine_${hubId}_${Date.now()}`,
      title: 'Deep Belt & Surface Quota',
      faction: 'corp',
      type: 'mining',
      description: 'Extract ore from 5 asteroids or planetary surface veins.',
      rewardCredits: 430,
      rewardRep: 10,
      targetKills: 5,
      progress: 0,
    });
  }

  return list;
}

export function getMarketCommodityPrice(
  priceMults: Partial<Record<CommodityId, number>>,
  commodity: CommodityId,
  rep: number,
  tradeMult: number,
  isBuying: boolean
): number {
  const def = COMMODITIES[commodity];
  const mult = priceMults[commodity] ?? 1.0;
  const repBonus = Math.max(-0.15, Math.min(0.15, rep * 0.002));
  let price = def.basePrice * mult;
  if (isBuying) {
    price *= Math.max(0.75, 1.08 - repBonus) * tradeMult;
  } else {
    price *= Math.min(1.25, 0.94 + repBonus) / Math.max(0.82, tradeMult);
  }
  return Math.max(8, Math.round(price));
}

export function getPartSellPrice(partId: string, rep: number, tradeMult: number): number {
  const part = PARTS[partId];
  if (!part) return 0;
  const repBonus = Math.max(-0.08, Math.min(0.1, rep * 0.001));
  const factor = Math.min(0.75, (0.62 + repBonus) / Math.max(0.88, tradeMult));
  return Math.max(15, Math.round(part.price * factor));
}

export function getStationOrbitTier(station: StationDef): OrbitTierId | undefined {
  if (station.orbitTier) return station.orbitTier;
  if (station.kind === 'station' && station.orbitPlanetId) return 'mid';
  return undefined;
}

export function getOrbitTierRadius(planet: PlanetDef, tier: OrbitTierId): number {
  const tiers = getPlanetOrbitTiers(planet);
  return tiers.find((t) => t.tier === tier)?.radius ?? planet.orbitRadiusPx;
}

export function getOrbitSlotOccupant(
  system: StarSystemDef,
  playerStations: PlayerStationDef[],
  planetId: string,
  tier: OrbitTierId
): { kind: 'npc'; station: StationDef } | { kind: 'player'; station: PlayerStationDef } | null {
  const npc = system.stations.find(
    (s) => s.orbitPlanetId === planetId && getStationOrbitTier(s) === tier
  );
  if (npc) return { kind: 'npc', station: npc };
  const ps = playerStations.find(
    (s) => s.systemId === system.id && s.planetId === planetId && s.orbitTier === tier
  );
  if (ps) return { kind: 'player', station: ps };
  return null;
}

