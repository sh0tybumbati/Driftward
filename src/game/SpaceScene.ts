import Phaser from 'phaser';
import { audio } from '../audio';
import {
  addFuelCellsToFuelHold,
  addToCargoGrid,
  autoEquipPartFromCargo,
  canFitAllItemsInHull,
  canFitInCargo,
  consumeFuelCellFromFuelHold,
  ensureFuelHold,
  getCargoGridCellsUsed,
  getCargoMass,
  hydrateEquipmentBays,
  hydrateProfileCargo,
  moveFuelCellCargoToHold,
  moveFuelCellHoldToCargo,
  removeCommodityFromCargoGrid,
  removeEquippedBayItem,
  removeItemByUid,
  repackCargoForHull,
  repackEquipmentForHull,
  syncDerivedCargoCounts,
  unequipBayItemToCargo,
} from '../cargoGrid';
import {
  COMMODITIES,
  CREW_ROSTER,
  FOUNDRY_RECIPES,
  HULLS,
  PARTS,
  STATION_MODULES,
  WARP_DRIVE_FUEL_COST,
  computeShipStats,
  computeStationStorageCap,
  createInitialProfile,
  findPlanetById,
  findStationById,
  getDefaultCommodityOrder,
  getDefaultHullOrder,
  getDefaultPartOrder,
  getHullMarketValue,
  getOrbitSlotOccupant,
  getOrbitTierRadius,
  getPlanetOrbitTiers,
  getStarSystem,
  getSystemWorldSize,
  hydratePlayerStation,
} from '../data';
import { platform } from '../platform';
import {
  AsteroidBeltDef,
  CommodityId,
  ComputedShipStats,
  ContractDef,
  DroneAbilityId,
  FactionId,
  FoundryJob,
  HullId,
  OrbitTierDef,
  OrbitTierId,
  PlanetDef,
  PlayerProfile,
  PlayerStationDef,
  ScreenState,
  SlotType,
  StarSystemDef,
  StarSystemId,
  StationDef,
  StationModuleId,
  StationTradeOrder,
  WaypointTarget,
} from '../types';
import { registerHullTextureSource } from '../ui/icons';
import { GameOverlayUI } from '../ui/overlays';
import { TouchControls } from '../ui/touchControls';

interface PlanetRuntime {
  def: PlanetDef;
  sprite: Phaser.GameObjects.Image;
  orbitRing: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  lastHighlightKey: string;
}

interface StationRuntime {
  def: StationDef;
  x: number;
  y: number;
  angle: number;
  sprite: Phaser.GameObjects.Image;
  beacon: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
}

interface PlayerStationRuntime {
  def: PlayerStationDef;
  x: number;
  y: number;
  angle: number;
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  moduleGfx: Phaser.GameObjects.Graphics;
  beacon: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  turretCooldown: number;
  incomeTimer: number;
  passiveMineTimer: number;
  freighterTimer: number;
}

interface MiningDroneRuntime {
  sprite: Phaser.GameObjects.Image;
  stationId: string;
  state: 'outbound' | 'mining' | 'returning';
  targetAsteroid: AsteroidRuntime | null;
  targetX: number;
  targetY: number;
  mineTimer: number;
  carrying: CommodityId | null;
  qty: number;
}

interface PlayerDroneRuntime {
  kind: DroneAbilityId;
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  angle: number;
  cooldown: number;
  mineTimer: number;
  targetAst: AsteroidRuntime | null;
}

interface BeltRuntime {
  def: AsteroidBeltDef;
  x: number;
  y: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
}

interface AsteroidRuntime {
  sprite: Phaser.GameObjects.Sprite;
  hp: number;
  maxHp: number;
  richness: 'iron' | 'gold' | 'crystal' | 'magma';
  beltIdx: number;
  rotSpeed: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
}

interface CrateRuntime {
  sprite: Phaser.GameObjects.Sprite;
  kind: 'part' | 'commodity';
  partId?: string;
  commodity?: CommodityId;
  qty?: number;
  ttl: number;
}

interface BulletRuntime {
  sprite: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  damage: number;
  owner: 'player' | 'enemy' | 'patrol';
  ownerStationId?: string;
  ttl: number;
}

interface AiShipRuntime {
  role: 'freighter' | 'patrol' | 'pirate';
  faction: FactionId;
  sprite: Phaser.GameObjects.Image;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBarFill: Phaser.GameObjects.Rectangle;
  hp: number;
  maxHp: number;
  speed: number;
  fireCooldown: number;
  targetX: number;
  targetY: number;
  hostileToPlayer: boolean;
  flashTimer: number;
  isBountyTarget?: boolean;
  bountyCredits?: number;
  bountyName?: string;
  bountyRing?: Phaser.GameObjects.Arc;
  bountyLabel?: Phaser.GameObjects.Text;
  homeStationId?: string;
  tradeDestId?: string;
  tradeDestKind?: 'station' | 'planet' | 'player_station';
  tradeState?: 'transit' | 'docked';
  tradeTimer?: number;
  cargo?: Partial<Record<CommodityId, number>>;
  parts?: string[];
  credits?: number;
}

interface BeaconRuntime {
  x: number;
  y: number;
  ring: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  kind: 'salvage' | 'ambush';
  ttl: number;
}

interface ParticleSpark {
  rect: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

type DockPhase =
  | 'idle'
  | 'approaching_station'
  | 'docked_station'
  | 'undocking_station'
  | 'landing_planet'
  | 'landed_planet'
  | 'taking_off';

const SAVE_KEY = 'driftward_profile_v1';

export class SpaceScene extends Phaser.Scene {
  private profile: PlayerProfile = createInitialProfile();
  private stats!: ComputedShipStats;
  private overlays!: GameOverlayUI;
  private screenState: ScreenState = 'title';
  private currentSystem: StarSystemDef = getStarSystem('sol');
  private dockedStationId: string | null = null;
  private dockedPlayerStationId: string | null = null;
  private landedPlanetId: string | null = null;
  private buildTarget:
    | { kind: 'orbit'; planetId: string; tier: OrbitTierId }
    | { kind: 'deep_space'; x: number; y: number }
    | null = null;
  private orbitingPlanetId: string | null = null;
  private orbitingTier: OrbitTierId | null = null;
  private orbitCurrentRadius = 445;
  private orbitCycleCount = 0;
  private orbitCycleDir: 1 | -1 = 1;
  private orbitDirection = 1;

  // World layers
  private bgStars!: Phaser.GameObjects.TileSprite;
  private bgNebula!: Phaser.GameObjects.TileSprite;
  private beltRingGfx!: Phaser.GameObjects.Graphics;
  private starSprite: Phaser.GameObjects.Image | null = null;
  private starCorona: Phaser.GameObjects.Arc | null = null;
  private starLabel: Phaser.GameObjects.Text | null = null;
  private warpGateSprite: Phaser.GameObjects.Image | null = null;
  private warpGateRing: Phaser.GameObjects.Arc | null = null;
  private warpGateLabel: Phaser.GameObjects.Text | null = null;
  private planets: PlanetRuntime[] = [];
  private stations: StationRuntime[] = [];
  private playerStations: PlayerStationRuntime[] = [];
  private beltRuntimes: BeltRuntime[] = [];
  private miningDrones: MiningDroneRuntime[] = [];
  private playerDrones: PlayerDroneRuntime[] = [];
  private dronesDeployed = false;
  private asteroids: AsteroidRuntime[] = [];
  private crates: CrateRuntime[] = [];
  private bullets: BulletRuntime[] = [];
  private aiShips: AiShipRuntime[] = [];
  private beacons: BeaconRuntime[] = [];
  private sparks: ParticleSpark[] = [];

  // Player visuals & physics
  private playerBody!: Phaser.GameObjects.Container;
  private playerSprite!: Phaser.GameObjects.Image;
  private playerShieldArc!: Phaser.GameObjects.Arc;
  private playerTurretGfx!: Phaser.GameObjects.Graphics;
  private miningBeamGfx!: Phaser.GameObjects.Graphics;
  private droneBeamGfx!: Phaser.GameObjects.Graphics;
  private playerDroneBeamGfx!: Phaser.GameObjects.Graphics;
  private tractorBeamGfx!: Phaser.GameObjects.Graphics;
  private dockPortGfx!: Phaser.GameObjects.Graphics;
  private aimLineGfx!: Phaser.GameObjects.Graphics;
  private aimReticleGfx!: Phaser.GameObjects.Graphics;
  private waypointWorldGfx!: Phaser.GameObjects.Graphics;
  private warpFlashGfx!: Phaser.GameObjects.Graphics;
  private warpEffectTimer = 0;
  private dockPhase: DockPhase = 'idle';
  private dockAnimTimer = 0;
  private dockAnimDuration = 0.45;
  private dockStartPos = { x: 0, y: 0, rot: 0, scale: 0.25 };
  private dockTargetKind: 'station' | 'player_station' | 'planet' | 'moon' | null = null;
  private dockTargetId: string | null = null;
  private playerPos = { x: 6340, y: 4895, vx: 0, vy: 0, rot: -Math.PI / 2 };
  private aimAngle = -Math.PI / 2;
  private aimMode: 'auto' | 'mouse' | 'gamepad' | 'touch' = 'auto';
  private pointerScreenPos = { x: 0, y: 0 };
  private hasPointerScreenPos = false;
  private hudPointerDown = false;
  private fireTimer = 0;
  private cloakTimer = 0;
  private cloakCooldown = 0;
  private hyperCooldown = 0;
  private shieldFlashTimer = 0;
  private hurtInvuln = 0;
  private playerFlashTimer = 0;
  private boostFuelTick = 0;
  private miningProgress = 0;
  private cargoFullToastCooldown = 0;

  // Input state
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private touchControls!: TouchControls;
  private simAccum = 0;
  private paused = false;
  private hasExistingSave = false;
  private autoSaveUnsub: () => void = () => {};
  private resizeHandler = () => this.layoutHud();
  private windowPointerMoveHandler?: (ev: PointerEvent) => void;
  private windowMouseMoveHandler?: (ev: MouseEvent) => void;
  private windowPointerDownHandler?: (ev: PointerEvent) => void;

  // HUD
  private hudRoot!: Phaser.GameObjects.Container;
  private hudTopLeftBg!: Phaser.GameObjects.Graphics;
  private hudHullBar!: Phaser.GameObjects.Rectangle;
  private hudShieldBar!: Phaser.GameObjects.Rectangle;
  private hudFuelBar!: Phaser.GameObjects.Rectangle;
  private hudStatsText!: Phaser.GameObjects.Text;
  private hudOrbitBg!: Phaser.GameObjects.Graphics;
  private hudOrbitText!: Phaser.GameObjects.Text;
  private hudOrbitButtons: Array<{
    key: 'low' | 'mid' | 'high' | 'build';
    bg: Phaser.GameObjects.Rectangle;
    txt: Phaser.GameObjects.Text;
  }> = [];
  private hudContractBg!: Phaser.GameObjects.Graphics;
  private hudContractText!: Phaser.GameObjects.Text;
  private hudPromptBg!: Phaser.GameObjects.Graphics;
  private hudPromptText!: Phaser.GameObjects.Text;
  private hudNavText!: Phaser.GameObjects.Text;
  private hudToastText!: Phaser.GameObjects.Text;
  private hudToastTimer = 0;
  private radarGfx!: Phaser.GameObjects.Graphics;
  private radarHitZone!: Phaser.GameObjects.Rectangle;
  private radarLabel!: Phaser.GameObjects.Text;
  private radarSweepAngle = 0;
  private hudButtons: Array<{ bg: Phaser.GameObjects.Rectangle; txt: Phaser.GameObjects.Text; action: () => void }> = [];

  private aiSpawnTimer = 0;
  private beaconTimer = 18;
  private nearbyStation: StationRuntime | null = null;
  private nearbyPlayerStation: PlayerStationRuntime | null = null;
  private nearbyPlanet: PlanetRuntime | null = null;
  private nearbyOrbitTier: OrbitTierDef | null = null;
  private nearbyWarpGate = false;
  private activeWaypoint: WaypointTarget | null = null;

  constructor() {
    super({ key: 'SpaceScene' });
  }

  public preload(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const loadGfx = this.add.graphics();
    for (let i = 0; i < 72; i++) {
      loadGfx.fillStyle(i % 4 === 0 ? 0x38bdf8 : i % 5 === 0 ? 0xfbbf24 : 0xe2e8f0, 0.35 + (i % 4) * 0.15);
      loadGfx.fillRect((i * 211 + 37) % Math.max(1, w), (i * 317 + 19) % Math.max(1, h), 2, 2);
    }
    const loadTitle = this.add
      .text(w / 2, h / 2 - 26, 'DRIFTWARD', {
        fontFamily: 'Silkscreen',
        fontSize: '34px',
        color: '#5eead4',
      })
      .setOrigin(0.5);
    const loadSub = this.add
      .text(w / 2, h / 2 + 4, 'CALIBRATING SOL NAVCHARTS...', {
        fontFamily: 'Silkscreen',
        fontSize: '11px',
        color: '#94a3b8',
      })
      .setOrigin(0.5);
    const barBg = this.add.rectangle(w / 2, h / 2 + 30, 260, 12, 0x0f172a).setStrokeStyle(2, 0x38bdf8);
    const barFill = this.add.rectangle(w / 2 - 126, h / 2 + 30, 8, 6, 0x2dd4bf).setOrigin(0, 0.5);
    this.load.on('progress', (val: number) => {
      if (barFill.scene) barFill.width = Math.max(8, 252 * val);
    });
    this.load.once('complete', () => {
      loadGfx.destroy();
      loadTitle.destroy();
      loadSub.destroy();
      barBg.destroy();
      barFill.destroy();
    });

    this.load.image('space_deep', 'assets/backgrounds/space_deep.png');
    this.load.image('nebula_overlay', 'assets/backgrounds/nebula_overlay.png');
    this.load.image('planet_surface', 'assets/backgrounds/planet_surface.png');
    this.load.image('ship_scout', 'assets/sprites/ship_scout.png');
    this.load.image('ship_freighter', 'assets/sprites/ship_freighter.png');
    this.load.image('ship_corvette', 'assets/sprites/ship_corvette.png');
    this.load.image('ship_pirate', 'assets/sprites/ship_pirate.png');
    this.load.image('ship_patrol', 'assets/sprites/ship_patrol.png');
    this.load.image('station_hub', 'assets/sprites/station_hub.png');
    this.load.image('station_outpost', 'assets/sprites/station_outpost.png');
    this.load.image('station_player', 'assets/sprites/station_player.png');
    this.load.image('mining_drone', 'assets/sprites/mining_drone.png');
    this.load.image('moon_rock', 'assets/sprites/moon_rock.png');
    this.load.image('planet_terra', 'assets/sprites/planet_terra.png');
    this.load.image('planet_arid', 'assets/sprites/planet_arid.png');
    this.load.image('planet_ice', 'assets/sprites/planet_ice.png');
    this.load.image('planet_mercury', 'assets/sprites/planet_mercury.png');
    this.load.image('planet_venus', 'assets/sprites/planet_venus.png');
    this.load.image('planet_mars', 'assets/sprites/planet_mars.png');
    this.load.image('planet_jupiter', 'assets/sprites/planet_jupiter.png');
    this.load.image('planet_saturn', 'assets/sprites/planet_saturn.png');
    this.load.image('planet_uranus', 'assets/sprites/planet_uranus.png');
    this.load.image('planet_neptune', 'assets/sprites/planet_neptune.png');
    this.load.image('warp_gate', 'assets/sprites/warp_gate.png');
    this.load.image('star_core', 'assets/sprites/star_core.png');

    this.load.spritesheet('asteroids_sheet', 'assets/sprites/asteroids_sheet_4x1.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet('crates_sheet', 'assets/sprites/crates_sheet_4x1.png', {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.spritesheet('explosion_sheet', 'assets/sprites/explosion_sheet_4x1.png', {
      frameWidth: 1024,
      frameHeight: 1024,
    });

    this.load.audio('bgm_space', 'assets/audio/bgm_space.wav');
    this.load.audio('sfx_laser', 'assets/audio/sfx_laser.wav');
    this.load.audio('sfx_heavy', 'assets/audio/sfx_heavy.wav');
    this.load.audio('sfx_hit', 'assets/audio/sfx_hit.wav');
    this.load.audio('sfx_explosion', 'assets/audio/sfx_explosion.wav');
    this.load.audio('sfx_pickup', 'assets/audio/sfx_pickup.wav');
    this.load.audio('sfx_dock', 'assets/audio/sfx_dock.wav');
    this.load.audio('sfx_click', 'assets/audio/sfx_click.wav');
    this.load.audio('sfx_boost', 'assets/audio/sfx_boost.wav');
  }

  public create(): void {
    // Reset singleton scene arrays cleanly
    this.planets = [];
    this.stations = [];
    this.playerStations = [];
    this.beltRuntimes = [];
    this.miningDrones = [];
    this.playerDrones = [];
    this.dronesDeployed = false;
    this.asteroids = [];
    this.crates = [];
    this.bullets = [];
    this.aiShips = [];
    this.beacons = [];
    this.sparks = [];
    this.hudButtons = [];
    this.hudOrbitButtons = [];
    this.starSprite = null;
    this.starCorona = null;
    this.starLabel = null;
    this.warpGateSprite = null;
    this.warpGateRing = null;
    this.warpGateLabel = null;
    this.screenState = 'title';
    this.dockedStationId = null;
    this.dockedPlayerStationId = null;
    this.landedPlanetId = null;
    this.buildTarget = null;
    this.dockPhase = 'idle';
    this.dockTargetKind = null;
    this.dockTargetId = null;
    this.orbitingPlanetId = null;
    this.orbitingTier = null;
    this.orbitCycleCount = 0;
    this.nearbyStation = null;
    this.nearbyPlayerStation = null;
    this.nearbyPlanet = null;
    this.nearbyOrbitTier = null;
    this.nearbyWarpGate = false;
    this.activeWaypoint = null;
    this.paused = false;
    this.aimAngle = -Math.PI / 2;
    this.aimMode = 'auto';
    this.hasPointerScreenPos = false;
    this.hudPointerDown = false;
    this.warpEffectTimer = 0;

    // Register Phaser-loaded ship chassis textures for crisp UI icons & cutaway preview
    (['scout', 'freighter', 'corvette'] as HullId[]).forEach((hid) => {
      const tex = this.textures.get(HULLS[hid].spriteKey);
      const src = tex?.getSourceImage() as CanvasImageSource | undefined;
      if (src) registerHullTextureSource(hid, src);
    });

    this.profile = createInitialProfile();
    hydrateEquipmentBays(this.profile);
    this.stats = computeShipStats(this.profile);
    this.currentSystem = getStarSystem(this.profile.currentSystemId);

    audio.attach(this, this.profile.muted);

    if (!this.anims.exists('anim_explosion')) {
      this.anims.create({
        key: 'anim_explosion',
        frames: this.anims.generateFrameNumbers('explosion_sheet', { start: 0, end: 3 }),
        frameRate: 12,
        repeat: 0,
      });
    }

    // Parallax space backdrops
    this.bgStars = this.add.tileSprite(0, 0, this.scale.width, this.scale.height, 'space_deep').setOrigin(0, 0).setScrollFactor(0).setDepth(0);
    this.bgNebula = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, 'nebula_overlay')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setAlpha(0.28)
      .setDepth(1);
    this.beltRingGfx = this.add.graphics().setDepth(1);
    this.dockPortGfx = this.add.graphics().setDepth(6);

    // Mining laser beam, drone beam, tractor beam, aiming, & waypoint indicator layers
    this.miningBeamGfx = this.add.graphics().setDepth(14);
    this.droneBeamGfx = this.add.graphics().setDepth(13);
    this.playerDroneBeamGfx = this.add.graphics().setDepth(14);
    this.tractorBeamGfx = this.add.graphics().setDepth(13);
    this.aimLineGfx = this.add.graphics().setDepth(13);
    this.aimReticleGfx = this.add.graphics().setDepth(45);
    this.waypointWorldGfx = this.add.graphics().setDepth(44);
    this.warpFlashGfx = this.add.graphics().setScrollFactor(0).setDepth(60);

    // Player vessel container
    this.playerPos = { x: this.currentSystem.spawnX, y: this.currentSystem.spawnY, vx: 0, vy: 0, rot: -Math.PI / 2 };
    this.playerBody = this.add.container(this.playerPos.x, this.playerPos.y).setDepth(15);
    this.playerBody.setRotation(this.playerPos.rot);
    this.playerSprite = this.add.image(0, 0, HULLS[this.profile.hullId].spriteKey);
    this.playerTurretGfx = this.add.graphics();
    this.playerShieldArc = this.add.circle(0, 0, 40, 0x38bdf8, 0.09).setStrokeStyle(2, 0x38bdf8, 0.55);
    this.playerBody.add([this.playerSprite, this.playerTurretGfx, this.playerShieldArc]);
    this.refreshPlayerVisuals();

    // Camera
    const sysSize = getSystemWorldSize(this.currentSystem);
    this.cameras.main.setBounds(0, 0, sysSize, sysSize);
    this.cameras.main.startFollow(this.playerBody, true, 0.14, 0.14);

    // Load starting star system
    this.loadSystem(this.profile.currentSystemId, 'default');

