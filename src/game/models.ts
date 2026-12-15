import * as THREE from 'three';
import { CompanionBlueprint } from './companions';
import { PlayerAccessory } from './types';
import { BeaconDef } from './worldMath';
import { drawLabelCanvas } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  chestGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  headGroup: THREE.Group;
  capePivot?: THREE.Group;
  shadowDisc: THREE.Mesh;
  labelSprite?: THREE.Sprite;
  labelCanvas?: HTMLCanvasElement;
  labelTex?: THREE.CanvasTexture;
  lastSpeechRendered?: string;
}

export function createCharacterRig(options: {
  name: string;
  accentColor: string;
  shirtHex: number;
  trimHex: number;
  hatHex: number;
  skinHex: number;
  accessory: CompanionBlueprint['accessory'] | PlayerAccessory;
  shadowMap: THREE.Texture;
  castShadow: boolean;
  includeLabel: boolean;
}): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c26,
    roughness: 0.78,
    metalness: 0.08,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.9,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x2d3a4b,
    roughness: 0.75,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: options.shirtHex,
    roughness: 0.56,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: options.trimHex,
    roughness: 0.28,
    metalness: 0.55,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: options.hatHex,
    roughness: 0.52,
    metalness: 0.1,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: options.skinHex,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x2a1d17,
    roughness: 0.72,
    metalness: 0.05,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: options.shirtHex,
    roughness: 0.2,
    metalness: 0.1,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
  });

  // Ground contact shadow disc at y = 0.025
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.74, 22),
    new THREE.MeshBasicMaterial({
      map: options.shadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // Articulated 2-segment Legs (hip y = 0.70 -> knee -> shin -> sculpted boot)
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.72, 0);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), pantsMat);
    legPivot.add(hipCap);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.34, 12), pantsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = options.castShadow;
    legPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.34, 0);
    legPivot.add(shinPivot);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.108, 10, 8), trimMat);
    kneePad.scale.set(1, 0.85, 1.15);
    shinPivot.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.09, 0.26, 12), pantsMat);
    shin.position.y = -0.13;
    shin.castShadow = options.castShadow;
    shinPivot.add(shin);

    // Sculpted 3D boot (cuff + upper + toe cap + sole tread)
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.115, 0.08, 12), trimMat);
    cuff.position.y = -0.25;
    shinPivot.add(cuff);

    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.13, 0.28), bootMat);
    bootUpper.position.set(0, -0.31, 0.03);
    bootUpper.castShadow = options.castShadow;
    shinPivot.add(bootUpper);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), bootMat);
    toeCap.scale.set(1.0, 0.65, 1.15);
    toeCap.position.set(0, -0.32, 0.16);
    shinPivot.add(toeCap);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.05, 0.35), soleMat);
    sole.position.set(0, -0.365, 0.05);
    shinPivot.add(sole);

    bodyGroup.add(legPivot);
    return { legPivot, shinPivot };
  };

  const leftLegBuilt = makeLeg(-0.18);
  const rightLegBuilt = makeLeg(0.18);

  // Pelvis / hip base
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.26, 0.18, 14), pantsMat);
  pelvis.position.y = 0.74;
  bodyGroup.add(pelvis);

  // Sculpted Lathe Torso inside chestGroup (for breathing + lean)
  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.78, 0);
  bodyGroup.add(chestGroup);

  const torsoProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.27, 0.18),
    new THREE.Vector2(0.34, 0.45),
    new THREE.Vector2(0.31, 0.66),
    new THREE.Vector2(0.16, 0.74),
    new THREE.Vector2(0.01, 0.76),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 16);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.scale.set(1.06, 1.0, 0.82);
  torsoMesh.castShadow = options.castShadow;
  chestGroup.add(torsoMesh);

  // Collar + metallic chest emblem
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.045, 8, 16), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.69, 0.02);
  chestGroup.add(collar);

  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), trimMat);
  emblem.scale.set(1, 1.2, 0.45);
  emblem.position.set(0.11, 0.48, 0.27);
  chestGroup.add(emblem);

  // Belt + 3D buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.1, 16), bootMat);
  belt.scale.set(1.06, 1, 0.84);
  belt.position.y = 0.08;
  chestGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.07), trimMat);
  buckle.position.set(0, 0.08, 0.27);
  chestGroup.add(buckle);

  // Articulated 2-segment Arms (shoulder -> upper arm -> elbow -> forearm -> sculpted hand + thumb)
  const makeArm = (xOffset: number, sideSign: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 0.59, 0);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), shirtMat);
    shoulderCap.castShadow = options.castShadow;
    armPivot.add(shoulderCap);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.26, 10), shirtMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = options.castShadow;
    armPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.28, 0);
    armPivot.add(forearmPivot);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), shirtMat);
    forearmPivot.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.072, 0.23, 10), shirtMat);
    forearm.position.y = -0.12;
    forearm.castShadow = options.castShadow;
    forearmPivot.add(forearm);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 10), trimMat);
    cuff.position.y = -0.23;
    forearmPivot.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
    hand.scale.set(0.95, 1.1, 0.85);
    hand.position.y = -0.29;
    forearmPivot.add(hand);

    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), skinMat);
    thumb.position.set(-sideSign * 0.06, -0.27, 0.045);
    forearmPivot.add(thumb);

    chestGroup.add(armPivot);
    return { armPivot, forearmPivot };
  };

  const leftArmBuilt = makeArm(-0.41, -1);
  const rightArmBuilt = makeArm(0.41, 1);

  // Neck + Sculpted 3D Head & Expressive Face
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.14, 10), skinMat);
  neck.position.y = 0.76;
  chestGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.0, 0);
  chestGroup.add(headGroup);

  // Cranium + subtle jaw contour
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.285, 18, 16), skinMat);
  cranium.scale.set(0.98, 1.04, 1.02);
  cranium.castShadow = options.castShadow;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  jaw.scale.set(0.95, 0.75, 0.96);
  jaw.position.set(0, -0.11, 0.05);
  headGroup.add(jaw);

  // 3D Ears
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), skinMat);
  earL.scale.set(0.48, 0.95, 0.7);
  earL.position.set(-0.27, -0.01, 0);
  const earR = earL.clone();
  earR.position.x = 0.27;
  headGroup.add(earL, earR);

  // 3D Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.095, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.01, 0.305);
  headGroup.add(nose);

  // Layered 3D Eyes (sclera + colored iris + pupil + specular glint) + 3D Eyebrows
  const makeEye = (ex: number) => {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(ex, 0.045, 0.245);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), scleraMat);
    sclera.scale.set(1.0, 1.15, 0.55);
    eyeGrp.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), irisMat);
    iris.scale.set(1, 1.1, 0.5);
    iris.position.z = 0.02;
    eyeGrp.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pupilMat);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.z = 0.032;
    eyeGrp.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), scleraMat);
    glint.position.set(0.013, 0.015, 0.04);
    eyeGrp.add(glint);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.035), hairMat);
    brow.position.set(0, 0.075, 0.012);
    brow.rotation.z = ex < 0 ? 0.08 : -0.08;
    eyeGrp.add(brow);

    headGroup.add(eyeGrp);
  };
  makeEye(-0.1);
  makeEye(0.1);

  // Warm smile
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI * 0.8), bootMat);
  mouth.rotation.z = Math.PI * 1.1;
  mouth.position.set(0, -0.085, 0.27);
  headGroup.add(mouth);

  // Back hair cap + side tufts
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.295, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  backHair.rotation.x = -0.35;
  backHair.position.set(0, 0.04, -0.03);
  headGroup.add(backHair);

  let capePivot: THREE.Group | undefined;

  // Bespoke Multi-Part 3D Gear & Outfits
  if (options.accessory === 'heroPack') {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hatMat,
    );
    capDome.position.y = 0.05;
    headGroup.add(capDome);

    const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), trimMat);
    capButton.position.y = 0.35;
    headGroup.add(capButton);

    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.04, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7), trimMat);
    visor.position.set(0, 0.09, 0.08);
    headGroup.add(visor);

    // Detailed Hiking Backpack + bedroll + straps
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), trimMat);
    pack.position.set(0, 0.39, -0.32);
    pack.castShadow = options.castShadow;
    chestGroup.add(pack);

    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.48, 12), hatMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.65, -0.32);
    chestGroup.add(bedroll);

    for (const sx of [-0.15, 0.15]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.52, 0.44), bootMat);
      strap.position.set(sx, 0.41, -0.05);
      chestGroup.add(strap);
    }
  } else if (options.accessory === 'cape') {
    // Sanan's Commander Cape + Shoulder Pauldrons + Compass Crown
    for (const sx of [-0.36, 0.36]) {
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        trimMat,
      );
      pauldron.position.set(sx, 0.64, 0);
      pauldron.rotation.z = sx < 0 ? 0.3 : -0.3;
      chestGroup.add(pauldron);
    }

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.65, -0.24);
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.24, 0);
    capeShape.lineTo(0.24, 0);
    capeShape.lineTo(0.38, -0.82);
    capeShape.lineTo(-0.38, -0.82);
    capeShape.closePath();
    const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    });
    const capeMesh = new THREE.Mesh(capeGeo, hatMat);
    capeMesh.rotation.x = 0.14;
    capeMesh.castShadow = options.castShadow;
    capePivot.add(capeMesh);
    chestGroup.add(capePivot);

    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.032, 8, 18), trimMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 0.18;
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), trimMat);
    crest.position.set(0, 0.26, 0.24);
    headGroup.add(circlet, crest);
  } else if (options.accessory === 'headband') {
    // Khyam's Athletic Headband + Trailing Ribbons + Hair Spikes
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.09, 16), trimMat);
    band.position.y = 0.11;
    headGroup.add(band);

    for (let s = -2; s <= 2; s++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), hairMat);
      spike.position.set(s * 0.075, 0.29, 0.04 - Math.abs(s) * 0.03);
      spike.rotation.x = 0.25;
      headGroup.add(spike);
    }

    capePivot = new THREE.Group();
    capePivot.position.set(0, 0.12, -0.3);
    for (const rx of [-0.07, 0.07]) {
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.02), trimMat);
      ribbon.position.set(rx, -0.15, -0.06);
      ribbon.rotation.x = 0.38;
      ribbon.rotation.z = rx * 2;
      capePivot.add(ribbon);
    }
    headGroup.add(capePivot);
  } else if (options.accessory === 'goggles') {
    // Talha's Brass Steampunk Goggles + Tool Belt
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.302, 0.302, 0.08, 16), bootMat);
    strap.position.y = 0.15;
    headGroup.add(strap);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
    });

    for (const gx of [-0.11, 0.11]) {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14), trimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(gx, 0.16, 0.27);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 12), glassMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(gx, 0.16, 0.275);
      headGroup.add(rim, lens);
    }

    // Mini wrench on hip
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.05), trimMat);
    wrench.position.set(0.35, 0.02, 0.06);
    wrench.rotation.z = -0.25;
    chestGroup.add(wrench);
  } else if (options.accessory === 'hood') {
    // Sangeen's Layered Ranger Hood + Mantle + Scout Staff
    const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.37, 0.46, 10), hatMat);
    cowl.position.set(0, 0.26, -0.04);
    cowl.rotation.x = -0.18;
    headGroup.add(cowl);

    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.24, 14), hatMat);
    mantle.position.y = 0.56;
    chestGroup.add(mantle);

    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.35, 8), bootMat);
    staff.position.set(-0.28, 0.45, -0.28);
    staff.rotation.z = -0.24;
    const staffOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), trimMat);
    staffOrb.position.set(-0.44, 1.08, -0.28);
    chestGroup.add(staff, staffOrb);
  } else if (options.accessory === 'apron') {
    // Hassan's Merchant Apron + Coin Pouch + Tasseled Fez
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.06), trimMat);
    apron.position.set(0, 0.16, 0.27);
    chestGroup.add(apron);

    const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), trimMat);
    pouch.position.set(-0.32, 0.05, 0.12);
    chestGroup.add(pouch);

    const fez = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.22, 14), hatMat);
    fez.position.y = 0.34;
    const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.16, 6), trimMat);
    tassel.position.set(0.18, 0.32, 0.04);
    tassel.rotation.z = -0.45;
    headGroup.add(fez, tassel);
  } else if (options.accessory === 'satchel') {
    // Azan's Explorer Brim Hat + Diagonal Satchel + Glowing Rune Lantern
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.045, 18), hatMat);
    brim.position.y = 0.2;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.22, 16), hatMat);
    crown.position.y = 0.31;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.05, 16), trimMat);
    band.position.y = 0.24;
    headGroup.add(brim, crown, band);

    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.26), trimMat);
    satchel.position.set(-0.36, 0.12, 0.04);
    chestGroup.add(satchel);

    const lantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      }),
    );
    lantern.position.set(0.35, 0.08, 0.12);
    chestGroup.add(lantern);
  } else if (options.accessory === 'scarf') {
    // Azlan's Knit Scarf + Trailing Tail + Pom-Pom Beanie
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.085, 10, 18), trimMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.67, 0.02);
    chestGroup.add(scarf);

    capePivot = new THREE.Group();
    capePivot.position.set(0.18, 0.63, 0.16);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.06), trimMat);
    tail.position.y = -0.18;
    tail.rotation.z = 0.15;
    capePivot.add(tail);
    chestGroup.add(capePivot);

    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hatMat,
    );
    beanie.rotation.z = -0.2;
    beanie.position.y = 0.07;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), trimMat);
    pom.position.set(0.08, 0.38, 0);
    headGroup.add(beanie, pom);
  }

  let labelSprite: THREE.Sprite | undefined;
  let labelCanvas: HTMLCanvasElement | undefined;
  let labelTex: THREE.CanvasTexture | undefined;

  if (options.includeLabel) {
    labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 160;
    drawLabelCanvas(labelCanvas, options.name, options.accentColor, '');
    labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const spriteMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthWrite: false,
    });
    labelSprite = new THREE.Sprite(spriteMat);
    labelSprite.position.set(0, 2.75, 0);
    labelSprite.scale.set(3.8, 1.18, 1);
    root.add(labelSprite);
  }

  return {
    root,
    bodyGroup,
    chestGroup,
    leftArm: leftArmBuilt.armPivot,
    rightArm: rightArmBuilt.armPivot,
    leftForearm: leftArmBuilt.forearmPivot,
    rightForearm: rightArmBuilt.forearmPivot,
    leftLeg: leftLegBuilt.legPivot,
    rightLeg: rightLegBuilt.legPivot,
    leftShin: leftLegBuilt.shinPivot,
    rightShin: rightLegBuilt.shinPivot,
    headGroup,
    capePivot,
    shadowDisc,
    labelSprite,
    labelCanvas,
    labelTex,
    lastSpeechRendered: '',
  };
}

