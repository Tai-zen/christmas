import * as THREE from 'three';
import { getGroundY } from '../../utils/giftLogic';
import { makeGlowTexture, makeIceSurfaceTextures, makeRockTexture } from '../textures';

export interface IceCastleBuild {
  group: THREE.Group;
  spireStar: THREE.Group;
  castleLight: THREE.PointLight;
  violetLight: THREE.PointLight;
  chandelier: THREE.Group;
  moteMat: THREE.ShaderMaterial;
  stairEdgeMat: THREE.MeshBasicMaterial;
  auroraMat: THREE.ShaderMaterial;
}

/** Sharp angular Gothic crystal facet wall (pointed peak — never a fat round arch!). */
function makeCrystalPeakSlabGeo(
  halfW: number,
  shoulderY: number,
  peakY: number,
  depth: number,
  taperTop = 0.0
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-halfW, 0);
  s.lineTo(-halfW * (1 - taperTop * 0.14), shoulderY);
  s.lineTo(0, peakY);
  s.lineTo(halfW * (1 - taperTop * 0.14), shoulderY);
  s.lineTo(halfW, 0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/** Clean 3D pointed crystal rib frame built with TubeGeometry (zero broken hole geometry!). */
function buildPointedArchRib(
  halfW: number,
  shoulderY: number,
  peakY: number,
  zOffset: number,
  tubeR: number,
  mat: THREE.Material
): THREE.Group {
  const grp = new THREE.Group();
  const buildSide = (side: 1 | -1) => {
    const pts = [
      new THREE.Vector3(side * halfW, 0, zOffset),
      new THREE.Vector3(side * halfW * 0.96, shoulderY, zOffset),
      new THREE.Vector3(side * halfW * 0.52, shoulderY + (peakY - shoulderY) * 0.56, zOffset),
      new THREE.Vector3(0, peakY, zOffset),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, tubeR, 5, false), mat));
  };
  buildSide(-1);
  buildSide(1);
  return grp;
}

/** Iconic segmented Elsa needle spire (tapered prism -> diamond bulb -> slender blade -> needle tip). */
function buildSegmentedNeedleSpire(
  totalH: number,
  baseR: number,
  crystalMat: THREE.Material,
  highlightMat: THREE.Material
): THREE.Group {
  const spire = new THREE.Group();

  const lower = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 0.24, baseR, totalH * 0.34, 4),
    crystalMat
  );
  lower.position.y = totalH * 0.17;
  spire.add(lower);

  const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(baseR * 0.78, 0), highlightMat);
  bulb.scale.set(0.7, (totalH * 0.24) / (baseR * 1.56), 0.7);
  bulb.position.y = totalH * 0.45;
  spire.add(bulb);

  const needle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, baseR * 0.28, totalH * 0.48, 4),
    highlightMat
  );
  needle.position.y = totalH * 0.76;
  spire.add(needle);

  const upperBead = new THREE.Mesh(new THREE.OctahedronGeometry(baseR * 0.36, 0), highlightMat);
  upperBead.scale.set(0.58, 1.45, 0.58);
  upperBead.position.y = totalH * 0.67;
  spire.add(upperBead);

  return spire;
}

