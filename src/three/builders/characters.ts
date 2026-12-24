import * as THREE from 'three';
import { getGroundY } from '../../utils/giftLogic';
import { makeGlowTexture } from '../textures';

export interface SnowmanRef {
  root: THREE.Group;
  phase: number;
}

export interface PenguinRef {
  root: THREE.Group;
  headGroup: THREE.Group;
  waveArm: THREE.Group;
  cloudGroup: THREE.Group;
  flurryGeo: THREE.BufferGeometry;
}

interface SnowmanOptions {
  scale?: number;
  scarfColor?: number;
  hat?: 'tophat' | 'earmuffs' | 'beanie';
  hatColor?: number;
  accentColor?: number;
}

export function buildSnowmen(sharedSnowMat: THREE.MeshStandardMaterial): SnowmanRef[] {
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.75 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xef6c22, roughness: 0.62 });
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.92 });
  const list: SnowmanRef[] = [];

  const createSnowman = (x: number, z: number, rotY: number, opts: SnowmanOptions = {}) => {
    const {
      scale = 1,
      scarfColor = 0xb51f32,
      hat = 'tophat',
      hatColor = 0x1f222a,
      accentColor = 0xdfe6ee,
    } = opts;

    const root = new THREE.Group();
    const gy = getGroundY(x, z);
    root.position.set(x, gy - 0.04, z);
    root.rotation.y = rotY;
    root.scale.setScalar(scale);

    const baseBall = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 16), sharedSnowMat);
    baseBall.position.y = 0.48;
    baseBall.scale.set(1.04, 0.9, 1.04);
    baseBall.castShadow = true;
    baseBall.receiveShadow = true;
    root.add(baseBall);

    const midBall = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), sharedSnowMat);
    midBall.position.y = 1.18;
    midBall.scale.set(1, 0.94, 1);
    midBall.castShadow = true;
    midBall.receiveShadow = true;
    root.add(midBall);

    const headBall = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), sharedSnowMat);
    headBall.position.y = 1.76;
    headBall.castShadow = true;
    root.add(headBall);

    for (let b = 0; b < 3; b++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), coalMat);
      btn.position.set(0, 1.36 - b * 0.17, 0.4 - Math.abs(b - 1) * 0.02);
      root.add(btn);
    }

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), coalMat);
      eye.position.set(side * 0.1, 1.84, 0.26);
      root.add(eye);
    }

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.28, 12), carrotMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.76, 0.36);
    nose.castShadow = true;
    root.add(nose);

    for (let p = -2; p <= 2; p++) {
      const sm = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), coalMat);
      sm.position.set(p * 0.055, 1.66 + p * p * 0.011, 0.275 - Math.abs(p) * 0.015);
      root.add(sm);
    }

    const scarfMat = new THREE.MeshStandardMaterial({ color: scarfColor, roughness: 0.88 });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.068, 10, 22), scarfMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.5;
    root.add(collar);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.055), scarfMat);
    tail.position.set(0.22, 1.29, 0.24);
    tail.rotation.z = 0.22;
    tail.rotation.x = -0.22;
    root.add(tail);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.68, 6), twigMat);
      arm.position.set(side * 0.62, 1.32, 0);
      arm.rotation.z = -side * (1.05 + (side === 1 ? 0.14 : 0));
      arm.castShadow = true;
      root.add(arm);

      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.2, 5), twigMat);
      finger.position.set(side * 0.85, 1.48, 0.02);
      finger.rotation.z = -side * 0.52;
      root.add(finger);
    }

    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.82 });
    const accMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.8 });
    if (hat === 'tophat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 20), hatMat);
      brim.position.y = 2.02;
      brim.castShadow = true;
      root.add(brim);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.21, 0.38, 18), hatMat);
      crown.position.y = 2.22;
      crown.castShadow = true;
      root.add(crown);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.216, 0.07, 18), scarfMat);
      band.position.y = 2.08;
      root.add(band);
    } else if (hat === 'earmuffs') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.028, 8, 22, Math.PI), hatMat);
      band.position.y = 1.79;
      root.add(band);
      for (const side of [-1, 1]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 12), accMat);
        puff.scale.set(0.65, 1, 1);
        puff.position.set(side * 0.31, 1.78, 0);
        root.add(puff);
      }
    } else {
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.315, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hatMat
      );
      beanie.position.y = 1.81;
      root.add(beanie);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.055, 8, 20), accMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = 1.9;
      root.add(cuff);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), accMat);
      pom.position.y = 2.18;
      root.add(pom);
    }

    list.push({ root, phase: Math.random() * Math.PI * 2 });
  };

  createSnowman(-4.45, 2.15, 0.54, {
    scale: 1.0,
    scarfColor: 0xb51f32,
    hat: 'tophat',
    hatColor: 0x1d2028,
  });
  // Subtle blush-rose earmuffs & scarf on the middle winter snowman
  createSnowman(4.95, -0.75, -1.05, {
    scale: 0.78,
    scarfColor: 0xd98fa4,
    hat: 'earmuffs',
    hatColor: 0xf4e3e8,
    accentColor: 0xf2b6c6,
  });
  createSnowman(3.45, -3.55, -0.45, {
    scale: 0.9,
    scarfColor: 0xc28a3d,
    hat: 'beanie',
    hatColor: 0x26487a,
    accentColor: 0xf0e9dc,
  });

  return list;
}