export interface BeaconVisual {
  group: THREE.Group;
  flame: THREE.Mesh;
  beam: THREE.Mesh;
  pointLight: THREE.PointLight | null;
}

export function createBeaconVisual(
  beacon: BeaconDef,
  groundY: number,
  stoneMap: THREE.Texture,
  stoneBump: THREE.Texture,
  castShadow: boolean,
  withPointLight: boolean,
): BeaconVisual {
  const group = new THREE.Group();
  group.position.set(beacon.x, groundY, beacon.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stoneMap,
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.82,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.22,
    metalness: 0.88,
  });

  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 0.6, 8), stoneMat);
  base1.position.y = 0.3;
  base1.receiveShadow = true;
  base1.castShadow = castShadow;
  group.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.3, 0.55, 8), stoneMat);
  base2.position.y = 0.85;
  base2.castShadow = castShadow;
  group.add(base2);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.5, 0.45), stoneMat);
    pillar.position.set(Math.cos(a) * 1.9, 1.55, Math.sin(a) * 1.9);
    pillar.castShadow = castShadow;
    group.add(pillar);
  }

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.55, 0.9, 12), goldMat);
  bowl.position.y = 1.65;
  bowl.castShadow = castShadow;
  group.add(bowl);

  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xff8c00,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 1), flameMat);
  flame.position.y = 2.55;
  flame.visible = false;
  group.add(flame);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 36, 12, 1, true), beamMat);
  beam.position.y = 20;
  beam.visible = false;
  group.add(beam);

  let pointLight: THREE.PointLight | null = null;
  if (withPointLight) {
    pointLight = new THREE.PointLight(0xffb703, 0, 22, 1.6);
    pointLight.position.set(0, 3.2, 0);
    group.add(pointLight);
  }

  return { group, flame, beam, pointLight };
}

