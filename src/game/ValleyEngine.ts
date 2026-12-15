import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import {
  COMPANION_BLUEPRINTS,
  buildCompanionDialogue,
  updateCompanionAI,
} from './companions';
import {
  CoreGameState,
  advanceRaceRing,
  applyDialogueChoiceOutcome,
  applyHazardBump,
  collectCrystal,
  createInitialGameState,
  finishMiniGame,
  lightBeacon,
  refreshMostHelpedMemory,
  registerTalkedTo,
  scoreMiniGameHit,
  setBanner,
  startMiniGame,
  stepTimers,
  triggerMysteryGift,
} from './gameState';
import {
  BeaconVisual,
  CharacterRig,
  createBeaconVisual,
  createCharacterRig,
  createCoinMesh,
  createCrownZoneMesh,
  createCrystalMesh,
  createDroneHazardMesh,
  createMysteryBoxMesh,
  createPadMesh,
  createTargetMesh,
} from './models';
import { MultiplayerClient } from './multiplayerClient';
import { gameAudio } from './sound';
import { createProceduralTextures, drawLabelCanvas } from './textures';
import {
  ActiveDialogue,
  CompanionId,
  DialogueChoice,
  GameMode,
  GameSettings,
  HudSnapshot,
  InteractPrompt,
  MiniGameId,
  MultiplayerSnapshot,
  PlayerAccessory,
} from './types';
import {
  BEACON_DEFS,
  CRYSTAL_DEFS,
  HAZARD_DEFS,
  PAD_DEFS,
  PLAYABLE_RADIUS,
  RACE_RINGS,
  RUIN_GATE_POS,
  RUIN_KEY_POS,
  WATER_LEVEL,
  WORLD_RADIUS,
  clampToPlayableIsland,
  distance2D,
  groundHeightAt,
} from './worldMath';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface EnergyOrb {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface TargetDummy {
  mesh: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  radius: number;
  active: boolean;
  respawnTimer: number;
}

interface RushCoin {
  mesh: THREE.Group;
  x: number;
  z: number;
  ruby: boolean;
  active: boolean;
  respawnTimer: number;
}

interface RemoteRigEntry {
  rig: CharacterRig;
  smoothX: number;
  smoothY: number;
  smoothZ: number;
  smoothYaw: number;
  accessory: PlayerAccessory;
  walkPhase: number;
  lastEmoteRendered: string;
}

const MAX_PARTICLES = 180;

// Reusable scratch math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onDialogueOpen: (dialogue: ActiveDialogue | null) => void;
}