/** An original waving penguin in a red bobble hat. */
export function buildPenguin(sharedSnowMat: THREE.MeshStandardMaterial): PenguinRef {
  const mat = (color: number, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness });
  const navy = mat(0x1b2540), belly = mat(0xf7f3ea), orange = mat(0xf08a24), black = mat(0x0c0d10, 0.3);
  const red = mat(0xc22038), trim = mat(0xf6efe4);
  const root = new THREE.Group();
  const x = 3.85, z = 2.55;
  root.position.set(x, getGroundY(x, z), z);
  root.rotation.y = -0.3;

  const ball = (parent: THREE.Object3D, r: number, m: THREE.Material, px: number, py: number, pz: number, sx = 1, sy = 1, sz = 1) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 18), m);
    mesh.position.set(px, py, pz);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  ball(root, 0.46, navy, 0, 0.6, 0, 1, 1.22, 0.92);
  ball(root, 0.38, belly, 0, 0.54, 0.14, 0.95, 1.18, 0.82);
  for (const side of [-1, 1]) ball(root, 0.15, orange, side * 0.2, 0.06, 0.22, 1, 0.45, 1.5);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.28, 0);
  root.add(headGroup);
  ball(headGroup, 0.32, navy, 0, 0, 0);
  for (const side of [-1, 1]) {
    ball(headGroup, 0.13, belly, side * 0.1, 0.0, 0.22, 1, 1.15, 0.6);
    ball(headGroup, 0.04, black, side * 0.1, 0.04, 0.31);
  }
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 14), orange);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, -0.07, 0.38);
  headGroup.add(beak);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.335, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.36), red);
  hat.position.y = 0.04;
  headGroup.add(hat);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 26), trim);
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.2;
  headGroup.add(brim);
  ball(headGroup, 0.1, trim, 0, 0.42, 0);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.07, 10, 26), red);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.05;
  root.add(scarf);

  ball(root, 0.24, navy, -0.47, 0.68, 0, 0.35, 1.3, 0.7).rotation.z = -0.35;
  const waveArm = new THREE.Group();
  waveArm.position.set(0.4, 0.92, 0);
  root.add(waveArm);
  ball(waveArm, 0.24, navy, 0.2, 0.14, 0, 1.3, 0.38, 0.7).rotation.z = 0.6;

  const cloudGroup = new THREE.Group();
  cloudGroup.position.set(0, 2.52, 0);
  root.add(cloudGroup);
  const flurryArr = new Float32Array(26 * 3);
  for (let i = 0; i < 26; i++) {
    flurryArr[i * 3] = (Math.random() - 0.5) * 0.9;
    flurryArr[i * 3 + 1] = -Math.random() * 1.45;
    flurryArr[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
  }
  const flurryGeo = new THREE.BufferGeometry();
  flurryGeo.setAttribute('position', new THREE.BufferAttribute(flurryArr, 3));
  cloudGroup.add(new THREE.Points(flurryGeo, new THREE.PointsMaterial({
    size: 0.075, map: makeGlowTexture('rgba(255,255,255,0.95)', 'rgba(180,235,255,0.45)'),
    transparent: true, depthWrite: false, opacity: 0.9,
  })));

  return { root, headGroup, waveArm, cloudGroup, flurryGeo };
}
