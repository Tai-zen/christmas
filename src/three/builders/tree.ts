import * as THREE from 'three';
import { getGroundY } from '../../utils/giftLogic';
import {
  makeBarkTexture,
  makeBlushSkirtTexture,
  makeGlowTexture,
  makePineBoughTexture,
} from '../textures';

export interface TreeBuild {
  group: THREE.Group;
  starMesh: THREE.Group;
  starHalo: THREE.Sprite;
  fairyBulbMat: THREE.ShaderMaterial;
  fairyHaloMat: THREE.ShaderMaterial;
  baseGroundY: number;
}

// Shared outer silhouette curve so boughs, garlands, ornaments, and lights all sit flush together
function treeRadiusAt(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  return 2.24 * Math.pow(1 - clamped, 0.88) + 0.14;
}

function buildSculptedEvergreenTier(
  outerR: number,
  height: number,
  lobes: number,
  twist: number,
  snowFrostStrength: number
): THREE.BufferGeometry {
  const radialSegs = Math.max(36, lobes * 6);
  const heightSegs = 6;

  const geo = new THREE.ConeGeometry(outerR, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const deepCol = new THREE.Color(0x051c13);
  const midCol = new THREE.Color(0x0f3f2d);
  const lushCol = new THREE.Color(0x1d5f43);
  const frostCol = new THREE.Color(0xdcebf4);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    const t = Math.min(1, Math.max(0, (vy + height * 0.5) / height)); // 0 = bottom rim, 1 = apex
    const ang = Math.atan2(vz, vx);

    const primaryLobe = Math.cos(ang * lobes + twist);
    const secondary = Math.sin(ang * lobes * 2 + twist * 1.4) * 0.22;
    const asym = Math.sin(ang * 3 - twist * 0.9) * 0.04;
    const rimWeight = Math.pow(1 - t, 1.18);

    const flare = 1 + rimWeight * 0.14 * Math.sin(t * Math.PI);
    const radialScale = flare + (primaryLobe * 0.11 + secondary * 0.04 + asym) * rimWeight;
    const droop = rimWeight * (Math.max(0, primaryLobe) * 0.14 - Math.max(0, -primaryLobe) * 0.04);

    if (r > 0.001) {
      pos.setX(i, vx * radialScale);
      pos.setZ(i, vz * radialScale);
      pos.setY(i, vy - droop);
    }

    const bottomCap = vy <= -height * 0.49 && r < outerR * 0.92;
    if (bottomCap) {
      tmp.copy(deepCol);
    } else {
      const shade = Math.min(1, Math.max(0, 0.2 + (1 - t) * 0.42 + primaryLobe * 0.22));
      if (shade < 0.5) tmp.copy(deepCol).lerp(midCol, shade * 2);
      else tmp.copy(midCol).lerp(lushCol, (shade - 0.5) * 2);

      const frostBand = Math.pow(Math.max(0, 1 - Math.abs(t - 0.18) / 0.22), 1.8);
      const patch = 0.55 + 0.45 * Math.sin(ang * 4 + twist * 2.1);
      const lobeTip = Math.max(0, primaryLobe + 0.25) / 1.25;
      const frostAmt = Math.min(0.42, frostBand * patch * lobeTip * snowFrostStrength);
      tmp.lerp(frostCol, frostAmt);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function makeArchedBoughGeo(width: number, length: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 3, 3);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const u = vy / length;
    const archZ = -Math.pow(u, 1.6) * length * 0.24 - Math.abs(vx / (width * 0.5)) * 0.06;
    pos.setZ(i, archZ);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildFacetedStarRay(length: number, width: number, depth: number): THREE.BufferGeometry {
  const positions = new Float32Array([
    0, length, 0,   width, 0, 0,     0, 0, depth,
    0, length, 0,   0, 0, depth,     -width, 0, 0,
    0, length, 0,   -width, 0, 0,    0, 0, -depth,
    0, length, 0,   0, 0, -depth,    width, 0, 0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildOrnateStarTopper(): THREE.Group {
  const starGroup = new THREE.Group();

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffdc7e,
    emissive: 0xd9942a,
    emissiveIntensity: 0.62,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.6,
  });

  const roseGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4c2c2,
    emissive: 0xd47d92,
    emissiveIntensity: 0.36,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.9,
    envMapIntensity: 1.5,
  });

  const pearlCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffcf78,
    emissiveIntensity: 0.85,
    roughness: 0.14,
    metalness: 0.4,
  });

  const longRayGeo = buildFacetedStarRay(0.56, 0.105, 0.08);
  const shortRayGeo = buildFacetedStarRay(0.4, 0.09, 0.07);
  const diagRayGeo = buildFacetedStarRay(0.3, 0.062, 0.05);

  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((a, idx) => {
    const ray = new THREE.Mesh(idx === 0 || idx === 2 ? longRayGeo : shortRayGeo, goldMat);
    ray.rotation.z = a;
    starGroup.add(ray);
  });

  [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4].forEach((a) => {
    const ray = new THREE.Mesh(diagRayGeo, roseGoldMat);
    ray.rotation.z = a;
    starGroup.add(ray);
  });

  const sideRayGeo = buildFacetedStarRay(0.24, 0.056, 0.046);
  const fwdRay = new THREE.Mesh(sideRayGeo, goldMat);
  fwdRay.rotation.x = Math.PI / 2;
  starGroup.add(fwdRay);
  const backRay = new THREE.Mesh(sideRayGeo, goldMat);
  backRay.rotation.x = -Math.PI / 2;
  starGroup.add(backRay);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.014, 10, 24), roseGoldMat);
  starGroup.add(haloRing);

  const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 1), pearlCoreMat);
  starGroup.add(centerGem);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.064, 0.28, 10), goldMat);
  collar.position.y = -0.34;
  starGroup.add(collar);

  return starGroup;
}

