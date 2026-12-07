export type ScreenState =
  | 'title'
  | 'playing'
  | 'docked'
  | 'planet'
  | 'loadout'
  | 'map'
  | 'build_station'
  | 'player_station'
  | 'gameover';

export type HullId = 'scout' | 'freighter' | 'corvette';

export type SlotType = 'weapon' | 'shield' | 'armor' | 'engine' | 'supp' | 'drone';

export type DroneAbilityId = 'mining' | 'combat' | 'repair';

export interface EquipmentBayDef {
  id: string;
  slot: SlotType;
  label: string;
  cols: number;
  rows: number;
  layoutX: number;
  layoutY: number;
  mountX: number;
  mountY: number;
}

export type CommodityId =
  | 'ore'
  | 'crystals'
  | 'fuel'
  | 'tech'
  | 'luxury'
  | 'contraband'
  | 'data_drive'
  | 'machinery'
  | 'reactors';

export type RarityTier = 'common' | 'uncommon' | 'rare' | 'epic';

export type ShapeMatrix = number[][];

export interface CargoGridItem {
  uid: string;
  kind: 'commodity' | 'part';
  itemId: string;
  col: number;
  row: number;
  rotation: 0 | 1 | 2 | 3;
  qty: number;
}

export type FactionId = 'guild' | 'navy' | 'corp' | 'pirates';

export type SuppAbilityId =
  | 'dampener'
  | 'mining_laser'
  | 'scanner'
  | 'cloak'
  | 'hyperdrive'
  | 'warp_drive'
  | 'tractor';

export type StarSystemId = 'sol' | 'proxima' | 'tau_ceti' | 'trappist1' | 'kepler186';

export type OrbitTierId = 'low' | 'mid' | 'high';

export interface OrbitTierDef {
  tier: OrbitTierId;
  label: string;
  shortLabel: string;
  radius: number;
}

export type StationModuleId = 'trade' | 'mining' | 'military' | 'shipyard' | 'foundry';

export interface StationModuleDef {
  id: StationModuleId;
  name: string;
  shortName: string;
  color: string;
  colorNum: number;
  summary: string;
  buildCreditCost: number;
  matCreditCost: number;
  matOreCost: number;
  matCrystalCost: number;
  upgradeBaseCredits: number;
  upgradeOreCost: number;
}

export interface StationTradeOrder {
  buyEnabled: boolean;
  sellEnabled: boolean;
  buyPrice: number;
  sellPrice: number;
}

export type FoundryOutputKind = 'commodity' | 'part' | 'hull' | 'station_drone';

export interface FoundryRecipeDef {
  id: string;
  name: string;
  category: 'refine' | 'equipment' | 'hull' | 'drone';
  outputKind: FoundryOutputKind;
  outputId: string;
  outputQty: number;
  inputs: Partial<Record<CommodityId, number>>;
  craftSeconds: number;
  reqModules: StationModuleId[];
  reqLevel: number;
  description: string;
}

export interface FoundryJob {
  id: string;
  recipeId: string;
  remainingSec: number;
  totalSec: number;
  repeat: boolean;
}

export interface PlayerStationDef {
  id: string;
  name: string;
  systemId: StarSystemId;
  isDeepSpace?: boolean;
  planetId: string;
  orbitTier: OrbitTierId;
  orbitAngle: number;
  orbitSpeed: number;
  orbitRadius?: number;
  x?: number;
  y?: number;
  modules: Partial<Record<StationModuleId, number>>;
  pendingCredits: number;
  operatingFund?: number;
  storedResources: Partial<Record<CommodityId, number>>;
  storedParts?: Record<string, number>;
  storedHulls?: Partial<Record<HullId, number>>;
  commodityOrders?: Partial<Record<CommodityId, StationTradeOrder>>;
  partOrders?: Record<string, StationTradeOrder>;
  hullOrders?: Partial<Record<HullId, StationTradeOrder>>;
  productionQueue?: FoundryJob[];
  extraMiningDrones?: number;
  piratesCleared?: number;
  defenseBountiesEarned?: number;
  lastTradeNote?: string;
  storageCap: number;
  createdAt: number;
}

