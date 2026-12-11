import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MATERIAL_CATALOG } from '../data/catalog';
import {
  computePointAcousticSample,
  easeAcousticColor,
  getAudienceFloorHeightAtX,
  getListeningHeightAtX,
  getPillarCoords,
  getStageCutX,
  stiAcousticColor,
  turboColor
} from '../engine/acoustics';
import type {
  CameraViewMode,
  DiagnosticItem,
  FreqBand,
  MaterialSelection,
  PlacedSpeaker,
  RoomConfig,
  SpeakerModel
} from '../types/acoustic';

export interface PinnedProbeInfo {
  x: number;
  z: number;
  spl: number;
  sti?: number;
  drRatioDb?: number;
  arrivals: Array<{
    speakerId: string;
    modelName: string;
    distM: number;
    delayMs: number;
    dspDelayMs?: number;
  }>;
  minDelayMs: number;
  maxDelayMs: number;
  delaySpreadMs: number;
}

export type HeatmapStyleMode = 'ease' | 'turbo' | 'absolute' | 'sti';

export interface ImpulseTelemetry {
  active: boolean;
  timeMs: number;
  radiusM: number;
}

export interface ViewportCallbacks {
  onSelectSpeaker?: (id: string | null) => void;
  onMoveSpeaker?: (id: string, x: number, z: number) => void;
  onHoverSPL?: (
    info: { spl: number; sti?: number; drRatioDb?: number; x: number; z: number; clientX: number; clientY: number } | null
  ) => void;
  onDiagnosticProjections?: (coords: Array<{ id: string; x: number; y: number; visible: boolean }>) => void;
  onPinnedProbeChange?: (probe: PinnedProbeInfo | null) => void;
  onImpulseProgress?: (info: ImpulseTelemetry) => void;
}

export interface ViewportSyncState {
  room: RoomConfig;
  materials: MaterialSelection;
  speakers: PlacedSpeaker[];
  catalog: SpeakerModel[];
  selectedSpeakerId: string | null;
  ghostMode: boolean;
  showCones: boolean;
  showFurniture: boolean;
  showContourGrid: boolean;
  heatOpacity: number;
  heatmapVisible?: boolean;
  freq: FreqBand;
  accentColor: string;
  brandName: string;
  splGrid: Float32Array | null;
  stiGrid?: Float32Array | null;
  gridW: number;
  gridH: number;
  diagnostics: DiagnosticItem[];
  waveAnimEnabled?: boolean;
  showRayTracing?: boolean;
  waveSpeed?: number;
  targetSPL?: number;
  heatmapStyle?: HeatmapStyleMode;
  usePrecisionISM?: boolean;
  coherentPhase?: boolean;
}

interface WavefrontItem {
  shell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  arc: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  floorRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  phaseOffset: number;
  maxDist: number;
  hitDist: number;
  hasFloorHit: boolean;
  isImpulseOnly: boolean;
}

interface RayPathEntry {
  points: THREE.Vector3[];
  totalLen: number;
  segLens: number[];
  isReflection: boolean;
  reflectivity: number;
  phaseOffset: number;
}

interface CutawayEntry {
  group: THREE.Group;
  normal: THREE.Vector3;
  isCeiling: boolean;
  materials: THREE.MeshStandardMaterial[];
  visibility: number;
  heightScale: number;
}

interface OverlayFadeItem {
  material: THREE.Material & { opacity: number; transparent: boolean };
  baseOpacity: number;
}

interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  fogDensity: number;
}

interface CameraTransitionState {
  mode: CameraViewMode;
  startMs: number;
  durationMs: number;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startSph: THREE.Spherical;
  endSph: THREE.Spherical;
  deltaTheta: number;
  startFov: number;
  endFov: number;
  startViewScale: number;
  endViewScale: number;
  startFog: number;
  endFog: number;
}

interface ProceduralMatSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughness: number;
  metalness: number;
  bumpScale: number;
}

export class AcousticViewport3D {
  private container: HTMLElement;
  private interactive: boolean;
  private callbacks: ViewportCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;

  private roomGroup = new THREE.Group();
  private speakerGroup = new THREE.Group();
  private heatmapFrameGroup = new THREE.Group();
  private waveAnimGroup = new THREE.Group();
  private rayAnimGroup = new THREE.Group();
  private probeGroup = new THREE.Group();
  private sectionOverlayGroup = new THREE.Group();
  private planOverlayGroup = new THREE.Group();

  private coneMaterials: THREE.ShaderMaterial[] = [];
  private speakerPickables: THREE.Object3D[] = [];
  private pendingClickSpeakerId: string | null = null;
  private roomClipPlanes: THREE.Plane[] = [];
  private wavefrontItems: WavefrontItem[] = [];
  private rayEntries: RayPathEntry[] = [];
  private photonDirectMesh: THREE.InstancedMesh | null = null;
  private photonReflectMesh: THREE.InstancedMesh | null = null;
  private photonDummy = new THREE.Object3D();

  // Interactive 3D Listening Probe visuals
  private hoverProbeObj: THREE.Group | null = null;
  private hoverRingOuter: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null;
  private pinnedProbeCoords: { x: number; z: number } | null = null;
  private pinnedProbeGroup = new THREE.Group();
  private pinnedProbeRings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private pointerDownClient = { x: 0, y: 0 };
  private pendingPointerX = 0;
  private pendingPointerY = 0;
  private pointerDirty = false;
  private lastHoverCellX = Number.NaN;
  private lastHoverCellZ = Number.NaN;
  private lastHoverSample: { totalSPL: number; sti: number; drRatioDb: number } | null = null;

  // Dynamic acoustic propagation clock & impulse burst state
  private animTime = 0;
  private lastFrameMs = 0;
  private impulseActive = false;
  private impulseElapsedSec = 0;
  private lastImpulseEmitMs = 0;
  private lastRayKey = '';
  private lastProbeReadoutKey = '';

  private keyLight: THREE.DirectionalLight;
  private warmFillLeft: THREE.PointLight;
  private warmFillRight: THREE.PointLight;

  private heatmapCanvas: HTMLCanvasElement;
  private heatmapCtx: CanvasRenderingContext2D;
  private heatmapImgData: ImageData;
  private heatmapSplBuf: Float32Array;
  private easeLut: Uint8Array;
  private turboLut: Uint8Array;
  private stiLut: Uint8Array;
  private heatmapTexture: THREE.CanvasTexture;
  private heatmapMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  private wallCutawayList: CutawayEntry[] = [];
  private heightScaledGroups: THREE.Object3D[] = [];
  private sectionFadeItems: OverlayFadeItem[] = [];
  private planFadeItems: OverlayFadeItem[] = [];
  private overlayTextures: THREE.CanvasTexture[] = [];
  private activeViewMode: CameraViewMode = '3d';
  private cameraTransition: CameraTransitionState | null = null;
  private planBlend = 0;
  private sectionBlend = 0;
  private desiredAutoRotate = false;
  private textureCache: Record<string, ProceduralMatSet> = {};
  private grilleTex: THREE.CanvasTexture | null = null;
  private screenTex: THREE.CanvasTexture | null = null;
  private screenTexKey = '';

  private raycaster = new THREE.Raycaster();
  private mouseNDC = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private tmpCutawayOffset = new THREE.Vector3();
  private tmpCutawayDir = new THREE.Vector3();
  private tmpRayPoint = new THREE.Vector3();
  private tmpPhotonHidden = new THREE.Vector3(0, -100, 0);
  private tmpProjVec = new THREE.Vector3();
  private tmpDragHit = new THREE.Vector3();
  private diagCoordsScratch: Array<{ id: string; x: number; y: number; visible: boolean }> = [];

  private isDraggingSpeaker = false;
  private isContextLost = false;
  private isTabHidden = typeof document !== 'undefined' && document.hidden;
  private needsRender = true;
  private lastRenderMs = 0;
  private activeInteractionUntilMs = 0;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private lastCameraDiagSig = '';
  private diagDirty = true;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private backdropGroup = new THREE.Group();
  private animFrameId = 0;
  private disposed = false;

  private currentState: ViewportSyncState | null = null;
  private lastRoomKey = '';
  private lastSpeakerKey = '';
  private lastHeatmapKey = '';

