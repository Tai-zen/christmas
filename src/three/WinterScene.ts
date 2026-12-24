import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GiftItem } from '../data/gifts';
import {
  easeOutBack,
  getCastlePresetPose,
  getFinalePresetPose,
  getGroundY,
  getPenguinPresetPose,
  getOverviewPoseForViewport,
  isFinalGiftUnlocked,
} from '../utils/giftLogic';
import { buildPenguin, buildSnowmen, type PenguinRef, type SnowmanRef } from './builders/characters';
import { buildGiftBox, type GiftBoxRef } from './builders/giftBox';
import { buildIceCastle, type IceCastleBuild } from './builders/iceCastle';
import { buildChristmasTree, type TreeBuild } from './builders/tree';
import { buildArcticEnvMap, makeGlowTexture, makeSnowBumpTexture } from './textures';

export type AtmosphereMode = 'default' | 'cozy' | 'finale' | 'celebration';

export interface WinterSceneCallbacks {
  onSelectGift: (index: number) => void;
  onFirstInteract: () => void;
  onWebGLError: (message: string) => void;
}

interface BurstRecord {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  velocities: Float32Array;
  age: number;
  life: number;
}

// Pre-allocated scratch math helper (zero GC inside animation loop)
const _scratchDir = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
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

export class WinterScene {
  private container: HTMLElement;
  private callbacks: WinterSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private currentPixelRatio: number;
  private maxPixelRatio: number;
  private frameTimeEmaMs = 16.7;
  private lastDprAdjustMs = 0;

  private tree: TreeBuild;
  private snowmen: SnowmanRef[];
  private penguin: PenguinRef;
  private iceCastle: IceCastleBuild;
  private giftObjects: GiftBoxRef[] = [];
  private raycastTargets: THREE.Object3D[] = [];

  private hemiLight: THREE.HemisphereLight;
  private moonLight: THREE.DirectionalLight;
  private warmFill: THREE.PointLight;
  private treeTopLight: THREE.PointLight;
  private boxGlowLight: THREE.PointLight;
  private snowMat: THREE.ShaderMaterial;
  private lanternMat: THREE.ShaderMaterial;

  private atmosphereMode: AtmosphereMode = 'default';
  private finalUnlocked = false;
  private lastCelebrationBurst = 0;

  private glowTex: THREE.CanvasTexture;
  private bursts: BurstRecord[] = [];

  private cameraGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private downX = 0;
  private downY = 0;
  private hoveredGift: number | null = null;
  private lastHoverCheck = 0;

  private locked = true;
  private modalOpen = false;
  private disposed = false;
  private contextLost = false;
  private frameId = 0;
  private isTimeoutFrame = false;
  private startTimeMs = 0;
  private lastFrameMs = 0;
  private userHasOrbited = false;
  private shadowNeedsUpdate = true;