export interface HullDef {
  id: HullId;
  name: string;
  role: string;
  price: number;
  spriteKey: string;
  displayScale: number;
  cargoCap: number;
  cargoCols: number;
  cargoRows: number;
  maxMass: number;
  fuelHoldCap: number;
  baseHull: number;
  baseSpeed: number;
  baseAccel: number;
  turnRate: number;
  slots: Record<SlotType, number>;
  equipmentBays: EquipmentBayDef[];
  weaponMounts: Array<{ x: number; y: number }>;
  thrusterMounts: Array<{ x: number; y: number }>;
  shieldRadius: number;
  description: string;
}

export interface PartDef {
  id: string;
  name: string;
  slot: SlotType;
  price: number;
  tier: number;
  rarity: RarityTier;
  shape: ShapeMatrix;
  mass: number;
  description: string;
  stats: {
    damage?: number;
    fireRate?: number;
    projectileSpeed?: number;
    projectileColor?: number;
    spreadCount?: number;
    shieldMax?: number;
    shieldRegen?: number;
    shieldColor?: number;
    hullBonus?: number;
    damageReduction?: number;
    speedBonus?: number;
    accelBonus?: number;
    thrusterColor?: number;
    suppType?: SuppAbilityId;
    tractorRange?: number;
    tractorSpeed?: number;
    droneType?: DroneAbilityId;
    droneDamage?: number;
    droneFireRate?: number;
    droneHealRate?: number;
  };
}

export interface CommodityDef {
  id: CommodityId;
  name: string;
  basePrice: number;
  rarity: RarityTier;
  shape: ShapeMatrix;
  mass: number;
  maxStack: number;
  illegal?: boolean;
  recyclableFuel?: number;
  description: string;
}

export interface CrewDef {
  id: string;
  name: string;
  role: string;
  hireCost: number;
  factionReq?: { faction: FactionId; minRep: number };
  bonusText: string;
  bonuses: {
    weaponMult?: number;
    shieldMult?: number;
    speedMult?: number;
    tradeDiscount?: number;
    miningMult?: number;
  };
}

export interface PlanetDef {
  id: string;
  name: string;
  subtitle: string;
  cityName: string;
  citySubtitle: string;
  faction: FactionId;
  x: number;
  y: number;
  spriteKey: string;
  displayScale: number;
  radiusPx: number;
  orbitRadiusPx: number;
  atmosphereColor: number;
  hasRings?: boolean;
  harvestYields: Array<{ commodity: CommodityId; label: string; minQty: number; maxQty: number }>;
  priceMults: Partial<Record<CommodityId, number>>;
  stockParts: string[];
}

export interface StationDef {
  id: string;
  name: string;
  subtitle: string;
  kind: 'station' | 'moon';
  faction: FactionId;
  x: number;
  y: number;
  orbitPlanetId?: string;
  orbitTier?: OrbitTierId;
  orbitDistance?: number;
  orbitAngle?: number;
  orbitSpeed?: number;
  spriteKey: string;
  spriteScale: number;
  priceMults: Partial<Record<CommodityId, number>>;
  stockParts: string[];
  services: string[];
}

export interface AsteroidBeltDef {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  count: number;
  richness: 'iron' | 'gold' | 'crystal' | 'magma';
}

export interface WarpGateDef {
  id: string;
  name: string;
  x: number;
  y: number;
  linkedSystems: StarSystemId[];
}

export interface StarSystemDef {
  id: StarSystemId;
  name: string;
  spectralClass: string;
  distanceLy: string;
  starColor: number;
  starHex: string;
  nebulaTint: number;
  faction: FactionId;
  chartX: number;
  chartY: number;
  worldSize?: number;
  asteroidBeltRingRadius?: number;
  description: string;
  exoplanetNote: string;
  starX: number;
  starY: number;
  starRadius: number;
  spawnX: number;
  spawnY: number;
  warpGate: WarpGateDef;
  planets: PlanetDef[];
  stations: StationDef[];
  asteroidBelts: AsteroidBeltDef[];
}

export interface WaypointTarget {
  id: string;
  systemId: StarSystemId;
  name: string;
  kind: 'planet' | 'station' | 'player_station' | 'moon' | 'belt' | 'gate' | 'star';
  x: number;
  y: number;
  color: string;
}