export function buildChristmasTree(
  _sharedSnowMat: THREE.MeshStandardMaterial,
  maxAnisotropy: number,
  initialPointScale: number
): TreeBuild {
  const treeGroup = new THREE.Group();
  const baseGroundY = getGroundY(0, 0);
  treeGroup.position.set(0, baseGroundY, 0);

  const barkTex = makeBarkTexture();
  barkTex.anisotropy = maxAnisotropy;
  const boughTex = makePineBoughTexture(true);
  boughTex.anisotropy = maxAnisotropy;
  const boughMat = new THREE.MeshStandardMaterial({
    map: boughTex,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.03,
  });

  const foliageTierMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
  });

  // Grounded furrowed-bark trunk tucked inside the foliage
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.32, 5.4, 12),
    new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  trunk.position.y = 2.7;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  // Soft blush-ivory velvet tree skirt with stitched champagne-gold piping clearly visible underneath
  const skirtTex = makeBlushSkirtTexture();
  skirtTex.anisotropy = maxAnisotropy;
  const treeSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 2.02, 0.14, 36),
    new THREE.MeshStandardMaterial({
      map: skirtTex,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  treeSkirt.position.y = 0.07;
  treeSkirt.receiveShadow = true;
  treeGroup.add(treeSkirt);

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf2cf7d,
    metalness: 0.9,
    roughness: 0.2,
    emissive: 0x3b2606,
    emissiveIntensity: 0.42,
  });

  const roseRibbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6a3b5,
    metalness: 0.38,
    roughness: 0.32,
    clearcoat: 0.65,
    emissive: 0x451c29,
    emissiveIntensity: 0.28,
  });

  const skirtRim = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.028, 8, 42), goldTrimMat);
  skirtRim.rotation.x = Math.PI / 2;
  skirtRim.position.y = 0.04;
  treeGroup.add(skirtRim);

  // 8 lush velvety emerald evergreen tiers with subtle frosted snow-kissed tips
  const tierSpecs = [
    { y: 1.38, r: 2.12, h: 1.66, lobes: 13, twist: 0.1, frost: 0.85 },
    { y: 2.04, r: 1.88, h: 1.6, lobes: 12, twist: 0.52, frost: 0.78 },
    { y: 2.7, r: 1.62, h: 1.5, lobes: 11, twist: 1.08, frost: 0.74 },
    { y: 3.34, r: 1.36, h: 1.4, lobes: 10, twist: 1.62, frost: 0.68 },
    { y: 3.94, r: 1.1, h: 1.32, lobes: 9, twist: 2.15, frost: 0.62 },
    { y: 4.5, r: 0.84, h: 1.22, lobes: 8, twist: 2.78, frost: 0.55 },
    { y: 5.04, r: 0.59, h: 1.12, lobes: 7, twist: 3.3, frost: 0.45 },
    { y: 5.56, r: 0.35, h: 0.98, lobes: 6, twist: 3.85, frost: 0.35 },
  ];

  tierSpecs.forEach((ts) => {
    const foliage = buildSculptedEvergreenTier(ts.r, ts.h, ts.lobes, ts.twist, ts.frost);
    const fMesh = new THREE.Mesh(foliage, foliageTierMat);
    fMesh.position.y = ts.y;
    fMesh.castShadow = true;
    fMesh.receiveShadow = true;
    treeGroup.add(fMesh);
  });

  // 14 lush soft feathered pine-needle spray whorls rendered in ONE InstancedMesh
  // (replaces ~165 individual alpha-tested shadow-casting meshes!)
  const boughGeo = makeArchedBoughGeo(1.0, 1.0);
  const totalWhorls = 14;
  const boughMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';

  for (let w = 0; w < totalWhorls; w++) {
    const u = w / (totalWhorls - 1);
    const wy = 0.66 + u * 4.78;
    const baseR = treeRadiusAt(u);
    const sprayLen = Math.max(0.42, baseR * 0.64);
    const sprayWid = sprayLen * 0.92;
    const count = Math.max(7, Math.round(16 - u * 8));
    const tiltOut = 1.3 - u * 0.38;

    for (let j = 0; j < count; j++) {
      const ang = (j / count) * Math.PI * 2 + w * 0.63 + Math.sin(w * 2.1 + j) * 0.08;
      dummy.position.set(
        Math.sin(ang) * (baseR * 0.44),
        wy + Math.cos(j * 1.9 + w) * 0.06,
        Math.cos(ang) * (baseR * 0.44)
      );
      dummy.rotation.set(tiltOut + Math.sin(j * 3.1) * 0.07, ang, 0);
      dummy.scale.set(sprayWid, sprayLen, 1);
      dummy.updateMatrix();
      boughMatrices.push(dummy.matrix.clone());
    }
  }

  const boughInst = new THREE.InstancedMesh(boughGeo, boughMat, boughMatrices.length);
  boughMatrices.forEach((m, i) => boughInst.setMatrixAt(i, m));
  boughInst.instanceMatrix.needsUpdate = true;
  boughInst.computeBoundingSphere();
  boughInst.receiveShadow = true;
  treeGroup.add(boughInst);

  // Soft tapered evergreen leader crown snugly cradling the gold star collar
  const topLeader = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.72, 10),
    new THREE.MeshStandardMaterial({ color: 0x114531, roughness: 0.88 })
  );
  topLeader.position.y = 5.84;
  treeGroup.add(topLeader);

  // Delicate catenary-swag champagne-gold bead garlands hugging the exact silhouette
  const makeSwagCurve = (
    turns: number,
    yStart: number,
    yEnd: number,
    sagFreq: number,
    sagAmp: number,
    radOffset: number,
    phaseShift = 0
  ) => {
    const pts: THREE.Vector3[] = [];
    const steps = 140;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const yBase = yStart + t * (yEnd - yStart);
      const u = (yBase - 0.65) / 5.25;
      const sag = Math.abs(Math.sin(t * Math.PI * sagFreq)) * sagAmp * (1 - t * 0.55);
      const y = yBase - sag;
      const rad = treeRadiusAt(u) + radOffset + Math.abs(Math.sin(t * Math.PI * sagFreq)) * 0.03;
      const ang = t * Math.PI * 2 * turns + phaseShift;
      pts.push(new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad));
    }
    return new THREE.CatmullRomCurve3(pts);
  };

  const goldGarlandCurve = makeSwagCurve(4.2, 0.96, 5.38, 18, 0.14, 0.015, 0);
  treeGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(goldGarlandCurve, 148, 0.016, 6, false), goldTrimMat)
  );

  const beadCount = 152;
  const beadInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.044, 8, 8),
    goldTrimMat,
    beadCount
  );
  dummy.rotation.order = 'XYZ';
  dummy.rotation.set(0, 0, 0);
  for (let i = 0; i < beadCount; i++) {
    dummy.position.copy(goldGarlandCurve.getPoint(i / (beadCount - 1)));
    dummy.scale.setScalar(i % 5 === 0 ? 1.22 : 0.86);
    dummy.updateMatrix();
    beadInst.setMatrixAt(i, dummy.matrix);
  }
  beadInst.instanceMatrix.needsUpdate = true;
  beadInst.computeBoundingSphere();
  treeGroup.add(beadInst);

  // Subtle blush-rose satin ribbon swag intertwined gracefully along the middle-lower tiers
  const ribbonCurve = makeSwagCurve(3.4, 1.24, 4.92, 14, 0.17, 0.035, Math.PI * 0.72);
  treeGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 120, 0.02, 5, false), roseRibbonMat)
  );

  // Showpiece jewel-like glossy baubles + pearl teardrops + caps + pinecones in 4 InstancedMeshes
  // (replaces ~121 individual draw calls!)
  const baubleColors = [
    new THREE.Color(0xf4b6c7),
    new THREE.Color(0xf6cf74),
    new THREE.Color(0xc22038),
    new THREE.Color(0xf7eef2),
    new THREE.Color(0xe69eb4),
    new THREE.Color(0xd9a853),
  ];

  const baubleGeo = new THREE.SphereGeometry(0.122, 12, 12);
  const teardropGeo = new THREE.OctahedronGeometry(0.092, 1);
  const capGeo = new THREE.CylinderGeometry(0.035, 0.042, 0.044, 7);
  const pineconeGeo = new THREE.ConeGeometry(0.072, 0.2, 6);

  const jewelMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.76,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.45,
  });
  const pineconeMat = new THREE.MeshStandardMaterial({ color: 0x56321c, roughness: 0.92 });

  const baubleItems: Array<{ mat: THREE.Matrix4; col: THREE.Color }> = [];
  const dropItems: Array<{ mat: THREE.Matrix4; col: THREE.Color }> = [];
  const capMatrices: THREE.Matrix4[] = [];
  const pineconeMatrices: THREE.Matrix4[] = [];

  const ornamentCount = 54;
  for (let i = 0; i < ornamentCount; i++) {
    const u = (i + 0.4) / ornamentCount;
    const by = 0.86 + u * 4.52;
    const rad = treeRadiusAt((by - 0.65) / 5.25) - 0.01;
    const ang = i * 2.39996 + 0.25;
    const ox = Math.cos(ang) * rad;
    const oz = Math.sin(ang) * rad;

    const bScale = (0.86 + ((i * 5) % 4) * 0.11) * (1 - u * 0.28);
    const isDrop = i % 5 === 2;
    const col = baubleColors[i % baubleColors.length];

    dummy.position.set(ox, by, oz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(bScale, isDrop ? bScale * 1.48 : bScale, bScale);
    dummy.updateMatrix();
    if (isDrop) dropItems.push({ mat: dummy.matrix.clone(), col });
    else baubleItems.push({ mat: dummy.matrix.clone(), col });

    dummy.position.set(ox, by + (isDrop ? 0.12 : 0.115) * bScale, oz);
    dummy.scale.setScalar(bScale);
    dummy.updateMatrix();
    capMatrices.push(dummy.matrix.clone());

    if (i % 4 === 1 && u < 0.78) {
      dummy.position.set(
        Math.cos(ang + 0.48) * (rad - 0.1),
        by - 0.08,
        Math.sin(ang + 0.48) * (rad - 0.1)
      );
      dummy.rotation.set(Math.PI, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pineconeMatrices.push(dummy.matrix.clone());
    }
  }

  const baubleInst = new THREE.InstancedMesh(baubleGeo, jewelMat, baubleItems.length);
  baubleItems.forEach((item, i) => {
    baubleInst.setMatrixAt(i, item.mat);
    baubleInst.setColorAt(i, item.col);
  });
  baubleInst.instanceMatrix.needsUpdate = true;
  if (baubleInst.instanceColor) baubleInst.instanceColor.needsUpdate = true;
  baubleInst.computeBoundingSphere();
  treeGroup.add(baubleInst);

  const dropInst = new THREE.InstancedMesh(teardropGeo, jewelMat, dropItems.length);
  dropItems.forEach((item, i) => {
    dropInst.setMatrixAt(i, item.mat);
    dropInst.setColorAt(i, item.col);
  });
  dropInst.instanceMatrix.needsUpdate = true;
  if (dropInst.instanceColor) dropInst.instanceColor.needsUpdate = true;
  dropInst.computeBoundingSphere();
  treeGroup.add(dropInst);

  const capInst = new THREE.InstancedMesh(capGeo, goldTrimMat, capMatrices.length);
  capMatrices.forEach((m, i) => capInst.setMatrixAt(i, m));
  capInst.instanceMatrix.needsUpdate = true;
  capInst.computeBoundingSphere();
  treeGroup.add(capInst);

  const pineconeInst = new THREE.InstancedMesh(pineconeGeo, pineconeMat, pineconeMatrices.length);
  pineconeMatrices.forEach((m, i) => pineconeInst.setMatrixAt(i, m));
  pineconeInst.instanceMatrix.needsUpdate = true;
  pineconeInst.computeBoundingSphere();
  treeGroup.add(pineconeInst);

  // 120 warm golden, amber-honey, and soft blush-rose fairy lights twinkling purely on the GPU!
  // (replaces 240 separate draw calls & 240 materials with 2 draw calls!)
  const lightTotal = 120;
  const fairyColors = [0xffdf85, 0xffc066, 0xffd0de, 0xfff6e0, 0xffd67a].map(
    (hex) => new THREE.Color(hex)
  );
  const bulbColors = new Float32Array(lightTotal * 3);
  const bulbPhases = new Float32Array(lightTotal);
  const bulbSpeeds = new Float32Array(lightTotal);
  const haloPositions = new Float32Array(lightTotal * 3);

  const lightGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const fairyBulbMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aSpeed;
      uniform float uTime;
      varying vec3 vColor;
      varying float vPulse;
      void main() {
        vColor = aColor;
        vPulse = 0.72 + 0.42 * sin(uTime * aSpeed + aPhase);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vPulse;
      void main() {
        gl_FragColor = vec4(vColor * (0.95 + vPulse * 0.55), 1.0);
      }
    `,
  });

  const bulbInst = new THREE.InstancedMesh(lightGeo, fairyBulbMat, lightTotal);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.setScalar(1);

  for (let i = 0; i < lightTotal; i++) {
    const u = i / lightTotal;
    const y = 0.8 + u * 4.82;
    const rad = treeRadiusAt((y - 0.65) / 5.25) + 0.06;
    const ang = u * Math.PI * 2 * 7.8 + Math.sin(i * 1.7) * 0.12;
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;

    dummy.position.set(lx, y, lz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);

    haloPositions[i * 3] = lx;
    haloPositions[i * 3 + 1] = y;
    haloPositions[i * 3 + 2] = lz;

    const c = fairyColors[i % fairyColors.length];
    bulbColors[i * 3] = c.r;
    bulbColors[i * 3 + 1] = c.g;
    bulbColors[i * 3 + 2] = c.b;
    bulbPhases[i] = Math.random() * Math.PI * 2;
    bulbSpeeds[i] = 1.6 + Math.random() * 2.2;
  }

  lightGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(bulbColors, 3));
  lightGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(bulbPhases, 1));
  lightGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(bulbSpeeds, 1));
  bulbInst.instanceMatrix.needsUpdate = true;
  bulbInst.computeBoundingSphere();
  treeGroup.add(bulbInst);

  const fairyHaloTex = makeGlowTexture('rgba(255,248,232,0.95)', 'rgba(255,196,122,0.44)');
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
  haloGeo.setAttribute('aColor', new THREE.BufferAttribute(bulbColors, 3));
  haloGeo.setAttribute('aPhase', new THREE.BufferAttribute(bulbPhases, 1));
  haloGeo.setAttribute('aSpeed', new THREE.BufferAttribute(bulbSpeeds, 1));

  const fairyHaloMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: fairyHaloTex },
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
      varying float vAlpha;
      void main() {
        vColor = aColor;
        float pulse = sin(uTime * aSpeed + aPhase);
        vAlpha = 0.45 + pulse * 0.25;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((0.38 + pulse * 0.04) * uScale / max(0.5, -mvPosition.z), 1.5, 96.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(tex.rgb * vColor, tex.a * vAlpha);
      }
    `,
  });
  const fairyHalos = new THREE.Points(haloGeo, fairyHaloMat);
  treeGroup.add(fairyHalos);

  // Sculptural 3D faceted Bethlehem star topper + soft warm golden-rose halo
  const starMesh = buildOrnateStarTopper();
  starMesh.position.y = 6.32;
  treeGroup.add(starMesh);

  const starHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture('rgba(255,244,206,0.88)', 'rgba(255,192,130,0.34)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  starHalo.scale.set(2.35, 2.35, 1);
  starHalo.position.y = 6.32;
  treeGroup.add(starHalo);

  return { group: treeGroup, starMesh, starHalo, fairyBulbMat, fairyHaloMat, baseGroundY };
}