  constructor(container: HTMLElement, options?: { interactive?: boolean; autoRotate?: boolean; callbacks?: ViewportCallbacks }) {
    this.container = container;
    this.interactive = options?.interactive ?? true;
    this.callbacks = options?.callbacks ?? {};

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.viewportWidth = width;
    this.viewportHeight = height;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06090e);
    this.scene.fog = new THREE.FogExp2(0x070b11, 0.011);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 520);
    this.camera.position.set(16, 13, 18);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this.computeSafePixelRatio(width, height));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Scene is static between syncs: render shadow maps on demand instead of every frame
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);

    this.scene.environment = this.createStudioEnvMap();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 160;
    this.controls.target.set(0, 1.4, 0);
    this.desiredAutoRotate = Boolean(options?.autoRotate);
    this.controls.autoRotate = this.desiredAutoRotate;
    this.controls.autoRotateSpeed = 0.7;
    this.controls.addEventListener('start', this.onControlsStart);
    this.controls.addEventListener('change', this.onControlsChange);

    // Architectural Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x181c20, 0.7);
    this.scene.add(hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e4, 1.45);
    this.keyLight.position.set(14, 24, 16);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 70;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.warmFillLeft = new THREE.PointLight(0xffcf8c, 0.65, 32, 0);
    this.warmFillLeft.position.set(-4, 3.6, 0);
    this.scene.add(this.warmFillLeft);

    this.warmFillRight = new THREE.PointLight(0xffcf8c, 0.55, 32, 0);
    this.warmFillRight.position.set(4, 3.6, 0);
    this.scene.add(this.warmFillRight);

    this.initArchitecturalBackdrop();

    this.sectionOverlayGroup.visible = false;
    this.planOverlayGroup.visible = false;
    this.scene.add(
      this.roomGroup,
      this.speakerGroup,
      this.heatmapFrameGroup,
      this.waveAnimGroup,
      this.rayAnimGroup,
      this.probeGroup,
      this.sectionOverlayGroup,
      this.planOverlayGroup
    );
    this.probeGroup.add(this.pinnedProbeGroup);
    this.initHoverProbeMesh();

    // Ultra-High-Res Scientific sRGB Acoustic Heatmap Texture (toneMapped: false prevents ACESFilmic washout)
    this.heatmapCanvas = document.createElement('canvas');
    this.heatmapCanvas.width = 768;
    this.heatmapCanvas.height = 512;
    this.heatmapCtx = this.heatmapCanvas.getContext('2d')!;
    this.heatmapImgData = this.heatmapCtx.createImageData(768, 512);
    this.heatmapSplBuf = new Float32Array(768 * 512);
    this.easeLut = this.buildColorLut(easeAcousticColor);
    this.turboLut = this.buildColorLut(turboColor);
    this.stiLut = this.buildColorLut((t) => stiAcousticColor(0.3 + t * 0.55));
    this.heatmapTexture = new THREE.CanvasTexture(this.heatmapCanvas);
    this.heatmapTexture.colorSpace = THREE.SRGBColorSpace;
    this.heatmapTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.heatmapTexture.magFilter = THREE.LinearFilter;
    this.heatmapTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const heatGeo = new THREE.PlaneGeometry(1, 1, 48, 1);
    const heatMat = new THREE.MeshBasicMaterial({
      map: this.heatmapTexture,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    this.heatmapMesh = new THREE.Mesh(heatGeo, heatMat);
    this.heatmapMesh.rotation.x = -Math.PI / 2;
    this.heatmapMesh.renderOrder = 2;
    this.scene.add(this.heatmapMesh);

    if (this.interactive) {
      this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
      this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
      this.renderer.domElement.addEventListener('pointerleave', this.onPointerLeave);
      window.addEventListener('pointerup', this.onPointerUp);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (!this.isTabHidden) {
      this.animate();
    }
  }

  private createStudioEnvMap(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0b0e12);

    const g1 = new THREE.PlaneGeometry(18, 10);
    const m1 = new THREE.MeshBasicMaterial({ color: 0xffe4bc });
    const topPanel = new THREE.Mesh(g1, m1);
    topPanel.position.set(0, 10, 0);
    topPanel.rotation.x = Math.PI / 2;
    envScene.add(topPanel);

    const g2 = new THREE.PlaneGeometry(12, 5);
    const m2 = new THREE.MeshBasicMaterial({ color: 0xbfe8ff });
    const side1 = new THREE.Mesh(g2, m2);
    side1.position.set(12, 4, 0);
    side1.rotation.y = -Math.PI / 2;
    envScene.add(side1);

    const g3 = new THREE.PlaneGeometry(10, 3);
    const m3 = new THREE.MeshBasicMaterial({ color: 0x00e599 });
    const side2 = new THREE.Mesh(g3, m3);
    side2.position.set(-12, 3, 6);
    side2.rotation.y = Math.PI / 2;
    envScene.add(side2);

    const envRT = pmrem.fromScene(envScene, 0.04);
    this.envRenderTarget = envRT;
    g1.dispose();
    m1.dispose();
    g2.dispose();
    m2.dispose();
    g3.dispose();
    m3.dispose();
    pmrem.dispose();
    return envRT.texture;
  }

  public sync(nextState: ViewportSyncState) {
    this.currentState = nextState;
    this.needsRender = true;
    this.diagDirty = true;

    const roomKey = JSON.stringify({
      r: nextState.room,
      m: nextState.materials,
      f: nextState.showFurniture,
      c: nextState.accentColor,
      b: nextState.brandName
    });
    if (roomKey !== this.lastRoomKey) {
      this.lastRoomKey = roomKey;
      this.buildRoom(nextState);
    }

    const spKey = JSON.stringify({
      s: nextState.speakers,
      cat: nextState.catalog.map((c) => `${c.id}:${c.type}:${c.covH}:${c.covV}`),
      sel: nextState.selectedSpeakerId,
      g: nextState.ghostMode,
      cones: nextState.showCones,
      c: nextState.accentColor,
      r: `${nextState.room.L}-${nextState.room.W}-${nextState.room.He}-${nextState.room.seatingRakeDeg ?? 0}`
    });
    if (spKey !== this.lastSpeakerKey) {
      this.lastSpeakerKey = spKey;
      this.renderSpeakers(nextState);
      this.buildWavefrontRig(nextState);
    }

    const probeReadoutKey = JSON.stringify({
      sp: spKey,
      r: nextState.room,
      m: nextState.materials,
      f: nextState.freq,
      ism: Boolean(nextState.usePrecisionISM),
      coh: Boolean(nextState.coherentPhase),
      pol: nextState.catalog.map((c) =>
        c.polarData ? `${c.id}:${c.polarData.sha256 || c.polarData.fileName}:${c.polarData.angles.length}:${c.polarData.verticalAngles?.length || 0}` : c.id
      )
    });
    if (probeReadoutKey !== this.lastProbeReadoutKey) {
      this.lastProbeReadoutKey = probeReadoutKey;
      if (this.pinnedProbeCoords) {
        this.rebuildPinnedProbeVisuals(nextState);
      }
    }

    const showRays = nextState.showRayTracing ?? false;
    const rayKey = showRays
      ? JSON.stringify({
          s: nextState.speakers.slice(0, 8),
          r: nextState.room,
          m: nextState.materials,
          c: nextState.accentColor,
          show: true
        })
      : 'off';
    if (rayKey !== this.lastRayKey) {
      this.lastRayKey = rayKey;
      this.buildReflectionRays(nextState, showRays);
    }

    const waveOn = nextState.waveAnimEnabled ?? true;
    this.waveAnimGroup.visible = waveOn || this.impulseActive;
    this.rayAnimGroup.visible = showRays;
    this.updateHoverProbeAccent(nextState.accentColor);

    const heatVisible = nextState.heatmapVisible ?? true;
    this.heatmapMesh.visible = heatVisible;
    this.heatmapFrameGroup.visible = heatVisible;
    this.heatmapMesh.material.opacity = nextState.heatOpacity;
    const targetSPL = nextState.targetSPL ?? 86;
    const heatmapStyle = nextState.heatmapStyle ?? 'ease';
    const activeGrid = heatmapStyle === 'sti' ? (nextState.stiGrid ?? nextState.splGrid) : nextState.splGrid;
    const gridFingerprint = activeGrid
      ? `${activeGrid[0]?.toFixed(3)}_${activeGrid[Math.floor(activeGrid.length * 0.37)]?.toFixed(3)}_${activeGrid[Math.floor(activeGrid.length / 2)]?.toFixed(3)}_${activeGrid[activeGrid.length - 1]?.toFixed(3)}`
      : 'none';
    const heatKey = `${nextState.gridW}x${nextState.gridH}-${nextState.showContourGrid}-${targetSPL}-${heatmapStyle}-${nextState.room.L}x${nextState.room.W}-${nextState.room.ambientNoiseDb ?? 42}-${nextState.room.seatingRakeDeg ?? 0}-${Boolean(nextState.coherentPhase)}-${gridFingerprint}`;
    if (heatVisible && activeGrid && heatKey !== this.lastHeatmapKey) {
      this.lastHeatmapKey = heatKey;
      this.drawHeatmap(
        activeGrid,
        nextState.gridW,
        nextState.gridH,
        nextState.showContourGrid,
        targetSPL,
        heatmapStyle,
        nextState.room
      );
    }
  }

  private onControlsStart = () => {
    if (this.cameraTransition) {
      this.cameraTransition = null;
      this.controls.enableDamping = true;
      this.controls.autoRotate = this.desiredAutoRotate;
    }
  };

  private computeCameraPreset(mode: CameraViewMode): CameraPreset {
    const room = this.currentState?.room ?? { L: 18, W: 12, H: 4.5, He: 1.2 };
    const { L, W, H } = room;
    const maxDim = Math.max(L, W);
    const aspect = Math.max(0.65, this.camera.aspect || 1.6);
    // Account for left/right floating HUD drawers on wide desktop screens so the model sits cleanly unobstructed
    const desktopHudClearX = this.container.clientWidth >= 1024 ? 0.43 : 0.78;
    const desktopHudClearY = this.container.clientWidth >= 1024 ? 0.64 : 0.72;

    if (mode === '2d') {
      const fov = 22;
      const halfTan = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
      const badgeMarginX = 2.6;
      const badgeMarginZ = 1.8;
      const distV = (W * 0.5 + badgeMarginZ) / (desktopHudClearY * halfTan);
      const distH = (L * 0.5 + badgeMarginX) / (desktopHudClearX * aspect * halfTan);
      const dist = Math.max(distV, distH, maxDim * 2.5);
      // Slight +Z epsilon preserves North=-Z, Stage=-X orientation without gimbal flip
      return {
        position: new THREE.Vector3(0, dist, Math.max(0.02, dist * 0.0012)),
        target: new THREE.Vector3(0, 0, 0),
        fov,
        fogDensity: 0.0014
      };
    }

    if (mode === 'section') {
      const fov = 28;
      const halfTan = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
      const badgeMarginX = 3.2;
      const distH = (L * 0.5 + badgeMarginX) / (desktopHudClearX * aspect * halfTan);
      const distV = (H * 0.5 + 1.0) / (0.44 * halfTan);
      const dist = Math.max(distH, distV, maxDim * 1.75);
      const targetY = H * 0.46;
      const camY = Math.min(H - 0.35, Math.max(H * 0.52, targetY + 0.18));
      return {
        position: new THREE.Vector3(0, camY, dist),
        target: new THREE.Vector3(0, targetY, 0),
        fov,
        fogDensity: 0.0022
      };
    }

    return {
      position: new THREE.Vector3(maxDim * 0.9, maxDim * 0.72, maxDim * 0.98),
      target: new THREE.Vector3(0, Math.min(H * 0.32, 1.35), 0),
      fov: 42,
      fogDensity: 0.011
    };
  }

  /** Exact C-infinity cubic-bezier(0.35, 0.0, 0.15, 1.0): zero-kink smooth start, velvety deceleration. */
  private easeFluid(t: number): number {
    const x = Math.max(0, Math.min(1, t));
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const p1x = 0.35;
    const p1y = 0.0;
    const p2x = 0.15;
    const p2y = 1.0;
    // Solve B_x(u) = x via Newton-Raphson (5 iterations gives < 1e-7 accuracy)
    let u = x;
    for (let i = 0; i < 6; i++) {
      const inv = 1 - u;
      const bx = 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u;
      const dbx = 3 * inv * inv * p1x + 6 * inv * u * (p2x - p1x) + 3 * u * u * (1 - p2x);
      if (Math.abs(dbx) < 1e-6) break;
      u = Math.max(0, Math.min(1, u - (bx - x) / dbx));
    }
    const inv = 1 - u;
    return 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u;
  }

  public setCameraView(mode: CameraViewMode, options?: { instant?: boolean }) {
    if (!this.currentState) return;
    this.activeViewMode = mode;

    const { L, W } = this.currentState.room;
    const maxDim = Math.max(L, W);
    this.controls.maxDistance = Math.max(120, maxDim * 5.2);

    const preset = this.computeCameraPreset(mode);
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (options?.instant) {
      this.cameraTransition = null;
      this.camera.position.copy(preset.position);
      this.controls.target.copy(preset.target);
      this.camera.fov = preset.fov;
      this.camera.updateProjectionMatrix();
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = preset.fogDensity;
      }
      this.planBlend = mode === '2d' ? 1 : 0;
      this.sectionBlend = mode === 'section' ? 1 : 0;
      this.controls.enableDamping = true;
      this.controls.autoRotate = this.desiredAutoRotate;
      this.controls.update();
      this.updateSmartCutaway(0, true);
      this.needsRender = true;
      this.diagDirty = true;
      return;
    }

    // Flush any residual OrbitControls damping inertia before capturing the live start pose
    this.controls.enableDamping = false;
    this.controls.autoRotate = false;
    this.controls.update();

    const startTarget = this.controls.target.clone();
    const startOffset = this.camera.position.clone().sub(startTarget);
    if (startOffset.lengthSq() < 1e-6) startOffset.set(0, 10, 10);
    const endOffset = preset.position.clone().sub(preset.target);

    const startSph = new THREE.Spherical().setFromVector3(startOffset);
    const endSph = new THREE.Spherical().setFromVector3(endOffset);
    // Avoid exact pole degeneracy so azimuth stays continuous
    startSph.phi = Math.max(0.001, Math.min(Math.PI * 0.495, startSph.phi));
    endSph.phi = Math.max(0.001, Math.min(Math.PI * 0.495, endSph.phi));

    // When departing from nearly top-down 2D, inherit destination azimuth to avoid unnecessary horizontal spin
    if (startSph.phi < 0.04 && endSph.phi > 0.1) {
      startSph.theta = endSph.theta;
    }

    let deltaTheta = endSph.theta - startSph.theta;
    while (deltaTheta > Math.PI) deltaTheta -= Math.PI * 2;
    while (deltaTheta < -Math.PI) deltaTheta += Math.PI * 2;

    const angularTravel = Math.hypot(deltaTheta, endSph.phi - startSph.phi);
    const fovTravel = Math.abs(preset.fov - this.camera.fov) / 25;
    const baseDuration = 660 + Math.min(240, (angularTravel * 115 + fovTravel * 90));
    const durationMs = reducedMotion ? 160 : Math.round(baseDuration);

    const startFov = this.camera.fov;
    const startTan = Math.tan(THREE.MathUtils.degToRad(startFov * 0.5));
    const endTan = Math.tan(THREE.MathUtils.degToRad(preset.fov * 0.5));
    const currentFog = this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog.density : 0.011;

    this.cameraTransition = {
      mode,
      startMs: performance.now(),
      durationMs,
      startTarget,
      endTarget: preset.target.clone(),
      startSph,
      endSph,
      deltaTheta,
      startFov,
      endFov: preset.fov,
      startViewScale: startSph.radius * startTan,
      endViewScale: endSph.radius * endTan,
      startFog: currentFog,
      endFog: preset.fogDensity
    };
  }

  private stepCameraTransition(nowMs: number) {
    const tr = this.cameraTransition;
    if (!tr) return;

    const rawT = Math.min(1, Math.max(0, (nowMs - tr.startMs) / Math.max(1, tr.durationMs)));
    const e = this.easeFluid(rawT);

    // Constant-visual-framing dolly-zoom radius interpolation paired with smooth FOV morph
    const fov = THREE.MathUtils.lerp(tr.startFov, tr.endFov, e);
    const viewScale = THREE.MathUtils.lerp(tr.startViewScale, tr.endViewScale, e);
    const radius = viewScale / Math.max(0.05, Math.tan(THREE.MathUtils.degToRad(fov * 0.5)));
    const phi = THREE.MathUtils.lerp(tr.startSph.phi, tr.endSph.phi, e);
    const theta = tr.startSph.theta + tr.deltaTheta * e;

    this.controls.target.lerpVectors(tr.startTarget, tr.endTarget, e);
    const offset = new THREE.Vector3().setFromSphericalCoords(radius, phi, theta);
    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.lookAt(this.controls.target);

    if (Math.abs(this.camera.fov - fov) > 0.005) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = THREE.MathUtils.lerp(tr.startFog, tr.endFog, e);
    }

    if (rawT >= 1) {
      this.camera.fov = tr.endFov;
      this.camera.updateProjectionMatrix();
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = tr.endFog;
      }
      this.cameraTransition = null;
      this.controls.enableDamping = true;
      this.controls.autoRotate = this.desiredAutoRotate;
      this.controls.update();
    }
  }

  public setAutoRotate(enabled: boolean) {
    this.desiredAutoRotate = enabled;
    if (!this.cameraTransition) {
      this.controls.autoRotate = enabled;
    }
  }

  /** Fires a synchronized multi-speaker 0 ms -> 65 ms physical acoustic test impulse across the hall. */
  public triggerImpulseBurst() {
    this.impulseActive = true;
    this.needsRender = true;
    this.impulseElapsedSec = 0;
    this.waveAnimGroup.visible = true;
    this.callbacks.onImpulseProgress?.({ active: true, timeMs: 0, radiusM: 0 });
  }

  /** Drops the 3D listening beacon programmatically (e.g. consumer Sweet Spot finder). */
  public pinProbeAt(x: number, z: number) {
    this.pinnedProbeCoords = { x, z };
    this.needsRender = true;
    if (this.currentState) {
      this.rebuildPinnedProbeVisuals(this.currentState);
    }
  }

  /** Removes the pinned 3D listening probe and its arrival-time laser beams. */
  public clearPinnedProbe() {
    this.pinnedProbeCoords = null;
    this.disposeGroupChildren(this.pinnedProbeGroup);
    this.pinnedProbeRings = [];
    this.callbacks.onPinnedProbeChange?.(null);
  }

  /**
   * Seamlessly captures both a 3D perspective render and a 2D plan-view heatmap render
   * without disturbing the user's current camera angle.
   */
  public captureSnapshots(): { perspective: string; plan2d: string } {
    const savedPos = this.camera.position.clone();
    const savedTarget = this.controls.target.clone();
    const savedFov = this.camera.fov;
    const savedFog = this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog.density : 0.011;
    const savedAuto = this.controls.autoRotate;
    const savedDamping = this.controls.enableDamping;
    const savedTransition = this.cameraTransition;
    const savedViewMode = this.activeViewMode;
    const savedPlanBlend = this.planBlend;
    const savedSectionBlend = this.sectionBlend;
    const savedWaveVis = this.waveAnimGroup.visible;
    const savedRayVis = this.rayAnimGroup.visible;
    const savedProbeVis = this.probeGroup.visible;
    const savedSectionVis = this.sectionOverlayGroup.visible;
    const savedPlanVis = this.planOverlayGroup.visible;
    const savedCutaways = this.wallCutawayList.map((c) => ({
      visibility: c.visibility,
      heightScale: c.heightScale
    }));

    this.cameraTransition = null;
    this.controls.autoRotate = false;
    this.controls.enableDamping = false;
    this.waveAnimGroup.visible = false;
    this.rayAnimGroup.visible = false;
    this.probeGroup.visible = false;
    this.sectionOverlayGroup.visible = false;
    this.planOverlayGroup.visible = false;

    const room = this.currentState?.room ?? { L: 18, W: 12, H: 4.5, He: 1.2 };
    const maxDim = Math.max(room.L, room.W);

    // 1. 3D Perspective shot
    this.activeViewMode = '3d';
    this.planBlend = 0;
    this.sectionBlend = 0;
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = 0.011;
    this.camera.position.set(maxDim * 0.88, maxDim * 0.72, maxDim * 0.96);
    this.controls.target.set(0, 1.1, 0);
    this.controls.update();
    this.updateSmartCutaway(0, true);
    this.sectionOverlayGroup.visible = false;
    this.planOverlayGroup.visible = false;
    this.renderer.render(this.scene, this.camera);
    const perspective = this.renderer.domElement.toDataURL('image/png');

    // 2. 2D Plan-view shot
    this.activeViewMode = '2d';
    this.planBlend = 1;
    this.sectionBlend = 0;
    this.camera.fov = 26;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = 0.0018;
    this.camera.position.set(0, maxDim * 2.25, 0.02);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    this.updateSmartCutaway(0, true);
    this.sectionOverlayGroup.visible = false;
    this.planOverlayGroup.visible = false;
    this.renderer.render(this.scene, this.camera);
    const plan2d = this.renderer.domElement.toDataURL('image/png');

    // Restore exact camera, transition, overlay, and cutaway states
    this.activeViewMode = savedViewMode;
    this.planBlend = savedPlanBlend;
    this.sectionBlend = savedSectionBlend;
    this.cameraTransition = savedTransition;
    this.waveAnimGroup.visible = savedWaveVis;
    this.rayAnimGroup.visible = savedRayVis;
    this.probeGroup.visible = savedProbeVis;
    this.sectionOverlayGroup.visible = savedSectionVis;
    this.planOverlayGroup.visible = savedPlanVis;
    this.camera.fov = savedFov;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = savedFog;
    this.camera.position.copy(savedPos);
    this.controls.target.copy(savedTarget);
    this.controls.autoRotate = savedAuto;
    this.controls.enableDamping = savedDamping;
    this.wallCutawayList.forEach((c, idx) => {
      if (savedCutaways[idx]) {
        c.visibility = savedCutaways[idx].visibility;
        c.heightScale = savedCutaways[idx].heightScale;
      }
    });
    this.controls.update();
    this.applyCutawayVisuals();
    this.renderer.render(this.scene, this.camera);

    return { perspective, plan2d };
  }

  private computeSafePixelRatio(width: number, height: number): number {
    const rawDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const maxPixels = 3_200_000;
    const area = Math.max(1, width * height);
    if (area * rawDpr * rawDpr <= maxPixels) return rawDpr;
    return Math.max(1, Math.sqrt(maxPixels / area));
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.computeSafePixelRatio(width, height));
    this.renderer.setSize(width, height);
    this.needsRender = true;
    this.diagDirty = true;
  }

  private getProceduralMaterialSet(category: 'wall' | 'floor' | 'ceiling', matId: string): ProceduralMatSet {
    const key = `${category}_${matId}`;
    if (this.textureCache[key]) return this.textureCache[key];

    const size = 512;
    const cAlbedo = document.createElement('canvas');
    cAlbedo.width = size;
    cAlbedo.height = size;
    const ctxA = cAlbedo.getContext('2d')!;

    const cBump = document.createElement('canvas');
    cBump.width = size;
    cBump.height = size;
    const ctxB = cBump.getContext('2d')!;

    let roughness = 0.8;
    let metalness = 0.05;
    let bumpScale = 0.03;

    if (category === 'wall') {
      if (matId === 'wood_perf') {
        ctxA.fillStyle = '#181310';
        ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#111111';
        ctxB.fillRect(0, 0, size, size);
        const slats = 16;
        const sw = size / slats;
        for (let i = 0; i < slats; i++) {
          const x = i * sw;
          const shade = 128 + ((i * 19) % 24) - 12;
          ctxA.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.68)}, ${Math.round(shade * 0.44)})`;
          ctxA.fillRect(x + 3, 0, sw - 6, size);
          ctxA.fillStyle = 'rgba(30,15,5,0.12)';
          for (let g = 0; g < 4; g++) {
            ctxA.fillRect(x + 5 + g * 5, 0, 1.5, size);
          }
          ctxB.fillStyle = '#e5e5e5';
          ctxB.fillRect(x + 3, 0, sw - 6, size);
        }
        roughness = 0.62;
        bumpScale = 0.06;
      } else if (matId === 'fabric') {
        ctxA.fillStyle = '#252a30';
        ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#808080';
        ctxB.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 4) {
          ctxA.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
          ctxA.fillRect(0, y, size, 2);
        }
        ctxA.strokeStyle = '#111418';
        ctxA.lineWidth = 4;
        ctxA.strokeRect(2, 2, size - 4, size - 4);
        ctxA.beginPath();
        ctxA.moveTo(size / 2, 0);
        ctxA.lineTo(size / 2, size);
        ctxA.stroke();
        ctxB.strokeStyle = '#181818';
        ctxB.lineWidth = 5;
        ctxB.strokeRect(2, 2, size - 4, size - 4);
        roughness = 0.92;
        bumpScale = 0.035;
      } else if (matId === 'glass') {
        ctxA.fillStyle = '#141e24';
        ctxA.fillRect(0, 0, size, size);
        ctxA.strokeStyle = '#333b42';
        ctxA.lineWidth = 10;
        ctxA.strokeRect(5, 5, size - 10, size - 10);
        ctxB.fillStyle = '#ffffff';
        ctxB.fillRect(0, 0, size, size);
        roughness = 0.14;
        metalness = 0.35;
        bumpScale = 0.01;
      } else {
        ctxA.fillStyle = '#2d3136';
        ctxA.fillRect(0, 0, size, size);
        for (let i = 0; i < 600; i++) {
          const rx = (i * 73) % size;
          const ry = (i * 137) % size;
          ctxA.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
          ctxA.fillRect(rx, ry, 18, 12);
        }
        ctxA.strokeStyle = 'rgba(0,0,0,0.35)';
        ctxA.lineWidth = 2;
        ctxA.strokeRect(1, 1, size - 2, size - 2);
        ctxB.fillStyle = '#888888';
        ctxB.fillRect(0, 0, size, size);
        roughness = 0.85;
        bumpScale = 0.02;
      }
    } else if (category === 'floor') {
      if (matId === 'carpet') {
        ctxA.fillStyle = '#1c2026';
        ctxA.fillRect(0, 0, size, size);
        ctxB.fillStyle = '#777777';
        ctxB.fillRect(0, 0, size, size);
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 4; j++) {
            const tx = i * 128;
            const ty = j * 128;
            ctxA.fillStyle = (i + j) % 2 === 0 ? '#1d2228' : '#181c22';
            ctxA.fillRect(tx + 1, ty + 1, 126, 126);
            ctxA.fillStyle = 'rgba(255,255,255,0.025)';
            for (let k = 0; k < 126; k += 6) {
              if ((i + j) % 2 === 0) ctxA.fillRect(tx + k, ty + 1, 2, 126);
              else ctxA.fillRect(tx + 1, ty + k, 126, 2);
            }
          }
        }
        roughness = 0.94;
        bumpScale = 0.025;
      } else if (matId === 'wood') {
        ctxA.fillStyle = '#3d2c1e';
        ctxA.fillRect(0, 0, size, size);
        const planks = 8;
        const ph = size / planks;
        for (let i = 0; i < planks; i++) {
          const shade = 78 + ((i * 23) % 20);
          ctxA.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.72)}, ${Math.round(shade * 0.48)})`;
          ctxA.fillRect(0, i * ph + 2, size, ph - 3);
          ctxA.fillStyle = 'rgba(0,0,0,0.28)';
          ctxA.fillRect((i * 173) % size, i * ph, 2, ph);
        }
        ctxB.fillStyle = '#a0a0a0';
        ctxB.fillRect(0, 0, size, size);
        roughness = 0.48;
        bumpScale = 0.025;
      } else {
        ctxA.fillStyle = '#25292e';
        ctxA.fillRect(0, 0, size, size);
        ctxA.strokeStyle = 'rgba(0,0,0,0.32)';
        ctxA.lineWidth = 3;
        ctxA.strokeRect(2, 2, size / 2 - 2, size / 2 - 2);
        ctxA.strokeRect(size / 2, size / 2, size / 2 - 2, size / 2 - 2);
        ctxB.fillStyle = '#999999';
        ctxB.fillRect(0, 0, size, size);
        roughness = 0.28;
        metalness = 0.12;
        bumpScale = 0.015;
      }
    } else {
      ctxA.fillStyle = matId === 'wood_perf' ? '#3b2b1e' : '#181c20';
      ctxA.fillRect(0, 0, size, size);
      ctxA.strokeStyle = '#0c0e11';
      ctxA.lineWidth = 6;
      for (let i = 0; i <= 4; i++) {
        const p = i * 128;
        ctxA.beginPath();
        ctxA.moveTo(p, 0);
        ctxA.lineTo(p, size);
        ctxA.stroke();
        ctxA.beginPath();
        ctxA.moveTo(0, p);
        ctxA.lineTo(size, p);
        ctxA.stroke();
      }
      ctxB.fillStyle = '#888888';
      ctxB.fillRect(0, 0, size, size);
      roughness = 0.82;
      bumpScale = 0.02;
    }

    const map = new THREE.CanvasTexture(cAlbedo);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;

    const bumpMap = new THREE.CanvasTexture(cBump);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

    const result = { map, bumpMap, roughness, metalness, bumpScale };
    this.textureCache[key] = result;
    return result;
  }

  private getPerforatedGrilleTexture(): THREE.CanvasTexture {
    if (this.grilleTex) return this.grilleTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#202428';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#070809';
    for (let y = 4; y < 128; y += 8) {
      for (let x = 4; x < 128; x += 8) {
        ctx.beginPath();
        ctx.arc(x + ((y / 8) % 2 ? 4 : 0), y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.grilleTex = tex;
    return tex;
  }

  private getStageScreenTexture(brandName: string, accentColor: string): THREE.CanvasTexture {
    const key = `${brandName}_${accentColor}`;
    if (this.screenTex && this.screenTexKey === key) return this.screenTex;
    if (this.screenTex) this.screenTex.dispose();

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#050708';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = `${accentColor}1c`;
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let x = 24; x < 488; x += 3) {
      const t = (x - 256) / 140;
      const env = Math.exp(-t * t * 1.4);
      const y = 136 + Math.sin(x * 0.08) * 48 * env + Math.cos(x * 0.19) * 16 * env;
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`${brandName.toUpperCase()} 3D ACOUSTIC PROPOSAL · LIVE`, 28, 36);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex = tex;
    this.screenTexKey = key;
    return tex;
  }

  private createVolumetricConeMaterial(accentHex: string, isGhost: boolean, isSelected: boolean): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(accentHex) },
        uOpacity: { value: isGhost ? 0.24 : isSelected ? 0.28 : 0.13 },
        uTime: { value: this.animTime },
        uWaveActive: { value: this.currentState?.waveAnimEnabled === false ? 0.0 : 1.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        uniform float uWaveActive;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float fresnel = pow(abs(dot(vNormalView, vViewDir)), 0.75);
          float distFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          float distNorm = 1.0 - vUv.y;
          float wavePulse = 0.5 + 0.5 * sin(distNorm * 24.0 - uTime * 6.5);
          float crest = pow(wavePulse, 3.0);
          float modAlpha = mix(1.0, 0.65 + crest * 0.95, uWaveActive);
          float alpha = uOpacity * fresnel * distFade * modAlpha;
          vec3 col = mix(uColor, vec3(1.0), crest * 0.25 * uWaveActive);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    this.coneMaterials.push(mat);
    return mat;
  }

  private disposeGroupChildren(grp: THREE.Group) {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    while (grp.children.length > 0) {
      const obj = grp.children.pop()!;
      obj.traverse((child) => {
        if (child instanceof THREE.InstancedMesh) {
          child.dispose();
        }
        const geo = (child as THREE.Mesh).geometry;
        if (geo) geometries.add(geo);
        const mat = (child as THREE.Mesh).material;
        if (mat) {
          if (Array.isArray(mat)) {
            mat.forEach((m) => materials.add(m));
          } else {
            materials.add(mat);
          }
        }
      });
    }
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  private disposeOverlayTextures() {
    while (this.overlayTextures.length > 0) {
      this.overlayTextures.pop()?.dispose();
    }
  }

  private createArchitecturalBadgePlane(
    label: string,
    accentColor: string,
    widthM: number,
    heightM: number,
    align: 'left' | 'center' = 'center'
  ): { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; mat: THREE.MeshBasicMaterial } {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(7, 10, 14, 0.86)';
    ctx.beginPath();
    ctx.roundRect(6, 8, canvas.width - 12, canvas.height - 16, 12);
    ctx.fill();

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#F9FAFB';
    ctx.font = 'bold 24px "JetBrains Mono", ui-monospace, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    if (align === 'left') {
      ctx.textAlign = 'left';
      ctx.fillText(label, 22, canvas.height / 2 + 1);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.overlayTextures.push(tex);

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), mat);
    mesh.renderOrder = 7;
    return { mesh, mat };
  }

  private buildArchitecturalOverlays(st: ViewportSyncState) {
    this.disposeGroupChildren(this.sectionOverlayGroup);
    this.disposeGroupChildren(this.planOverlayGroup);
    this.disposeOverlayTextures();
    this.sectionFadeItems = [];
    this.planFadeItems = [];

    const { L, W, H, He } = st.room;
    const accentCol = new THREE.Color(st.accentColor);
    const halfL = L / 2;
    const halfW = W / 2;

    // 1. Longitudinal Section-Cut Overlay (front cut plane at z = +W/2 + 0.06)
    const cutZ = halfW + 0.08;
    const framePts = [
      new THREE.Vector3(-halfL, 0, cutZ),
      new THREE.Vector3(halfL, 0, cutZ),
      new THREE.Vector3(halfL, 0, cutZ),
      new THREE.Vector3(halfL, H, cutZ),
      new THREE.Vector3(halfL, H, cutZ),
      new THREE.Vector3(-halfL, H, cutZ),
      new THREE.Vector3(-halfL, H, cutZ),
      new THREE.Vector3(-halfL, 0, cutZ)
    ];
    // Corner architectural brackets
    const bLen = Math.min(0.65, Math.min(L, H) * 0.14);
    const corners: Array<[number, number, number, number]> = [
      [-halfL, 0, 1, 1],
      [halfL, 0, -1, 1],
      [halfL, H, -1, -1],
      [-halfL, H, 1, -1]
    ];
    corners.forEach(([cx, cy, sx, sy]) => {
      framePts.push(
        new THREE.Vector3(cx - sx * 0.18, cy, cutZ),
        new THREE.Vector3(cx + sx * bLen, cy, cutZ),
        new THREE.Vector3(cx, cy - sy * 0.18, cutZ),
        new THREE.Vector3(cx, cy + sy * bLen, cutZ)
      );
    });
    const secBorderMat = new THREE.LineBasicMaterial({
      color: accentCol,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const secBorder = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(framePts), secBorderMat);
    secBorder.renderOrder = 6;
    this.sectionOverlayGroup.add(secBorder);
    this.sectionFadeItems.push({ material: secBorderMat, baseOpacity: 0.72 });

    // Subtle 1m horizontal & 2m vertical elevation scale ticks on the section cut plane
    const gridPts: THREE.Vector3[] = [];
    for (let y = 1; y < H - 0.15; y += 1) {
      gridPts.push(new THREE.Vector3(-halfL, y, cutZ), new THREE.Vector3(halfL, y, cutZ));
    }
    const stepX = L > 18 ? 3 : 2;
    for (let x = -halfL + stepX; x < halfL - 0.2; x += stepX) {
      gridPts.push(new THREE.Vector3(x, 0, cutZ), new THREE.Vector3(x, 0.24, cutZ));
      gridPts.push(new THREE.Vector3(x, H - 0.24, cutZ), new THREE.Vector3(x, H, cutZ));
    }
    if (gridPts.length > 0) {
      const secGridMat = new THREE.LineBasicMaterial({
        color: 0xd1d5db,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const secGrid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gridPts), secGridMat);
      secGrid.renderOrder = 5;
      this.sectionOverlayGroup.add(secGrid);
      this.sectionFadeItems.push({ material: secGridMat, baseOpacity: 0.16 });
    }

    // Highlighted Listening Plane Datum Line (follows seating rake profile) across the section cut
    const stageCutX = getStageCutX(st.room);
    const rearListenY = getListeningHeightAtX(st.room, halfL);
    const datumPts =
      (st.room.seatingRakeDeg ?? 0) > 0.05
        ? [
            new THREE.Vector3(-halfL - 0.35, He, cutZ + 0.01),
            new THREE.Vector3(stageCutX, He, cutZ + 0.01),
            new THREE.Vector3(stageCutX, He, cutZ + 0.01),
            new THREE.Vector3(halfL + 0.35, rearListenY, cutZ + 0.01)
          ]
        : [
            new THREE.Vector3(-halfL - 0.35, He, cutZ + 0.01),
            new THREE.Vector3(halfL + 0.35, He, cutZ + 0.01)
          ];
    const datumMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const datumLine = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(datumPts), datumMat);
    datumLine.renderOrder = 6;
    this.sectionOverlayGroup.add(datumLine);
    this.sectionFadeItems.push({ material: datumMat, baseOpacity: 0.85 });

    // Elevation Callout Badges on the right margin of the section cut
    const badgeScale = Math.max(0.85, Math.min(1.5, Math.max(L, W) / 16));
    const badgeW = 2.5 * badgeScale;
    const badgeH = 0.62 * badgeScale;
    const badgeX = halfL + badgeW * 0.5 + 0.45;
    const elevSpecs: Array<{ label: string; y: number; color: string }> = [
      { label: `H ${H.toFixed(1)}m 顶棚`, y: H, color: st.accentColor },
      { label: `He ${He.toFixed(1)}m 听音面`, y: He, color: '#38bdf8' },
      { label: '0.0m 地面', y: 0.12, color: '#9ca3af' }
    ];
    elevSpecs.forEach((spec) => {
      const { mesh, mat } = this.createArchitecturalBadgePlane(spec.label, spec.color, badgeW, badgeH, 'left');
      mesh.position.set(badgeX, spec.y, cutZ + 0.02);
      this.sectionOverlayGroup.add(mesh);
      this.sectionFadeItems.push({ material: mat, baseOpacity: 0.94 });
    });

    // 2. 2D Floorplan Architectural Dimension Overlay (lying flat at y = He + 0.06)
    const planY = He + 0.06;
    const pad = Math.max(0.85, Math.min(1.5, Math.max(L, W) * 0.07));
    const dimPts = [
      // Top length dimension rail (along -Z)
      new THREE.Vector3(-halfL, planY, -halfW - pad),
      new THREE.Vector3(halfL, planY, -halfW - pad),
      new THREE.Vector3(-halfL, planY, -halfW - pad + 0.3),
      new THREE.Vector3(-halfL, planY, -halfW - pad - 0.3),
      new THREE.Vector3(halfL, planY, -halfW - pad + 0.3),
      new THREE.Vector3(halfL, planY, -halfW - pad - 0.3),
      // Right width dimension rail (along +X)
      new THREE.Vector3(halfL + pad, planY, -halfW),
      new THREE.Vector3(halfL + pad, planY, halfW),
      new THREE.Vector3(halfL + pad - 0.3, planY, -halfW),
      new THREE.Vector3(halfL + pad + 0.3, planY, -halfW),
      new THREE.Vector3(halfL + pad - 0.3, planY, halfW),
      new THREE.Vector3(halfL + pad + 0.3, planY, halfW)
    ];
    const planLineMat = new THREE.LineBasicMaterial({
      color: accentCol,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const planLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(dimPts), planLineMat);
    planLines.renderOrder = 6;
    this.planOverlayGroup.add(planLines);
    this.planFadeItems.push({ material: planLineMat, baseOpacity: 0.65 });

    const lenBadge = this.createArchitecturalBadgePlane(`L ${L.toFixed(1)}m`, st.accentColor, 2.1 * badgeScale, 0.56 * badgeScale);
    lenBadge.mesh.rotation.x = -Math.PI / 2;
    lenBadge.mesh.position.set(0, planY + 0.02, -halfW - pad - 0.55 * badgeScale);
    this.planOverlayGroup.add(lenBadge.mesh);
    this.planFadeItems.push({ material: lenBadge.mat, baseOpacity: 0.92 });

    const widBadge = this.createArchitecturalBadgePlane(`W ${W.toFixed(1)}m`, st.accentColor, 2.1 * badgeScale, 0.56 * badgeScale);
    widBadge.mesh.rotation.x = -Math.PI / 2;
    widBadge.mesh.position.set(halfL + pad + 1.2 * badgeScale, planY + 0.02, 0);
    this.planOverlayGroup.add(widBadge.mesh);
    this.planFadeItems.push({ material: widBadge.mat, baseOpacity: 0.92 });
  }

  private buildRoom(st: ViewportSyncState) {
    this.disposeGroupChildren(this.roomGroup);
    this.disposeGroupChildren(this.heatmapFrameGroup);
    this.wallCutawayList = [];
    this.heightScaledGroups = [];

    const { L, W, H, He, ceilingType, pillars } = st.room;
    const accentColorObj = new THREE.Color(st.accentColor);
    const wallT = 0.22;

    const maxSpan = Math.max(L, W) * 0.75 + 4;
    this.keyLight.shadow.camera.left = -maxSpan;
    this.keyLight.shadow.camera.right = maxSpan;
    this.keyLight.shadow.camera.top = maxSpan;
    this.keyLight.shadow.camera.bottom = -maxSpan;
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.warmFillLeft.position.set(-L * 0.26, H - 0.5, 0);
    this.warmFillRight.position.set(L * 0.26, H - 0.5, 0);

    const floorSet = this.getProceduralMaterialSet('floor', st.materials.floor);
    floorSet.map.repeat.set(L / 4, W / 4);
    floorSet.bumpMap.repeat.set(L / 4, W / 4);

    const wallSet = this.getProceduralMaterialSet('wall', st.materials.wall);
    wallSet.map.repeat.set(L / 3.5, H / 3.5);
    wallSet.bumpMap.repeat.set(L / 3.5, H / 3.5);

    const ceilSet = this.getProceduralMaterialSet('ceiling', st.materials.ceiling);
    ceilSet.map.repeat.set(L / 4, W / 4);

    const floorMat = new THREE.MeshStandardMaterial({
      map: floorSet.map,
      bumpMap: floorSet.bumpMap,
      bumpScale: floorSet.bumpScale,
      roughness: floorSet.roughness,
      metalness: floorSet.metalness
    });
    const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(L + wallT * 2, 0.24, W + wallT * 2), floorMat);
    floorSlab.position.y = -0.12;
    floorSlab.receiveShadow = true;
    this.roomGroup.add(floorSlab);

    const gridHelper = new THREE.GridHelper(Math.max(L, W) * 1.6, 32, 0x16241d, 0x0c1012);
    gridHelper.position.y = -0.25;
    this.roomGroup.add(gridHelper);

    const baseWallMat = new THREE.MeshStandardMaterial({
      map: wallSet.map,
      bumpMap: wallSet.bumpMap,
      bumpScale: wallSet.bumpScale,
      roughness: wallSet.roughness,
      metalness: wallSet.metalness
    });
    const baseBaseboardMat = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.4, metalness: 0.45 });
    const stageStepLedMat = new THREE.MeshStandardMaterial({
      color: 0xffdfad,
      emissive: 0xffcf8c,
      emissiveIntensity: 1.4,
      roughness: 0.2
    });

    const addCutawayWall = (w: number, h: number, d: number, x: number, y: number, z: number, outwardNormal: THREE.Vector3) => {
      const grp = new THREE.Group();
      const wMat = baseWallMat.clone();
      const bbMat = baseBaseboardMat.clone();
      const ledMat = stageStepLedMat.clone();

      const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wMat);
      wallMesh.position.set(x, y, z);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      grp.add(wallMesh);

      const bbH = 0.14;
      const isXWall = Math.abs(outwardNormal.x) > 0.5;
      const bb = new THREE.Mesh(new THREE.BoxGeometry(isXWall ? 0.04 : w, bbH, isXWall ? d : 0.04), bbMat);
      bb.position.set(x - outwardNormal.x * (w / 2 + 0.015), bbH / 2, z - outwardNormal.z * (d / 2 + 0.015));
      grp.add(bb);

      const led = new THREE.Mesh(new THREE.BoxGeometry(isXWall ? 0.05 : w - 0.3, 0.04, isXWall ? d - 0.3 : 0.05), ledMat);
      led.position.set(x - outwardNormal.x * (w / 2 + 0.03), H - 0.08, z - outwardNormal.z * (d / 2 + 0.03));
      grp.add(led);

      this.roomGroup.add(grp);
      this.wallCutawayList.push({
        group: grp,
        normal: outwardNormal,
        isCeiling: false,
        materials: [wMat, bbMat, ledMat],
        visibility: 1,
        heightScale: 1
      });
    };

    addCutawayWall(wallT, H, W + wallT * 2, -L / 2 - wallT / 2, H / 2, 0, new THREE.Vector3(-1, 0, 0));
    addCutawayWall(wallT, H, W + wallT * 2, L / 2 + wallT / 2, H / 2, 0, new THREE.Vector3(1, 0, 0));
    addCutawayWall(L, H, wallT, 0, H / 2, -W / 2 - wallT / 2, new THREE.Vector3(0, 0, -1));
    addCutawayWall(L, H, wallT, 0, H / 2, W / 2 + wallT / 2, new THREE.Vector3(0, 0, 1));
    baseWallMat.dispose();
    baseBaseboardMat.dispose();

    const ceilGroup = new THREE.Group();
    const ceilMats: THREE.MeshStandardMaterial[] = [];
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilSet.map, roughness: ceilSet.roughness, metalness: 0.1 });
    ceilMats.push(ceilMat);
    const ceilSlab = new THREE.Mesh(new THREE.BoxGeometry(L + wallT * 2, 0.16, W + wallT * 2), ceilMat);
    ceilSlab.position.y = H + 0.08;
    ceilGroup.add(ceilSlab);

    if (ceilingType === 'baffle') {
      const count = Math.max(4, Math.floor(L / 2.6));
      const baffleMat = new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.7, metalness: 0.15 });
      ceilMats.push(baffleMat);
      for (let i = 0; i < count; i++) {
        const bx = -L / 2 + ((i + 0.5) / count) * L;
        const baffle = new THREE.Mesh(new THREE.BoxGeometry((L / count) * 0.72, 0.08, W * 0.94), baffleMat);
        baffle.position.set(bx, H - 0.18, 0);
        baffle.rotation.z = 0.12;
        baffle.castShadow = true;
        ceilGroup.add(baffle);
      }
    }
    this.roomGroup.add(ceilGroup);
    this.wallCutawayList.push({
      group: ceilGroup,
      normal: new THREE.Vector3(0, 1, 0),
      isCeiling: true,
      materials: ceilMats,
      visibility: 0,
      heightScale: 1
    });

    const outlineAnchor = new THREE.Group();
    const outlineBoxGeo = new THREE.BoxGeometry(L, H, W);
    const outlineGeo = new THREE.EdgesGeometry(outlineBoxGeo);
    outlineBoxGeo.dispose();
    const outline = new THREE.LineSegments(outlineGeo, new THREE.LineBasicMaterial({ color: accentColorObj, transparent: true, opacity: 0.18 }));
    outline.position.y = H / 2;
    outlineAnchor.add(outline);
    this.roomGroup.add(outlineAnchor);
    this.heightScaledGroups.push(outlineAnchor);

    const sceneType = st.room.sceneType || 'hall';
    const isHomeScene = sceneType === 'living' || sceneType === 'home_cinema' || sceneType === 'study';
    const isOfficeScene = sceneType === 'small_office' || sceneType === 'open_office' || sceneType === 'meeting';
    const hasRaisedStage = !isHomeScene && !isOfficeScene;

    // Stage + Lectern + Branded Presentation Screen (skipped for Home & Office interiors)
    const stageDepth = hasRaisedStage ? Math.min(2.6, L * 0.16) : 0;
    const stageH = hasRaisedStage ? 0.34 : 0;
    const stageW = W * 0.78;
    const stageX = -L / 2 + stageDepth / 2 + 0.05;
    const podiumMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.35, metalness: 0.4 });

    if (hasRaisedStage) {
      const stageMesh = new THREE.Mesh(
        new THREE.BoxGeometry(stageDepth, stageH, stageW),
        new THREE.MeshStandardMaterial({ color: 0x1e1916, roughness: 0.55, metalness: 0.15 })
      );
      stageMesh.position.set(stageX, stageH / 2, 0);
      stageMesh.castShadow = true;
      stageMesh.receiveShadow = true;
      this.roomGroup.add(stageMesh);

      const stepLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, stageW - 0.1), stageStepLedMat);
      stepLed.position.set(stageX + stageDepth / 2 + 0.01, 0.05, 0);
      this.roomGroup.add(stepLed);

      const podiumBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.05, 0.62), podiumMat);
      podiumBody.position.set(stageX + stageDepth * 0.22, stageH + 0.525, -stageW * 0.24);
      podiumBody.castShadow = true;
      this.roomGroup.add(podiumBody);
    }

    if (sceneType !== 'open_office') {
      const stageScreenGroup = new THREE.Group();
      const scrW = isHomeScene
        ? Math.min(W * (sceneType === 'study' ? 0.42 : 0.58), sceneType === 'home_cinema' ? 3.2 : 2.1)
        : Math.min(W * 0.56, 7.2);
      const scrH = isHomeScene
        ? Math.min(H * 0.44, sceneType === 'study' ? 0.65 : sceneType === 'home_cinema' ? 1.65 : 1.15)
        : Math.min(H * 0.46, 2.8);
      const scrCenterY = isHomeScene
        ? sceneType === 'study'
          ? 1.18
          : Math.min(H * 0.54, 1.48)
        : Math.max(stageH + scrH / 2 + 0.45, H * 0.52);
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.07, scrH + 0.1, scrW + 0.1), podiumMat);
      bezel.position.set(-L / 2 + 0.06, scrCenterY, 0);
      stageScreenGroup.add(bezel);

      const screenPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(scrW, scrH),
        new THREE.MeshBasicMaterial({ map: this.getStageScreenTexture(st.brandName, st.accentColor) })
      );
      screenPlane.rotation.y = Math.PI / 2;
      screenPlane.position.set(-L / 2 + 0.105, scrCenterY, 0);
      stageScreenGroup.add(screenPlane);
      this.roomGroup.add(stageScreenGroup);
      this.heightScaledGroups.push(stageScreenGroup);
    }

    // Structural pillars (grouped so they smoothly morph height with 2D architectural floorplan cut)
    const pillarCoords = getPillarCoords(st.room);
    if (pillars) {
      const pillarsGroup = new THREE.Group();
      const colMat = new THREE.MeshStandardMaterial({ color: 0x32373d, roughness: 0.65, metalness: 0.18 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x171a1e, roughness: 0.4, metalness: 0.5 });
      pillarCoords.forEach((c) => {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(c.r, c.r, H, 8), colMat);
        shaft.position.set(c.x, H / 2, c.z);
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        pillarsGroup.add(shaft);

        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(c.r + 0.08, c.r + 0.08, 0.24, 8), trimMat);
        plinth.position.set(c.x, 0.12, c.z);
        pillarsGroup.add(plinth);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(c.r + 0.08, c.r + 0.06, 0.18, 8), trimMat);
        cap.position.set(c.x, H - 0.09, c.z);
        pillarsGroup.add(cap);
      });
      this.roomGroup.add(pillarsGroup);
      this.heightScaledGroups.push(pillarsGroup);
    }

    // Stepped / Raked Audience Floor Tiers (when seatingRakeDeg > 0)
    const rakeDeg = Math.max(0, Math.min(15, st.room.seatingRakeDeg ?? 0));
    if (rakeDeg > 0.05) {
      const stageCutX = getStageCutX(st.room);
      const riserPitch = 1.05;
      const riserMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.65, metalness: 0.18 });
      const riserGroup = new THREE.Group();
      for (let rx = stageCutX + 0.15; rx < L / 2 - 0.15; rx += riserPitch) {
        const tierEndX = Math.min(L / 2 - 0.02, rx + riserPitch);
        const tierDepth = tierEndX - rx;
        if (tierDepth < 0.15) continue;
        const midX = (rx + tierEndX) * 0.5;
        const tierH = getAudienceFloorHeightAtX(st.room, midX);
        if (tierH <= 0.02) continue;
        const tierMesh = new THREE.Mesh(new THREE.BoxGeometry(tierDepth + 0.01, tierH, W - 0.04), floorMat);
        tierMesh.position.set(midX, tierH * 0.5, 0);
        tierMesh.receiveShadow = true;
        tierMesh.castShadow = true;
        riserGroup.add(tierMesh);

        const nosing = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, W - 0.12), riserMat);
        nosing.position.set(rx, tierH - 0.015, 0);
        riserGroup.add(nosing);
      }
      this.roomGroup.add(riserGroup);
    }

    if (st.showFurniture) {
      if (isHomeScene) {
        this.buildHomeInterior(st.room);
      } else if (isOfficeScene) {
        this.buildOfficeInterior(st.room);
      } else {
        this.buildAudienceSeating(st.room, stageDepth, pillarCoords);
      }
    }

    // Conform Heatmap Plane Geometry to Raked Audience Listening Surface
    this.heatmapMesh.scale.set(L, W, 1);
    this.heatmapMesh.position.y = He;
    const posAttr = this.heatmapMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const localX = posAttr.getX(i);
      const worldX = localX * L;
      const deltaY = getAudienceFloorHeightAtX(st.room, worldX);
      posAttr.setZ(i, deltaY);
    }
    posAttr.needsUpdate = true;
    this.heatmapMesh.geometry.computeBoundingBox();
    this.heatmapMesh.geometry.computeBoundingSphere();

    // Holographic Heatmap Frame (conforms to stage + raked audience listening profile)
    const frameMat = new THREE.LineBasicMaterial({ color: accentColorObj, transparent: true, opacity: 0.48 });
    const stageCutX = getStageCutX(st.room);
    const frameSegs: THREE.Vector3[] = [];
    const frameXs =
      rakeDeg > 0.05
        ? [-L / 2, stageCutX, L / 2]
        : [-L / 2, L / 2];
    for (let i = 0; i < frameXs.length - 1; i++) {
      const x0 = frameXs[i];
      const x1 = frameXs[i + 1];
      const y0 = getListeningHeightAtX(st.room, x0);
      const y1 = getListeningHeightAtX(st.room, x1);
      frameSegs.push(new THREE.Vector3(x0, y0, -W / 2), new THREE.Vector3(x1, y1, -W / 2));
      frameSegs.push(new THREE.Vector3(x0, y0, W / 2), new THREE.Vector3(x1, y1, W / 2));
    }
    const frontY = getListeningHeightAtX(st.room, -L / 2);
    const rearY = getListeningHeightAtX(st.room, L / 2);
    frameSegs.push(new THREE.Vector3(-L / 2, frontY, -W / 2), new THREE.Vector3(-L / 2, frontY, W / 2));
    frameSegs.push(new THREE.Vector3(L / 2, rearY, -W / 2), new THREE.Vector3(L / 2, rearY, W / 2));
    this.heatmapFrameGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(frameSegs), frameMat));

    const pinMat = new THREE.MeshBasicMaterial({ color: accentColorObj, transparent: true, opacity: 0.48 });
    [[-L / 2, -W / 2], [L / 2, -W / 2], [-L / 2, W / 2], [L / 2, W / 2]].forEach(([cx, cz]) => {
      const topY = getListeningHeightAtX(st.room, cx);
      const floorY = getAudienceFloorHeightAtX(st.room, cx);
      const pinH = Math.max(0.2, topY - floorY);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, pinH, 6), pinMat);
      pin.position.set(cx, floorY + pinH / 2, cz);
      this.heatmapFrameGroup.add(pin);
    });

    this.buildArchitecturalOverlays(st);
    this.updateSmartCutaway(0, true);
    this.renderer.shadowMap.needsUpdate = true;
  }

  private buildHomeInterior(room: RoomConfig) {
    const { L, W, sceneType } = room;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x2c241d, roughness: 0.62, metalness: 0.08 });
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x232933, roughness: 0.88, metalness: 0.04 });
    const rugMat = new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.95, metalness: 0.02 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x454d58, roughness: 0.35, metalness: 0.72 });

    if (sceneType === 'study') {
      // Minimalist desk + ergonomic chair at sweet spot
      const deskW = Math.min(1.8, W * 0.58);
      const deskD = 0.76;
      const deskX = -L / 2 + deskD / 2 + 0.22;
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(deskD, 0.05, deskW), woodMat);
      deskTop.position.set(deskX, 0.75, 0);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      this.roomGroup.add(deskTop);

      [-deskW * 0.44, deskW * 0.44].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(deskD * 0.86, 0.73, 0.05), metalMat);
        leg.position.set(deskX, 0.365, lz);
        this.roomGroup.add(leg);
      });

      const chairX = deskX + 0.85;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.52), sofaMat);
      seat.position.set(chairX, 0.46, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.50), sofaMat);
      back.position.set(chairX + 0.24, 0.78, 0);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.24, 0.42, 8), metalMat);
      base.position.set(chairX, 0.21, 0);
      this.roomGroup.add(seat, back, base);
      return;
    }

    // Living Room / Home Cinema: Low Media Console + Area Rug + Coffee Table + Sofa(s)
    const consoleW = Math.min(W * 0.58, 2.6);
    const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, consoleW), woodMat);
    consoleMesh.position.set(-L / 2 + 0.34, 0.22, 0);
    consoleMesh.castShadow = true;
    consoleMesh.receiveShadow = true;
    this.roomGroup.add(consoleMesh);

    const rug = new THREE.Mesh(new THREE.BoxGeometry(Math.min(L * 0.48, 2.8), 0.018, Math.min(W * 0.62, 3.0)), rugMat);
    rug.position.set(L * 0.02, 0.009, 0);
    rug.receiveShadow = true;
    this.roomGroup.add(rug);

    const sofaW = Math.min(W * 0.62, 2.9);
    const sofaRows = sceneType === 'home_cinema' && L >= 5.5 ? [L * 0.08, L * 0.34] : [L * 0.16];
    sofaRows.forEach((sx) => {
      const floorY = getAudienceFloorHeightAtX(room, sx);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.38, sofaW), sofaMat);
      seat.position.set(sx, floorY + 0.22, 0);
      seat.castShadow = true;
      seat.receiveShadow = true;

      const back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, sofaW), sofaMat);
      back.position.set(sx + 0.36, floorY + 0.54, 0);
      back.castShadow = true;

      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.56, 0.16), sofaMat);
      armL.position.set(sx, floorY + 0.32, -sofaW / 2 - 0.07);
      const armR = armL.clone();
      armR.position.z = sofaW / 2 + 0.07;

      this.roomGroup.add(seat, back, armL, armR);
    });

    if (sceneType === 'living') {
      const table = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, Math.min(1.3, W * 0.34)), woodMat);
      table.position.set(-L * 0.08, 0.18, 0);
      table.castShadow = true;
      table.receiveShadow = true;
      this.roomGroup.add(table);
    }
  }

  private buildOfficeInterior(room: RoomConfig) {
    const { L, W, sceneType } = room;
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.45, metalness: 0.2 });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85, metalness: 0.08 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x454d58, roughness: 0.35, metalness: 0.72 });

    if (sceneType === 'open_office') {
      // Modular workstation desk islands
      const cols = Math.max(2, Math.floor((L - 2.4) / 3.4));
      const rows = Math.max(1, Math.floor((W - 1.8) / 3.0));
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const ix = -L / 2 + ((i + 0.5) / cols) * L;
          const iz = -W / 2 + ((j + 0.5) / rows) * W;
          const desk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 1.4), deskMat);
          desk.position.set(ix, 0.74, iz);
          desk.castShadow = true;
          desk.receiveShadow = true;
          const divider = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 0.04), legMat);
          divider.position.set(ix, 0.94, iz);
          this.roomGroup.add(desk, divider);

          [-0.95, 0.95].forEach((dz) => {
            [-0.4, 0.4].forEach((dx) => {
              const ch = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), chairMat);
              ch.position.set(ix + dx, 0.24, iz + dz);
              this.roomGroup.add(ch);
            });
          });
        }
      }
      return;
    }

    // Small Office / Executive Meeting Room: Sleek centered conference table + chairs
    const tblL = Math.min(L * 0.56, 5.2);
    const tblW = Math.min(W * 0.36, 1.9);
    const tblX = 0.2;
    const top = new THREE.Mesh(new THREE.BoxGeometry(tblL, 0.06, tblW), deskMat);
    top.position.set(tblX, 0.75, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    this.roomGroup.add(top);

    [-tblL * 0.32, tblL * 0.32].forEach((lx) => {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, tblW * 0.55), legMat);
      ped.position.set(tblX + lx, 0.36, 0);
      this.roomGroup.add(ped);
    });

    const seatsPerSide = Math.max(2, Math.floor(tblL / 0.85));
    for (let i = 0; i < seatsPerSide; i++) {
      const cx = tblX - tblL / 2 + ((i + 0.5) / seatsPerSide) * tblL;
      [-tblW / 2 - 0.38, tblW / 2 + 0.38].forEach((cz) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.44), chairMat);
        seat.position.set(cx, 0.45, cz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.08), chairMat);
        back.position.set(cx, 0.68, cz + (cz > 0 ? 0.2 : -0.2));
        this.roomGroup.add(seat, back);
      });
    }
  }

  private buildAudienceSeating(room: RoomConfig, stageDepth: number, pillarCoords: Array<{ x: number; z: number; r: number }>) {
    const { L, W } = room;
    const startX = -L / 2 + stageDepth + 1.3;
    const endX = L / 2 - 1.1;
    const rowPitch = 1.05;
    const colPitch = 0.68;
    const aisleHalfW = W > 8 ? 0.72 : 0.48;

    const positions: Array<{ x: number; z: number }> = [];
    for (let x = startX; x <= endX; x += rowPitch) {
      for (let z = -W / 2 + 0.9; z <= W / 2 - 0.9; z += colPitch) {
        if (Math.abs(z) < aisleHalfW) continue;
        let blocked = false;
        for (let p = 0; p < pillarCoords.length; p++) {
          if (Math.hypot(x - pillarCoords[p].x, z - pillarCoords[p].z) < pillarCoords[p].r + 0.75) {
            blocked = true;
            break;
          }
        }
        if (!blocked) positions.push({ x, z });
      }
    }
    if (positions.length === 0) return;

    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85, metalness: 0.08 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.35, metalness: 0.75 });

    const instSeat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.08, 0.48), seatMat, positions.length);
    const instBack = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.50, 0.46), seatMat, positions.length);
    const instLeg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 0.42, 0.44), frameMat, positions.length);
    instSeat.castShadow = true;
    instSeat.receiveShadow = true;
    instBack.castShadow = true;
    instBack.receiveShadow = true;

    const dummy = new THREE.Object3D();
    positions.forEach((pos, idx) => {
      const baseY = getAudienceFloorHeightAtX(room, pos.x);
      dummy.position.set(pos.x, baseY + 0.44, pos.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      instSeat.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pos.x + 0.21, baseY + 0.68, pos.z);
      dummy.rotation.set(0, 0, -0.16);
      dummy.updateMatrix();
      instBack.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pos.x, baseY + 0.21, pos.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      instLeg.setMatrixAt(idx, dummy.matrix);
    });

    this.roomGroup.add(instSeat, instBack, instLeg);
  }

  private computeClippedConeLength(sp: PlacedSpeaker, model: SpeakerModel, room: RoomConfig): number {
    const { L, W, He } = room;
    const pan = THREE.MathUtils.degToRad(sp.pan);
    const tilt = THREE.MathUtils.degToRad(sp.tilt);
    const dir = new THREE.Vector3(Math.cos(tilt) * Math.cos(pan), Math.sin(tilt), -Math.cos(tilt) * Math.sin(pan)).normalize();

    let maxDist = 14.0;
    if (dir.y < -0.05) {
      const tFloor = (Math.max(0.05, He - 0.15) - sp.y) / dir.y;
      if (tFloor > 0.4) maxDist = Math.min(maxDist, tFloor);
    }
    if (Math.abs(dir.x) > 0.05) {
      const boundX = dir.x > 0 ? L / 2 - 0.1 : -L / 2 + 0.1;
      const tX = (boundX - sp.x) / dir.x;
      if (tX > 0.4) maxDist = Math.min(maxDist, tX);
    }
    if (Math.abs(dir.z) > 0.05) {
      const boundZ = dir.z > 0 ? W / 2 - 0.1 : -W / 2 + 0.1;
      const tZ = (boundZ - sp.z) / dir.z;
      if (tZ > 0.4) maxDist = Math.min(maxDist, tZ);
    }
    return Math.max(1.2, Math.min(maxDist, model.type === 'ceiling' ? sp.y - He + 0.2 : 11.5));
  }

  private renderSpeakers(st: ViewportSyncState) {
    this.disposeGroupChildren(this.speakerGroup);
    this.coneMaterials = [];
    this.speakerPickables = [];
    const accentHex = new THREE.Color(st.accentColor).getHex();

    st.speakers.forEach((sp) => {
      const model = st.catalog.find((m) => m.id === sp.modelId) || st.catalog[0];
      if (!model) return;
      const group = new THREE.Group();
      group.position.set(sp.x, sp.y, sp.z);
      group.userData = { speakerId: sp.id, isGhost: st.ghostMode };

      const isSelected = !st.ghostMode && st.selectedSpeakerId === sp.id;
      const grilleMat = new THREE.MeshStandardMaterial({
        map: this.getPerforatedGrilleTexture(),
        color: st.ghostMode ? accentHex : 0x2c3238,
        roughness: 0.38,
        metalness: 0.65,
        transparent: st.ghostMode,
        opacity: st.ghostMode ? 0.6 : 1.0
      });
      const metalMat = new THREE.MeshStandardMaterial({
        color: 0x4b5563,
        roughness: 0.28,
        metalness: 0.85,
        transparent: st.ghostMode,
        opacity: st.ghostMode ? 0.5 : 1.0
      });
      const createBodyMat = () =>
        new THREE.MeshStandardMaterial({
          color: st.ghostMode ? accentHex : 0x16191d,
          emissive: st.ghostMode || isSelected ? accentHex : 0x000000,
          emissiveIntensity: st.ghostMode ? 0.35 : isSelected ? 0.28 : 0,
          transparent: st.ghostMode,
          opacity: st.ghostMode ? 0.55 : 1.0,
          roughness: 0.42,
          metalness: 0.35
        });

      const orientGroup = new THREE.Group();
      orientGroup.rotation.order = 'YXZ';
      orientGroup.rotation.y = THREE.MathUtils.degToRad(sp.pan);
      orientGroup.rotation.z = THREE.MathUtils.degToRad(sp.tilt);

      const registerPickable = (mesh: THREE.Object3D) => {
        if (!st.ghostMode) {
          mesh.userData.speakerId = sp.id;
          this.speakerPickables.push(mesh);
        }
      };

      if (model.type === 'ceiling') {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.28, 0.06, 28), metalMat);
        bezel.rotation.z = Math.PI / 2;
        orientGroup.add(bezel);
        registerPickable(bezel);

        const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.075, 28), grilleMat);
        grille.rotation.z = Math.PI / 2;
        grille.position.x = 0.01;
        orientGroup.add(grille);
        registerPickable(grille);

        const coax = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.085, 20), metalMat);
        coax.rotation.y = Math.PI / 2;
        coax.position.x = 0.05;
        orientGroup.add(coax);

        const led = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), new THREE.MeshBasicMaterial({ color: accentHex }));
        led.position.set(0.048, 0.19, 0);
        orientGroup.add(led);
      } else if (model.type === 'column') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.08, 0.16), createBodyMat());
        body.castShadow = !st.ghostMode;
        orientGroup.add(body);
        registerPickable(body);

        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.02, 0.14), grilleMat);
        grille.position.x = 0.085;
        orientGroup.add(grille);
        registerPickable(grille);

        const capGeo = new THREE.BoxGeometry(0.20, 0.04, 0.18);
        const capT = new THREE.Mesh(capGeo, metalMat);
        capT.position.y = 0.55;
        const capB = new THREE.Mesh(capGeo, metalMat);
        capB.position.y = -0.55;
        orientGroup.add(capT, capB);

        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), metalMat);
        bracket.position.x = -0.14;
        orientGroup.add(bracket);
      } else {
        const scale = model.rmsWatts >= 300 ? 1.0 : 0.78;
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.56 * scale, 0.36 * scale), createBodyMat());
        body.castShadow = !st.ghostMode;
        orientGroup.add(body);
        registerPickable(body);

        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.04 * scale, 0.50 * scale, 0.31 * scale), grilleMat);
        grille.position.x = 0.175 * scale;
        orientGroup.add(grille);
        registerPickable(grille);

        const yokeTop = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.03, 0.06), metalMat);
        yokeTop.position.set(-0.04 * scale, 0.31 * scale, 0);
        const yokeBack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.64 * scale, 0.06), metalMat);
        yokeBack.position.set(-0.22 * scale, 0, 0);
        const yokeBot = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.03, 0.06), metalMat);
        yokeBot.position.set(-0.04 * scale, -0.31 * scale, 0);
        orientGroup.add(yokeTop, yokeBack, yokeBot);

        const led = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), new THREE.MeshBasicMaterial({ color: accentHex }));
        led.position.set(0.20 * scale, -0.22 * scale, 0.12 * scale);
        orientGroup.add(led);
      }

      if (isSelected) {
        const ringGeo = new THREE.RingGeometry(0.46, 0.54, 36);
        ringGeo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: accentHex, side: THREE.DoubleSide }));
        ring.position.y = -0.05;
        ring.raycast = () => {};
        group.add(ring);
      }

      if (st.showCones || st.ghostMode || isSelected) {
        const coneLen = this.computeClippedConeLength(sp, model, st.room);
        if (st.showCones || st.ghostMode) {
          const halfH = THREE.MathUtils.degToRad(Math.min(model.covH / 2, 58));
          const halfV = THREE.MathUtils.degToRad(Math.min(model.covV / 2, 58));
          const rH = Math.tan(halfH) * coneLen;
          const rV = Math.tan(halfV) * coneLen;

          const coneGeo = new THREE.ConeGeometry(1, coneLen, 32, 1, true);
          coneGeo.translate(0, -coneLen / 2, 0);
          coneGeo.rotateZ(Math.PI / 2);
          coneGeo.scale(1, rV, rH);

          const coneMesh = new THREE.Mesh(coneGeo, this.createVolumetricConeMaterial(st.accentColor, st.ghostMode, isSelected));
          coneMesh.renderOrder = 3;
          coneMesh.raycast = () => {};
          orientGroup.add(coneMesh);
        }

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(coneLen, 0, 0)
        ]);
        const lineMat = new THREE.LineBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isSelected ? 0.95 : 0.32
        });
        const axisLine = new THREE.Line(lineGeo, lineMat);
        axisLine.raycast = () => {};
        orientGroup.add(axisLine);
      }

      group.add(orientGroup);
      this.speakerGroup.add(group);
    });
    this.renderer.shadowMap.needsUpdate = true;
  }

  private cubicHermite(p0: number, p1: number, p2: number, p3: number, t: number): number {
    const a = -0.5 * p0 + 1.5 * p1 - 1.5 * p2 + 0.5 * p3;
    const b = p0 - 2.5 * p1 + 2.0 * p2 - 0.5 * p3;
    const c = -0.5 * p0 + 0.5 * p2;
    return ((a * t + b) * t + c) * t + p1;
  }

  private buildColorLut(fn: (t: number) => [number, number, number]): Uint8Array {
    const size = 512;
    const lut = new Uint8Array(size * 3);
    for (let i = 0; i < size; i++) {
      const [r, g, b] = fn(i / (size - 1));
      lut[i * 3] = r;
      lut[i * 3 + 1] = g;
      lut[i * 3 + 2] = b;
    }
    return lut;
  }

  private drawHeatmap(
    grid: Float32Array,
    gw: number,
    gh: number,
    showContourGrid: boolean,
    targetSPL: number,
    style: HeatmapStyleMode,
    room: RoomConfig
  ) {
    const cw = this.heatmapCanvas.width;
    const ch = this.heatmapCanvas.height;
    const imgData = this.heatmapImgData;
    const data = imgData.data;
    const splBuf = this.heatmapSplBuf;

    const isSti = style === 'sti';
    const minSPL = style === 'absolute' ? 70 : targetSPL - 10;
    const maxSPL = style === 'absolute' ? 102 : targetSPL + 8;
    const invSpan = 1 / Math.max(6, maxSPL - minSPL);
    const lut = isSti ? this.stiLut : style === 'turbo' ? this.turboLut : this.easeLut;

    const sampleGrid = (ix: number, iy: number) => {
      const cx = ix < 0 ? 0 : ix >= gw ? gw - 1 : ix;
      const cy = iy < 0 ? 0 : iy >= gh ? gh - 1 : iy;
      return grid[cy * gw + cx];
    };

    // 1. Bicubic Catmull-Rom upsampling with C1-continuous feathered iso-band shading (eliminates harsh paint-bucket cliffs)
    const invCwMinus1 = 1 / (cw - 1);
    const invChMinus1 = 1 / (ch - 1);
    const edgeFeatherPx = 18;

    for (let py = 0; py < ch; py++) {
      const gy = py * invChMinus1 * (gh - 1);
      const y1 = Math.floor(gy);
      const fy = gy - y1;

      // Subtle architectural wall-edge ambient vignette so the acoustic plane blends naturally into the 3D room
      const edgeDistY = py < ch - 1 - py ? py : ch - 1 - py;
      const vigY = edgeDistY < edgeFeatherPx ? edgeDistY / edgeFeatherPx : 1;

      for (let px = 0; px < cw; px++) {
        const gx = px * invCwMinus1 * (gw - 1);
        const x1 = Math.floor(gx);
        const fx = gx - x1;

        const r0 = this.cubicHermite(sampleGrid(x1 - 1, y1 - 1), sampleGrid(x1, y1 - 1), sampleGrid(x1 + 1, y1 - 1), sampleGrid(x1 + 2, y1 - 1), fx);
        const r1 = this.cubicHermite(sampleGrid(x1 - 1, y1), sampleGrid(x1, y1), sampleGrid(x1 + 1, y1), sampleGrid(x1 + 2, y1), fx);
        const r2 = this.cubicHermite(sampleGrid(x1 - 1, y1 + 1), sampleGrid(x1, y1 + 1), sampleGrid(x1 + 1, y1 + 1), sampleGrid(x1 + 2, y1 + 1), fx);
        const r3 = this.cubicHermite(sampleGrid(x1 - 1, y1 + 2), sampleGrid(x1, y1 + 2), sampleGrid(x1 + 1, y1 + 2), sampleGrid(x1 + 2, y1 + 2), fx);

        const rawVal = this.cubicHermite(r0, r1, r2, r3, fy);
        const val = isSti ? Math.max(0, Math.min(0.99, rawVal)) : rawVal;
        const cell = py * cw + px;
        splBuf[cell] = val;

        let lutT: number;
        if (isSti) {
          // Smooth C1-feathered 0.05 STI micro-banding: 82% continuous field + 18% gentle perceptual steps
          const u = val / 0.05;
          const base = Math.floor(u);
          const frac = u - base;
          const smooth = frac * frac * (3 - 2 * frac);
          const softVal = (base + 0.5 + (smooth - 0.5) * 0.78) * 0.05;
          const blended = val * 0.82 + softVal * 0.18;
          lutT = (blended - 0.3) / 0.55;
        } else {
          let normT = (val - minSPL) * invSpan;
          if (style === 'ease') {
            // Smooth C1-feathered 1.5 dB acoustic structure: zero sudden jumps across 0.1 dB boundaries
            const bandStep = 1.5;
            const u = val / bandStep;
            const base = Math.floor(u);
            const frac = u - base;
            const smooth = frac * frac * (3 - 2 * frac);
            const softVal = (base + 0.5 + (smooth - 0.5) * 0.78) * bandStep;
            const qT = (softVal - minSPL) * invSpan;
            normT = normT * 0.78 + qT * 0.22;
          }
          lutT = normT;
        }

        const clampedT = lutT < 0 ? 0 : lutT > 1 ? 1 : lutT;
        const lutIdx = Math.round(clampedT * 511) * 3;

        const edgeDistX = px < cw - 1 - px ? px : cw - 1 - px;
        const vigX = edgeDistX < edgeFeatherPx ? edgeDistX / edgeFeatherPx : 1;
        const vigMin = vigX < vigY ? vigX : vigY;
        const edgeShade = 0.89 + 0.11 * (vigMin * vigMin * (3 - 2 * vigMin));

        const idx = cell * 4;
        data[idx] = Math.round(lut[lutIdx] * edgeShade);
        data[idx + 1] = Math.round(lut[lutIdx + 1] * edgeShade);
        data[idx + 2] = Math.round(lut[lutIdx + 2] * edgeShade);
        data[idx + 3] = 255;
      }
    }

    // 2. Sub-pixel Anti-Aliased Iso-Contours with Smooth Flat-Region Fade-Out
    // Prevents blotchy/thick artifacts in uniform plateau zones while keeping crisp topographic clarity
    const minorStep = isSti ? 0.05 : style === 'ease' ? 1.5 : 3.0;
    const majorStep = isSti ? 0.1 : 3.0;
    const minGrad = isSti ? 0.0001 : 0.0045;
    const fullGrad = minGrad * 5.5;
    const invGradSpan = 1 / (fullGrad - minGrad);

    for (let py = 1; py < ch - 1; py++) {
      const row = py * cw;
      for (let px = 1; px < cw - 1; px++) {
        const i = row + px;
        const val = splBuf[i];
        const gx = (splBuf[i + 1] - splBuf[i - 1]) * 0.5;
        const gy = (splBuf[i + cw] - splBuf[i - cw]) * 0.5;
        const grad = Math.hypot(gx, gy);
        if (grad <= minGrad) continue;

        const gNorm = Math.min(1, (grad - minGrad) * invGradSpan);
        const gradFade = gNorm * gNorm * (3 - 2 * gNorm);

        const majPhase = Math.abs((((val / majorStep) % 1) + 1) % 1 - 0.5);
        const majDistPx = ((0.5 - majPhase) * majorStep) / grad;

        let lineStrength = 0;
        let isMajor = false;
        if (majDistPx < 0.95) {
          const t = 1 - majDistPx / 0.95;
          const aa = t * t * (3 - 2 * t);
          lineStrength = aa * 0.24 * gradFade;
          isMajor = true;
        } else if (style === 'ease' || isSti) {
          const minPhase = Math.abs((((val / minorStep) % 1) + 1) % 1 - 0.5);
          const minDistPx = ((0.5 - minPhase) * minorStep) / grad;
          if (minDistPx < 0.72) {
            const t = 1 - minDistPx / 0.72;
            const aa = t * t * (3 - 2 * t);
            lineStrength = aa * 0.09 * gradFade;
          }
        }

        if (lineStrength > 0.006) {
          const idx = i * 4;
          // Refined translucent slate-ink shading (harmonizes cleanly across blue, emerald, amber, and crimson zones)
          const targetR = isMajor ? 14 : 24;
          const targetG = isMajor ? 18 : 28;
          const targetB = isMajor ? 28 : 38;
          const inv = 1 - lineStrength;
          data[idx] = Math.round(data[idx] * inv + targetR * lineStrength);
          data[idx + 1] = Math.round(data[idx + 1] * inv + targetG * lineStrength);
          data[idx + 2] = Math.round(data[idx + 2] * inv + targetB * lineStrength);
        }
      }
    }

    this.heatmapCtx.putImageData(imgData, 0, 0);

    // 3. Subtle Architectural Coordinate Grid & Refined Engineering dB Spot-Check Pills
    if (showContourGrid) {
      const ctx = this.heatmapCtx;
      const metersPerDiv = room.L > 18 ? 3 : 2;
      const divX = Math.max(2, Math.round(room.L / metersPerDiv));
      const divZ = Math.max(2, Math.round(room.W / metersPerDiv));

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < divX; i++) {
        const x = Math.round((i / divX) * cw) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ch);
      }
      for (let j = 1; j < divZ; j++) {
        const y = Math.round((j / divZ) * ch) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(cw, y);
      }
      ctx.stroke();

      const cols = 5;
      const rows = 3;
      ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const pillarList = getPillarCoords(room);
      for (let r = 0; r < rows; r++) {
        const py = Math.round(((r + 0.5) / rows) * ch);
        const worldZ = -room.W / 2 + (py / ch) * room.W;
        for (let c = 0; c < cols; c++) {
          const px = Math.round(((c + 0.5) / cols) * cw);
          const worldX = -room.L / 2 + (px / cw) * room.L;
          if (pillarList.some((p) => Math.hypot(worldX - p.x, worldZ - p.z) < p.r + 0.72)) continue;
          const v = splBuf[py * cw + px];
          if (isSti ? v <= 0.01 : v < 45) continue;
          const label = isSti ? `${v.toFixed(2)}` : `${v.toFixed(1)}`;
          const boxW = 40;
          const boxH = 18;
          ctx.fillStyle = 'rgba(9, 13, 20, 0.62)';
          ctx.beginPath();
          ctx.roundRect(px - boxW / 2, py - boxH / 2, boxW, boxH, 9);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 0.85;
          ctx.stroke();
          ctx.fillStyle = 'rgba(248, 250, 252, 0.96)';
          ctx.fillText(label, px, py + 0.5);
        }
      }
    }

    this.heatmapTexture.needsUpdate = true;
  }

  private applyCutawayVisuals() {
    if (!this.currentState) return;
    const { H, He } = this.currentState.room;
    const planCutScale = Math.max(0.26, Math.min(0.46, (He + 0.26) / Math.max(1.5, H)));
    const sharedHeightScale = THREE.MathUtils.lerp(1.0, planCutScale, this.planBlend);

    this.wallCutawayList.forEach((item) => {
      const v = Math.max(0, Math.min(1, item.visibility));
      if (v <= 0.01) {
        item.group.visible = false;
      } else {
        item.group.visible = true;
        const isOpaque = v >= 0.992;
        for (let i = 0; i < item.materials.length; i++) {
          const mat = item.materials[i];
          const nextTransparent = !isOpaque;
          if (mat.transparent !== nextTransparent) {
            mat.transparent = nextTransparent;
            mat.needsUpdate = true;
          }
          mat.opacity = isOpaque ? 1 : v;
          mat.depthWrite = isOpaque || v > 0.68;
        }
      }

      if (item.isCeiling) {
        // Architectural roof lift-off / settle animation
        const easedLift = 1 - Math.pow(v, 1.35);
        item.group.position.y = easedLift * Math.min(1.35, H * 0.28);
      } else {
        // Smooth wall height morph (2D architectural cut height <-> full 3D) + cutaway retraction into floor
        const retractFactor = 0.14 + 0.86 * Math.pow(v, 0.72);
        item.group.scale.y = Math.max(0.04, item.heightScale * retractFactor);
      }
    });

    // Morph pillars, wireframe outline, and stage LED screen cleanly with 2D architectural cut height
    for (let i = 0; i < this.heightScaledGroups.length; i++) {
      this.heightScaledGroups[i].scale.y = sharedHeightScale;
    }

    // Smoothly unfold & fade Longitudinal Section-Cut overlay
    const s = Math.max(0, Math.min(1, this.sectionBlend));
    this.sectionOverlayGroup.visible = s > 0.01;
    if (this.sectionOverlayGroup.visible) {
      const unfold = 0.95 + 0.05 * s;
      this.sectionOverlayGroup.scale.set(unfold, unfold, 1);
      for (let i = 0; i < this.sectionFadeItems.length; i++) {
        const entry = this.sectionFadeItems[i];
        entry.material.opacity = entry.baseOpacity * s;
      }
    }

    // Smoothly unfold & fade 2D Floorplan dimension overlay
    const p = Math.max(0, Math.min(1, this.planBlend));
    this.planOverlayGroup.visible = p > 0.01;
    if (this.planOverlayGroup.visible) {
      const unfold = 0.96 + 0.04 * p;
      this.planOverlayGroup.scale.set(unfold, 1, unfold);
      for (let i = 0; i < this.planFadeItems.length; i++) {
        const entry = this.planFadeItems[i];
        entry.material.opacity = entry.baseOpacity * p;
      }
    }
  }

  private updateSmartCutaway(dtSec = 0.016, instant = false): boolean {
    if (this.wallCutawayList.length === 0 || !this.currentState) return false;
    const { H, He } = this.currentState.room;
    // Reused temp vectors: zero per-frame allocation on the render hot path
    const camOffset = this.tmpCutawayOffset.copy(this.camera.position);
    camOffset.y -= H * 0.45;
    const camDist = Math.max(0.001, camOffset.length());
    const camDir = this.tmpCutawayDir.copy(camOffset).divideScalar(camDist);

    // Live camera polar/azimuth alignment so manual mouse orbiting smoothly morphs walls & overlays too!
    const polarRad = Math.acos(Math.max(-1, Math.min(1, camDir.y))); // 0 = straight overhead, pi/2 = horizontal
    const azimuthAbs = Math.abs(Math.atan2(camDir.x, camDir.z)); // 0 = dead-on front (+Z)

    const topDownFactor = THREE.MathUtils.clamp(1 - (polarRad - 0.14) / 0.34, 0, 1);
    const frontElevationFactor =
      THREE.MathUtils.clamp(1 - azimuthAbs / 0.36, 0, 1) *
      THREE.MathUtils.clamp((polarRad - 1.12) / 0.28, 0, 1);

    const targetPlanBlend = this.cameraTransition
      ? this.cameraTransition.mode === '2d'
        ? topDownFactor
        : 0
      : this.activeViewMode === '2d'
        ? topDownFactor
        : topDownFactor * 0.92;

    const targetSectionBlend = this.cameraTransition
      ? this.cameraTransition.mode === 'section'
        ? frontElevationFactor
        : 0
      : this.activeViewMode === 'section'
        ? frontElevationFactor
        : 0;

    const planCutScale = Math.max(0.26, Math.min(0.46, (He + 0.26) / Math.max(1.5, H)));
    const blendAlpha = instant ? 1 : 1 - Math.exp(-9.5 * Math.max(0.001, dtSec));
    const wallAlpha = instant ? 1 : 1 - Math.exp(-11.0 * Math.max(0.001, dtSec));

    this.planBlend = THREE.MathUtils.lerp(this.planBlend, targetPlanBlend, blendAlpha);
    this.sectionBlend = THREE.MathUtils.lerp(this.sectionBlend, targetSectionBlend, blendAlpha);

    const targetWallHeight = THREE.MathUtils.lerp(1.0, planCutScale, this.planBlend);

    let shadowDirty = instant;
    this.wallCutawayList.forEach((item) => {
      let targetVis: number;
      if (item.isCeiling) {
        const showCeil =
          this.camera.position.y < H - 0.15 ||
          (this.cameraTransition?.mode === 'section' && frontElevationFactor > 0.35);
        targetVis = showCeil ? 1 : 0;
      } else {
        // In 2D plan view, keep all 4 walls visible as a clean perimeter; otherwise smart-cutaway facing walls
        const isFacingCam = item.normal.dot(camDir) >= 0.12;
        const showWall = !isFacingCam || targetPlanBlend > 0.55;
        targetVis = showWall ? 1 : 0;
      }

      if (Math.abs(item.visibility - targetVis) > 0.002 || Math.abs(item.heightScale - targetWallHeight) > 0.002) {
        shadowDirty = true;
      }
      item.visibility = instant ? targetVis : THREE.MathUtils.lerp(item.visibility, targetVis, wallAlpha);
      item.heightScale = instant ? targetWallHeight : THREE.MathUtils.lerp(item.heightScale, targetWallHeight, blendAlpha);
    });
    // Wall morphs change shadow casters; refresh the (otherwise static) shadow map only while morphing
    if (shadowDirty) this.renderer.shadowMap.needsUpdate = true;

    this.applyCutawayVisuals();
    return shadowDirty && !instant;
  }

  private updateMouseNDC(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private initArchitecturalBackdrop() {
    // 1. Subtle atmospheric horizon sky dome so the dark studio feels deep rather than an empty black void
    const skyGeo = new THREE.SphereGeometry(230, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, -1.0, 1.0);
          vec3 nadir = vec3(0.020, 0.026, 0.036);
          vec3 horizon = vec3(0.068, 0.094, 0.132);
          vec3 zenith = vec3(0.016, 0.022, 0.032);
          vec3 col = h >= 0.0
            ? mix(horizon, zenith, pow(h, 0.42))
            : mix(horizon, nadir, pow(-h, 0.55));
          // Whisper-thin luminous architectural horizon line
          float band = exp(-pow(abs(h - 0.012) * 32.0, 2.0));
          col += vec3(0.055, 0.085, 0.125) * band;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.renderOrder = -2;
    this.backdropGroup.add(skyDome);

    // 2. Radial-fading infinite architectural ground grid (2m minor + 10m major + soft concentric rings)
    const gridGeo = new THREE.PlaneGeometry(180, 180);
    const gridMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        float gridFactor(vec2 coord, float stepSize) {
          vec2 p = coord / stepSize;
          vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0005));
          float line = min(g.x, g.y);
          return 1.0 - min(line, 1.0);
        }
        void main() {
          vec2 xz = vWorldPos.xz;
          float dist = length(xz);
          float minor = gridFactor(xz, 2.0);
          float major = gridFactor(xz, 10.0);

          // Subtle architectural reference rings at 22m and 42m
          float r1 = 1.0 - smoothstep(0.0, 0.18, abs(dist - 22.0));
          float r2 = 1.0 - smoothstep(0.0, 0.24, abs(dist - 42.0));

          float radialFade = smoothstep(76.0, 12.0, dist);
          float alpha = (minor * 0.07 + major * 0.14 + (r1 * 0.07 + r2 * 0.05)) * radialFade;
          if (alpha < 0.003) discard;

          vec3 col = mix(vec3(0.46, 0.58, 0.72), vec3(0.65, 0.76, 0.90), major);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const gridPlane = new THREE.Mesh(gridGeo, gridMat);
    gridPlane.rotation.x = -Math.PI / 2;
    gridPlane.position.y = -0.04;
    gridPlane.renderOrder = -1;
    this.backdropGroup.add(gridPlane);
    this.scene.add(this.backdropGroup);
  }

  private initHoverProbeMesh() {
    const grp = new THREE.Group();
    grp.visible = false;

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.72, 10),
      new THREE.MeshBasicMaterial({ color: 0x00e599, transparent: true, opacity: 0.7 })
    );
    stem.position.y = 0.36;
    stem.name = 'probeStem';
    grp.add(stem);

    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    tip.position.y = 0.74;
    grp.add(tip);

    const innerRingGeo = new THREE.RingGeometry(0.14, 0.18, 28);
    innerRingGeo.rotateX(-Math.PI / 2);
    const innerRing = new THREE.Mesh(
      innerRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x00e599, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    innerRing.position.y = 0.02;
    innerRing.name = 'probeInner';
    grp.add(innerRing);

    const outerRingGeo = new THREE.RingGeometry(0.28, 0.34, 32);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRing = new THREE.Mesh(
      outerRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x00e599,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    outerRing.position.y = 0.025;
    grp.add(outerRing);

    this.hoverProbeObj = grp;
    this.hoverRingOuter = outerRing;
    this.probeGroup.add(grp);
  }

  private updateHoverProbeAccent(accentColor: string) {
    if (!this.hoverProbeObj) return;
    const col = new THREE.Color(accentColor);
    this.hoverProbeObj.traverse((c) => {
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m && (c.name === 'probeStem' || c.name === 'probeInner' || c === this.hoverRingOuter)) {
        m.color.copy(col);
      }
    });
  }

  private createSphericalCapGeometry(halfH: number, halfV: number, segU = 18, segV = 10): {
    shellGeo: THREE.BufferGeometry;
    arcGeo: THREE.BufferGeometry;
  } {
    const positions: number[] = [];
    const indices: number[] = [];
    for (let iv = 0; iv <= segV; iv++) {
      const theta = -halfV + (iv / segV) * (2 * halfV);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      for (let iu = 0; iu <= segU; iu++) {
        const phi = -halfH + (iu / segU) * (2 * halfH);
        positions.push(cosT * Math.cos(phi), sinT, -cosT * Math.sin(phi));
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    const shellGeo = new THREE.BufferGeometry();
    shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    shellGeo.setIndex(indices);
    shellGeo.computeVertexNormals();

    // Clean acoustic wavefront contour arcs: horizontal equator + vertical meridian + outer rim
    const arcPts: number[] = [];
    const pushSeg = (phiA: number, thA: number, phiB: number, thB: number) => {
      arcPts.push(
        Math.cos(thA) * Math.cos(phiA),
        Math.sin(thA),
        -Math.cos(thA) * Math.sin(phiA),
        Math.cos(thB) * Math.cos(phiB),
        Math.sin(thB),
        -Math.cos(thB) * Math.sin(phiB)
      );
    };
    for (let iu = 0; iu < segU; iu++) {
      const p0 = -halfH + (iu / segU) * (2 * halfH);
      const p1 = -halfH + ((iu + 1) / segU) * (2 * halfH);
      pushSeg(p0, 0, p1, 0);
      pushSeg(p0, halfV, p1, halfV);
      pushSeg(p0, -halfV, p1, -halfV);
    }
    for (let iv = 0; iv < segV; iv++) {
      const t0 = -halfV + (iv / segV) * (2 * halfV);
      const t1 = -halfV + ((iv + 1) / segV) * (2 * halfV);
      pushSeg(0, t0, 0, t1);
      pushSeg(halfH, t0, halfH, t1);
      pushSeg(-halfH, t0, -halfH, t1);
    }
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(arcPts, 3));
    return { shellGeo, arcGeo };
  }

  private buildWavefrontRig(st: ViewportSyncState) {
    this.disposeGroupChildren(this.waveAnimGroup);
    this.wavefrontItems = [];

    const accentCol = new THREE.Color(st.accentColor);
    const impulseCol = new THREE.Color(0x67e8f9);
    const { L, W, H, He } = st.room;

    // 6 architectural clipping planes so 3D wavefronts terminate cleanly at walls, ceiling & floor
    this.roomClipPlanes = [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), L / 2 - 0.04),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), L / 2 - 0.04),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), W / 2 - 0.04),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), W / 2 - 0.04),
      new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), H - 0.04)
    ];

    // Cap animated speakers to 12 for silky 60 FPS even on giant ceiling arrays
    const animatedSpeakers = st.speakers.slice(0, 12);

    animatedSpeakers.forEach((sp, spIdx) => {
      const model = st.catalog.find((m) => m.id === sp.modelId) || st.catalog[0];
      if (!model) return;

      const spAnchor = new THREE.Group();
      spAnchor.position.set(sp.x, sp.y, sp.z);
      spAnchor.rotation.order = 'YXZ';
      spAnchor.rotation.y = THREE.MathUtils.degToRad(sp.pan);
      spAnchor.rotation.z = THREE.MathUtils.degToRad(sp.tilt);
      this.waveAnimGroup.add(spAnchor);

      const halfH = THREE.MathUtils.degToRad(Math.min(model.covH / 2, 56));
      const halfV = THREE.MathUtils.degToRad(Math.min(model.covV / 2, 48));
      const { shellGeo, arcGeo } = this.createSphericalCapGeometry(halfH, halfV, 16, 8);
      const maxDist = Math.max(3.5, Math.min(16.5, this.computeClippedConeLength(sp, model, st.room) * 1.18));

      // Compute listening plane axis hit point for impact ripple ring
      const pan = THREE.MathUtils.degToRad(sp.pan);
      const tilt = THREE.MathUtils.degToRad(sp.tilt);
      const dir = new THREE.Vector3(Math.cos(tilt) * Math.cos(pan), Math.sin(tilt), -Math.cos(tilt) * Math.sin(pan)).normalize();
      let hasFloorHit = false;
      let hitDist = maxDist * 0.55;
      let hitX = sp.x + dir.x * hitDist;
      let hitZ = sp.z + dir.z * hitDist;
      if (dir.y < -0.04) {
        const tHit = (He - sp.y) / dir.y;
        if (tHit > 0.4 && tHit < 22) {
          hasFloorHit = true;
          hitDist = tHit;
          hitX = Math.max(-st.room.L / 2 + 0.3, Math.min(st.room.L / 2 - 0.3, sp.x + dir.x * tHit));
          hitZ = Math.max(-st.room.W / 2 + 0.3, Math.min(st.room.W / 2 - 0.3, sp.z + dir.z * tHit));
        }
      }

      const ringCount = 3;
      for (let i = 0; i < ringCount + 1; i++) {
        const isImpulseOnly = i === ringCount;
        const shellMat = new THREE.MeshBasicMaterial({
          color: isImpulseOnly ? impulseCol : accentCol,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          clippingPlanes: this.roomClipPlanes
        });
        const shell = new THREE.Mesh(shellGeo.clone(), shellMat);
        shell.renderOrder = 4;
        spAnchor.add(shell);

        const arcMat = new THREE.LineBasicMaterial({
          color: isImpulseOnly ? 0x67e8f9 : accentCol,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          clippingPlanes: this.roomClipPlanes
        });
        const arc = new THREE.LineSegments(arcGeo.clone(), arcMat);
        arc.renderOrder = 5;
        spAnchor.add(arc);

        const floorRingGeo = new THREE.RingGeometry(0.86, 1.0, 36);
        floorRingGeo.rotateX(-Math.PI / 2);
        const floorRingMat = new THREE.MeshBasicMaterial({
          color: isImpulseOnly ? impulseCol : accentCol,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          clippingPlanes: this.roomClipPlanes
        });
        const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
        floorRing.position.set(hitX, He + 0.032 + i * 0.004, hitZ);
        floorRing.renderOrder = 4;
        this.waveAnimGroup.add(floorRing);

        this.wavefrontItems.push({
          shell,
          arc,
          floorRing,
          phaseOffset: i / ringCount + spIdx * 0.04,
          maxDist,
          hitDist,
          hasFloorHit,
          isImpulseOnly
        });
      }

      shellGeo.dispose();
      arcGeo.dispose();
    });
  }

  private buildReflectionRays(st: ViewportSyncState, enabled: boolean) {
    this.disposeGroupChildren(this.rayAnimGroup);
    this.rayEntries = [];
    this.photonDirectMesh = null;
    this.photonReflectMesh = null;

    if (!enabled || st.speakers.length === 0) return;

    const { L, W, H, He } = st.room;
    const halfL = L / 2;
    const halfW = W / 2;
    const accentCol = new THREE.Color(st.accentColor);
    const reflectCol = new THREE.Color(0xf59e0b);

    const wallMatDef = MATERIAL_CATALOG.wall.find((m) => m.id === st.materials.wall) || MATERIAL_CATALOG.wall[0];
    const ceilMatDef = MATERIAL_CATALOG.ceiling.find((m) => m.id === st.materials.ceiling) || MATERIAL_CATALOG.ceiling[0];
    const wallReflectivity = Math.max(0.18, 1 - wallMatDef.alpha[1000]);
    const ceilReflectivity = Math.max(0.15, 1 - ceilMatDef.alpha[1000]);

    const addRayPath = (pts: THREE.Vector3[], isReflection: boolean, reflectivity: number, phaseOffset: number) => {
      const segLens: number[] = [];
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = pts[i].distanceTo(pts[i + 1]);
        segLens.push(d);
        totalLen += d;
      }
      if (totalLen < 0.5) return;

      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: isReflection ? reflectCol : accentCol,
        transparent: true,
        opacity: isReflection ? Math.min(0.45, 0.14 + reflectivity * 0.34) : 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.renderOrder = 3;
      this.rayAnimGroup.add(line);

      // Subtle glowing bounce-point marker on wall / ceiling
      if (isReflection && pts.length === 3) {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 10, 10),
          new THREE.MeshBasicMaterial({
            color: reflectCol,
            transparent: true,
            opacity: Math.min(0.8, 0.25 + reflectivity * 0.55),
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        dot.position.copy(pts[1]);
        this.rayAnimGroup.add(dot);
      }

      this.rayEntries.push({ points: pts, totalLen, segLens, isReflection, reflectivity, phaseOffset });
    };

    const raySpeakers = st.speakers.slice(0, 6);
    raySpeakers.forEach((sp, spIdx) => {
      const src = new THREE.Vector3(sp.x, sp.y, sp.z);
      const pan = THREE.MathUtils.degToRad(sp.pan);
      const tilt = THREE.MathUtils.degToRad(sp.tilt);
      const dir = new THREE.Vector3(Math.cos(tilt) * Math.cos(pan), Math.sin(tilt), -Math.cos(tilt) * Math.sin(pan)).normalize();

      // Primary listening target along axis (or mid-hall seat)
      const tMain = dir.y < -0.05 ? Math.min(11, Math.max(2.2, (He - sp.y) / dir.y)) : 6.5;
      const targetCenter = new THREE.Vector3(
        Math.max(-halfL + 1.1, Math.min(halfL - 1.1, sp.x + dir.x * tMain)),
        He + 0.05,
        Math.max(-halfW + 1.1, Math.min(halfW - 1.1, sp.z + dir.z * tMain))
      );

      // Direct ray
      addRayPath([src, targetCenter], false, 1.0, spIdx * 0.13);

      // 1st-order specular reflection off nearest side wall (z = -halfW or +halfW)
      const sideSign = sp.z >= 0 ? 1 : -1;
      const wallZ = sideSign * halfW;
      const mirrorSide = new THREE.Vector3(sp.x, sp.y, 2 * wallZ - sp.z);
      const tSide = (wallZ - mirrorSide.z) / (targetCenter.z - mirrorSide.z);
      if (tSide > 0.05 && tSide < 0.95) {
        const bounceSide = new THREE.Vector3().lerpVectors(mirrorSide, targetCenter, tSide);
        if (Math.abs(bounceSide.x) < halfL - 0.1 && bounceSide.y > 0.2 && bounceSide.y < H - 0.1) {
          addRayPath([src, bounceSide, targetCenter], true, wallReflectivity, spIdx * 0.13 + 0.05);
        }
      }

      // 1st-order specular reflection off ceiling (y = H) for non-ceiling speakers
      if (sp.y < H - 0.35) {
        const mirrorCeil = new THREE.Vector3(sp.x, 2 * H - sp.y, sp.z);
        const tCeil = (H - mirrorCeil.y) / (targetCenter.y - mirrorCeil.y);
        if (tCeil > 0.05 && tCeil < 0.95) {
          const bounceCeil = new THREE.Vector3().lerpVectors(mirrorCeil, targetCenter, tCeil);
          if (Math.abs(bounceCeil.x) < halfL - 0.1 && Math.abs(bounceCeil.z) < halfW - 0.1) {
            addRayPath([src, bounceCeil, targetCenter], true, ceilReflectivity, spIdx * 0.13 + 0.1);
          }
        }
      }

      // 1st-order specular reflection off back wall (x = +halfL) if firing towards rear
      if (dir.x > 0.2) {
        const rearTarget = new THREE.Vector3(
          Math.max(-halfL + 2, halfL - 3.2),
          He + 0.05,
          Math.max(-halfW + 1.2, Math.min(halfW - 1.2, sp.z * 0.5))
        );
        const mirrorBack = new THREE.Vector3(2 * halfL - sp.x, sp.y, sp.z);
        const tBack = (halfL - mirrorBack.x) / (rearTarget.x - mirrorBack.x);
        if (tBack > 0.05 && tBack < 0.95) {
          const bounceBack = new THREE.Vector3().lerpVectors(mirrorBack, rearTarget, tBack);
          if (Math.abs(bounceBack.z) < halfW - 0.1 && bounceBack.y > 0.2 && bounceBack.y < H - 0.1) {
            addRayPath([src, bounceBack, rearTarget], true, wallReflectivity, spIdx * 0.13 + 0.18);
          }
        }
      }
    });

    const directCount = this.rayEntries.filter((r) => !r.isReflection).length * 2;
    const reflectCount = this.rayEntries.filter((r) => r.isReflection).length * 2;
    const photonGeo = new THREE.SphereGeometry(0.11, 10, 10);

    if (directCount > 0) {
      this.photonDirectMesh = new THREE.InstancedMesh(
        photonGeo,
        new THREE.MeshBasicMaterial({
          color: accentCol,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }),
        directCount
      );
      this.photonDirectMesh.renderOrder = 6;
      this.rayAnimGroup.add(this.photonDirectMesh);
    }
    if (reflectCount > 0) {
      this.photonReflectMesh = new THREE.InstancedMesh(
        photonGeo.clone(),
        new THREE.MeshBasicMaterial({
          color: reflectCol,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }),
        reflectCount
      );
      this.photonReflectMesh.renderOrder = 6;
      this.rayAnimGroup.add(this.photonReflectMesh);
    }
  }

  private samplePointAlongRay(entry: RayPathEntry, distAlong: number, out: THREE.Vector3): boolean {
    if (distAlong < 0 || distAlong > entry.totalLen) return false;
    let acc = 0;
    for (let i = 0; i < entry.segLens.length; i++) {
      const seg = entry.segLens[i];
      if (distAlong <= acc + seg || i === entry.segLens.length - 1) {
        const localT = seg > 0.0001 ? Math.max(0, Math.min(1, (distAlong - acc) / seg)) : 0;
        out.lerpVectors(entry.points[i], entry.points[i + 1], localT);
        return true;
      }
      acc += seg;
    }
    return false;
  }

  private rebuildPinnedProbeVisuals(st: ViewportSyncState) {
    this.disposeGroupChildren(this.pinnedProbeGroup);
    this.pinnedProbeRings = [];
    if (!this.pinnedProbeCoords) return;

    const { x, z } = this.pinnedProbeCoords;
    const probeY = getListeningHeightAtX(st.room, x);
    const accentCol = new THREE.Color(st.accentColor);
    const probePos = new THREE.Vector3(x, probeY, z);

    // Pinned 3D Mic Beacon
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 1.15, 12),
      new THREE.MeshBasicMaterial({ color: accentCol })
    );
    mast.position.set(x, probeY + 0.575, z);
    this.pinnedProbeGroup.add(mast);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    head.position.set(x, probeY + 1.18, z);
    this.pinnedProbeGroup.add(head);

    for (let i = 0; i < 2; i++) {
      const rGeo = new THREE.RingGeometry(0.24, 0.30, 36);
      rGeo.rotateX(-Math.PI / 2);
      const rMat = new THREE.MeshBasicMaterial({
        color: accentCol,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.position.set(x, probeY + 0.038 + i * 0.005, z);
      this.pinnedProbeGroup.add(rMesh);
      this.pinnedProbeRings.push(rMesh);
    }

    // Arrival-time laser beams from every active speaker to this exact seat (acoustic flight + DSP delay)
    const arrivals: PinnedProbeInfo['arrivals'] = [];
    st.speakers.forEach((sp) => {
      const model = st.catalog.find((m) => m.id === sp.modelId) || st.catalog[0];
      const spPos = new THREE.Vector3(sp.x, sp.y, sp.z);
      const distM = spPos.distanceTo(probePos);
      const dspDelayMs = Math.max(0, sp.delayMs ?? 0);
      const delayMs = (distM / 343) * 1000 + dspDelayMs;
      arrivals.push({
        speakerId: sp.id,
        modelName: model?.name || sp.modelId,
        distM: Number(distM.toFixed(2)),
        delayMs: Number(delayMs.toFixed(1)),
        dspDelayMs: Number(dspDelayMs.toFixed(1))
      });

      const beamGeo = new THREE.BufferGeometry().setFromPoints([spPos, new THREE.Vector3(x, probeY + 0.06, z)]);
      const beamMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.pinnedProbeGroup.add(new THREE.Line(beamGeo, beamMat));
    });

    arrivals.sort((a, b) => a.delayMs - b.delayMs);
    const pillars = getPillarCoords(st.room);
    const sample = computePointAcousticSample(
      x,
      probeY,
      z,
      st.speakers,
      st.catalog,
      st.freq,
      pillars,
      st.room,
      st.materials,
      Boolean(st.usePrecisionISM),
      Boolean(st.coherentPhase)
    );
    const minDelayMs = arrivals[0]?.delayMs ?? 0;
    const maxDelayMs = arrivals[arrivals.length - 1]?.delayMs ?? 0;

    this.callbacks.onPinnedProbeChange?.({
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      spl: Number(sample.totalSPL.toFixed(1)),
      sti: Number(sample.sti.toFixed(2)),
      drRatioDb: sample.drRatioDb,
      arrivals,
      minDelayMs,
      maxDelayMs,
      delaySpreadMs: Number((maxDelayMs - minDelayMs).toFixed(1))
    });
  }

  private updateDynamicAcoustics(dtSec: number) {
    const st = this.currentState;
    if (!st) return;

    const speedMul = st.waveSpeed ?? 1.0;
    const waveOn = st.waveAnimEnabled ?? true;
    const visualSoundSpeed = 6.86 * speedMul; // 343 m/s slowed 50x at 1.0x speed!

    if (waveOn) {
      this.animTime += dtSec * speedMul;
    }

    // Update animated volumetric cone shader uniforms
    for (let i = 0; i < this.coneMaterials.length; i++) {
      this.coneMaterials[i].uniforms.uTime.value = this.animTime;
      this.coneMaterials[i].uniforms.uWaveActive.value = waveOn ? 1.0 : 0.0;
    }

    // Advance one-shot synchronized Impulse Burst (0 ms -> 65 ms physical acoustic time)
    const impulseMaxRadius = Math.max(st.room.L, st.room.W) * 1.15;
    let impulseRadius = -1;
    if (this.impulseActive) {
      this.impulseElapsedSec += dtSec * speedMul;
      impulseRadius = this.impulseElapsedSec * 6.86;
      const realMs = (impulseRadius / 343) * 1000;
      const nowMs = performance.now();
      if (nowMs - this.lastImpulseEmitMs > 45) {
        this.lastImpulseEmitMs = nowMs;
        this.callbacks.onImpulseProgress?.({
          active: true,
          timeMs: Number(realMs.toFixed(1)),
          radiusM: Number(impulseRadius.toFixed(1))
        });
      }
      if (impulseRadius > impulseMaxRadius) {
        this.impulseActive = false;
        this.callbacks.onImpulseProgress?.({ active: false, timeMs: 0, radiusM: 0 });
      }
    }

    // Animate spherical-cap 3D wavefronts + floor impact ripples
    if (this.waveAnimGroup.visible && this.wavefrontItems.length > 0) {
      for (let i = 0; i < this.wavefrontItems.length; i++) {
        const wf = this.wavefrontItems[i];
        if (wf.isImpulseOnly) {
          if (this.impulseActive && impulseRadius > 0.15 && impulseRadius <= wf.maxDist * 1.35) {
            const p = impulseRadius / (wf.maxDist * 1.35);
            const env = Math.sin(Math.min(1, p) * Math.PI);
            wf.shell.visible = true;
            wf.arc.visible = true;
            wf.shell.scale.setScalar(impulseRadius);
            wf.arc.scale.setScalar(impulseRadius);
            wf.shell.material.opacity = 0.14 * env;
            wf.arc.material.opacity = 0.78 * env;

            if (wf.hasFloorHit && impulseRadius >= wf.hitDist) {
              const dr = impulseRadius - wf.hitDist;
              const ringP = Math.min(1, dr / 4.2);
              wf.floorRing.visible = ringP < 1;
              wf.floorRing.scale.setScalar(0.35 + ringP * 3.8);
              wf.floorRing.material.opacity = (1 - ringP) * 0.72;
            } else {
              wf.floorRing.visible = false;
            }
          } else {
            wf.shell.visible = false;
            wf.arc.visible = false;
            wf.floorRing.visible = false;
          }
          continue;
        }

        if (!waveOn) {
          wf.shell.visible = false;
          wf.arc.visible = false;
          wf.floorRing.visible = false;
          continue;
        }

        // Continuous physical wavefront cycle
        const cycleSec = wf.maxDist / 6.86;
        const p = ((this.animTime / Math.max(0.8, cycleSec)) + wf.phaseOffset) % 1;
        const r = 0.32 + p * (wf.maxDist - 0.32);
        const fadeIn = Math.min(1, p / 0.12);
        const fadeOut = Math.pow(1 - p, 1.45);
        const env = fadeIn * fadeOut;

        wf.shell.visible = true;
        wf.arc.visible = true;
        wf.shell.scale.setScalar(r);
        wf.arc.scale.setScalar(r);
        wf.shell.material.opacity = 0.085 * env;
        wf.arc.material.opacity = 0.42 * env;

        if (wf.hasFloorHit) {
          const hitNorm = Math.min(0.85, wf.hitDist / wf.maxDist);
          if (p >= hitNorm) {
            const rp = Math.min(1, (p - hitNorm) / Math.max(0.18, 1 - hitNorm));
            wf.floorRing.visible = true;
            wf.floorRing.scale.setScalar(0.3 + rp * 2.9);
            wf.floorRing.material.opacity = (1 - rp) * 0.36;
          } else {
            wf.floorRing.visible = false;
          }
        } else {
          wf.floorRing.visible = false;
        }
      }
    }

    // Animate traveling acoustic energy photons along direct & ISM reflected rays
    if (this.rayAnimGroup.visible && this.rayEntries.length > 0) {
      let dIdx = 0;
      let rIdx = 0;
      const tmpPt = this.tmpRayPoint;
      const travelBase = this.impulseActive ? impulseRadius : this.animTime * 6.86;

      for (let i = 0; i < this.rayEntries.length; i++) {
        const entry = this.rayEntries[i];
        const cycleDist = Math.max(12, entry.totalLen + 3.5);
        for (let k = 0; k < 2; k++) {
          let distAlong: number;
          if (this.impulseActive) {
            distAlong = k === 0 ? impulseRadius : -1;
          } else if (waveOn) {
            distAlong = (travelBase + (entry.phaseOffset + k * 0.5) * cycleDist) % cycleDist;
          } else {
            distAlong = -1;
          }

          const visible = this.samplePointAlongRay(entry, distAlong, tmpPt);
          const scale = visible ? (this.impulseActive ? 1.45 : entry.isReflection ? 0.85 : 1.05) : 0.0001;
          this.photonDummy.position.copy(visible ? tmpPt : this.tmpPhotonHidden);
          this.photonDummy.scale.setScalar(scale);
          this.photonDummy.updateMatrix();

          if (!entry.isReflection && this.photonDirectMesh && dIdx < this.photonDirectMesh.count) {
            this.photonDirectMesh.setMatrixAt(dIdx++, this.photonDummy.matrix);
          } else if (entry.isReflection && this.photonReflectMesh && rIdx < this.photonReflectMesh.count) {
            this.photonReflectMesh.setMatrixAt(rIdx++, this.photonDummy.matrix);
          }
        }
      }
      if (this.photonDirectMesh) this.photonDirectMesh.instanceMatrix.needsUpdate = true;
      if (this.photonReflectMesh) this.photonReflectMesh.instanceMatrix.needsUpdate = true;
    }

    // Subtle radar pulse animation for hover & pinned 3D listening probes
    const pulseT = (performance.now() * 0.0018) % 1;
    if (this.hoverRingOuter && this.hoverProbeObj?.visible) {
      this.hoverRingOuter.scale.setScalar(0.85 + pulseT * 1.15);
      this.hoverRingOuter.material.opacity = (1 - pulseT) * 0.58;
    }
    for (let i = 0; i < this.pinnedProbeRings.length; i++) {
      const rp = (pulseT + i * 0.5) % 1;
      this.pinnedProbeRings[i].scale.setScalar(0.75 + rp * 2.2);
      this.pinnedProbeRings[i].material.opacity = (1 - rp) * 0.68;
    }

    void visualSoundSpeed;
  }

  private pickSpeakerBody(): { id: string; speaker: PlacedSpeaker } | null {
    if (!this.currentState || this.currentState.ghostMode || this.speakerPickables.length === 0) return null;
    const hits = this.raycaster.intersectObjects(this.speakerPickables, false);
    if (hits.length === 0) return null;
    const spId = hits[0].object.userData.speakerId as string | undefined;
    if (!spId) return null;
    const speaker = this.currentState.speakers.find((s) => s.id === spId);
    return speaker ? { id: spId, speaker } : null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownClient = { x: e.clientX, y: e.clientY };
    this.pendingClickSpeakerId = null;
    if (e.button !== 0 || !this.currentState || this.currentState.ghostMode) return;
    this.updateMouseNDC(e);
    this.raycaster.setFromCamera(this.mouseNDC, this.camera);

    const hit = this.pickSpeakerBody();
    if (!hit) return;

    // Anti-misfire rule: only drag when pressing directly on an ALREADY-SELECTED speaker cabinet.
    // Pressing on an unselected speaker never hijacks camera orbit; it only selects on a deliberate click!
    if (this.currentState.selectedSpeakerId === hit.id) {
      this.isDraggingSpeaker = true;
      this.controls.enabled = false;
      this.renderer.domElement.style.cursor = 'grabbing';
      this.dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, hit.speaker.y, 0));
    } else {
      this.pendingClickSpeakerId = hit.id;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    // Defer expensive raycast + acoustic sampling to the next animation frame (one per frame max)
    this.pendingPointerX = e.clientX;
    this.pendingPointerY = e.clientY;
    this.pointerDirty = true;
    this.needsRender = true;
  };

  private processPointerMove() {
    if (!this.currentState) return;
    const clientX = this.pendingPointerX;
    const clientY = this.pendingPointerY;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNDC, this.camera);

    if (this.isDraggingSpeaker && this.currentState.selectedSpeakerId) {
      const hitPt = this.tmpDragHit;
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
        const halfL = this.currentState.room.L / 2 - 0.3;
        const halfW = this.currentState.room.W / 2 - 0.3;
        const nx = Number(Math.max(-halfL, Math.min(halfL, hitPt.x)).toFixed(2));
        const nz = Number(Math.max(-halfW, Math.min(halfW, hitPt.z)).toFixed(2));
        this.callbacks.onMoveSpeaker?.(this.currentState.selectedSpeakerId, nx, nz);
      }
      return;
    }

    // Clear visual cursor hint so users know when pointer is directly on a speaker cabinet
    const hoveredSpeaker = this.pickSpeakerBody();
    if (hoveredSpeaker) {
      this.renderer.domElement.style.cursor =
        this.currentState.selectedSpeakerId === hoveredSpeaker.id ? 'grab' : 'pointer';
    } else {
      this.renderer.domElement.style.cursor = '';
    }

    const heatHits = this.raycaster.intersectObject(this.heatmapMesh);
    if (heatHits.length > 0) {
      const pt = heatHits[0].point;
      const hoverY = getListeningHeightAtX(this.currentState.room, pt.x);
      if (this.hoverProbeObj) {
        this.hoverProbeObj.visible = true;
        this.hoverProbeObj.position.set(pt.x, hoverY, pt.z);
      }
      // Skip re-sampling while hovering the same 5cm acoustic cell
      const cellX = Math.round(pt.x * 20);
      const cellZ = Math.round(pt.z * 20);
      if (cellX !== this.lastHoverCellX || cellZ !== this.lastHoverCellZ) {
        this.lastHoverCellX = cellX;
        this.lastHoverCellZ = cellZ;
        const pillars = getPillarCoords(this.currentState.room);
        const sample = computePointAcousticSample(
          pt.x,
          hoverY,
          pt.z,
          this.currentState.speakers,
          this.currentState.catalog,
          this.currentState.freq,
          pillars,
          this.currentState.room,
          this.currentState.materials,
          Boolean(this.currentState.usePrecisionISM),
          Boolean(this.currentState.coherentPhase)
        );
        this.lastHoverSample = sample;
      }
      const sample = this.lastHoverSample;
      if (sample) {
        this.callbacks.onHoverSPL?.({
          spl: sample.totalSPL,
          sti: sample.sti,
          drRatioDb: sample.drRatioDb,
          x: pt.x,
          z: pt.z,
          clientX,
          clientY
        });
      }
    } else {
      this.lastHoverCellX = Number.NaN;
      this.lastHoverCellZ = Number.NaN;
      if (this.hoverProbeObj) this.hoverProbeObj.visible = false;
      this.callbacks.onHoverSPL?.(null);
    }
  }

  private onPointerLeave = () => {
    this.renderer.domElement.style.cursor = '';
    this.pointerDirty = false;
    if (this.hoverProbeObj) this.hoverProbeObj.visible = false;
    this.needsRender = true;
    this.callbacks.onHoverSPL?.(null);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.isDraggingSpeaker) {
      this.isDraggingSpeaker = false;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = '';
      this.pendingClickSpeakerId = null;
      return;
    }

    const pendingId = this.pendingClickSpeakerId;
    this.pendingClickSpeakerId = null;

    if (e.button === 0 && this.currentState && !this.currentState.ghostMode) {
      const movePx = Math.hypot(e.clientX - this.pointerDownClient.x, e.clientY - this.pointerDownClient.y);
      // Only trigger selection / probe pin on a deliberate click (< 5px movement), never on a camera orbit drag!
      if (movePx < 5 && e.target === this.renderer.domElement) {
        if (pendingId) {
          this.callbacks.onSelectSpeaker?.(pendingId);
          return;
        }

        // Clicked elsewhere (not on a speaker): deselect any active speaker & pin 3D probe if on listening plane
        if (this.currentState.selectedSpeakerId) {
          this.callbacks.onSelectSpeaker?.(null);
        }
        this.updateMouseNDC(e);
        this.raycaster.setFromCamera(this.mouseNDC, this.camera);
        const heatHits = this.raycaster.intersectObject(this.heatmapMesh);
        if (heatHits.length > 0) {
          const pt = heatHits[0].point;
          this.pinnedProbeCoords = { x: pt.x, z: pt.z };
          this.rebuildPinnedProbeVisuals(this.currentState);
        }
      }
    }
  };

  private onControlsChange = () => {
    this.activeInteractionUntilMs = performance.now() + 350;
    this.needsRender = true;
    this.diagDirty = true;
  };

  private onVisibilityChange = () => {
    if (this.disposed) return;
    this.isTabHidden = document.hidden;
    if (this.isTabHidden) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = 0;
    } else {
      this.lastFrameMs = 0;
      this.needsRender = true;
      this.diagDirty = true;
      if (!this.animFrameId) {
        this.animate();
      }
    }
  };

  private animate = () => {
    if (this.disposed || this.isTabHidden) {
      this.animFrameId = 0;
      return;
    }
    this.animFrameId = requestAnimationFrame(this.animate);
    if (this.isContextLost) return;

    const nowMs = performance.now();
    const waveOn = Boolean(this.currentState?.waveAnimEnabled ?? true);
    const hasPulseProbe = Boolean(this.hoverProbeObj?.visible || this.pinnedProbeRings.length > 0);
    const isInteracting =
      nowMs < this.activeInteractionUntilMs ||
      Boolean(this.cameraTransition) ||
      this.impulseActive ||
      this.isDraggingSpeaker ||
      this.pointerDirty ||
      this.controls.autoRotate;

    // Passive ambient animations run at 30 FPS to halve GPU/compositor memory pressure;
    // any camera orbit, transition, pointer move, or impulse burst runs immediately at 60 FPS.
    if (!isInteracting && !this.needsRender) {
      if (!waveOn && !hasPulseProbe) return;
      if (nowMs - this.lastRenderMs < 31) return;
    }

    const dtSec = this.lastFrameMs > 0 ? Math.min(0.05, (nowMs - this.lastFrameMs) / 1000) : 0.016;
    this.lastFrameMs = nowMs;
    this.lastRenderMs = nowMs;
    this.needsRender = false;

    if (this.cameraTransition) {
      this.stepCameraTransition(nowMs);
    } else {
      this.controls.update();
    }
    if (this.pointerDirty) {
      this.pointerDirty = false;
      this.processPointerMove();
    }
    const cutawayActive = this.updateSmartCutaway(dtSec);
    if (cutawayActive) this.needsRender = true;
    this.updateDynamicAcoustics(dtSec);
    this.renderer.render(this.scene, this.camera);

    if (this.currentState && this.currentState.diagnostics.length > 0 && this.callbacks.onDiagnosticProjections) {
      const m = this.camera.matrixWorldInverse.elements;
      const camSig = `${m[0].toFixed(3)},${m[5].toFixed(3)},${m[10].toFixed(3)},${m[12].toFixed(2)},${m[13].toFixed(2)},${m[14].toFixed(2)},${this.camera.fov.toFixed(1)},${this.viewportWidth}x${this.viewportHeight}`;
      if (this.diagDirty || camSig !== this.lastCameraDiagSig) {
        this.diagDirty = false;
        this.lastCameraDiagSig = camSig;
        const w = this.viewportWidth;
        const h = this.viewportHeight;
        const diags = this.currentState.diagnostics;
        const coords = this.diagCoordsScratch;
        while (coords.length < diags.length) coords.push({ id: '', x: 0, y: 0, visible: false });
        coords.length = diags.length;
        const v = this.tmpProjVec;
        for (let i = 0; i < diags.length; i++) {
          const d = diags[i];
          v.set(d.x, d.y, d.z).project(this.camera);
          const c = coords[i];
          c.id = d.id;
          c.x = (v.x * 0.5 + 0.5) * w;
          c.y = (-v.y * 0.5 + 0.5) * h - 18;
          c.visible = v.z <= 1;
        }
        this.callbacks.onDiagnosticProjections(coords);
      }
    }
  };

  private onContextLost = (e: Event) => {
    // Prevent the default "lose context permanently" behavior so the browser can restore it
    e.preventDefault();
    this.isContextLost = true;
  };

  private onContextRestored = () => {
    this.isContextLost = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.heatmapTexture.needsUpdate = true;
    this.needsRender = true;
    this.diagDirty = true;
    // Force a full visual rebuild so all GPU resources are re-uploaded
    this.lastRoomKey = '';
    this.lastSpeakerKey = '';
    this.lastHeatmapKey = '';
    this.lastRayKey = '';
    this.lastProbeReadoutKey = '';
    if (this.currentState) this.sync(this.currentState);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    this.animFrameId = 0;
    this.resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    if (this.interactive) {
      this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
      this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
      this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeave);
      window.removeEventListener('pointerup', this.onPointerUp);
    }
    this.controls.removeEventListener('start', this.onControlsStart);
    this.controls.removeEventListener('change', this.onControlsChange);
    this.disposeGroupChildren(this.backdropGroup);
    this.disposeGroupChildren(this.roomGroup);
    this.disposeGroupChildren(this.speakerGroup);
    this.disposeGroupChildren(this.heatmapFrameGroup);
    this.disposeGroupChildren(this.waveAnimGroup);
    this.disposeGroupChildren(this.rayAnimGroup);
    this.disposeGroupChildren(this.probeGroup);
    this.disposeGroupChildren(this.sectionOverlayGroup);
    this.disposeGroupChildren(this.planOverlayGroup);
    this.disposeOverlayTextures();
    Object.values(this.textureCache).forEach((t) => {
      t.map.dispose();
      t.bumpMap.dispose();
    });
    this.textureCache = {};
    this.grilleTex?.dispose();
    this.screenTex?.dispose();
    this.heatmapTexture.dispose();
    this.heatmapMesh.geometry.dispose();
    this.heatmapMesh.material.dispose();
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.keyLight.shadow.map?.dispose();
    this.controls.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