  constructor(
    container: HTMLElement,
    gifts: GiftItem[],
    initialOpened: ReadonlySet<number>,
    initialLocked: boolean,
    callbacks: WinterSceneCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.locked = initialLocked;
    this.isSoftwareGl = detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebGL initialization failed.';
      this.callbacks.onWebGLError(msg);
      throw err;
    }

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060b18);
    this.scene.fog = new THREE.FogExp2(0x0b1226, 0.0165);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);

    // Cap DPR cleanly to 1.75 on real GPUs (saves massive fillrate on 2x/3x screens with sharp visuals)
    this.maxPixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.currentPixelRatio = this.maxPixelRatio;

    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Freeze static shadows between box animations to avoid re-rendering depth every single frame!
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = !this.isSoftwareGl;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const initialPointScale = this.computePointScale(height, this.currentPixelRatio);

    // Procedural Arctic Twilight + Aurora + Blush Horizon PMREM reflections
    const envTex = buildArcticEnvMap(this.renderer);
    if (envTex) {
      this.scene.environment = envTex;
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.068;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.9;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 28;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.482;

    const overview = getOverviewPoseForViewport(width, height);
    this.camera.position.set(...overview.pos);
    this.controls.target.set(...overview.target);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.userHasOrbited = true;
      this.callbacks.onFirstInteract();
      this.cameraGoal = null;
    });

    // Lighting rig: cool moonlight hemisphere + warm golden directional key + subtle blush rim
    this.hemiLight = new THREE.HemisphereLight(0x88a8e8, 0x2a2335, 0.85);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xcbe0ff, 1.5);
    this.moonLight.position.set(8, 14, 9);
    this.moonLight.castShadow = !this.isSoftwareGl;
    this.moonLight.shadow.mapSize.set(1024, 1024);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 56;
    const shadowHalf = 17.5;
    this.moonLight.shadow.camera.left = -shadowHalf;
    this.moonLight.shadow.camera.right = shadowHalf;
    this.moonLight.shadow.camera.top = shadowHalf;
    this.moonLight.shadow.camera.bottom = -shadowHalf;
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.02;
    this.scene.add(this.moonLight);

    this.warmFill = new THREE.PointLight(0xffcf94, 21, 24, 1.45);
    this.warmFill.position.set(-4.5, 4.5, 5.8);
    this.scene.add(this.warmFill);

    this.treeTopLight = new THREE.PointLight(0xffdf9c, 22, 18, 1.5);
    this.treeTopLight.position.set(0, 6.7, 0);
    this.scene.add(this.treeTopLight);

    this.boxGlowLight = new THREE.PointLight(0xffd2b8, 0, 6.2, 1.6);
    this.scene.add(this.boxGlowLight);

    // Shared snow material
    const snowBumpTex = makeSnowBumpTexture();
    const sharedSnowMat = new THREE.MeshStandardMaterial({
      color: 0xf1f4fb,
      roughness: 0.84,
      metalness: 0.02,
      bumpMap: snowBumpTex,
      bumpScale: 0.018,
    });

    this.glowTex = makeGlowTexture('rgba(255,240,210,0.95)', 'rgba(244,186,202,0.38)');
    const contactShadowTex = makeGlowTexture('rgba(8,10,20,0.75)', 'rgba(8,10,20,0.28)');

    // Ground terrain (56×56 cuts vertex work in half with identical rolling drifts)
    const groundGeo = new THREE.PlaneGeometry(76, 76, 56, 56);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      gPos.setY(i, getGroundY(gPos.getX(i), gPos.getZ(i)));
    }
    gPos.needsUpdate = true;
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(groundGeo, sharedSnowMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Frosted stepping stones curving toward the Ice Palace staircase (1 InstancedMesh)
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xb7e4ff,
      roughness: 0.24,
      metalness: 0.25,
      emissive: 0x164a78,
      emissiveIntensity: 0.38,
    });
    const stoneGeo = new THREE.CylinderGeometry(0.28, 0.35, 0.08, 6);
    const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, 6);
    const stoneDummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      const sx = -2.75 - u * 2.4 + Math.sin(u * Math.PI) * 0.22;
      const sz = -2.65 - u * 1.55;
      const sy = getGroundY(sx, sz);
      stoneDummy.position.set(sx, sy + 0.015, sz);
      stoneDummy.scale.setScalar(i % 2 === 0 ? 1 : 1.15);
      stoneDummy.rotation.set(0, i * 0.65, 0);
      stoneDummy.updateMatrix();
      stoneInst.setMatrixAt(i, stoneDummy.matrix);
    }
    stoneInst.instanceMatrix.needsUpdate = true;
    stoneInst.receiveShadow = true;
    stoneInst.computeBoundingSphere();
    this.scene.add(stoneInst);

    // Night sky stars
    const starCount = 520;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.43;
      const rad = 32 + Math.random() * 28;
      starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = 3.5 + rad * Math.cos(phi);
      starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const skyStarsGeo = new THREE.BufferGeometry();
    skyStarsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.scene.add(
      new THREE.Points(
        skyStarsGeo,
        new THREE.PointsMaterial({
          size: 0.36,
          map: makeGlowTexture('rgba(255,252,244,1)', 'rgba(205,212,255,0.42)'),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.88,
        })
      )
    );

    // Falling snow particles animated purely on the GPU (zero JS loop / buffer upload!)
    const snowCount = 640;
    const snowPos = new Float32Array(snowCount * 3);
    const snowSpeed = new Float32Array(snowCount);
    const snowDrift = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 34;
      snowPos[i * 3 + 1] = Math.random() * 16;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 34;
      snowSpeed[i] = 0.52 + Math.random() * 0.72;
      snowDrift[i] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(snowSpeed, 1));
    snowGeo.setAttribute('aDrift', new THREE.BufferAttribute(snowDrift, 1));
    this.snowMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: makeGlowTexture('rgba(255,255,255,0.95)', 'rgba(235,244,255,0.38)') },
        uTime: { value: 0 },
        uScale: { value: initialPointScale },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float aSpeed;
        attribute float aDrift;
        uniform float uTime;
        uniform float uScale;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * aSpeed, 16.0) - 0.25;
          p.x += sin(uTime * 0.55 + aDrift) * 0.48;
          p.z += cos(uTime * 0.45 + aDrift) * 0.32;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(0.145 * uScale / max(0.5, -mvPosition.z), 1.4, 28.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(tex.rgb, tex.a * 0.86);
        }
      `,
    });
    const snowPoints = new THREE.Points(snowGeo, this.snowMat);
    snowPoints.frustumCulled = false;
    this.scene.add(snowPoints);

    // Dreamy drifting warm-rose & champagne fairy lantern motes animated purely on the GPU!
    const lanternCount = 26;
    const lanternPos = new Float32Array(lanternCount * 3);
    const lanternCols = new Float32Array(lanternCount * 3);
    const lanternPhase = new Float32Array(lanternCount);
    const lanternSpeed = new Float32Array(lanternCount);
    const cGold = new THREE.Color(0xffe09c);
    const cBlush = new THREE.Color(0xf7b8ca);
    for (let i = 0; i < lanternCount; i++) {
      const a = (i / lanternCount) * Math.PI * 2 + Math.random() * 0.3;
      const r = 4.2 + Math.random() * 7.8;
      lanternPos[i * 3] = Math.cos(a) * r;
      lanternPos[i * 3 + 1] = 1.0 + Math.random() * 3.8;
      lanternPos[i * 3 + 2] = Math.sin(a) * r;
      const col = i % 3 === 0 ? cBlush : cGold;
      lanternCols[i * 3] = col.r;
      lanternCols[i * 3 + 1] = col.g;
      lanternCols[i * 3 + 2] = col.b;
      lanternPhase[i] = Math.random() * Math.PI * 2;
      lanternSpeed[i] = 0.55 + Math.random() * 0.65;
    }
    const lanternGeo = new THREE.BufferGeometry();
    lanternGeo.setAttribute('position', new THREE.BufferAttribute(lanternPos, 3));
    lanternGeo.setAttribute('aColor', new THREE.BufferAttribute(lanternCols, 3));
    lanternGeo.setAttribute('aPhase', new THREE.BufferAttribute(lanternPhase, 1));
    lanternGeo.setAttribute('aSpeed', new THREE.BufferAttribute(lanternSpeed, 1));
    this.lanternMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: makeGlowTexture('rgba(255,250,245,0.95)', 'rgba(255,208,218,0.45)') },
        uTime: { value: 0 },
        uScale: { value: initialPointScale },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aPhase;
        attribute float aSpeed;
        uniform float uTime;
        uniform float uScale;
        varying vec3 vColor;
        void main() {
          vColor = aColor;
          vec3 p = position;
          p.x += sin(uTime * aSpeed * 0.4 + aPhase) * 0.35;
          p.y += sin(uTime * aSpeed + aPhase) * 0.28;
          p.z += cos(uTime * aSpeed * 0.35 + aPhase) * 0.35;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(0.32 * uScale / max(0.5, -mvPosition.z), 2.0, 56.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(tex.rgb * vColor, tex.a * 0.72);
        }
      `,
    });
    const lanternPoints = new THREE.Points(lanternGeo, this.lanternMat);
    lanternPoints.frustumCulled = false;
    this.scene.add(lanternPoints);

    // Distant snow-dusted pines merged into 9 InstancedMeshes (cuts ~330 draw calls!)
    this.buildDistantPines(sharedSnowMat);

    // Hero Christmas tree (instanced boughs/ornaments + GPU twinkling fairy lights)
    this.tree = buildChristmasTree(sharedSnowMat, maxAniso, initialPointScale);
    this.scene.add(this.tree.group);

    // Classic snowmen + waving penguin
    this.snowmen = buildSnowmen(sharedSnowMat);
    this.snowmen.forEach((s) => this.scene.add(s.root));
    this.penguin = buildPenguin(sharedSnowMat);
    this.scene.add(this.penguin.root);

    // Frozen North Mountain Ice Palace (instanced shards/staircase + GPU frost motes)
    this.iceCastle = buildIceCastle(sharedSnowMat, maxAniso, initialPointScale);
    this.scene.add(this.iceCastle.group);

    // Interactive wrapped gift boxes + lightweight proxy raycast target cache
    this.finalUnlocked = isFinalGiftUnlocked(initialOpened, gifts.length);
    gifts.forEach((gift, idx) => {
      const box = buildGiftBox(gift, idx, gifts.length, this.glowTex, contactShadowTex, maxAniso);
      if (box.isFinal) {
        box.isLockedFinal = !this.finalUnlocked;
      }
      if (initialOpened.has(idx)) {
        box.isOpen = true;
        box.openProgress = 1;
      }
      this.giftObjects.push(box);
      this.scene.add(box.root);
      box.root.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const geo = (child as THREE.Mesh).geometry;
          if (geo && geo.type === 'BoxGeometry') {
            this.raycastTargets.push(child);
          }
        }
      });
    });

    // Pre-warm shaders on GPU devices only
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private computePointScale(height: number, pixelRatio: number): number {
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    return (height * pixelRatio) / (2 * Math.tan(fovRad * 0.5));
  }

  private updatePointScales(height: number, pixelRatio: number): void {
    const scale = this.computePointScale(height, pixelRatio);
    this.snowMat.uniforms.uScale.value = scale;
    this.lanternMat.uniforms.uScale.value = scale;
    this.tree.fairyHaloMat.uniforms.uScale.value = scale;
    this.iceCastle.moteMat.uniforms.uScale.value = scale;
  }

  private buildDistantPines(sharedSnowMat: THREE.MeshStandardMaterial): void {
    const bgPineMat = new THREE.MeshStandardMaterial({ color: 0x0d2b22, roughness: 0.92 });
    const bgTrunkMat = new THREE.MeshStandardMaterial({ color: 0x382216, roughness: 0.95 });
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.15, 7);

    const makeFlutedTierGeo = (rad: number, h: number, lobes: number, twist: number, snow = false) => {
      const geo = new THREE.ConeGeometry(rad, h, lobes * 3, 2, snow);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const r = Math.hypot(vx, vz);
        if (r < 0.001) continue;
        const u = Math.min(1, Math.max(0, (vy + h * 0.5) / h));
        const ang = Math.atan2(vz, vx);
        const wave = Math.cos(ang * lobes + twist) * 0.16;
        const rim = Math.pow(1 - u, 1.15);
        const scale = 1 + wave * rim;
        pos.setX(i, vx * scale);
        pos.setZ(i, vz * scale);
        pos.setY(i, vy - rim * Math.max(0, wave) * (snow ? 0.25 : 0.45));
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    };

    const tierGeos = [0, 1, 2, 3].map((tier) => {
      const rad = 1.48 - tier * 0.28;
      const h = 1.65 - tier * 0.18;
      const lobes = 7 - Math.floor(tier / 2);
      const twist = tier * 0.8;
      return {
        y: 1.2 + tier * 0.92,
        cone: makeFlutedTierGeo(rad, h, lobes, twist, false),
        cap: makeFlutedTierGeo(rad * 0.94, h * 0.58, lobes, twist, true),
        capY: 1.2 + tier * 0.92 + h * 0.23,
      };
    });

    const placements: Array<{ x: number; y: number; z: number; s: number }> = [];
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const dist = 14.5 + Math.random() * 9.5;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;
      const inCastleClearing = Math.hypot(px + 7.6, pz + 8.8) < 7.2;
      const inStairPath = Math.hypot(px + 5.2, pz + 4.3) < 3.5;
      const inCameraCorridor = pz > 4.2 && Math.abs(px) < 7.8;
      if (!inCastleClearing && !inStairPath && !inCameraCorridor) {
        placements.push({ x: px, y: getGroundY(px, pz), z: pz, s: 0.82 + Math.random() * 0.62 });
      }
    }
    placements.push({ x: -14.2, y: getGroundY(-14.2, -9.8), z: -9.8, s: 1.15 });
    placements.push({ x: -1.6, y: getGroundY(-1.6, -13.6), z: -13.6, s: 1.04 });

    const count = placements.length;
    const dummy = new THREE.Object3D();

    const trunkInst = new THREE.InstancedMesh(trunkGeo, bgTrunkMat, count);
    placements.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 0.52 * p.s, p.z);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    this.scene.add(trunkInst);

    tierGeos.forEach((t) => {
      const coneInst = new THREE.InstancedMesh(t.cone, bgPineMat, count);
      const capInst = new THREE.InstancedMesh(t.cap, sharedSnowMat, count);
      placements.forEach((p, i) => {
        dummy.scale.setScalar(p.s);
        dummy.position.set(p.x, p.y + t.y * p.s, p.z);
        dummy.updateMatrix();
        coneInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, p.y + t.capY * p.s, p.z);
        dummy.updateMatrix();
        capInst.setMatrixAt(i, dummy.matrix);
      });
      coneInst.instanceMatrix.needsUpdate = true;
      coneInst.computeBoundingSphere();
      coneInst.receiveShadow = true;
      capInst.instanceMatrix.needsUpdate = true;
      capInst.computeBoundingSphere();
      this.scene.add(coneInst, capInst);
    });
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = (): void => {
    if (!document.hidden) {
      this.lastFrameMs = performance.now();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.shadowNeedsUpdate = true;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.downX = e.clientX;
    this.downY = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.locked || this.modalOpen) return;
    const moved = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
    if (moved > 8) return;
    const idx = this.getHitGiftIndex(e.clientX, e.clientY);
    if (idx !== null) {
      this.callbacks.onSelectGift(idx);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' || this.locked || this.modalOpen) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 50) return;
    this.lastHoverCheck = now;
    const idx = this.getHitGiftIndex(e.clientX, e.clientY);
    this.hoveredGift = idx;
    this.renderer.domElement.style.cursor = idx !== null ? 'pointer' : 'grab';
  };

  private getHitGiftIndex(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.raycastTargets, false);
    if (hits.length === 0) return null;
    const idx = hits[0].object.userData.giftIndex;
    return typeof idx === 'number' ? idx : null;
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.maxPixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.currentPixelRatio = Math.min(this.currentPixelRatio, this.maxPixelRatio);
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.updatePointScales(height, this.currentPixelRatio);
    if (!this.userHasOrbited && !this.modalOpen) {
      const p = getOverviewPoseForViewport(width, height);
      this.camera.position.set(...p.pos);
      this.controls.target.set(...p.target);
      this.controls.update();
    }
  };

  private spawnBurst(origin: THREE.Vector3, accentColor = 0xf4b6c7, count = 52, spread = 3.2): void {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffe19c),
      new THREE.Color(0xf7b8ca),
      new THREE.Color(0xffffff),
      new THREE.Color(accentColor),
    ];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * spread;
      velocities[i * 3] = Math.cos(ang) * spd * 0.65;
      velocities[i * 3 + 1] = 2.2 + Math.random() * 2.8;
      velocities[i * 3 + 2] = Math.sin(ang) * spd * 0.65;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.22,
      map: this.glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.bursts.push({ points, geo, mat, velocities, age: 0, life: 1.8 });
  }

  public setLocked(locked: boolean): void {
    this.locked = locked;
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
  }

  public focusPreset(preset: 'overview' | 'castle' | 'penguin'): void {
    this.callbacks.onFirstInteract();
    if (preset === 'castle') {
      const p = getCastlePresetPose();
      this.cameraGoal = {
        pos: new THREE.Vector3(...p.pos),
        target: new THREE.Vector3(...p.target),
      };
    } else if (preset === 'penguin') {
      const p = getPenguinPresetPose();
      this.cameraGoal = {
        pos: new THREE.Vector3(...p.pos),
        target: new THREE.Vector3(...p.target),
      };
    } else {
      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      const p = getOverviewPoseForViewport(width, height);
      this.cameraGoal = {
        pos: new THREE.Vector3(...p.pos),
        target: new THREE.Vector3(...p.target),
      };
    }
  }

  public focusAndOpenGift(index: number, triggerOpen: boolean): void {
    this.callbacks.onFirstInteract();
    const obj = this.giftObjects[index];
    if (!obj) return;

    _scratchDir.set(obj.root.position.x, 0, obj.root.position.z).normalize();

    this.cameraGoal = {
      pos: new THREE.Vector3(
        obj.root.position.x + _scratchDir.x * 2.75,
        obj.baseY + obj.h * 0.65 + 1.55,
        obj.root.position.z + _scratchDir.z * 2.75
      ),
      target: new THREE.Vector3(
        obj.root.position.x,
        obj.baseY + obj.h * 0.65,
        obj.root.position.z
      ),
    };

    if (triggerOpen && !obj.isOpen) {
      obj.isOpen = true;
      this.shadowNeedsUpdate = true;
      this.boxGlowLight.position.set(obj.root.position.x, obj.baseY + obj.h + 0.5, obj.root.position.z);
      this.boxGlowLight.intensity = 11;
      this.spawnBurst(
        new THREE.Vector3(obj.root.position.x, obj.baseY + obj.h, obj.root.position.z),
        obj.accentHex,
        58,
        3.2
      );
    }
  }

  public setGift9Unlocked(unlocked: boolean): void {
    const prev = this.finalUnlocked;
    this.finalUnlocked = unlocked;
    const finalBox = this.giftObjects.find((g) => g.isFinal);
    if (!finalBox) return;
    finalBox.isLockedFinal = !unlocked;
    if (unlocked && !prev && !finalBox.isOpen) {
      this.spawnBurst(
        new THREE.Vector3(finalBox.root.position.x, finalBox.baseY + finalBox.h + 0.15, finalBox.root.position.z),
        0xffe4a0,
        74,
        3.6
      );
      this.boxGlowLight.position.set(
        finalBox.root.position.x,
        finalBox.baseY + finalBox.h + 0.7,
        finalBox.root.position.z
      );
      this.boxGlowLight.intensity = 15;
    }
  }

  public setAtmosphereMode(mode: AtmosphereMode): void {
    this.atmosphereMode = mode;
    if (mode === 'finale') {
      const p = getFinalePresetPose();
      this.cameraGoal = {
        pos: new THREE.Vector3(...p.pos),
        target: new THREE.Vector3(...p.target),
      };
    } else if (mode === 'celebration') {
      this.playFinalCelebration();
    }
  }

  public playUnlockCelebration(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const end = getOverviewPoseForViewport(width, height);
    this.camera.position.set(end.pos[0], end.pos[1] + 1.15, end.pos[2] + 2.8);
    this.controls.update();
    this.cameraGoal = {
      pos: new THREE.Vector3(...end.pos),
      target: new THREE.Vector3(...end.target),
    };
    window.setTimeout(() => {
      if (!this.disposed) {
        this.spawnBurst(
          new THREE.Vector3(0, this.tree.baseGroundY + 6.38, 0),
          0xf4b6c7,
          76,
          4.5
        );
      }
    }, 220);
  }

  public playFinalCelebration(): void {
    this.focusPreset('overview');
    this.spawnBurst(
      new THREE.Vector3(0, this.tree.baseGroundY + 6.38, 0),
      0xf4b6c7,
      96,
      5.2
    );
    window.setTimeout(() => {
      if (!this.disposed) {
        this.spawnBurst(new THREE.Vector3(-4.2, 4.4, -3.5), 0xffe4a0, 62, 4.2);
      }
    }, 260);
    window.setTimeout(() => {
      if (!this.disposed) {
        this.spawnBurst(new THREE.Vector3(3.6, 3.8, 1.5), 0xf7b8ca, 58, 3.8);
      }
    }, 520);
  }

  public resetAllBoxes(): void {
    this.finalUnlocked = false;
    this.atmosphereMode = 'default';
    this.giftObjects.forEach((g) => {
      g.isOpen = false;
      g.openProgress = 0;
      g.isLockedFinal = g.isFinal;
      g.lidPivot.rotation.x = 0;
      g.lidPivot.position.y = g.h;
      g.innerGlowMat.opacity = 0;
      g.innerSprite.material.opacity = 0;
      g.openedSparkle.material.opacity = 0;
    });
    this.boxGlowLight.intensity = 0;
    this.shadowNeedsUpdate = true;
    this.focusPreset('overview');
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.isTimeoutFrame = false;
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.isTimeoutFrame = true;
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
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.isTimeoutFrame = true;
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.isTimeoutFrame = true;
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.isTimeoutFrame = true;
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const now = performance.now();
    this.startTimeMs = now;
    this.lastFrameMs = now;
    this.tick();
  }

  private adaptQualityIfSlow(rawFrameMs: number, now: number): void {
    if (this.isSoftwareGl || document.hidden || rawFrameMs > 120) return;
    this.frameTimeEmaMs = this.frameTimeEmaMs * 0.92 + rawFrameMs * 0.08;
    if (now - this.lastDprAdjustMs < 1800) return;

    if (this.frameTimeEmaMs > 26 && this.currentPixelRatio > 1.0) {
      const next = this.currentPixelRatio > 1.35 ? 1.25 : 1.0;
      if (next < this.currentPixelRatio) {
        this.currentPixelRatio = next;
        this.lastDprAdjustMs = now;
        this.renderer.setPixelRatio(this.currentPixelRatio);
        const h = Math.max(1, this.container.clientHeight || window.innerHeight);
        this.updatePointScales(h, this.currentPixelRatio);
      }
    }
  }

  private tick(): void {
    if (this.disposed) return;
    if (this.contextLost) {
      this.scheduleNextFrame();
      return;
    }

    const now = performance.now();
    const rawFrameMs = now - this.lastFrameMs;
    const dt = Math.min(rawFrameMs / 1000, 0.05);
    this.lastFrameMs = now;
    const elapsed = (now - this.startTimeMs) / 1000;

    this.adaptQualityIfSlow(rawFrameMs, now);

    // Silky exponential damped camera glide
    if (this.cameraGoal) {
      const f = 1 - Math.exp(-4.6 * dt);
      this.camera.position.lerp(this.cameraGoal.pos, f);
      this.controls.target.lerp(this.cameraGoal.target, f);
      if (
        this.camera.position.distanceTo(this.cameraGoal.pos) < 0.04 &&
        this.controls.target.distanceTo(this.cameraGoal.target) < 0.04
      ) {
        this.cameraGoal = null;
      }
    }
    this.controls.update();

    // Update GPU shader uniforms (O(1) cost — zero CPU loops or buffer uploads!)
    this.tree.fairyBulbMat.uniforms.uTime.value = elapsed;
    this.tree.fairyHaloMat.uniforms.uTime.value = elapsed;
    this.iceCastle.auroraMat.uniforms.uTime.value = elapsed;
    this.iceCastle.moteMat.uniforms.uTime.value = elapsed;
    this.snowMat.uniforms.uTime.value = elapsed;
    this.lanternMat.uniforms.uTime.value = elapsed;

    // Smooth atmosphere lighting transition (default / cozy / finale / celebration)
    const lightLerp = 1 - Math.exp(-2.8 * dt);
    let targetHemi = 0.85;
    let targetMoon = 1.5;
    let targetWarm = 21;
    let targetWarmColorHex = 0xffcf94;
    let targetTreeBase = 21;
    let targetExposure = 1.18;
    let targetFog = 0.0165;

    if (this.atmosphereMode === 'cozy') {
      targetHemi = 0.62;
      targetMoon = 0.92;
      targetWarm = 34;
      targetWarmColorHex = 0xffa858;
      targetTreeBase = 26;
      targetExposure = 1.22;
      targetFog = 0.0185;
    } else if (this.atmosphereMode === 'finale') {
      targetHemi = 0.34;
      targetMoon = 0.52;
      targetWarm = 16;
      targetWarmColorHex = 0xffc67c;
      targetTreeBase = 34;
      targetExposure = 1.15;
      targetFog = 0.0195;
    } else if (this.atmosphereMode === 'celebration') {
      targetHemi = 0.78;
      targetMoon = 1.32;
      targetWarm = 36;
      targetWarmColorHex = 0xffcf8a;
      targetTreeBase = 38;
      targetExposure = 1.26;
      targetFog = 0.0148;
      if (elapsed - this.lastCelebrationBurst > 2.2) {
        this.lastCelebrationBurst = elapsed;
        const angle = Math.random() * Math.PI * 2;
        const radius = 1.8 + Math.random() * 3.8;
        this.spawnBurst(
          new THREE.Vector3(Math.cos(angle) * radius, 3.6 + Math.random() * 2.5, Math.sin(angle) * radius),
          Math.random() > 0.5 ? 0xf7b8ca : 0xffe4a0,
          44,
          3.4
        );
      }
    }

    this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * lightLerp;
    this.moonLight.intensity += (targetMoon - this.moonLight.intensity) * lightLerp;
    this.warmFill.intensity += (targetWarm - this.warmFill.intensity) * lightLerp;
    this.warmFill.color.lerp(new THREE.Color(targetWarmColorHex), lightLerp);
    this.renderer.toneMappingExposure += (targetExposure - this.renderer.toneMappingExposure) * lightLerp;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density += (targetFog - this.scene.fog.density) * lightLerp;
    }

    // Faceted Bethlehem star gentle turn & radiant halo pulse
    this.tree.starMesh.rotation.y = Math.sin(elapsed * 0.52) * 0.48;
    const starScale = (this.atmosphereMode === 'finale' || this.atmosphereMode === 'celebration' ? 2.85 : 2.4) + Math.sin(elapsed * 2.0) * 0.22;
    this.tree.starHalo.scale.set(starScale, starScale, 1);
    this.treeTopLight.intensity = targetTreeBase + Math.sin(elapsed * 2.2) * 3.5;
    if (this.boxGlowLight.intensity > 0.05) {
      this.boxGlowLight.intensity *= Math.exp(-0.45 * dt);
    }

    // Snowmen winter sway
    for (let i = 0; i < this.snowmen.length; i++) {
      const sm = this.snowmen[i];
      sm.root.rotation.z = Math.sin(elapsed * 1.1 + sm.phase) * 0.025;
    }

    // Penguin cheerful wave, head bob & personal flurry cloud snow
    this.penguin.waveArm.rotation.z = Math.sin(elapsed * 4.2) * 0.26;
    this.penguin.headGroup.rotation.z = Math.sin(elapsed * 1.8) * 0.06;
    this.penguin.cloudGroup.position.y = 2.52 + Math.sin(elapsed * 2.1) * 0.07;
    this.penguin.cloudGroup.rotation.y = elapsed * 0.25;
    const fp = this.penguin.flurryGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) {
      let fy = fp.getY(i) - dt * 0.65;
      if (fy < -1.55) fy = 0;
      fp.setY(i, fy);
    }
    fp.needsUpdate = true;

    // Ice Palace animations
    this.iceCastle.spireStar.rotation.y = elapsed * 0.65;
    this.iceCastle.chandelier.rotation.y = elapsed * 0.28;
    this.iceCastle.castleLight.intensity = 18 + Math.sin(elapsed * 1.7) * 2.8;
    this.iceCastle.violetLight.intensity = 11 + Math.cos(elapsed * 1.2) * 2.2;
    this.iceCastle.stairEdgeMat.opacity = 0.58 + Math.sin(elapsed * 2.3) * 0.2;

    // Gift box hover wiggle + spring-hinged lid animation + opened sparkles + Gift 9 aura
    let anyLidAnimating = false;
    for (let i = 0; i < this.giftObjects.length; i++) {
      const g = this.giftObjects[i];
      const targetHover = this.hoveredGift === g.index && !g.isOpen ? 1 : 0;
      g.hoverAmount += (targetHover - g.hoverAmount) * Math.min(1, dt * 8);

      if (g.isFinal && g.lockHaloMat && g.lockBeacon) {
        if (g.isOpen) {
          g.lockHaloMat.color.setHex(0xffe29a);
          g.lockHaloMat.opacity = 0.24 + Math.sin(elapsed * 2.1) * 0.08;
          g.lockBeacon.material.opacity = 0.16;
        } else if (g.isLockedFinal) {
          g.lockHaloMat.color.setHex(0xcfe4ff);
          g.lockHaloMat.opacity = 0.18 + Math.sin(elapsed * 1.6) * 0.08;
          g.lockBeacon.material.color.setHex(0xcfe4ff);
          g.lockBeacon.material.opacity = 0.14 + Math.sin(elapsed * 1.6) * 0.06;
        } else {
          g.lockHaloMat.color.setHex(0xffe096);
          g.lockHaloMat.opacity = 0.42 + Math.sin(elapsed * 3.4) * 0.2;
          g.lockBeacon.material.color.setHex(0xffe096);
          g.lockBeacon.material.opacity = 0.46 + Math.sin(elapsed * 2.8) * 0.18;
          const bScale = 1.9 + Math.sin(elapsed * 2.6) * 0.26;
          g.lockBeacon.scale.set(bScale, bScale, 1);
        }
      }

      if (!g.isOpen) {
        // Noticeable, playful idle shaking: each gift has its own irregular-looking
        // rhythm, with little bursts of faster wobbling between calmer moments.
        const phase = g.index * 1.73;
        const burstWave = Math.max(0, Math.sin(elapsed * 1.35 + phase));
        const shakeBurst = Math.pow(burstWave, 5);
        const fastWobble = Math.sin(elapsed * (10.5 + (g.index % 3) * 1.8) + phase * 2.1);
        const sideWobble = Math.cos(elapsed * (8.2 + (g.index % 4) * 1.35) + phase * 1.4);
        const idleBounce =
          Math.sin(elapsed * 3.1 + phase) * 0.025 +
          shakeBurst * (0.035 + Math.abs(fastWobble) * 0.035);
        const idleWiggle =
          Math.sin(elapsed * 4.2 + phase) * 0.025 +
          fastWobble * shakeBurst * 0.105;
        g.root.position.y = g.baseY + idleBounce + g.hoverAmount * 0.07;
        g.root.scale.setScalar(1 + shakeBurst * 0.025 + g.hoverAmount * 0.05);
        g.root.rotation.x = sideWobble * shakeBurst * 0.075;
        g.root.rotation.y = fastWobble * shakeBurst * 0.09;
        g.root.rotation.z = idleWiggle + g.hoverAmount * Math.sin(elapsed * 12 + phase) * 0.055;
        g.baseRingMat.opacity =
          (g.isFinal && !g.isLockedFinal ? 0.42 : 0.24) +
          Math.sin(elapsed * 2.5 + g.index) * 0.11 +
          g.hoverAmount * 0.28;
        g.openedSparkle.material.opacity = 0;
      } else {
        g.root.position.y = g.baseY;
        g.root.scale.setScalar(1);
        g.root.rotation.set(0, 0, 0);
        g.baseRingMat.opacity = 0.14;
        if (g.openProgress < 1) {
          g.openProgress = Math.min(1, g.openProgress + dt * 1.35);
          anyLidAnimating = true;
        }
        const eased = easeOutBack(g.openProgress);
        g.lidPivot.rotation.x = -eased * 2.25;
        g.lidPivot.position.y = g.h + Math.sin(g.openProgress * Math.PI) * 0.34;
        g.innerGlowMat.opacity = Math.min(0.92, g.openProgress * 1.3);
        g.innerSprite.material.opacity =
          Math.min(0.76, g.openProgress * 1.1) *
          (0.86 + Math.sin(elapsed * 3.1 + g.index) * 0.14);
        g.openedSparkle.position.y = g.h + 0.62 + Math.sin(elapsed * 2.2 + g.index * 1.3) * 0.09;
        g.openedSparkle.material.opacity =
          Math.min(0.56, g.openProgress * 0.7) * (0.72 + Math.sin(elapsed * 3.6 + g.index) * 0.28);
      }
    }

    if (!this.isSoftwareGl && (this.shadowNeedsUpdate || anyLidAnimating)) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowNeedsUpdate = false;
    }

    // Sparkle particle bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      const bp = b.geo.attributes.position as THREE.BufferAttribute;
      const arr = bp.array as Float32Array;
      const vel = b.velocities;
      for (let j = 0; j < vel.length; j += 3) {
        vel[j + 1] -= 3.8 * dt;
        arr[j] += vel[j] * dt;
        arr[j + 1] += vel[j + 1] * dt;
        arr[j + 2] += vel[j + 2] * dt;
      }
      bp.needsUpdate = true;
      b.mat.opacity = Math.max(0, 1 - b.age / b.life);
      if (b.age >= b.life) {
        this.scene.remove(b.points);
        b.geo.dispose();
        b.mat.dispose();
        this.bursts.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutFrame) {
      window.clearTimeout(this.frameId);
    } else {
      cancelAnimationFrame(this.frameId);
    }

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.controls.dispose();

    this.bursts.forEach((b) => {
      this.scene.remove(b.points);
      b.geo.dispose();
      b.mat.dispose();
    });
    this.bursts = [];

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      const geo = (obj as THREE.Mesh).geometry;
      if (geo && !disposedGeos.has(geo)) {
        disposedGeos.add(geo);
        geo.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (mat) {
        const arr = Array.isArray(mat) ? mat : [mat];
        arr.forEach((m) => {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        });
      }
    });

    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
