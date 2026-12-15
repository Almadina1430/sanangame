import * as THREE from 'three';

export interface ProceduralTextureSet {
  meadowMap: THREE.CanvasTexture;
  meadowBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Meadow grass albedo + micro-relief bump map (512x512)
  const meadowCanvas = document.createElement('canvas');
  meadowCanvas.width = 512;
  meadowCanvas.height = 512;
  const mctx = meadowCanvas.getContext('2d')!;

  const meadowBumpCanvas = document.createElement('canvas');
  meadowBumpCanvas.width = 512;
  meadowBumpCanvas.height = 512;
  const mbctx = meadowBumpCanvas.getContext('2d')!;

  mctx.fillStyle = '#479c47';
  mctx.fillRect(0, 0, 512, 512);
  mbctx.fillStyle = '#787878';
  mbctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 220; i++) {
    const px = Math.abs((Math.sin(i * 19.13) * 43758.54) % 1) * 512;
    const py = Math.abs((Math.sin(i * 47.71) * 43758.54) % 1) * 512;
    const r = 14 + (i % 18);
    mctx.fillStyle =
      i % 3 === 0
        ? 'rgba(92, 184, 86, 0.28)'
        : i % 3 === 1
          ? 'rgba(56, 134, 62, 0.28)'
          : 'rgba(116, 150, 74, 0.16)';
    mctx.beginPath();
    mctx.arc(px, py, r, 0, Math.PI * 2);
    mctx.fill();

    mbctx.fillStyle = i % 2 === 0 ? 'rgba(170,170,170,0.22)' : 'rgba(90,90,90,0.22)';
    mbctx.beginPath();
    mbctx.arc(px, py, r * 0.7, 0, Math.PI * 2);
    mbctx.fill();
  }

  for (let i = 0; i < 2200; i++) {
    const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * 512;
    const py = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * 512;
    mctx.fillStyle =
      i % 4 === 0
        ? 'rgba(122, 206, 102, 0.45)'
        : i % 4 === 1
          ? 'rgba(54, 132, 60, 0.45)'
          : i % 4 === 2
            ? 'rgba(139, 218, 114, 0.35)'
            : 'rgba(90, 120, 62, 0.25)';
    mctx.fillRect(px, py, 2, 7);

    mbctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.35)' : 'rgba(70,70,70,0.3)';
    mbctx.fillRect(px, py, 2, 6);
  }

  const meadowMap = new THREE.CanvasTexture(meadowCanvas);
  meadowMap.colorSpace = THREE.SRGBColorSpace;
  meadowMap.wrapS = THREE.RepeatWrapping;
  meadowMap.wrapT = THREE.RepeatWrapping;
  meadowMap.repeat.set(16, 16);
  meadowMap.anisotropy = maxAnisotropy;

  const meadowBump = new THREE.CanvasTexture(meadowBumpCanvas);
  meadowBump.wrapS = THREE.RepeatWrapping;
  meadowBump.wrapT = THREE.RepeatWrapping;
  meadowBump.repeat.set(16, 16);

  // 2. Weathered granite masonry texture + bump map
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 256;
  stoneCanvas.height = 256;
  const sctx = stoneCanvas.getContext('2d')!;
  sctx.fillStyle = '#6f7b87';
  sctx.fillRect(0, 0, 256, 256);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#555555';
  bctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const shade = 142 + ((row * 11 + col * 17) % 28);
      sctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 11})`;
      sctx.fillRect(x + 3, y + 3, 58, 58);

      // Subtle stone grain speckles
      for (let k = 0; k < 14; k++) {
        const sx = x + 6 + ((k * 19 + row * 7) % 48);
        const sy = y + 6 + ((k * 23 + col * 11) % 48);
        sctx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(30,41,59,0.12)';
        sctx.fillRect(sx, sy, 4, 3);
      }

      bctx.fillStyle = '#dcdcdc';
      bctx.fillRect(x + 4, y + 4, 56, 56);
    }
  }
  const stoneMap = new THREE.CanvasTexture(stoneCanvas);
  stoneMap.colorSpace = THREE.SRGBColorSpace;
  stoneMap.wrapS = THREE.RepeatWrapping;
  stoneMap.wrapT = THREE.RepeatWrapping;
  stoneMap.repeat.set(2, 2);
  stoneMap.anisotropy = maxAnisotropy;

  const stoneBump = new THREE.CanvasTexture(bumpCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.repeat.set(2, 2);

  // 3. Rich oak plank texture + woodgrain bump map
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wctx = woodCanvas.getContext('2d')!;

  const woodBumpCanvas = document.createElement('canvas');
  woodBumpCanvas.width = 256;
  woodBumpCanvas.height = 256;
  const wbctx = woodBumpCanvas.getContext('2d')!;

  wctx.fillStyle = '#8b5a2e';
  wctx.fillRect(0, 0, 256, 256);
  wbctx.fillStyle = '#606060';
  wbctx.fillRect(0, 0, 256, 256);

  for (let p = 0; p < 8; p++) {
    const py = p * 32;
    wctx.fillStyle = p % 2 === 0 ? '#a4703f' : '#8d5d33';
    wctx.fillRect(0, py + 2, 256, 28);
    wbctx.fillStyle = '#b8b8b8';
    wbctx.fillRect(0, py + 2, 256, 28);

    // Woodgrain streaks
    for (let g = 0; g < 6; g++) {
      wctx.fillStyle = g % 2 === 0 ? 'rgba(68, 39, 17, 0.25)' : 'rgba(218, 168, 112, 0.14)';
      wctx.fillRect(0, py + 4 + g * 4, 256, 2);
      wbctx.fillStyle = g % 2 === 0 ? '#909090' : '#d2d2d2';
      wbctx.fillRect(0, py + 4 + g * 4, 256, 1);
    }

    // Iron nails at plank ends
    wctx.fillStyle = '#2d3748';
    wctx.fillRect(10, py + 7, 4, 4);
    wctx.fillRect(10, py + 20, 4, 4);
    wctx.fillRect(240, py + 7, 4, 4);
    wctx.fillRect(240, py + 20, 4, 4);

    // Seam
    wctx.fillStyle = '#533216';
    wctx.fillRect(0, py, 256, 2);
    wbctx.fillStyle = '#383838';
    wbctx.fillRect(0, py, 256, 2);
  }
  const woodMap = new THREE.CanvasTexture(woodCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = THREE.RepeatWrapping;
  woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.repeat.set(3, 1);
  woodMap.anisotropy = maxAnisotropy;

  const woodBump = new THREE.CanvasTexture(woodBumpCanvas);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.repeat.set(3, 1);

  // 4. Tileable Water Normal Map (DataTexture from smooth analytic wave derivatives)
  const wSize = 128;
  const normalData = new Uint8Array(wSize * wSize * 4);
  for (let y = 0; y < wSize; y++) {
    for (let x = 0; x < wSize; x++) {
      const u = (x / wSize) * Math.PI * 2;
      const v = (y / wSize) * Math.PI * 2;
      const dx =
        Math.cos(u * 2 + v * 1) * 0.24 +
        Math.cos(u * 3 - v * 2) * 0.16 +
        Math.sin(u * 1 - v * 3) * 0.14;
      const dy =
        Math.sin(u * 1 + v * 2) * 0.24 +
        Math.cos(u * 2 + v * 3) * 0.16 +
        Math.cos(u * 3 - v * 1) * 0.14;
      const nx = -dx * 0.35;
      const ny = -dy * 0.35;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * wSize + x) * 4;
      normalData[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }
  const waterNormalMap = new THREE.DataTexture(
    normalData,
    wSize,
    wSize,
    THREE.RGBAFormat,
  ) as unknown as THREE.CanvasTexture;
  waterNormalMap.wrapS = THREE.RepeatWrapping;
  waterNormalMap.wrapT = THREE.RepeatWrapping;
  waterNormalMap.repeat.set(34, 34);
  waterNormalMap.needsUpdate = true;

  // 5. Soft radial contact shadow disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shctx = shadowCanvas.getContext('2d')!;
  const grad = shctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 25, 38, 0.58)');
  grad.addColorStop(0.55, 'rgba(15, 25, 38, 0.25)');
  grad.addColorStop(1, 'rgba(15, 25, 38, 0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  return {
    meadowMap,
    meadowBump,
    stoneMap,
    stoneBump,
    woodMap,
    woodBump,
    waterNormalMap,
    contactShadowMap,
    dispose: () => {
      meadowMap.dispose();
      meadowBump.dispose();
      stoneMap.dispose();
      stoneBump.dispose();
      woodMap.dispose();
      woodBump.dispose();
      waterNormalMap.dispose();
      contactShadowMap.dispose();
    },
  };
}

export function drawLabelCanvas(
  canvas: HTMLCanvasElement,
  name: string,
  accentColor: string,
  speechText: string,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (speechText) {
    ctx.font = '600 19px "Plus Jakarta Sans", sans-serif';
    const maxBubbleW = w - 16;
    const clipped =
      speechText.length > 44 ? `${speechText.slice(0, 42)}…` : speechText;
    const textW = Math.min(maxBubbleW - 28, ctx.measureText(clipped).width);
    const bubbleW = Math.max(150, textW + 30);
    const bubbleX = (w - bubbleW) / 2;
    const bubbleY = 12;
    const bubbleH = 52;

    ctx.fillStyle = 'rgba(255, 252, 245, 0.96)';
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(bubbleX, bubbleY, bubbleW, bubbleH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1d2733';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clipped, w / 2, bubbleY + bubbleH / 2);
  }

  ctx.font = '700 26px "Outfit", sans-serif';
  const nameW = ctx.measureText(name).width + 36;
  const tagX = (w - nameW) / 2;
  const tagY = h - 54;
  const tagH = 42;

  ctx.fillStyle = 'rgba(20, 30, 44, 0.88)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(tagX, tagY, nameW, tagH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, w / 2, tagY + tagH / 2 + 1);
}
