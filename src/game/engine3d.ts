import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MercuryAudio } from './audio';
import {
  MAX_HULL,
  MAX_ICE,
  MERCURY_SOLAR_DAY_DAYS,
  SOLAR_DAY_REAL_SECONDS,
  clamp,
  computeAmbientTempC,
  getOrbitalState,
  getShieldDeflection,
  hash1D,
  lerp,
  stepThermalState,
} from './mercuryMath';
import {
  computeRelativeBearing,
  evaluateShadow3D,
  sampleNormal3D,
  sampleTerrain3D,
} from './mercury3dMath';
import {
  buildEnvironmentInstances,
  buildMercuryTerrain,
  buildRelayBeacon,
  buildSurveyRover,
  buildThermalVents,
  createRegolithTextures,
  createSodiumTailTexture,
  createSoftGlowTexture,
  createSolarSurfaceTexture,
  type BeaconRig,
  type RockCollider,
  type RoverRig,
  type VentRig,
} from './sceneBuilders3d';
import { loadRecords, saveRecords } from './storage';
import { DEFAULT_SETTINGS, type GameSettings } from './settings';
import {
  CRATERS_3D,
  STORY_BEACONS,
  STORY_INTRO,
  STORY_MILESTONES,
  WORLD_RADIUS,
  getActiveBeacon,
  type StoryTransmission,
} from './story';
import type { EndReason, EndRunSummary, GameMode, HudSnapshot, OrbitalState } from './types';

export interface Engine3DCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onEndRun: (summary: EndRunSummary) => void;
  onLogUpdate: (log: StoryTransmission[]) => void;
}

interface Meteor3D {
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  timer: number;
  maxTimer: number;
}

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _targetQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _tiltQuat = new THREE.Quaternion();