export class ValleyEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ReturnType<typeof createProceduralTextures>;

  private state: CoreGameState;
  private settings: GameSettings = {
    soundEnabled: true,
    autoFollowCamera: true,
    aiChatMode: false,
    touchControlsMode: 'auto',
  };

  private localPlayerName = 'Explorer';
  private localAccessory: PlayerAccessory = 'heroPack';
  private mpClient: MultiplayerClient;
  private mpSnapshot: MultiplayerSnapshot = {
    connected: false,
    status: 'offline',
    roomCode: 'SUN01',
    localPlayerId: null,
    localPlayerName: 'Explorer',
    players: [],
    chatMessages: [],
  };

  private playerRig: CharacterRig;
  private remotePlayerRigs: Map<string, RemoteRigEntry> = new Map();
  private companionRigs: Map<CompanionId, CharacterRig> = new Map();
  private crystalMeshes: Map<string, { group: THREE.Group; pillar: THREE.Mesh }> = new Map();
  private coinMeshes: Array<{ x: number; z: number; collected: boolean; mesh: THREE.Group }> = [];
  private beaconVisuals: BeaconVisual[] = [];
  private hazardMeshes: THREE.Group[] = [];
  private raceRingMeshes: THREE.Mesh[] = [];
  private mysteryBoxes: Array<{ id: number; x: number; z: number; active: boolean; mesh: THREE.Group }> = [];
  private ruinGateSlab!: THREE.Mesh;
  private ruinKeyMesh!: THREE.Group;
  private campFlameMesh!: THREE.Mesh;
  private campLight: THREE.PointLight | null = null;
  private workshopWheel!: THREE.Mesh;
  private waterMesh!: THREE.Mesh;
  private cloudGroups: THREE.Group[] = [];

  // Mini-game dynamic world entities
  private energyOrbs: EnergyOrb[] = [];
  private blasterTargets: TargetDummy[] = [];
  private rushCoins: RushCoin[] = [];
  private crownZoneMesh!: THREE.Group;
  private crownPos = { x: -1.5, z: 14.5 };
  private crownTickTimer = 0;
  private orbCooldown = 0;

  // Pooled particles
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Player physics
  private playerX = 0;
  private playerY = groundHeightAt(0, 7.5);
  private playerZ = 7.5;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerYaw = Math.PI;
  private playerGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpHeld = false;
  private playerSquashX = 1;
  private playerSquashY = 1;
  private walkPhase = 0;
  private invulnTimer = 0;
  private padCooldown = 0;
  private fireworkTimer = 0;
  private localEmoteTimer = 0;

  // Camera orbit
  private camYaw = 0;
  private camPitch = 0.36;
  private camPos = new THREE.Vector3(0, 12, 22);
  private camTarget = new THREE.Vector3(0, 2, 0);
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private trauma = 0;

  // Input
  private keysPressed: Set<string> = new Set();
  private interactQueued = false;
  private orbQueued = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private activeDialogueOpen = false;

  // Loop management
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hudSyncTimer = 0;
  private resizeObserver: ResizeObserver;
  private basePixelRatio = 1;
  private renderScale = 1;
  private qualityCheckElapsed = 0;
  private slowFrameSamples = 0;
  private fastFrameSamples = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.state = createInitialGameState('timed');

    this.mpClient = new MultiplayerClient({
      onSnapshot: (snap) => {
        this.mpSnapshot = snap;
        this.syncRemotePlayerMeshes();
        this.emitHudSnapshot();
      },
      onInitSync: ({ collectedCrystals, litBeacons }) => {
        for (const cid of collectedCrystals) {
          collectCrystal(this.state, cid, true);
        }
        for (const bid of litBeacons) {
          lightBeacon(this.state, bid, true);
        }
        this.emitHudSnapshot();
      },
      onCrystalCollectedRemote: (crystalId) => {
        if (collectCrystal(this.state, crystalId, true)) {
          gameAudio.playCrystal();
          this.emitHudSnapshot();
        }
      },
      onBeaconLitRemote: (beaconId) => {
        if (lightBeacon(this.state, beaconId, true)) {
          gameAudio.playBeaconLit();
          this.emitHudSnapshot();
        }
      },
      onMiniGameStartedRemote: (miniGameId, byName) => {
        setBanner(this.state, `${byName} started ${miniGameId.replace('_', ' ')}! Join via [G] Games!`, 4.0);
        this.emitHudSnapshot();
      },
      onRoomResetRemote: () => {
        this.resetWorld(this.state.mode);
        setBanner(this.state, 'Multiplayer room reset for a fresh adventure!', 3.2);
        this.emitHudSnapshot();
      },
    });

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.84;
    this.basePixelRatio = this.isSoftwareGl
      ? 0.8
      : Math.min(window.devicePixelRatio || 1, 1.1);
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const horizonColor = new THREE.Color(0x9bd2fa);
    this.scene.background = horizonColor;
    this.scene.fog = new THREE.FogExp2(0xb6e0fc, 0.0042);

    const aspect = (container.clientWidth || 1280) / (container.clientHeight || 720);
    this.camera = new THREE.PerspectiveCamera(54, aspect, 0.25, 320);
    this.camera.position.set(0, 14, 32);
    this.camera.lookAt(0, 2.5, -2);

    // Studio environment reflection (mandatory on all devices)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.setupSkyAndClouds();
    this.setupLighting();
    this.buildWorld();
    this.playerRig = this.createHero();
    this.scene.add(this.playerRig.root);
    this.buildCompanions();
    this.buildCollectiblesAndProps();
    this.buildMiniGameProps();
    this.buildParticlePool();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.renderer.render(this.scene, this.camera);
    this.emitHudSnapshot();
    this.scheduleNextFrame();
  }

  private setupSkyAndClouds(): void {
    const sky = new Sky();
    sky.scale.setScalar(450);
    const uniforms = sky.material.uniforms;
    uniforms['turbidity'].value = 1.6;
    uniforms['rayleigh'].value = 2.3;
    uniforms['mieCoefficient'].value = 0.002;
    uniforms['mieDirectionalG'].value = 0.78;

    const phi = THREE.MathUtils.degToRad(90 - 48); // crisp high sun elevation for rich blue sky
    const theta = THREE.MathUtils.degToRad(142);
    const sunPos = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    uniforms['sunPosition'].value.copy(sunPos);
    this.scene.add(sky);

    // Soft layered 3D clouds drifting across the valley sky
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    for (let i = 0; i < 9; i++) {
      const grp = new THREE.Group();
      const angle = (i / 9) * Math.PI * 2;
      const dist = 62 + (i % 3) * 24;
      grp.position.set(
        Math.cos(angle) * dist,
        34 + (i % 3) * 6,
        Math.sin(angle) * dist,
      );
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(3.2 + ((p + i) % 3) * 1.1, 10, 8),
          cloudMat,
        );
        puff.scale.set(1.4, 0.72, 1.0);
        puff.position.set((p - 1) * 3.1, (p % 2) * 0.9, ((p * 2) % 3) * 0.8);
        grp.add(puff);
      }
      this.scene.add(grp);
      this.cloudGroups.push(grp);
    }
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xd9f2ff, 0x3e6530, 0.68);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0c8, 1.45);
    sun.position.set(38, 54, 30);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(512, 512);
    const d = 58;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 145;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x9fd3ff, 0.44);
    rim.position.set(-42, 26, -36);
    this.scene.add(rim);
  }

  private buildWorld(): void {
    // 1. Sculpted vertex-colored Valley Island Terrain with meadow bump relief
    const size = WORLD_RADIUS * 2.15;
    const segs = 80;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cMeadow = new THREE.Color(0x63c258);
    const cPath = new THREE.Color(0xdcc18a);
    const cStone = new THREE.Color(0x94a0ad);
    const cSand = new THREE.Color(0xe6d39a);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = groundHeightAt(x, z);
      pos.setY(i, y);

      const radial = Math.hypot(x, z);
      const col = cMeadow.clone();
      if (y < -0.25 || radial > PLAYABLE_RADIUS - 3) {
        col.copy(cSand);
      } else if (y > 2.2) {
        col.lerp(cStone, Math.min(1, (y - 2.2) / 2.2));
      } else if (Math.abs(x - 1) < 3.4 && z > -24 && z < 16) {
        col.lerp(cPath, 0.75);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.meadowMap,
      bumpMap: this.textures.meadowBump,
      bumpScale: 0.08,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // 2. Realistic Shimmering Water with Animated Normal Ripples
    const waterGeo = new THREE.CircleGeometry(WORLD_RADIUS * 2.6, 56);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      normalMap: this.textures.waterNormalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.16,
      metalness: 0.28,
      transparent: true,
      opacity: 0.88,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = WATER_LEVEL;
    this.scene.add(this.waterMesh);

    // 3. Main Wooden Bridge & North Stepping-Stone Bridge
    this.buildBridges();

    // 4. Camp, Lantern Posts, Talha Workshop, Hassan Market, Azan Ruin Gate, Beacons
    this.buildLandmarks();

    // 5. Instanced Pine Trees, Boulders, Grass Tufts & Wildflowers
    this.buildInstancedFoliage();
  }

  private buildBridges(): void {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.woodMap,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.04,
      roughness: 0.78,
      metalness: 0.04,
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });

    const plankCount = 18;
    for (let i = 0; i < plankCount; i++) {
      const t = (i + 0.5) / plankCount;
      const x = -21.5 + t * 17;
      const y = groundHeightAt(x, 0);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.28, 6.4), woodMat);
      plank.position.set(x, y - 0.12, 0);
      plank.receiveShadow = true;
      plank.castShadow = !this.isSoftwareGl;
      this.scene.add(plank);
    }
    for (const pz of [-3.1, 3.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.2, 0.2), postMat);
      rail.position.set(-13, groundHeightAt(-13, 0) + 1.05, pz);
      this.scene.add(rail);
    }
    for (const px of [-21, -13, -5]) {
      for (const pz of [-3.1, 3.1]) {
        const y = groundHeightAt(px, 0);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.2, 8), postMat);
        post.position.set(px, y + 0.15, pz);
        post.castShadow = !this.isSoftwareGl;
        this.scene.add(post);
      }
    }

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.stoneMap,
      bumpMap: this.textures.stoneBump,
      bumpScale: 0.06,
      roughness: 0.85,
    });
    const northDeck = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.4, 4.8), stoneMat);
    northDeck.position.set(-13, 0.52, -23);
    northDeck.receiveShadow = true;
    this.scene.add(northDeck);
  }

  private buildLandmarks(): void {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.stoneMap,
      bumpMap: this.textures.stoneBump,
      bumpScale: 0.06,
      roughness: 0.82,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.woodMap,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.04,
      roughness: 0.78,
    });

    // A. Central Campfire & Stone Ring offset left-front of spawn
    const campY = groundHeightAt(-3.2, 5.2);
    const campGroup = new THREE.Group();
    campGroup.position.set(-3.2, campY, 5.2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), stoneMat);
      rock.position.set(Math.cos(a) * 1.15, 0.16, Math.sin(a) * 1.15);
      campGroup.add(rock);
    }
    const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.4, 8), woodMat);
    log1.rotation.z = Math.PI / 2;
    log1.rotation.y = 0.5;
    log1.position.y = 0.15;
    const log2 = log1.clone();
    log2.rotation.y = -0.6;
    campGroup.add(log1, log2);

    this.campFlameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.1, 7),
      new THREE.MeshStandardMaterial({
        color: 0xffb703,
        emissive: 0xff6b00,
        emissiveIntensity: 1.8,
        roughness: 0.3,
      }),
    );
    this.campFlameMesh.position.y = 0.7;
    campGroup.add(this.campFlameMesh);

    this.campLight = new THREE.PointLight(0xff9e2c, 2.2, 16, 1.8);
    this.campLight.position.set(0, 1.5, 0);
    campGroup.add(this.campLight);
    this.scene.add(campGroup);

    // Trail Lantern Posts for warm atmospheric realism
    const lanternPositions = [
      { x: 4.5, z: 3.5 },
      { x: -4.8, z: -2.6 },
      { x: 4.2, z: -14 },
      { x: 11.5, z: 7.5 },
    ];
    const lanternGlassMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    for (const lp of lanternPositions) {
      const ly = groundHeightAt(lp.x, lp.z);
      const lGrp = new THREE.Group();
      lGrp.position.set(lp.x, ly, lp.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.6, 8), woodMat);
      post.position.y = 1.3;
      post.castShadow = !this.isSoftwareGl;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.1), woodMat);
      arm.position.set(0.25, 2.5, 0);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.36, 6), lanternGlassMat);
      lamp.position.set(0.5, 2.28, 0);
      lGrp.add(post, arm, lamp);
      this.scene.add(lGrp);
    }

    // B. Talha's Workshop at (14.5, -5.5)
    const wsY = groundHeightAt(14.5, -5.5);
    const ws = new THREE.Group();
    ws.position.set(14.5, wsY, -5.5);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 1.6), woodMat);
    bench.position.y = 0.45;
    bench.castShadow = !this.isSoftwareGl;
    ws.add(bench);
    for (const px of [-1.5, 1.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.8, 0.22), woodMat);
      post.position.set(px, 1.4, -0.6);
      ws.add(post);
    }
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.18, 2.3),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.6 }),
    );
    awning.position.set(0, 2.75, 0.1);
    awning.rotation.x = 0.14;
    ws.add(awning);

    this.workshopWheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.12, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 }),
    );
    this.workshopWheel.position.set(0, 1.45, 0);
    ws.add(this.workshopWheel);
    this.scene.add(ws);

    // C. Hassan's Market Stall at (13.2, 11.2)
    const mkY = groundHeightAt(13.2, 11.2);
    const mk = new THREE.Group();
    mk.position.set(13.2, mkY, 11.2);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 1.4), woodMat);
    counter.position.y = 0.5;
    mk.add(counter);
    for (const px of [-1.5, 1.5]) {
      for (const pz of [-0.6, 0.6]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.7, 8), woodMat);
        p.position.set(px, 1.35, pz);
        mk.add(p);
      }
    }
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.5, 1.1, 4),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 }),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.1;
    mk.add(roof);
    this.scene.add(mk);

    // D. Azan's Ancient Ruin Gate at RUIN_GATE_POS (5, -27.5)
    const gateY = groundHeightAt(RUIN_GATE_POS.x, RUIN_GATE_POS.z);
    const gate = new THREE.Group();
    gate.position.set(RUIN_GATE_POS.x, gateY, RUIN_GATE_POS.z);
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 1.6), stoneMat);
    pillarL.position.set(-2.5, 2.6, 0);
    const pillarR = pillarL.clone();
    pillarR.position.x = 2.5;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.1, 1.8), stoneMat);
    lintel.position.set(0, 5.4, 0);
    gate.add(pillarL, pillarR, lintel);

    this.ruinGateSlab = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 4.4, 0.65),
      new THREE.MeshStandardMaterial({
        color: 0x6d28d9,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.35,
        roughness: 0.55,
      }),
    );
    this.ruinGateSlab.position.set(0, 2.2, 0);
    gate.add(this.ruinGateSlab);
    this.scene.add(gate);

    // E. 3 Summit Beacon Shrines
    this.beaconVisuals = BEACON_DEFS.map((b, idx) => {
      const y = groundHeightAt(b.x, b.z);
      const vis = createBeaconVisual(
        b,
        y,
        this.textures.stoneMap,
        this.textures.stoneBump,
        !this.isSoftwareGl,
        idx < 3,
      );
      this.scene.add(vis.group);
      return vis;
    });
  }

  private buildInstancedFoliage(): void {
    // 68 Multi-tier Pine Trees
    const treePositions: Array<{ x: number; z: number; scale: number }> = [];
    for (let i = 0; i < 118 && treePositions.length < 68; i++) {
      const angle = i * 2.39996;
      const r = 18 + (i / 118) * (PLAYABLE_RADIUS - 16);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = groundHeightAt(x, z);
      if (y < 0.05) continue;
      if (BEACON_DEFS.some((b) => distance2D(x, z, b.x, b.z) < 9.5)) continue;
      if (CRYSTAL_DEFS.some((c) => distance2D(x, z, c.x, c.z) < 4.0)) continue;
      if (distance2D(x, z, 0, 6) < 14) continue;
      if (distance2D(x, z, RUIN_GATE_POS.x, RUIN_GATE_POS.z) < 8.5) continue;
      if (distance2D(x, z, 14.5, -5.5) < 6.5) continue;
      if (distance2D(x, z, 13.2, 11.2) < 6.5) continue;
      if (Math.abs(z) < 5 && x > -23 && x < -3) continue;
      treePositions.push({ x, z, scale: 0.85 + ((i * 17) % 30) / 100 });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 2.0, 8);
    trunkGeo.translate(0, 1.0, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x6b3e1e,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.05,
      roughness: 0.9,
    });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    // Foliage shadows are expensive and add little gameplay value.
    // Keep the main sun shadow for characters and landmarks instead.
    trunkInst.castShadow = false;

    const cone1Geo = new THREE.ConeGeometry(1.7, 2.5, 8);
    cone1Geo.translate(0, 2.75, 0);
    const cone2Geo = new THREE.ConeGeometry(1.3, 2.2, 8);
    cone2Geo.translate(0, 4.1, 0);
    const cone3Geo = new THREE.ConeGeometry(0.85, 1.7, 8);
    cone3Geo.translate(0, 5.25, 0);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02 });
    const cone1Inst = new THREE.InstancedMesh(cone1Geo, leafMat, treePositions.length);
    const cone2Inst = new THREE.InstancedMesh(cone2Geo, leafMat, treePositions.length);
    const cone3Inst = new THREE.InstancedMesh(cone3Geo, leafMat, treePositions.length);
    cone1Inst.castShadow = false;
    cone2Inst.castShadow = false;

    treePositions.forEach((tp, idx) => {
      const y = groundHeightAt(tp.x, tp.z);
      _vec3A.set(tp.x, y, tp.z);
      _quat.setFromAxisAngle(_vec3B.set(0, 1, 0), (idx * 1.1) % (Math.PI * 2));
      _scale.setScalar(tp.scale);
      _mat4.compose(_vec3A, _quat, _scale);
      trunkInst.setMatrixAt(idx, _mat4);
      cone1Inst.setMatrixAt(idx, _mat4);
      cone2Inst.setMatrixAt(idx, _mat4);
      cone3Inst.setMatrixAt(idx, _mat4);

      _color.setHSL(0.36 + ((idx % 5) - 2) * 0.015, 0.62, 0.18 + (idx % 3) * 0.025);
      cone1Inst.setColorAt(idx, _color);
      _color.offsetHSL(0.01, 0, 0.04);
      cone2Inst.setColorAt(idx, _color);
      _color.offsetHSL(0.01, 0, 0.04);
      cone3Inst.setColorAt(idx, _color);
    });
    trunkInst.computeBoundingSphere();
    cone1Inst.computeBoundingSphere();
    cone2Inst.computeBoundingSphere();
    cone3Inst.computeBoundingSphere();
    this.scene.add(trunkInst, cone1Inst, cone2Inst, cone3Inst);

    // 40 Instanced Boulders with stone bump relief
    const rockGeo = new THREE.DodecahedronGeometry(0.85, 0);
    rockGeo.translate(0, 0.42, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: this.textures.stoneBump,
      bumpScale: 0.05,
      roughness: 0.9,
      metalness: 0.04,
    });
    const rockCount = 40;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
      const angle = i * 1.7 + 0.5;
      const r = 15 + ((i * 19) % 40);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = groundHeightAt(x, z);
      _vec3A.set(x, y - 0.1, z);
      _quat.setFromAxisAngle(_vec3B.set(0, 1, 0), i * 0.9);
      const s = 0.75 + (i % 5) * 0.18;
      _scale.set(s * 1.2, s * 0.85, s);
      _mat4.compose(_vec3A, _quat, _scale);
      rockInst.setMatrixAt(i, _mat4);
      _color.setHSL(0.58, 0.1, 0.34 + (i % 4) * 0.03);
      rockInst.setColorAt(i, _color);
    }
    rockInst.computeBoundingSphere();
    this.scene.add(rockInst);

    // 140 Instanced Meadow Wildflowers & Low Grass Tufts (strictly off bridges/paths/camp)
    const tuftGeo = new THREE.ConeGeometry(0.15, 0.24, 6);
    tuftGeo.translate(0, 0.12, 0);
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const tuftCount = 140;
    const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    let placed = 0;
    for (let i = 0; i < 420 && placed < tuftCount; i++) {
      const h1 = Math.abs((Math.sin(i * 12.9898 + 1.3) * 43758.5453) % 1);
      const h2 = Math.abs((Math.sin(i * 78.233 + 2.7) * 43758.5453) % 1);
      const angle = h1 * Math.PI * 2;
      const r = 7 + Math.sqrt(h2) * (PLAYABLE_RADIUS - 11);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = groundHeightAt(x, z);
      if (y < 0.12) continue;
      // Exclude wooden bridge, north stone deck, campfire, pathways, stalls, and river
      if (x >= -24 && x <= -1.5 && Math.abs(z) <= 5.4) continue;
      if (x >= -22 && x <= -4 && z <= -18 && z >= -27) continue;
      if (distance2D(x, z, -3.2, 5.2) < 3.6) continue;
      if (distance2D(x, z, 0, 7.5) < 3.4) continue;
      if (distance2D(x, z, 14.5, -5.5) < 3.5) continue;
      if (distance2D(x, z, 13.2, 11.2) < 3.5) continue;
      if (Math.abs(x - 1) < 3.6 && z > -22 && z < 15) continue;
      if (Math.abs(x - (-13 + Math.sin(z * 0.05) * 3)) < 4.4) continue;

      _vec3A.set(x, y, z);
      _quat.setFromAxisAngle(_vec3B.set(0, 1, 0), h1 * Math.PI * 2);
      const s = 0.72 + (i % 4) * 0.14;
      _scale.set(s * 1.15, s * 0.85, s * 1.15);
      _mat4.compose(_vec3A, _quat, _scale);
      tuftInst.setMatrixAt(placed, _mat4);
      if (i % 5 === 0) {
        _color.setHex(0xfef08a); // buttercup flower
      } else if (i % 9 === 0) {
        _color.setHex(0xf9a8d4); // meadow blossom
      } else {
        _color.setHSL(0.34, 0.58, 0.26 + (i % 3) * 0.04);
      }
      tuftInst.setColorAt(placed, _color);
      placed++;
    }
    tuftInst.count = placed;
    tuftInst.computeBoundingSphere();
    this.scene.add(tuftInst);
  }

  private createHero(): CharacterRig {
    const rig = createCharacterRig({
      name: this.localPlayerName,
      accentColor: '#38bdf8',
      shirtHex: 0x0284c7,
      trimHex: 0xfbbf24,
      hatHex: 0x0369a1,
      skinHex: 0xf3c49d,
      accessory: this.localAccessory,
      shadowMap: this.textures.contactShadowMap,
      castShadow: !this.isSoftwareGl,
      includeLabel: false,
    });
    rig.root.position.set(this.playerX, this.playerY, this.playerZ);
    rig.root.rotation.y = this.playerYaw;
    return rig;
  }

  private buildCompanions(): void {
    for (let i = 0; i < this.state.companions.length; i++) {
      const c = this.state.companions[i];
      const bp = COMPANION_BLUEPRINTS[i];
      const rig = createCharacterRig({
        name: c.name,
        accentColor: c.accentColor,
        shirtHex: c.shirtHex,
        trimHex: c.trimHex,
        hatHex: c.hatHex,
        skinHex: c.skinHex,
        accessory: bp.accessory,
        shadowMap: this.textures.contactShadowMap,
        castShadow: !this.isSoftwareGl,
        includeLabel: true,
      });
      const y = groundHeightAt(c.x, c.z);
      rig.root.position.set(c.x, y, c.z);
      rig.root.rotation.y = c.facing;
      this.scene.add(rig.root);
      this.companionRigs.set(c.id, rig);
    }
  }

  private buildCollectiblesAndProps(): void {
    for (const c of CRYSTAL_DEFS) {
      const group = createCrystalMesh(this.textures.contactShadowMap);
      const y = groundHeightAt(c.x, c.z);
      group.position.set(c.x, y, c.z);
      group.visible = !c.rewardSource;
      this.scene.add(group);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.55, 22, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        }),
      );
      pillar.position.set(c.x, y + 11, c.z);
      pillar.visible = false;
      this.scene.add(pillar);

      this.crystalMeshes.set(c.id, { group, pillar });
    }

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = i % 2 === 0 ? 11 + (i % 5) * 3 : 20 + (i % 4) * 4;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = groundHeightAt(x, z);
      const mesh = createCoinMesh(false);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.coinMeshes.push({ x, z, collected: false, mesh });
    }

    for (const pad of PAD_DEFS) {
      const mesh = createPadMesh(pad.type);
      const y = groundHeightAt(pad.x, pad.z);
      mesh.position.set(pad.x, y, pad.z);
      if (pad.type === 'speed' && pad.dirX !== undefined && pad.dirZ !== undefined) {
        mesh.rotation.y = Math.atan2(pad.dirX, pad.dirZ);
      }
      this.scene.add(mesh);
    }

    this.hazardMeshes = HAZARD_DEFS.map((h) => {
      const mesh = createDroneHazardMesh(this.textures.contactShadowMap);
      const y = groundHeightAt(h.centerX + h.radius, h.centerZ);
      mesh.position.set(h.centerX + h.radius, y, h.centerZ);
      this.scene.add(mesh);
      return mesh;
    });

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    this.raceRingMeshes = RACE_RINGS.map((ring) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.16, 10, 24), ringMat);
      const y = groundHeightAt(ring.x, ring.z);
      m.position.set(ring.x, y + ring.yOffset, ring.z);
      m.visible = false;
      this.scene.add(m);
      return m;
    });

    this.ruinKeyMesh = new THREE.Group();
    const keyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      metalness: 0.85,
      roughness: 0.18,
    });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 16), keyMat);
    bow.position.y = 1.05;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), keyMat);
    shaft.position.y = 0.65;
    this.ruinKeyMesh.add(bow, shaft);
    this.ruinKeyMesh.position.set(
      RUIN_KEY_POS.x,
      groundHeightAt(RUIN_KEY_POS.x, RUIN_KEY_POS.z),
      RUIN_KEY_POS.z,
    );
    this.scene.add(this.ruinKeyMesh);

    this.spawnMysteryBox(-2.5, 15.0);
  }

  private buildMiniGameProps(): void {
    // 8 Targets for Starlight Target Range
    const targetCoords = [
      { x: 11, z: -2 },
      { x: 17, z: -9 },
      { x: 8, z: -13 },
      { x: -7, z: 12 },
      { x: -12, z: -3 },
      { x: 6, z: 14 },
      { x: 19, z: 2 },
      { x: -2, z: -9 },
    ];
    this.blasterTargets = targetCoords.map((tc, i) => {
      const mesh = createTargetMesh();
      const baseY = groundHeightAt(tc.x, tc.z) + 2.1;
      mesh.position.set(tc.x, baseY, tc.z);
      mesh.visible = false;
      this.scene.add(mesh);
      return {
        mesh,
        baseX: tc.x,
        baseY,
        baseZ: tc.z,
        phase: i * 0.9,
        radius: 1.8 + (i % 3) * 0.6,
        active: false,
        respawnTimer: 0,
      };
    });

    // 14 Coins for River Coin Frenzy
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = 10 + (i % 3) * 6;
      const x = Math.cos(a) * r - 3;
      const z = Math.sin(a) * r;
      const ruby = i % 4 === 0;
      const mesh = createCoinMesh(ruby);
      mesh.position.set(x, groundHeightAt(x, z), z);
      mesh.visible = false;
      this.scene.add(mesh);
      this.rushCoins.push({ mesh, x, z, ruby, active: false, respawnTimer: 0 });
    }

    // Crown Zone for Summit Crown Hold
    this.crownZoneMesh = createCrownZoneMesh();
    this.crownZoneMesh.position.set(
      this.crownPos.x,
      groundHeightAt(this.crownPos.x, this.crownPos.z),
      this.crownPos.z,
    );
    this.crownZoneMesh.visible = false;
    this.scene.add(this.crownZoneMesh);
  }

  private spawnMysteryBox(x: number, z: number): void {
    const mesh = createMysteryBoxMesh();
    mesh.position.set(x, groundHeightAt(x, z), z);
    this.scene.add(mesh);
    this.mysteryBoxes.push({
      id: this.mysteryBoxes.length + 1,
      x,
      z,
      active: true,
      mesh,
    });
  }

  private buildParticlePool(): void {
    const geo = new THREE.OctahedronGeometry(0.18, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xfbbf24),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.set(0xfbbf24));
    }
    this.scene.add(this.particleMesh);
  }

  private spawnParticleBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 5,
  ): void {
    for (let i = 0; i < count; i++) {
      const particleIndex = this.particleCursor;
      const slot = this.particles[particleIndex];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const up = 2 + Math.random() * speed;
      const horiz = (0.3 + Math.random() * 0.7) * speed;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(a) * horiz;
      slot.vy = up;
      slot.vz = Math.sin(a) * horiz;
      slot.maxLife = 0.45 + Math.random() * 0.45;
      slot.life = slot.maxLife;
      slot.scale = 0.8 + Math.random() * 0.9;
      slot.color.setHex(colorHex);
      this.particleMesh.setColorAt(particleIndex, slot.color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  // Public API for React UI
  public startGame(
    mode?: GameMode,
    options?: { playerName?: string; roomCode?: string; accessory?: PlayerAccessory },
  ): void {
    const chosenMode = mode ?? this.state.mode;
    if (options?.playerName) {
      this.localPlayerName = options.playerName.trim().slice(0, 18) || 'Explorer';
    }
    if (options?.accessory && options.accessory !== this.localAccessory) {
      this.setPlayerAccessory(options.accessory);
    }

    this.resetWorld(chosenMode);
    if (chosenMode === 'multiplayer') {
      this.applyMultiplayerCampOffset(this.localPlayerName);
    }
    this.state.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.keysPressed.clear();
    this.activeDialogueOpen = false;
    this.callbacks.onDialogueOpen(null);

    if (chosenMode === 'multiplayer') {
      const roomCode = options?.roomCode ?? this.mpSnapshot.roomCode ?? 'SUN01';
      this.mpClient.connect({
        roomCode,
        playerName: this.localPlayerName,
        accessory: this.localAccessory,
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        yaw: this.playerYaw,
      });
      setBanner(this.state, `Joined Room ${roomCode.toUpperCase()}! Explore or open [G] Games!`, 4.0);
    } else {
      if (this.mpClient.isConnected()) {
        this.mpClient.disconnect();
      }
      setBanner(this.state, 'Explore the valley! Talk to Sanan or press [G] for Mini-Games!', 4.0);
    }
    const camDist = 11.2;
    const horizDist = Math.cos(this.camPitch) * camDist;
    const heightOffset = Math.sin(this.camPitch) * camDist + 2.4;
    this.camPos.set(
      this.playerX + Math.sin(this.camYaw) * horizDist,
      this.playerY + heightOffset,
      this.playerZ + Math.cos(this.camYaw) * horizDist,
    );
    this.camTarget.set(this.playerX, this.playerY + 1.55, this.playerZ);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.emitHudSnapshot();
  }

  private applyMultiplayerCampOffset(name: string): void {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) | 0;
    }
    const angle = ((Math.abs(hash) % 12) / 12) * Math.PI * 2;
    this.playerX = Math.cos(angle) * 2.1;
    this.playerZ = 7.5 + Math.sin(angle) * 2.1;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
  }

  public joinMultiplayerRoom(roomCode: string, playerName: string, accessory?: PlayerAccessory): void {
    this.localPlayerName = playerName.trim().slice(0, 18) || 'Explorer';
    if (accessory && accessory !== this.localAccessory) {
      this.setPlayerAccessory(accessory);
    }
    this.state.mode = 'multiplayer';
    if (this.state.phase !== 'playing') {
      this.resetWorld('multiplayer');
      this.applyMultiplayerCampOffset(this.localPlayerName);
      this.state.phase = 'playing';
      document.body.dataset.state = 'playing';
      this.keysPressed.clear();
      this.activeDialogueOpen = false;
      this.callbacks.onDialogueOpen(null);
    }
    this.mpClient.connect({
      roomCode,
      playerName: this.localPlayerName,
      accessory: this.localAccessory,
      x: this.playerX,
      y: this.playerY,
      z: this.playerZ,
      yaw: this.playerYaw,
    });
    setBanner(this.state, `Connected to Multiplayer Room ${roomCode.toUpperCase()}!`, 3.6);
    this.emitHudSnapshot();
  }

  public leaveMultiplayer(): void {
    this.mpClient.disconnect();
    if (this.state.mode === 'multiplayer') {
      this.state.mode = 'chill';
    }
    this.syncRemotePlayerMeshes();
    this.emitHudSnapshot();
  }

  public setPlayerAccessory(accessory: PlayerAccessory): void {
    this.localAccessory = accessory;
    this.scene.remove(this.playerRig.root);
    this.playerRig = this.createHero();
    this.scene.add(this.playerRig.root);
  }

  public sendChatMessage(text: string): void {
    this.mpClient.sendChat(text);
  }

  public sendEmote(emote: string): void {
    this.localEmoteTimer = 2.6;
    this.spawnParticleBurst(this.playerX, this.playerY + 2.2, this.playerZ, 0x38bdf8, 8, 3.5);
    this.mpClient.sendEmote(emote);
    setBanner(this.state, `${this.localPlayerName}: ${emote}`, 2.0);
    this.emitHudSnapshot();
  }

  public launchMiniGame(miniGameId: MiniGameId): void {
    startMiniGame(this.state, miniGameId);
    this.activateMiniGameEntities(miniGameId);
    if (this.mpClient.isConnected() && miniGameId !== 'expedition') {
      this.mpClient.sendMiniGameStart(miniGameId);
    }
    gameAudio.playTalk();
    this.emitHudSnapshot();
  }

  private activateMiniGameEntities(miniGameId: MiniGameId): void {
    for (const t of this.blasterTargets) {
      t.active = miniGameId === 'target_blaster';
      t.respawnTimer = 0;
      t.mesh.visible = t.active;
    }
    for (const rc of this.rushCoins) {
      rc.active = miniGameId === 'coin_rush';
      rc.respawnTimer = 0;
      rc.mesh.visible = rc.active;
    }
    this.crownZoneMesh.visible = miniGameId === 'summit_crown';
    this.crownTickTimer = 0;
  }

  public throwOrb(): void {
    if (this.state.phase !== 'playing' || this.activeDialogueOpen || this.orbCooldown > 0) return;
    this.orbCooldown = 0.28;

    const dirX = Math.sin(this.playerYaw);
    const dirZ = Math.cos(this.playerYaw);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.4,
        roughness: 0.1,
      }),
    );
    const startX = this.playerX + dirX * 0.8;
    const startY = this.playerY + 1.25;
    const startZ = this.playerZ + dirZ * 0.8;
    mesh.position.set(startX, startY, startZ);
    this.scene.add(mesh);

    this.energyOrbs.push({
      mesh,
      x: startX,
      y: startY,
      z: startZ,
      vx: dirX * 26,
      vy: 1.6,
      vz: dirZ * 26,
      life: 1.35,
    });
    gameAudio.playJump(true);
  }

  public pauseGame(): void {
    if (this.state.phase !== 'playing') return;
    this.state.phase = 'paused';
    document.body.dataset.state = 'paused';
    this.keysPressed.clear();
    this.emitHudSnapshot();
  }

  public resumeGame(): void {
    if (this.state.phase !== 'paused') return;
    this.state.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.lastTime = performance.now();
    this.emitHudSnapshot();
  }

  public returnToTitle(): void {
    if (this.mpClient.isConnected()) {
      this.mpClient.disconnect();
    }
    this.resetWorld(this.state.mode === 'multiplayer' ? 'timed' : this.state.mode);
    this.state.phase = 'title';
    document.body.dataset.state = 'title';
    this.activeDialogueOpen = false;
    this.callbacks.onDialogueOpen(null);
    this.emitHudSnapshot();
  }

  public setMode(mode: GameMode): void {
    this.state.mode = mode;
    this.emitHudSnapshot();
  }

  public updateSettings(next: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...next };
    gameAudio.enabled = this.settings.soundEnabled;
  }

  public setTouchMove(dx: number, dy: number): void {
    this.touchMoveX = dx;
    this.touchMoveY = dy;
  }

  public triggerJump(): void {
    this.jumpBufferTimer = 0.14;
    this.jumpHeld = true;
    window.setTimeout(() => {
      this.jumpHeld = false;
    }, 180);
  }

  public triggerInteract(): void {
    this.interactQueued = true;
  }

  public closeDialogue(): void {
    this.activeDialogueOpen = false;
    this.callbacks.onDialogueOpen(null);
    this.keysPressed.clear();
  }

  public selectDialogueChoice(
    companionId: CompanionId,
    choice: DialogueChoice,
  ): { ok: boolean; reply: string } {
    const res = applyDialogueChoiceOutcome(
      this.state,
      companionId,
      choice.friendshipDelta,
      choice.action,
      choice.grantMemory,
    );

    if (choice.action === 'drop_mystery') {
      const azlan = this.state.companions.find((c) => c.id === 'azlan');
      if (azlan) {
        this.spawnMysteryBox(azlan.x + 1.8, azlan.z + 1.2);
      }
    } else if (
      choice.action === 'start_target_blaster' ||
      choice.action === 'start_coin_rush' ||
      choice.action === 'start_summit_crown'
    ) {
      this.activateMiniGameEntities(this.state.miniGame.activeId);
    }

    refreshMostHelpedMemory(this.state);
    gameAudio.playTalk();
    this.emitHudSnapshot();

    return {
      ok: res.succeeded,
      reply: res.succeeded ? choice.replyText : res.message ?? choice.replyText,
    };
  }

  public getCompanionSnapshot(id: CompanionId) {
    return this.state.companions.find((c) => c.id === id) ?? null;
  }

  public getDialogueContext() {
    const beaconsLit = this.state.beacons.filter((b) => b.lit).length;
    const mostHelpedId = refreshMostHelpedMemory(this.state);
    return {
      crystals: this.state.crystals,
      crystalTarget: this.state.crystalTarget,
      coins: this.state.coins,
      beaconsLit,
      totalBeacons: this.state.beacons.length,
      firstTalkedId: this.state.firstTalkedId,
      mostHelpedId,
      superGadgetUnlocked: this.state.superGadgetUnlocked,
      markersRevealed: this.state.markersRevealed,
      gateOpened: this.state.gateOpened,
      hasRuinKey: this.state.hasRuinKey,
      raceActive: this.state.race.active,
      raceCompleted: this.state.race.completed,
      companionsHelpedCount: this.state.companions.filter((c) => c.helpCount > 0).length,
    };
  }

  private resetWorld(mode: GameMode): void {
    const best = { ...this.state.miniGame.bestScores };
    this.state = createInitialGameState(mode, best);
    this.playerX = 0;
    this.playerZ = 7.5;
    this.playerY = groundHeightAt(0, 7.5);
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.36;
    this.playerGrounded = true;
    this.invulnTimer = 0;
    this.ruinGateSlab.position.y = 2.2;
    this.ruinKeyMesh.visible = true;

    for (const c of CRYSTAL_DEFS) {
      const entry = this.crystalMeshes.get(c.id);
      if (entry) {
        entry.group.visible = !c.rewardSource;
        entry.pillar.visible = false;
      }
    }
    for (const coin of this.coinMeshes) {
      coin.collected = false;
      coin.mesh.visible = true;
    }
    for (const bv of this.beaconVisuals) {
      bv.flame.visible = false;
      bv.beam.visible = false;
      if (bv.pointLight) bv.pointLight.intensity = 0;
    }
    for (const mb of this.mysteryBoxes) {
      this.scene.remove(mb.mesh);
    }
    this.mysteryBoxes = [];
    this.spawnMysteryBox(-2.5, 15.0);
    this.activateMiniGameEntities('expedition');
    for (const orb of this.energyOrbs) {
      this.scene.remove(orb.mesh);
    }
    this.energyOrbs = [];
  }

  private syncRemotePlayerMeshes(): void {
    const remotes = this.mpClient.getRemotePlayers();
    const activeIds = new Set(remotes.map((r) => r.id));

    for (const [id, entry] of this.remotePlayerRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.rig.root);
        this.remotePlayerRigs.delete(id);
      }
    }

    for (const rp of remotes) {
      if (!this.remotePlayerRigs.has(rp.id)) {
        const rig = createCharacterRig({
          name: rp.name,
          accentColor: rp.accentColor,
          shirtHex: rp.colorHex,
          trimHex: 0xfef08a,
          hatHex: rp.colorHex,
          skinHex: 0xf1c29b,
          accessory: rp.accessory || 'heroPack',
          shadowMap: this.textures.contactShadowMap,
          castShadow: !this.isSoftwareGl,
          includeLabel: true,
        });
        rig.root.position.set(rp.x, rp.y, rp.z);
        rig.root.rotation.y = rp.yaw;
        this.scene.add(rig.root);
        this.remotePlayerRigs.set(rp.id, {
          rig,
          smoothX: rp.x,
          smoothY: rp.y,
          smoothZ: rp.z,
          smoothYaw: rp.yaw,
          accessory: rp.accessory,
          walkPhase: 0,
          lastEmoteRendered: '',
        });
      }
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.activeDialogueOpen) {
        this.closeDialogue();
        return;
      }
      if (this.state.phase === 'playing') {
        this.pauseGame();
        return;
      }
      if (this.state.phase === 'paused') {
        this.resumeGame();
        return;
      }
    }

    if (this.state.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.startGame();
      return;
    }

    if (this.state.phase !== 'playing' || this.activeDialogueOpen) return;

    if (!this.keysPressed.has(e.code)) {
      if (e.code === 'Space') {
        this.jumpBufferTimer = 0.13;
        this.jumpHeld = true;
      }
      if (e.code === 'KeyE') {
        this.interactQueued = true;
      }
      if (e.code === 'KeyF') {
        this.orbQueued = true;
      }
    }
    this.keysPressed.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
    if (e.code === 'Space') {
      this.jumpHeld = false;
    }
  };

  private onWindowBlur = (): void => {
    this.keysPressed.clear();
    this.jumpHeld = false;
    this.isDraggingCamera = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysPressed.clear();
      this.jumpHeld = false;
      this.isDraggingCamera = false;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.isDraggingCamera = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingCamera || this.state.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYaw -= dx * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.14, 0.85);
  };

  private onPointerUp = (): void => {
    this.isDraggingCamera = false;
  };

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    // Never wait on a GPU fence between frames. The old software-renderer
    // path inserted a 140 ms delay, limiting motion to roughly 7 FPS.
    this.frameId = requestAnimationFrame(() => this.tick());
  }

  private updateRenderQuality(frameSeconds: number): void {
    this.qualityCheckElapsed += Math.min(frameSeconds, 0.1);
    if (frameSeconds > 0.034) this.slowFrameSamples++;
    else if (frameSeconds < 0.019) this.fastFrameSamples++;

    if (this.qualityCheckElapsed < 2.5) return;

    let nextScale = this.renderScale;
    if (this.slowFrameSamples >= 35) {
      nextScale = Math.max(0.65, this.renderScale - 0.1);
    } else if (this.fastFrameSamples >= 110) {
      nextScale = Math.min(1, this.renderScale + 0.05);
    }

    if (nextScale !== this.renderScale) {
      this.renderScale = nextScale;
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      this.renderer.setPixelRatio(this.basePixelRatio * this.renderScale);
      this.renderer.setSize(width, height, false);
    }

    this.qualityCheckElapsed = 0;
    this.slowFrameSamples = 0;
    this.fastFrameSamples = 0;
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.updateRenderQuality(rawDt);
    const t = now * 0.001;

    if (this.state.phase === 'title') {
      this.updateTitleFlyover(dt, t);
    } else if (this.state.phase === 'playing') {
      const wasActive = this.state.miniGame.active;
      if (!this.activeDialogueOpen) {
        this.updatePlayer(dt, t);
        this.updateInteractables(dt, t);
        this.updateMiniGames(dt, t);
        stepTimers(this.state, dt);
      }
      if (wasActive && !this.state.miniGame.active) {
        this.activateMiniGameEntities('expedition');
      }
      this.updateCamera(dt);

      if (this.mpClient.isConnected()) {
        this.mpClient.sendMove({
          x: this.playerX,
          y: this.playerY,
          z: this.playerZ,
          yaw: this.playerYaw,
          speed: Math.hypot(this.playerVx, this.playerVz),
          jumping: !this.playerGrounded,
          score: this.state.score,
          crystals: this.state.crystals,
        });
      }
    } else if (this.state.phase === 'gameover') {
      this.updateCamera(dt);
      if (this.state.outcome === 'victory') {
        this.fireworkTimer -= dt;
        if (this.fireworkTimer <= 0) {
          this.fireworkTimer = 0.55;
          const angle = Math.random() * Math.PI * 2;
          const r = 6 + Math.random() * 14;
          const colors = [0xfbbf24, 0x38bdf8, 0xec4899, 0x10b981];
          this.spawnParticleBurst(
            this.playerX + Math.cos(angle) * r,
            this.playerY + 7 + Math.random() * 6,
            this.playerZ + Math.sin(angle) * r,
            colors[Math.floor(Math.random() * colors.length)],
            18,
            8,
          );
        }
      }
    }

    this.updateRemotePlayersVisuals(dt, t);
    this.updateCompanionsVisuals(dt, t);
    this.updateWorldAnimations(dt, t);
    this.updateParticles(dt);

    this.renderer.render(this.scene, this.camera);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.emitHudSnapshot();
    }

    if (this.state.phase === 'gameover' && document.body.dataset.state !== 'gameover') {
      document.body.dataset.state = 'gameover';
      if (this.state.outcome === 'victory') {
        gameAudio.playVictoryFanfare();
      }
      this.emitHudSnapshot();
    }

    this.scheduleNextFrame();
  }

  private updateTitleFlyover(dt: number, t: number): void {
    const orbitAngle = t * 0.14;
    const radius = 34;
    _vec3A.set(Math.sin(orbitAngle) * radius, 16 + Math.sin(t * 0.4) * 2, Math.cos(orbitAngle) * radius);
    this.camera.position.lerp(_vec3A, 1 - Math.exp(-3 * dt));
    this.camera.lookAt(0, 2.5, -6);
    updateCompanionAI(this.state.companions, 999, 999, dt, t, 0);
  }

  private updatePlayer(dt: number, t: number): void {
    if (this.orbCooldown > 0) this.orbCooldown = Math.max(0, this.orbCooldown - dt);
    if (this.localEmoteTimer > 0) this.localEmoteTimer = Math.max(0, this.localEmoteTimer - dt);

    if (this.orbQueued) {
      this.orbQueued = false;
      this.throwOrb();
    }

    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveY;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) moveZ -= 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) moveZ += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) moveX -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) moveX += 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const cosY = Math.cos(this.camYaw);
    const sinY = Math.sin(this.camYaw);
    const worldDirX = moveX * cosY + moveZ * sinY;
    const worldDirZ = -moveX * sinY + moveZ * cosY;

    const baseSpeed = this.state.superGadgetUnlocked ? 12.2 : 9.4;
    const boostMult = this.state.speedBoostTimeLeft > 0 ? 1.48 : 1.0;
    const targetSpeed = baseSpeed * boostMult;

    const accel = this.playerGrounded ? 14 : 6.5;
    this.playerVx = THREE.MathUtils.lerp(this.playerVx, worldDirX * targetSpeed, 1 - Math.exp(-accel * dt));
    this.playerVz = THREE.MathUtils.lerp(this.playerVz, worldDirZ * targetSpeed, 1 - Math.exp(-accel * dt));

    const horizSpeed = Math.hypot(this.playerVx, this.playerVz);
    if (horizSpeed > 0.6 && len > 0.05) {
      const targetYaw = Math.atan2(this.playerVx, this.playerVz);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-12 * dt));

      if (this.settings.autoFollowCamera && !this.isDraggingCamera && Math.abs(moveX) > 0.25) {
        this.camYaw -= moveX * 0.9 * dt;
      }
    }

    if (this.playerGrounded) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      const jumpPower = this.state.superGadgetUnlocked ? 13.8 : 10.6;
      this.playerVy = jumpPower;
      this.playerGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.playerSquashX = 0.84;
      this.playerSquashY = 1.2;
      gameAudio.playJump(this.state.superGadgetUnlocked);
      this.spawnParticleBurst(this.playerX, this.playerY + 0.15, this.playerZ, 0xe2e8f0, 5, 2.5);
    }

    if (!this.jumpHeld && this.playerVy > 3.5) {
      this.playerVy *= 0.88;
    }

    this.playerVy -= 26.5 * dt;

    let nextX = this.playerX + this.playerVx * dt;
    const nextZ = this.playerZ + this.playerVz * dt;
    let resolvedZ = nextZ;

    if (!this.state.gateOpened) {
      const gateDistZ = Math.abs(resolvedZ - RUIN_GATE_POS.z);
      const gateDistX = Math.abs(nextX - RUIN_GATE_POS.x);
      if (gateDistZ < 1.1 && gateDistX < 2.2) {
        resolvedZ = this.playerZ;
      }
    }

    const clamped = clampToPlayableIsland(nextX, resolvedZ);
    this.playerX = clamped.x;
    this.playerZ = clamped.z;
    this.playerY += this.playerVy * dt;

    const floorY = Math.max(WATER_LEVEL + 0.1, groundHeightAt(this.playerX, this.playerZ));
    if (this.playerY <= floorY) {
      if (!this.playerGrounded && this.playerVy < -4) {
        this.playerSquashX = 1.2;
        this.playerSquashY = 0.8;
        gameAudio.playLand();
        this.spawnParticleBurst(this.playerX, floorY + 0.1, this.playerZ, 0xd1fae5, 4, 2);
      }
      this.playerY = floorY;
      this.playerVy = 0;
      this.playerGrounded = true;
    } else {
      this.playerGrounded = false;
    }

    // Articulated 3D gait + knee/elbow bend + breathing + cape sway
    this.playerSquashX = THREE.MathUtils.lerp(this.playerSquashX, 1, 1 - Math.exp(-14 * dt));
    this.playerSquashY = THREE.MathUtils.lerp(this.playerSquashY, 1, 1 - Math.exp(-14 * dt));
    this.walkPhase += horizSpeed * dt * 1.45;

    const swing = this.playerGrounded
      ? Math.sin(this.walkPhase) * Math.min(0.75, horizSpeed * 0.08)
      : 0.35;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;
    this.playerRig.leftShin.rotation.x = this.playerGrounded
      ? Math.max(0, -Math.sin(this.walkPhase) * 0.45)
      : 0.45;
    this.playerRig.rightShin.rotation.x = this.playerGrounded
      ? Math.max(0, Math.sin(this.walkPhase) * 0.45)
      : 0.25;
    this.playerRig.leftArm.rotation.x = -swing * 0.85;
    this.playerRig.rightArm.rotation.x = swing * 0.85;
    this.playerRig.leftForearm.rotation.x = -0.25 - Math.max(0, swing * 0.35);
    this.playerRig.rightForearm.rotation.x = -0.25 - Math.max(0, -swing * 0.35);
    this.playerRig.chestGroup.scale.y = 1 + Math.sin(t * 2.8) * 0.015;
    if (this.localEmoteTimer > 0) {
      this.playerRig.rightArm.rotation.z = -2.2 + Math.sin(t * 10) * 0.4;
    } else {
      this.playerRig.rightArm.rotation.z = 0;
    }
    if (this.playerRig.capePivot) {
      this.playerRig.capePivot.rotation.x = 0.08 + Math.min(0.45, horizSpeed * 0.03) + Math.sin(t * 5) * 0.05;
    }

    this.playerRig.bodyGroup.scale.set(this.playerSquashX, this.playerSquashY, this.playerSquashX);
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;

    this.playerRig.shadowDisc.position.y = floorY - this.playerY + 0.025;
    const shadowScale = Math.max(0.45, 1 - (this.playerY - floorY) * 0.09);
    this.playerRig.shadowDisc.scale.setScalar(shadowScale);

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.padCooldown > 0) this.padCooldown = Math.max(0, this.padCooldown - dt);
  }

  private updateMiniGames(dt: number, t: number): void {
    // 1. Update Energy Orbs
    for (let i = this.energyOrbs.length - 1; i >= 0; i--) {
      const orb = this.energyOrbs[i];
      orb.life -= dt;
      orb.vy -= 5.5 * dt;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.z += orb.vz * dt;
      orb.mesh.position.set(orb.x, orb.y, orb.z);

      let hit = false;
      for (const td of this.blasterTargets) {
        if (!td.active) continue;
        const d = Math.hypot(
          orb.x - td.mesh.position.x,
          orb.y - td.mesh.position.y,
          orb.z - td.mesh.position.z,
        );
        if (d < 1.35) {
          hit = true;
          td.active = false;
          td.mesh.visible = false;
          td.respawnTimer = 2.6;
          scoreMiniGameHit(this.state, 25, true);
          gameAudio.playCrystal();
          this.spawnParticleBurst(td.mesh.position.x, td.mesh.position.y, td.mesh.position.z, 0x14b8a6, 14, 6);
          break;
        }
      }

      if (hit || orb.life <= 0 || orb.y < groundHeightAt(orb.x, orb.z)) {
        this.scene.remove(orb.mesh);
        this.energyOrbs.splice(i, 1);
      }
    }

    // 2. Target Blaster Target Motion & Respawn
    if (this.state.miniGame.active && this.state.miniGame.activeId === 'target_blaster') {
      for (const td of this.blasterTargets) {
        if (td.active) {
          td.mesh.position.x = td.baseX + Math.cos(t * 1.4 + td.phase) * td.radius;
          td.mesh.position.y = td.baseY + Math.sin(t * 2.2 + td.phase) * 0.65;
          td.mesh.position.z = td.baseZ + Math.sin(t * 1.2 + td.phase) * td.radius;
          td.mesh.rotation.y = t * 1.8;
        } else {
          td.respawnTimer -= dt;
          if (td.respawnTimer <= 0) {
            td.active = true;
            td.mesh.visible = true;
          }
        }
      }
    }

    // 3. River Coin Frenzy Pickups
    if (this.state.miniGame.active && this.state.miniGame.activeId === 'coin_rush') {
      for (let i = 0; i < this.rushCoins.length; i++) {
        const rc = this.rushCoins[i];
        if (rc.active) {
          rc.mesh.rotation.y = t * 3.4 + i;
          if (distance2D(this.playerX, this.playerZ, rc.x, rc.z) < 1.8) {
            rc.active = false;
            rc.mesh.visible = false;
            rc.respawnTimer = 3.2;
            this.state.coins += rc.ruby ? 3 : 1;
            scoreMiniGameHit(this.state, rc.ruby ? 30 : 15, true);
            gameAudio.playCoin();
            this.spawnParticleBurst(rc.x, rc.mesh.position.y + 0.8, rc.z, rc.ruby ? 0xf43f5e : 0xfde047, 8, 4);
          }
        } else {
          rc.respawnTimer -= dt;
          if (rc.respawnTimer <= 0) {
            rc.active = true;
            rc.mesh.visible = true;
          }
        }
      }
    }

    // 4. Summit Crown Hold Zone Scoring
    if (this.state.miniGame.active && this.state.miniGame.activeId === 'summit_crown') {
      this.crownZoneMesh.rotation.y = t * 0.9;
      if (distance2D(this.playerX, this.playerZ, this.crownPos.x, this.crownPos.z) < 4.7) {
        this.crownTickTimer += dt;
        if (this.crownTickTimer >= 0.5) {
          this.crownTickTimer = 0;
          scoreMiniGameHit(this.state, 15, true);
          this.spawnParticleBurst(this.playerX, this.playerY + 1.4, this.playerZ, 0x38bdf8, 4, 2.5);
        }
      }
    }
  }

  private updateInteractables(dt: number, t: number): void {
    for (const c of CRYSTAL_DEFS) {
      if (this.state.collectedCrystalIds.has(c.id)) continue;
      if (c.rewardSource && !this.state.unlockedBonusCrystalIds.has(c.id)) continue;
      const entry = this.crystalMeshes.get(c.id);
      if (!entry) continue;

      const dist = distance2D(this.playerX, this.playerZ, entry.group.position.x, entry.group.position.z);
      if (this.state.magnetTimeLeft > 0 && dist < 11) {
        const dx = this.playerX - entry.group.position.x;
        const dz = this.playerZ - entry.group.position.z;
        entry.group.position.x += dx * 4.5 * dt;
        entry.group.position.z += dz * 4.5 * dt;
      }

      if (distance2D(this.playerX, this.playerZ, entry.group.position.x, entry.group.position.z) < 1.85) {
        if (collectCrystal(this.state, c.id)) {
          entry.group.visible = false;
          entry.pillar.visible = false;
          gameAudio.playCrystal();
          this.spawnParticleBurst(entry.group.position.x, entry.group.position.y + 1.2, entry.group.position.z, 0xfbbf24, 16, 6);
          if (this.mpClient.isConnected()) {
            this.mpClient.sendCrystalCollect(c.id);
          }
          this.emitHudSnapshot();
        }
      }
    }

    for (const coin of this.coinMeshes) {
      if (coin.collected) continue;
      const dist = distance2D(this.playerX, this.playerZ, coin.mesh.position.x, coin.mesh.position.z);
      if (this.state.magnetTimeLeft > 0 && dist < 11) {
        coin.mesh.position.x += (this.playerX - coin.mesh.position.x) * 5 * dt;
        coin.mesh.position.z += (this.playerZ - coin.mesh.position.z) * 5 * dt;
      }
      if (distance2D(this.playerX, this.playerZ, coin.mesh.position.x, coin.mesh.position.z) < 1.55) {
        coin.collected = true;
        coin.mesh.visible = false;
        this.state.coins += 1;
        this.state.score += 10;
        gameAudio.playCoin();
        this.spawnParticleBurst(coin.mesh.position.x, coin.mesh.position.y + 0.8, coin.mesh.position.z, 0xfde047, 6, 3.5);
      }
    }

    if (this.padCooldown <= 0) {
      for (const pad of PAD_DEFS) {
        if (distance2D(this.playerX, this.playerZ, pad.x, pad.z) < 1.8) {
          this.padCooldown = 0.45;
          if (pad.type === 'speed') {
            this.state.speedBoostTimeLeft = Math.max(this.state.speedBoostTimeLeft, 4.5);
            this.playerVx = (pad.dirX ?? 0) * 16;
            this.playerVz = (pad.dirZ ?? -1) * 16;
            gameAudio.playSpeedPad();
            this.spawnParticleBurst(pad.x, this.playerY + 0.4, pad.z, 0x14b8a6, 10, 4.5);
          } else {
            this.playerVy = 16.5;
            this.playerGrounded = false;
            this.playerSquashX = 0.8;
            this.playerSquashY = 1.25;
            gameAudio.playJumpPad();
            this.spawnParticleBurst(pad.x, this.playerY + 0.4, pad.z, 0x38bdf8, 12, 5);
          }
        }
      }
    }

    if (this.invulnTimer <= 0) {
      for (let i = 0; i < HAZARD_DEFS.length; i++) {
        const h = HAZARD_DEFS[i];
        const hx = h.centerX + Math.cos(t * h.speed + h.phase) * h.radius;
        const hz = h.centerZ + Math.sin(t * h.speed + h.phase) * h.radius;
        if (distance2D(this.playerX, this.playerZ, hx, hz) < 1.35 && Math.abs(this.playerY - groundHeightAt(hx, hz)) < 1.6) {
          this.invulnTimer = 1.2;
          const dx = this.playerX - hx;
          const dz = this.playerZ - hz;
          const len = Math.hypot(dx, dz) || 1;
          this.playerVx = (dx / len) * 11;
          this.playerVz = (dz / len) * 11;
          this.playerVy = 6.5;
          this.playerGrounded = false;
          this.trauma = 0.35;
          applyHazardBump(this.state);
          gameAudio.playBump();
          this.spawnParticleBurst(this.playerX, this.playerY + 0.8, this.playerZ, 0xef4444, 12, 4.5);
          this.emitHudSnapshot();
          break;
        }
      }
    }

    if (this.state.race.active) {
      const targetIdx = this.state.race.ringsCollected;
      const ring = RACE_RINGS[targetIdx];
      if (ring && distance2D(this.playerX, this.playerZ, ring.x, ring.z) < 2.4) {
        const won = advanceRaceRing(this.state);
        gameAudio.playCoin();
        this.spawnParticleBurst(ring.x, groundHeightAt(ring.x, ring.z) + 1.5, ring.z, 0xfbbf24, 14, 5);
        if (won) {
          gameAudio.playCrystal();
        }
        this.emitHudSnapshot();
      }
    }

    for (const mb of this.mysteryBoxes) {
      if (!mb.active) continue;
      if (distance2D(this.playerX, this.playerZ, mb.x, mb.z) < 1.65) {
        mb.active = false;
        mb.mesh.visible = false;
        const outcome = triggerMysteryGift(this.state);
        if (outcome.kind === 'prank') {
          this.playerVy = 15.5;
          this.playerGrounded = false;
        }
        gameAudio.playMystery();
        this.spawnParticleBurst(mb.x, mb.mesh.position.y + 1, mb.z, 0xec4899, 16, 6);
        this.emitHudSnapshot();
      }
    }

    if (!this.state.hasRuinKey && distance2D(this.playerX, this.playerZ, RUIN_KEY_POS.x, RUIN_KEY_POS.z) < 1.8) {
      this.state.hasRuinKey = true;
      this.ruinKeyMesh.visible = false;
      gameAudio.playCrystal();
      setBanner(this.state, 'Found Azan’s Ruin Key! Bring it to the Ancient Gate!', 3.6);
      this.spawnParticleBurst(RUIN_KEY_POS.x, groundHeightAt(RUIN_KEY_POS.x, RUIN_KEY_POS.z) + 1, RUIN_KEY_POS.z, 0x38bdf8, 14, 5);
      this.emitHudSnapshot();
    }

    if (this.interactQueued) {
      this.interactQueued = false;
      const prompt = this.findNearestInteractable();
      if (prompt) {
        if (prompt.targetType === 'beacon') {
          const bId = Number(prompt.targetId);
          if (lightBeacon(this.state, bId)) {
            const b = BEACON_DEFS[bId];
            gameAudio.playBeaconLit();
            this.trauma = 0.25;
            this.spawnParticleBurst(b.x, groundHeightAt(b.x, b.z) + 2.5, b.z, 0xfbbf24, 24, 7.5);
            if (this.mpClient.isConnected()) {
              this.mpClient.sendBeaconLight(bId);
            }
            this.emitHudSnapshot();
          }
        } else if (prompt.targetType === 'companion') {
          const compId = prompt.targetId as CompanionId;
          const comp = this.state.companions.find((c) => c.id === compId);
          if (comp) {
            registerTalkedTo(this.state, compId);
            const dlg = buildCompanionDialogue(comp, this.getDialogueContext());
            this.activeDialogueOpen = true;
            this.keysPressed.clear();
            gameAudio.playTalk();
            this.callbacks.onDialogueOpen(dlg);
            this.emitHudSnapshot();
          }
        }
      }
    }
  }

  private findNearestInteractable(): InteractPrompt | null {
    for (const b of this.state.beacons) {
      if (!b.lit && distance2D(this.playerX, this.playerZ, b.x, b.z) < 5.0) {
        return {
          label: `Light ${b.name}`,
          targetType: 'beacon',
          targetId: String(b.id),
        };
      }
    }
    let bestId: CompanionId | null = null;
    let bestDist = 5.0;
    let bestName = '';
    for (const c of this.state.companions) {
      const d = distance2D(this.playerX, this.playerZ, c.x, c.z);
      if (d < bestDist) {
        bestDist = d;
        bestId = c.id;
        bestName = c.name;
      }
    }
    if (bestId) {
      return {
        label: `Talk to ${bestName}`,
        targetType: 'companion',
        targetId: bestId,
      };
    }
    return null;
  }

  private updateRemotePlayersVisuals(dt: number, t: number): void {
    const remotes = this.mpClient.getRemotePlayers();
    const k = 1 - Math.exp(-12 * dt);

    for (const rp of remotes) {
      const entry = this.remotePlayerRigs.get(rp.id);
      if (!entry) continue;

      entry.smoothX = THREE.MathUtils.lerp(entry.smoothX, rp.x, k);
      entry.smoothY = THREE.MathUtils.lerp(entry.smoothY, rp.y, k);
      entry.smoothZ = THREE.MathUtils.lerp(entry.smoothZ, rp.z, k);

      let diff = rp.yaw - entry.smoothYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.smoothYaw += diff * k;

      entry.rig.root.position.set(entry.smoothX, entry.smoothY, entry.smoothZ);
      entry.rig.root.rotation.y = entry.smoothYaw;

      entry.walkPhase += (rp.speed || 0) * dt * 1.45;
      const swing = rp.jumping
        ? 0.35
        : Math.sin(entry.walkPhase) * Math.min(0.7, (rp.speed || 0) * 0.08);
      entry.rig.leftLeg.rotation.x = swing;
      entry.rig.rightLeg.rotation.x = -swing;
      entry.rig.leftArm.rotation.x = -swing * 0.85;
      entry.rig.rightArm.rotation.x = swing * 0.85;
      entry.rig.chestGroup.scale.y = 1 + Math.sin(t * 2.8) * 0.015;

      if (rp.emoteTimer && rp.emoteTimer > 0) {
        rp.emoteTimer = Math.max(0, rp.emoteTimer - dt);
        if (rp.emoteTimer === 0) rp.emote = '';
      }

      const speech = rp.emote ?? '';
      if (entry.rig.labelCanvas && entry.rig.labelTex && entry.lastEmoteRendered !== speech) {
        entry.lastEmoteRendered = speech;
        drawLabelCanvas(entry.rig.labelCanvas, rp.name, rp.accentColor, speech);
        entry.rig.labelTex.needsUpdate = true;
      }
    }
  }

  private updateCompanionsVisuals(dt: number, t: number): void {
    const beaconsLit = this.state.beacons.filter((b) => b.lit).length;
    if (this.state.phase === 'playing') {
      updateCompanionAI(this.state.companions, this.playerX, this.playerZ, dt, t, beaconsLit);
    }

    for (let i = 0; i < this.state.companions.length; i++) {
      const c = this.state.companions[i];
      const rig = this.companionRigs.get(c.id);
      if (!rig) continue;

      const y = groundHeightAt(c.x, c.z);
      rig.root.position.set(c.x, y, c.z);
      rig.root.rotation.y = c.facing;
      rig.chestGroup.scale.y = 1 + Math.sin(t * 2.4 + i) * 0.016;

      if (c.aiState === 'wave') {
        rig.rightArm.rotation.z = -2.2 + Math.sin(t * 9) * 0.45;
        rig.rightForearm.rotation.x = -0.5;
        rig.leftLeg.rotation.x = 0;
        rig.rightLeg.rotation.x = 0;
        rig.headGroup.rotation.y = Math.sin(t * 2.2) * 0.12;
      } else if (c.aiState === 'cheer') {
        rig.rightArm.rotation.z = -2.6 + Math.sin(t * 10 + i) * 0.3;
        rig.leftArm.rotation.z = 2.6 - Math.sin(t * 10 + i) * 0.3;
        rig.bodyGroup.position.y = Math.abs(Math.sin(t * 6 + i)) * 0.25;
      } else if (c.aiState === 'wander' || c.aiState === 'follow') {
        const s = Math.sin(t * 7 + i) * 0.55;
        rig.leftLeg.rotation.x = s;
        rig.rightLeg.rotation.x = -s;
        rig.leftShin.rotation.x = Math.max(0, -s * 0.45);
        rig.rightShin.rotation.x = Math.max(0, s * 0.45);
        rig.leftArm.rotation.x = -s * 0.8;
        rig.rightArm.rotation.x = s * 0.8;
        rig.rightArm.rotation.z = 0;
        rig.leftArm.rotation.z = 0;
        rig.bodyGroup.position.y = 0;
        rig.headGroup.rotation.y = 0;
      } else {
        rig.leftLeg.rotation.x = 0;
        rig.rightLeg.rotation.x = 0;
        rig.leftShin.rotation.x = 0;
        rig.rightShin.rotation.x = 0;
        rig.leftArm.rotation.x = 0;
        rig.rightArm.rotation.x = 0;
        rig.leftForearm.rotation.x = -0.15;
        rig.rightForearm.rotation.x = -0.15;
        rig.rightArm.rotation.z = 0;
        rig.leftArm.rotation.z = 0;
        rig.bodyGroup.position.y = Math.sin(t * 2.2 + i) * 0.03;
        rig.headGroup.rotation.y = Math.sin(t * 0.9 + i * 1.3) * 0.18;
      }

      if (rig.capePivot) {
        rig.capePivot.rotation.x = 0.08 + Math.sin(t * 3.5 + i) * 0.06;
      }

      if (rig.labelCanvas && rig.labelTex && rig.lastSpeechRendered !== c.speechText) {
        rig.lastSpeechRendered = c.speechText;
        drawLabelCanvas(rig.labelCanvas, c.name, c.accentColor, c.speechText);
        rig.labelTex.needsUpdate = true;
      }
    }
  }

  private updateWorldAnimations(dt: number, t: number): void {
    // Animate realistic shimmering water normal map
    this.textures.waterNormalMap.offset.x = (t * 0.035) % 1;
    this.textures.waterNormalMap.offset.y = (t * 0.022) % 1;

    // Gentle cloud drift
    for (let i = 0; i < this.cloudGroups.length; i++) {
      this.cloudGroups[i].position.x += Math.sin(t * 0.05 + i) * 0.4 * dt;
    }

    for (const c of CRYSTAL_DEFS) {
      const entry = this.crystalMeshes.get(c.id);
      if (!entry) continue;
      const unlocked = !c.rewardSource || this.state.unlockedBonusCrystalIds.has(c.id);
      const alive = !this.state.collectedCrystalIds.has(c.id) && unlocked;
      entry.group.visible = alive;
      entry.pillar.visible = alive && this.state.markersRevealed && Boolean(c.hidden);

      if (alive) {
        const bob = Math.sin(t * 2.6 + c.hoverOffset) * 0.22;
        entry.group.children[0].position.y = 1.15 + bob;
        entry.group.children[0].rotation.y = t * 1.4 + c.hoverOffset;
        entry.group.children[1].position.y = 1.15 + bob;
        entry.group.children[1].rotation.z = t * 1.1;
      }
    }

    for (let i = 0; i < this.coinMeshes.length; i++) {
      const cm = this.coinMeshes[i];
      if (cm.collected) continue;
      cm.mesh.rotation.y = t * 2.5 + i * 0.4;
    }

    for (let i = 0; i < this.state.beacons.length; i++) {
      const lit = this.state.beacons[i].lit;
      const bv = this.beaconVisuals[i];
      if (!bv) continue;
      bv.flame.visible = lit;
      bv.beam.visible = lit;
      if (lit) {
        bv.flame.rotation.y = t * 2.5;
        bv.flame.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
        if (bv.pointLight) {
          bv.pointLight.intensity = 2.6 + Math.sin(t * 7 + i) * 0.4;
        }
      }
    }

    for (let i = 0; i < HAZARD_DEFS.length; i++) {
      const h = HAZARD_DEFS[i];
      const mesh = this.hazardMeshes[i];
      if (!mesh) continue;
      const hx = h.centerX + Math.cos(t * h.speed + h.phase) * h.radius;
      const hz = h.centerZ + Math.sin(t * h.speed + h.phase) * h.radius;
      mesh.position.set(hx, groundHeightAt(hx, hz), hz);
      mesh.rotation.y = -t * h.speed;
      mesh.children[1].rotation.z = t * 3.5;
    }

    for (let i = 0; i < this.raceRingMeshes.length; i++) {
      const ringMesh = this.raceRingMeshes[i];
      const show = this.state.race.active && i >= this.state.race.ringsCollected;
      ringMesh.visible = show;
      if (show) {
        const isNext = i === this.state.race.ringsCollected;
        ringMesh.scale.setScalar(isNext ? 1.12 + Math.sin(t * 6) * 0.08 : 0.9);
        ringMesh.rotation.y = t * 1.5;
      }
    }

    for (const mb of this.mysteryBoxes) {
      if (!mb.active) continue;
      mb.mesh.rotation.y = t * 1.4;
      mb.mesh.position.y = groundHeightAt(mb.x, mb.z) + Math.sin(t * 2.8) * 0.16;
    }

    if (this.ruinKeyMesh.visible) {
      this.ruinKeyMesh.rotation.y = t * 2.2;
      this.ruinKeyMesh.position.y = groundHeightAt(RUIN_KEY_POS.x, RUIN_KEY_POS.z) + Math.sin(t * 3) * 0.18;
    }

    const targetSlabY = this.state.gateOpened ? 6.8 : 2.2;
    this.ruinGateSlab.position.y = THREE.MathUtils.lerp(this.ruinGateSlab.position.y, targetSlabY, 1 - Math.exp(-5 * dt));

    this.campFlameMesh.scale.set(1, 0.9 + Math.sin(t * 11) * 0.16, 1);
    if (this.campLight) {
      this.campLight.intensity = 2.0 + Math.sin(t * 9.5) * 0.35;
    }
    this.workshopWheel.rotation.z = t * 1.2;
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const slot = this.particles[i];
      if (!slot.active) continue;
      anyChanged = true;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      slot.vy -= 12 * dt;
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      const ratio = slot.life / slot.maxLife;
      const s = slot.scale * ratio;
      _vec3A.set(slot.x, slot.y, slot.z);
      _quat.identity();
      _scale.set(s, s, s);
      _mat4.compose(_vec3A, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCamera(dt: number): void {
    const camDist = 11.2;
    const horizDist = Math.cos(this.camPitch) * camDist;
    const heightOffset = Math.sin(this.camPitch) * camDist + 2.4;

    const desiredX = this.playerX + Math.sin(this.camYaw) * horizDist;
    const desiredZ = this.playerZ + Math.cos(this.camYaw) * horizDist;
    const minGround = groundHeightAt(desiredX, desiredZ) + 1.5;
    const desiredY = Math.max(minGround, this.playerY + heightOffset);

    const k = 1 - Math.exp(-8.5 * dt);
    this.camPos.x = THREE.MathUtils.lerp(this.camPos.x, desiredX, k);
    this.camPos.y = THREE.MathUtils.lerp(this.camPos.y, desiredY, k);
    this.camPos.z = THREE.MathUtils.lerp(this.camPos.z, desiredZ, k);

    this.camTarget.x = THREE.MathUtils.lerp(this.camTarget.x, this.playerX, 1 - Math.exp(-12 * dt));
    this.camTarget.y = THREE.MathUtils.lerp(this.camTarget.y, this.playerY + 1.55, 1 - Math.exp(-12 * dt));
    this.camTarget.z = THREE.MathUtils.lerp(this.camTarget.z, this.playerZ, 1 - Math.exp(-12 * dt));

    this.camera.position.copy(this.camPos);
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.4);
      const shake = this.trauma * this.trauma * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }
    this.camera.lookAt(this.camTarget);
  }

  private emitHudSnapshot(): void {
    const beaconsLit = this.state.beacons.filter((b) => b.lit).length;
    const mostHelpedId = refreshMostHelpedMemory(this.state);

    let nextCrystalPos: { x: number; z: number } | null = null;
    let bestD = Infinity;
    for (const c of CRYSTAL_DEFS) {
      if (this.state.collectedCrystalIds.has(c.id)) continue;
      if (c.rewardSource && !this.state.unlockedBonusCrystalIds.has(c.id)) continue;
      const d = distance2D(this.playerX, this.playerZ, c.x, c.z);
      if (d < bestD) {
        bestD = d;
        nextCrystalPos = { x: c.x, z: c.z };
      }
    }

    const interactPrompt =
      this.state.phase === 'playing' && !this.activeDialogueOpen
        ? this.findNearestInteractable()
        : null;

    const snapshot: HudSnapshot = {
      phase: this.state.phase,
      mode: this.state.mode,
      outcome: this.state.outcome,
      score: this.state.score,
      crystals: this.state.crystals,
      crystalTarget: this.state.crystalTarget,
      totalWorldCrystals: CRYSTAL_DEFS.length,
      coins: this.state.coins,
      beaconsLit,
      totalBeacons: this.state.beacons.length,
      timeRemaining: this.state.timeRemaining,
      elapsedTime: this.state.elapsedTime,
      superGadgetUnlocked: this.state.superGadgetUnlocked,
      magnetTimeLeft: this.state.magnetTimeLeft,
      speedBoostTimeLeft: this.state.speedBoostTimeLeft,
      markersRevealed: this.state.markersRevealed,
      gateOpened: this.state.gateOpened,
      hasRuinKey: this.state.hasRuinKey,
      firstTalkedId: this.state.firstTalkedId,
      mostHelpedId,
      race: { ...this.state.race },
      miniGame: {
        ...this.state.miniGame,
        bestScores: { ...this.state.miniGame.bestScores },
      },
      multiplayer: this.mpSnapshot,
      beacons: this.state.beacons.map((b) => ({ ...b })),
      companions: this.state.companions.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        accentColor: c.accentColor,
        friendship: c.friendship,
        helpCount: c.helpCount,
        aiState: c.aiState,
        memory: [...c.memory],
        x: c.x,
        z: c.z,
      })),
      playerPos: {
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        yaw: this.playerYaw,
      },
      nextCrystalPos,
      interactPrompt,
      bannerMessage: this.state.bannerMessage,
    };

    this.callbacks.onHudUpdate(snapshot);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.mpClient.disconnect();
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