    // Inputs
    const kb = this.input.keyboard!;
    this.keys = {
      W: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      UP: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      DOWN: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      LEFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      RIGHT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      SPACE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      SHIFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      E: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      F: kb.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      O: kb.addKey(Phaser.Input.Keyboard.KeyCodes.O),
      B: kb.addKey(Phaser.Input.Keyboard.KeyCodes.B),
      Z: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z),
      I: kb.addKey(Phaser.Input.Keyboard.KeyCodes.I),
      Q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      H: kb.addKey(Phaser.Input.Keyboard.KeyCodes.H),
      M: kb.addKey(Phaser.Input.Keyboard.KeyCodes.M),
      N: kb.addKey(Phaser.Input.Keyboard.KeyCodes.N),
      TAB: kb.addKey(Phaser.Input.Keyboard.KeyCodes.TAB, false),
      L: kb.addKey(Phaser.Input.Keyboard.KeyCodes.L),
      ESC: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
      ENTER: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
    };

    this.input.mouse?.disableContextMenu();
    const isTouchPointer = (p: Phaser.Input.Pointer): boolean => {
      const ev = p.event as PointerEvent | undefined;
      return Boolean(p.wasTouch || ev?.pointerType === 'touch');
    };
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (isTouchPointer(p)) return;
      this.pointerScreenPos.x = p.x;
      this.pointerScreenPos.y = p.y;
      this.hasPointerScreenPos = true;
      if (this.screenState === 'playing') {
        this.aimMode = 'mouse';
      }
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (isTouchPointer(p)) return;
      this.pointerScreenPos.x = p.x;
      this.pointerScreenPos.y = p.y;
      this.hasPointerScreenPos = true;
      if (this.screenState === 'playing') {
        this.aimMode = 'mouse';
      }
    });
    this.input.on('pointerup', () => {
      this.hudPointerDown = false;
    });

    const recordClientPointer = (clientX: number, clientY: number, forceActivate: boolean) => {
      const canvas = this.game.canvas;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const gx = ((clientX - rect.left) / rect.width) * this.scale.width;
      const gy = ((clientY - rect.top) / rect.height) * this.scale.height;
      const moved = !this.hasPointerScreenPos || Math.hypot(gx - this.pointerScreenPos.x, gy - this.pointerScreenPos.y) >= 1.5;
      this.pointerScreenPos.x = gx;
      this.pointerScreenPos.y = gy;
      this.hasPointerScreenPos = true;
      if (this.screenState === 'playing' && (forceActivate || moved)) {
        this.aimMode = 'mouse';
      }
    };
    this.windowPointerMoveHandler = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') return;
      recordClientPointer(ev.clientX, ev.clientY, false);
    };
    this.windowMouseMoveHandler = (ev: MouseEvent) => {
      if (this.touchControls?.wasRecentlyTouched()) return;
      recordClientPointer(ev.clientX, ev.clientY, false);
    };
    this.windowPointerDownHandler = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') return;
      recordClientPointer(ev.clientX, ev.clientY, true);
    };
    window.addEventListener('pointermove', this.windowPointerMoveHandler);
    window.addEventListener('mousemove', this.windowMouseMoveHandler);
    window.addEventListener('pointerdown', this.windowPointerDownHandler);

    kb.on('keydown', (ev: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        if (ev.code === 'Escape') {
          (document.activeElement as HTMLElement).blur();
          this.closeModal();
        }
        return;
      }

      if (ev.key === 'Tab') ev.preventDefault();
      if (this.screenState === 'title') {
        if (ev.code === 'Enter' || ev.code === 'Space') {
          this.launchFromTitle(false);
        }
        return;
      }
      if (ev.code === 'Escape') {
        if (
          this.screenState === 'docked' ||
          this.screenState === 'planet' ||
          this.screenState === 'loadout' ||
          this.screenState === 'map' ||
          this.screenState === 'build_station' ||
          this.screenState === 'player_station'
        ) {
          this.closeModal();
        }
        return;
      }
      if (ev.code === 'Tab' || ev.code === 'KeyL') {
        if (this.screenState === 'playing' && this.dockPhase === 'idle') {
          this.openLoadout();
        } else if (this.screenState === 'loadout') {
          this.closeModal();
        }
        return;
      }
      if (ev.code === 'KeyN') {
        if (this.screenState === 'playing' && this.dockPhase === 'idle') {
          this.openMap();
        } else if (this.screenState === 'map') {
          this.closeModal();
        }
        return;
      }
      if (ev.code === 'KeyM') {
        const muted = audio.toggleMute();
        this.profile.muted = muted;
        this.showToast(muted ? 'Audio Muted' : 'Audio Unmuted');
        return;
      }
      if (this.screenState !== 'playing' || this.dockPhase !== 'idle') return;

      if (ev.code === 'KeyZ' || ev.code === 'KeyI') {
        this.toggleDampener();
      } else if (ev.code === 'KeyF') {
        this.toggleDrones();
      } else if (ev.code === 'KeyO') {
        this.toggleOrbit();
      } else if (ev.code === 'Digit1') {
        this.setOrbitTier('low');
      } else if (ev.code === 'Digit2') {
        this.setOrbitTier('mid');
      } else if (ev.code === 'Digit3') {
        this.setOrbitTier('high');
      } else if (ev.code === 'KeyB') {
        this.tryBuildStation();
      } else if (ev.code === 'KeyE') {
        this.tryDockOrLand();
      } else if (ev.code === 'KeyQ') {
        this.activateCloak();
      } else if (ev.code === 'KeyH') {
        this.activateHyperdrive();
      }
    });

    // Build HUD & Overlay UI
    this.buildHud();
    this.overlays = new GameOverlayUI({
      onLaunchGame: (fresh) => this.launchFromTitle(fresh),
      onCloseModal: () => this.closeModal(),
      onClickSfx: () => audio.play('click', 0.35),
      onProfileMutated: () => this.onProfileChanged(),
      onRepairShip: (cost) => {
        if (this.profile.credits < cost) return;
        this.profile.credits -= cost;
        this.profile.hullHp = this.stats.maxHull;
        this.profile.shieldHp = this.stats.maxShield;
        this.refreshOpenModal();
        this.saveNow();
      },
      onRefuelShip: (cost) => {
        if (this.profile.credits < cost) return;
        this.profile.credits -= cost;
        this.profile.fuel = this.profile.maxFuel;
        this.refreshOpenModal();
        this.saveNow();
      },
      onBuyPart: (partId, price) => {
        if (this.profile.credits < price) return;
        const fit = canFitInCargo(this.profile, 'part', partId, 1);
        if (!fit.ok) {
          this.showToast(
            fit.reason === 'mass'
              ? 'Cargo Mass Limit Reached!'
              : 'Not Enough Grid Space in Cargo Hold!'
          );
          return;
        }
        const added = addToCargoGrid(this.profile, 'part', partId, 1);
        if (added <= 0) return;
        this.profile.credits -= price;
        this.refreshOpenModal();
        this.saveNow();
      },
      onSellCargoPart: (uid, price) => {
        const item = this.profile.cargoGrid.find((it) => it.uid === uid && it.kind === 'part');
        if (!item) return;
        const part = PARTS[item.itemId];
        if (!part) return;
        if (!removeItemByUid(this.profile, uid, 1)) return;
        const earned = Math.max(0, Math.round(price));
        this.profile.credits += earned;
        this.addSoldPartToCurrentHub(item.itemId);
        audio.play('pickup', 0.45);
        this.showToast(`Sold ${part.name} (+${earned} CR)`);
        this.onProfileChanged();
        this.refreshOpenModal();
        this.saveNow();
      },
      onSellEquippedPart: (bayId, uid, price) => {
        const removed = removeEquippedBayItem(this.profile, bayId, uid);
        if (!removed) return;
        const part = PARTS[removed.itemId];
        const earned = Math.max(0, Math.round(price));
        this.profile.credits += earned;
        this.addSoldPartToCurrentHub(removed.itemId);
        audio.play('pickup', 0.45);
        this.showToast(`Sold ${part?.name ?? 'Equipment'} (+${earned} CR)`);
        this.onProfileChanged();
        this.refreshOpenModal();
        this.saveNow();
      },
      onStowEquippedPart: (bayId, uid) => {
        const res = unequipBayItemToCargo(this.profile, bayId, uid);
        if (!res.ok) {
          this.showToast(res.reason ?? 'Cannot stow module in Cargo Hold!');
          return;
        }
        this.onProfileChanged();
        this.refreshOpenModal();
        this.saveNow();
      },
      onEquipPart: (partId, slot, cargoUid) => {
        this.equipPart(partId, slot, cargoUid);
        this.refreshOpenModal();
        this.saveNow();
      },
      onUnequipSlot: (slot, idx) => {
        const hull = HULLS[this.profile.hullId];
        const matchingBay = hull.equipmentBays.find((b) => (this.profile.equippedBays?.[b.id]?.length ?? 0) > 0 && b.slot === slot);
        const targetItem = matchingBay ? this.profile.equippedBays?.[matchingBay.id]?.[idx] ?? this.profile.equippedBays?.[matchingBay.id]?.[0] : undefined;
        if (matchingBay && targetItem) {
          const res = unequipBayItemToCargo(this.profile, matchingBay.id, targetItem.uid);
          if (!res.ok) {
            this.showToast(res.reason ?? 'Cannot stow module in Cargo Hold!');
            return;
          }
          this.onProfileChanged();
          this.refreshOpenModal();
          this.saveNow();
        }
      },
      onBuyHull: (hullId, netCost) => {
        this.buyHull(hullId, netCost);
        this.refreshOpenModal();
        this.saveNow();
      },
      onBuyCommodity: (cid, qty, price) => {
        if (this.profile.credits < price * qty) return;
        if (cid === 'fuel') {
          const hull = HULLS[this.profile.hullId];
          const fuelHoldFree = Math.max(0, hull.fuelHoldCap - ensureFuelHold(this.profile));
          const toHold = Math.min(qty, fuelHoldFree);
          const needCargo = qty - toHold;
          if (needCargo > 0) {
            const fit = canFitInCargo(this.profile, 'commodity', 'fuel', needCargo);
            if (!fit.ok) {
              this.showToast(
                fit.reason === 'mass'
                  ? 'Purchase exceeds Cargo Mass Limit!'
                  : 'Not enough Grid Space for overflow Fuel Cells!'
              );
              return;
            }
          }
          const storedHold = addFuelCellsToFuelHold(this.profile, toHold);
          const storedCargo = needCargo > 0 ? addToCargoGrid(this.profile, 'commodity', 'fuel', needCargo) : 0;
          const totalBought = storedHold + storedCargo;
          if (totalBought <= 0) return;
          this.profile.credits -= price * totalBought;
          if (storedHold > 0) {
            this.showToast(
              storedCargo > 0
                ? `Stored +${storedHold} in Fuel Hold & +${storedCargo} in Cargo Hold`
                : `Stored +${storedHold} Fuel Cell(s) in Fuel Hold`
            );
          }
          this.refreshOpenModal();
          this.saveNow();
          return;
        }
        const fit = canFitInCargo(this.profile, 'commodity', cid, qty);
        if (!fit.ok) {
          this.showToast(
            fit.reason === 'mass'
              ? 'Purchase exceeds Cargo Mass Limit!'
              : 'Not enough Grid Space for this purchase!'
          );
          return;
        }
        const added = addToCargoGrid(this.profile, 'commodity', cid, qty);
        if (added <= 0) return;
        this.profile.credits -= price * added;
        this.refreshOpenModal();
        this.saveNow();
      },
      onSellCommodity: (cid, qty, price) => {
        let sold = removeCommodityFromCargoGrid(this.profile, cid, qty);
        if (cid === 'fuel' && sold < qty) {
          const curHold = ensureFuelHold(this.profile);
          const fromHold = Math.min(qty - sold, curHold);
          if (fromHold > 0) {
            this.profile.fuelHold = curHold - fromHold;
            sold += fromHold;
          }
        }
        if (sold <= 0) return;
        this.profile.credits += sold * price;
        this.profile.score += sold * 10;
        this.refreshOpenModal();
        this.saveNow();
      },
      onRecycleItem: (uid) => {
        const item = this.profile.cargoGrid.find((it) => it.uid === uid && it.kind === 'commodity');
        if (!item) return;
        const def = COMMODITIES[item.itemId as CommodityId];
        if (!def?.recyclableFuel) return;
        if (removeItemByUid(this.profile, uid, 1)) {
          this.profile.fuel = Math.min(this.profile.maxFuel, this.profile.fuel + def.recyclableFuel);
          audio.play('pickup', 0.4);
          this.refreshOpenModal();
          this.saveNow();
        }
      },
      onJettisonItem: (uid, qty) => {
        if (removeItemByUid(this.profile, uid, qty)) {
          this.refreshOpenModal();
          this.saveNow();
        }
      },
      onUseFuelHoldCell: () => {
        if (this.profile.fuel >= this.profile.maxFuel) {
          this.showToast('Fuel tank already full!');
          return;
        }
        const gained = consumeFuelCellFromFuelHold(this.profile, 1);
        if (gained <= 0) {
          this.showToast('Fuel Hold is empty!');
          return;
        }
        audio.play('pickup', 0.45);
        this.showToast(`Refueled +${Math.round(gained)} Fuel from Fuel Hold`);
        this.refreshOpenModal();
        this.saveNow();
      },
      onToggleAutoRefuel: () => {
        ensureFuelHold(this.profile);
        this.profile.autoRefuel = !(this.profile.autoRefuel !== false);
        this.showToast(this.profile.autoRefuel ? 'Fuel Hold Auto-Refuel: ON' : 'Fuel Hold Auto-Refuel: OFF');
        this.refreshOpenModal();
        this.saveNow();
      },
      onStoreFuelInHold: (uid) => {
        const hull = HULLS[this.profile.hullId];
        const curHold = ensureFuelHold(this.profile);
        if (curHold >= hull.fuelHoldCap) {
          this.showToast('Fuel Hold is full!');
          return;
        }
        let moved = 0;
        if (uid) {
          const item = this.profile.cargoGrid.find((it) => it.uid === uid && it.kind === 'commodity' && it.itemId === 'fuel');
          if (item && removeItemByUid(this.profile, uid, 1)) {
            this.profile.fuelHold = curHold + 1;
            moved = 1;
          }
        }
        if (moved === 0) {
          moved = moveFuelCellCargoToHold(this.profile, 1);
        }
        if (moved <= 0) {
          this.showToast('No Fuel Cells in Cargo Hold!');
          return;
        }
        audio.play('pickup', 0.4);
        this.showToast('Moved 1 Fuel Cell into Fuel Hold');
        this.refreshOpenModal();
        this.saveNow();
      },
      onUnloadFuelFromHold: () => {
        if (ensureFuelHold(this.profile) <= 0) {
          this.showToast('Fuel Hold is empty!');
          return;
        }
        const moved = moveFuelCellHoldToCargo(this.profile, 1);
        if (moved <= 0) {
          this.showToast('Not enough Cargo Grid or Mass capacity!');
          return;
        }
        this.showToast('Moved 1 Fuel Cell to Cargo Hold');
        this.refreshOpenModal();
        this.saveNow();
      },
      onCargoGridChanged: () => {
        this.onProfileChanged();
        this.refreshOpenModal();
        this.saveNow();
      },
      onAcceptContract: (contract) => {
        if (this.profile.activeContracts.length >= 4) return;
        this.profile.activeContracts.push(contract);
        this.refreshOpenModal();
        this.saveNow();
      },
      onTurnInContract: (cid) => {
        this.turnInContract(cid);
        this.refreshOpenModal();
        this.saveNow();
      },
      onHireCrew: (crewId) => {
        import('../data').then(({ CREW_ROSTER }) => {
          const member = CREW_ROSTER.find((c) => c.id === crewId);
          if (!member || this.profile.crew.includes(crewId) || this.profile.credits < member.hireCost) return;
          this.profile.credits -= member.hireCost;
          this.profile.crew.push(crewId);
          this.onProfileChanged();
          this.refreshOpenModal();
          this.saveNow();
        });
      },
      onPlanetHarvestComplete: (cid, qty, fuelCost) => {
        this.tryAutoRefuel(fuelCost);
        if (this.profile.fuel < fuelCost) return;
        this.profile.fuel -= fuelCost;
        const actual = addToCargoGrid(this.profile, 'commodity', cid, qty);
        if (actual > 0) {
          this.profile.minedCount += 1;
          this.profile.score += actual * 20;
          this.advanceContracts('mining', 1);
          audio.play('pickup', 0.45);
        } else {
          this.showToast('Cargo Hold Full (Grid or Mass Limit)!');
        }
        this.refreshOpenModal();
        this.saveNow();
      },
      onRespawnTow: () => {
        const towCost = Math.floor(this.profile.credits * 0.25);
        this.profile.credits = Math.max(0, this.profile.credits - towCost);
        this.profile.hullHp = this.stats.maxHull;
        this.profile.shieldHp = this.stats.maxShield;
        this.profile.fuel = Math.max(40, this.profile.fuel);
        const homeStation = this.currentSystem.stations[0];
        const towX = homeStation ? homeStation.x : this.currentSystem.spawnX;
        const towY = homeStation ? homeStation.y + 130 : this.currentSystem.spawnY;
        this.playerPos = { x: towX, y: towY, vx: 0, vy: 0, rot: -Math.PI / 2 };
        this.aimAngle = -Math.PI / 2;
        this.aimMode = 'auto';
        this.screenState = 'playing';
        this.overlays.clear();
        this.syncTouchControls();
        this.showToast(`Emergency Towed to ${homeStation?.name ?? this.currentSystem.name}`);
        this.saveNow();
      },
      onFreshRun: () => {
        this.launchFromTitle(true);
      },
      onSetWaypoint: (wp) => {
        this.activeWaypoint = wp;
        this.refreshOpenModal();
        this.showToast(wp ? `Waypoint Set: ${wp.name}` : 'Waypoint Cleared');
      },
      onWarpToSystem: (targetSystemId, viaGate) => {
        this.warpToSystem(targetSystemId, viaGate);
      },
      onBuildPlayerStation: (target, name, moduleId, useMaterials) => {
        this.buildPlayerStation(target, name, moduleId, useMaterials);
      },
      onUpgradePlayerStationModule: (stationId, moduleId, useMaterials) => {
        this.upgradePlayerStationModule(stationId, moduleId, useMaterials);
      },
      onCollectStationProfits: (stationId) => {
        this.collectStationProfits(stationId);
      },
      onTransferProfitsToFund: (stationId) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps || ps.pendingCredits <= 0) return;
        hydratePlayerStation(ps);
        const amt = ps.pendingCredits;
        ps.pendingCredits = 0;
        ps.operatingFund = (ps.operatingFund ?? 0) + amt;
        audio.play('pickup', 0.45);
        this.showToast(`Moved +${amt} CR profits to Operating Fund`);
        this.refreshOpenModal();
        this.saveNow();
      },
      onDepositStationFund: (stationId, amount) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps || amount <= 0 || this.profile.credits < amount) return;
        hydratePlayerStation(ps);
        this.profile.credits -= amount;
        ps.operatingFund = (ps.operatingFund ?? 0) + amount;
        audio.play('pickup', 0.4);
        this.showToast(`Deposited +${amount} CR into ${ps.name} Operating Fund`);
        this.refreshOpenModal();
        this.saveNow();
      },
      onWithdrawStationFund: (stationId, amount) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps) return;
        hydratePlayerStation(ps);
        const take = Math.min(amount, ps.operatingFund ?? 0);
        if (take <= 0) return;
        ps.operatingFund = (ps.operatingFund ?? 0) - take;
        this.profile.credits += take;
        audio.play('pickup', 0.4);
        this.showToast(`Withdrew ${take} CR from Operating Fund`);
        this.refreshOpenModal();
        this.saveNow();
      },
      onTransferStationCommodity: (stationId, commodity, qty, dir) => {
        this.transferStationCommodity(stationId, commodity, qty, dir);
      },
      onStockFuelFromHoldToStation: (stationId, qty) => {
        this.stockFuelFromHoldToStation(stationId, qty);
      },
      onTransferStationPart: (stationId, partId, dir, cargoUid, bayId) => {
        this.transferStationPart(stationId, partId, dir, cargoUid, bayId);
      },
      onSwapStationHull: (stationId, hullId) => {
        this.swapStationHull(stationId, hullId);
      },
      onSetStationCommodityOrder: (stationId, commodity, patch) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps) return;
        hydratePlayerStation(ps);
        const cur = ps.commodityOrders![commodity] ?? getDefaultCommodityOrder(commodity);
        ps.commodityOrders![commodity] = { ...cur, ...patch };
        this.refreshOpenModal();
        this.saveNow();
      },
      onSetStationPartOrder: (stationId, partId, patch) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps) return;
        hydratePlayerStation(ps);
        const cur = ps.partOrders![partId] ?? getDefaultPartOrder(partId);
        ps.partOrders![partId] = { ...cur, ...patch };
        this.refreshOpenModal();
        this.saveNow();
      },
      onSetStationHullOrder: (stationId, hullId, patch) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps) return;
        hydratePlayerStation(ps);
        const cur = ps.hullOrders![hullId] ?? getDefaultHullOrder(hullId);
        ps.hullOrders![hullId] = { ...cur, ...patch };
        this.refreshOpenModal();
        this.saveNow();
      },
      onQueueFoundryRecipe: (stationId, recipeId, repeat, pullFromShip) => {
        this.queueFoundryRecipe(stationId, recipeId, repeat, pullFromShip);
      },
      onCancelFoundryJob: (stationId, jobId) => {
        this.cancelFoundryJob(stationId, jobId);
      },
      onToggleFoundryJobRepeat: (stationId, jobId) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps) return;
        const job = ps.productionQueue?.find((j) => j.id === jobId);
        if (!job) return;
        job.repeat = !job.repeat;
        this.refreshOpenModal();
        this.saveNow();
      },
      onStockAllOresToStation: (stationId) => {
        this.stockAllOresToStation(stationId);
      },
      onRefuelFromStationStock: (stationId) => {
        this.refuelFromStationStock(stationId);
      },
      onCollectStationResources: (stationId, commodity) => {
        this.collectStationResources(stationId, commodity);
      },
      onRenamePlayerStation: (stationId, newName) => {
        const ps = this.profile.playerStations.find((s) => s.id === stationId);
        if (!ps) return;
        ps.name = newName;
        const rt = this.playerStations.find((r) => r.def.id === stationId);
        if (rt) this.refreshPlayerStationVisuals(rt);
        this.refreshOpenModal();
        this.saveNow();
      },
      onDispatchDefenseSweep: (stationId) => {
        this.dispatchDefenseSweep(stationId);
      },
    });

    this.touchControls = new TouchControls({
      onTouchDetected: () => {
        this.syncTouchControls();
        this.layoutHud();
      },
      onMap: () => this.openMap(),
      onGear: () => this.openLoadout(),
      onDrones: () => this.toggleDrones(),
      onDampener: () => this.toggleDampener(),
      onMute: () => {
        this.profile.muted = audio.toggleMute();
        this.showToast(this.profile.muted ? 'Audio Muted' : 'Audio Unmuted');
      },
      onInteract: () => this.tryDockOrLand(),
      onOrbit: () => this.toggleOrbit(),
      onCloak: () => this.activateCloak(),
      onHyperdrive: () => this.activateHyperdrive(),
    });

    this.overlays.showTitle(false);
    this.syncTouchControls();
    this.layoutHud();

    window.addEventListener('resize', this.resizeHandler);
    this.scale.on('resize', this.resizeHandler);
    this.autoSaveUnsub = platform.registerAutoSave(() => ({
      [SAVE_KEY]: {
        profile: this.profile,
        pos: { x: Math.round(this.playerPos.x), y: Math.round(this.playerPos.y) },
      },
    }));

    this.events.once('shutdown', () => {
      window.removeEventListener('resize', this.resizeHandler);
      if (this.windowPointerMoveHandler) window.removeEventListener('pointermove', this.windowPointerMoveHandler);
      if (this.windowMouseMoveHandler) window.removeEventListener('mousemove', this.windowMouseMoveHandler);
      if (this.windowPointerDownHandler) window.removeEventListener('pointerdown', this.windowPointerDownHandler);
      this.scale.off('resize', this.resizeHandler);
      this.autoSaveUnsub();
      this.overlays.clear();
      this.touchControls?.destroy();
      audio.setMiningHum(false);
    });

    // Hydrate saved run asynchronously without blocking boot
    platform.loadJson<{ profile?: PlayerProfile; pos?: { x: number; y: number } } | null>(SAVE_KEY, null).then((saved) => {
      if (saved && saved.profile && this.screenState === 'title') {
        this.hasExistingSave = true;
        this.overlays.showTitle(true);
      }
    });

    this.registerWindowHandle();
  }

  private clearSystemObjects(): void {
    this.beltRuntimes = [];
    this.beltRingGfx?.clear();
    this.droneBeamGfx?.clear();
    this.playerDroneBeamGfx?.clear();
    this.tractorBeamGfx?.clear();
    this.dockPortGfx?.clear();

    this.starSprite?.destroy();
    this.starCorona?.destroy();
    this.starLabel?.destroy();
    this.starSprite = null;
    this.starCorona = null;
    this.starLabel = null;

    this.warpGateSprite?.destroy();
    this.warpGateRing?.destroy();
    this.warpGateLabel?.destroy();
    this.warpGateSprite = null;
    this.warpGateRing = null;
    this.warpGateLabel = null;

    for (const p of this.planets) {
      p.sprite.destroy();
      p.orbitRing.destroy();
      p.label.destroy();
    }
    this.planets = [];

    for (const s of this.stations) {
      s.sprite.destroy();
      s.beacon.destroy();
      s.label.destroy();
    }
    this.stations = [];

    for (const ps of this.playerStations) {
      ps.container.destroy();
      ps.beacon.destroy();
      ps.label.destroy();
    }
    this.playerStations = [];

    for (const d of this.miningDrones) {
      d.sprite.destroy();
    }
    this.miningDrones = [];

    for (const d of this.playerDrones) {
      d.sprite.destroy();
    }
    this.playerDrones = [];

    for (const a of this.asteroids) {
      a.sprite.destroy();
    }
    this.asteroids = [];

    for (const c of this.crates) {
      c.sprite.destroy();
    }
    this.crates = [];

    for (const b of this.bullets) {
      b.sprite.destroy();
    }
    this.bullets = [];

    for (const ai of this.aiShips) {
      ai.sprite.destroy();
      ai.hpBarBg.destroy();
      ai.hpBarFill.destroy();
      ai.bountyRing?.destroy();
      ai.bountyLabel?.destroy();
    }
    this.aiShips = [];

    for (const bc of this.beacons) {
      bc.ring.destroy();
      bc.label.destroy();
    }
    this.beacons = [];

    for (const sp of this.sparks) {
      sp.rect.destroy();
    }
    this.sparks = [];

    this.orbitingPlanetId = null;
    this.orbitingTier = null;
    this.orbitCycleCount = 0;
    this.nearbyStation = null;
    this.nearbyPlayerStation = null;
    this.nearbyPlanet = null;
    this.nearbyOrbitTier = null;
    this.nearbyWarpGate = false;
  }

  private drawPlanetOrbitRings(
    pl: PlanetRuntime,
    highlightTier: OrbitTierId | null,
    isOrbitingThis: boolean
  ): void {
    const key = `${highlightTier ?? 'none'}_${isOrbitingThis ? 1 : 0}_${this.playerStations.length}`;
    if (pl.lastHighlightKey === key) return;
    pl.lastHighlightKey = key;

    const g = pl.orbitRing;
    g.clear();
    const tiers = getPlanetOrbitTiers(pl.def);
    const tierColors: Record<OrbitTierId, number> = {
      low: 0x38bdf8,
      mid: 0x2dd4bf,
      high: 0x818cf8,
    };

    for (const t of tiers) {
      const isHi = t.tier === highlightTier;
      const occ = getOrbitSlotOccupant(
        this.currentSystem,
        this.profile.playerStations,
        pl.def.id,
        t.tier
      );
      const col = occ?.kind === 'player' ? 0x4ade80 : isHi ? 0xfbbf24 : tierColors[t.tier];
      const alpha = isHi ? (isOrbitingThis ? 0.72 : 0.48) : 0.22;
      const width = isHi ? (isOrbitingThis ? 3 : 2.2) : 1.5;

      g.lineStyle(width, col, alpha);
      g.strokeCircle(pl.def.x, pl.def.y, t.radius);
    }
  }

  private spawnPlayerStationRuntime(ps: PlayerStationDef): PlayerStationRuntime | null {
    hydratePlayerStation(ps);
    const parent = ps.isDeepSpace ? undefined : this.planets.find((p) => p.def.id === ps.planetId);
    let sx = ps.x ?? this.currentSystem.spawnX;
    let sy = ps.y ?? this.currentSystem.spawnY;
    if (ps.isDeepSpace) {
      const starX = this.currentSystem.starX;
      const starY = this.currentSystem.starY;
      if (typeof ps.orbitRadius !== 'number' || ps.orbitRadius <= 0) {
        const dx = sx - starX;
        const dy = sy - starY;
        ps.orbitRadius = Math.max(this.currentSystem.starRadius + 220, Math.hypot(dx, dy));
        ps.orbitAngle = Math.atan2(dy, dx);
      }
      if (!ps.orbitSpeed || ps.orbitSpeed <= 0) {
        ps.orbitSpeed = 14 / Math.max(400, ps.orbitRadius);
      }
      sx = starX + Math.cos(ps.orbitAngle) * ps.orbitRadius;
      sy = starY + Math.sin(ps.orbitAngle) * ps.orbitRadius;
      ps.x = sx;
      ps.y = sy;
    } else {
      if (!parent) return null;
      const r = getOrbitTierRadius(parent.def, ps.orbitTier);
      sx = parent.def.x + Math.cos(ps.orbitAngle) * r;
      sy = parent.def.y + Math.sin(ps.orbitAngle) * r;
    }

    const container = this.add.container(sx, sy).setDepth(5);
    const sprite = this.add.image(0, 0, 'station_player').setScale(0.24);
    const moduleGfx = this.add.graphics();
    container.add([sprite, moduleGfx]);

    const beacon = this.add
      .circle(sx, sy, 130, 0x4ade80, 0.08)
      .setStrokeStyle(2, 0x4ade80, 0.55)
      .setDepth(4);
    const label = this.add
      .text(sx, sy + 86, `${ps.name.toUpperCase()} [BASE]`, {
        fontFamily: 'Silkscreen',
        fontSize: '12px',
        color: '#86efac',
        stroke: '#040711',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(6);

    const rt: PlayerStationRuntime = {
      def: ps,
      x: sx,
      y: sy,
      angle: ps.orbitAngle,
      container,
      sprite,
      moduleGfx,
      beacon,
      label,
      turretCooldown: 0.5,
      incomeTimer: 0,
      passiveMineTimer: 0,
      freighterTimer: 8,
    };
    this.refreshPlayerStationVisuals(rt);
    this.playerStations.push(rt);
    if (parent) parent.lastHighlightKey = '';
    if ((ps.modules.mining ?? 0) > 0) {
      this.ensureDeepSpaceAsteroidsNearStation(rt);
    }
    return rt;
  }

  private ensureDeepSpaceAsteroidsNearStation(rt: PlayerStationRuntime): void {
    const hasNearby = this.asteroids.some(
      (a) => Phaser.Math.Distance.Between(rt.x, rt.y, a.sprite.x, a.sprite.y) < 1600
    );
    if (hasNearby) return;
    const count = 4;
    const starX = this.currentSystem.starX;
    const starY = this.currentSystem.starY;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const rad = 540 + Math.random() * 520;
      const ax = rt.x + Math.cos(ang) * rad;
      const ay = rt.y + Math.sin(ang) * rad;
      const richness: AsteroidRuntime['richness'] = i === 0 ? 'crystal' : i === 1 ? 'gold' : 'iron';
      const frame = richness === 'iron' ? 0 : richness === 'gold' ? 1 : 2;
      const sprite = this.add
        .sprite(ax, ay, 'asteroids_sheet', frame)
        .setScale(0.24 + Math.random() * 0.08)
        .setDepth(8);
      const dx = ax - starX;
      const dy = ay - starY;
      const orbitRadius = Math.max(this.currentSystem.starRadius + 240, Math.hypot(dx, dy));
      const orbitAngle = Math.atan2(dy, dx);
      const orbitSpeed = rt.def.isDeepSpace
        ? rt.def.orbitSpeed || 14 / Math.max(400, orbitRadius)
        : 12 / Math.max(400, orbitRadius);
      this.asteroids.push({
        sprite,
        hp: 50,
        maxHp: 50,
        richness,
        beltIdx: -1,
        rotSpeed: (Math.random() - 0.5) * 0.6,
        orbitRadius,
        orbitAngle,
        orbitSpeed,
      });
    }
  }

  private refreshPlayerStationVisuals(rt: PlayerStationRuntime): void {
    const g = rt.moduleGfx;
    g.clear();
    const mods = rt.def.modules;
    if ((mods.trade ?? 0) > 0) {
      g.fillStyle(0x2dd4bf, 0.9);
      g.fillRect(-14, -68, 28, 10);
      g.fillRect(-14, 58, 28, 10);
      g.lineStyle(2, 0x5eead4, 0.85);
      g.strokeCircle(0, -63, 7);
      g.strokeCircle(0, 63, 7);
    }
    if ((mods.mining ?? 0) > 0) {
      g.fillStyle(0xfbbf24, 0.95);
      g.fillRect(-70, -14, 14, 28);
      g.fillRect(56, -14, 14, 28);
      g.lineStyle(2, 0xfde68a, 0.8);
      g.strokeRect(-70, -14, 14, 28);
      g.strokeRect(56, -14, 14, 28);
    }
    if ((mods.foundry ?? 0) > 0) {
      g.lineStyle(2.5, 0xfb923c, 0.9);
      g.strokeCircle(0, 0, 32);
      g.fillStyle(0xfb923c, 0.95);
      g.fillRect(-26, -54, 14, 10);
      g.fillRect(12, 44, 14, 10);
    }
    if ((mods.military ?? 0) > 0) {
      g.lineStyle(2, 0xf43f5e, 0.85);
      g.strokeCircle(0, 0, 56);
      g.fillStyle(0xf43f5e, 0.95);
      g.fillCircle(-38, -38, 6);
      g.fillCircle(38, -38, 6);
      g.fillCircle(-38, 38, 6);
      g.fillCircle(38, 38, 6);
    }
    if ((mods.shipyard ?? 0) > 0) {
      g.lineStyle(2, 0x38bdf8, 0.85);
      g.strokeRect(-48, -48, 96, 96);
      g.fillStyle(0x38bdf8, 0.9);
      g.fillRect(-52, -6, 10, 12);
      g.fillRect(42, -6, 10, 12);
    }

    const tags = (Object.keys(mods) as StationModuleId[])
      .filter((m) => (mods[m] ?? 0) > 0)
      .map((m) => `${STATION_MODULES[m].shortName}${mods[m]}`)
      .join('/');
    const prefix = rt.def.isDeepSpace ? 'DEEP ' : '';
    rt.label.setText(`${rt.def.name.toUpperCase()} [${prefix}${tags || 'BASE'}]`);
  }

  private loadSystem(systemId: StarSystemId, spawnMode: 'default' | 'gate'): void {
    this.clearSystemObjects();
    const sys = getStarSystem(systemId);
    this.currentSystem = sys;
    this.profile.currentSystemId = sys.id;

    const sysSize = getSystemWorldSize(sys);
    this.cameras.main.setBounds(0, 0, sysSize, sysSize);

    // Tint nebula backdrop subtly to match system star palette
    this.bgNebula.setTint(sys.nebulaTint);

    // Optional Main Asteroid Belt ring visual (e.g. Sol between Mars & Jupiter)
    this.beltRingGfx.clear();
    if (sys.asteroidBeltRingRadius) {
      this.beltRingGfx.lineStyle(22, 0x64748b, 0.08);
      this.beltRingGfx.strokeCircle(sys.starX, sys.starY, sys.asteroidBeltRingRadius);
      this.beltRingGfx.lineStyle(2, 0x94a3b8, 0.16);
      this.beltRingGfx.strokeCircle(sys.starX, sys.starY, sys.asteroidBeltRingRadius - 120);
      this.beltRingGfx.strokeCircle(sys.starX, sys.starY, sys.asteroidBeltRingRadius + 120);
    }

    // Central Star
    this.starCorona = this.add.circle(sys.starX, sys.starY, sys.starRadius * 1.48, sys.starColor, 0.16).setDepth(1);
    this.starSprite = this.add
      .image(sys.starX, sys.starY, 'star_core')
      .setScale((sys.starRadius * 2.1) / 337)
      .setTint(sys.starColor)
      .setDepth(2);
    this.starLabel = this.add
      .text(sys.starX, sys.starY + sys.starRadius + 24, `${sys.name.toUpperCase()}  •  ${sys.spectralClass.split(' ')[0]}`, {
        fontFamily: 'Silkscreen',
        fontSize: '13px',
        color: sys.starHex,
        stroke: '#040711',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(4);

    // Warp Gate
    const g = sys.warpGate;
    this.warpGateRing = this.add
      .circle(g.x, g.y, 145, 0xc084fc, 0.09)
      .setStrokeStyle(2, 0xe879f9, 0.65)
      .setDepth(4);
    this.warpGateSprite = this.add.image(g.x, g.y, 'warp_gate').setScale(0.45).setDepth(5);
    this.warpGateLabel = this.add
      .text(g.x, g.y + 92, `${g.name.toUpperCase()} [WARP GATE]`, {
        fontFamily: 'Silkscreen',
        fontSize: '12px',
        color: '#f0abfc',
        stroke: '#040711',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(6);

    // Massive planets with 3 distinct orbital tiers
    for (const pDef of sys.planets) {
      const orbitRing = this.add.graphics().setDepth(2);
      const sprite = this.add.image(pDef.x, pDef.y, pDef.spriteKey).setScale(pDef.displayScale).setDepth(3);
      const label = this.add
        .text(pDef.x, pDef.y + pDef.radiusPx + 8, `${pDef.name.toUpperCase()}  •  ${pDef.cityName.toUpperCase()}`, {
          fontFamily: 'Silkscreen',
          fontSize: '13px',
          color: '#7dd3fc',
          stroke: '#040711',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(3);

      const pl: PlanetRuntime = { def: pDef, sprite, orbitRing, label, lastHighlightKey: '' };
      this.planets.push(pl);
      this.drawPlanetOrbitRings(pl, null, false);
    }

    // Orbital stations & dockable moons
    for (const sDef of sys.stations) {
      const sprite = this.add.image(sDef.x, sDef.y, sDef.spriteKey).setScale(sDef.spriteScale).setDepth(5);
      const beacon = this.add
        .circle(sDef.x, sDef.y, sDef.kind === 'moon' ? 105 : 120, sDef.kind === 'moon' ? 0xfbbf24 : 0x2dd4bf, 0.08)
        .setStrokeStyle(2, sDef.kind === 'moon' ? 0xfbbf24 : 0x2dd4bf, 0.45)
        .setDepth(4);
      const tagText = sDef.kind === 'moon' ? `${sDef.name.toUpperCase()} [MOON]` : sDef.name.toUpperCase();
      const label = this.add
        .text(sDef.x, sDef.y + 84, tagText, {
          fontFamily: 'Silkscreen',
          fontSize: '12px',
          color: sDef.kind === 'moon' ? '#fde68a' : '#5eead4',
          stroke: '#040711',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(6);

      this.stations.push({
        def: sDef,
        x: sDef.x,
        y: sDef.y,
        angle: sDef.orbitAngle ?? 0,
        sprite,
        beacon,
        label,
      });
    }

    // Asteroid belts (orbiting central star)
    this.beltRuntimes = sys.asteroidBelts.map((belt) => {
      const dx = belt.x - sys.starX;
      const dy = belt.y - sys.starY;
      const orbitRadius = Math.max(sys.starRadius + 240, Math.hypot(dx, dy));
      const orbitAngle = Math.atan2(dy, dx);
      const orbitSpeed = 12 / Math.max(400, orbitRadius);
      return {
        def: belt,
        x: belt.x,
        y: belt.y,
        orbitRadius,
        orbitAngle,
        orbitSpeed,
      };
    });
    sys.asteroidBelts.forEach((belt, beltIdx) => {
      for (let i = 0; i < belt.count; i++) {
        this.spawnAsteroidInBelt(beltIdx);
      }
    });

    // Player-built modular stations in this system
    for (const ps of this.profile.playerStations ?? []) {
      if (ps.systemId === sys.id) {
        this.spawnPlayerStationRuntime(ps);
      }
    }

    // Position player
    if (spawnMode === 'gate') {
      this.playerPos = { x: g.x - 230, y: g.y, vx: 0, vy: 0, rot: Math.PI };
      this.aimAngle = Math.PI;
    } else {
      this.playerPos = { x: sys.spawnX, y: sys.spawnY, vx: 0, vy: 0, rot: -Math.PI / 2 };
      this.aimAngle = -Math.PI / 2;
    }
    this.playerBody.setPosition(this.playerPos.x, this.playerPos.y);
    this.playerBody.setRotation(this.playerPos.rot);
    this.cameras.main.centerOn(this.playerPos.x, this.playerPos.y);

    // Populate bustling shipping lanes, patrols, pirates, & bounty targets
    sys.stations.slice(0, 4).forEach((st, idx) => {
      this.spawnAiShip('freighter', st.x - 190 + idx * 45, st.y - 90);
      if (idx < 2) {
        this.spawnAiShip('patrol', st.x + 170, st.y + 150);
      }
    });
    sys.asteroidBelts.forEach((belt, idx) => {
      this.spawnAiShip('pirate', belt.x + 120, belt.y + 130);
      if (idx === 0 || idx === 2) {
        this.spawnBountyTarget(belt.x - 150, belt.y - 120);
      }
    });
    this.spawnAiShip('pirate', g.x - 520, g.y + 380);
  }

  public warpToSystem(targetSystemId: StarSystemId, viaGate: boolean): void {
    if (targetSystemId === this.currentSystem.id) return;
    const isLinked = this.currentSystem.warpGate.linkedSystems.includes(targetSystemId);

    if (viaGate) {
      if (!this.nearbyWarpGate || !isLinked) {
        this.showToast('Fly to Warp Gate to use this hyperlane!');
        return;
      }
    } else {
      if (!this.stats.hasWarpDrive) {
        this.showToast('Equip an Interstellar Warp Drive or use a Warp Gate!');
        return;
      }
      this.tryAutoRefuel(WARP_DRIVE_FUEL_COST);
      if (this.profile.fuel < WARP_DRIVE_FUEL_COST) {
        this.showToast(`Need ${WARP_DRIVE_FUEL_COST} Fuel to engage Warp Drive!`);
        return;
      }
      this.profile.fuel -= WARP_DRIVE_FUEL_COST;
    }

    if (this.activeWaypoint && this.activeWaypoint.systemId !== targetSystemId) {
      this.activeWaypoint = null;
    }

    this.screenState = 'playing';
    this.dockedStationId = null;
    this.dockedPlayerStationId = null;
    this.landedPlanetId = null;
    this.buildTarget = null;
    this.overlays.clear();
    this.syncTouchControls();

    this.loadSystem(targetSystemId, 'gate');
    this.warpEffectTimer = 0.75;
    this.cameras.main.flash(360, 140, 220, 255);
    audio.play('boost', 0.6);
    audio.play('dock', 0.35);

    this.showToast(`Arrived in ${this.currentSystem.name} (${this.currentSystem.spectralClass})`);
    this.saveNow();
  }

  private async launchFromTitle(fresh: boolean): Promise<void> {
    audio.unlockAndStartBgm();
    audio.play('dock', 0.4);
    if (fresh) {
      this.profile = createInitialProfile();
      this.activeWaypoint = null;
      await platform.deleteJson(SAVE_KEY);
      this.loadSystem('sol', 'default');
    } else if (this.hasExistingSave) {
      const saved = await platform.loadJson<{ profile?: PlayerProfile; pos?: { x: number; y: number } } | null>(
        SAVE_KEY,
        null
      );
      if (saved?.profile) {
        const base = createInitialProfile();
        this.profile = { ...base, ...saved.profile };
        if (!Array.isArray(saved.profile.cargoGrid)) {
          (this.profile as unknown as { cargoGrid?: unknown }).cargoGrid = undefined;
        }
        if (!Array.isArray(this.profile.playerStations)) {
          this.profile.playerStations = [];
        } else {
          this.profile.playerStations.forEach((ps) => hydratePlayerStation(ps));
        }
        hydrateProfileCargo(this.profile);
        const sysId = this.profile.currentSystemId ?? 'sol';
        const sysSize = getSystemWorldSize(getStarSystem(sysId));
        this.loadSystem(sysId, 'default');
        if (saved.pos && Number.isFinite(saved.pos.x) && Number.isFinite(saved.pos.y)) {
          this.playerPos.x = Phaser.Math.Clamp(saved.pos.x, 120, sysSize - 120);
          this.playerPos.y = Phaser.Math.Clamp(saved.pos.y, 120, sysSize - 120);
          this.playerBody.setPosition(this.playerPos.x, this.playerPos.y);
          this.cameras.main.centerOn(this.playerPos.x, this.playerPos.y);
        }
      }
    }
    this.onProfileChanged();
    this.screenState = 'playing';
    this.overlays.clear();
    this.syncTouchControls();
    this.showToast(
      this.touchControls?.isVisible()
        ? `${this.currentSystem.name}: L-Stick Move • R-Stick Aim & Fire`
        : `${this.currentSystem.name}: [N] Map • [O] Orbit • [B] Build`
    );
  }

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: this.screenState,
        currentSystem: this.currentSystem.id,
        score: this.profile.score,
        credits: this.profile.credits,
        hullHp: this.profile.hullHp,
        maxHull: this.stats.maxHull,
        shieldHp: this.profile.shieldHp,
        fuel: this.profile.fuel,
        fuelHold: ensureFuelHold(this.profile),
        fuelHoldCap: this.stats.fuelHoldCap,
        autoRefuel: this.profile.autoRefuel !== false,
        dampenerActive: this.profile.dampenerActive,
        dampenerEquipped: this.stats.hasDampener,
        warpDriveEquipped: this.stats.hasWarpDrive,
        tractorRange: this.stats.tractorRange,
        dronesEquipped: this.stats.equippedDrones.length,
        dronesDeployed: this.dronesDeployed,
        nearbyWarpGate: this.nearbyWarpGate ? this.currentSystem.warpGate.id : null,
        activeWaypoint: this.activeWaypoint?.id ?? null,
        orbitingPlanet: this.orbitingPlanetId,
        orbitTier: this.orbitingTier,
        dockedStation: this.dockedStationId ?? this.dockedPlayerStationId,
        landedPlanet: this.landedPlanetId,
        playerStationsCount: this.profile.playerStations.length,
        player: {
          x: this.playerPos.x,
          y: this.playerPos.y,
          vx: this.playerPos.vx,
          vy: this.playerPos.vy,
          rotation: this.playerPos.rot,
          hullId: this.profile.hullId,
          aimAngle: this.aimAngle,
          aimMode: this.aimMode,
        },
        cargoUsed: getCargoGridCellsUsed(this.profile.cargoGrid ?? []),
        cargoCap: this.stats.cargoCap,
        cargoMass: getCargoMass(this.profile.cargoGrid ?? []),
        cargoMaxMass: this.stats.maxMass,
        cargoCols: this.stats.cargoCols,
        cargoRows: this.stats.cargoRows,
        activeContracts: this.profile.activeContracts.length,
        nearbyStation: this.nearbyStation?.def.id ?? this.nearbyPlayerStation?.def.id ?? null,
        nearbyPlanet: this.nearbyPlanet?.def.id ?? null,
        inDeepSpace: this.screenState === 'playing' && !this.nearbyPlanet && !this.orbitingPlanetId,
        enemiesCount: this.aiShips.filter((a) => a.role === 'pirate').length,
        asteroidsCount: this.asteroids.length,
        touchControlsVisible: this.touchControls?.isVisible() ?? false,
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(1 / 60);
        }
        this.syncWindowState();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      toggleDampener: () => this.toggleDampener(),
      toggleDrones: () => this.toggleDrones(),
      toggleOrbit: () => this.toggleOrbit(),
      buildStation: () => this.tryBuildStation(),
      openLoadout: () => this.openLoadout(),
      openMap: (tab) => this.openMap(tab),
    };
  }

  private syncWindowState(): void {
    if (!window.game) return;
    const s = window.game.state;
    s.screen = this.screenState;
    s.currentSystem = this.currentSystem.id;
    s.score = this.profile.score;
    s.credits = this.profile.credits;
    s.hullHp = Math.round(this.profile.hullHp);
    s.maxHull = this.stats.maxHull;
    s.shieldHp = Math.round(this.profile.shieldHp);
    s.fuel = Math.round(this.profile.fuel);
    s.fuelHold = ensureFuelHold(this.profile);
    s.fuelHoldCap = this.stats.fuelHoldCap;
    s.autoRefuel = this.profile.autoRefuel !== false;
    s.dampenerActive = this.profile.dampenerActive;
    s.dampenerEquipped = this.stats.hasDampener;
    s.warpDriveEquipped = this.stats.hasWarpDrive;
    s.tractorRange = this.stats.tractorRange;
    s.dronesEquipped = this.stats.equippedDrones.length;
    s.dronesDeployed = this.dronesDeployed;
    s.nearbyWarpGate = this.nearbyWarpGate ? this.currentSystem.warpGate.id : null;
    s.activeWaypoint = this.activeWaypoint?.id ?? null;
    s.orbitingPlanet = this.orbitingPlanetId;
    s.orbitTier = this.orbitingTier;
    s.dockedStation = this.dockedStationId ?? this.dockedPlayerStationId;
    s.landedPlanet = this.landedPlanetId;
    s.playerStationsCount = this.profile.playerStations.length;
    s.player.x = Math.round(this.playerPos.x);
    s.player.y = Math.round(this.playerPos.y);
    s.player.vx = Math.round(this.playerPos.vx);
    s.player.vy = Math.round(this.playerPos.vy);
    s.player.rotation = Number(this.playerPos.rot.toFixed(3));
    s.player.hullId = this.profile.hullId;
    s.player.aimAngle = Number(this.aimAngle.toFixed(3));
    s.player.aimMode = this.aimMode;
    s.cargoUsed = getCargoGridCellsUsed(this.profile.cargoGrid ?? []);
    s.cargoCap = this.stats.cargoCap;
    s.cargoMass = getCargoMass(this.profile.cargoGrid ?? []);
    s.cargoMaxMass = this.stats.maxMass;
    s.cargoCols = this.stats.cargoCols;
    s.cargoRows = this.stats.cargoRows;
    s.activeContracts = this.profile.activeContracts.length;
    s.nearbyStation = this.nearbyStation?.def.id ?? this.nearbyPlayerStation?.def.id ?? null;
    s.nearbyPlanet = this.nearbyPlanet?.def.id ?? null;
    s.inDeepSpace = this.screenState === 'playing' && !this.nearbyPlanet && !this.orbitingPlanetId;
    s.enemiesCount = this.aiShips.filter((a) => a.role === 'pirate').length;
    s.asteroidsCount = this.asteroids.length;
    s.touchControlsVisible = this.touchControls?.isVisible() ?? false;
  }

  public update(_time: number, delta: number): void {
    if (this.paused) return;
    const dt = Math.min(0.05, delta / 1000);
    this.stepSimulation(dt);
    this.syncWindowState();
  }

  private stepSimulation(dt: number): void {
    this.simAccum += dt;
    if (this.cargoFullToastCooldown > 0) this.cargoFullToastCooldown -= dt;
    this.radarSweepAngle = (this.radarSweepAngle + 1.8 * dt) % (Math.PI * 2);

    // Animate central star & warp gate
    if (this.starSprite) {
      this.starSprite.rotation += 0.02 * dt;
    }
    if (this.starCorona) {
      this.starCorona.setScale(1 + Math.sin(this.simAccum * 2.1) * 0.04);
    }
    if (this.warpGateSprite) {
      this.warpGateSprite.rotation += 0.28 * dt;
    }
    if (this.warpGateRing) {
      this.warpGateRing.setAlpha(0.35 + Math.sin(this.simAccum * 3.8) * 0.18);
    }

    // Rotate planets & orbit moons/stations around massive planets
    for (const p of this.planets) {
      p.sprite.rotation += 0.015 * dt;
    }
    for (const st of this.stations) {
      if (st.def.orbitPlanetId && st.def.orbitDistance) {
        const parent = this.planets.find((p) => p.def.id === st.def.orbitPlanetId);
        if (parent) {
          st.angle += (st.def.orbitSpeed ?? 0.015) * dt;
          st.x = parent.def.x + Math.cos(st.angle) * st.def.orbitDistance;
          st.y = parent.def.y + Math.sin(st.angle) * st.def.orbitDistance;
          st.sprite.setPosition(st.x, st.y);
          st.beacon.setPosition(st.x, st.y);
          st.label.setPosition(st.x, st.y + 84);
        }
      }
      if (st.def.kind === 'station') {
        st.sprite.rotation += 0.06 * dt;
      }
      const pulse = 0.35 + Math.sin(this.simAccum * 3.5) * 0.15;
      st.beacon.setAlpha(pulse);
    }

    // Update player-built modular stations & mining drones
    this.updatePlayerStations(dt);
    this.updateMiningDrones(dt);

    // Orbit asteroid belts & asteroids around central star
    const starX = this.currentSystem.starX;
    const starY = this.currentSystem.starY;
    for (const br of this.beltRuntimes) {
      br.orbitAngle = (br.orbitAngle + br.orbitSpeed * dt) % (Math.PI * 2);
      br.x = starX + Math.cos(br.orbitAngle) * br.orbitRadius;
      br.y = starY + Math.sin(br.orbitAngle) * br.orbitRadius;
    }
    for (const ast of this.asteroids) {
      ast.orbitAngle = (ast.orbitAngle + ast.orbitSpeed * dt) % (Math.PI * 2);
      ast.sprite.setPosition(
        starX + Math.cos(ast.orbitAngle) * ast.orbitRadius,
        starY + Math.sin(ast.orbitAngle) * ast.orbitRadius
      );
      ast.sprite.rotation += ast.rotSpeed * dt;
    }

    // Update particles
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.rect.x += sp.vx * dt;
      sp.rect.y += sp.vy * dt;
      sp.rect.setAlpha(Math.max(0, sp.life / sp.maxLife));
      if (sp.life <= 0) {
        sp.rect.destroy();
        this.sparks.splice(i, 1);
      }
    }

    // 16-bit Warp Streak Overlay
    this.warpFlashGfx.clear();
    if (this.warpEffectTimer > 0) {
      this.warpEffectTimer = Math.max(0, this.warpEffectTimer - dt);
      const t = this.warpEffectTimer / 0.75;
      const w = this.scale.width;
      const h = this.scale.height;
      const cx = w / 2;
      const cy = h / 2;
      this.warpFlashGfx.lineStyle(2, 0x5eead4, t * 0.85);
      for (let i = 0; i < 28; i++) {
        const ang = (i / 28) * Math.PI * 2 + t * 0.6;
        const r1 = 60 + (1 - t) * 180;
        const r2 = r1 + 90 + t * 180;
        this.warpFlashGfx.lineBetween(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1, cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
      }
    }

    if (this.hudToastTimer > 0) {
      this.hudToastTimer -= dt;
      if (this.hudToastTimer <= 0) {
        this.hudToastText.setVisible(false);
      }
    }

    // Update AI & traffic even on title screen so the live world feels bustling!
    this.updateAiShips(dt);

    // Update physical docking / landing / takeoff animation & lock
    this.updateDockAndLandingSequence(dt);
    this.drawNearbyDockPorts();

    if (this.screenState !== 'playing') {
      audio.setMiningHum(false);
      this.aimLineGfx.clear();
      this.aimReticleGfx.clear();
      this.miningBeamGfx.clear();
      this.tractorBeamGfx.clear();
      this.playerDroneBeamGfx.clear();
      this.waypointWorldGfx.clear();
      // Gentle drift of parallax on title
      this.bgStars.tilePositionX = this.cameras.main.scrollX * 0.25 + this.simAccum * 10;
      this.bgStars.tilePositionY = this.cameras.main.scrollY * 0.25;
      this.bgNebula.tilePositionX = this.cameras.main.scrollX * 0.4 + this.simAccum * 16;
      this.bgNebula.tilePositionY = this.cameras.main.scrollY * 0.4;
      this.updateHud();
      return;
    }

    // Auto-refuel from Fuel Hold when fuel drops to low threshold (<= 25)
    this.tryAutoRefuel();

    // Player cooldowns & shield regen
    if (this.fireTimer > 0) this.fireTimer -= dt * 1000;
    if (this.cloakTimer > 0) {
      this.cloakTimer -= dt;
      if (this.cloakTimer <= 0) {
        this.playerBody.setAlpha(1);
        this.showToast('Stealth Cloak Disengaged');
      }
    }
    if (this.cloakCooldown > 0) this.cloakCooldown -= dt;
    if (this.hyperCooldown > 0) this.hyperCooldown -= dt;
    if (this.hurtInvuln > 0) this.hurtInvuln -= dt;
    if (this.playerFlashTimer > 0) {
      this.playerFlashTimer -= dt;
      if (this.playerFlashTimer <= 0) {
        this.playerSprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }
    if (this.shieldFlashTimer > 0) this.shieldFlashTimer -= dt;

    if (this.profile.shieldHp < this.stats.maxShield && this.hurtInvuln <= 0) {
      this.profile.shieldHp = Math.min(
        this.stats.maxShield,
        this.profile.shieldHp + this.stats.shieldRegen * dt
      );
    }

    // Movement & dual-stick input (paused while docking/landing/taking off)
    if (this.dockPhase === 'idle') {
      this.handlePlayerControls(dt);
    } else {
      this.aimLineGfx.clear();
      this.aimReticleGfx.clear();
      this.miningBeamGfx.clear();
    }
    this.updatePlayerDrones(dt);
    this.updateBullets(dt);
    this.updateCrates(dt);
    this.updateBeacons(dt);

    // Check nearby NPC stations, player stations, warp gate, & massive planets + nearest orbit tier
    this.nearbyStation = null;
    let bestStDist = 175;
    for (const st of this.stations) {
      const d = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, st.x, st.y);
      if (d < bestStDist) {
        bestStDist = d;
        this.nearbyStation = st;
      }
    }

    this.nearbyPlayerStation = null;
    let bestPsDist = 185;
    for (const ps of this.playerStations) {
      const d = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, ps.x, ps.y);
      if (d < bestPsDist) {
        bestPsDist = d;
        this.nearbyPlayerStation = ps;
      }
    }

    const gateDist = Phaser.Math.Distance.Between(
      this.playerPos.x,
      this.playerPos.y,
      this.currentSystem.warpGate.x,
      this.currentSystem.warpGate.y
    );
    this.nearbyWarpGate = gateDist < 220;

    this.nearbyPlanet = null;
    this.nearbyOrbitTier = null;
    let bestPlDist = 99999;
    for (const pl of this.planets) {
      const tiers = getPlanetOrbitTiers(pl.def);
      const outerR = tiers[tiers.length - 1].radius + 145;
      const d = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, pl.def.x, pl.def.y);
      if (d < outerR && d < bestPlDist) {
        bestPlDist = d;
        this.nearbyPlanet = pl;
      }
    }

    for (const pl of this.planets) {
      if (pl === this.nearbyPlanet) {
        const d = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, pl.def.x, pl.def.y);
        const tiers = getPlanetOrbitTiers(pl.def);
        let bestTier = tiers[0];
        let bestDiff = Infinity;
        for (const t of tiers) {
          const diff = Math.abs(d - t.radius);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestTier = t;
          }
        }
        const activeTier =
          this.orbitingPlanetId === pl.def.id && this.orbitingTier
            ? tiers.find((t) => t.tier === this.orbitingTier) ?? bestTier
            : bestTier;
        this.nearbyOrbitTier = activeTier;
        this.drawPlanetOrbitRings(pl, activeTier.tier, this.orbitingPlanetId === pl.def.id);
      } else {
        this.drawPlanetOrbitRings(pl, null, false);
      }
    }

    // Parallax backgrounds
    this.bgStars.tilePositionX = this.cameras.main.scrollX * 0.25;
    this.bgStars.tilePositionY = this.cameras.main.scrollY * 0.25;
    this.bgNebula.tilePositionX = this.cameras.main.scrollX * 0.42;
    this.bgNebula.tilePositionY = this.cameras.main.scrollY * 0.42;

    // Periodic AI traffic spawn (higher cap in large Sol system)
    const sysSize = getSystemWorldSize(this.currentSystem);
    const maxAiCount = this.currentSystem.id === 'sol' ? 18 : 14;
    this.aiSpawnTimer += dt;
    if (this.aiSpawnTimer > 7.0 && this.aiShips.length < maxAiCount) {
      this.aiSpawnTimer = 0;
      const hasBounty = this.aiShips.some((a) => a.isBountyTarget);
      const angle = Math.random() * Math.PI * 2;
      const sx = Phaser.Math.Clamp(this.playerPos.x + Math.cos(angle) * 1450, 200, sysSize - 200);
      const sy = Phaser.Math.Clamp(this.playerPos.y + Math.sin(angle) * 1450, 200, sysSize - 200);
      if (!hasBounty && Math.random() < 0.3) {
        this.spawnBountyTarget(sx, sy);
      } else {
        const roll = Math.random();
        const role = roll < 0.38 ? 'pirate' : roll < 0.72 ? 'freighter' : 'patrol';
        this.spawnAiShip(role, sx, sy);
      }
    }

    this.beaconTimer -= dt;
    if (this.beaconTimer <= 0 && this.beacons.length < 2) {
      this.beaconTimer = 28;
      this.spawnEmergencyBeacon();
    }

    this.updateHud();
  }

  private updatePlayerStations(dt: number): void {
    const sysSize = getSystemWorldSize(this.currentSystem);

    // Update active system player stations
    for (const ps of this.playerStations) {
      hydratePlayerStation(ps.def);
      if (ps.def.isDeepSpace) {
        const starX = this.currentSystem.starX;
        const starY = this.currentSystem.starY;
        const r =
          typeof ps.def.orbitRadius === 'number' && ps.def.orbitRadius > 0
            ? ps.def.orbitRadius
            : Math.max(
                this.currentSystem.starRadius + 220,
                Math.hypot(ps.x - starX, ps.y - starY)
              );
        ps.def.orbitRadius = r;
        if (!ps.def.orbitSpeed || ps.def.orbitSpeed <= 0) {
          ps.def.orbitSpeed = 14 / Math.max(400, r);
        }
        ps.angle = (ps.angle + ps.def.orbitSpeed * dt) % (Math.PI * 2);
        ps.def.orbitAngle = ps.angle;
        ps.x = starX + Math.cos(ps.angle) * r;
        ps.y = starY + Math.sin(ps.angle) * r;
        ps.def.x = ps.x;
        ps.def.y = ps.y;
        ps.container.setPosition(ps.x, ps.y);
        ps.beacon.setPosition(ps.x, ps.y);
        ps.label.setPosition(ps.x, ps.y + 86);
      } else {
        const parent = this.planets.find((p) => p.def.id === ps.def.planetId);
        if (parent) {
          const r = getOrbitTierRadius(parent.def, ps.def.orbitTier);
          ps.angle = (ps.angle + ps.def.orbitSpeed * dt) % (Math.PI * 2);
          ps.def.orbitAngle = ps.angle;
          ps.x = parent.def.x + Math.cos(ps.angle) * r;
          ps.y = parent.def.y + Math.sin(ps.angle) * r;
          ps.container.setPosition(ps.x, ps.y);
          ps.beacon.setPosition(ps.x, ps.y);
          ps.label.setPosition(ps.x, ps.y + 86);
        }
      }
      ps.container.rotation += 0.04 * dt;
      ps.beacon.setAlpha(0.35 + Math.sin(this.simAccum * 3.2) * 0.16);

      // Trading Hub passive income + visiting NPC traders (any station with trade module OR active orders/stock)
      const tradeLv = ps.def.modules.trade ?? 0;
      const hasActiveOrders = this.playerStationHasActiveTrade(ps.def);
      if (tradeLv > 0) {
        ps.incomeTimer += dt;
        if (ps.incomeTimer >= 10) {
          ps.incomeTimer = 0;
          const rate = tradeLv === 1 ? 16 : tradeLv === 2 ? 34 : 58;
          const cap = 5000 * tradeLv;
          ps.def.pendingCredits = Math.min(cap, ps.def.pendingCredits + rate);
        }
      }
      if (tradeLv > 0 || hasActiveOrders) {
        ps.freighterTimer += dt;
        const interval = tradeLv >= 3 ? 16 : tradeLv === 2 ? 20 : tradeLv === 1 ? 24 : 30;
        if (ps.freighterTimer >= interval && this.aiShips.length < 20) {
          ps.freighterTimer = 0;
          const ang = Math.random() * Math.PI * 2;
          const fx = Phaser.Math.Clamp(ps.x + Math.cos(ang) * 950, 150, sysSize - 150);
          const fy = Phaser.Math.Clamp(ps.y + Math.sin(ang) * 950, 150, sysSize - 150);
          this.spawnAiShip('freighter', fx, fy, undefined, {
            id: ps.def.id,
            kind: 'player_station',
            x: ps.x,
            y: ps.y,
          });
        }
      }

      // Mining Depot: maintain autonomous drones (including crafted extraMiningDrones) + trickle storage
      const miningLv = ps.def.modules.mining ?? 0;
      if (miningLv > 0) {
        const targetDrones = miningLv + (ps.def.extraMiningDrones ?? 0);
        const ownedDrones = this.miningDrones.filter((d) => d.stationId === ps.def.id);
        if (ownedDrones.length < targetDrones) {
          const sprite = this.add.image(ps.x, ps.y, 'mining_drone').setScale(0.20).setDepth(10);
          this.miningDrones.push({
            sprite,
            stationId: ps.def.id,
            state: 'outbound',
            targetAsteroid: null,
            targetX: ps.x + 220,
            targetY: ps.y,
            mineTimer: 0,
            carrying: null,
            qty: 0,
          });
        }
        ps.passiveMineTimer += dt;
        if (ps.passiveMineTimer >= 14) {
          ps.passiveMineTimer = 0;
          const stored = Object.values(ps.def.storedResources).reduce((a, b) => a + (b ?? 0), 0);
          if (stored < ps.def.storageCap) {
            const com: CommodityId = Math.random() < 0.25 ? 'crystals' : 'ore';
            ps.def.storedResources[com] = (ps.def.storedResources[com] ?? 0) + 1;
          }
        }
      }

      // Foundry & Production Queue
      this.advanceStationProduction(ps.def, dt, true);

      // Military Base: defense turrets + friendly patrol wing
      const milLv = ps.def.modules.military ?? 0;
      if (milLv > 0) {
        if (ps.turretCooldown > 0) ps.turretCooldown -= dt;
        if (ps.turretCooldown <= 0) {
          let targetEnemy: AiShipRuntime | null = null;
          let bestD = 780;
          for (const ai of this.aiShips) {
            if (ai.role !== 'pirate' && !ai.hostileToPlayer) continue;
            const d = Phaser.Math.Distance.Between(ps.x, ps.y, ai.sprite.x, ai.sprite.y);
            if (d < bestD) {
              bestD = d;
              targetEnemy = ai;
            }
          }
          if (targetEnemy) {
            ps.turretCooldown = Math.max(0.32, 0.85 - milLv * 0.14);
            const aim = Math.atan2(targetEnemy.sprite.y - ps.y, targetEnemy.sprite.x - ps.x);
            const boltCount = milLv;
            for (let k = 0; k < boltCount; k++) {
              const offset = boltCount === 1 ? 0 : (k - (boltCount - 1) / 2) * 0.07;
              const ang = aim + offset;
              const rect = this.add.rectangle(ps.x, ps.y, 13, 4, 0x38bdf8).setRotation(ang).setDepth(12);
              this.bullets.push({
                sprite: rect,
                vx: Math.cos(ang) * 670,
                vy: Math.sin(ang) * 670,
                damage: 18 + milLv * 6,
                owner: 'patrol',
                ownerStationId: ps.def.id,
                ttl: 1.35,
              });
            }
          }
        }

        const wingCount = this.aiShips.filter((a) => a.homeStationId === ps.def.id).length;
        if (wingCount < milLv && this.aiShips.length < 24) {
          this.spawnAiShip('patrol', ps.x + 95, ps.y - 75, ps.def.id);
        }
      }
    }

    // Also advance off-system player stations passively (including their orbital positions)
    for (const ps of this.profile.playerStations) {
      if (ps.systemId === this.currentSystem.id) continue;
      hydratePlayerStation(ps);
      if (ps.isDeepSpace) {
        const remoteSys = getStarSystem(ps.systemId);
        const r =
          typeof ps.orbitRadius === 'number' && ps.orbitRadius > 0
            ? ps.orbitRadius
            : Math.max(
                remoteSys.starRadius + 220,
                Math.hypot((ps.x ?? remoteSys.spawnX) - remoteSys.starX, (ps.y ?? remoteSys.spawnY) - remoteSys.starY)
              );
        ps.orbitRadius = r;
        if (!ps.orbitSpeed || ps.orbitSpeed <= 0) {
          ps.orbitSpeed = 14 / Math.max(400, r);
        }
        ps.orbitAngle = (ps.orbitAngle + ps.orbitSpeed * dt) % (Math.PI * 2);
        ps.x = remoteSys.starX + Math.cos(ps.orbitAngle) * r;
        ps.y = remoteSys.starY + Math.sin(ps.orbitAngle) * r;
      } else {
        ps.orbitAngle = (ps.orbitAngle + ps.orbitSpeed * dt) % (Math.PI * 2);
      }
      const tradeLv = ps.modules.trade ?? 0;
      if (tradeLv > 0 && Math.random() < dt * 0.1) {
        const rate = tradeLv === 1 ? 16 : tradeLv === 2 ? 34 : 58;
        ps.pendingCredits = Math.min(5000 * tradeLv, ps.pendingCredits + rate);
      }
      const miningLv = ps.modules.mining ?? 0;
      if (miningLv > 0 && Math.random() < dt * (0.06 * (miningLv + (ps.extraMiningDrones ?? 0)))) {
        const stored = Object.values(ps.storedResources).reduce((a, b) => a + (b ?? 0), 0);
        if (stored < ps.storageCap) {
          const com: CommodityId = Math.random() < 0.25 ? 'crystals' : 'ore';
          ps.storedResources[com] = (ps.storedResources[com] ?? 0) + 1;
        }
      }
      this.advanceStationProduction(ps, dt, false);
    }
  }

  private playerStationHasActiveTrade(ps: PlayerStationDef): boolean {
    for (const cid of Object.keys(COMMODITIES) as CommodityId[]) {
      const ord = ps.commodityOrders?.[cid];
      if (!ord) continue;
      if (ord.sellEnabled && (ps.storedResources[cid] ?? 0) > 0) return true;
      if (ord.buyEnabled && (ps.operatingFund ?? 0) >= ord.buyPrice) return true;
    }
    for (const [pid, qty] of Object.entries(ps.storedParts ?? {})) {
      if (qty > 0 && (ps.partOrders?.[pid]?.sellEnabled ?? true)) return true;
    }
    for (const [hid, qty] of Object.entries(ps.storedHulls ?? {})) {
      if ((qty ?? 0) > 0 && (ps.hullOrders?.[hid as HullId]?.sellEnabled ?? true)) return true;
    }
    return false;
  }

  private advanceStationProduction(ps: PlayerStationDef, dt: number, inCurrentSystem: boolean): void {
    const queue = ps.productionQueue;
    if (!queue || queue.length === 0) return;

    const job = queue[0];
    const recipe = FOUNDRY_RECIPES.find((r) => r.id === job.recipeId);
    if (!recipe) {
      queue.shift();
      return;
    }

    const foundryLv = ps.modules.foundry ?? 0;
    const speedMult =
      recipe.reqModules.includes('foundry') && foundryLv > 0
        ? foundryLv === 1
          ? 1.0
          : foundryLv === 2
            ? 1.45
            : 2.0
        : 1.0;

    job.remainingSec -= dt * speedMult;

    if (job.remainingSec <= 0) {
      queue.shift();
      if (recipe.outputKind === 'commodity') {
        const cid = recipe.outputId as CommodityId;
        ps.storedResources[cid] = (ps.storedResources[cid] ?? 0) + recipe.outputQty;
      } else if (recipe.outputKind === 'part') {
        if (!ps.storedParts) ps.storedParts = {};
        ps.storedParts[recipe.outputId] = (ps.storedParts[recipe.outputId] ?? 0) + recipe.outputQty;
        if (!ps.partOrders) ps.partOrders = {};
        if (!ps.partOrders[recipe.outputId]) {
          ps.partOrders[recipe.outputId] = getDefaultPartOrder(recipe.outputId);
        }
      } else if (recipe.outputKind === 'hull') {
        const hid = recipe.outputId as HullId;
        if (!ps.storedHulls) ps.storedHulls = {};
        ps.storedHulls[hid] = (ps.storedHulls[hid] ?? 0) + recipe.outputQty;
        if (!ps.hullOrders) ps.hullOrders = {};
        if (!ps.hullOrders[hid]) {
          ps.hullOrders[hid] = getDefaultHullOrder(hid);
        }
      } else if (recipe.outputKind === 'station_drone') {
        ps.extraMiningDrones = Math.min(3, (ps.extraMiningDrones ?? 0) + recipe.outputQty);
      }

      if (job.repeat) {
        const canRequeue =
          recipe.outputKind !== 'station_drone' || (ps.extraMiningDrones ?? 0) < 3;
        const inputEntries = Object.entries(recipe.inputs) as Array<[CommodityId, number]>;
        const hasInputs =
          canRequeue &&
          inputEntries.every(([cid, req]) => (ps.storedResources[cid] ?? 0) >= req);
        if (hasInputs) {
          for (const [cid, req] of inputEntries) {
            ps.storedResources[cid] = (ps.storedResources[cid] ?? 0) - req;
            if ((ps.storedResources[cid] ?? 0) <= 0) delete ps.storedResources[cid];
          }
          queue.push({
            id: `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            recipeId: recipe.id,
            remainingSec: recipe.craftSeconds,
            totalSec: recipe.craftSeconds,
            repeat: true,
          });
        }
      }

      if (inCurrentSystem) {
        const rt = this.playerStations.find((r) => r.def.id === ps.id);
        if (rt) this.spawnImpactSparks(rt.x, rt.y, 0xfb923c, 8);
      }
      if (this.screenState === 'player_station' && this.dockedPlayerStationId === ps.id) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          this.refreshOpenModal();
        }
        this.showToast(`${ps.name}: Crafted ${recipe.name}${recipe.outputQty > 1 ? ` ×${recipe.outputQty}` : ''}!`);
      }
      this.saveNow();
    } else if (this.screenState === 'player_station' && this.dockedPlayerStationId === ps.id) {
      const fill = document.getElementById('foundry-active-fill');
      const secEl = document.getElementById('foundry-active-sec');
      if (fill) {
        const pct = Math.min(100, Math.max(0, Math.round(((job.totalSec - job.remainingSec) / Math.max(0.1, job.totalSec)) * 100)));
        fill.style.width = `${pct}%`;
      }
      if (secEl) {
        secEl.textContent = `${Math.max(0, job.remainingSec).toFixed(1)}s`;
      }
    }
  }

  private updateMiningDrones(dt: number): void {
    this.droneBeamGfx.clear();
    for (let i = this.miningDrones.length - 1; i >= 0; i--) {
      const d = this.miningDrones[i];
      const home = this.playerStations.find((ps) => ps.def.id === d.stationId);
      if (!home || (home.def.modules.mining ?? 0) <= 0) {
        d.sprite.destroy();
        this.miningDrones.splice(i, 1);
        continue;
      }

      if (d.state === 'outbound') {
        if (!d.targetAsteroid || !this.asteroids.includes(d.targetAsteroid)) {
          let bestAst: AsteroidRuntime | null = null;
          let bestDist = 3200;
          for (const ast of this.asteroids) {
            const dist = Phaser.Math.Distance.Between(home.x, home.y, ast.sprite.x, ast.sprite.y);
            if (dist < bestDist) {
              bestDist = dist;
              bestAst = ast;
            }
          }
          d.targetAsteroid = bestAst;
          if (bestAst) {
            d.targetX = bestAst.sprite.x;
            d.targetY = bestAst.sprite.y;
          } else {
            const ang = (i * 2.1 + this.simAccum * 0.3) % (Math.PI * 2);
            d.targetX = home.x + Math.cos(ang) * 310;
            d.targetY = home.y + Math.sin(ang) * 310;
          }
        } else {
          d.targetX = d.targetAsteroid.sprite.x;
          d.targetY = d.targetAsteroid.sprite.y;
        }

        const dist = Phaser.Math.Distance.Between(d.sprite.x, d.sprite.y, d.targetX, d.targetY);
        const ang = Math.atan2(d.targetY - d.sprite.y, d.targetX - d.sprite.x);
        d.sprite.rotation = ang;
        if (dist > 65) {
          d.sprite.x += Math.cos(ang) * 190 * dt;
          d.sprite.y += Math.sin(ang) * 190 * dt;
        } else {
          d.state = 'mining';
          d.mineTimer = 2.2;
        }
      } else if (d.state === 'mining') {
        d.mineTimer -= dt;
        const tx = d.targetAsteroid ? d.targetAsteroid.sprite.x : d.targetX;
        const ty = d.targetAsteroid ? d.targetAsteroid.sprite.y : d.targetY;
        d.sprite.rotation = Math.atan2(ty - d.sprite.y, tx - d.sprite.x);
        this.droneBeamGfx.lineStyle(3, 0xfbbf24, 0.55);
        this.droneBeamGfx.lineBetween(d.sprite.x, d.sprite.y, tx, ty);
        this.droneBeamGfx.lineStyle(1.5, 0x5eead4, 0.9);
        this.droneBeamGfx.lineBetween(d.sprite.x, d.sprite.y, tx, ty);

        if (d.mineTimer <= 0) {
          const rich = d.targetAsteroid?.richness;
          d.carrying =
            rich === 'crystal' || (rich === 'magma' && Math.random() < 0.4)
              ? 'crystals'
              : Math.random() < 0.14
                ? 'fuel'
                : 'ore';
          d.qty = (home.def.modules.mining ?? 1) >= 3 ? 2 : 1;
          d.targetAsteroid = null;
          d.state = 'returning';
        }
      } else {
        const dist = Phaser.Math.Distance.Between(d.sprite.x, d.sprite.y, home.x, home.y);
        const ang = Math.atan2(home.y - d.sprite.y, home.x - d.sprite.x);
        d.sprite.rotation = ang;
        if (dist > 34) {
          d.sprite.x += Math.cos(ang) * 195 * dt;
          d.sprite.y += Math.sin(ang) * 195 * dt;
        } else {
          if (d.carrying) {
            const totalStored = Object.values(home.def.storedResources).reduce((a, b) => a + (b ?? 0), 0);
            const space = Math.max(0, home.def.storageCap - totalStored);
            const deposit = Math.min(space, d.qty);
            if (deposit > 0) {
              home.def.storedResources[d.carrying] = (home.def.storedResources[d.carrying] ?? 0) + deposit;
            }
          }
          d.carrying = null;
          d.qty = 0;
          d.state = 'outbound';
        }
      }
    }
  }

  private handlePlayerControls(dt: number): void {
    const sysSize = getSystemWorldSize(this.currentSystem);

    // Keyboard movement vector
    let mx = 0;
    let my = 0;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) mx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) mx += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) my -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) my += 1;

    // Hardware gamepad support (scan all connected pads: left stick/d-pad move, right stick aim, triggers fire)
    let gpFire = false;
    let gpSecondary = false;
    const rawPads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
    const connectedPads = rawPads.filter((p): p is Gamepad => Boolean(p && p.connected));
    for (const pad of connectedPads) {
      const lx = pad.axes[0] ?? 0;
      const ly = pad.axes[1] ?? 0;
      if (Math.hypot(lx, ly) > 0.2) {
        mx += lx;
        my += ly;
      }
      if (pad.buttons[12]?.pressed) my -= 1;
      if (pad.buttons[13]?.pressed) my += 1;
      if (pad.buttons[14]?.pressed) mx -= 1;
      if (pad.buttons[15]?.pressed) mx += 1;

      const rx = pad.axes[2] ?? 0;
      const ry = pad.axes[3] ?? 0;
      if (Math.hypot(rx, ry) > 0.18) {
        this.aimAngle = Math.atan2(ry, rx);
        this.aimMode = 'gamepad';
      }
      if ((pad.buttons[7]?.value ?? 0) > 0.3 || pad.buttons[5]?.pressed || pad.buttons[0]?.pressed) gpFire = true;
      if ((pad.buttons[6]?.value ?? 0) > 0.3 || pad.buttons[4]?.pressed || pad.buttons[1]?.pressed) gpSecondary = true;
    }

    // Virtual dual-stick input (mobile / touch devices)
    let touchFire = false;
    const touchVisible = this.touchControls?.isVisible() ?? false;
    if (touchVisible) {
      const leftStick = this.touchControls.getLeftStick();
      if (leftStick.active) {
        mx += leftStick.x;
        my += leftStick.y;
      }

      const rightStick = this.touchControls.getRightStick();
      if (rightStick.active) {
        if (rightStick.rawMag > 0.12) {
          this.aimAngle = Math.atan2(rightStick.y, rightStick.x);
          this.aimMode = 'touch';
        }
        if (rightStick.rawMag > 0.2) {
          touchFire = true;
        }
      } else if (this.aimMode === 'touch') {
        this.aimMode = 'auto';
      }
    } else if (this.aimMode === 'touch') {
      this.aimMode = 'auto';
    }

    // Mouse aim
    const ptr = this.input.activePointer;
    let aimWorldPt: Phaser.Math.Vector2 | null = null;
    if (this.aimMode === 'mouse' && this.hasPointerScreenPos) {
      aimWorldPt = this.cameras.main.getWorldPoint(this.pointerScreenPos.x, this.pointerScreenPos.y);
      if (Phaser.Math.Distance.Between(aimWorldPt.x, aimWorldPt.y, this.playerPos.x, this.playerPos.y) > 4) {
        this.aimAngle = Math.atan2(aimWorldPt.y - this.playerPos.y, aimWorldPt.x - this.playerPos.x);
      }
    }

    const inputLen = Math.hypot(mx, my);
    if (inputLen > 1) {
      mx /= inputLen;
      my /= inputLen;
    }

    // Break orbit if player strongly thrusts away or planet gone; otherwise smoothly lock into target orbital tier
    if (this.orbitingPlanetId) {
      const orbPlanet = this.planets.find((p) => p.def.id === this.orbitingPlanetId);
      if (!orbPlanet || inputLen > 0.5) {
        if (orbPlanet && inputLen > 0.5) {
          this.orbitingPlanetId = null;
          this.orbitingTier = null;
          this.showToast('Left Planetary Orbit');
        }
      } else {
        const targetR = getOrbitTierRadius(orbPlanet.def, this.orbitingTier ?? 'mid');
        const diffR = targetR - this.orbitCurrentRadius;
        if (Math.abs(diffR) > 1.5) {
          const stepR = Math.sign(diffR) * Math.min(Math.abs(diffR), 280 * dt);
          this.orbitCurrentRadius += stepR;
        } else {
          this.orbitCurrentRadius = targetR;
        }

        const dx = this.playerPos.x - orbPlanet.def.x;
        const dy = this.playerPos.y - orbPlanet.def.y;
        const currentAngle = Math.atan2(dy, dx);
        const orbitR = Math.max(orbPlanet.def.radiusPx + 45, this.orbitCurrentRadius);
        const angularSpeed = (180 / orbitR) * this.orbitDirection;
        const nextAngle = currentAngle + angularSpeed * dt;
        const targetX = orbPlanet.def.x + Math.cos(nextAngle) * orbitR;
        const targetY = orbPlanet.def.y + Math.sin(nextAngle) * orbitR;
        this.playerPos.vx = (targetX - this.playerPos.x) / Math.max(0.001, dt);
        this.playerPos.vy = (targetY - this.playerPos.y) / Math.max(0.001, dt);
        this.playerPos.x = targetX;
        this.playerPos.y = targetY;
      }
    }

    const secondaryDown =
      this.keys.SHIFT.isDown ||
      Boolean(ptr && !ptr.wasTouch && ptr.rightButtonDown()) ||
      gpSecondary ||
      this.touchControls.isSecondaryDown();

    // Check mining laser lock first when secondary held
    let miningTarget: AsteroidRuntime | null = null;
    if (secondaryDown && this.stats.hasMiningLaser) {
      let bestScore = Infinity;
      for (const ast of this.asteroids) {
        const d = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, ast.sprite.x, ast.sprite.y);
        if (d > 300) continue;
        const angTo = Math.atan2(ast.sprite.y - this.playerPos.y, ast.sprite.x - this.playerPos.x);
        const diff = Math.abs(Phaser.Math.Angle.Wrap(angTo - this.aimAngle));
        if (diff < 0.42 && d < bestScore) {
          bestScore = d;
          miningTarget = ast;
        }
      }
    }

    // Boost if secondary held and NOT mining
    const boosting = secondaryDown && !miningTarget && this.profile.fuel > 0.5 && inputLen > 0.1;
    const boostMult = boosting ? 1.55 : 1.0;

    if (!this.orbitingPlanetId) {
      const accel = this.stats.accel * boostMult;
      if (inputLen > 0.05) {
        this.playerPos.vx += mx * accel * dt;
        this.playerPos.vy += my * accel * dt;

        // Thruster particles
        if (Math.random() < (boosting ? 0.95 : 0.55)) {
          this.spawnThrusterSpark(boosting);
        }
      }

      if (boosting) {
        this.boostFuelTick += dt;
        if (this.boostFuelTick > 0.25) {
          this.boostFuelTick = 0;
          this.profile.fuel = Math.max(0, this.profile.fuel - 0.6);
        }
      }

      // Inertia vs Damped flight
      const damped = this.stats.hasDampener && this.profile.dampenerActive;
      if (damped) {
        const damping = Math.exp(-3.9 * dt);
        this.playerPos.vx *= damping;
        this.playerPos.vy *= damping;
        if (inputLen < 0.05 && Math.hypot(this.playerPos.vx, this.playerPos.vy) < 12) {
          this.playerPos.vx = 0;
          this.playerPos.vy = 0;
        }
      } else {
        // Pure Newtonian space drift (minimal cosmic dust friction)
        const spaceDrag = Math.exp(-0.08 * dt);
        this.playerPos.vx *= spaceDrag;
        this.playerPos.vy *= spaceDrag;
      }

      // Clamp max speed
      const spd = Math.hypot(this.playerPos.vx, this.playerPos.vy);
      const maxSpd = this.stats.maxSpeed * boostMult;
      if (spd > maxSpd) {
        this.playerPos.vx = (this.playerPos.vx / spd) * maxSpd;
        this.playerPos.vy = (this.playerPos.vy / spd) * maxSpd;
      }

      this.playerPos.x = Phaser.Math.Clamp(this.playerPos.x + this.playerPos.vx * dt, 64, sysSize - 64);
      this.playerPos.y = Phaser.Math.Clamp(this.playerPos.y + this.playerPos.vy * dt, 64, sysSize - 64);
    }

    // Repel softly from massive planet solid surface core (so you don't clip through the planet)
    for (const pl of this.planets) {
      const dx = this.playerPos.x - pl.def.x;
      const dy = this.playerPos.y - pl.def.y;
      const dist = Math.hypot(dx, dy);
      const minR = pl.def.radiusPx + 26;
      if (dist < minR && dist > 0.1) {
        const nx = dx / dist;
        const ny = dy / dist;
        this.playerPos.x = pl.def.x + nx * minR;
        this.playerPos.y = pl.def.y + ny * minR;
        const vn = this.playerPos.vx * nx + this.playerPos.vy * ny;
        if (vn < 0) {
          this.playerPos.vx -= vn * nx * 1.2;
          this.playerPos.vy -= vn * ny * 1.2;
        }
      }
    }

    // Repel softly from central star core
    {
      const dx = this.playerPos.x - this.currentSystem.starX;
      const dy = this.playerPos.y - this.currentSystem.starY;
      const dist = Math.hypot(dx, dy);
      const minR = this.currentSystem.starRadius + 42;
      if (dist < minR && dist > 0.1) {
        const nx = dx / dist;
        const ny = dy / dist;
        this.playerPos.x = this.currentSystem.starX + nx * minR;
        this.playerPos.y = this.currentSystem.starY + ny * minR;
        const vn = this.playerPos.vx * nx + this.playerPos.vy * ny;
        if (vn < 0) {
          this.playerPos.vx -= vn * nx * 1.25;
          this.playerPos.vy -= vn * ny * 1.25;
        }
      }
    }

    // Auto-face thrust or orbital trajectory until mouse, right-stick, or touch-look takes over
    if (this.aimMode === 'auto') {
      if (inputLen > 0.1) {
        this.aimAngle = Math.atan2(my, mx);
      } else if (this.orbitingPlanetId && Math.hypot(this.playerPos.vx, this.playerPos.vy) > 10) {
        this.aimAngle = Math.atan2(this.playerPos.vy, this.playerPos.vx);
      }
    }

    // Smoothly turn ship toward aim angle
    const hull = HULLS[this.profile.hullId];
    const diff = Phaser.Math.Angle.Wrap(this.aimAngle - this.playerPos.rot);
    this.playerPos.rot = Phaser.Math.Angle.Wrap(this.playerPos.rot + diff * Math.min(1, hull.turnRate * dt));

    this.playerBody.setPosition(this.playerPos.x, this.playerPos.y);
    this.playerBody.setRotation(this.playerPos.rot);

    // Shield ring opacity
    const shieldRatio = this.stats.maxShield > 0 ? this.profile.shieldHp / this.stats.maxShield : 0;
    this.playerShieldArc.setVisible(this.stats.maxShield > 0);
    this.playerShieldArc.setAlpha(
      this.shieldFlashTimer > 0 ? 0.9 : shieldRatio > 0 ? 0.15 + shieldRatio * 0.25 : 0.03
    );

    // Draw mining beam if active
    this.miningBeamGfx.clear();
    if (miningTarget) {
      audio.setMiningHum(true);
      this.miningBeamGfx.lineStyle(5, 0x38bdf8, 0.35);
      this.miningBeamGfx.lineBetween(this.playerPos.x, this.playerPos.y, miningTarget.sprite.x, miningTarget.sprite.y);
      this.miningBeamGfx.lineStyle(2, 0x5eead4, 0.95);
      this.miningBeamGfx.lineBetween(this.playerPos.x, this.playerPos.y, miningTarget.sprite.x, miningTarget.sprite.y);

      if (Math.random() < 0.45) {
        this.spawnImpactSparks(miningTarget.sprite.x, miningTarget.sprite.y, 0x5eead4, 2);
      }
      this.miningProgress += 42 * this.stats.miningRate * dt;
      if (this.miningProgress >= 14) {
        this.miningProgress = 0;
        this.damageAsteroid(miningTarget, 14);
      }
    } else {
      audio.setMiningHum(false);
    }

    // Primary fire
    const mousePrimary = Boolean(
      ptr && !ptr.wasTouch && ptr.leftButtonDown() && !ptr.rightButtonDown() && !this.hudPointerDown
    );
    const primaryDown = this.keys.SPACE.isDown || mousePrimary || gpFire || touchFire;
    if (primaryDown && this.fireTimer <= 0) {
      this.firePlayerWeapon();
    }

    this.updateAimReticle(aimWorldPt, primaryDown, Boolean(miningTarget));
  }

  private updateAimReticle(aimWorldPt: Phaser.Math.Vector2 | null, isFiring: boolean, isMining: boolean): void {
    this.aimLineGfx.clear();
    this.aimReticleGfx.clear();

    const rx = aimWorldPt ? aimWorldPt.x : this.playerPos.x + Math.cos(this.aimAngle) * 200;
    const ry = aimWorldPt ? aimWorldPt.y : this.playerPos.y + Math.sin(this.aimAngle) * 200;

    let col = 0x5eead4;
    if (isMining) {
      col = 0xfbbf24;
    } else {
      for (const ai of this.aiShips) {
        if (Phaser.Math.Distance.Between(rx, ry, ai.sprite.x, ai.sprite.y) < 42) {
          col = ai.role === 'pirate' || ai.hostileToPlayer ? 0xf43f5e : 0xfbbf24;
          break;
        }
      }
      if (col === 0x5eead4) {
        for (const ast of this.asteroids) {
          if (Phaser.Math.Distance.Between(rx, ry, ast.sprite.x, ast.sprite.y) < 38) {
            col = 0xfbbf24;
            break;
          }
        }
      }
    }

    // Subtle dashed tactical sightline from ship toward reticle
    const dist = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, rx, ry);
    const cos = Math.cos(this.aimAngle);
    const sin = Math.sin(this.aimAngle);
    const maxLine = Math.min(dist - 20, 240);
    if (maxLine > 44) {
      this.aimLineGfx.lineStyle(2, col, 0.38);
      for (let d = 38; d < maxLine; d += 18) {
        const dEnd = Math.min(d + 7, maxLine);
        this.aimLineGfx.lineBetween(
          this.playerPos.x + cos * d,
          this.playerPos.y + sin * d,
          this.playerPos.x + cos * dEnd,
          this.playerPos.y + sin * dEnd
        );
      }
    }

    // Subtle ship-heading alignment pip while ship turns to meet aimAngle
    if (Math.abs(Phaser.Math.Angle.Wrap(this.aimAngle - this.playerPos.rot)) > 0.08) {
      const nCos = Math.cos(this.playerPos.rot);
      const nSin = Math.sin(this.playerPos.rot);
      this.aimLineGfx.lineStyle(2, 0x38bdf8, 0.65);
      this.aimLineGfx.lineBetween(
        this.playerPos.x + nCos * 34,
        this.playerPos.y + nSin * 34,
        this.playerPos.x + nCos * 46,
        this.playerPos.y + nSin * 46
      );
    }

    // Crisp 16-bit crosshair reticle
    const s = isFiring ? 9 : 11;
    const arm = 5;
    const tickOut = s + 4;
    const tickIn = s + 1;

    const drawCross = (thickness: number, color: number, alpha: number) => {
      this.aimReticleGfx.lineStyle(thickness, color, alpha);
      // 4 corner brackets
      this.aimReticleGfx.lineBetween(rx - s, ry - s + arm, rx - s, ry - s);
      this.aimReticleGfx.lineBetween(rx - s, ry - s, rx - s + arm, ry - s);

      this.aimReticleGfx.lineBetween(rx + s - arm, ry - s, rx + s, ry - s);
      this.aimReticleGfx.lineBetween(rx + s, ry - s, rx + s, ry - s + arm);

      this.aimReticleGfx.lineBetween(rx - s, ry + s - arm, rx - s, ry + s);
      this.aimReticleGfx.lineBetween(rx - s, ry + s, rx - s + arm, ry + s);

      this.aimReticleGfx.lineBetween(rx + s - arm, ry + s, rx + s, ry + s);
      this.aimReticleGfx.lineBetween(rx + s, ry + s, rx + s, ry + s - arm);

      // 4 outer cardinal ticks
      this.aimReticleGfx.lineBetween(rx, ry - tickOut, rx, ry - tickIn);
      this.aimReticleGfx.lineBetween(rx, ry + tickIn, rx, ry + tickOut);
      this.aimReticleGfx.lineBetween(rx - tickOut, ry, rx - tickIn, ry);
      this.aimReticleGfx.lineBetween(rx + tickIn, ry, rx + tickOut, ry);
    };

    drawCross(4, 0x040711, 0.85);
    drawCross(2, col, 0.96);

    // Center pixel pip
    this.aimReticleGfx.fillStyle(0x040711, 0.9);
    this.aimReticleGfx.fillRect(Math.round(rx - 2), Math.round(ry - 2), 4, 4);
    this.aimReticleGfx.fillStyle(col, 1);
    this.aimReticleGfx.fillRect(Math.round(rx - 1), Math.round(ry - 1), 2, 2);
  }

  private firePlayerWeapon(): void {
    this.fireTimer = this.stats.fireDelayMs;
    const hull = HULLS[this.profile.hullId];
    const shipCos = Math.cos(this.playerPos.rot);
    const shipSin = Math.sin(this.playerPos.rot);
    const aimDelta = Phaser.Math.Angle.Wrap(this.aimAngle - this.playerPos.rot);
    const fireAngle =
      this.aimMode === 'auto'
        ? this.playerPos.rot
        : Phaser.Math.Angle.Wrap(this.playerPos.rot + Phaser.Math.Clamp(aimDelta, -0.45, 0.45));
    const fireCos = Math.cos(fireAngle);
    const fireSin = Math.sin(fireAngle);

    let weaponMult = 1;
    for (const cid of this.profile.crew) {
      const c = CREW_ROSTER.find((m) => m.id === cid);
      if (c?.bonuses.weaponMult) weaponMult += c.bonuses.weaponMult;
    }

    const equippedWeapons = (this.profile.equipped.weapon ?? [])
      .map((pid) => PARTS[pid])
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    if (equippedWeapons.length === 0) {
      const mount = hull.weaponMounts[0] ?? { x: 24, y: 0 };
      const wx = this.playerPos.x + mount.x * shipCos - mount.y * shipSin;
      const wy = this.playerPos.y + mount.x * shipSin + mount.y * shipCos;
      const rect = this.add.rectangle(wx, wy, 12, 4, 0x38bdf8).setRotation(fireAngle).setDepth(12);
      this.bullets.push({
        sprite: rect,
        vx: fireCos * 750 + this.playerPos.vx * 0.2,
        vy: fireSin * 750 + this.playerPos.vy * 0.2,
        damage: Math.round(8 * weaponMult),
        owner: 'player',
        ttl: 1.25,
      });
      audio.play('laser', 0.35);
      return;
    }

    let hasHeavyWeapon = false;
    const mounts = hull.weaponMounts.length > 0 ? hull.weaponMounts : [{ x: 24, y: 0 }];

    equippedWeapons.forEach((wp, wIdx) => {
      const mount = mounts[wIdx % mounts.length];
      const sharedIdx = Math.floor(wIdx / mounts.length);
      const sharedTotal = Math.ceil((equippedWeapons.length - (wIdx % mounts.length)) / mounts.length);
      const mountShift = sharedTotal > 1 ? (sharedIdx - (sharedTotal - 1) / 2) * 10 : 0;

      const spreadCount = Math.max(1, wp.stats.spreadCount ?? 1);
      const dmg = Math.round((wp.stats.damage ?? 14) * weaponMult);
      const speed = wp.stats.projectileSpeed ?? 750;
      const color = wp.stats.projectileColor ?? 0x38bdf8;
      if ((wp.stats.damage ?? 0) >= 28) hasHeavyWeapon = true;

      const boltLen = (wp.stats.damage ?? 0) >= 40 ? 18 : (wp.stats.damage ?? 0) >= 28 ? 16 : 14;
      const boltThick = (wp.stats.damage ?? 0) >= 28 ? 5 : 4;

      for (let s = 0; s < spreadCount; s++) {
        const spreadOffset = spreadCount > 1 ? (s - (spreadCount - 1) / 2) * 10 : 0;
        const lx = mount.x;
        const ly = mount.y + mountShift + spreadOffset;
        const wx = this.playerPos.x + lx * shipCos - ly * shipSin;
        const wy = this.playerPos.y + lx * shipSin + ly * shipCos;

        const rect = this.add.rectangle(wx, wy, boltLen, boltThick, color).setRotation(fireAngle).setDepth(12);
        this.bullets.push({
          sprite: rect,
          vx: fireCos * speed + this.playerPos.vx * 0.2,
          vy: fireSin * speed + this.playerPos.vy * 0.2,
          damage: dmg,
          owner: 'player',
          ttl: 1.25,
        });
      }
    });

    audio.play(hasHeavyWeapon ? 'heavy' : 'laser', 0.35);
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.ttl -= dt;
      b.sprite.x += b.vx * dt;
      b.sprite.y += b.vy * dt;

      let remove = b.ttl <= 0;

      // Hit massive planets
      if (!remove) {
        for (const pl of this.planets) {
          if (Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, pl.def.x, pl.def.y) < pl.def.radiusPx) {
            remove = true;
            break;
          }
        }
      }

      if (!remove && b.owner === 'player') {
        // Hit AI ships
        for (let j = this.aiShips.length - 1; j >= 0; j--) {
          const ai = this.aiShips[j];
          if (Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, ai.sprite.x, ai.sprite.y) < 34) {
            this.damageAiShip(ai, j, b.damage, true);
            this.spawnImpactSparks(b.sprite.x, b.sprite.y, b.sprite.fillColor, 4);
            remove = true;
            break;
          }
        }
        // Hit asteroids
        if (!remove) {
          for (let j = this.asteroids.length - 1; j >= 0; j--) {
            const ast = this.asteroids[j];
            if (Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, ast.sprite.x, ast.sprite.y) < 34) {
              this.damageAsteroid(ast, b.damage * 0.65);
              this.spawnImpactSparks(b.sprite.x, b.sprite.y, 0xfbbf24, 3);
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && b.owner === 'enemy') {
        if (Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, this.playerPos.x, this.playerPos.y) < 28) {
          this.damagePlayer(b.damage);
          this.spawnImpactSparks(b.sprite.x, b.sprite.y, 0xf43f5e, 4);
          remove = true;
        } else {
          // Enemy bullets can also hit patrol/freighter ships
          for (let j = this.aiShips.length - 1; j >= 0; j--) {
            const ai = this.aiShips[j];
            if (ai.role !== 'pirate' && Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, ai.sprite.x, ai.sprite.y) < 30) {
              this.damageAiShip(ai, j, b.damage, false);
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && b.owner === 'patrol') {
        for (let j = this.aiShips.length - 1; j >= 0; j--) {
          const ai = this.aiShips[j];
          if (ai.role === 'pirate' && Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, ai.sprite.x, ai.sprite.y) < 30) {
            this.damageAiShip(ai, j, b.damage, false, b.ownerStationId);
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        b.sprite.destroy();
        this.bullets.splice(i, 1);
      }
    }
  }

  private damagePlayer(rawDmg: number): void {
    if (this.hurtInvuln > 0 || this.screenState !== 'playing') return;
    audio.play('hit', 0.4);

    if (this.profile.shieldHp > 0) {
      const absorbed = Math.min(this.profile.shieldHp, rawDmg);
      this.profile.shieldHp -= absorbed;
      rawDmg -= absorbed;
      this.shieldFlashTimer = 0.2;
    }

    if (rawDmg > 0) {
      const mitigated = rawDmg * (1 - this.stats.damageReduction);
      this.profile.hullHp = Math.max(0, this.profile.hullHp - mitigated);
      this.playerSprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      this.playerFlashTimer = 0.1;
      this.cameras.main.shake(90, 0.005);
    }

    if (this.profile.hullHp <= 0) {
      this.spawnExplosion(this.playerPos.x, this.playerPos.y, 0.35);
      this.screenState = 'gameover';
      this.orbitingPlanetId = null;
      this.orbitingTier = null;
      this.syncTouchControls();
      this.overlays.showGameOver(this.profile);
    }
  }

  private damageAsteroid(ast: AsteroidRuntime, dmg: number): void {
    ast.hp -= dmg;
    if (ast.hp <= 0) {
      const idx = this.asteroids.indexOf(ast);
      if (idx >= 0) this.asteroids.splice(idx, 1);
      const ax = ast.sprite.x;
      const ay = ast.sprite.y;
      const beltIdx = ast.beltIdx;
      const richness = ast.richness;
      ast.sprite.destroy();

      this.spawnExplosion(ax, ay, 0.16);
      this.profile.minedCount += 1;
      this.profile.score += 25;
      this.advanceContracts('mining', 1);

      const dropCommodity: CommodityId =
        richness === 'crystal' ? 'crystals' : richness === 'magma' && Math.random() < 0.45 ? 'crystals' : 'ore';
      this.spawnCrate(ax, ay, 'commodity', dropCommodity, richness === 'gold' ? 2 : 1);

      // Respawn asteroid in belt later if still in same star system
      if (beltIdx >= 0) {
        const capturedSystemId = this.currentSystem.id;
        this.time.delayedCall(14000, () => {
          if (this.scene.isActive() && this.currentSystem.id === capturedSystemId) {
            this.spawnAsteroidInBelt(beltIdx);
          }
        });
      }
    }
  }

  private damageAiShip(
    ai: AiShipRuntime,
    index: number,
    dmg: number,
    byPlayer: boolean,
    killerStationId?: string
  ): void {
    ai.hp -= dmg;
    ai.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    ai.flashTimer = 0.08;
    if (byPlayer && ai.role !== 'pirate') {
      ai.hostileToPlayer = true;
      this.profile.reputation[ai.faction] = Math.max(-50, (this.profile.reputation[ai.faction] ?? 0) - 5);
    }

    if (ai.hp <= 0) {
      const ax = ai.sprite.x;
      const ay = ai.sprite.y;
      const role = ai.role;
      const isBounty = ai.isBountyTarget;
      const bountyCredits = ai.bountyCredits ?? 0;
      const bountyName = ai.bountyName;

      ai.sprite.destroy();
      ai.hpBarBg.destroy();
      ai.hpBarFill.destroy();
      ai.bountyRing?.destroy();
      ai.bountyLabel?.destroy();
      this.aiShips.splice(index, 1);

      this.spawnExplosion(ax, ay, isBounty ? 0.34 : 0.25);

      if (byPlayer) {
        this.profile.kills += 1;
        this.profile.score += isBounty ? 320 : role === 'pirate' ? 140 : 90;
        if (role === 'pirate') {
          this.profile.reputation.navy = Math.min(100, this.profile.reputation.navy + (isBounty ? 8 : 3));
          this.profile.reputation.guild = Math.min(100, this.profile.reputation.guild + (isBounty ? 6 : 2));
          this.advanceContracts('bounty', 1);
          if (isBounty && bountyCredits > 0) {
            this.profile.credits += bountyCredits;
            this.showToast(`Bounty Claimed: ${bountyName ?? 'Pirate Ace'} (+${bountyCredits} CR)!`);
          }
        } else {
          this.profile.reputation.pirates = Math.min(100, this.profile.reputation.pirates + 4);
        }
      } else if (killerStationId && role === 'pirate') {
        const ps = this.profile.playerStations.find((s) => s.id === killerStationId);
        if (ps) {
          hydratePlayerStation(ps);
          const milLv = ps.modules.military ?? 1;
          const reward = (isBounty ? 160 : 65) + milLv * 15;
          ps.piratesCleared = (ps.piratesCleared ?? 0) + 1;
          ps.defenseBountiesEarned = (ps.defenseBountiesEarned ?? 0) + reward;
          ps.pendingCredits += reward;
          ps.lastTradeNote = `Defense Grid Bounty (+${reward} CR)`;
          if (Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, ax, ay) < 1600) {
            this.showToast(`${ps.name} Defense Bounty: +${reward} CR!`);
          }
        }
      }

      // Salvage drops! Freighters drop their actual carried cargo & parts
      if (role === 'freighter' && (ai.cargo || ai.parts?.length)) {
        let offset = 0;
        for (const [cid, qty] of Object.entries(ai.cargo ?? {})) {
          if (typeof qty === 'number' && qty > 0) {
            this.spawnCrate(ax + (offset - 1) * 18, ay + ((offset % 2) - 0.5) * 16, 'commodity', cid as CommodityId, Math.min(3, qty));
            offset++;
          }
        }
        for (const pid of ai.parts ?? []) {
          this.spawnCrate(ax + offset * 16, ay - 12, 'part', undefined, 1, pid);
          offset++;
        }
      } else {
        const dropRoll = Math.random();
        if (isBounty || dropRoll < 0.35) {
          const partKeys = Object.keys(PARTS);
          const randomPart = partKeys[Math.floor(Math.random() * partKeys.length)];
          this.spawnCrate(ax, ay, 'part', undefined, 1, randomPart);
          if (isBounty) {
            this.spawnCrate(ax + 24, ay - 14, 'commodity', 'data_drive', 1);
          }
        } else if (dropRoll < 0.7) {
          this.spawnCrate(ax, ay, 'commodity', 'data_drive', 1);
        } else {
          this.spawnCrate(ax, ay, 'commodity', role === 'pirate' ? 'contraband' : 'tech', 1);
        }
      }
    }
  }

  private spawnAsteroidInBelt(beltIdx: number): void {
    const beltRt = this.beltRuntimes[beltIdx];
    const belt = beltRt?.def ?? this.currentSystem.asteroidBelts[beltIdx];
    if (!belt) return;
    const centerX = beltRt?.x ?? belt.x;
    const centerY = beltRt?.y ?? belt.y;
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * belt.radius;
    const x = centerX + Math.cos(ang) * rad;
    const y = centerY + Math.sin(ang) * rad;
    const frame =
      belt.richness === 'iron' ? 0 : belt.richness === 'gold' ? 1 : belt.richness === 'crystal' ? 2 : 3;
    const sprite = this.add
      .sprite(x, y, 'asteroids_sheet', frame)
      .setScale(0.24 + Math.random() * 0.1)
      .setDepth(8);
    const maxHp = belt.richness === 'iron' ? 40 : 55;
    const dx = x - this.currentSystem.starX;
    const dy = y - this.currentSystem.starY;
    const orbitRadius = Math.max(this.currentSystem.starRadius + 240, Math.hypot(dx, dy));
    const orbitAngle = Math.atan2(dy, dx);
    const orbitSpeed = beltRt?.orbitSpeed ?? 12 / Math.max(400, orbitRadius);
    this.asteroids.push({
      sprite,
      hp: maxHp,
      maxHp,
      richness: belt.richness,
      beltIdx,
      rotSpeed: (Math.random() - 0.5) * 0.6,
      orbitRadius,
      orbitAngle,
      orbitSpeed,
    });
  }

  private spawnCrate(
    x: number,
    y: number,
    kind: 'part' | 'commodity',
    commodity?: CommodityId,
    qty = 1,
    partId?: string
  ): void {
    const frame = kind === 'part' ? 0 : commodity === 'data_drive' ? 1 : commodity === 'contraband' ? 2 : 0;
    const sprite = this.add.sprite(x, y, 'crates_sheet', frame).setScale(0.14).setDepth(9);
    this.crates.push({ sprite, kind, commodity, qty, partId, ttl: 55 });
  }

  private canCollectCrate(c: CrateRuntime): boolean {
    if (c.kind === 'part' && c.partId) {
      return canFitInCargo(this.profile, 'part', c.partId, 1).ok;
    }
    if (c.kind === 'commodity' && c.commodity) {
      if (c.commodity === 'fuel') {
        const hull = HULLS[this.profile.hullId];
        if (ensureFuelHold(this.profile) < hull.fuelHoldCap) return true;
      }
      return canFitInCargo(this.profile, 'commodity', c.commodity, 1).ok;
    }
    return false;
  }

  private updateCrates(dt: number): void {
    this.tractorBeamGfx.clear();
    const hasTractorAux = this.stats.tractorRange > 150 && this.dockPhase === 'idle';
    const pullRange = hasTractorAux ? this.stats.tractorRange : 150;
    const basePullSpeed = hasTractorAux ? this.stats.tractorSpeed : 190;
    const isHeavyTractor = this.stats.tractorRange >= 600;

    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      c.ttl -= dt;
      c.sprite.rotation += 0.9 * dt;
      const d = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, c.sprite.x, c.sprite.y);

      // Gentle close-range pickup pull, or extended Tractor Beam pull with 16-bit energy tether
      if (d < pullRange && d > 1) {
        const allowExtendedPull = d < 150 || (hasTractorAux && this.canCollectCrate(c));
        if (allowExtendedPull) {
          const speed = hasTractorAux
            ? basePullSpeed * (1 + 0.35 * (1 - d / Math.max(1, pullRange)))
            : basePullSpeed;
          const step = Math.min(d, speed * dt);
          c.sprite.x += ((this.playerPos.x - c.sprite.x) / d) * step;
          c.sprite.y += ((this.playerPos.y - c.sprite.y) / d) * step;

          if (hasTractorAux && d >= 38) {
            const outerCol = isHeavyTractor ? 0x38bdf8 : 0x2dd4bf;
            const innerCol = isHeavyTractor ? 0xfbbf24 : 0x5eead4;
            const pulseAlpha = 0.22 + Math.sin(this.simAccum * 8 + i) * 0.06;

            // Subtle outer glow beam
            this.tractorBeamGfx.lineStyle(isHeavyTractor ? 5 : 4, outerCol, pulseAlpha);
            this.tractorBeamGfx.lineBetween(this.playerPos.x, this.playerPos.y, c.sprite.x, c.sprite.y);

            // Crisp 16-bit inner tether line
            this.tractorBeamGfx.lineStyle(1.5, innerCol, 0.55);
            this.tractorBeamGfx.lineBetween(this.playerPos.x, this.playerPos.y, c.sprite.x, c.sprite.y);

            // Inward-flowing pixel energy nodes traveling from item toward ship
            const nodeCount = d > 260 ? 3 : 2;
            for (let n = 0; n < nodeCount; n++) {
              const phase = (this.simAccum * 1.85 + n / nodeCount + i * 0.17) % 1;
              const nx = Phaser.Math.Linear(c.sprite.x, this.playerPos.x, phase);
              const ny = Phaser.Math.Linear(c.sprite.y, this.playerPos.y, phase);
              this.tractorBeamGfx.fillStyle(innerCol, 0.8);
              this.tractorBeamGfx.fillRect(Math.round(nx) - 2, Math.round(ny) - 2, 4, 4);
            }

            // Subtle 16-bit target lock bracket around pulled item
            this.tractorBeamGfx.lineStyle(1.5, outerCol, 0.45);
            this.tractorBeamGfx.strokeRect(Math.round(c.sprite.x) - 11, Math.round(c.sprite.y) - 11, 22, 22);
          }
        }
      }

      if (d < 38) {
        if (c.kind === 'part' && c.partId) {
          const fit = canFitInCargo(this.profile, 'part', c.partId, 1);
          if (fit.ok && addToCargoGrid(this.profile, 'part', c.partId, 1) > 0) {
            this.showToast(`Salvaged Part: ${PARTS[c.partId]?.name ?? c.partId}!`);
            audio.play('pickup', 0.45);
            c.sprite.destroy();
            this.crates.splice(i, 1);
            continue;
          } else if (this.cargoFullToastCooldown <= 0) {
            this.cargoFullToastCooldown = 2.2;
            this.showToast(
              fit.reason === 'mass'
                ? `Cannot Salvage ${PARTS[c.partId]?.name ?? 'Part'}: Over Mass Limit!`
                : `Cannot Salvage ${PARTS[c.partId]?.name ?? 'Part'}: No Grid Space!`
            );
          }
        } else if (c.kind === 'commodity' && c.commodity) {
          const want = c.qty ?? 1;
          if (c.commodity === 'fuel') {
            const toHold = addFuelCellsToFuelHold(this.profile, want);
            const rem = want - toHold;
            const toCargo = rem > 0 ? addToCargoGrid(this.profile, 'commodity', 'fuel', rem) : 0;
            const taken = toHold + toCargo;
            if (taken > 0) {
              const msg =
                toHold > 0 && toCargo > 0
                  ? `Collected +${toHold} Fuel Hold, +${toCargo} Cargo Hold`
                  : toHold > 0
                    ? `Stored +${toHold} Fuel Cell(s) in Fuel Hold`
                    : `Collected +${toCargo} Fuel Cell(s) in Cargo Hold`;
              this.showToast(msg);
              audio.play('pickup', 0.45);
              if (taken >= want) {
                c.sprite.destroy();
                this.crates.splice(i, 1);
                continue;
              } else {
                c.qty = want - taken;
              }
            } else if (this.cargoFullToastCooldown <= 0) {
              this.cargoFullToastCooldown = 2.2;
              const fit = canFitInCargo(this.profile, 'commodity', 'fuel', 1);
              this.showToast(
                fit.reason === 'mass'
                  ? 'Fuel & Cargo Hold Full: Over Mass Limit!'
                  : 'Fuel & Cargo Hold Full!'
              );
            }
          } else {
            const fit = canFitInCargo(this.profile, 'commodity', c.commodity, 1);
            const taken = addToCargoGrid(this.profile, 'commodity', c.commodity, want);
            if (taken > 0) {
              this.showToast(`Collected +${taken} ${COMMODITIES[c.commodity].name}`);
              audio.play('pickup', 0.45);
              if (taken >= want) {
                c.sprite.destroy();
                this.crates.splice(i, 1);
                continue;
              } else {
                c.qty = want - taken;
              }
            } else if (this.cargoFullToastCooldown <= 0) {
              this.cargoFullToastCooldown = 2.2;
              this.showToast(
                fit.reason === 'mass'
                  ? 'Cargo Full: Over Mass Limit!'
                  : 'Cargo Full: No Grid Space!'
              );
            }
          }
        }
      }

      if (c.ttl <= 0) {
        c.sprite.destroy();
        this.crates.splice(i, 1);
      }
    }
  }

  private pickNpcTradeDestination(excludeId?: string): {
    id: string;
    kind: 'station' | 'planet' | 'player_station';
    x: number;
    y: number;
  } {
    const candidates: Array<{ id: string; kind: 'station' | 'planet' | 'player_station'; x: number; y: number }> = [
      ...this.stations.map((s) => ({ id: s.def.id, kind: 'station' as const, x: s.x, y: s.y })),
      ...this.planets.map((p) => ({ id: p.def.id, kind: 'planet' as const, x: p.def.x, y: p.def.y })),
    ];
    for (const ps of this.playerStations) {
      const weight = (ps.def.modules.trade ?? 0) > 0 || this.playerStationHasActiveTrade(ps.def) ? 3 : 1;
      for (let w = 0; w < weight; w++) {
        candidates.push({ id: ps.def.id, kind: 'player_station', x: ps.x, y: ps.y });
      }
    }
    const filtered = candidates.filter((c) => c.id !== excludeId);
    const pool = filtered.length > 0 ? filtered : candidates;
    if (pool.length === 0) {
      return { id: this.currentSystem.warpGate.id, kind: 'station', x: this.currentSystem.warpGate.x, y: this.currentSystem.warpGate.y };
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private resolveTradeDestCoords(ai: AiShipRuntime): { x: number; y: number } {
    if (ai.tradeDestKind === 'station') {
      const st = this.stations.find((s) => s.def.id === ai.tradeDestId);
      if (st) {
        const pt = this.getStationDockPoint(st);
        return { x: pt.x, y: pt.y };
      }
    } else if (ai.tradeDestKind === 'player_station') {
      const ps = this.playerStations.find((s) => s.def.id === ai.tradeDestId);
      if (ps) {
        const pt = this.getPlayerStationDockPoint(ps);
        return { x: pt.x, y: pt.y };
      }
    } else if (ai.tradeDestKind === 'planet') {
      const pl = this.planets.find((p) => p.def.id === ai.tradeDestId);
      if (pl) {
        return { x: pl.def.x, y: pl.def.y };
      }
    }
    return { x: ai.targetX, y: ai.targetY };
  }

  private executeNpcTradeAtHub(ai: AiShipRuntime): void {
    if (ai.tradeDestKind === 'player_station') {
      const psRt = this.playerStations.find((s) => s.def.id === ai.tradeDestId);
      if (psRt) {
        this.executeNpcTradeAtPlayerStation(ai, psRt);
      }
      return;
    }

    const hub =
      ai.tradeDestKind === 'station'
        ? this.stations.find((s) => s.def.id === ai.tradeDestId)?.def
        : this.planets.find((p) => p.def.id === ai.tradeDestId)?.def;
    if (!hub) return;

    const cargo = ai.cargo ?? (ai.cargo = {});
    ai.credits = ai.credits ?? 3500;
    ai.parts = ai.parts ?? [];

    // 1. Sell carried commodities to hub (lowers local price slightly as supply grows)
    let soldAny = false;
    for (const [cidKey, qty] of Object.entries(cargo)) {
      const cid = cidKey as CommodityId;
      if (!qty || qty <= 0) continue;
      const mult = hub.priceMults[cid] ?? 1.0;
      if (mult >= 0.88 || Math.random() < 0.45) {
        const unitVal = Math.round((COMMODITIES[cid]?.basePrice ?? 50) * mult);
        ai.credits += unitVal * qty;
        delete cargo[cid];
        hub.priceMults[cid] = Math.max(0.55, Math.round((mult - 0.04) * 100) / 100);
        soldAny = true;
      }
    }

    // 2. Deliver any carried equipment part / drone into the hub's shop stock
    if (ai.parts.length > 0) {
      const pid = ai.parts.shift()!;
      if (PARTS[pid] && !hub.stockParts.includes(pid) && hub.stockParts.length < 13) {
        hub.stockParts.push(pid);
        ai.credits += Math.round(PARTS[pid].price * 0.75);
      }
    }

    // 3. Buy cheap local commodities from hub to haul to next destination
    const tradeable: CommodityId[] = ['ore', 'crystals', 'fuel', 'tech', 'luxury', 'machinery'];
    const sortedCheap = [...tradeable].sort((a, b) => (hub.priceMults[a] ?? 1) - (hub.priceMults[b] ?? 1));
    const buyCid = sortedCheap[0];
    if (buyCid) {
      const mult = hub.priceMults[buyCid] ?? 1.0;
      const buyQty = 2 + Math.floor(Math.random() * 3);
      const cost = Math.round((COMMODITIES[buyCid]?.basePrice ?? 40) * mult * buyQty);
      if (ai.credits >= cost) {
        ai.credits -= cost;
        cargo[buyCid] = (cargo[buyCid] ?? 0) + buyQty;
        hub.priceMults[buyCid] = Math.min(1.65, Math.round((mult + 0.03) * 100) / 100);
      }
    }

    // 4. Occasionally pick up a local spare part or drone to supply another hub
    if (ai.parts.length === 0 && hub.stockParts.length > 0 && Math.random() < 0.4) {
      const pick = hub.stockParts[Math.floor(Math.random() * hub.stockParts.length)];
      if (pick) ai.parts.push(pick);
    }

    if (soldAny) {
      this.spawnImpactSparks(ai.sprite.x, ai.sprite.y, 0x2dd4bf, 5);
    }
  }

  private executeNpcTradeAtPlayerStation(ai: AiShipRuntime, psRt: PlayerStationRuntime): void {
    const ps = psRt.def;
    hydratePlayerStation(ps);
    const cargo = ai.cargo ?? (ai.cargo = {});
    ai.credits = ai.credits ?? 3500;
    ai.parts = ai.parts ?? [];

    const notes: string[] = [];
    let traded = false;

    // 1. NPC sells carried cargo or trade shipment to station buy orders
    const getTotalStored = () =>
      Object.values(ps.storedResources).reduce((a, b) => a + (b ?? 0), 0);

    // Ensure passing traders occasionally carry items matching active buy orders
    for (const cid of Object.keys(COMMODITIES) as CommodityId[]) {
      const ord = ps.commodityOrders?.[cid];
      if (!ord?.buyEnabled) continue;
      if ((cargo[cid] ?? 0) <= 0 && Math.random() < 0.55) {
        cargo[cid] = 1 + Math.floor(Math.random() * 3);
      }
    }

    for (const [cidKey, qty] of Object.entries(cargo)) {
      const cid = cidKey as CommodityId;
      if (!qty || qty <= 0) continue;
      const ord = ps.commodityOrders?.[cid];
      if (!ord?.buyEnabled) continue;
      const minFair = Math.round((COMMODITIES[cid]?.basePrice ?? 40) * 0.65);
      if (ord.buyPrice < minFair) continue;
      const space = Math.max(0, ps.storageCap - getTotalStored());
      const affordable = Math.floor((ps.operatingFund ?? 0) / Math.max(1, ord.buyPrice));
      const sellQty = Math.min(qty, space, affordable, 4);
      if (sellQty <= 0) continue;

      const totalCost = sellQty * ord.buyPrice;
      ps.operatingFund = (ps.operatingFund ?? 0) - totalCost;
      ps.storedResources[cid] = (ps.storedResources[cid] ?? 0) + sellQty;
      cargo[cid] = qty - sellQty;
      if ((cargo[cid] ?? 0) <= 0) delete cargo[cid];
      ai.credits += totalCost;
      notes.push(`Bought ${sellQty}× ${COMMODITIES[cid].name} (-${totalCost} CR)`);
      traded = true;
    }

    // NPC sells carried equipment part to station buy orders
    if (ai.parts.length > 0) {
      const pid = ai.parts[0];
      const ord = ps.partOrders?.[pid];
      const part = PARTS[pid];
      if (part && ord?.buyEnabled && ord.buyPrice >= Math.round(part.price * 0.55)) {
        if ((ps.operatingFund ?? 0) >= ord.buyPrice) {
          ai.parts.shift();
          ps.operatingFund = (ps.operatingFund ?? 0) - ord.buyPrice;
          ps.storedParts![pid] = (ps.storedParts![pid] ?? 0) + 1;
          ai.credits += ord.buyPrice;
          notes.push(`Bought ${part.name} (-${ord.buyPrice} CR)`);
          traded = true;
        }
      }
    }

    // 2. NPC buys commodities stocked at player station
    for (const cid of Object.keys(COMMODITIES) as CommodityId[]) {
      const avail = ps.storedResources[cid] ?? 0;
      if (avail <= 0) continue;
      const ord = ps.commodityOrders?.[cid];
      if (!ord?.sellEnabled) continue;
      const maxFair = Math.round((COMMODITIES[cid]?.basePrice ?? 40) * 1.45);
      if (ord.sellPrice > maxFair) continue;
      const maxAfford = Math.floor(ai.credits / Math.max(1, ord.sellPrice));
      const buyQty = Math.min(avail, maxAfford, 2 + Math.floor(Math.random() * 4));
      if (buyQty <= 0) continue;

      const revenue = buyQty * ord.sellPrice;
      ps.storedResources[cid] = avail - buyQty;
      if ((ps.storedResources[cid] ?? 0) <= 0) delete ps.storedResources[cid];
      ps.pendingCredits += revenue;
      ai.credits -= revenue;
      cargo[cid] = (cargo[cid] ?? 0) + buyQty;
      notes.push(`Sold ${buyQty}× ${COMMODITIES[cid].name} (+${revenue} CR)`);
      traded = true;
      break;
    }

    // 3. NPC buys stocked equipment parts from player station
    for (const [pid, qty] of Object.entries(ps.storedParts ?? {})) {
      if (qty <= 0) continue;
      const part = PARTS[pid];
      const ord = ps.partOrders?.[pid] ?? getDefaultPartOrder(pid);
      if (!part || !ord.sellEnabled) continue;
      if (ord.sellPrice > Math.round(part.price * 1.35)) continue;
      if (ai.credits < ord.sellPrice) continue;

      ps.storedParts![pid] = qty - 1;
      if (ps.storedParts![pid] <= 0) delete ps.storedParts![pid];
      ps.pendingCredits += ord.sellPrice;
      ai.credits -= ord.sellPrice;
      ai.parts.push(pid);
      notes.push(`Sold ${part.name} (+${ord.sellPrice} CR)`);
      traded = true;
      break;
    }

    // 4. NPC buys manufactured ship hulls from player station hangar
    for (const hid of Object.keys(HULLS) as HullId[]) {
      const qty = ps.storedHulls?.[hid] ?? 0;
      if (qty <= 0) continue;
      const ord = ps.hullOrders?.[hid] ?? getDefaultHullOrder(hid);
      const hullVal = getHullMarketValue(hid);
      if (!ord.sellEnabled || ord.sellPrice > Math.round(hullVal * 1.35)) continue;
      // Freighter convoy brokers carry sufficient credit line for hulls
      ps.storedHulls![hid] = qty - 1;
      if ((ps.storedHulls![hid] ?? 0) <= 0) delete ps.storedHulls![hid];
      ps.pendingCredits += ord.sellPrice;
      notes.push(`Sold ${HULLS[hid].name} Hull (+${ord.sellPrice} CR)`);
      traded = true;
      break;
    }

    if (traded) {
      ps.lastTradeNote = notes[0];
      this.spawnImpactSparks(ai.sprite.x, ai.sprite.y, 0x4ade80, 7);
      if (this.screenState === 'player_station' && this.dockedPlayerStationId === ps.id) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          this.refreshOpenModal();
        }
      }
      this.saveNow();
    }
  }

  private spawnAiShip(
    role: 'freighter' | 'patrol' | 'pirate',
    x: number,
    y: number,
    homeStationId?: string,
    overrideDest?: { id: string; kind: 'station' | 'planet' | 'player_station'; x: number; y: number }
  ): void {
    const key = role === 'freighter' ? 'ship_freighter' : role === 'patrol' ? 'ship_patrol' : 'ship_pirate';
    const faction: FactionId = role === 'freighter' ? 'guild' : role === 'patrol' ? 'navy' : 'pirates';
    const sprite = this.add.image(x, y, key).setScale(role === 'freighter' ? 0.28 : 0.24).setDepth(11);
    const hpBarBg = this.add.rectangle(x, y - 34, 40, 5, 0x090d1a).setDepth(12);
    const hpBarFill = this.add
      .rectangle(x, y - 34, 40, 5, role === 'pirate' ? 0xf43f5e : role === 'patrol' ? 0x38bdf8 : 0x4ade80)
      .setDepth(13);
    const maxHp = role === 'freighter' ? 120 : role === 'patrol' ? 95 : 75;
    const dest = overrideDest ?? this.pickNpcTradeDestination();

    // Seed initial manifest for living NPC freighters
    const initialCargo: Partial<Record<CommodityId, number>> | undefined =
      role === 'freighter'
        ? (() => {
            const pool: CommodityId[] = ['ore', 'crystals', 'fuel', 'tech', 'luxury'];
            const c1 = pool[Math.floor(Math.random() * pool.length)];
            return { [c1]: 2 + Math.floor(Math.random() * 3) };
          })()
        : undefined;
    const initialParts =
      role === 'freighter' && Math.random() < 0.45
        ? [['dr_mining', 'dr_combat', 'dr_repair', 'wp_repeater', 'sup_scanner', 'en_afterburner'][Math.floor(Math.random() * 6)]]
        : undefined;

    this.aiShips.push({
      role,
      faction,
      sprite,
      hpBarBg,
      hpBarFill,
      hp: maxHp,
      maxHp,
      speed: role === 'freighter' ? 140 : role === 'patrol' ? 235 : 225,
      fireCooldown: 0.5,
      targetX: dest.x,
      targetY: dest.y,
      hostileToPlayer: role === 'pirate' && (this.profile.reputation.pirates ?? 0) < 20,
      flashTimer: 0,
      homeStationId,
      tradeDestId: role === 'freighter' ? dest.id : undefined,
      tradeDestKind: role === 'freighter' ? dest.kind : undefined,
      tradeState: role === 'freighter' ? 'transit' : undefined,
      tradeTimer: 0,
      cargo: initialCargo,
      parts: initialParts,
      credits: role === 'freighter' ? 2800 + Math.floor(Math.random() * 1400) : undefined,
    });
  }

  private spawnBountyTarget(x: number, y: number): void {
    const names = [
      'Dread Captain Vex',
      'Corsair Ace Krag',
      'Ironjaw Vance',
      'Red-Belt Kestrel',
      'Void-Reaver Solis',
    ];
    const bountyName = names[Math.floor(Math.random() * names.length)];
    const bountyCredits = 360 + Math.floor(Math.random() * 220);

    const sprite = this.add.image(x, y, 'ship_pirate').setScale(0.30).setTint(0xfbbf24).setDepth(11);
    const hpBarBg = this.add.rectangle(x, y - 40, 52, 6, 0x090d1a).setDepth(12);
    const hpBarFill = this.add.rectangle(x, y - 40, 52, 6, 0xfbbf24).setDepth(13);
    const bountyRing = this.add
      .circle(x, y, 36, 0xf43f5e, 0.06)
      .setStrokeStyle(2, 0xfbbf24, 0.85)
      .setDepth(10);
    const bountyLabel = this.add
      .text(x, y + 36, `BOUNTY: ${bountyName.toUpperCase()}`, {
        fontFamily: 'Silkscreen',
        fontSize: '10px',
        color: '#fde68a',
        stroke: '#040711',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(13);

    const maxHp = 165;
    const belt = this.beltRuntimes[0];
    this.aiShips.push({
      role: 'pirate',
      faction: 'pirates',
      sprite,
      hpBarBg,
      hpBarFill,
      hp: maxHp,
      maxHp,
      speed: 245,
      fireCooldown: 0.45,
      targetX: belt?.x ?? this.currentSystem.warpGate.x,
      targetY: belt?.y ?? this.currentSystem.warpGate.y,
      hostileToPlayer: true,
      flashTimer: 0,
      isBountyTarget: true,
      bountyCredits,
      bountyName,
      bountyRing,
      bountyLabel,
    });
  }

  private updateAiShips(dt: number): void {
    const carryingIllegal = (this.profile.cargo.contraband ?? 0) > 0;
    const playerCloaked = this.cloakTimer > 0;

    for (let i = this.aiShips.length - 1; i >= 0; i--) {
      const ai = this.aiShips[i];
      if (ai.flashTimer > 0) {
        ai.flashTimer -= dt;
        if (ai.flashTimer <= 0) {
          if (ai.isBountyTarget) {
            ai.sprite.setTint(0xfbbf24).setTintMode(Phaser.TintModes.MULTIPLY);
          } else {
            ai.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
          }
        }
      }
      if (ai.fireCooldown > 0) ai.fireCooldown -= dt;

      const distPlayer = Phaser.Math.Distance.Between(ai.sprite.x, ai.sprite.y, this.playerPos.x, this.playerPos.y);

      // Navy patrol scans for contraband if not cloaked (player-station patrols never turn hostile)
      if (
        ai.role === 'patrol' &&
        !ai.homeStationId &&
        this.screenState === 'playing' &&
        this.dockPhase === 'idle' &&
        !playerCloaked &&
        distPlayer < 360
      ) {
        if (carryingIllegal || (this.profile.reputation.navy ?? 0) <= -15) {
          ai.hostileToPlayer = true;
        }
      }

      // Living NPC freighter docked/landed trade behavior
      if (ai.role === 'freighter' && ai.tradeState === 'docked') {
        const destPt = this.resolveTradeDestCoords(ai);
        ai.sprite.x = Phaser.Math.Linear(ai.sprite.x, destPt.x, Math.min(1, 6 * dt));
        ai.sprite.y = Phaser.Math.Linear(ai.sprite.y, destPt.y, Math.min(1, 6 * dt));
        if (ai.tradeDestKind === 'planet') {
          ai.sprite.setScale(0.16);
        }
        ai.tradeTimer = (ai.tradeTimer ?? 0) - dt;
        if ((ai.tradeTimer ?? 0) <= 0) {
          this.executeNpcTradeAtHub(ai);
          ai.sprite.setScale(0.28);
          ai.tradeState = 'transit';
          const next = this.pickNpcTradeDestination(ai.tradeDestId);
          ai.tradeDestId = next.id;
          ai.tradeDestKind = next.kind;
          ai.targetX = next.x;
          ai.targetY = next.y;
        }

        ai.hpBarBg.setPosition(ai.sprite.x, ai.sprite.y - 34);
        ai.hpBarFill.setPosition(ai.sprite.x - (20 * (1 - ai.hp / ai.maxHp)), ai.sprite.y - 34);
        ai.hpBarFill.width = Math.max(0, 40 * (ai.hp / ai.maxHp));
        continue;
      }

      let chaseX = ai.targetX;
      let chaseY = ai.targetY;
      let combatTarget: { x: number; y: number } | null = null;
      const canTargetPlayer = this.screenState === 'playing' && this.dockPhase === 'idle' && !playerCloaked;

      if (ai.role === 'freighter' && ai.tradeDestId) {
        const liveDest = this.resolveTradeDestCoords(ai);
        chaseX = liveDest.x;
        chaseY = liveDest.y;
        ai.targetX = liveDest.x;
        ai.targetY = liveDest.y;
      }

      if (ai.role === 'pirate' && canTargetPlayer && ai.hostileToPlayer && distPlayer < 680) {
        chaseX = this.playerPos.x;
        chaseY = this.playerPos.y;
        combatTarget = { x: this.playerPos.x, y: this.playerPos.y };
      } else if (ai.role === 'patrol') {
        if (ai.hostileToPlayer && !ai.homeStationId && canTargetPlayer && distPlayer < 650) {
          chaseX = this.playerPos.x;
          chaseY = this.playerPos.y;
          combatTarget = { x: this.playerPos.x, y: this.playerPos.y };
        } else {
          // Hunt nearby pirates
          const range = ai.homeStationId ? 950 : 620;
          const pirate = this.aiShips.find(
            (other) => other.role === 'pirate' && Phaser.Math.Distance.Between(ai.sprite.x, ai.sprite.y, other.sprite.x, other.sprite.y) < range
          );
          if (pirate) {
            chaseX = pirate.sprite.x;
            chaseY = pirate.sprite.y;
            combatTarget = { x: pirate.sprite.x, y: pirate.sprite.y };
          } else if (ai.homeStationId) {
            const home = this.playerStations.find((ps) => ps.def.id === ai.homeStationId);
            if (home) {
              const orbitAng = (this.simAccum * 0.45 + i * 1.9) % (Math.PI * 2);
              chaseX = home.x + Math.cos(orbitAng) * 230;
              chaseY = home.y + Math.sin(orbitAng) * 230;
            }
          }
        }
      } else if (ai.role === 'freighter' && ai.hostileToPlayer && canTargetPlayer && distPlayer < 520) {
        combatTarget = { x: this.playerPos.x, y: this.playerPos.y };
      }

      const dDest = Phaser.Math.Distance.Between(ai.sprite.x, ai.sprite.y, chaseX, chaseY);
      const arrivalRadius = ai.role === 'freighter' && ai.tradeDestKind === 'planet' ? 95 : 44;
      if (ai.role === 'freighter' && !combatTarget && dDest < arrivalRadius) {
        ai.tradeState = 'docked';
        ai.tradeTimer = 3.2;
      } else if (dDest < 90 && !combatTarget && !ai.homeStationId && ai.role !== 'freighter') {
        const next = this.pickNpcTradeDestination();
        ai.targetX = next.x;
        ai.targetY = next.y;
      }

      const desiredAngle = Math.atan2(chaseY - ai.sprite.y, chaseX - ai.sprite.x);
      const diff = Phaser.Math.Angle.Wrap(desiredAngle - ai.sprite.rotation);
      ai.sprite.rotation = Phaser.Math.Angle.Wrap(ai.sprite.rotation + diff * Math.min(1, 4.5 * dt));

      const moveSpeed = combatTarget && dDest < 240 ? ai.speed * 0.45 : ai.speed;
      ai.sprite.x += Math.cos(ai.sprite.rotation) * moveSpeed * dt;
      ai.sprite.y += Math.sin(ai.sprite.rotation) * moveSpeed * dt;

      // Keep AI out of massive planet cores & central star (unless freighter is landing at that planet)
      for (const pl of this.planets) {
        if (ai.role === 'freighter' && ai.tradeDestKind === 'planet' && ai.tradeDestId === pl.def.id) continue;
        const dx = ai.sprite.x - pl.def.x;
        const dy = ai.sprite.y - pl.def.y;
        const d = Math.hypot(dx, dy);
        if (d < pl.def.radiusPx + 45 && d > 0.1) {
          ai.sprite.x = pl.def.x + (dx / d) * (pl.def.radiusPx + 45);
          ai.sprite.y = pl.def.y + (dy / d) * (pl.def.radiusPx + 45);
        }
      }
      {
        const dx = ai.sprite.x - this.currentSystem.starX;
        const dy = ai.sprite.y - this.currentSystem.starY;
        const d = Math.hypot(dx, dy);
        if (d < this.currentSystem.starRadius + 50 && d > 0.1) {
          ai.sprite.x = this.currentSystem.starX + (dx / d) * (this.currentSystem.starRadius + 50);
          ai.sprite.y = this.currentSystem.starY + (dy / d) * (this.currentSystem.starRadius + 50);
        }
      }

      const barW = ai.isBountyTarget ? 52 : 40;
      const barYOff = ai.isBountyTarget ? 40 : 34;
      ai.hpBarBg.setPosition(ai.sprite.x, ai.sprite.y - barYOff);
      ai.hpBarFill.setPosition(ai.sprite.x - ((barW / 2) * (1 - ai.hp / ai.maxHp)), ai.sprite.y - barYOff);
      ai.hpBarFill.width = Math.max(0, barW * (ai.hp / ai.maxHp));
      if (ai.bountyRing) {
        ai.bountyRing.setPosition(ai.sprite.x, ai.sprite.y);
        ai.bountyRing.setScale(1 + Math.sin(this.simAccum * 4) * 0.08);
      }
      if (ai.bountyLabel) {
        ai.bountyLabel.setPosition(ai.sprite.x, ai.sprite.y + 36);
      }

      if (combatTarget && ai.fireCooldown <= 0 && dDest < 480) {
        ai.fireCooldown = ai.isBountyTarget ? 0.65 : ai.role === 'pirate' ? 0.95 : 0.75;
        const aim = Math.atan2(combatTarget.y - ai.sprite.y, combatTarget.x - ai.sprite.x);
        const owner = ai.role === 'patrol' && !ai.hostileToPlayer ? 'patrol' : 'enemy';
        const col = owner === 'patrol' ? 0x38bdf8 : ai.isBountyTarget ? 0xfbbf24 : 0xf43f5e;
        const rect = this.add.rectangle(ai.sprite.x, ai.sprite.y, 12, 4, col).setRotation(aim).setDepth(12);
        this.bullets.push({
          sprite: rect,
          vx: Math.cos(aim) * 520,
          vy: Math.sin(aim) * 520,
          damage: ai.isBountyTarget ? 15 : ai.role === 'pirate' ? 11 : 14,
          owner,
          ownerStationId: owner === 'patrol' ? ai.homeStationId : undefined,
          ttl: 1.4,
        });
      }
    }
  }

  private spawnEmergencyBeacon(): void {
    const sysSize = getSystemWorldSize(this.currentSystem);
    const angle = Math.random() * Math.PI * 2;
    const x = Phaser.Math.Clamp(this.playerPos.x + Math.cos(angle) * 1150, 300, sysSize - 300);
    const y = Phaser.Math.Clamp(this.playerPos.y + Math.sin(angle) * 1150, 300, sysSize - 300);
    const ring = this.add.circle(x, y, 42, 0xfbbf24, 0.14).setStrokeStyle(2, 0xfbbf24, 0.85).setDepth(7);
    const label = this.add
      .text(x, y + 54, 'DISTRESS BEACON', {
        fontFamily: 'Silkscreen',
        fontSize: '11px',
        color: '#fde68a',
        stroke: '#040711',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(7);
    this.beacons.push({
      x,
      y,
      ring,
      label,
      kind: Math.random() < 0.5 ? 'salvage' : 'ambush',
      ttl: 50,
    });
    this.showToast('Emergency Distress Beacon Detected on Radar!');
  }

  private updateBeacons(dt: number): void {
    for (let i = this.beacons.length - 1; i >= 0; i--) {
      const b = this.beacons[i];
      b.ttl -= dt;
      b.ring.setScale(1 + Math.sin(this.simAccum * 5) * 0.16);
      const d = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, b.x, b.y);
      if (d < 130) {
        if (b.kind === 'salvage') {
          this.spawnCrate(b.x - 25, b.y, 'commodity', 'tech', 2);
          this.spawnCrate(b.x + 25, b.y, 'commodity', 'data_drive', 1);
          this.showToast('Disabled Freighter Found! Salvage crates deployed.');
        } else {
          this.spawnAiShip('pirate', b.x - 160, b.y - 110);
          this.spawnAiShip('pirate', b.x + 160, b.y + 110);
          this.spawnCrate(b.x, b.y, 'commodity', 'contraband', 2);
          this.showToast('Pirate Ambush! Defeat raiders for contraband loot!');
        }
        b.ring.destroy();
        b.label.destroy();
        this.beacons.splice(i, 1);
        continue;
      }
      if (b.ttl <= 0) {
        b.ring.destroy();
        b.label.destroy();
        this.beacons.splice(i, 1);
      }
    }
  }

  private spawnThrusterSpark(boosting: boolean): void {
    const hull = HULLS[this.profile.hullId];
    const cos = Math.cos(this.playerPos.rot);
    const sin = Math.sin(this.playerPos.rot);
    for (const m of hull.thrusterMounts) {
      const sx = this.playerPos.x + m.x * cos - m.y * sin;
      const sy = this.playerPos.y + m.x * sin + m.y * cos;
      const col = boosting ? 0xfbbf24 : this.stats.thrusterColor;
      const rect = this.add.rectangle(sx, sy, boosting ? 6 : 4, boosting ? 6 : 4, col).setDepth(10);
      this.sparks.push({
        rect,
        vx: -cos * (90 + Math.random() * 60) + (Math.random() - 0.5) * 35,
        vy: -sin * (90 + Math.random() * 60) + (Math.random() - 0.5) * 35,
        life: 0.26,
        maxLife: 0.26,
      });
    }
  }

  private spawnImpactSparks(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      const rect = this.add.rectangle(x, y, 4, 4, color).setDepth(16);
      this.sparks.push({
        rect,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.28,
        maxLife: 0.28,
      });
    }
  }

  private spawnExplosion(x: number, y: number, scale: number): void {
    audio.play('explosion', 0.55);
    const exp = this.add.sprite(x, y, 'explosion_sheet', 0).setScale(scale).setDepth(18);
    exp.play('anim_explosion');
    exp.once('animationcomplete', () => exp.destroy());
  }

  public toggleDampener(): void {
    if (!this.stats.hasDampener) {
      this.showToast('No Inertial Dampener equipped!');
      return;
    }
    this.profile.dampenerActive = !this.profile.dampenerActive;
    audio.play('click', 0.4);
    this.showToast(this.profile.dampenerActive ? 'Inertial Dampener: ON (Arcade)' : 'Inertial Dampener: OFF (Newtonian)');
  }

  public toggleOrbit(): void {
    if (this.orbitingPlanetId) {
      const pl = this.planets.find((p) => p.def.id === this.orbitingPlanetId);
      const tiers: OrbitTierId[] = ['low', 'mid', 'high'];
      if (!pl || this.orbitCycleCount >= 2) {
        this.orbitingPlanetId = null;
        this.orbitingTier = null;
        this.orbitCycleCount = 0;
        audio.play('click', 0.4);
        this.showToast('Left Planetary Orbit');
        return;
      }
      const curIdx = tiers.indexOf(this.orbitingTier ?? 'mid');
      const nextIdx = (((curIdx + this.orbitCycleDir) % 3) + 3) % 3;
      const nextTier = tiers[nextIdx];
      this.orbitingTier = nextTier;
      this.orbitCycleCount += 1;
      audio.play('dock', 0.35);
      const occ = getOrbitSlotOccupant(this.currentSystem, this.profile.playerStations, pl.def.id, nextTier);
      const slotInfo = occ ? `Slot: ${occ.station.name}` : 'Empty Slot — [B] Build Station';
      this.showToast(`${pl.def.name}: ${nextTier.toUpperCase()} ORBIT (${slotInfo})`);
      return;
    }

    if (this.nearbyPlanet) {
      const pl = this.nearbyPlanet;
      const startTier: OrbitTierId = this.nearbyOrbitTier?.tier ?? 'mid';
      const dx = this.playerPos.x - pl.def.x;
      const dy = this.playerPos.y - pl.def.y;
      const tangCross = dx * this.playerPos.vy - dy * this.playerPos.vx;
      this.orbitDirection = tangCross < 0 ? -1 : 1;
      this.orbitingPlanetId = pl.def.id;
      this.orbitingTier = startTier;
      this.orbitCurrentRadius = Math.hypot(dx, dy);
      this.orbitCycleCount = 0;
      this.orbitCycleDir = startTier === 'high' ? -1 : 1;
      audio.play('dock', 0.4);
      const occ = getOrbitSlotOccupant(this.currentSystem, this.profile.playerStations, pl.def.id, startTier);
      const slotInfo = occ ? occ.station.name : 'Empty Slot — [B] Build';
      this.showToast(
        `Locked ${pl.def.name} ${startTier.toUpperCase()} Orbit (${slotInfo}) • [O] Cycle`
      );
    } else {
      this.showToast('Fly closer to a Planet to enter Orbit!');
    }
  }

  public setOrbitTier(tier: OrbitTierId): void {
    const pl = this.orbitingPlanetId
      ? this.planets.find((p) => p.def.id === this.orbitingPlanetId) ?? this.nearbyPlanet
      : this.nearbyPlanet;
    if (!pl) {
      this.showToast('Fly closer to a Planet to select an Orbital Tier!');
      return;
    }
    const dx = this.playerPos.x - pl.def.x;
    const dy = this.playerPos.y - pl.def.y;
    if (this.orbitingPlanetId !== pl.def.id) {
      const tangCross = dx * this.playerPos.vy - dy * this.playerPos.vx;
      this.orbitDirection = tangCross < 0 ? -1 : 1;
      this.orbitCurrentRadius = Math.hypot(dx, dy);
    }
    this.orbitingPlanetId = pl.def.id;
    this.orbitingTier = tier;
    this.orbitCycleCount = 0;
    this.orbitCycleDir = tier === 'high' ? -1 : 1;
    audio.play('dock', 0.4);
    const occ = getOrbitSlotOccupant(this.currentSystem, this.profile.playerStations, pl.def.id, tier);
    const slotInfo = occ ? `Occupied: ${occ.station.name}` : 'Empty Slot — [B] Build Station';
    this.showToast(`${pl.def.name} • ${tier.toUpperCase()} ORBIT (${slotInfo})`);
  }

  private canBuildDeepSpaceAt(x: number, y: number): { ok: boolean; reason?: string } {
    if (
      Phaser.Math.Distance.Between(x, y, this.currentSystem.starX, this.currentSystem.starY) <
      this.currentSystem.starRadius + 160
    ) {
      return { ok: false, reason: 'Too close to Central Star to deploy station!' };
    }
    if (
      Phaser.Math.Distance.Between(x, y, this.currentSystem.warpGate.x, this.currentSystem.warpGate.y) <
      230
    ) {
      return { ok: false, reason: 'Too close to Warp Gate hyperlane!' };
    }
    for (const st of this.stations) {
      if (Phaser.Math.Distance.Between(x, y, st.x, st.y) < 220) {
        return { ok: false, reason: `Too close to ${st.def.name}!` };
      }
    }
    for (const ps of this.playerStations) {
      if (Phaser.Math.Distance.Between(x, y, ps.x, ps.y) < 240) {
        return { ok: false, reason: `Too close to ${ps.def.name}!` };
      }
    }
    return { ok: true };
  }

  public tryBuildStation(): void {
    if (this.screenState !== 'playing') return;
    const pl = this.orbitingPlanetId
      ? this.planets.find((p) => p.def.id === this.orbitingPlanetId) ?? this.nearbyPlanet
      : this.nearbyPlanet;

    if (!pl) {
      // Deep space station deployment outside planetary influence
      const check = this.canBuildDeepSpaceAt(this.playerPos.x, this.playerPos.y);
      if (!check.ok) {
        this.showToast(check.reason ?? 'Clear nearby structures before deploying!');
        return;
      }
      this.screenState = 'build_station';
      this.buildTarget = { kind: 'deep_space', x: this.playerPos.x, y: this.playerPos.y };
      this.playerPos.vx = 0;
      this.playerPos.vy = 0;
      audio.play('click', 0.4);
      this.syncTouchControls();
      this.overlays.showBuildStation(
        {
          kind: 'deep_space',
          system: this.currentSystem,
          x: this.playerPos.x,
          y: this.playerPos.y,
        },
        this.profile
      );
      return;
    }

    const tiers = getPlanetOrbitTiers(pl.def);
    const targetTier: OrbitTierId = this.orbitingTier ?? this.nearbyOrbitTier?.tier ?? 'mid';
    const occ = getOrbitSlotOccupant(this.currentSystem, this.profile.playerStations, pl.def.id, targetTier);
    if (occ) {
      const freeTier = tiers.find(
        (t) => !getOrbitSlotOccupant(this.currentSystem, this.profile.playerStations, pl.def.id, t.tier)
      );
      if (occ.kind === 'player' && this.nearbyPlayerStation?.def.id === occ.station.id) {
        this.tryDockOrLand();
        return;
      }
      this.showToast(
        freeTier
          ? `${targetTier.toUpperCase()} Orbit occupied by ${occ.station.name}. Press [${freeTier.tier === 'low' ? '1' : freeTier.tier === 'mid' ? '2' : '3'}] for free ${freeTier.shortLabel} Orbit!`
          : `All 3 orbital slots around ${pl.def.name} are occupied!`
      );
      return;
    }

    const tierDef = tiers.find((t) => t.tier === targetTier) ?? tiers[1];
    this.screenState = 'build_station';
    this.buildTarget = { kind: 'orbit', planetId: pl.def.id, tier: targetTier };
    this.playerPos.vx = 0;
    this.playerPos.vy = 0;
    audio.play('click', 0.4);
    this.syncTouchControls();
    this.overlays.showBuildStation({ kind: 'orbit', planet: pl.def, tier: tierDef }, this.profile);
  }

  private buildPlayerStation(
    target:
      | { kind: 'orbit'; planetId: string; tier: OrbitTierId }
      | { kind: 'deep_space'; x: number; y: number },
    name: string,
    moduleId: StationModuleId,
    useMaterials: boolean
  ): void {
    let planet: PlanetDef | undefined;
    let orbitAngle = 0;

    if (target.kind === 'orbit') {
      planet = findPlanetById(target.planetId);
      if (!planet) return;
      const occ = getOrbitSlotOccupant(
        this.currentSystem,
        this.profile.playerStations,
        target.planetId,
        target.tier
      );
      if (occ) {
        this.showToast(`Orbit already occupied by ${occ.station.name}!`);
        return;
      }
      orbitAngle = Math.atan2(this.playerPos.y - planet.y, this.playerPos.x - planet.x);
    } else {
      const check = this.canBuildDeepSpaceAt(target.x, target.y);
      if (!check.ok) {
        this.showToast(check.reason ?? 'Cannot deploy here!');
        return;
      }
    }

    const mod = STATION_MODULES[moduleId];
    const ore = this.profile.cargo.ore ?? 0;
    const crystals = this.profile.cargo.crystals ?? 0;
    if (useMaterials) {
      if (
        this.profile.credits < mod.matCreditCost ||
        ore < mod.matOreCost ||
        crystals < mod.matCrystalCost
      ) {
        return;
      }
      this.profile.credits -= mod.matCreditCost;
      if (mod.matOreCost > 0) {
        removeCommodityFromCargoGrid(this.profile, 'ore', mod.matOreCost);
      }
      if (mod.matCrystalCost > 0) {
        removeCommodityFromCargoGrid(this.profile, 'crystals', mod.matCrystalCost);
      }
    } else {
      if (this.profile.credits < mod.buildCreditCost) return;
      this.profile.credits -= mod.buildCreditCost;
    }

    const isDeep = target.kind === 'deep_space';
    const shortPlanet = planet ? planet.name.replace(' (Terra Prime)', '') : this.currentSystem.name.split(' ')[0];
    const defaultName = isDeep
      ? `${shortPlanet} Deep Outpost ${this.profile.playerStations.length + 1}`
      : `${shortPlanet} ${target.tier.toUpperCase()} Base`;

    const starDx = isDeep ? target.x - this.currentSystem.starX : 0;
    const starDy = isDeep ? target.y - this.currentSystem.starY : 0;
    const deepOrbitRadius = isDeep
      ? Math.max(this.currentSystem.starRadius + 220, Math.hypot(starDx, starDy))
      : undefined;
    const deepOrbitAngle = isDeep ? Math.atan2(starDy, starDx) : orbitAngle;
    const deepOrbitSpeed =
      isDeep && deepOrbitRadius ? 14 / Math.max(400, deepOrbitRadius) : 0.008;

    const ps: PlayerStationDef = {
      id: `ps_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || defaultName,
      systemId: this.currentSystem.id,
      planetId: isDeep ? '' : target.planetId,
      orbitTier: isDeep ? 'mid' : target.tier,
      orbitAngle: deepOrbitAngle,
      orbitSpeed: deepOrbitSpeed,
      orbitRadius: deepOrbitRadius,
      isDeepSpace: isDeep,
      x: isDeep ? Math.round(target.x) : undefined,
      y: isDeep ? Math.round(target.y) : undefined,
      modules: { [moduleId]: 1 },
      storedResources: {},
      storageCap: 35,
      pendingCredits: 0,
      operatingFund: 0,
      createdAt: Date.now(),
    };
    ps.storageCap = computeStationStorageCap(ps);
    hydratePlayerStation(ps);

    this.profile.playerStations.push(ps);
    this.profile.score += 250;
    const rt = this.spawnPlayerStationRuntime(ps);
    if (rt) {
      this.nearbyPlayerStation = rt;
      this.spawnImpactSparks(rt.x, rt.y, 0x4ade80, 14);
    }

    audio.play('dock', 0.55);
    audio.play('pickup', 0.5);
    this.orbitingPlanetId = null;
    this.orbitingTier = null;
    this.buildTarget = null;
    this.dockedPlayerStationId = ps.id;
    this.screenState = 'player_station';
    this.syncTouchControls();
    this.overlays.showPlayerStation(ps, planet, this.profile);
    this.showToast(`Station Deployed: ${ps.name}!`);
    this.saveNow();
  }

  private upgradePlayerStationModule(
    stationId: string,
    moduleId: StationModuleId,
    useMaterials: boolean
  ): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps) return;
    hydratePlayerStation(ps);
    const mod = STATION_MODULES[moduleId];
    const lv = ps.modules[moduleId] ?? 0;
    if (lv >= 3) return;

    const shipOre = this.profile.cargo.ore ?? 0;
    const shipCrys = this.profile.cargo.crystals ?? 0;
    const ore = shipOre + (ps.storedResources.ore ?? 0);
    const crystals = shipCrys + (ps.storedResources.crystals ?? 0);

    const consumeMat = (cid: 'ore' | 'crystals', qty: number) => {
      if (qty <= 0) return;
      const fromStation = Math.min(qty, ps.storedResources[cid] ?? 0);
      if (fromStation > 0) {
        ps.storedResources[cid] = (ps.storedResources[cid] ?? 0) - fromStation;
        if ((ps.storedResources[cid] ?? 0) <= 0) delete ps.storedResources[cid];
      }
      const rem = qty - fromStation;
      if (rem > 0) {
        removeCommodityFromCargoGrid(this.profile, cid, rem);
      }
    };

    if (lv === 0) {
      if (useMaterials) {
        if (
          this.profile.credits < mod.matCreditCost ||
          ore < mod.matOreCost ||
          crystals < mod.matCrystalCost
        ) {
          return;
        }
        this.profile.credits -= mod.matCreditCost;
        consumeMat('ore', mod.matOreCost);
        consumeMat('crystals', mod.matCrystalCost);
      } else {
        if (this.profile.credits < mod.buildCreditCost) return;
        this.profile.credits -= mod.buildCreditCost;
      }
      ps.modules[moduleId] = 1;
    } else {
      const mult = lv === 1 ? 1 : 1.6;
      const upgCredOnly = Math.round(mod.upgradeBaseCredits * mult);
      const upgMatCred = Math.round(upgCredOnly * 0.65);
      const upgOre = mod.upgradeOreCost * lv;
      if (useMaterials) {
        if (this.profile.credits < upgMatCred || ore < upgOre) return;
        this.profile.credits -= upgMatCred;
        consumeMat('ore', upgOre);
      } else {
        if (this.profile.credits < upgCredOnly) return;
        this.profile.credits -= upgCredOnly;
      }
      ps.modules[moduleId] = lv + 1;
    }

    ps.storageCap = Math.max(ps.storageCap, computeStationStorageCap(ps));

    this.profile.score += 120;
    const rt = this.playerStations.find((r) => r.def.id === ps.id);
    if (rt) {
      this.refreshPlayerStationVisuals(rt);
      if (moduleId === 'mining') {
        this.ensureDeepSpaceAsteroidsNearStation(rt);
      }
    }
    audio.play('pickup', 0.55);
    this.showToast(`${ps.name}: ${mod.name} Lv${ps.modules[moduleId]} Online!`);
    this.refreshOpenModal();
    this.saveNow();
  }

  private collectStationProfits(stationId: string): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps || ps.pendingCredits <= 0) return;
    const earned = ps.pendingCredits;
    this.profile.credits += earned;
    this.profile.score += Math.round(earned * 0.5);
    ps.pendingCredits = 0;
    audio.play('pickup', 0.55);
    this.showToast(`Collected +${earned} CR from ${ps.name}`);
    this.refreshOpenModal();
    this.saveNow();
  }

  private collectStationResources(stationId: string, onlyCommodity?: CommodityId): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps) return;

    const keys = onlyCommodity ? [onlyCommodity] : (Object.keys(ps.storedResources) as CommodityId[]);
    let transferred = 0;
    for (const cid of keys) {
      const avail = ps.storedResources[cid] ?? 0;
      if (avail <= 0) continue;
      let take = 0;
      if (cid === 'fuel') {
        const toHold = addFuelCellsToFuelHold(this.profile, avail);
        const rem = avail - toHold;
        const toCargo = rem > 0 ? addToCargoGrid(this.profile, 'commodity', 'fuel', rem) : 0;
        take = toHold + toCargo;
      } else {
        take = addToCargoGrid(this.profile, 'commodity', cid, avail);
      }
      if (take <= 0) continue;
      ps.storedResources[cid] = avail - take;
      if ((ps.storedResources[cid] ?? 0) <= 0) delete ps.storedResources[cid];
      transferred += take;
    }

    if (transferred > 0) {
      audio.play('pickup', 0.55);
      this.showToast(`Transferred ${transferred} resource unit(s) to ship hold`);
      this.refreshOpenModal();
      this.saveNow();
    } else {
      this.showToast('Cargo Hold Full (Grid Space or Mass Limit)!');
    }
  }

  private transferStationCommodity(
    stationId: string,
    commodity: CommodityId,
    qty: number,
    dir: 'to_station' | 'to_ship'
  ): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps || qty <= 0) return;
    hydratePlayerStation(ps);

    if (dir === 'to_station') {
      const totalStored = Object.values(ps.storedResources).reduce((a, b) => a + (b ?? 0), 0);
      const space = Math.max(0, ps.storageCap - totalStored);
      if (space <= 0) {
        this.showToast('Station Warehouse Full! Upgrade Foundry or Mining Depot for capacity.');
        return;
      }
      const have = this.profile.cargo[commodity] ?? 0;
      const want = Math.min(qty, space, have);
      if (want <= 0) return;
      const moved = removeCommodityFromCargoGrid(this.profile, commodity, want);
      if (moved <= 0) return;
      ps.storedResources[commodity] = (ps.storedResources[commodity] ?? 0) + moved;
      audio.play('pickup', 0.45);
      this.showToast(`Stocked +${moved} ${COMMODITIES[commodity].name} into ${ps.name}`);
      this.refreshOpenModal();
      this.saveNow();
    } else {
      const avail = ps.storedResources[commodity] ?? 0;
      const want = Math.min(qty, avail);
      if (want <= 0) return;
      let taken = 0;
      if (commodity === 'fuel') {
        const toHold = addFuelCellsToFuelHold(this.profile, want);
        const rem = want - toHold;
        const toCargo = rem > 0 ? addToCargoGrid(this.profile, 'commodity', 'fuel', rem) : 0;
        taken = toHold + toCargo;
      } else {
        taken = addToCargoGrid(this.profile, 'commodity', commodity, want);
      }
      if (taken <= 0) {
        this.showToast('Cargo Hold Full (Grid Space or Mass Limit)!');
        return;
      }
      ps.storedResources[commodity] = avail - taken;
      if ((ps.storedResources[commodity] ?? 0) <= 0) delete ps.storedResources[commodity];
      audio.play('pickup', 0.45);
      this.showToast(`Loaded +${taken} ${COMMODITIES[commodity].name} onto ship`);
      this.refreshOpenModal();
      this.saveNow();
    }
  }

  private stockFuelFromHoldToStation(stationId: string, qty: number): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps || qty <= 0) return;
    hydratePlayerStation(ps);
    const totalStored = Object.values(ps.storedResources).reduce((a, b) => a + (b ?? 0), 0);
    const space = Math.max(0, ps.storageCap - totalStored);
    if (space <= 0) {
      this.showToast('Station Warehouse Full!');
      return;
    }
    const curHold = ensureFuelHold(this.profile);
    const move = Math.min(qty, space, curHold);
    if (move <= 0) return;
    this.profile.fuelHold = curHold - move;
    ps.storedResources.fuel = (ps.storedResources.fuel ?? 0) + move;
    audio.play('pickup', 0.45);
    this.showToast(`Transferred +${move} Fuel Cell(s) from Fuel Hold to ${ps.name}`);
    this.refreshOpenModal();
    this.saveNow();
  }

  private transferStationPart(
    stationId: string,
    partId: string,
    dir: 'to_station' | 'to_ship',
    cargoUid?: string,
    bayId?: string
  ): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    const part = PARTS[partId];
    if (!ps || !part) return;
    hydratePlayerStation(ps);

    if (dir === 'to_station') {
      let removed = false;
      if (bayId && cargoUid) {
        removed = Boolean(removeEquippedBayItem(this.profile, bayId, cargoUid));
      } else if (cargoUid) {
        removed = removeItemByUid(this.profile, cargoUid, 1);
      } else {
        const match = this.profile.cargoGrid.find((it) => it.kind === 'part' && it.itemId === partId);
        if (match) {
          removed = removeItemByUid(this.profile, match.uid, 1);
        }
      }
      if (!removed) return;
      ps.storedParts![partId] = (ps.storedParts![partId] ?? 0) + 1;
      if (!ps.partOrders![partId]) {
        ps.partOrders![partId] = getDefaultPartOrder(partId);
      }
      this.onProfileChanged();
      audio.play('pickup', 0.45);
      this.showToast(`Stored ${part.name} in ${ps.name}`);
      this.refreshOpenModal();
      this.saveNow();
    } else {
      const avail = ps.storedParts?.[partId] ?? 0;
      if (avail <= 0) return;
      const fit = canFitInCargo(this.profile, 'part', partId, 1);
      if (!fit.ok) {
        this.showToast(
          fit.reason === 'mass'
            ? 'Cargo Mass Limit Reached!'
            : 'Not Enough Grid Space in Cargo Hold!'
        );
        return;
      }
      const added = addToCargoGrid(this.profile, 'part', partId, 1);
      if (added <= 0) return;
      ps.storedParts![partId] = avail - 1;
      if ((ps.storedParts![partId] ?? 0) <= 0) delete ps.storedParts![partId];
      this.onProfileChanged();
      audio.play('pickup', 0.45);
      this.showToast(`Loaded ${part.name} into Cargo Hold`);
      this.refreshOpenModal();
      this.saveNow();
    }
  }

  private swapStationHull(stationId: string, hullId: HullId): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps || this.profile.hullId === hullId) return;
    hydratePlayerStation(ps);
    const avail = ps.storedHulls?.[hullId] ?? 0;
    if (avail <= 0) return;

    const targetHull = HULLS[hullId];
    const excessParts: string[] = [];
    (Object.keys(targetHull.slots) as SlotType[]).forEach((slot) => {
      const eq = this.profile.equipped[slot] ?? [];
      if (eq.length > targetHull.slots[slot]) {
        excessParts.push(...eq.slice(targetHull.slots[slot]));
      }
    });

    const fit = canFitAllItemsInHull(this.profile, hullId, excessParts);
    if (!fit.ok) {
      this.showToast(
        fit.reason === 'mass'
          ? 'Current cargo exceeds target hull mass rating!'
          : 'Current cargo does not fit in target hull grid!'
      );
      return;
    }

    const oldHullId = this.profile.hullId;
    const oldHold = ensureFuelHold(this.profile);
    const excessFuelCells = Math.max(0, oldHold - targetHull.fuelHoldCap);

    ps.storedHulls![hullId] = avail - 1;
    if ((ps.storedHulls![hullId] ?? 0) <= 0) delete ps.storedHulls![hullId];
    ps.storedHulls![oldHullId] = (ps.storedHulls![oldHullId] ?? 0) + 1;
    if (!ps.hullOrders![oldHullId]) {
      ps.hullOrders![oldHullId] = getDefaultHullOrder(oldHullId);
    }

    this.profile.hullId = hullId;
    repackEquipmentForHull(this.profile, hullId);
    repackCargoForHull(this.profile, hullId);
    if (excessFuelCells > 0) {
      this.profile.fuelHold = targetHull.fuelHoldCap;
      const storedCargo = addToCargoGrid(this.profile, 'commodity', 'fuel', excessFuelCells);
      const leftover = excessFuelCells - storedCargo;
      if (leftover > 0) {
        this.profile.fuel = Math.min(
          this.profile.maxFuel,
          this.profile.fuel + leftover * (COMMODITIES.fuel.recyclableFuel ?? 25)
        );
      }
    } else {
      ensureFuelHold(this.profile);
    }

    this.onProfileChanged();
    this.profile.hullHp = this.stats.maxHull;
    this.profile.shieldHp = this.stats.maxShield;
    audio.play('dock', 0.55);
    this.showToast(`Swapped to ${targetHull.name} (${HULLS[oldHullId].name} stowed in hangar)`);
    this.refreshOpenModal();
    this.saveNow();
  }

  private queueFoundryRecipe(
    stationId: string,
    recipeId: string,
    repeat: boolean,
    pullFromShip: boolean
  ): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    const recipe = FOUNDRY_RECIPES.find((r) => r.id === recipeId);
    if (!ps || !recipe) return;
    hydratePlayerStation(ps);

    const unlocked = recipe.reqModules.some((m) => (ps.modules[m] ?? 0) >= recipe.reqLevel);
    if (!unlocked) {
      this.showToast('Required station module level not installed!');
      return;
    }
    if (recipe.outputKind === 'station_drone' && (ps.extraMiningDrones ?? 0) >= 3) {
      this.showToast('Max Extra Mining Drones (+3) already deployed!');
      return;
    }
    if ((ps.productionQueue?.length ?? 0) >= 10) {
      this.showToast('Foundry production queue is full (max 10 jobs)!');
      return;
    }

    const inputEntries = Object.entries(recipe.inputs) as Array<[CommodityId, number]>;
    for (const [cid, req] of inputEntries) {
      const stHave = ps.storedResources[cid] ?? 0;
      const shHave = pullFromShip ? (this.profile.cargo[cid] ?? 0) : 0;
      if (stHave + shHave < req) {
        this.showToast(`Need ${req} ${COMMODITIES[cid].name} to queue ${recipe.name}!`);
        return;
      }
    }

    if (pullFromShip) {
      for (const [cid, req] of inputEntries) {
        const stHave = ps.storedResources[cid] ?? 0;
        const missing = Math.max(0, req - stHave);
        if (missing > 0) {
          const pulled = removeCommodityFromCargoGrid(this.profile, cid, missing);
          if (pulled > 0) {
            ps.storedResources[cid] = stHave + pulled;
          }
        }
      }
    }

    for (const [cid, req] of inputEntries) {
      ps.storedResources[cid] = (ps.storedResources[cid] ?? 0) - req;
      if ((ps.storedResources[cid] ?? 0) <= 0) delete ps.storedResources[cid];
    }

    const job: FoundryJob = {
      id: `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      recipeId: recipe.id,
      remainingSec: recipe.craftSeconds,
      totalSec: recipe.craftSeconds,
      repeat,
    };
    ps.productionQueue!.push(job);
    audio.play('pickup', 0.45);
    this.showToast(`Queued: ${recipe.name}`);
    this.refreshOpenModal();
    this.saveNow();
  }

  private cancelFoundryJob(stationId: string, jobId: string): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps || !ps.productionQueue) return;
    const idx = ps.productionQueue.findIndex((j) => j.id === jobId);
    if (idx < 0) return;
    const [job] = ps.productionQueue.splice(idx, 1);
    const recipe = FOUNDRY_RECIPES.find((r) => r.id === job.recipeId);
    if (recipe) {
      for (const [cid, req] of Object.entries(recipe.inputs) as Array<[CommodityId, number]>) {
        ps.storedResources[cid] = (ps.storedResources[cid] ?? 0) + req;
      }
    }
    audio.play('click', 0.4);
    this.showToast(`Cancelled ${recipe?.name ?? 'Job'} & refunded materials`);
    this.refreshOpenModal();
    this.saveNow();
  }

  private stockAllOresToStation(stationId: string): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps) return;
    hydratePlayerStation(ps);
    let movedTotal = 0;
    for (const cid of ['ore', 'crystals'] as CommodityId[]) {
      const totalStored = Object.values(ps.storedResources).reduce((a, b) => a + (b ?? 0), 0);
      const space = Math.max(0, ps.storageCap - totalStored);
      if (space <= 0) break;
      const have = this.profile.cargo[cid] ?? 0;
      const want = Math.min(space, have);
      if (want > 0) {
        const moved = removeCommodityFromCargoGrid(this.profile, cid, want);
        if (moved > 0) {
          ps.storedResources[cid] = (ps.storedResources[cid] ?? 0) + moved;
          movedTotal += moved;
        }
      }
    }
    if (movedTotal > 0) {
      audio.play('pickup', 0.5);
      this.showToast(`Stocked +${movedTotal} Ore/Crystals into ${ps.name}`);
      this.refreshOpenModal();
      this.saveNow();
    } else {
      this.showToast('No room in station warehouse or no ores in ship hold!');
    }
  }

  private refuelFromStationStock(stationId: string): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    if (!ps) return;
    const avail = ps.storedResources.fuel ?? 0;
    if (avail <= 0 || this.profile.fuel >= this.profile.maxFuel) return;
    ps.storedResources.fuel = avail - 1;
    if ((ps.storedResources.fuel ?? 0) <= 0) delete ps.storedResources.fuel;
    const gain = COMMODITIES.fuel.recyclableFuel ?? 25;
    this.profile.fuel = Math.min(this.profile.maxFuel, this.profile.fuel + gain);
    audio.play('pickup', 0.45);
    this.showToast(`Refueled +${gain} Fuel from Station Warehouse`);
    this.refreshOpenModal();
    this.saveNow();
  }

  private dispatchDefenseSweep(stationId: string): void {
    const ps = this.profile.playerStations.find((s) => s.id === stationId);
    const rt = this.playerStations.find((r) => r.def.id === stationId);
    if (!ps || !rt || (ps.modules.military ?? 0) <= 0) return;

    const nearbyPirates = this.aiShips.filter(
      (a) => a.role === 'pirate' && Phaser.Math.Distance.Between(rt.x, rt.y, a.sprite.x, a.sprite.y) < 1300
    ).length;
    if (nearbyPirates >= 3) {
      this.showToast('Hostile raiders already engaging station defense perimeter!');
      return;
    }

    const sysSize = getSystemWorldSize(this.currentSystem);
    const count = 2;
    for (let k = 0; k < count; k++) {
      const ang = Math.random() * Math.PI * 2;
      const px = Phaser.Math.Clamp(rt.x + Math.cos(ang) * 700, 140, sysSize - 140);
      const py = Phaser.Math.Clamp(rt.y + Math.sin(ang) * 700, 140, sysSize - 140);
      this.spawnAiShip('pirate', px, py);
      const spawned = this.aiShips[this.aiShips.length - 1];
      if (spawned) {
        spawned.targetX = rt.x;
        spawned.targetY = rt.y;
      }
    }
    audio.play('laser', 0.45);
    this.showToast(`${ps.name}: Defense Sweep engaged incoming pirate raiders!`);
  }

  private activateCloak(): void {
    if (!this.stats.hasCloak) return;
    if (this.cloakCooldown > 0) {
      this.showToast(`Cloak Recharging (${Math.ceil(this.cloakCooldown)}s)`);
      return;
    }
    this.cloakTimer = 7;
    this.cloakCooldown = 14;
    this.playerBody.setAlpha(0.35);
    audio.play('boost', 0.45);
    this.showToast('Phase Stealth Cloak Engaged (7s)!');
  }

  private activateHyperdrive(): void {
    if (!this.stats.hasHyperdrive) return;
    if (this.hyperCooldown <= 0) {
      this.tryAutoRefuel(8);
    }
    if (this.hyperCooldown > 0 || this.profile.fuel < 8) {
      this.showToast(this.profile.fuel < 8 ? 'Need 8 Fuel for Micro-Hyperdrive' : `Hyperdrive Cooling (${Math.ceil(this.hyperCooldown)}s)`);
      return;
    }
    this.profile.fuel -= 8;
    this.hyperCooldown = 6;
    this.orbitingPlanetId = null;
    this.orbitingTier = null;
    this.playerPos.vx = Math.cos(this.playerPos.rot) * 980;
    this.playerPos.vy = Math.sin(this.playerPos.rot) * 980;
    audio.play('boost', 0.55);
    this.spawnImpactSparks(this.playerPos.x, this.playerPos.y, 0xc084fc, 12);
    this.showToast('Micro-Hyperdrive Surge!');
  }

  public toggleDrones(): void {
    if (this.stats.equippedDrones.length === 0) {
      this.showToast(
        this.touchControls?.isVisible()
          ? 'No Drone equipped in Drone Bay! Tap GEAR to slot one.'
          : 'No Drone equipped in Drone Bay! Press [TAB] to slot one.'
      );
      return;
    }
    this.dronesDeployed = !this.dronesDeployed;
    audio.play(this.dronesDeployed ? 'boost' : 'click', 0.4);
    this.syncPlayerDrones();
    this.showToast(
      this.dronesDeployed
        ? `Deployed ${this.stats.equippedDrones.length} Drone(s)!`
        : 'Recalling Drones to Drone Bay...'
    );
  }

  private syncPlayerDrones(): void {
    if (!this.dronesDeployed || this.stats.equippedDrones.length === 0) {
      for (const d of this.playerDrones) {
        d.sprite.destroy();
      }
      this.playerDrones = [];
      return;
    }
    const desired = this.stats.equippedDrones;
    const needRebuild =
      this.playerDrones.length !== desired.length ||
      this.playerDrones.some((d, idx) => d.kind !== desired[idx]);
    if (!needRebuild) return;

    for (const d of this.playerDrones) {
      d.sprite.destroy();
    }
    this.playerDrones = desired.map((kind, idx) => {
      const ang = (idx / Math.max(1, desired.length)) * Math.PI * 2;
      const sx = this.playerPos.x + Math.cos(ang) * 42;
      const sy = this.playerPos.y + Math.sin(ang) * 42;
      const tint = kind === 'combat' ? 0xf43f5e : kind === 'repair' ? 0x4ade80 : 0xfbbf24;
      const sprite = this.add.image(sx, sy, 'mining_drone').setScale(0.19).setTint(tint).setDepth(14);
      this.spawnImpactSparks(sx, sy, tint, 6);
      return {
        kind,
        sprite,
        x: sx,
        y: sy,
        angle: ang,
        cooldown: 0.25,
        mineTimer: 0,
        targetAst: null,
      };
    });
  }

  private updatePlayerDrones(dt: number): void {
    this.playerDroneBeamGfx.clear();
    if (!this.dronesDeployed || this.stats.equippedDrones.length === 0 || this.dockPhase !== 'idle') {
      if (this.playerDrones.length > 0 && (!this.dronesDeployed || this.stats.equippedDrones.length === 0)) {
        this.syncPlayerDrones();
      }
      return;
    }
    this.syncPlayerDrones();

    for (let i = 0; i < this.playerDrones.length; i++) {
      const d = this.playerDrones[i];
      if (d.cooldown > 0) d.cooldown -= dt;

      const orbitAng = this.simAccum * 1.45 + (i * Math.PI * 2) / Math.max(1, this.playerDrones.length);
      let goalX = this.playerPos.x + Math.cos(orbitAng) * 58;
      let goalY = this.playerPos.y + Math.sin(orbitAng) * 58;

      if (d.kind === 'mining') {
        if (!d.targetAst || !this.asteroids.includes(d.targetAst)) {
          let bestAst: AsteroidRuntime | null = null;
          let bestDist = 620;
          for (const ast of this.asteroids) {
            const dist = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, ast.sprite.x, ast.sprite.y);
            if (dist < bestDist) {
              bestDist = dist;
              bestAst = ast;
            }
          }
          d.targetAst = bestAst;
        }
        if (d.targetAst) {
          const ast = d.targetAst;
          const distToAst = Phaser.Math.Distance.Between(d.x, d.y, ast.sprite.x, ast.sprite.y);
          const ang = Math.atan2(ast.sprite.y - d.y, ast.sprite.x - d.x);
          d.angle = ang;
          if (distToAst > 78) {
            goalX = ast.sprite.x - Math.cos(ang) * 60;
            goalY = ast.sprite.y - Math.sin(ang) * 60;
          } else {
            goalX = d.x;
            goalY = d.y;
            this.playerDroneBeamGfx.lineStyle(3, 0xfbbf24, 0.55);
            this.playerDroneBeamGfx.lineBetween(d.x, d.y, ast.sprite.x, ast.sprite.y);
            this.playerDroneBeamGfx.lineStyle(1.5, 0x5eead4, 0.95);
            this.playerDroneBeamGfx.lineBetween(d.x, d.y, ast.sprite.x, ast.sprite.y);
            d.mineTimer += dt;
            if (d.mineTimer >= 0.45) {
              d.mineTimer = 0;
              this.damageAsteroid(ast, 14);
            }
          }
        }
      } else if (d.kind === 'combat') {
        let bestEnemy: AiShipRuntime | null = null;
        let bestDist = 640;
        for (const ai of this.aiShips) {
          if (ai.role !== 'pirate' && !ai.hostileToPlayer) continue;
          const dist = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, ai.sprite.x, ai.sprite.y);
          if (dist < bestDist) {
            bestDist = dist;
            bestEnemy = ai;
          }
        }
        if (bestEnemy) {
          const aim = Math.atan2(bestEnemy.sprite.y - d.y, bestEnemy.sprite.x - d.x);
          d.angle = aim;
          if (d.cooldown <= 0) {
            d.cooldown = 0.55;
            const rect = this.add.rectangle(d.x, d.y, 11, 3.5, 0xf43f5e).setRotation(aim).setDepth(12);
            this.bullets.push({
              sprite: rect,
              vx: Math.cos(aim) * 660,
              vy: Math.sin(aim) * 660,
              damage: 14,
              owner: 'player',
              ttl: 1.15,
            });
          }
        } else {
          d.angle = orbitAng + Math.PI / 2;
        }
      } else if (d.kind === 'repair') {
        d.angle = Math.atan2(this.playerPos.y - d.y, this.playerPos.x - d.x);
        const needRepair = this.profile.hullHp < this.stats.maxHull || this.profile.shieldHp < this.stats.maxShield;
        if (needRepair) {
          this.profile.hullHp = Math.min(this.stats.maxHull, this.profile.hullHp + 4 * dt);
          this.profile.shieldHp = Math.min(this.stats.maxShield, this.profile.shieldHp + 4 * dt);
          this.playerDroneBeamGfx.lineStyle(3, 0x4ade80, 0.45);
          this.playerDroneBeamGfx.lineBetween(d.x, d.y, this.playerPos.x, this.playerPos.y);
          this.playerDroneBeamGfx.lineStyle(1.5, 0xbbf7d0, 0.9);
          this.playerDroneBeamGfx.lineBetween(d.x, d.y, this.playerPos.x, this.playerPos.y);
        }
      }

      const moveDx = goalX - d.x;
      const moveDy = goalY - d.y;
      const moveDist = Math.hypot(moveDx, moveDy);
      if (moveDist > 2) {
        const spd = Math.min(moveDist * 5.5, 340);
        d.x += (moveDx / moveDist) * spd * dt;
        d.y += (moveDy / moveDist) * spd * dt;
        if (d.kind === 'mining' && !d.targetAst) {
          d.angle = Math.atan2(moveDy, moveDx);
        }
      }
      d.sprite.setPosition(d.x, d.y).setRotation(d.angle);
    }
  }

  private getStationDockPoint(st: StationRuntime): { x: number; y: number; rot: number } {
    const rot = st.sprite.rotation;
    const dist = st.def.kind === 'moon' ? 42 : 48;
    return {
      x: st.x + Math.cos(rot) * dist,
      y: st.y + Math.sin(rot) * dist,
      rot: rot + Math.PI,
    };
  }

  private getPlayerStationDockPoint(ps: PlayerStationRuntime): { x: number; y: number; rot: number } {
    const rot = ps.container.rotation;
    const dist = 50;
    return {
      x: ps.x + Math.cos(rot) * dist,
      y: ps.y + Math.sin(rot) * dist,
      rot: rot + Math.PI,
    };
  }

  private getPlanetLandingPoint(pl: PlanetRuntime): { x: number; y: number; rot: number } {
    const ang = pl.sprite.rotation - Math.PI * 0.35;
    const r = pl.def.radiusPx * 0.45;
    return {
      x: pl.def.x + Math.cos(ang) * r,
      y: pl.def.y + Math.sin(ang) * r,
      rot: ang + Math.PI,
    };
  }

  private drawNearbyDockPorts(): void {
    this.dockPortGfx.clear();
    if (this.screenState !== 'playing' && this.dockPhase === 'idle') return;

    if (this.nearbyStation && this.nearbyStation.def.kind === 'station') {
      const pt = this.getStationDockPoint(this.nearbyStation);
      this.dockPortGfx.lineStyle(2, 0x5eead4, 0.85);
      this.dockPortGfx.strokeCircle(pt.x, pt.y, 11 + Math.sin(this.simAccum * 6) * 2);
      this.dockPortGfx.fillStyle(0x2dd4bf, 0.35);
      this.dockPortGfx.fillCircle(pt.x, pt.y, 5);
    }
    if (this.nearbyPlayerStation) {
      const pt = this.getPlayerStationDockPoint(this.nearbyPlayerStation);
      this.dockPortGfx.lineStyle(2, 0x4ade80, 0.85);
      this.dockPortGfx.strokeCircle(pt.x, pt.y, 11 + Math.sin(this.simAccum * 6) * 2);
      this.dockPortGfx.fillStyle(0x4ade80, 0.35);
      this.dockPortGfx.fillCircle(pt.x, pt.y, 5);
    }
  }

  private resolveCurrentDockOrLandTarget(): {
    x: number;
    y: number;
    rot: number;
    targetScale: number;
    departX: number;
    departY: number;
  } | null {
    const hull = HULLS[this.profile.hullId];
    if (this.dockTargetKind === 'station' && this.dockTargetId) {
      const st = this.stations.find((s) => s.def.id === this.dockTargetId);
      if (st) {
        const pt = this.getStationDockPoint(st);
        const outAng = pt.rot + Math.PI;
        return {
          x: pt.x,
          y: pt.y,
          rot: pt.rot,
          targetScale: hull.displayScale * 0.88,
          departX: pt.x + Math.cos(outAng) * 76,
          departY: pt.y + Math.sin(outAng) * 76,
        };
      }
    } else if (this.dockTargetKind === 'player_station' && this.dockTargetId) {
      const ps = this.playerStations.find((s) => s.def.id === this.dockTargetId);
      if (ps) {
        const pt = this.getPlayerStationDockPoint(ps);
        const outAng = pt.rot + Math.PI;
        return {
          x: pt.x,
          y: pt.y,
          rot: pt.rot,
          targetScale: hull.displayScale * 0.88,
          departX: pt.x + Math.cos(outAng) * 78,
          departY: pt.y + Math.sin(outAng) * 78,
        };
      }
    } else if (this.dockTargetKind === 'moon' && this.dockTargetId) {
      const st = this.stations.find((s) => s.def.id === this.dockTargetId);
      if (st) {
        const outAng = Math.atan2(this.dockStartPos.y - st.y, this.dockStartPos.x - st.x);
        return {
          x: st.x + Math.cos(outAng) * 14,
          y: st.y + Math.sin(outAng) * 14,
          rot: outAng + Math.PI,
          targetScale: hull.displayScale * 0.46,
          departX: st.x + Math.cos(outAng) * 95,
          departY: st.y + Math.sin(outAng) * 95,
        };
      }
    } else if (this.dockTargetKind === 'planet' && this.dockTargetId) {
      const pl = this.planets.find((p) => p.def.id === this.dockTargetId);
      if (pl) {
        const pt = this.getPlanetLandingPoint(pl);
        const outAng = Math.atan2(pt.y - pl.def.y, pt.x - pl.def.x);
        return {
          x: pt.x,
          y: pt.y,
          rot: pt.rot,
          targetScale: hull.displayScale * 0.42,
          departX: pl.def.x + Math.cos(outAng) * (pl.def.radiusPx + 62),
          departY: pl.def.y + Math.sin(outAng) * (pl.def.radiusPx + 62),
        };
      }
    }
    return null;
  }

  private updateDockAndLandingSequence(dt: number): void {
    if (this.dockPhase === 'idle') return;
    const hull = HULLS[this.profile.hullId];
    const target = this.resolveCurrentDockOrLandTarget();
    if (!target) {
      this.dockPhase = 'idle';
      this.playerSprite.setScale(hull.displayScale);
      return;
    }

    if (this.dockPhase === 'docked_station' || this.dockPhase === 'landed_planet') {
      // Lock player ship physically onto moving/rotating station dock port or planet/moon surface
      this.playerPos.x = target.x;
      this.playerPos.y = target.y;
      this.playerPos.rot = target.rot;
      this.playerPos.vx = 0;
      this.playerPos.vy = 0;
      this.playerBody.setPosition(target.x, target.y).setRotation(target.rot);
      this.playerSprite.setScale(target.targetScale);
      return;
    }

    this.dockAnimTimer += dt;
    const rawT = Phaser.Math.Clamp(this.dockAnimTimer / Math.max(0.1, this.dockAnimDuration), 0, 1);
    const ease = rawT * rawT * (3 - 2 * rawT);

    if (this.dockPhase === 'approaching_station' || this.dockPhase === 'landing_planet') {
      const nx = Phaser.Math.Linear(this.dockStartPos.x, target.x, ease);
      const ny = Phaser.Math.Linear(this.dockStartPos.y, target.y, ease);
      const angDiff = Phaser.Math.Angle.Wrap(target.rot - this.dockStartPos.rot);
      const nrot = Phaser.Math.Angle.Wrap(this.dockStartPos.rot + angDiff * ease);
      const nscale = Phaser.Math.Linear(this.dockStartPos.scale, target.targetScale, ease);
      this.playerPos.x = nx;
      this.playerPos.y = ny;
      this.playerPos.rot = nrot;
      this.playerBody.setPosition(nx, ny).setRotation(nrot);
      this.playerSprite.setScale(nscale);
      if (this.dockPhase === 'landing_planet' && Math.random() < 0.5) {
        this.spawnImpactSparks(nx, ny, 0xfbbf24, 1);
      }

      if (rawT >= 1) {
        if (this.dockTargetKind === 'station' && this.dockTargetId) {
          const st = findStationById(this.dockTargetId);
          this.dockPhase = 'docked_station';
          this.screenState = 'docked';
          this.dockedStationId = this.dockTargetId;
          this.syncTouchControls();
          if (st) this.overlays.showStation(st, this.profile);
        } else if (this.dockTargetKind === 'player_station' && this.dockTargetId) {
          const ps = this.profile.playerStations.find((s) => s.id === this.dockTargetId);
          this.dockPhase = 'docked_station';
          this.screenState = 'player_station';
          this.dockedPlayerStationId = this.dockTargetId;
          this.syncTouchControls();
          if (ps) this.overlays.showPlayerStation(ps, findPlanetById(ps.planetId), this.profile);
        } else if (this.dockTargetKind === 'moon' && this.dockTargetId) {
          const st = findStationById(this.dockTargetId);
          this.dockPhase = 'landed_planet';
          this.screenState = 'docked';
          this.dockedStationId = this.dockTargetId;
          this.syncTouchControls();
          if (st) this.overlays.showStation(st, this.profile);
        } else if (this.dockTargetKind === 'planet' && this.dockTargetId) {
          const pl = findPlanetById(this.dockTargetId);
          this.dockPhase = 'landed_planet';
          this.screenState = 'planet';
          this.landedPlanetId = this.dockTargetId;
          this.syncTouchControls();
          if (pl) this.overlays.showPlanet(pl, this.profile);
        }
      }
      return;
    }

    if (this.dockPhase === 'undocking_station' || this.dockPhase === 'taking_off') {
      const nx = Phaser.Math.Linear(this.dockStartPos.x, target.departX, ease);
      const ny = Phaser.Math.Linear(this.dockStartPos.y, target.departY, ease);
      const nscale = Phaser.Math.Linear(this.dockStartPos.scale, hull.displayScale, ease);
      this.playerPos.x = nx;
      this.playerPos.y = ny;
      this.playerBody.setPosition(nx, ny);
      this.playerSprite.setScale(nscale);
      if (Math.random() < 0.7) {
        this.spawnImpactSparks(nx, ny, this.dockPhase === 'taking_off' ? 0xfbbf24 : 0x5eead4, 2);
      }
      if (rawT >= 1) {
        this.dockPhase = 'idle';
        this.dockTargetKind = null;
        this.dockTargetId = null;
        this.playerSprite.setScale(hull.displayScale);
        this.hurtInvuln = 2.0;
        this.syncTouchControls();
      }
    }
  }

  private tryDockOrLand(): void {
    if (this.dockPhase !== 'idle') return;
    const hull = HULLS[this.profile.hullId];

    if (this.nearbyPlayerStation) {
      this.orbitingPlanetId = null;
      this.orbitingTier = null;
      this.playerPos.vx = 0;
      this.playerPos.vy = 0;
      this.dockPhase = 'approaching_station';
      this.dockAnimTimer = 0;
      this.dockAnimDuration = 0.45;
      this.dockTargetKind = 'player_station';
      this.dockTargetId = this.nearbyPlayerStation.def.id;
      this.dockStartPos = { x: this.playerPos.x, y: this.playerPos.y, rot: this.playerPos.rot, scale: hull.displayScale };
      this.syncTouchControls();
      audio.play('dock', 0.5);
      this.showToast(`Docking at ${this.nearbyPlayerStation.def.name}...`);
      return;
    }
    if (this.nearbyStation) {
      this.orbitingPlanetId = null;
      this.orbitingTier = null;
      this.playerPos.vx = 0;
      this.playerPos.vy = 0;
      const isMoon = this.nearbyStation.def.kind === 'moon';
      this.dockPhase = isMoon ? 'landing_planet' : 'approaching_station';
      this.dockAnimTimer = 0;
      this.dockAnimDuration = isMoon ? 0.55 : 0.45;
      this.dockTargetKind = isMoon ? 'moon' : 'station';
      this.dockTargetId = this.nearbyStation.def.id;
      this.dockStartPos = { x: this.playerPos.x, y: this.playerPos.y, rot: this.playerPos.rot, scale: hull.displayScale };
      this.syncTouchControls();
      audio.play('dock', 0.5);
      this.showToast(isMoon ? `Descending onto ${this.nearbyStation.def.name}...` : `Docking at ${this.nearbyStation.def.name}...`);
      return;
    }
    if (this.nearbyWarpGate) {
      this.openMap('interstellar');
      return;
    }
    if (this.nearbyPlanet) {
      this.orbitingPlanetId = null;
      this.orbitingTier = null;
      this.playerPos.vx = 0;
      this.playerPos.vy = 0;
      this.dockPhase = 'landing_planet';
      this.dockAnimTimer = 0;
      this.dockAnimDuration = 0.58;
      this.dockTargetKind = 'planet';
      this.dockTargetId = this.nearbyPlanet.def.id;
      this.dockStartPos = { x: this.playerPos.x, y: this.playerPos.y, rot: this.playerPos.rot, scale: hull.displayScale };
      this.syncTouchControls();
      audio.play('dock', 0.5);
      this.showToast(`Entering ${this.nearbyPlanet.def.name} atmosphere...`);
    }
  }

  public openLoadout(): void {
    if (this.screenState !== 'playing' || this.dockPhase !== 'idle') return;
    this.screenState = 'loadout';
    audio.play('click', 0.4);
    this.syncTouchControls();
    this.overlays.showLoadout(this.profile);
  }

  public openMap(initialTab?: 'system' | 'interstellar'): void {
    if (this.screenState !== 'playing' || this.dockPhase !== 'idle') return;
    this.screenState = 'map';
    audio.play('click', 0.4);
    this.syncTouchControls();
    const liveStations = [
      ...this.stations.map((s) => ({ id: s.def.id, x: s.x, y: s.y })),
      ...this.playerStations.map((ps) => ({ id: ps.def.id, x: ps.x, y: ps.y })),
      ...this.beltRuntimes.map((b) => ({ id: b.def.id, x: b.x, y: b.y })),
    ];
    this.overlays.showMap(
      this.currentSystem,
      this.profile,
      this.playerPos,
      liveStations,
      this.activeWaypoint,
      this.nearbyWarpGate,
      initialTab
    );
  }

  private closeModal(): void {
    const wasDocked = this.dockPhase === 'docked_station';
    const wasLanded = this.dockPhase === 'landed_planet';
    this.screenState = 'playing';
    this.dockedStationId = null;
    this.dockedPlayerStationId = null;
    this.landedPlanetId = null;
    this.buildTarget = null;
    this.overlays.clear();
    this.syncTouchControls();
    this.saveNow();

    if (wasDocked || wasLanded) {
      this.dockStartPos = {
        x: this.playerPos.x,
        y: this.playerPos.y,
        rot: this.playerPos.rot,
        scale: this.playerSprite.scaleX,
      };
      this.dockAnimTimer = 0;
      this.dockAnimDuration = wasLanded ? 0.52 : 0.42;
      this.dockPhase = wasLanded ? 'taking_off' : 'undocking_station';
      audio.play('boost', 0.35);
      this.showToast(wasLanded ? 'Launching to Orbit...' : 'Undocking from Airlock...');
    }
  }

  private refreshOpenModal(): void {
    if (this.screenState === 'loadout') {
      this.overlays.showLoadout(this.profile);
    } else if (this.screenState === 'map') {
      const liveStations = [
        ...this.stations.map((s) => ({ id: s.def.id, x: s.x, y: s.y })),
        ...this.playerStations.map((ps) => ({ id: ps.def.id, x: ps.x, y: ps.y })),
        ...this.beltRuntimes.map((b) => ({ id: b.def.id, x: b.x, y: b.y })),
      ];
      this.overlays.showMap(
        this.currentSystem,
        this.profile,
        this.playerPos,
        liveStations,
        this.activeWaypoint,
        this.nearbyWarpGate
      );
    } else if (this.screenState === 'docked' && this.dockedStationId) {
      const st = findStationById(this.dockedStationId);
      if (st) this.overlays.showStation(st, this.profile);
    } else if (this.screenState === 'player_station' && this.dockedPlayerStationId) {
      const ps = this.profile.playerStations.find((s) => s.id === this.dockedPlayerStationId);
      if (ps) {
        const pl = findPlanetById(ps.planetId);
        this.overlays.showPlayerStation(ps, pl, this.profile);
      }
    } else if (this.screenState === 'build_station' && this.buildTarget) {
      if (this.buildTarget.kind === 'deep_space') {
        this.overlays.showBuildStation(
          {
            kind: 'deep_space',
            system: this.currentSystem,
            x: this.buildTarget.x,
            y: this.buildTarget.y,
          },
          this.profile
        );
      } else {
        const orbitTarget = this.buildTarget;
        const pl = findPlanetById(orbitTarget.planetId);
        if (pl) {
          const tiers = getPlanetOrbitTiers(pl);
          const tierDef = tiers.find((t) => t.tier === orbitTarget.tier) ?? tiers[1];
          this.overlays.showBuildStation({ kind: 'orbit', planet: pl, tier: tierDef }, this.profile);
        }
      }
    } else if (this.screenState === 'planet' && this.landedPlanetId) {
      const pl = findPlanetById(this.landedPlanetId);
      if (pl) this.overlays.showPlanet(pl, this.profile);
    }
  }

  private equipPart(partId: string, slot: SlotType, cargoUid?: string): void {
    const res = autoEquipPartFromCargo(this.profile, partId, slot, cargoUid);
    if (!res.ok) {
      if (res.reason) this.showToast(res.reason);
      return;
    }
    this.onProfileChanged();
  }

  private addSoldPartToCurrentHub(partId: string): void {
    if (!PARTS[partId]) return;
    const hub =
      this.screenState === 'docked' && this.dockedStationId
        ? findStationById(this.dockedStationId)
        : this.screenState === 'planet' && this.landedPlanetId
          ? findPlanetById(this.landedPlanetId)
          : undefined;
    if (hub && !hub.stockParts.includes(partId) && hub.stockParts.length < 13) {
      hub.stockParts.push(partId);
    }
  }

  private tryAutoRefuel(minNeededFuel?: number): number {
    if (this.profile.autoRefuel === false) return 0;
    if (ensureFuelHold(this.profile) <= 0) return 0;
    let gainedTotal = 0;
    if (minNeededFuel !== undefined) {
      while (
        this.profile.fuel < minNeededFuel &&
        this.profile.fuel < this.profile.maxFuel &&
        ensureFuelHold(this.profile) > 0
      ) {
        const gained = consumeFuelCellFromFuelHold(this.profile, 1);
        if (gained <= 0) break;
        gainedTotal += gained;
      }
    } else if (this.profile.fuel <= 25 && this.profile.fuel < this.profile.maxFuel) {
      gainedTotal = consumeFuelCellFromFuelHold(this.profile, 1);
    }
    if (gainedTotal > 0) {
      audio.play('pickup', 0.42);
      this.spawnImpactSparks(this.playerPos.x, this.playerPos.y, 0xfbbf24, 8);
      this.showToast(`Auto-Refueled +${Math.round(gainedTotal)} Fuel from Fuel Hold`);
      this.saveNow();
    }
    return gainedTotal;
  }

  private buyHull(hullId: HullId, netCost: number): void {
    if (this.profile.credits < netCost) return;
    const hull = HULLS[hullId];
    const excessParts: string[] = [];
    (Object.keys(hull.slots) as SlotType[]).forEach((slot) => {
      const eq = this.profile.equipped[slot] ?? [];
      if (eq.length > hull.slots[slot]) {
        excessParts.push(...eq.slice(hull.slots[slot]));
      }
    });

    const fit = canFitAllItemsInHull(this.profile, hullId, excessParts);
    if (!fit.ok) {
      this.showToast(
        fit.reason === 'mass'
          ? 'Current cargo exceeds new hull mass rating!'
          : 'Current cargo does not fit in new hull grid!'
      );
      return;
    }

    const oldHold = ensureFuelHold(this.profile);
    const excessFuelCells = Math.max(0, oldHold - hull.fuelHoldCap);
    this.profile.credits -= netCost;
    this.profile.hullId = hullId;
    repackEquipmentForHull(this.profile, hullId);
    repackCargoForHull(this.profile, hullId);
    if (excessFuelCells > 0) {
      this.profile.fuelHold = hull.fuelHoldCap;
      const storedCargo = addToCargoGrid(this.profile, 'commodity', 'fuel', excessFuelCells);
      const leftover = excessFuelCells - storedCargo;
      if (leftover > 0) {
        this.profile.fuel = Math.min(
          this.profile.maxFuel,
          this.profile.fuel + leftover * (COMMODITIES.fuel.recyclableFuel ?? 25)
        );
      }
    } else {
      ensureFuelHold(this.profile);
    }
    this.onProfileChanged();
    this.profile.hullHp = this.stats.maxHull;
    this.profile.shieldHp = this.stats.maxShield;
  }

  private onProfileChanged(): void {
    this.stats = computeShipStats(this.profile);
    this.profile.hullHp = Math.min(this.profile.hullHp, this.stats.maxHull);
    this.profile.shieldHp = Math.min(this.profile.shieldHp, this.stats.maxShield);
    if (this.dronesDeployed) {
      this.syncPlayerDrones();
    }
    this.refreshPlayerVisuals();
  }

  private refreshPlayerVisuals(): void {
    const hull = HULLS[this.profile.hullId];
    this.playerSprite.setTexture(hull.spriteKey);
    if (this.dockPhase === 'idle') {
      this.playerSprite.setScale(hull.displayScale);
    }
    this.playerShieldArc.setRadius(hull.shieldRadius);
    this.playerShieldArc.setStrokeStyle(2, this.stats.shieldColor, 0.7);
    this.playerShieldArc.setFillStyle(this.stats.shieldColor, 0.08);

    // Draw visible equipped turrets & armor trim on the live ship sprite!
    this.playerTurretGfx.clear();
    const armor = PARTS[this.profile.equipped.armor[0] ?? ''];
    if (armor && armor.tier >= 2) {
      this.playerTurretGfx.lineStyle(2, armor.tier === 3 ? 0xfbbf24 : 0x94a3b8, 0.9);
      this.playerTurretGfx.strokeRect(-14, -12, 24, 24);
    }

    const eqWeapons = this.profile.equipped.weapon ?? [];
    const mounts = hull.weaponMounts.length > 0 ? hull.weaponMounts : [{ x: 24, y: 0 }];
    eqWeapons.forEach((pid, idx) => {
      const p = PARTS[pid];
      const m = mounts[idx % mounts.length];
      if (!p || !m) return;
      const sharedIdx = Math.floor(idx / mounts.length);
      const sharedTotal = Math.ceil((eqWeapons.length - (idx % mounts.length)) / mounts.length);
      const yShift = sharedTotal > 1 ? (sharedIdx - (sharedTotal - 1) / 2) * 8 : 0;
      const col = p.stats.projectileColor ?? 0x38bdf8;
      this.playerTurretGfx.fillStyle(0x0f172a, 1);
      this.playerTurretGfx.fillRect(m.x - 4, m.y + yShift - 3, 8, 6);
      this.playerTurretGfx.fillStyle(col, 1);
      this.playerTurretGfx.fillRect(m.x + 3, m.y + yShift - 1.5, 7, 3);
    });
  }

  private advanceContracts(type: ContractDef['type'], amount: number): void {
    for (const c of this.profile.activeContracts) {
      if (c.type === type && !c.completed) {
        c.progress = Math.min(c.targetKills ?? 1, c.progress + amount);
        if (c.progress >= (c.targetKills ?? 1)) {
          c.completed = true;
          this.showToast(`Contract Ready to Claim: ${c.title}!`);
        }
      }
    }
  }

  private turnInContract(contractId: string): void {
    const idx = this.profile.activeContracts.findIndex((c) => c.id === contractId);
    if (idx < 0) return;
    const c = this.profile.activeContracts[idx];
    if (c.type === 'delivery' || c.type === 'smuggle') {
      const cid = c.requiredCommodity!;
      const req = c.requiredAmount ?? 1;
      const have = this.profile.cargo[cid] ?? 0;
      if (have < req) return;
      removeCommodityFromCargoGrid(this.profile, cid, req);
    } else if (c.progress < (c.targetKills ?? 1)) {
      return;
    }

    this.profile.credits += c.rewardCredits;
    this.profile.score += c.rewardCredits;
    this.profile.reputation[c.faction] = Math.min(100, (this.profile.reputation[c.faction] ?? 0) + c.rewardRep);
    this.profile.activeContracts.splice(idx, 1);
    audio.play('pickup', 0.55);
  }

  private saveNow(): void {
    platform.saveJson(SAVE_KEY, {
      profile: this.profile,
      pos: { x: Math.round(this.playerPos.x), y: Math.round(this.playerPos.y) },
    });
  }

  private syncTouchControls(): void {
    platform.setTouchControls(null);
    if (!this.touchControls) return;
    const show =
      this.screenState === 'playing' &&
      this.dockPhase === 'idle' &&
      this.touchControls.isTouchEnabled();
    const changed = show !== this.touchControls.isVisible();
    this.touchControls.setVisible(show);
    if (changed) {
      this.layoutHud();
    }
  }

  private showToast(msg: string): void {
    this.hudToastText.setText(msg).setVisible(true);
    this.hudToastTimer = 3.2;
  }

  private buildHud(): void {
    this.hudRoot = this.add.container(0, 0).setDepth(50);

    // Top-left status plate
    this.hudTopLeftBg = this.add.graphics();
    this.hudHullBar = this.add.rectangle(0, 0, 120, 10, 0x4ade80).setOrigin(0, 0.5);
    this.hudShieldBar = this.add.rectangle(0, 0, 120, 8, 0x38bdf8).setOrigin(0, 0.5);
    this.hudFuelBar = this.add.rectangle(0, 0, 120, 8, 0xfbbf24).setOrigin(0, 0.5);
    this.hudStatsText = this.add.text(0, 0, '', {
      fontFamily: 'Silkscreen',
      fontSize: '12px',
      color: '#f1f5f9',
      lineSpacing: 4,
    });

    // Top-center orbital tier selector bar
    this.hudOrbitBg = this.add.graphics();
    this.hudOrbitText = this.add
      .text(0, 0, '', {
        fontFamily: 'Silkscreen',
        fontSize: '11px',
        color: '#5eead4',
      })
      .setOrigin(0.5, 0);

    const makeOrbitBtn = (
      key: 'low' | 'mid' | 'high' | 'build',
      label: string,
      action: () => void
    ) => {
      const bw = key === 'build' ? 88 : 56;
      const bg = this.add
        .rectangle(0, 0, bw, 20, 0x131e38, 0.94)
        .setStrokeStyle(1.5, 0x3d5a80)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      const txt = this.add
        .text(0, 0, label, { fontFamily: 'Silkscreen', fontSize: '9px', color: '#f1f5f9' })
        .setOrigin(0.5)
        .setScrollFactor(0);
      bg.on('pointerdown', () => {
        this.hudPointerDown = true;
        action();
      });
      this.hudOrbitButtons.push({ key, bg, txt });
    };

    makeOrbitBtn('low', '1:LOW', () => this.setOrbitTier('low'));
    makeOrbitBtn('mid', '2:MID', () => this.setOrbitTier('mid'));
    makeOrbitBtn('high', '3:HIGH', () => this.setOrbitTier('high'));
    makeOrbitBtn('build', 'B:BUILD', () => this.tryBuildStation());

    // Bottom-left contract plate
    this.hudContractBg = this.add.graphics();
    this.hudContractText = this.add.text(0, 0, '', {
      fontFamily: 'Silkscreen',
      fontSize: '11px',
      color: '#cbd5e1',
      lineSpacing: 3,
    });

    // Bottom-center prompt
    this.hudPromptBg = this.add.graphics();
    this.hudPromptText = this.add
      .text(0, 0, '', {
        fontFamily: 'Silkscreen',
        fontSize: '12px',
        color: '#5eead4',
      })
      .setOrigin(0.5);

    this.hudNavText = this.add
      .text(0, 0, '', {
        fontFamily: 'Silkscreen',
        fontSize: '11px',
        color: '#fbbf24',
        backgroundColor: '#090e1ed9',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setVisible(false);

    this.hudToastText = this.add
      .text(0, 0, '', {
        fontFamily: 'Silkscreen',
        fontSize: '11px',
        color: '#fde68a',
        backgroundColor: '#090e1ecc',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    // Top-right radar minimap
    this.radarHitZone = this.add
      .rectangle(0, 0, 124, 124, 0x000000, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    this.radarHitZone.on('pointerdown', () => {
      this.hudPointerDown = true;
      this.openMap('system');
    });
    this.radarGfx = this.add.graphics();
    this.radarLabel = this.add
      .text(0, 0, 'LOCAL RADAR', {
        fontFamily: 'Silkscreen',
        fontSize: '10px',
        color: '#38bdf8',
      })
      .setOrigin(1, 0);

    const makeBtn = (label: string, action: () => void) => {
      const bg = this.add
        .rectangle(0, 0, 94, 23, 0x131e38, 0.92)
        .setStrokeStyle(2, 0x3d5a80)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });
      const txt = this.add
        .text(0, 0, label, { fontFamily: 'Silkscreen', fontSize: '10px', color: '#f1f5f9' })
        .setOrigin(0.5)
        .setScrollFactor(0);
      bg.on('pointerdown', () => {
        this.hudPointerDown = true;
        action();
      });
      this.hudButtons.push({ bg, txt, action });
    };

    makeBtn('[N] MAP', () => this.openMap());
    makeBtn('[TAB] GEAR', () => this.openLoadout());
    makeBtn('[F] DRONES', () => this.toggleDrones());
    makeBtn('[Z] DAMP', () => this.toggleDampener());
    makeBtn('[M] MUTE', () => {
      this.profile.muted = audio.toggleMute();
      this.showToast(this.profile.muted ? 'Audio Muted' : 'Audio Unmuted');
    });

    this.hudRoot.add([
      this.hudTopLeftBg,
      this.hudHullBar,
      this.hudShieldBar,
      this.hudFuelBar,
      this.hudStatsText,
      this.hudOrbitBg,
      this.hudOrbitText,
      ...this.hudOrbitButtons.flatMap((b) => [b.bg, b.txt]),
      this.hudContractBg,
      this.hudContractText,
      this.hudPromptBg,
      this.hudPromptText,
      this.hudNavText,
      this.hudToastText,
      this.radarHitZone,
      this.radarGfx,
      this.radarLabel,
      ...this.hudButtons.flatMap((b) => [b.bg, b.txt]),
    ]);

    this.hudRoot.setScrollFactor(0, 0, true);
  }

  private layoutHud(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.bgStars?.setSize(w, h);
    this.bgNebula?.setSize(w, h);

    const touchVisible = this.touchControls?.isVisible() ?? false;
    const compact = w < 860;
    const pad = 14;

    // Top-left box
    const tlW = touchVisible && w < 380 ? 216 : compact ? 232 : 268;
    const tlH = 114;
    this.hudTopLeftBg.clear();
    this.hudTopLeftBg.fillStyle(0x090e1e, 0.84).fillRect(pad, pad, tlW, tlH);
    this.hudTopLeftBg.lineStyle(2, 0x3d5a80, 1).strokeRect(pad, pad, tlW, tlH);

    const barX = pad + 62;
    this.hudHullBar.setPosition(barX, pad + 32);
    this.hudShieldBar.setPosition(barX, pad + 48);
    this.hudFuelBar.setPosition(barX, pad + 64);
    this.hudStatsText.setPosition(pad + 10, pad + 8);

    // Top-right radar minimap
    const radarSize = touchVisible && w < 380 ? 84 : compact ? 96 : 124;
    const rx = w - pad - radarSize;
    const ry = pad;
    this.radarHitZone.setPosition(rx, ry).setSize(radarSize, radarSize);
    this.radarLabel.setPosition(w - pad, ry + radarSize + 4);

    // Quick buttons below radar (hidden on touch devices where touch quick-bar is active)
    this.hudButtons.forEach((b, idx) => {
      const bx = w - pad - 47;
      const by = ry + radarSize + 30 + idx * 26;
      b.bg.setPosition(bx, by).setVisible(!touchVisible);
      b.txt.setPosition(bx, by).setVisible(!touchVisible);
    });

    // Bottom-left contract box & prompt defaults (refined per-frame in updateHud)
    this.hudContractText.setPosition(pad + 8, h - pad - 68);
    this.hudNavText.setPosition(w / 2, compact ? pad + 122 : pad);
    this.hudToastText.setPosition(w / 2, compact ? 166 : 62);
    this.hudPromptText.setPosition(w / 2, h - 28);
  }

  private updateHud(): void {
    const show = this.screenState === 'playing';
    this.hudRoot.setVisible(show);
    if (!show) {
      this.waypointWorldGfx.clear();
      return;
    }

    const w = this.scale.width;
    const h = this.scale.height;
    const touchVisible = this.touchControls?.isVisible() ?? false;
    const compact = w < 860;
    const pad = 14;
    const tlW = touchVisible && w < 380 ? 216 : compact ? 232 : 268;
    const barMax = tlW - 86;

    const hullRatio = Phaser.Math.Clamp(this.profile.hullHp / Math.max(1, this.stats.maxHull), 0, 1);
    const shRatio = this.stats.maxShield > 0 ? Phaser.Math.Clamp(this.profile.shieldHp / this.stats.maxShield, 0, 1) : 0;
    const fuelRatio = Phaser.Math.Clamp(this.profile.fuel / Math.max(1, this.profile.maxFuel), 0, 1);

    this.hudHullBar.width = Math.max(2, barMax * hullRatio);
    this.hudShieldBar.width = Math.max(0, barMax * shRatio);
    this.hudFuelBar.width = Math.max(2, barMax * fuelRatio);

    const cargoUsed = getCargoGridCellsUsed(this.profile.cargoGrid ?? []);
    const cargoMass = getCargoMass(this.profile.cargoGrid ?? []);
    const fuelHold = ensureFuelHold(this.profile);
    const hullName = HULLS[this.profile.hullId].name;
    this.hudStatsText.setText(
      `${this.currentSystem.name.toUpperCase()} • ${hullName}\n` +
        `HULL\n` +
        `SHLD\n` +
        `FUEL\n` +
        `${this.profile.credits} CR • ${cargoUsed}/${this.stats.cargoCap} • ${cargoMass}/${this.stats.maxMass}t\n` +
        `FUEL HOLD ${fuelHold}/${this.stats.fuelHoldCap} (${this.profile.autoRefuel !== false ? 'AUTO' : 'MAN'})`
    );

    const radarSize = touchVisible && w < 380 ? 84 : compact ? 96 : 124;

    // Top-center Orbital / Deep Space Build Bar
    const orbPlanet = this.orbitingPlanetId
      ? this.planets.find((p) => p.def.id === this.orbitingPlanetId) ?? this.nearbyPlanet
      : this.nearbyPlanet;
    const orbitBelow = touchVisible ? w < 620 : compact;
    const orbY = orbitBelow ? pad + 122 : pad;
    const barW = touchVisible
      ? orbitBelow
        ? Math.min(344, w - pad * 2)
        : Math.min(312, Math.max(220, w - tlW - radarSize - pad * 4))
      : compact
        ? Math.min(286, w - pad - 114)
        : 312;
    const barCenter = touchVisible ? w / 2 : compact && w < 640 ? pad + barW / 2 : w / 2;
    const barH = 48;
    this.hudOrbitBg.clear();
    if (orbPlanet) {
      const isLocked = this.orbitingPlanetId === orbPlanet.def.id;
      const activeTier: OrbitTierId =
        isLocked && this.orbitingTier ? this.orbitingTier : this.nearbyOrbitTier?.tier ?? 'mid';
      const occ = getOrbitSlotOccupant(
        this.currentSystem,
        this.profile.playerStations,
        orbPlanet.def.id,
        activeTier
      );
      const shortPlanet = orbPlanet.def.name.replace(' (Terra Prime)', '').toUpperCase();
      const statusSuffix = isLocked ? 'LOCKED' : 'IN RANGE';
      const slotSuffix = occ ? occ.station.name.toUpperCase() : 'EMPTY SLOT';

      this.hudOrbitBg.fillStyle(0x090e1e, 0.88).fillRect(barCenter - barW / 2, orbY, barW, barH);
      this.hudOrbitBg
        .lineStyle(2, isLocked ? 0xfbbf24 : 0x2dd4bf, 0.9)
        .strokeRect(barCenter - barW / 2, orbY, barW, barH);

      this.hudOrbitText
        .setText(`${shortPlanet} • ${activeTier.toUpperCase()} (${statusSuffix}) • ${slotSuffix}`)
        .setColor(isLocked ? '#fbbf24' : '#5eead4')
        .setPosition(barCenter, orbY + 5)
        .setVisible(true);

      const scaleX = barW / 312;
      const offsets = [-104 * scaleX, -42 * scaleX, 20 * scaleX, 94 * scaleX];
      this.hudOrbitButtons.forEach((b, idx) => {
        const bx = barCenter + offsets[idx];
        const by = orbY + 34;
        b.bg.setPosition(bx, by).setVisible(true);
        b.txt.setPosition(bx, by).setVisible(true);

        if (b.key === 'build') {
          if (occ?.kind === 'player') {
            b.txt.setText(touchVisible ? 'DOCK' : 'E:DOCK').setColor('#86efac');
            b.bg.setFillStyle(0x14532d, 0.95).setStrokeStyle(1.5, 0x4ade80);
          } else if (occ) {
            b.txt.setText('OCCUPIED').setColor('#94a3b8');
            b.bg.setFillStyle(0x1e293b, 0.85).setStrokeStyle(1.5, 0x475569);
          } else {
            b.txt.setText(touchVisible ? 'BUILD' : 'B:BUILD').setColor('#fef08a');
            b.bg.setFillStyle(0x1e3a2f, 0.95).setStrokeStyle(1.5, 0x4ade80);
          }
        } else {
          const tierOcc = getOrbitSlotOccupant(
            this.currentSystem,
            this.profile.playerStations,
            orbPlanet.def.id,
            b.key
          );
          const isSel = b.key === activeTier;
          const border = isSel
            ? isLocked
              ? 0xfbbf24
              : 0x5eead4
            : tierOcc?.kind === 'player'
              ? 0x4ade80
              : tierOcc
                ? 0x2dd4bf
                : 0x3d5a80;
          const fill = isSel ? (isLocked ? 0x422006 : 0x134e4a) : 0x131e38;
          b.bg.setFillStyle(fill, 0.95).setStrokeStyle(isSel ? 2 : 1.5, border);
          b.txt.setColor(isSel ? '#ffffff' : tierOcc?.kind === 'player' ? '#86efac' : '#cbd5e1');
        }
      });
    } else {
      const deepCheck = this.canBuildDeepSpaceAt(this.playerPos.x, this.playerPos.y);
      this.hudOrbitBg.fillStyle(0x090e1e, 0.86).fillRect(barCenter - barW / 2, orbY, barW, barH);
      this.hudOrbitBg
        .lineStyle(2, deepCheck.ok ? 0x4ade80 : 0x64748b, 0.9)
        .strokeRect(barCenter - barW / 2, orbY, barW, barH);

      const deepLabel = deepCheck.ok
        ? 'DEEP SPACE • BUILDABLE (400+ CR)'
        : 'DEEP SPACE • CLEAR NEARBY STRUCTURE';
      this.hudOrbitText
        .setText(deepLabel)
        .setColor(deepCheck.ok ? '#86efac' : '#94a3b8')
        .setPosition(barCenter, orbY + 5)
        .setVisible(true);

      this.hudOrbitButtons.forEach((b) => {
        if (b.key === 'build') {
          b.bg.setPosition(barCenter, orbY + 34).setVisible(true);
          b.txt.setPosition(barCenter, orbY + 34).setVisible(true);
          if (deepCheck.ok) {
            b.txt.setText(touchVisible ? 'BUILD BASE' : 'B:BUILD BASE').setColor('#fef08a');
            b.bg.setFillStyle(0x1e3a2f, 0.95).setStrokeStyle(1.5, 0x4ade80);
          } else {
            b.txt.setText('TOO CLOSE').setColor('#94a3b8');
            b.bg.setFillStyle(0x1e293b, 0.85).setStrokeStyle(1.5, 0x475569);
          }
        } else {
          b.bg.setVisible(false);
          b.txt.setVisible(false);
        }
      });
    }

    const navY = orbY + 54;
    this.hudNavText.setPosition(barCenter, navY);

    const isPortraitTouch = touchVisible && w < 560;
    const isTinyTouch = touchVisible && (w < 390 || h < 420);
    const promptTop = touchVisible
      ? isPortraitTouch
        ? isTinyTouch
          ? h - 186
          : h - 202
        : h - 122
      : h - 44;
    const contractTop = touchVisible
      ? isPortraitTouch
        ? promptTop - 54
        : h - 170
      : h - pad - 76;

    // Contract summary
    const c = this.profile.activeContracts[0];
    this.hudContractBg.clear();
    if (c) {
      const prog =
        c.type === 'delivery' || c.type === 'smuggle'
          ? `${this.profile.cargo[c.requiredCommodity!] ?? 0}/${c.requiredAmount}`
          : `${c.progress}/${c.targetKills}`;
      const txt = `CONTRACT: ${c.title}\nPROGRESS: ${prog}  (${c.rewardCredits} CR)`;
      this.hudContractText.setText(txt);
      const cw = Math.min(340, this.hudContractText.width + 18);
      this.hudContractBg.fillStyle(0x090e1e, 0.82).fillRect(pad, contractTop, cw, 46);
      this.hudContractBg.lineStyle(2, 0x2dd4bf, 0.7).strokeRect(pad, contractTop, cw, 46);
      this.hudContractText.setPosition(pad + 9, contractTop + 7);
    } else {
      this.hudContractText.setText('');
    }

    // Active Waypoint World Compass (keep synced with orbiting bodies)
    this.waypointWorldGfx.clear();
    let navShowing = false;
    if (this.activeWaypoint && this.activeWaypoint.systemId === this.currentSystem.id) {
      const wp = this.activeWaypoint;
      if (wp.kind === 'station' || wp.kind === 'moon') {
        const st = this.stations.find((s) => s.def.id === wp.id);
        if (st) {
          wp.x = st.x;
          wp.y = st.y;
        }
      } else if (wp.kind === 'player_station') {
        const ps = this.playerStations.find((s) => s.def.id === wp.id);
        if (ps) {
          wp.x = ps.x;
          wp.y = ps.y;
        }
      } else if (wp.kind === 'belt') {
        const br = this.beltRuntimes.find((b) => b.def.id === wp.id);
        if (br) {
          wp.x = br.x;
          wp.y = br.y;
        }
      } else if (wp.kind === 'planet') {
        const pl = this.planets.find((p) => p.def.id === wp.id);
        if (pl) {
          wp.x = pl.def.x;
          wp.y = pl.def.y;
        }
      }
      const dist = Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, wp.x, wp.y);
      if (dist < 130 && wp.kind !== 'gate') {
        this.showToast(`Arrived at ${wp.name}`);
        this.activeWaypoint = null;
        this.hudNavText.setVisible(false);
      } else {
        navShowing = true;
        this.hudNavText.setText(`NAV: ${wp.name.toUpperCase()} • ${Math.round(dist)}m`).setVisible(true);
        const ang = Math.atan2(wp.y - this.playerPos.y, wp.x - this.playerPos.x);
        const r = 92;
        const tipX = this.playerPos.x + Math.cos(ang) * (r + 12);
        const tipY = this.playerPos.y + Math.sin(ang) * (r + 12);
        const leftX = this.playerPos.x + Math.cos(ang - 0.12) * r;
        const leftY = this.playerPos.y + Math.sin(ang - 0.12) * r;
        const rightX = this.playerPos.x + Math.cos(ang + 0.12) * r;
        const rightY = this.playerPos.y + Math.sin(ang + 0.12) * r;
        this.waypointWorldGfx.fillStyle(0xfbbf24, 0.95);
        this.waypointWorldGfx.lineStyle(2, 0x040711, 0.9);
        this.waypointWorldGfx.fillTriangle(tipX, tipY, leftX, leftY, rightX, rightY);
        this.waypointWorldGfx.strokeTriangle(tipX, tipY, leftX, leftY, rightX, rightY);
      }
    } else {
      this.hudNavText.setVisible(false);
    }

    const toastY = (navShowing ? navY + 34 : navY + 12) + 8;
    this.hudToastText.setPosition(barCenter, toastY);

    // Contextual prompt at bottom-center (shifted cleanly above sticks/buttons on touch)
    let prompt = '';
    if (this.nearbyPlayerStation) {
      prompt = touchVisible
        ? `DOCK READY: ${this.nearbyPlayerStation.def.name.toUpperCase()}`
        : `[E] DOCK AT YOUR BASE: ${this.nearbyPlayerStation.def.name.toUpperCase()}`;
    } else if (this.nearbyStation) {
      const kind = this.nearbyStation.def.kind === 'moon' ? 'LAND ON MOON' : 'DOCK AT';
      prompt = touchVisible
        ? `${kind}: ${this.nearbyStation.def.name.toUpperCase()}`
        : `[E] ${kind}: ${this.nearbyStation.def.name.toUpperCase()}`;
    } else if (this.nearbyWarpGate) {
      prompt = touchVisible
        ? `WARP GATE: ${this.currentSystem.warpGate.name.toUpperCase()}`
        : `[E] USE WARP GATE: ${this.currentSystem.warpGate.name.toUpperCase()}  |  [N] STAR MAP`;
    } else if (this.nearbyPlanet) {
      const tier = this.nearbyOrbitTier;
      const occ = tier
        ? getOrbitSlotOccupant(this.currentSystem, this.profile.playerStations, this.nearbyPlanet.def.id, tier.tier)
        : null;
      if (touchVisible) {
        const orbState = this.orbitingPlanetId
          ? `ORBIT: ${(this.orbitingTier ?? 'mid').toUpperCase()}`
          : `${tier?.shortLabel.toUpperCase() ?? ''} ORBIT`;
        const slotLabel = occ ? `SLOT: ${occ.station.name.toUpperCase()}` : 'EMPTY SLOT';
        prompt = `${orbState} • ${slotLabel}`;
      } else {
        const orbLabel = this.orbitingPlanetId
          ? `[O] CYCLE/LEAVE (${(this.orbitingTier ?? 'mid').toUpperCase()})`
          : `[O] LOCK ${tier?.shortLabel.toUpperCase() ?? ''} ORBIT`;
        const slotLabel = occ ? `SLOT: ${occ.station.name.toUpperCase()}` : `[B] BUILD STATION`;
        prompt = compact
          ? `${orbLabel} | ${slotLabel} | [E] LAND`
          : `${orbLabel}  |  ${slotLabel}  |  [E] LAND ON ${this.nearbyPlanet.def.name.toUpperCase()}`;
      }
    } else {
      if (touchVisible) {
        const mode = this.stats.hasDampener
          ? this.profile.dampenerActive
            ? 'DAMPED'
            : 'INERTIA'
          : 'NO DAMPENER';
        prompt = `FLIGHT: ${mode} • DUAL-STICK`;
      } else {
        const mode = this.stats.hasDampener
          ? this.profile.dampenerActive
            ? 'DAMPED [Z]'
            : 'INERTIA [Z]'
          : 'NO DAMPENER';
        prompt = compact
          ? `${mode} | [B] BUILD BASE | [N] MAP`
          : `FLIGHT: ${mode}  |  [B] BUILD DEEP STATION  |  [N] SOLAR MAP  |  FIRE: L-CLICK`;
      }
    }
    this.hudPromptText.setText(prompt);
    const promptH = touchVisible ? 26 : 28;
    this.hudPromptText.setPosition(w / 2, promptTop + promptH / 2);
    const pw = Math.min(w - 28, this.hudPromptText.width + 22);
    this.hudPromptBg.clear();
    this.hudPromptBg.fillStyle(0x090e1e, 0.86).fillRect(w / 2 - pw / 2, promptTop, pw, promptH);
    this.hudPromptBg.lineStyle(2, 0x38bdf8, 0.75).strokeRect(w / 2 - pw / 2, promptTop, pw, promptH);

    if (touchVisible && this.touchControls) {
      const canMineNow =
        this.stats.hasMiningLaser &&
        this.asteroids.some(
          (ast) => Phaser.Math.Distance.Between(this.playerPos.x, this.playerPos.y, ast.sprite.x, ast.sprite.y) <= 300
        );
      const interactLabel = this.nearbyPlayerStation
        ? 'DOCK'
        : this.nearbyStation
          ? this.nearbyStation.def.kind === 'moon'
            ? 'LAND'
            : 'DOCK'
          : this.nearbyWarpGate
            ? 'GATE'
            : this.nearbyPlanet
              ? 'LAND'
              : null;
      const orbitLabel = this.orbitingPlanetId ? 'LEAVE' : this.nearbyPlanet ? 'ORBIT' : null;
      this.touchControls.syncState({
        dronesEquipped: this.stats.equippedDrones.length > 0,
        dronesDeployed: this.dronesDeployed,
        dampenerEquipped: this.stats.hasDampener,
        dampenerActive: this.profile.dampenerActive,
        muted: this.profile.muted,
        canCloak: this.stats.hasCloak,
        cloakReady: this.cloakCooldown <= 0,
        cloakActive: this.cloakTimer > 0,
        canHyper: this.stats.hasHyperdrive,
        hyperReady: this.hyperCooldown <= 0 && this.profile.fuel >= 8,
        interactLabel,
        orbitLabel,
        canMine: canMineNow,
        hasMiningLaser: this.stats.hasMiningLaser,
      });
    }

    // Player-Centered Local Minimap / Tactical Radar
    const rx = w - pad - radarSize;
    const ry = pad;
    const rcx = rx + radarSize / 2;
    const rcy = ry + radarSize / 2;
    const radarRadius = radarSize / 2 - 5;
    const worldRange = this.stats.scannerRange;
    const localScale = radarRadius / worldRange;

    this.radarLabel.setText(`${this.currentSystem.name.toUpperCase()} RADAR`);
    this.radarGfx.clear();
    this.radarGfx.fillStyle(0x060b18, 0.9).fillRect(rx, ry, radarSize, radarSize);
    this.radarGfx.lineStyle(2, 0x38bdf8, 0.85).strokeRect(rx, ry, radarSize, radarSize);

    // Radar concentric range rings & cardinal crosshairs
    this.radarGfx.lineStyle(1, 0x38bdf8, 0.25);
    this.radarGfx.strokeCircle(rcx, rcy, radarRadius);
    this.radarGfx.strokeCircle(rcx, rcy, radarRadius * 0.5);
    this.radarGfx.lineBetween(rcx - radarRadius, rcy, rcx + radarRadius, rcy);
    this.radarGfx.lineBetween(rcx, rcy - radarRadius, rcx, rcy + radarRadius);

    // Subtle radar sweep line
    this.radarGfx.lineStyle(1.5, 0x5eead4, 0.45);
    this.radarGfx.lineBetween(
      rcx,
      rcy,
      rcx + Math.cos(this.radarSweepAngle) * radarRadius,
      rcy + Math.sin(this.radarSweepAngle) * radarRadius
    );

    const toRadarPos = (wx: number, wy: number, clampToRim: boolean): { x: number; y: number; inRange: boolean } => {
      const dx = wx - this.playerPos.x;
      const dy = wy - this.playerPos.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= worldRange) {
        return { x: rcx + dx * localScale, y: rcy + dy * localScale, inRange: true };
      }
      if (!clampToRim || dist < 0.01) {
        return { x: rcx, y: rcy, inRange: false };
      }
      return {
        x: rcx + (dx / dist) * radarRadius,
        y: rcy + (dy / dist) * radarRadius,
        inRange: false,
      };
    };

    // Nearby Asteroids & Belt centers (using live orbiting belt positions)
    for (const belt of this.beltRuntimes) {
      const p = toRadarPos(belt.x, belt.y, false);
      if (p.inRange) {
        this.radarGfx.fillStyle(0x64748b, 0.35);
        this.radarGfx.fillCircle(p.x, p.y, Math.max(3, belt.def.radius * localScale * 0.65));
      }
    }
    for (const ast of this.asteroids) {
      const p = toRadarPos(ast.sprite.x, ast.sprite.y, false);
      if (p.inRange) {
        this.radarGfx.fillStyle(ast.richness === 'crystal' ? 0x7dd3fc : 0x94a3b8, 0.85);
        this.radarGfx.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
    }

    // Central Star (always show on rim if out of range)
    {
      const sp = toRadarPos(this.currentSystem.starX, this.currentSystem.starY, true);
      this.radarGfx.fillStyle(this.currentSystem.starColor, sp.inRange ? 0.95 : 0.65);
      this.radarGfx.fillCircle(sp.x, sp.y, sp.inRange ? 5 : 3);
    }

    // Massive Planets
    for (const pl of this.planets) {
      const pp = toRadarPos(pl.def.x, pl.def.y, true);
      this.radarGfx.fillStyle(pl.def.atmosphereColor, pp.inRange ? 0.9 : 0.6);
      this.radarGfx.fillCircle(pp.x, pp.y, pp.inRange ? 5.5 : 3);
    }

    // Orbital Stations & Moons
    for (const st of this.stations) {
      const sp = toRadarPos(st.x, st.y, true);
      const col = st.def.kind === 'moon' ? 0xfbbf24 : 0x2dd4bf;
      this.radarGfx.fillStyle(col, sp.inRange ? 1 : 0.7);
      const sz = sp.inRange ? 4 : 3;
      this.radarGfx.fillRect(sp.x - sz / 2, sp.y - sz / 2, sz, sz);
    }

    // Player-Built Modular Stations
    for (const ps of this.playerStations) {
      const pp = toRadarPos(ps.x, ps.y, true);
      const sz = pp.inRange ? 5 : 3.5;
      this.radarGfx.fillStyle(0x4ade80, 1);
      this.radarGfx.fillRect(pp.x - sz / 2, pp.y - sz / 2, sz, sz);
      this.radarGfx.lineStyle(1, 0xffffff, 0.9);
      this.radarGfx.strokeRect(pp.x - sz / 2, pp.y - sz / 2, sz, sz);
    }

    // Warp Gate (always tracked on minimap rim when out of range!)
    {
      const gp = toRadarPos(this.currentSystem.warpGate.x, this.currentSystem.warpGate.y, true);
      this.radarGfx.lineStyle(1.5, 0xe879f9, 1);
      this.radarGfx.strokeCircle(gp.x, gp.y, gp.inRange ? 4.5 : 3.5);
      this.radarGfx.fillStyle(0x38bdf8, 1);
      this.radarGfx.fillCircle(gp.x, gp.y, 1.8);
    }

    // Distress Beacons
    for (const b of this.beacons) {
      const bp = toRadarPos(b.x, b.y, true);
      this.radarGfx.fillStyle(0xfde047, 1);
      this.radarGfx.fillCircle(bp.x, bp.y, 2.5);
    }

    // Nearby NPC, Patrol, Pirate, & Bounty Target ships
    for (const ai of this.aiShips) {
      const ap = toRadarPos(ai.sprite.x, ai.sprite.y, ai.isBountyTarget ?? false);
      if (ai.isBountyTarget) {
        this.radarGfx.lineStyle(1.5, 0xfbbf24, 1);
        this.radarGfx.strokeCircle(ap.x, ap.y, 4);
        this.radarGfx.fillStyle(0xf43f5e, 1);
        this.radarGfx.fillCircle(ap.x, ap.y, 2);
      } else if (ap.inRange) {
        const col = ai.role === 'pirate' ? 0xf43f5e : ai.role === 'patrol' ? 0x38bdf8 : 0x4ade80;
        this.radarGfx.fillStyle(col, 1);
        this.radarGfx.fillRect(ap.x - 1.5, ap.y - 1.5, 3, 3);
      }
    }

    // Active Waypoint pip
    if (this.activeWaypoint && this.activeWaypoint.systemId === this.currentSystem.id) {
      const wp = toRadarPos(this.activeWaypoint.x, this.activeWaypoint.y, true);
      this.radarGfx.lineStyle(1.5, 0xfbbf24, 1);
      this.radarGfx.strokeRect(wp.x - 3.5, wp.y - 3.5, 7, 7);
    }

    // Player centered directional chevron
    const cos = Math.cos(this.playerPos.rot);
    const sin = Math.sin(this.playerPos.rot);
    const perpX = -sin;
    const perpY = cos;
    this.radarGfx.fillStyle(0xffffff, 1);
    this.radarGfx.fillTriangle(
      rcx + cos * 5.5,
      rcy + sin * 5.5,
      rcx - cos * 3.5 + perpX * 3.5,
      rcy - sin * 3.5 + perpY * 3.5,
      rcx - cos * 3.5 - perpX * 3.5,
      rcy - sin * 3.5 - perpY * 3.5
    );
  }
}