/** Translucent ice curtain shader: electric cyan base -> deep sapphire walls -> lavender-blush upper crest! */
function makeElsaIceShaderMat(
  opacity = 0.72,
  cyanBoost = 1.0,
  baseY = 1.2
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uOpacity: { value: opacity },
      uCyanBoost: { value: cyanBoost },
      uBaseY: { value: baseY },
      uCyan: { value: new THREE.Color(0x00eaff) },
      uSapphire: { value: new THREE.Color(0x1655c8) },
      uVioletBlush: { value: new THREE.Color(0xdba8f0) },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying float vWorldY;
      void main() {
        vec4 localPos = vec4(position, 1.0);
        vec3 localNormal = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          localNormal = mat3(instanceMatrix) * localNormal;
        #endif
        vec4 wp = modelMatrix * localPos;
        vWorldY = wp.y;
        vNormalW = normalize(mat3(modelMatrix) * localNormal);
        vViewDirW = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uCyanBoost;
      uniform float uBaseY;
      uniform vec3 uCyan;
      uniform vec3 uSapphire;
      uniform vec3 uVioletBlush;
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      varying float vWorldY;
      void main() {
        float h = clamp((vWorldY - uBaseY) / 8.8, 0.0, 1.0);
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
        float fresnel = pow(1.0 - ndv, 2.0);

        vec3 col = mix(uCyan, uSapphire, smoothstep(0.0, 0.36, h));
        col = mix(col, uVioletBlush, smoothstep(0.56, 1.0, h) * 0.72);

        vec3 rim = mix(vec3(0.42, 0.96, 1.0), vec3(1.0, 0.86, 0.98), smoothstep(0.35, 0.95, h));
        col += rim * fresnel * 0.88;

        float baseGlow = (1.0 - smoothstep(0.0, 0.25, h)) * 0.65 * uCyanBoost;
        col += uCyan * baseGlow;

        float alpha = clamp(uOpacity * (0.55 + fresnel * 0.65) + baseGlow * 0.22, 0.22, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/** Towering jagged dark alpine North Mountain cliff behind the palace right shoulder (no marshmallow spheres!). */
function buildNorthMountainBackdrop(
  rockMat: THREE.Material,
  snowMat: THREE.Material
): THREE.Group {
  const mtn = new THREE.Group();

  // Tall sheer striated cliff massif directly behind the right half of the palace
  const mainCliffGeo = new THREE.CylinderGeometry(2.85, 4.45, 7.6, 14, 7);
  const pos = mainCliffGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    if (r < 0.001) continue;
    const u = Math.min(1, Math.max(0, (vy + 3.8) / 7.6));
    const ang = Math.atan2(vz, vx);
    const jag =
      0.92 +
      0.14 * Math.sin(ang * 5 + u * 2.2) +
      0.08 * Math.cos(ang * 8 - u * 3.1);
    const flare = 1 + Math.pow(1 - u, 1.65) * 0.28;
    pos.setX(i, vx * jag * flare * 1.15);
    pos.setZ(i, vz * jag * flare * 0.72);
    // Gentle diagonal cliff ridge descending rightward like reference #1 & #2
    if (u > 0.86) {
      pos.setY(i, vy - Math.max(0, vx) * 0.26);
    }
  }
  pos.needsUpdate = true;
  mainCliffGeo.computeVertexNormals();
  const mainCliff = new THREE.Mesh(mainCliffGeo, rockMat);
  mainCliff.position.set(2.9, 3.65, -3.55);
  mainCliff.rotation.y = -0.18;
  mainCliff.castShadow = true;
  mainCliff.receiveShadow = true;
  mtn.add(mainCliff);

  // Subtle snow ridge cap hugging ONLY the top shoulder of the cliff
  const capGeo = new THREE.CylinderGeometry(2.5, 3.0, 0.55, 14, 2);
  const cPos = capGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i);
    const vy = cPos.getY(i);
    if (vx > 0) cPos.setY(i, vy - vx * 0.26);
  }
  cPos.needsUpdate = true;
  capGeo.computeVertexNormals();
  const cap = new THREE.Mesh(capGeo, snowMat);
  cap.position.set(2.9, 7.28, -3.55);
  cap.scale.set(1.12, 1, 0.7);
  cap.rotation.y = -0.18;
  mtn.add(cap);

  // Low dark rock terrace directly under the palace (sits cleanly beneath deckY = 1.45 so shards & stairs shine!)
  const rockBaseGeo = new THREE.CylinderGeometry(3.6, 5.2, 1.55, 14, 4);
  const bPos = rockBaseGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const r = Math.hypot(vx, vz);
    if (r < 0.001) continue;
    const ang = Math.atan2(vz, vx);
    const jag = 0.9 + 0.14 * Math.sin(ang * 6 + vy * 1.4);
    bPos.setX(i, vx * jag);
    bPos.setZ(i, vz * jag * 0.76);
  }
  bPos.needsUpdate = true;
  rockBaseGeo.computeVertexNormals();
  const rockBase = new THREE.Mesh(rockBaseGeo, rockMat);
  rockBase.position.set(0.3, 0.68, -0.75);
  rockBase.receiveShadow = true;
  mtn.add(rockBase);

  // Sleek sculpted faceted snow ledge sweeping smoothly from right mountain flank under the palace foot
  const ledgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(6.2, 2.65, -2.4),
    new THREE.Vector3(3.8, 1.95, -0.85),
    new THREE.Vector3(1.6, 1.42, 0.15),
    new THREE.Vector3(0.0, 1.38, 0.55),
    new THREE.Vector3(-2.3, 1.05, 0.2),
    new THREE.Vector3(-4.1, 0.35, -0.4),
  ]);
  const ledgeGeo = new THREE.TubeGeometry(ledgeCurve, 28, 0.78, 8, false);
  ledgeGeo.scale(1, 0.58, 1.32);
  const ledge = new THREE.Mesh(ledgeGeo, snowMat);
  ledge.receiveShadow = true;
  mtn.add(ledge);

  // Subtle low faceted snow mound grounding the right cliff edge & palace front base seamlessly into the clearing
  const rightApron = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 4.2, 0.82, 12), snowMat);
  rightApron.position.set(4.5, 0.25, -1.65);
  rightApron.scale.set(1.25, 1, 0.9);
  rightApron.receiveShadow = true;
  mtn.add(rightApron);

  const frontSnowCollar = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.9, 0.32, 18), snowMat);
  frontSnowCollar.position.set(0.2, 0.08, -0.5);
  frontSnowCollar.scale.set(1.08, 1, 0.78);
  frontSnowCollar.receiveShadow = true;
  mtn.add(frontSnowCollar);

  return mtn;
}

