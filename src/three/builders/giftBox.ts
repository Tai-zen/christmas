import * as THREE from 'three';
import type { GiftItem } from '../../data/gifts';
import { getGiftPlacement, getGroundY } from '../../utils/giftLogic';
import { makeTagTexture } from '../textures';

export interface GiftBoxRef {
  index: number;
  root: THREE.Group;
  lidPivot: THREE.Group;
  innerGlowMat: THREE.MeshBasicMaterial;
  innerSprite: THREE.Sprite;
  openedSparkle: THREE.Sprite;
  baseRing: THREE.Mesh;
  baseRingMat: THREE.MeshBasicMaterial;
  lockHaloMat: THREE.MeshBasicMaterial | null;
  lockBeacon: THREE.Sprite | null;
  w: number;
  h: number;
  d: number;
  isFinal: boolean;
  isLockedFinal: boolean;
  isOpen: boolean;
  openProgress: number;
  hoverAmount: number;
  baseY: number;
  accentHex: number;
}

export function buildGiftBox(
  gift: GiftItem,
  index: number,
  total: number,
  glowTex: THREE.CanvasTexture,
  contactShadowTex: THREE.CanvasTexture,
  maxAnisotropy: number
): GiftBoxRef {
  const { box, ribbon, tagAccent, w, h, d } = gift.style;
  const isFinal = gift.type === 'finale' || (total >= 7 && index === total - 1);

  const root = new THREE.Group();
  root.userData.giftIndex = index;

  const placement = getGiftPlacement(index, total);
  const bx = placement.x;
  const bz = placement.z;
  const by = getGroundY(bx, bz);

  root.position.set(bx, by, bz);
  root.rotation.y = placement.rotY;

  // Soft contact shadow directly underneath box for crisp figure-ground grounding
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(w, d) * 1.65, Math.max(w, d) * 1.65),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: isFinal ? 0.48 : 0.42,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const boxMat = new THREE.MeshStandardMaterial({
    color: box,
    roughness: isFinal ? 0.36 : 0.5,
    metalness: isFinal ? 0.14 : 0.08,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbon,
    roughness: isFinal ? 0.2 : 0.25,
    metalness: isFinal ? 0.65 : 0.5,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  const ribThick = 0.016;
  const ribW = Math.min(w, d) * 0.16;
  const ribX = new THREE.Mesh(new THREE.BoxGeometry(w + ribThick, h + 0.005, ribW), ribbonMat);
  ribX.position.y = h * 0.5;
  root.add(ribX);

  const ribZ = new THREE.Mesh(new THREE.BoxGeometry(ribW, h + 0.005, d + ribThick), ribbonMat);
  ribZ.position.y = h * 0.5;
  root.add(ribZ);

  const innerGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffdfbe,
    transparent: true,
    opacity: 0,
  });
  const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.84, d * 0.84), innerGlowMat);
  innerGlow.rotation.x = -Math.PI / 2;
  innerGlow.position.y = h + 0.008;
  root.add(innerGlow);

  const innerSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  innerSprite.scale.set(w * 1.7, w * 1.7, 1);
  innerSprite.position.y = h + 0.36;
  root.add(innerSprite);

  // Subtle floating golden sparkle indicator visible once a gift is opened
  const openedSparkle = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe6b0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  openedSparkle.scale.set(0.46, 0.46, 1);
  openedSparkle.position.y = h + 0.62;
  root.add(openedSparkle);

  const tagNum = String(index + 1).padStart(2, '0');
  const tagTex = makeTagTexture(tagNum, tagAccent || '#d89bad');
  tagTex.anisotropy = maxAnisotropy;
  const tagMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.16, 0.015),
    new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.72 })
  );
  tagMesh.position.set(w * 0.22, h * 0.52, d * 0.5 + 0.025);
  tagMesh.rotation.z = 0.08 * (index % 2 === 0 ? 1 : -1);
  root.add(tagMesh);

  const lidH = Math.min(0.15, h * 0.24);
  const lidPad = 0.055;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, h, -d * 0.5);
  root.add(lidPivot);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(w + lidPad, lidH, d + lidPad), boxMat);
  lid.position.set(0, lidH * 0.5 - 0.025, d * 0.5);
  lid.castShadow = true;
  lid.receiveShadow = true;
  lidPivot.add(lid);

  const lRibX = new THREE.Mesh(
    new THREE.BoxGeometry(w + lidPad + ribThick, lidH + 0.01, ribW),
    ribbonMat
  );
  lRibX.position.copy(lid.position);
  lidPivot.add(lRibX);

  const lRibZ = new THREE.Mesh(
    new THREE.BoxGeometry(ribW, lidH + 0.01, d + lidPad + ribThick),
    ribbonMat
  );
  lRibZ.position.copy(lid.position);
  lidPivot.add(lRibZ);

  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, lidH - 0.015, d * 0.5);
  lidPivot.add(bowGroup);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(ribW * 0.62, 12, 12), ribbonMat);
  knot.scale.set(1, 0.72, 1);
  bowGroup.add(knot);

  const loopGeo = new THREE.TorusGeometry(ribW * 1.12, ribW * 0.28, 10, 20);
  for (let k = 0; k < 4; k++) {
    const holder = new THREE.Group();
    holder.rotation.y = (k * Math.PI) / 2 + Math.PI / 4;
    const loop = new THREE.Mesh(loopGeo, ribbonMat);
    loop.position.set(ribW * 0.85, ribW * 0.42, 0);
    loop.rotation.z = -0.35;
    loop.scale.set(1.15, 0.68, 0.75);
    holder.add(loop);
    bowGroup.add(holder);
  }

  // Subtle alternating champagne-gold & blush-rose highlight rings
  const ringColor = isFinal ? 0xffe4a0 : index % 2 === 0 ? 0xf6d896 : 0xf4b6c7;
  const baseRingMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    transparent: true,
    opacity: isFinal ? 0.46 : 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(
      Math.max(w, d) * (isFinal ? 0.68 : 0.64),
      Math.max(w, d) * (isFinal ? 0.82 : 0.75),
      40
    ),
    baseRingMat
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.025;
  root.add(baseRing);

  // Special secondary halo & beacon for Gift 9 (frosted pearl when locked, radiant gold when unlocked)
  let lockHaloMat: THREE.MeshBasicMaterial | null = null;
  let lockBeacon: THREE.Sprite | null = null;
  if (isFinal) {
    lockHaloMat = new THREE.MeshBasicMaterial({
      color: 0xd6e8ff,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const lockHalo = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(w, d) * 0.9, Math.max(w, d) * 1.0, 48),
      lockHaloMat
    );
    lockHalo.rotation.x = -Math.PI / 2;
    lockHalo.position.y = 0.03;
    root.add(lockHalo);

    lockBeacon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xdceeff,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    lockBeacon.scale.set(1.65, 1.65, 1);
    lockBeacon.position.y = h + 0.45;
    root.add(lockBeacon);
  }

  root.traverse((obj) => {
    obj.userData.giftIndex = index;
  });

  return {
    index,
    root,
    lidPivot,
    innerGlowMat,
    innerSprite,
    openedSparkle,
    baseRing,
    baseRingMat,
    lockHaloMat,
    lockBeacon,
    w,
    h,
    d,
    isFinal,
    isLockedFinal: isFinal,
    isOpen: false,
    openProgress: 0,
    hoverAmount: 0,
    baseY: by,
    accentHex: new THREE.Color(ribbon).getHex(),
  };
}