export interface ContractDef {
  id: string;
  title: string;
  faction: FactionId;
  type: 'delivery' | 'bounty' | 'mining' | 'smuggle';
  description: string;
  rewardCredits: number;
  rewardRep: number;
  targetStationId?: string;
  requiredCommodity?: CommodityId;
  requiredAmount?: number;
  targetKills?: number;
  progress: number;
  completed?: boolean;
}

export interface ComputedShipStats {
  maxHull: number;
  maxShield: number;
  shieldRegen: number;
  shieldColor: number;
  damageReduction: number;
  maxSpeed: number;
  accel: number;
  thrusterColor: number;
  weaponDamage: number;
  fireDelayMs: number;
  projectileSpeed: number;
  projectileColor: number;
  projectileCount: number;
  cargoCap: number;
  cargoCols: number;
  cargoRows: number;
  maxMass: number;
  fuelHoldCap: number;
  hasDampener: boolean;
  hasMiningLaser: boolean;
  scannerRange: number;
  tractorRange: number;
  tractorSpeed: number;
  hasCloak: boolean;
  hasHyperdrive: boolean;
  hasWarpDrive: boolean;
  equippedDrones: DroneAbilityId[];
  tradeMult: number;
  miningRate: number;
}

export interface EquippedLoadout {
  weapon: string[];
  shield: string[];
  armor: string[];
  engine: string[];
  supp: string[];
  drone: string[];
}

export interface PlayerProfile {
  currentSystemId: StarSystemId;
  credits: number;
  hullId: HullId;
  hullHp: number;
  shieldHp: number;
  fuel: number;
  maxFuel: number;
  fuelHold: number;
  autoRefuel?: boolean;
  score: number;
  kills: number;
  minedCount: number;
  dampenerActive: boolean;
  equipped: EquippedLoadout;
  equippedBays?: Record<string, CargoGridItem[]>;
  ownedParts: string[];
  cargo: Partial<Record<CommodityId, number>>;
  cargoGrid: CargoGridItem[];
  reputation: Record<FactionId, number>;
  crew: string[];
  activeContracts: ContractDef[];
  playerStations: PlayerStationDef[];
  muted: boolean;
}

export interface GameHandle {
  state: {
    screen: ScreenState;
    currentSystem: StarSystemId;
    score: number;
    credits: number;
    hullHp: number;
    maxHull: number;
    shieldHp: number;
    fuel: number;
    fuelHold: number;
    fuelHoldCap: number;
    autoRefuel: boolean;
    dampenerActive: boolean;
    dampenerEquipped: boolean;
    warpDriveEquipped: boolean;
    tractorRange: number;
    dronesEquipped: number;
    dronesDeployed: boolean;
    nearbyWarpGate: string | null;
    activeWaypoint: string | null;
    orbitingPlanet: string | null;
    orbitTier: OrbitTierId | null;
    dockedStation: string | null;
    landedPlanet: string | null;
    playerStationsCount: number;
    player: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      rotation: number;
      hullId: HullId;
      aimAngle?: number;
      aimMode?: 'auto' | 'mouse' | 'gamepad' | 'touch';
    };
    cargoUsed: number;
    cargoCap: number;
    cargoMass: number;
    cargoMaxMass: number;
    cargoCols: number;
    cargoRows: number;
    activeContracts: number;
    nearbyStation: string | null;
    nearbyPlanet: string | null;
    inDeepSpace: boolean;
    enemiesCount: number;
    asteroidsCount: number;
    touchControlsVisible?: boolean;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  toggleDampener(): void;
  toggleDrones(): void;
  toggleOrbit(): void;
  buildStation(): void;
  openLoadout(): void;
  openMap(tab?: 'system' | 'interstellar'): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        clear(): Promise<void>;
        keys(): Promise<string[]>;
        onAutoSave(
          callback: (reason: string) => Record<string, unknown> | unknown | void | Promise<Record<string, unknown> | unknown | void>,
          options?: { intervalMs?: number; key?: string }
        ): () => void;
      };
      gamepad?: {
        setControls(controls: Record<string, unknown> | null): void;
      };
      multiplayer?: unknown;
    };
  }
}