export function buildIceCastle(
  sharedSnowMat: THREE.MeshStandardMaterial,
  maxAnisotropy: number,
  initialPointScale: number
): IceCastleBuild {
  const x = -7.6;
  const z = -8.8;
  const rotY = 0.28;

  const group = new THREE.Group();
  const gy = getGroundY(x, z);
  group.position.set(x, gy - 0.12, z);
  group.rotation.y = rotY;

  const { bumpMap: iceBump, roughnessMap: iceRough } = makeIceSurfaceTextures();
  const rockTex = makeRockTexture();
  rockTex.anisotropy = maxAnisotropy;

  // Dramatic North Mountain moody dark-slate rock
  const rockMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    bumpMap: rockTex,
    bumpScale: 0.12,
    color: 0x2a3b5a,
    roughness: 0.92,
    metalness: 0.08,
    flatShading: true,
  });

  // Rich royal cobalt-sapphire faceted crystal body (faithful to references!)
  const sapphireMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e60d8,
    emissive: 0x0b3598,
    emissiveIntensity: 0.45,
    metalness: 0.28,
    roughness: 0.14,
    roughnessMap: iceRough,
    bumpMap: iceBump,
    bumpScale: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    iridescence: 0.82,
    iridescenceIOR: 1.33,
    envMapIntensity: 1.8,
  });

  // Deep glacier aqua-blue translucent secondary facet walls
  const deepIceMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a7be6,
    emissive: 0x0a4ea8,
    emissiveIntensity: 0.5,
    metalness: 0.2,
    roughness: 0.12,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.86,
  });

  // Crisp frost-silver / lavender structural ribs (subtle, NOT blown-out flat white!)
  const ribCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfd8ff,
    emissive: 0x5c7cd8,
    emissiveIntensity: 0.45,
    metalness: 0.3,
    roughness: 0.16,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });

  // Gleaming pale lavender-pink needle spires & edge accents (matches twilight violet in ref #1!)
  const needleAccentMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4dcf8,
    emissive: 0xb080e0,
    emissiveIntensity: 0.58,
    metalness: 0.22,
    roughness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.94,
  });

  // Radiant translucent cyan->sapphire->lavender ice shaders for dramatic wing walls, gable & shards
  const iceCurtainShader = makeElsaIceShaderMat(0.68, 0.95, 1.3);
  const shardCyanShader = makeElsaIceShaderMat(0.88, 1.65, 1.0);

  // Subtle glowing razor edge lines defining crisp ice facets
  const facetEdgeMat = new THREE.LineBasicMaterial({
    color: 0xb8eeff,
    transparent: true,
    opacity: 0.65,
  });

  const cyanPortalMat = new THREE.MeshBasicMaterial({ color: 0x26f2ff });
  const warmLancetMat = new THREE.MeshBasicMaterial({ color: 0xffd7a8 });

  const deckY = 1.48;

  // 1. Towering North Mountain cliff massif behind right shoulder + low sleek snow ledge
  group.add(buildNorthMountainBackdrop(rockMat, sharedSnowMat));

  // Helper to attach crisp razor edge lines onto extruded crystal slabs
  const addCrystalSlab = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    px: number,
    py: number,
    pz: number,
    ry = 0
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    group.add(mesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 24), facetEdgeMat);
    mesh.add(edges);
    return mesh;
  };

  // 2. Stepped Gothic Cathedral Crystal Silhouette (Tall, Angular, Vertical, Royal Sapphire!)
  // Rear narrow central cathedral spire body
  addCrystalSlab(makeCrystalPeakSlabGeo(1.18, 4.95, 6.85, 1.65, 0.25), sapphireMat, 0, deckY, -0.85);
  const rearRib = buildPointedArchRib(1.2, 4.95, 6.9, -0.02, 0.06, ribCrystalMat);
  rearRib.position.y = deckY;
  group.add(rearRib);

  // Mid stepped shoulder vaults stepping sharply inward & upward (organ-pipe crystal silhouette!)
  const midVaults = [
    { hw: 1.72, sh: 3.95, pk: 5.9, z: -0.45, d: 1.45, mat: deepIceMat },
    { hw: 2.18, sh: 2.85, pk: 4.65, z: -0.62, d: 1.12, mat: sapphireMat },
    { hw: 2.58, sh: 1.85, pk: 3.45, z: -0.78, d: 0.85, mat: deepIceMat },
  ];
  midVaults.forEach((mv) => {
    addCrystalSlab(makeCrystalPeakSlabGeo(mv.hw, mv.sh, mv.pk, mv.d, 0.2), mv.mat, 0, deckY, mv.z);
    const ribFront = buildPointedArchRib(mv.hw + 0.02, mv.sh, mv.pk + 0.04, mv.z + mv.d * 0.5 + 0.02, 0.055, ribCrystalMat);
    ribFront.position.y = deckY;
    group.add(ribFront);
  });

  // Dramatic tall central front crystal portal recess + glowing cyan doorway
  addCrystalSlab(makeCrystalPeakSlabGeo(0.92, 2.75, 4.85, 0.22, 0.12), shardCyanShader, 0, deckY, 0.12);

  // Glowing electric turquoise-cyan entrance doorway right behind the open sweeping staircase!
  const doorGeo = makeCrystalPeakSlabGeo(0.36, 0.92, 1.48, 0.14, 0.08);
  const door = new THREE.Mesh(doorGeo, cyanPortalMat);
  door.position.set(0, deckY + 0.06, 0.34);
  group.add(door);

  const doorRib = buildPointedArchRib(0.46, 1.0, 1.65, 0.42, 0.048, ribCrystalMat);
  doorRib.position.y = deckY + 0.04;
  group.add(doorRib);

  const doorGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture('rgba(125,255,255,0.98)', 'rgba(0,198,255,0.55)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  doorGlow.scale.set(2.4, 3.3, 1);
  doorGlow.position.set(0, deckY + 0.95, 0.65);
  group.add(doorGlow);

  // Soaring fluted vertical columns & tall lancet slit planes flanking the central entrance!
  for (const side of [-1, 1]) {
    const colSpecs = [
      { x: 0.58, z: 0.52, h: 3.15, r: 0.095 },
      { x: 0.88, z: 0.62, h: 3.55, r: 0.11 },
      { x: 1.24, z: 0.38, h: 3.9, r: 0.12 },
      { x: 1.68, z: 0.08, h: 4.15, r: 0.115 },
      { x: 2.15, z: -0.22, h: 3.55, r: 0.105 },
    ];
    colSpecs.forEach((c) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(c.r * 0.7, c.r, c.h, 6), sapphireMat);
      col.position.set(side * c.x, deckY + c.h * 0.5, c.z);
      group.add(col);
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(c.r * 0.35, c.r * 0.55, c.h + 0.1, 4), ribCrystalMat);
      trim.position.set(side * c.x, deckY + c.h * 0.5, c.z + c.r * 0.62);
      group.add(trim);
    });

    // Grounded vertical buttress tower pillar directly supporting the mid-shoulder needle spire (ZERO floating!)
    const spirePierH = 4.45;
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, spirePierH, 6), sapphireMat);
    pier.position.set(side * 2.18, deckY + spirePierH * 0.5, -0.35);
    group.add(pier);

    const shoulderNeedle = buildSegmentedNeedleSpire(2.55, 0.135, deepIceMat, needleAccentMat);
    shoulderNeedle.position.set(side * 2.18, deckY + spirePierH - 0.05, -0.35);
    group.add(shoulderNeedle);

    // Sweeping V-branching diagonal crystal struts supporting the open curved royal balcony
    const outerStrut = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.58, deckY + 1.85, 0.52),
      new THREE.Vector3(side * 0.9, deckY + 2.75, 0.78),
      new THREE.Vector3(side * 1.12, deckY + 3.2, 0.72),
    ]);
    group.add(
      new THREE.Mesh(new THREE.TubeGeometry(outerStrut, 10, 0.048, 5, false), ribCrystalMat)
    );

    const innerStrut = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.56, deckY + 2.05, 0.56),
      new THREE.Vector3(side * 0.32, deckY + 2.82, 0.94),
      new THREE.Vector3(0, deckY + 3.2, 1.08),
    ]);
    group.add(
      new THREE.Mesh(new THREE.TubeGeometry(innerStrut, 10, 0.042, 5, false), needleAccentMat)
    );
  }

  // Open curved royal upper balcony suspended across the central entrance
  const balY = deckY + 3.2;
  const balDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 0.84, 0.12, 16),
    deepIceMat
  );
  balDeck.scale.set(1.08, 1, 0.68);
  balDeck.position.set(0, balY, 0.56);
  group.add(balDeck);

  const balTopRail = new THREE.Mesh(
    new THREE.TorusGeometry(1.06, 0.025, 6, 20, Math.PI),
    needleAccentMat
  );
  balTopRail.rotation.x = Math.PI / 2;
  balTopRail.rotation.z = -Math.PI;
  balTopRail.scale.set(1.08, 0.68, 1);
  balTopRail.position.set(0, balY + 0.36, 0.56);
  group.add(balTopRail);

  for (let b = 0; b <= 10; b++) {
    const ba = -Math.PI * 0.46 + (b / 10) * Math.PI * 0.92;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.34, 4), needleAccentMat);
    sp.position.set(Math.sin(ba) * 1.12, balY + 0.19, 0.56 + Math.cos(ba) * 0.69);
    group.add(sp);
  }

  // Tiny warm amber lantern gleams inside the deep upper lancet gallery (subtle reference #2 sparkle!)
  for (const wx of [-0.62, -0.28, 0, 0.28, 0.62]) {
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, wx === 0 ? 0.56 : 0.44),
      wx === 0 ? cyanPortalMat : warmLancetMat
    );
    win.position.set(wx, balY + (wx === 0 ? 0.88 : 0.78), 0.3);
    group.add(win);
  }

  // Rotating crystal heart chandelier suspended inside the upper balcony peak
  const chandelier = new THREE.Group();
  chandelier.position.set(0, balY + 1.08, 0.55);
  chandelier.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), needleAccentMat));
  const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.014, 6, 6), ribCrystalMat);
  cRing.rotation.x = Math.PI / 2;
  chandelier.add(cRing);
  group.add(chandelier);

  // Open sweeping front triangular A-frame crystal gable canopy framing the balcony (NO white wall blocking it!)
  const frontAFrame = buildPointedArchRib(1.92, 2.75, 5.92, 0.72, 0.088, ribCrystalMat);
  frontAFrame.position.y = deckY;
  group.add(frontAFrame);

  // Two crisp angled translucent glass roof wings sloping cleanly off the gable ridge!
  for (const side of [-1, 1]) {
    const roofPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.58, 1.32), iceCurtainShader);
    roofPlane.position.set(side * 0.94, deckY + 4.46, 0.16);
    roofPlane.rotation.z = side * -1.03;
    group.add(roofPlane);

    const roofEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(roofPlane.geometry),
      facetEdgeMat
    );
    roofPlane.add(roofEdge);
  }

  // 3. Sweeping Translucent Outer Wing Curtain-Walls + Grounded Corner Needle Spires!
  for (const side of [-1, 1] as const) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(0, 3.05);
    wingShape.lineTo(side * 1.45, 2.25);
    wingShape.lineTo(side * 1.45, 0);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.14,
      bevelEnabled: false,
    });
    wingGeo.translate(0, 0, -0.07);
    const wing = addCrystalSlab(wingGeo, iceCurtainShader, side * 2.22, deckY - 0.1, -0.35, side * -0.3);

    // Tall corner column firmly anchoring the outer wing needle spire to the ground!
    const colX = side * 3.56;
    const colZ = 0.06;
    const colH = 2.38;
    const outerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, colH, 6), sapphireMat);
    outerCol.position.set(colX, deckY + colH * 0.5 - 0.15, colZ);
    group.add(outerCol);

    const outerNeedle = buildSegmentedNeedleSpire(2.35, 0.11, deepIceMat, needleAccentMat);
    outerNeedle.position.set(colX, deckY + colH - 0.2, colZ);
    group.add(outerNeedle);

    // Subtle crisp upper rail along top wing edge
    const edge = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 3.05, 0.08),
        new THREE.Vector3(side * 1.45, 2.25, 0.08),
      ]),
      facetEdgeMat
    );
    wing.add(edge);
  }

  // 4. Radiant Electric Turquoise-Cyan Crystal Shard Skirt in ONE InstancedMesh!
  const shardGeo = new THREE.ConeGeometry(0.16, 1, 4);
  const shardMatrices: THREE.Matrix4[] = [];
  const shardDummy = new THREE.Object3D();
  for (let i = 0; i < 54; i++) {
    const u = i / 53;
    const ang = -Math.PI * 0.58 + u * Math.PI * 1.16;
    if (Math.abs(ang) < 0.22) continue; // Keep doorway axis crystal-clear!
    const rx = 2.0 + (i % 3) * 0.34;
    const rz = 0.62 + Math.cos(ang) * 0.65;
    const h = 0.95 + ((i * 7) % 5) * 0.34;
    shardDummy.position.set(
      Math.sin(ang) * rx,
      deckY - 0.25 + h * 0.44,
      Math.cos(ang) * rz - 0.2
    );
    shardDummy.scale.set(0.65 + (i % 3) * 0.22, h, 0.42);
    shardDummy.rotation.set(Math.cos(ang) * 0.06, 0, -Math.sin(ang) * 0.1);
    shardDummy.updateMatrix();
    shardMatrices.push(shardDummy.matrix.clone());
  }
  const shardInst = new THREE.InstancedMesh(shardGeo, shardCyanShader, shardMatrices.length);
  shardMatrices.forEach((m, i) => shardInst.setMatrixAt(i, m));
  shardInst.instanceMatrix.needsUpdate = true;
  shardInst.computeBoundingSphere();
  group.add(shardInst);

  // 5. Iconic Fluted Crown Lantern Drum & Tall Razor-Sharp Segmented Central Needle Spire!
  const crownY = deckY + 5.38;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const facet = new THREE.Mesh(
      makeCrystalPeakSlabGeo(0.42, 1.25, 2.15, 0.16, 0.2),
      i % 2 === 0 ? sapphireMat : iceCurtainShader
    );
    facet.position.set(Math.sin(a) * 0.44, crownY, Math.cos(a) * 0.44 - 0.52);
    facet.rotation.y = a;
    group.add(facet);

    const fRib = buildPointedArchRib(0.44, 1.25, 2.18, 0.1, 0.026, needleAccentMat);
    fRib.position.copy(facet.position);
    fRib.rotation.y = a;
    group.add(fRib);
  }

  // Steep faceted crystal peak crown
  const peakCone = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.15, 8), needleAccentMat);
  peakCone.position.set(0, crownY + 1.98, -0.52);
  group.add(peakCone);

  // Signature Elsa ultra-thin segmented needle spire piercing high into the aurora sky!
  const mainSpire = buildSegmentedNeedleSpire(2.35, 0.13, ribCrystalMat, needleAccentMat);
  mainSpire.position.set(0, crownY + 2.42, -0.52);
  group.add(mainSpire);

  // Subtle star pinpoint at top of spire
  const spireStar = new THREE.Group();
  spireStar.position.set(0, crownY + 4.78, -0.52);
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xfff5ff });
  const d1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), tipMat);
  d1.scale.set(0.28, 1.7, 0.28);
  const d2 = d1.clone();
  d2.rotation.z = Math.PI / 2;
  spireStar.add(d1, d2);
  group.add(spireStar);

  const spireHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture('rgba(255,244,255,0.96)', 'rgba(218,162,248,0.44)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  spireHalo.scale.set(2.0, 2.0, 1);
  spireHalo.position.copy(spireStar.position);
  group.add(spireHalo);

  // 6. Sweeping Open Filigree Ice Bridge Staircase (100% Unobstructed Front Axis!)
  const stairCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, deckY + 0.06, 0.45),
    new THREE.Vector3(0.02, deckY * 0.86, 1.45),
    new THREE.Vector3(0.14, deckY * 0.48, 2.65),
    new THREE.Vector3(0.32, deckY * 0.18, 3.72),
    new THREE.Vector3(0.46, 0.06, 4.65),
  ]);

  const stepCount = 22;
  const stairEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x8ef5ff,
    transparent: true,
    opacity: 0.72,
  });
  const leftRailPts: THREE.Vector3[] = [];
  const rightRailPts: THREE.Vector3[] = [];
  const upVec = new THREE.Vector3(0, 1, 0);

  const treadEvenMats: THREE.Matrix4[] = [];
  const treadOddMats: THREE.Matrix4[] = [];
  const edgeMats: THREE.Matrix4[] = [];
  const balusterMats: THREE.Matrix4[] = [];
  const stepDummy = new THREE.Object3D();

  for (let i = 0; i <= stepCount; i++) {
    const u = i / stepCount;
    const pt = stairCurve.getPoint(u);
    const tangent = stairCurve.getTangent(u).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, upVec).normalize();
    const stepWidth = 0.84 + u * 0.28;
    const rotY = Math.atan2(tangent.x, tangent.z);

    stepDummy.position.copy(pt);
    stepDummy.rotation.set(0, rotY, 0);
    stepDummy.scale.set(stepWidth, 1, 1);
    stepDummy.updateMatrix();
    if (i % 2 === 0) treadEvenMats.push(stepDummy.matrix.clone());
    else treadOddMats.push(stepDummy.matrix.clone());

    stepDummy.position.copy(pt).addScaledVector(tangent, 0.13);
    stepDummy.position.y += 0.036;
    stepDummy.scale.set(stepWidth + 0.02, 1, 1);
    stepDummy.updateMatrix();
    edgeMats.push(stepDummy.matrix.clone());

    const lPos = pt.clone().addScaledVector(right, -stepWidth * 0.5);
    const rPos = pt.clone().addScaledVector(right, stepWidth * 0.5);
    leftRailPts.push(lPos.clone().add(new THREE.Vector3(0, 0.44, 0)));
    rightRailPts.push(rPos.clone().add(new THREE.Vector3(0, 0.44, 0)));

    if (i % 2 === 0) {
      for (const sidePt of [lPos, rPos]) {
        stepDummy.position.set(sidePt.x, sidePt.y + 0.22, sidePt.z);
        stepDummy.rotation.set(0, 0, 0);
        stepDummy.scale.setScalar(1);
        stepDummy.updateMatrix();
        balusterMats.push(stepDummy.matrix.clone());
      }
    }
  }

  const treadGeo = new THREE.BoxGeometry(1, 0.072, 0.28);
  const treadEvenInst = new THREE.InstancedMesh(treadGeo, ribCrystalMat, treadEvenMats.length);
  treadEvenMats.forEach((m, i) => treadEvenInst.setMatrixAt(i, m));
  treadEvenInst.instanceMatrix.needsUpdate = true;
  treadEvenInst.receiveShadow = true;
  treadEvenInst.computeBoundingSphere();
  group.add(treadEvenInst);

  const treadOddInst = new THREE.InstancedMesh(treadGeo, sapphireMat, treadOddMats.length);
  treadOddMats.forEach((m, i) => treadOddInst.setMatrixAt(i, m));
  treadOddInst.instanceMatrix.needsUpdate = true;
  treadOddInst.receiveShadow = true;
  treadOddInst.computeBoundingSphere();
  group.add(treadOddInst);

  const edgeInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.022, 0.026),
    stairEdgeMat,
    edgeMats.length
  );
  edgeMats.forEach((m, i) => edgeInst.setMatrixAt(i, m));
  edgeInst.instanceMatrix.needsUpdate = true;
  edgeInst.computeBoundingSphere();
  group.add(edgeInst);

  const balusterInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.014, 0.018, 0.44, 4),
    needleAccentMat,
    balusterMats.length
  );
  balusterMats.forEach((m, i) => balusterInst.setMatrixAt(i, m));
  balusterInst.instanceMatrix.needsUpdate = true;
  balusterInst.computeBoundingSphere();
  group.add(balusterInst);

  // Sweeping filigree handrails curling into delicate volute scrolls at bottom foot
  [leftRailPts, rightRailPts].forEach((pts, sIdx) => {
    const side = sIdx === 0 ? -1 : 1;
    const end = pts[pts.length - 1];
    pts.push(new THREE.Vector3(end.x + side * 0.24, end.y - 0.14, end.z + 0.26));
    const rCurve = new THREE.CatmullRomCurve3(pts);
    group.add(
      new THREE.Mesh(new THREE.TubeGeometry(rCurve, 36, 0.03, 6, false), needleAccentMat)
    );
    const scroll = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.02, 6, 12, Math.PI * 1.4),
      needleAccentMat
    );
    scroll.position.set(end.x + side * 0.24, end.y - 0.24, end.z + 0.28);
    scroll.rotation.y = Math.PI / 2;
    group.add(scroll);
  });

  // Structural sapphire ice arch spine directly under the bridge steps
  const stringerPts = [
    new THREE.Vector3(0, deckY - 0.12, 0.45),
    new THREE.Vector3(0.08, deckY * 0.56, 2.35),
    new THREE.Vector3(0.32, deckY * 0.14, 3.72),
    new THREE.Vector3(0.46, 0.02, 4.65),
  ];
  group.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stringerPts), 24, 0.088, 6, false),
      sapphireMat
    )
  );

  // 7. Signature Frozen Cyan-Sapphire-Lavender Lighting Rig!
  const lowerCyanLight = new THREE.PointLight(0x00eeff, 30, 14, 1.35);
  lowerCyanLight.position.set(0, deckY + 0.6, 1.8);
  group.add(lowerCyanLight);

  const castleLight = new THREE.PointLight(0x3a94ff, 22, 20, 1.4);
  castleLight.position.set(0, deckY + 4.0, 2.4);
  group.add(castleLight);

  const violetLight = new THREE.PointLight(0xeb92e8, 18, 18, 1.4);
  violetLight.position.set(-1.8, deckY + 7.4, 1.2);
  group.add(violetLight);

  // Ascending frost motes animated purely on the GPU (zero buffer uploads per frame)
  const moteCount = 72;
  const motePos = new Float32Array(moteCount * 3);
  const moteSpeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 6.8;
    motePos[i * 3 + 1] = Math.random() * 10.8;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 5.8 + 0.8;
    moteSpeed[i] = 0.34 + Math.random() * 0.24;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSpeed', new THREE.BufferAttribute(moteSpeed, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: makeGlowTexture('rgba(232,253,255,0.96)', 'rgba(135,215,255,0.44)') },
      uTime: { value: 0 },
      uScale: { value: initialPointScale },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSpeed;
      uniform float uTime;
      uniform float uScale;
      void main() {
        vec3 p = position;
        p.y = 0.4 + mod(p.y + uTime * aSpeed, 10.8);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(0.14 * uScale / max(0.5, -mvPosition.z), 1.5, 42.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(tex.rgb, tex.a * 0.84);
      }
    `,
  });
  group.add(new THREE.Points(moteGeo, moteMat));

  // Dreamy Aurora Borealis curtain blending emerald-cyan into violet-blush behind the spire
  const auroraGeo = new THREE.PlaneGeometry(48, 13, 48, 8);
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 7.0 + uTime * 0.35) * 2.2 + cos(uv.x * 13.0 - uTime * 0.25) * 1.1;
        p.z += wave;
        p.y += sin(uv.x * 4.5 + uTime * 0.2) * 0.85;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float curtain = 0.55 + 0.45 * sin(vUv.x * 26.0 + uTime * 0.55 + sin(vUv.x * 9.0 - uTime * 0.3) * 2.4);
        float verticalFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        vec3 colCyan   = vec3(0.16, 0.84, 1.00);
        vec3 colEmerald= vec3(0.16, 0.90, 0.78);
        vec3 colViolet = vec3(0.68, 0.44, 0.98);
        vec3 colBlush  = vec3(0.96, 0.52, 0.80);
        vec3 color = mix(colEmerald, colCyan, smoothstep(0.22, 0.62, vUv.y));
        color = mix(color, colViolet, smoothstep(0.52, 0.88, vUv.y) * 0.82);
        color = mix(color, colBlush, smoothstep(0.22, 0.75, sin(vUv.x * 4.2 + uTime * 0.18) * 0.5 + 0.5) * 0.52);
        float alpha = curtain * verticalFade * edgeFade * 0.46;
        gl_FragColor = vec4(color, alpha);
      }
    `,
  });
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(4.5, 13.8, -22.5);
  auroraMesh.rotation.x = 0.12;
  group.add(auroraMesh);

  return {
    group,
    spireStar,
    castleLight,
    violetLight,
    chandelier,
    moteMat,
    stairEdgeMat,
    auroraMat,
  };
}