export function createCrystalMesh(shadowMap: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.82,
    clearcoat: 1.0,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalMat);
  core.scale.set(0.78, 1.35, 0.78);
  core.position.y = 1.15;
  g.add(core);

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0.75,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.055, 8, 20), ringMat);
  ring.position.y = 1.15;
  ring.rotation.x = Math.PI / 3;
  g.add(ring);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.65, 16),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.75 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  return g;
}

export function createCoinMesh(ruby = false): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: ruby ? 0xf43f5e : 0xfde047,
    emissive: ruby ? 0xbe123c : 0xca8a04,
    emissiveIntensity: ruby ? 0.65 : 0.45,
    roughness: 0.18,
    metalness: 0.88,
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(ruby ? 0.42 : 0.34, ruby ? 0.42 : 0.34, 0.1, 14), mat);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = 0.75;
  g.add(disc);
  return g;
}

export function createTargetMesh(): THREE.Group {
  const g = new THREE.Group();
  const outerMat = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    emissive: 0x0f766e,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.6,
  });
  const bullMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.13, 10, 22), outerMat);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), bullMat);
  g.add(ring, core);
  return g;
}

export function createCrownZoneMesh(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.9, 36), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.6, 12, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = 6;
  g.add(ring, beam);
  return g;
}

export function createPadMesh(type: 'speed' | 'jump'): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4 });
  const glowColor = type === 'speed' ? 0x14b8a6 : 0x38bdf8;
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.3,
  });

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.2, 16), baseMat);
  rim.position.y = 0.1;
  g.add(rim);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.24, 16), glowMat);
  core.position.y = 0.11;
  g.add(core);

  const chevron = new THREE.Mesh(
    type === 'speed' ? new THREE.ConeGeometry(0.45, 0.85, 4) : new THREE.TorusGeometry(0.65, 0.09, 8, 18),
    glowMat,
  );
  chevron.rotation.x = Math.PI / 2;
  chevron.position.y = type === 'speed' ? 0.38 : 0.42;
  g.add(chevron);

  return g;
}

export function createDroneHazardMesh(shadowMap: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.8,
    roughness: 0.25,
  });

  const sphere = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), bodyMat);
  sphere.position.y = 0.85;
  g.add(sphere);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.09, 8, 16), accentMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.85;
  g.add(ring);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), accentMat);
  eye.position.set(0, 0.9, 0.56);
  g.add(eye);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 16),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.7 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  return g;
}

export function createMysteryBoxMesh(): THREE.Group {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0xec4899,
    emissive: 0xbe185d,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.25,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.75,
  });

  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), boxMat);
  cube.position.y = 0.75;
  g.add(cube);

  const band1 = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.2, 1.02), ribbonMat);
  band1.position.y = 0.75;
  const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.02, 1.02), ribbonMat);
  band2.position.y = 0.75;
  g.add(band1, band2);

  return g;
}