const GRAVITY_3D = 16.5; // Mercury ~0.38g buoyant jump feel
const MAX_FWD_SPEED = 17.5; // Faster top speed for the expanded 370m basin!
const MAX_REV_SPEED = -8.5;
const TURN_RATE = 2.05;
const CRYO_DURATION = 0.65;
const CRYO_COOLDOWN = 4.0;
const ACT_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class MercuryEngine3D {
  private readonly mount: HTMLElement;
  private readonly callbacks: Engine3DCallbacks;
  private readonly audio = new MercuryAudio();
  private readonly isSoftwareGl = detectSoftwareGl();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunGroup: THREE.Group;
  private readonly sodiumTailMesh: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly rover: RoverRig;
  private readonly beacons: BeaconRig[] = [];
  private readonly vents: VentRig[] = [];
  private readonly rockColliders: RockCollider[] = [];
  private ventAlert = false;
  private readonly meteorGroup = new THREE.Group();
  private readonly meteorGeo = new THREE.IcosahedronGeometry(0.65, 1);
  private readonly meteorMat = new THREE.MeshStandardMaterial({
    color: 0xffd275,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.4,
  });
  private readonly ringGeo = new THREE.RingGeometry(0.8, 1.35, 24);
  private readonly sparkPoints: THREE.Points;
  private readonly sparkPositions: Float32Array;
  private readonly sparkVelocities: Float32Array;
  private readonly sparkLives: Float32Array;
  private readonly sparkCount = 160;
  private sparkCursor = 0;

  private readonly windPoints: THREE.Points;
  private readonly windPositions: Float32Array;
  private readonly windCount = 90;

  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private hudAccum = 0;
  private realTime = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Game state machine
  private mode: GameMode = 'title';
  private endReason: EndReason | null = null;
  private endless = false;
  private pendingEnd: EndReason | null = null;
  private endDelay = 0;
  private hitstop = 0;

  // Records
  private bestDay = 0;
  private bestScore = 0;

  // Rover 3D kinematics
  private roverX = 0;
  private roverY = 0;
  private roverZ = 6;
  private roverYaw = -0.18; // faces straight toward Relay 01 & Shiva horizon!
  private roverSpeed = 0;
  private roverVy = 0;
  private grounded = true;
  private wheelSpin = 0;
  private coyote = 0;
  private jumpBuffer = 0;

  // Camera rig
  private camPos = new THREE.Vector3(0, 8, 18);
  private camLook = new THREE.Vector3(2, 2, -10);
  private trauma = 0;

  // Vitals & environment
  private elapsedSolarDays = 0;
  private hull = MAX_HULL;
  private suitTempC = 18;
  private ambientTempC = 22;
  private power = 90;
  private ice = 55;
  private shieldCharge = 100;
  private shieldActive = false;
  private cryoTimer = 0;
  private cryoCooldown = 0;
  private invulnTimer = 0;
  private inShadow = false;
  private shadowKind: 'none' | 'crater' | 'scarp' = 'none';
  private solarCharging = true;
  private harvestingIce = false;
  private thermalState: HudSnapshot['thermalState'] = 'optimal';

  // Hazards
  private stormActive = false;
  private stormWarning = false;
  private stormTimer = 0;
  private stormNextIn = 24;
  private meteorTimer = 5.5;
  private quakeTimer = 20;
  private readonly meteors: Meteor3D[] = [];
  private readonly craterIceStock: number[] = CRATERS_3D.map(() => 100);

  // Story & progression
  private beaconsActivated = 0;
  private missionLog: StoryTransmission[] = [];
  private seenMilestones = new Set<string>();
  private activeTransmission: StoryTransmission | null = null;
  private transmissionTimer = 0;
  private distanceM = 0;
  private iceCollected = 0;
  private score = 0;
  private eventBanner: string | null = null;
  private eventTone: HudSnapshot['eventTone'] = 'slate';
  private eventTimer = 0;

  // Input state
  private readonly keys = new Set<string>();
  private jumpJustPressed = false;
  private cryoJustPressed = false;
  private touchMove: -1 | 0 | 1 = 0;
  private touchTurn: -1 | 0 | 1 = 0;
  private touchJump = false;
  private touchShield = false;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };

  constructor(mount: HTMLElement, callbacks: Engine3DCallbacks) {
    this.mount = mount;
    this.callbacks = callbacks;

    const saved = loadRecords();
    this.bestDay = saved.bestDay;
    this.bestScore = saved.bestScore;

    // Renderer configured cleanly for both real GPUs and software WebGL
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x050608, 1);

    const w = Math.max(320, mount.clientWidth || window.innerWidth);
    const h = Math.max(240, mount.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    mount.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    // Scene + vacuum sky + subtle horizon fog tuned for vast 370m basin visibility
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040508);
    this.scene.fog = new THREE.FogExp2(0x06070c, 0.0042);

    // Procedural Studio Environment reflections (tuned for gleaming gold Kapton foil vs dark volcanic basalt!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    // Camera (far plane extended to cover entire 470m basin + horizon mountains!)
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.25, 680);

    // Warm/Cool Lighting Rig (crisp high-res directional shadow map tracking rover)
    this.sunLight = new THREE.DirectionalLight(0xffe2b8, 2.55);
    this.sunLight.position.set(55, 34, -45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.camera.left = -65;
    this.sunLight.shadow.camera.right = 65;
    this.sunLight.shadow.camera.top = 65;
    this.sunLight.shadow.camera.bottom = -65;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x416094, 0x110e0c, 0.32);
    this.scene.add(this.hemiLight);

    // Procedural High-Res Normal-Mapped Mercury Terrain & Environment
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const regolithTex = createRegolithTextures(maxAniso);
    const terrain = buildMercuryTerrain(regolithTex);
    this.scene.add(terrain);
    const env = buildEnvironmentInstances(this.scene);
    this.rockColliders.push(...env.rockColliders);
    this.vents.push(...buildThermalVents(this.scene));

    // Pitch-black Starfield
    this.stars = this.buildStarfield();
    this.scene.add(this.stars);

    // Colossal 3D Sun + Coronal Halo + Feathered Sodium Tail
    this.sunGroup = this.buildSunGroup();
    this.scene.add(this.sunGroup);

    const tailTex = createSodiumTailTexture();
    const tailMat = new THREE.MeshBasicMaterial({
      map: tailTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.sodiumTailMesh = new THREE.Mesh(new THREE.PlaneGeometry(310, 68), tailMat);
    this.scene.add(this.sodiumTailMesh);

    // Relay Beacons (Story chapters 1-4)
    for (const def of STORY_BEACONS) {
      const rig = buildRelayBeacon(def);
      this.beacons.push(rig);
      this.scene.add(rig.group);
    }

    // 12-Part Survey Rover
    this.rover = buildSurveyRover();
    this.scene.add(this.rover.root);
    this.scene.add(this.meteorGroup);

    // Pooled Spark / Dust / Ice / Sodium Particles
    this.sparkPositions = new Float32Array(this.sparkCount * 3);
    this.sparkVelocities = new Float32Array(this.sparkCount * 3);
    this.sparkLives = new Float32Array(this.sparkCount);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xfacc15,
      size: 0.55,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    // Solar Wind Particle Curtain
    this.windPositions = new Float32Array(this.windCount * 3);
    for (let i = 0; i < this.windCount; i++) {
      this.windPositions[i * 3] = (Math.random() - 0.5) * 70;
      this.windPositions[i * 3 + 1] = 2 + Math.random() * 20;
      this.windPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const windGeo = new THREE.BufferGeometry();
    windGeo.setAttribute('position', new THREE.BufferAttribute(this.windPositions, 3));
    const windMat = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.35,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.windPoints = new THREE.Points(windGeo, windMat);
    this.windPoints.frustumCulled = false;
    this.scene.add(this.windPoints);

    this.resetWorld('title');
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTs = performance.now();
    this.scheduleNext();
  }

  private buildStarfield(): THREE.Points {
    const count = 960;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = hash1D(i * 17.3) * Math.PI * 2;
      const phi = Math.acos(0.05 + hash1D(i * 31.1) * 0.95);
      const r = 340 + hash1D(i * 7.9) * 90;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      // Realistic cool blue-white vs subtle warm giant stars
      const temp = hash1D(i * 53.7);
      const bright = 0.55 + hash1D(i * 23.1) * 0.45;
      if (temp > 0.72) {
        colors[i * 3] = 0.8 * bright;
        colors[i * 3 + 1] = 0.9 * bright;
        colors[i * 3 + 2] = bright;
      } else if (temp < 0.22) {
        colors[i * 3] = bright;
        colors[i * 3 + 1] = 0.88 * bright;
        colors[i * 3 + 2] = 0.72 * bright;
      } else {
        colors[i * 3] = bright;
        colors[i * 3 + 1] = bright;
        colors[i * 3 + 2] = bright * 0.97;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.5,
      sizeAttenuation: true,
      vertexColors: true,
      fog: false,
    });
    return new THREE.Points(geo, mat);
  }

  private buildSunGroup(): THREE.Group {
    const group = new THREE.Group();
    // Boiling solar photosphere with granulation & sunspots (~3x larger than from Earth!)
    const solarTex = createSolarSurfaceTexture();
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(32, 32, 24),
      new THREE.MeshBasicMaterial({ map: solarTex, fog: false })
    );
    group.add(sunDisc);

    // Hot inner halo + wide soft amber coronal flare
    const innerTex = createSoftGlowTexture('rgba(255,250,220,0.95)', 'rgba(251,191,36,0.48)');
    const innerCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: innerTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    innerCorona.scale.set(118, 118, 1);
    group.add(innerCorona);

    const outerTex = createSoftGlowTexture('rgba(245,158,11,0.42)', 'rgba(180,83,9,0.12)');
    const outerCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: outerTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    outerCorona.scale.set(220, 220, 1);
    group.add(outerCorona);
    return group;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.mount);
  }

  private handleResize(): void {
    const w = Math.max(320, this.mount.clientWidth || window.innerWidth);
    const h = Math.max(240, this.mount.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver?.disconnect();
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mount) {
      this.mount.removeChild(this.renderer.domElement);
    }
  }

  private syncBodyState(): void {
    document.body.dataset.state = this.mode;
    document.body.dataset.solarDay = String(Math.floor(this.elapsedSolarDays));
    document.body.dataset.beacons = String(this.beaconsActivated);
  }

  public startGame(endless = false): void {
    this.audio.unlock();
    this.endless = endless;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.resetWorld('playing');
    this.pushTransmission({ ...STORY_INTRO, solarDay: 0 });
    this.emitHud();
  }

  public continueEndless(): void {
    this.audio.unlock();
    this.endless = true;
    this.endReason = null;
    this.pendingEnd = null;
    this.mode = 'playing';
    this.syncBodyState();
    this.pushEvent('Endless Orbit · Survive freely across Mercury', 'amber', 3.4);
    this.emitHud();
  }

  public dismissTransmission(): void {
    this.activeTransmission = null;
    this.transmissionTimer = 0;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.keys.clear();
      this.audio.silenceLoops();
      this.syncBodyState();
      this.emitHud();
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this.lastTs = performance.now();
      this.syncBodyState();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.audio.silenceLoops();
    this.resetWorld('title');
    this.emitHud();
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetWorld('playing');
    this.pushTransmission({ ...STORY_INTRO, solarDay: 0 });
    this.emitHud();
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.audio.setVolume(next.volume);

    const baseRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const scale = this.isSoftwareGl ? 1 : Math.min(2, baseRatio * next.renderScale);
    this.renderer.setPixelRatio(scale);

    const shadowsOn = !this.isSoftwareGl && next.shadows;
    if (this.renderer.shadowMap.enabled !== shadowsOn) {
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sunLight.castShadow = shadowsOn;
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.camera.fov !== next.fov) {
      this.camera.fov = next.fov;
      this.camera.updateProjectionMatrix();
    }

    this.scene.environmentIntensity =
      next.quality === 'low' ? 0.24 : next.quality === 'medium' ? 0.36 : 0.45;
    this.sparkPoints.visible = next.particles !== 'low';
    const sparkMat = this.sparkPoints.material as THREE.PointsMaterial;
    sparkMat.size = next.particles === 'rich' ? 0.7 : 0.55;
    const windMat = this.windPoints.material as THREE.PointsMaterial;
    windMat.size = next.particles === 'low' ? 0.22 : next.particles === 'rich' ? 0.48 : 0.35;
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  public triggerCryoVent(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    this.cryoJustPressed = true;
  }

  public setTouchControls(moveDir: -1 | 0 | 1, turnDir: -1 | 0 | 1, jump: boolean, shield: boolean): void {
    if (jump && !this.touchJump) this.jumpJustPressed = true;
    this.touchMove = moveDir;
    this.touchTurn = turnDir;
    this.touchJump = jump;
    this.touchShield = shield;
  }

  private pushTransmission(entry: StoryTransmission): void {
    this.activeTransmission = entry;
    this.transmissionTimer = 9.5;
    if (!this.missionLog.some((m) => m.id === entry.id)) {
      this.missionLog = [...this.missionLog, entry];
      this.callbacks.onLogUpdate(this.missionLog);
    }
  }

  private pushEvent(text: string, tone: HudSnapshot['eventTone'], duration = 3.0): void {
    this.eventBanner = text;
    this.eventTone = tone;
    this.eventTimer = duration;
  }

  private resetWorld(nextMode: GameMode): void {
    this.mode = nextMode;
    this.endReason = null;
    this.pendingEnd = null;
    this.endDelay = 0;
    this.hitstop = 0;
    this.keys.clear();
    this.jumpJustPressed = false;
    this.cryoJustPressed = false;
    this.touchMove = 0;
    this.touchTurn = 0;
    this.touchJump = false;
    this.touchShield = false;

    this.elapsedSolarDays = 0;
    this.roverX = 0;
    this.roverZ = 8;
    this.roverY = sampleTerrain3D(this.roverX, this.roverZ);
    this.roverYaw = -0.22; // aimed cleanly toward Relay 01 ridge & colossal Sun horizon!
    this.roverSpeed = 0;
    this.roverVy = 0;
    this.grounded = true;
    this.wheelSpin = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.trauma = 0;

    this.hull = MAX_HULL;
    this.suitTempC = 18;
    this.power = 90;
    this.ice = 55;
    this.shieldCharge = 100;
    this.shieldActive = false;
    this.cryoTimer = 0;
    this.cryoCooldown = 0;
    this.invulnTimer = 0;
    this.harvestingIce = false;

    this.beaconsActivated = 0;
    this.missionLog = [];
    this.callbacks.onLogUpdate([]);
    this.seenMilestones.clear();
    this.activeTransmission = null;
    this.transmissionTimer = 0;
    this.eventBanner = null;
    this.eventTimer = 0;

    this.distanceM = 0;
    this.iceCollected = 0;
    this.score = 0;

    for (let i = 0; i < this.craterIceStock.length; i++) this.craterIceStock[i] = 100;
    this.beacons.forEach((b, idx) => {
      b.activated = false;
      const isNext = idx === 0;
      const color = isNext ? 0xf59e0b : 0x64748b;
      b.coreMat.color.setHex(color);
      b.coreMat.emissive.setHex(color);
      b.beamMat.color.setHex(color);
      b.beamMat.opacity = isNext ? 0.26 : 0;
      b.ringMat.color.setHex(color);
      b.ringMat.opacity = isNext ? 0.62 : 0.14;
    });

    for (const m of this.meteors) {
      this.meteorGroup.remove(m.mesh);
      this.meteorGroup.remove(m.ring);
    }
    this.meteors.length = 0;

    this.stormActive = false;
    this.stormWarning = false;
    this.stormTimer = 0;
    this.stormNextIn = 20;
    this.meteorTimer = 4.2;
    this.quakeTimer = 18;
    this.ventAlert = false;

    this.sparkLives.fill(0);
    this.updateRoverTransform(1);
    if (nextMode === 'title') {
      this.camPos.set(this.roverX - 4.8, this.roverY + 3.6, this.roverZ + 9.4);
      this.camLook.set(6.2, this.roverY + 3.8, -16);
    } else {
      this.camPos.set(
        this.roverX + Math.sin(this.roverYaw) * 9.4,
        this.roverY + 3.5,
        this.roverZ + Math.cos(this.roverYaw) * 9.4
      );
      this.camLook.set(
        this.roverX - Math.sin(this.roverYaw) * 14,
        this.roverY + 3.2,
        this.roverZ - Math.cos(this.roverYaw) * 14
      );
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.syncBodyState();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (this.mode === 'title') {
      if (code === 'Enter' || code === 'Space') this.startGame(false);
      return;
    }
    if (this.mode === 'gameover') {
      if (code === 'Enter' || code === 'Space') this.restartGame();
      return;
    }
    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }
    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      this.togglePause();
      return;
    }
    if (code === 'KeyR' && !e.repeat) {
      this.restartGame();
      return;
    }
    if (code === 'KeyC' && !e.repeat && this.activeTransmission) {
      this.dismissTransmission();
      return;
    }
    if (this.mode !== 'playing') return;

    if (!this.keys.has(code)) {
      if (code === 'Space') this.jumpJustPressed = true;
      if (code === 'KeyQ' || code === 'KeyE') this.cryoJustPressed = true;
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.touchMove = 0;
    this.touchTurn = 0;
    this.touchJump = false;
    this.touchShield = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.keys.clear();
  };

  private emitSparkBurst(x: number, y: number, z: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkCount;
      this.sparkPositions[idx * 3] = x;
      this.sparkPositions[idx * 3 + 1] = y;
      this.sparkPositions[idx * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.sparkVelocities[idx * 3] = Math.cos(a) * s;
      this.sparkVelocities[idx * 3 + 1] = 2 + Math.random() * speed * 0.9;
      this.sparkVelocities[idx * 3 + 2] = Math.sin(a) * s;
      this.sparkLives[idx] = 0.7 + Math.random() * 0.8;
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.lastTs) / 1000, 0), 0.05);
    this.lastTs = now;

    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNext();
  }

  private update(dt: number): void {
    this.realTime += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.4);

    // Update orbital Sun & feathered sodium tail across pitch-black sky
    const orbital = getOrbitalState(this.mode === 'title' ? 14 : this.elapsedSolarDays);
    this.updateSkyAndSun(orbital);

    // Rotate active beacon collars
    for (let i = 0; i < this.beacons.length; i++) {
      this.beacons[i].collar.rotation.z += dt * (this.beacons[i].activated ? 1.8 : 0.9);
    }

    if (this.mode === 'title') {
      // Heroic 3/4 establishing shot behind & slightly left of the gold-foil rover looking straight at Relay 01 + colossal Sun!
      const sway = Math.sin(this.realTime * 0.22) * 1.1;
      const targetCamX = this.roverX - 4.8 + sway;
      const targetCamZ = this.roverZ + 9.4;
      const targetCamY = this.roverY + 3.6;
      const damp = 1 - Math.exp(-3.5 * dt);
      this.camera.position.lerp(_v1.set(targetCamX, targetCamY, targetCamZ), damp);
      this.camera.lookAt(6.2, this.roverY + 3.8, -16);
      this.rover.shieldDome.rotation.y += dt * 0.3;
      this.audio.updateStorm(0, true);
      return;
    }

    if (this.mode === 'paused' || this.mode === 'gameover') {
      this.audio.updateStorm(0, true);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    if (this.pendingEnd) {
      this.endDelay -= dt;
      if (this.endDelay <= 0) {
        const reason = this.pendingEnd;
        this.pendingEnd = null;
        this.finalizeEndRun(reason);
      }
      return;
    }

    // Advance Mercury's 176-day solar day (88-day year = 2 orbits per day!)
    this.elapsedSolarDays += (MERCURY_SOLAR_DAY_DAYS / SOLAR_DAY_REAL_SECONDS) * dt;
    const liveOrbital = getOrbitalState(this.elapsedSolarDays);

    if (!liveOrbital.isDaylight && !this.seenMilestones.has('night')) {
      this.seenMilestones.add('night');
      this.pushTransmission({ ...STORY_MILESTONES.night, solarDay: Math.floor(this.elapsedSolarDays) });
    }

    if (this.transmissionTimer > 0) {
      this.transmissionTimer -= dt;
      if (this.transmissionTimer <= 0) {
        this.activeTransmission = null;
      }
    }
    if (this.eventTimer > 0) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) this.eventBanner = null;
    }

    // 3D Steering & Throttle
    const fwd = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchMove === 1;
    const back = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchMove === -1;
    const steerL = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchTurn === -1;
    const steerR = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchTurn === 1;

    const turnInput = (steerL ? 1 : 0) - (steerR ? 1 : 0);
    if (turnInput !== 0) {
      this.roverYaw += turnInput * TURN_RATE * this.settings.steeringSens * dt;
    }

    const throttle = (fwd ? 1 : 0) - (back ? 1 : 0);
    if (throttle !== 0) {
      this.roverSpeed += throttle * 26 * dt;
      this.roverSpeed = clamp(this.roverSpeed, MAX_REV_SPEED, MAX_FWD_SPEED);
    } else {
      this.roverSpeed *= Math.exp(-3.6 * dt);
      if (Math.abs(this.roverSpeed) < 0.08) this.roverSpeed = 0;
    }

    // Move along heading vector (-sin(yaw), -cos(yaw)) with slope gravity resistance
    const prevX = this.roverX;
    const prevZ = this.roverZ;
    const fwdX = -Math.sin(this.roverYaw);
    const fwdZ = -Math.cos(this.roverYaw);
    const aheadY = sampleTerrain3D(this.roverX + fwdX * 1.4, this.roverZ + fwdZ * 1.4);
    const hereY = sampleTerrain3D(this.roverX, this.roverZ);
    const slope = clamp((aheadY - hereY) / 1.4, -0.75, 0.75);
    this.roverSpeed -= slope * 9.5 * dt; // climbing steep scarps slows you, descending accelerates!
    this.roverSpeed = clamp(this.roverSpeed, MAX_REV_SPEED, MAX_FWD_SPEED);

    this.roverX += fwdX * this.roverSpeed * dt;
    this.roverZ += fwdZ * this.roverSpeed * dt;

    // Solid basalt boulder collisions (bounce, sparks, and hull chip at high speed!)
    const roverRad = 1.65;
    for (let i = 0; i < this.rockColliders.length; i++) {
      const rock = this.rockColliders[i];
      const dx = this.roverX - rock.x;
      const dz = this.roverZ - rock.z;
      const minD = rock.radius + roverRad;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        this.roverX = rock.x + nx * minD;
        this.roverZ = rock.z + nz * minD;
        const hitSpeed = Math.abs(this.roverSpeed);
        if (hitSpeed > 10.5 && this.invulnTimer <= 0) {
          this.hull = Math.max(0, this.hull - 1);
          this.invulnTimer = 0.9;
          this.trauma = Math.max(this.trauma, 0.45);
          this.audio.playImpact();
          this.pushEvent('Boulder crash · -1 Hull', 'red', 1.8);
          this.emitSparkBurst(this.roverX - nx * 1.2, this.roverY + 0.8, this.roverZ - nz * 1.2, 16, 4.5);
          if (this.hull <= 0) {
            this.triggerDefeat('hull');
            return;
          }
        } else if (hitSpeed > 3.5) {
          this.emitSparkBurst(this.roverX - nx * 1.2, this.roverY + 0.5, this.roverZ - nz * 1.2, 5, 2.2);
          this.trauma = Math.max(this.trauma, 0.14);
        }
        this.roverSpeed *= -0.25;
      }
    }

    // Gentle natural basin boundary at outer crater rim
    const radialDist = Math.hypot(this.roverX, this.roverZ);
    if (radialDist > WORLD_RADIUS - 4) {
      const s = (WORLD_RADIUS - 4) / radialDist;
      this.roverX *= s;
      this.roverZ *= s;
      this.roverSpeed *= 0.4;
    }

    this.distanceM += Math.hypot(this.roverX - prevX, this.roverZ - prevZ);
    this.wheelSpin += this.roverSpeed * dt * 2.2;

    // Occasional regolith dust puff behind wheels at speed
    if (this.grounded && Math.abs(this.roverSpeed) > 6.5 && Math.random() < 0.25) {
      this.emitSparkBurst(this.roverX - fwdX * 1.5, this.roverY + 0.25, this.roverZ - fwdZ * 1.5, 1, 1.4);
    }

    // Buoyant 0.38g Thruster Jump (coyote + buffer)
    if (this.grounded) this.coyote = 0.14;
    else this.coyote = Math.max(0, this.coyote - dt);

    if (this.jumpJustPressed) {
      this.jumpBuffer = 0.14;
      this.jumpJustPressed = false;
    } else {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.roverVy = 9.4;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.audio.playJump();
      this.emitSparkBurst(this.roverX, this.roverY + 0.3, this.roverZ, 12, 3.2);
    }

    const groundY = sampleTerrain3D(this.roverX, this.roverZ);
    this.roverVy -= GRAVITY_3D * dt;
    this.roverY += this.roverVy * dt;
    if (this.roverY <= groundY) {
      if (!this.grounded && this.roverVy < -5.5) {
        this.audio.playLand(clamp(-this.roverVy / 14, 0.2, 1));
        this.emitSparkBurst(this.roverX, groundY + 0.2, this.roverZ, 10, 2.5);
      }
      this.roverY = groundY;
      this.roverVy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Active Cryo Vent
    this.cryoCooldown = Math.max(0, this.cryoCooldown - dt);
    if (this.cryoJustPressed) {
      this.cryoJustPressed = false;
      if (this.cryoCooldown <= 0 && this.ice >= 10) {
        this.ice -= 10;
        this.cryoTimer = CRYO_DURATION;
        this.cryoCooldown = CRYO_COOLDOWN;
        this.audio.playCryoVent();
        this.pushEvent('Cryo vent active · Core cooling', 'cyan', 2.0);
        this.emitSparkBurst(this.roverX, this.roverY + 1.5, this.roverZ, 16, 4.2);
      }
    }
    if (this.cryoTimer > 0) this.cryoTimer = Math.max(0, this.cryoTimer - dt);

    // Weak 1% Magnetosphere Boost (Shift / F)
    const wantShield =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyF') || this.touchShield;
    const prevShield = this.shieldActive;
    this.shieldActive = wantShield && this.power > 4 && this.shieldCharge > 5;
    if (this.shieldActive && !prevShield) this.audio.playShieldPulse();
    if (this.shieldActive) this.shieldCharge = Math.max(0, this.shieldCharge - 26 * dt);
    else this.shieldCharge = Math.min(100, this.shieldCharge + 18 * dt);

    // Shadow & Polar Water Ice Mining
    const shadow = evaluateShadow3D(this.roverX, this.roverZ, liveOrbital);
    this.inShadow = shadow.inShadow;
    this.shadowKind = shadow.kind;
    this.ambientTempC = computeAmbientTempC(liveOrbital, this.inShadow, this.shadowKind);

    this.harvestingIce = false;
    if (shadow.crater && this.craterIceStock[shadow.crater.id] > 0.5 && this.ice < MAX_ICE) {
      const rate = Math.abs(this.roverSpeed) < 4.5 ? 24 : 14;
      const mined = Math.min(this.craterIceStock[shadow.crater.id], MAX_ICE - this.ice, rate * dt);
      this.craterIceStock[shadow.crater.id] -= mined;
      this.ice += mined;
      this.iceCollected += mined;
      this.score += mined * 2.5;
      this.harvestingIce = true;
    }

    // Internal Thermal Loop
    const therm = stepThermalState({
      suitTempC: this.suitTempC,
      ambientTempC: this.ambientTempC,
      power: this.power,
      ice: this.ice,
      dt,
      cryoBurstActive: this.cryoTimer > 0,
      shieldBoostActive: this.shieldActive,
      inShadow: this.inShadow,
      solarIntensity: liveOrbital.solarIntensity,
    });
    this.suitTempC = therm.suitTempC;
    this.power = therm.power;
    this.ice = therm.ice;
    this.solarCharging = therm.solarCharging;
    this.thermalState = therm.thermalState;

    if (therm.thermalDamagePerSec > 0) {
      this.hull -= therm.thermalDamagePerSec * dt;
      if (this.hull <= 0) {
        this.hull = 0;
        this.triggerDefeat(this.suitTempC > 0 ? 'overheat' : 'freeze');
        return;
      }
    }

    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.score += dt * 4.0;

    // Check active Story Beacon activation!
    this.updateStoryBeacons();

    // Update Hazards: Solar Wind CME, Core Contraction Quakes, Micrometeoroids
    this.updateHazards(dt, liveOrbital);

    // Sync 3D Rover Visuals & Particles
    this.updateRoverTransform(dt);
    this.updateParticles(dt, liveOrbital);
    this.updateCamera(dt);

    // Audio solar wind hum
    this.audio.updateStorm(this.stormActive ? 0.95 : this.stormWarning ? 0.25 : 0.04, false);

    // Throttled HUD snapshots (~10Hz)
    this.hudAccum += dt;
    if (this.hudAccum >= 0.095) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private updateSkyAndSun(orbital: OrbitalState): void {
    // Colossal boiling Sun positioned across the vast black horizon sky
    const sunX = Math.cos(orbital.sunAngleRad) * 125 + 10;
    const sunY = Math.max(-36, Math.sin(orbital.sunAngleRad) * 98 + 26);
    const sunZ = -245;
    this.sunGroup.position.set(sunX, sunY, sunZ);
    this.sunGroup.rotation.y += 0.0008;
    this.sunLight.position.set(this.roverX + sunX * 0.48, Math.max(18, sunY * 0.65), this.roverZ + sunZ * 0.32);
    this.sunLight.target.position.set(this.roverX, this.roverY, this.roverZ);
    this.sunLight.intensity = orbital.isDaylight ? 1.0 + orbital.solarIntensity * 1.65 : 0.14;
    this.hemiLight.intensity = orbital.isDaylight ? 0.2 + orbital.solarIntensity * 0.15 : 0.18;

    // Feathered Sodium Tail trails anti-sunward behind the Sun's direction
    const dir = Math.cos(orbital.sunAngleRad) >= 0 ? -1 : 1;
    this.sodiumTailMesh.position.set(dir * 45, sunY - 10 + Math.sin(this.realTime * 0.22) * 3.5, -262);
    this.sodiumTailMesh.lookAt(this.camera.position);
    const tMat = this.sodiumTailMesh.material as THREE.MeshBasicMaterial;
    tMat.opacity = 0.3 + orbital.solarIntensity * 0.28 + (this.stormActive ? 0.2 : 0);
  }

  private updateStoryBeacons(): void {
    const active = getActiveBeacon(this.beaconsActivated);
    if (!active) return;

    const d = Math.hypot(this.roverX - active.x, this.roverZ - active.z);
    if (d <= active.triggerRadius) {
      const rig = this.beacons[active.id];
      rig.activated = true;
      rig.coreMat.color.setHex(0x38bdf8);
      rig.coreMat.emissive.setHex(0x38bdf8);
      rig.beamMat.color.setHex(0x38bdf8);
      rig.beamMat.opacity = 0.18;
      rig.ringMat.color.setHex(0x38bdf8);
      rig.ringMat.opacity = 0.28;

      this.beaconsActivated++;
      this.score += 350;
      this.hull = Math.min(MAX_HULL, this.hull + 1);
      this.power = Math.min(100, this.power + 25);
      this.audio.playPickup('ice');
      this.emitSparkBurst(active.x, rig.group.position.y + 3, active.z, 26, 7.5);
      this.syncBodyState();

      // Light up the next beacon in the storyline!
      const next = getActiveBeacon(this.beaconsActivated);
      if (next) {
        const nextRig = this.beacons[next.id];
        nextRig.coreMat.color.setHex(0xf59e0b);
        nextRig.coreMat.emissive.setHex(0xf59e0b);
        nextRig.beamMat.color.setHex(0xf59e0b);
        nextRig.beamMat.opacity = 0.28;
        nextRig.ringMat.color.setHex(0xf59e0b);
        nextRig.ringMat.opacity = 0.6;
      }

      this.pushTransmission({
        id: `beacon-${active.id}`,
        chapter: `Act ${ACT_NUMERALS[active.id] || active.id + 1} · ${active.title}`,
        speaker: active.speaker,
        line: active.transmission,
        solarDay: Math.floor(this.elapsedSolarDays),
      });

      if (active.isExtraction && !this.endless) {
        this.finalizeEndRun('victory');
      } else {
        this.pushEvent(`${active.code} Online · +350`, 'cyan', 3.0);
        this.emitHud();
      }
    }
  }

  private updateHazards(dt: number, orbital: OrbitalState): void {
    const escalation = Math.min(1, this.beaconsActivated / Math.max(1, STORY_BEACONS.length - 1));

    // 1. Solar Wind CME surge escalating in frequency & severity
    if (!this.stormActive && !this.stormWarning) {
      this.stormNextIn -= dt;
      if (this.stormNextIn <= 0) {
        this.stormWarning = true;
        this.stormTimer = 2.8;
        this.pushEvent('Solar wind surge inbound · Shield [Shift]', 'amber', 2.8);
        if (!this.seenMilestones.has('storm')) {
          this.seenMilestones.add('storm');
          this.pushTransmission({ ...STORY_MILESTONES.storm, solarDay: Math.floor(this.elapsedSolarDays) });
        }
      }
    } else if (this.stormWarning) {
      this.stormTimer -= dt;
      if (this.stormTimer <= 0) {
        this.stormWarning = false;
        this.stormActive = true;
        this.stormTimer = 7.4;
      }
    } else if (this.stormActive) {
      this.stormTimer -= dt;
      const deflection = getShieldDeflection(this.shieldActive, this.inShadow, this.shadowKind);
      const leak = 1 - deflection;
      if (leak > 0.22) {
        this.suitTempC += leak * (19 + escalation * 8) * dt;
        this.hull -= leak * (0.28 + escalation * 0.14) * dt;
        if (this.hull <= 0) {
          this.hull = 0;
          this.triggerDefeat('hull');
        }
      }
      if (this.stormTimer <= 0) {
        this.stormActive = false;
        this.stormNextIn = lerp(21, 12.5, escalation);
        this.score += 180;
        this.pushEvent('Solar wind cleared · +180', 'cyan', 2.4);
      }
    }

    // 2. Periodic Core Contraction Quake with lateral wheel nudge
    this.quakeTimer -= dt;
    if (this.quakeTimer <= 0) {
      this.quakeTimer = lerp(24, 15, escalation);
      this.trauma = Math.max(this.trauma, 0.65);
      this.roverX += (Math.random() - 0.5) * 1.4;
      this.audio.playQuake();
      this.pushEvent('Core contraction tremor · Scarp shifting', 'amber', 2.8);
      if (!this.seenMilestones.has('quake')) {
        this.seenMilestones.add('quake');
        this.pushTransmission({ ...STORY_MILESTONES.quake, solarDay: Math.floor(this.elapsedSolarDays) });
      }
    }

    // 3. Erupting Volcanic Sodium / Thermal Vent Geysers!
    this.ventAlert = false;
    for (let i = 0; i < this.vents.length; i++) {
      const v = this.vents[i];
      const phase = ((this.realTime + v.def.phaseOffset) % v.def.periodSec) / v.def.periodSec;
      const warning = phase >= 0.58 && phase < 0.72;
      const erupting = phase >= 0.72;
      const d = Math.hypot(this.roverX - v.def.x, this.roverZ - v.def.z);

      if (erupting) {
        const pulse = 0.75 + Math.sin(this.realTime * 28 + i) * 0.25;
        v.coreMat.color.setHex(0xfff4d2);
        v.ringMat.color.setHex(0xef4444);
        v.ringMat.opacity = 0.75;
        v.plumeMat.opacity = 0.62 * pulse;
        v.plume.scale.set(1, 0.9 + pulse * 0.25, 1);

        if (d < v.def.radius + 7) this.ventAlert = true;
        if (d < v.def.radius && this.roverY - sampleTerrain3D(v.def.x, v.def.z) < 4.5) {
          if (this.shieldActive) {
            this.shieldCharge = Math.max(0, this.shieldCharge - 32 * dt);
            this.suitTempC += 28 * dt;
          } else {
            this.suitTempC += 95 * dt;
            if (this.invulnTimer <= 0) {
              this.hull = Math.max(0, this.hull - 1);
              this.invulnTimer = 0.95;
              this.trauma = Math.max(this.trauma, 0.5);
              this.audio.playImpact();
              this.pushEvent('Thermal vent blast · -1 Hull', 'red', 2.0);
              if (this.hull <= 0) this.triggerDefeat('overheat');
            }
          }
        }
      } else if (warning) {
        v.coreMat.color.setHex(0xf97316);
        v.ringMat.color.setHex(0xfbbf24);
        v.ringMat.opacity = 0.68;
        v.plumeMat.opacity = 0.14;
        v.plume.scale.set(0.6, 0.35, 0.6);
        if (d < v.def.radius + 6) this.ventAlert = true;
      } else {
        v.coreMat.color.setHex(0x9a3412);
        v.ringMat.color.setHex(0xf97316);
        v.ringMat.opacity = 0.22;
        v.plumeMat.opacity = 0.0;
      }
    }

    // 4. Escalating Micrometeoroid Barrages shedding golden sodium vapor
    this.meteorTimer -= dt;
    const maxMeteors = 4 + Math.floor(escalation * 3);
    if (this.meteorTimer <= 0 && this.meteors.length < maxMeteors) {
      this.meteorTimer = lerp(4.0, 2.0, escalation) + Math.random() * 1.4;
      const tx = clamp(this.roverX + (Math.random() - 0.5) * 34, -WORLD_RADIUS + 10, WORLD_RADIUS - 10);
      const tz = clamp(this.roverZ + (Math.random() - 0.5) * 34, -WORLD_RADIUS + 10, WORLD_RADIUS - 10);
      const ty = sampleTerrain3D(tx, tz);
      const sx = tx + (Math.cos(orbital.sunAngleRad) >= 0 ? 22 : -22);
      const sz = tz - 12;
      const sy = ty + 54;

      const mesh = new THREE.Mesh(this.meteorGeo, this.meteorMat);
      mesh.position.set(sx, sy, sz);
      this.meteorGroup.add(mesh);

      const ring = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(tx, ty + 0.32, tz);
      this.meteorGroup.add(ring);

      const dur = lerp(1.6, 1.15, escalation);
      this.meteors.push({
        mesh,
        ring,
        startX: sx,
        startY: sy,
        startZ: sz,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        timer: dur,
        maxTimer: dur,
      });
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.timer -= dt;
      const t = clamp(1 - m.timer / m.maxTimer, 0, 1);
      m.mesh.position.set(
        lerp(m.startX, m.targetX, t),
        lerp(m.startY, m.targetY, t),
        lerp(m.startZ, m.targetZ, t)
      );
      m.ring.scale.setScalar(lerp(3.0, 0.75, t));

      if (m.timer <= 0) {
        this.emitSparkBurst(m.targetX, m.targetY + 0.4, m.targetZ, 24, 7.2);
        const dist = Math.hypot(m.targetX - this.roverX, m.targetZ - this.roverZ);
        this.trauma = Math.max(this.trauma, clamp(1 - dist / 32, 0.08, 0.65));
        if (dist < 5.0 && this.invulnTimer <= 0) {
          if (this.shieldActive) {
            this.shieldCharge = Math.max(0, this.shieldCharge - 35);
            this.audio.playShieldPulse();
            this.pushEvent('Micrometeoroid deflected', 'cyan', 2.0);
          } else {
            this.hull = Math.max(0, this.hull - 1);
            this.invulnTimer = 1.1;
            this.hitstop = 0.045;
            this.audio.playImpact();
            this.pushEvent('Micrometeoroid impact · -1 Hull', 'red', 2.2);
            if (this.hull <= 0) this.triggerDefeat('hull');
          }
        }
        this.meteorGroup.remove(m.mesh);
        this.meteorGroup.remove(m.ring);
        (m.ring.material as THREE.Material).dispose();
        this.meteors.splice(i, 1);
      }
    }
  }

  private updateRoverTransform(dt: number): void {
    this.rover.root.position.set(this.roverX, this.roverY, this.roverZ);

    // Align rover chassis smoothly to local 3D surface normal
    const norm = sampleNormal3D(this.roverX, this.roverZ);
    _v2.set(norm.nx, norm.ny, norm.nz);
    _tiltQuat.setFromUnitVectors(_vUp, _v2);
    _yawQuat.setFromAxisAngle(_vUp, this.roverYaw);
    _targetQuat.multiplyQuaternions(_tiltQuat, _yawQuat);
    this.rover.body.quaternion.slerp(_targetQuat, clamp(dt * 12, 0, 1));

    // Spin wheels & comms dish
    for (let i = 0; i < this.rover.wheels.length; i++) {
      this.rover.wheels[i].rotation.x = -this.wheelSpin;
    }
    this.rover.commsDish.rotation.y += dt * 0.65;

    // Dynamic thermal feedback on radiator fin + rear brake lights
    if (this.suitTempC > 110) this.rover.radiatorMat.emissive.setHex(0xef4444);
    else if (this.suitTempC > 65) this.rover.radiatorMat.emissive.setHex(0xf59e0b);
    else if (this.suitTempC < -45) this.rover.radiatorMat.emissive.setHex(0x38bdf8);
    else this.rover.radiatorMat.emissive.setHex(0x111827);

    const braking = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.roverSpeed < -0.5;
    this.rover.tailLightMat.color.setHex(braking ? 0xff3b3b : 0x7f1d1d);

    // Solar panel charging glow
    this.rover.solarMat.emissiveIntensity = this.solarCharging ? 0.55 : 0.04;

    // Headlamp & volumetric cones strengthen in craters or night
    this.rover.headlampLight.intensity = this.inShadow ? 48 : 14;
    const coneMat = this.rover.beamConeLeft.material as THREE.MeshBasicMaterial;
    coneMat.opacity = this.inShadow ? 0.16 : 0.04;

    // Thruster exhaust cones during jump
    const showJet = !this.grounded && this.roverVy > -2;
    this.rover.thrusterLeft.visible = showJet;
    this.rover.thrusterRight.visible = showJet;

    // 1% Magnetosphere dome visual response
    this.rover.shieldDome.rotation.y += dt * (this.shieldActive ? 1.8 : 0.35);
    this.rover.shieldMat.color.setHex(
      this.shieldActive ? 0x60a5fa : this.stormActive ? 0xfbbf24 : 0x60a5fa
    );
    this.rover.shieldMat.opacity = this.shieldActive ? 0.28 : this.stormActive ? 0.2 : 0.08;
    const scale = this.shieldActive ? 1.15 : this.stormActive ? 0.88 : 1.0;
    this.rover.shieldDome.scale.setScalar(scale);

    // Grounded contact shadow disc tracks floor underneath even during jumps
    const floorY = sampleTerrain3D(this.roverX, this.roverZ);
    const heightAbove = Math.max(0, this.roverY - floorY);
    this.rover.contactShadow.position.y = -heightAbove + 0.08;
    const shadowScale = clamp(1 - heightAbove * 0.08, 0.35, 1);
    this.rover.contactShadow.scale.setScalar(shadowScale);
  }

  private updateParticles(dt: number, orbital: OrbitalState): void {
    for (let i = 0; i < this.sparkCount; i++) {
      if (this.sparkLives[i] <= 0) {
        this.sparkPositions[i * 3 + 1] = -999;
        continue;
      }
      this.sparkLives[i] -= dt;
      this.sparkVelocities[i * 3 + 1] -= 9.5 * dt;
      this.sparkPositions[i * 3] += this.sparkVelocities[i * 3] * dt;
      this.sparkPositions[i * 3 + 1] += this.sparkVelocities[i * 3 + 1] * dt;
      this.sparkPositions[i * 3 + 2] += this.sparkVelocities[i * 3 + 2] * dt;
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;

    // Solar Wind streaks
    const windMat = this.windPoints.material as THREE.PointsMaterial;
    windMat.opacity = this.stormActive ? 0.72 : this.stormWarning ? 0.22 : 0.0;
    const dirX = Math.cos(orbital.sunAngleRad) >= 0 ? -1 : 1;
    if (this.stormActive || this.stormWarning) {
      for (let i = 0; i < this.windCount; i++) {
        this.windPositions[i * 3] += dirX * 48 * dt;
        if (Math.abs(this.windPositions[i * 3] - this.roverX) > 36) {
          this.windPositions[i * 3] = this.roverX - dirX * 35;
          this.windPositions[i * 3 + 1] = this.roverY + 1 + Math.random() * 14;
          this.windPositions[i * 3 + 2] = this.roverZ + (Math.random() - 0.5) * 44;
        }
      }
      this.windPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private updateCamera(dt: number): void {
    // Low dramatic 3rd-person chase camera framing rover, terrain, Relay beacon, AND colossal Sun sky!
    const backDist = 9.4;
    const heightOff = 3.5;
    const desiredX = this.roverX + Math.sin(this.roverYaw) * backDist;
    const desiredZ = this.roverZ + Math.cos(this.roverYaw) * backDist;
    const groundAtCam = sampleTerrain3D(desiredX, desiredZ);
    const desiredY = Math.max(this.roverY + heightOff, groundAtCam + 2.2);

    const damp = 1 - Math.exp(-5.5 * dt);
    this.camPos.lerp(_v1.set(desiredX, desiredY, desiredZ), damp);

    const lookX = this.roverX - Math.sin(this.roverYaw) * 12;
    const lookZ = this.roverZ - Math.cos(this.roverYaw) * 12;
    this.camLook.lerp(_v2.set(lookX, this.roverY + 3.2, lookZ), 1 - Math.exp(-7 * dt));

    const shake = this.trauma * this.trauma * 0.45 * (this.settings.screenShake / 100);
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      this.camPos.y + (Math.random() - 0.5) * shake,
      this.camPos.z
    );
    this.camera.lookAt(this.camLook);
  }

  private triggerDefeat(reason: EndReason): void {
    if (this.pendingEnd || this.mode === 'gameover') return;
    this.pendingEnd = reason;
    this.endDelay = 0.55;
    this.trauma = 0.85;
    this.audio.silenceLoops();
    this.audio.playDefeat();
  }

  private finalizeEndRun(reason: EndReason): void {
    this.mode = 'gameover';
    this.endReason = reason;
    this.keys.clear();
    this.audio.silenceLoops();
    if (reason === 'victory') {
      this.score += 600;
      this.audio.playVictory();
    }
    const finalDay = Math.floor(this.elapsedSolarDays);
    const finalScore = Math.round(this.score);
    const isNewBest = finalDay > this.bestDay || finalScore > this.bestScore;
    const saved = saveRecords(finalDay, finalScore);
    this.bestDay = saved.bestDay;
    this.bestScore = saved.bestScore;
    this.syncBodyState();
    this.emitHud();

    const orbital = getOrbitalState(this.elapsedSolarDays);
    this.callbacks.onEndRun({
      reason,
      solarDay: finalDay,
      yearDay: Math.floor(orbital.yearDay) + 1,
      distanceM: Math.round(this.distanceM),
      iceCollected: Math.round(this.iceCollected),
      scarpsCrossed: this.beaconsActivated,
      beaconsActivated: this.beaconsActivated,
      totalBeacons: STORY_BEACONS.length,
      score: finalScore,
      bestDay: this.bestDay,
      bestScore: this.bestScore,
      isNewBest,
    });
  }

  private emitHud(): void {
    const orbital = getOrbitalState(this.elapsedSolarDays);
    const active = getActiveBeacon(this.beaconsActivated);
    const bearing = active
      ? computeRelativeBearing(this.roverX, this.roverZ, this.roverYaw, active.x, active.z)
      : { distance: 0, relativeRad: 0 };

    this.callbacks.onHudUpdate({
      mode: this.mode,
      endReason: this.endReason,
      solarDay: Math.floor(this.elapsedSolarDays),
      yearDay: Math.floor(orbital.yearDay) + 1,
      orbitNumber: orbital.orbitCount + 1,
      targetSolarDays: MERCURY_SOLAR_DAY_DAYS,
      endless: this.endless,
      phaseLabel: orbital.phaseLabel,
      ambientTempC: this.ambientTempC,
      suitTempC: Math.round(this.suitTempC),
      thermalState: this.thermalState,
      hull: Math.ceil(this.hull),
      maxHull: MAX_HULL,
      power: Math.round(this.power),
      ice: Math.round(this.ice),
      maxIce: MAX_ICE,
      shieldCharge: Math.round(this.shieldCharge),
      shieldActive: this.shieldActive,
      inShadow: this.inShadow,
      shadowKind: this.shadowKind,
      stormWarning: this.stormWarning,
      stormActive: this.stormActive,
      solarCharging: this.solarCharging,
      harvestingIce: this.harvestingIce,
      cryoCooldown: this.cryoCooldown,
      distanceM: Math.round(this.distanceM),
      iceCollected: Math.round(this.iceCollected),
      scarpsCrossed: this.beaconsActivated,
      score: Math.round(this.score),
      bestDay: this.bestDay,
      bestScore: this.bestScore,
      muted: this.audio.isMuted(),
      eventBanner: this.eventBanner,
      eventTone: this.eventTone,
      beaconsActivated: this.beaconsActivated,
      totalBeacons: STORY_BEACONS.length,
      objectiveCode: active ? active.code : 'Free Orbit',
      objectiveHint: active ? active.objectiveHint : `All ${STORY_BEACONS.length} relays online — survive Mercury`,
      objectiveDistM: Math.round(bearing.distance),
      objectiveBearingRad: bearing.relativeRad,
      activeTransmission: this.activeTransmission
        ? {
            id: this.activeTransmission.id,
            chapter: this.activeTransmission.chapter,
            speaker: this.activeTransmission.speaker,
            line: this.activeTransmission.line,
          }
        : null,
      missionLogCount: this.missionLog.length,
      roverX: this.roverX,
      roverZ: this.roverZ,
      roverYaw: this.roverYaw,
      worldRadius: WORLD_RADIUS,
      ventAlert: this.ventAlert,
    });
  }
}
