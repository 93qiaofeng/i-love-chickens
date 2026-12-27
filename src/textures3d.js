(function (globalScope) {
  'use strict';

  function makeCanvas(w, h) {
    let c = null;
    if (typeof document !== 'undefined' && document.createElement) {
      c = document.createElement('canvas');
    } else if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
      c = wx.createCanvas();
    }
    c.width = w;
    c.height = h;
    return c;
  }

  function makeRng(seed) {
    let s = seed || 12345;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function toTexture(THREE, canvas, repeatX, repeatY, isSRGB, clampEdge) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (repeatX || repeatY) tex.repeat.set(repeatX || 1, repeatY || 1);
    if (isSRGB && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createTextures(THREE) {
    const cache = {};

    // 1. Packed Rural Earth Albedo + Bump Map (泥巴地)
    {
      const c = makeCanvas(512, 512);
      const b = makeCanvas(512, 512);
      const g = c.getContext('2d');
      const bg = b.getContext('2d');
      const rnd = makeRng(101);
      g.fillStyle = '#C69F6A';
      g.fillRect(0, 0, 512, 512);
      bg.fillStyle = '#808080';
      bg.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 460; i++) {
        const x = rnd() * 512, y = rnd() * 512;
        const r = 6 + rnd() * 30;
        const dark = rnd() > 0.5;
        g.fillStyle = dark ? `rgba(148, 108, 60, ${0.06 + rnd() * 0.08})` : `rgba(228, 198, 148, ${0.06 + rnd() * 0.09})`;
        g.beginPath(); g.ellipse(x, y, r * 1.4, r, rnd() * 3.14, 0, Math.PI * 2); g.fill();
        bg.fillStyle = dark ? 'rgba(65,65,65,0.12)' : 'rgba(190,190,190,0.12)';
        bg.beginPath(); bg.ellipse(x, y, r * 1.2, r * 0.9, rnd() * 3.14, 0, Math.PI * 2); bg.fill();
      }
      for (let i = 0; i < 1200; i++) {
        const x = rnd() * 512, y = rnd() * 512, sz = 1.4 + rnd() * 2.4;
        g.fillStyle = rnd() > 0.45 ? 'rgba(92, 66, 36, 0.22)' : 'rgba(246, 228, 194, 0.24)';
        g.fillRect(x, y, sz, sz * 0.8);
        bg.fillStyle = rnd() > 0.5 ? 'rgba(220,220,220,0.3)' : 'rgba(40,40,40,0.3)';
        bg.fillRect(x, y, sz, sz);
      }
      cache.earth = toTexture(THREE, c, 8, 8, true);
      cache.earthBump = toTexture(THREE, b, 8, 8, false);

      // 1b. Rich Dark Moist Tilled Vegetable Garden Soil (肥沃深褐翻耕菜地土)
      {
        const gc = makeCanvas(256, 256);
        const gb = makeCanvas(256, 256);
        const gg = gc.getContext('2d');
        const gbg = gb.getContext('2d');
        const grnd = makeRng(155);
        gg.fillStyle = '#533B26';
        gg.fillRect(0, 0, 256, 256);
        gbg.fillStyle = '#808080';
        gbg.fillRect(0, 0, 256, 256);
        // Subtle hoe-furrow horizontal ridges & moist clods
        for (let y = 0; y < 256; y += 16) {
          gg.fillStyle = 'rgba(34, 22, 12, 0.24)';
          gg.fillRect(0, y, 256, 5);
          gg.fillStyle = 'rgba(118, 88, 56, 0.18)';
          gg.fillRect(0, y + 6, 256, 4);
          gbg.fillStyle = '#404040';
          gbg.fillRect(0, y, 256, 5);
          gbg.fillStyle = '#C4C4C4';
          gbg.fillRect(0, y + 6, 256, 5);
        }
        for (let i = 0; i < 650; i++) {
          const x = grnd() * 256, y = grnd() * 256, r = 1.5 + grnd() * 4.5;
          gg.fillStyle = grnd() > 0.5 ? 'rgba(32, 20, 10, 0.30)' : 'rgba(130, 98, 66, 0.24)';
          gg.beginPath(); gg.arc(x, y, r, 0, Math.PI * 2); gg.fill();
          gbg.fillStyle = grnd() > 0.5 ? 'rgba(220,220,220,0.35)' : 'rgba(40,40,40,0.35)';
          gbg.beginPath(); gbg.arc(x, y, r, 0, Math.PI * 2); gbg.fill();
        }
        cache.gardenSoil = toTexture(THREE, gc, 3, 2, true);
        cache.gardenSoilBump = toTexture(THREE, gb, 3, 2, false);
      }

      // Load real photorealistic seamless PBR textures (mud ground, plastered brick wall, curved roof tiles)
      // with zero-duplicate-download clone helper so every wall segment keeps razor-sharp physical texel density!
      cache.makeTiledClone = function (baseTex, rx, ry) {
        if (!baseTex) return null;
        const cl = baseTex.clone();
        cl.wrapS = THREE.RepeatWrapping;
        cl.wrapT = THREE.RepeatWrapping;
        cl.repeat.set(rx || 1, ry || 1);
        if (baseTex.encoding) cl.encoding = baseTex.encoding;
        cl.anisotropy = 8;
        if (baseTex.image) {
          cl.image = baseTex.image;
          cl.needsUpdate = true;
        }
        if (!baseTex.__clones) baseTex.__clones = [];
        baseTex.__clones.push(cl);
        return cl;
      };

      const loadSeamlessPBR = (tl, url, rx, ry, isSRGB) => {
        const tex = tl.load(url, (t) => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(rx, ry);
          if (isSRGB && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
          t.anisotropy = 8;
          t.needsUpdate = true;
          if (tex.__clones) {
            for (const c of tex.__clones) {
              c.image = t.image;
              c.needsUpdate = true;
            }
          }
        });
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(rx, ry);
        if (isSRGB && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 8;
        return tex;
      };

      if (THREE.TextureLoader && typeof window !== 'undefined') {
        const tl = new THREE.TextureLoader();
        cache.earthReal = loadSeamlessPBR(tl, './assets/ground_mud_albedo.jpg?v=2', 4.5, 4.5, true);
        cache.earthRealBump = loadSeamlessPBR(tl, './assets/ground_mud_bump.jpg?v=2', 4.5, 4.5, false);

        cache.plasterWallReal = loadSeamlessPBR(tl, './assets/wall_plaster_albedo.jpg?v=2', 2, 1, true);
        cache.plasterWallRealBump = loadSeamlessPBR(tl, './assets/wall_plaster_bump.jpg?v=2', 2, 1, false);

        cache.roofTilesReal = loadSeamlessPBR(tl, './assets/roof_tile_albedo.jpg?v=2', 4, 1, true);
        cache.roofTilesRealBump = loadSeamlessPBR(tl, './assets/roof_tile_bump.jpg?v=2', 4, 1, false);

        cache.outerMeadow = loadSeamlessPBR(tl, './assets/outer_meadow_albedo.jpg?v=1', 26, 26, true);
        cache.outerMeadowBump = loadSeamlessPBR(tl, './assets/outer_meadow_bump.jpg?v=1', 26, 26, false);
        cache.outerRoad = loadSeamlessPBR(tl, './assets/outer_road_albedo.jpg?v=1', 1.4, 9, true);

        // Load Blender 4.5 Cycles Ray-Traced Global Illumination Lightmaps (Plan B — 2048px Ground + 5 Walls!)
        const loadLM = (file) => {
          const t = tl.load('./assets/lightmaps/' + file + '?v=5', (tex) => {
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.anisotropy = 8;
            tex.needsUpdate = true;
          });
          t.wrapS = THREE.ClampToEdgeWrapping;
          t.wrapT = THREE.ClampToEdgeWrapping;
          t.anisotropy = 8;
          return t;
        };
        cache.lightmaps = {
          yardGround: loadLM('lm_yard_ground.jpg'),
          wallSouthL: loadLM('lm_wall_south_L.jpg'),
          wallSouthR: loadLM('lm_wall_south_R.jpg'),
          wallNorth:  loadLM('lm_wall_north.jpg'),
          wallEast:   loadLM('lm_wall_east.jpg'),
          wallWest:   loadLM('lm_wall_west.jpg')
        };

        // Load Poly Haven CC0 Real PBR Normal, Roughness & Mossy Ground Maps (Route 1 Detail Overhaul!)
        cache.pbr = {
          mudGritDiff:  loadSeamlessPBR(tl, './assets/pbr/mud_grit_Diffuse.jpg?v=1', 11, 11, true),
          mudGritNorm:  loadSeamlessPBR(tl, './assets/pbr/mud_grit_nor_gl.jpg?v=1', 11, 11, false),
          mudGritRough: loadSeamlessPBR(tl, './assets/pbr/mud_grit_Rough.jpg?v=1', 11, 11, false),
          mudMossDiff:  loadSeamlessPBR(tl, './assets/pbr/mud_moss_Diffuse.jpg?v=1', 10, 10, true),
          mudMossNorm:  loadSeamlessPBR(tl, './assets/pbr/mud_moss_nor_gl.jpg?v=1', 10, 10, false),
          mudMossRough: loadSeamlessPBR(tl, './assets/pbr/mud_moss_Rough.jpg?v=1', 10, 10, false),
          wallAgedNorm: loadSeamlessPBR(tl, './assets/pbr/wall_aged_nor_gl.jpg?v=1', 4, 1, false),
          wallAgedRough:loadSeamlessPBR(tl, './assets/pbr/wall_aged_Rough.jpg?v=1', 4, 1, false)
        };
      }

      // 1d. Seamless Lake Water Ripple Bump Map & Rural Crop-Row Furrow Texture (湖水微澜法线凹凸 + 农田禾苗垄纹!)
      {
        const wc = makeCanvas(256, 256);
        const wg = wc.getContext('2d');
        const wrnd = makeRng(191);
        wg.fillStyle = '#808080';
        wg.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 240; i++) {
          const x = wrnd() * 256, y = wrnd() * 256;
          const rw = 14 + wrnd() * 34, rh = 2.5 + wrnd() * 5.5;
          wg.fillStyle = wrnd() > 0.5 ? 'rgba(210,210,210,0.22)' : 'rgba(50,50,50,0.22)';
          wg.beginPath(); wg.ellipse(x, y, rw, rh, (wrnd() - 0.5) * 0.25, 0, Math.PI * 2); wg.fill();
          if (x < rw) { wg.beginPath(); wg.ellipse(x + 256, y, rw, rh, 0, 0, Math.PI * 2); wg.fill(); }
          if (x > 256 - rw) { wg.beginPath(); wg.ellipse(x - 256, y, rw, rh, 0, 0, Math.PI * 2); wg.fill(); }
        }
        cache.lakeWaterBump = toTexture(THREE, wc, 10, 10, false);

        // Realistic natural mottled Southern-Chinese rural farmland textures (告别荧光绿方块，自然暗绿/金黄/湿润翻耕土!)
        const makeCropTex = (seed, baseHex, furrowDark, furrowLight, tuftColA, tuftColB, rowStep) => {
          const fc = makeCanvas(256, 256);
          const fg = fc.getContext('2d');
          const frnd = makeRng(seed);
          fg.fillStyle = baseHex;
          fg.fillRect(0, 0, 256, 256);
          // Large organic moisture & soil-tone blotches (breaks up artificial uniformity!)
          for (let i = 0; i < 45; i++) {
            const x = frnd() * 256, y = frnd() * 256, r = 18 + frnd() * 44;
            fg.fillStyle = frnd() > 0.5 ? furrowDark : furrowLight;
            fg.beginPath(); fg.ellipse(x, y, r * 1.4, r, frnd() * 3.14, 0, Math.PI * 2); fg.fill();
          }
          // Subtle irregular hand-tilled crop rows
          for (let y = 0; y < 256; y += rowStep) {
            fg.strokeStyle = furrowDark;
            fg.lineWidth = 3.2;
            fg.beginPath();
            fg.moveTo(0, y);
            for (let x = 32; x <= 256; x += 32) {
              fg.lineTo(x, y + (frnd() - 0.5) * 3.5);
            }
            fg.stroke();
          }
          // Hundreds of fine natural seedling / stalk dabs
          for (let i = 0; i < 1100; i++) {
            const x = frnd() * 256, y = frnd() * 256;
            fg.fillStyle = frnd() > 0.48 ? tuftColA : tuftColB;
            fg.fillRect(x, y, 2 + frnd() * 4.5, 1.5 + frnd() * 3.0);
          }
          return toTexture(THREE, fc, 2.5, 2.5, true);
        };

        cache.cropRice = makeCropTex(212, '#4F6D36', 'rgba(34, 48, 22, 0.24)', 'rgba(104, 128, 62, 0.16)', 'rgba(116, 144, 68, 0.28)', 'rgba(42, 62, 26, 0.28)', 14);
        cache.cropWheat = makeCropTex(225, '#8A7E4B', 'rgba(68, 56, 30, 0.22)', 'rgba(164, 148, 86, 0.20)', 'rgba(176, 158, 92, 0.30)', 'rgba(92, 82, 42, 0.26)', 12);
        cache.cropPlowed = makeCropTex(238, '#5E4B35', 'rgba(34, 24, 14, 0.30)', 'rgba(118, 94, 66, 0.18)', 'rgba(72, 92, 46, 0.22)', 'rgba(42, 30, 18, 0.28)', 16);
        cache.cropField = cache.cropRice;
      }

      // 1c. Contact AO Soft Grounding Textures (墙根/青石路/水缸柔和接触暗影 — 模拟 UE5 实时 AO!)
      {
        const ac = makeCanvas(64, 128);
        const ag = ac.getContext('2d');
        const grad = ag.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0.0, 'rgba(34, 22, 10, 0.54)');
        grad.addColorStop(0.28, 'rgba(38, 25, 12, 0.30)');
        grad.addColorStop(0.65, 'rgba(42, 28, 14, 0.09)');
        grad.addColorStop(1.0, 'rgba(42, 28, 14, 0.0)');
        ag.fillStyle = grad;
        ag.fillRect(0, 0, 64, 128);
        cache.contactAO = toTexture(THREE, ac, 1, 1, true, true);

        const rc = makeCanvas(128, 128);
        const rg = rc.getContext('2d');
        const rgrad = rg.createRadialGradient(64, 64, 8, 64, 64, 62);
        rgrad.addColorStop(0.0, 'rgba(28, 18, 8, 0.56)');
        rgrad.addColorStop(0.55, 'rgba(34, 22, 10, 0.28)');
        rgrad.addColorStop(0.85, 'rgba(38, 25, 12, 0.08)');
        rgrad.addColorStop(1.0, 'rgba(38, 25, 12, 0.0)');
        rg.fillStyle = rgrad;
        rg.fillRect(0, 0, 128, 128);
        cache.contactAORound = toTexture(THREE, rc, 1, 1, true, true);
      }
    }

    // 2. Weathered Whitewashed Plaster Wall with Blue-Brick Dado (青砖墙裙粉墙)
    {
      const c = makeCanvas(512, 256);
      const b = makeCanvas(512, 256);
      const g = c.getContext('2d');
      const bg = b.getContext('2d');
      const rnd = makeRng(202);
      const grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#EFE6D5');
      grad.addColorStop(0.62, '#E2D4BA');
      grad.addColorStop(0.78, '#CAB99B');
      grad.addColorStop(1, '#B8A688');
      g.fillStyle = grad;
      g.fillRect(0, 0, 512, 256);
      bg.fillStyle = '#888888';
      bg.fillRect(0, 0, 512, 256);

      // Aged plaster mottling & hairline weathering streaks
      for (let i = 0; i < 380; i++) {
        const x = rnd() * 512, y = rnd() * 195, r = 5 + rnd() * 26;
        g.fillStyle = rnd() > 0.5 ? 'rgba(122, 102, 76, 0.055)' : 'rgba(255, 250, 238, 0.08)';
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        bg.fillStyle = rnd() > 0.5 ? 'rgba(155,155,155,0.12)' : 'rgba(105,105,105,0.12)';
        bg.beginPath(); bg.arc(x, y, r * 0.7, 0, Math.PI * 2); bg.fill();
      }
      // Subtle moss & moisture near brick dado
      for (let i = 0; i < 60; i++) {
        g.fillStyle = `rgba(96, 114, 72, ${0.04 + rnd() * 0.06})`;
        g.beginPath(); g.ellipse(rnd() * 512, 188 + rnd() * 16, 8 + rnd() * 18, 4 + rnd() * 6, 0, 0, Math.PI * 2); g.fill();
      }
      // Blue-grey brick dado (青砖墙裙)
      const dadoY = 196;
      g.fillStyle = '#6D7170';
      g.fillRect(0, dadoY, 512, 60);
      g.fillStyle = '#9C9C94';
      g.fillRect(0, dadoY - 4, 512, 5);
      for (let row = 0; row < 3; row++) {
        const ry = dadoY + row * 20;
        const off = (row % 2) * 22;
        for (let bx = off - 44; bx < 512; bx += 44) {
          const shade = 92 + Math.floor(rnd() * 32);
          g.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 2})`;
          g.fillRect(bx + 1.5, ry + 1.5, 41, 17);
          bg.fillStyle = '#C8C8C8';
          bg.fillRect(bx + 2, ry + 2, 40, 16);
          bg.fillStyle = '#303030';
          bg.strokeStyle = '#303030';
          bg.lineWidth = 2;
          bg.strokeRect(bx + 1, ry + 1, 42, 18);
        }
      }
      cache.plasterWall = toTexture(THREE, c, 2, 1, true);
      cache.plasterBump = toTexture(THREE, b, 2, 1, false);
    }

    // 3. Curved Chinese Blue-Grey Roof Tiles Albedo + Bump (青瓦)
    {
      const c = makeCanvas(256, 256);
      const b = makeCanvas(256, 256);
      const g = c.getContext('2d');
      const bg = b.getContext('2d');
      g.fillStyle = '#444C56';
      g.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 24) {
        const tg = g.createLinearGradient(x, 0, x + 24, 0);
        tg.addColorStop(0, '#2B3139');
        tg.addColorStop(0.4, '#6F7B88');
        tg.addColorStop(0.75, '#4A535E');
        tg.addColorStop(1, '#252A32');
        g.fillStyle = tg;
        g.fillRect(x, 0, 24, 256);

        const btg = bg.createLinearGradient(x, 0, x + 24, 0);
        btg.addColorStop(0, '#202020');
        btg.addColorStop(0.5, '#EAEAEA');
        btg.addColorStop(1, '#202020');
        bg.fillStyle = btg;
        bg.fillRect(x, 0, 24, 256);
      }
      for (let y = 0; y < 256; y += 32) {
        g.fillStyle = 'rgba(18, 22, 28, 0.58)';
        g.fillRect(0, y, 256, 3);
        g.fillStyle = 'rgba(210, 224, 240, 0.16)';
        g.fillRect(0, y + 3, 256, 3);
        bg.fillStyle = '#181818';
        bg.fillRect(0, y, 256, 3);
      }
      cache.roofTiles = toTexture(THREE, c, 4, 2, true);
      cache.roofTilesBump = toTexture(THREE, b, 4, 2, false);
    }

    // 4. Aged Chinese Timber Wood Planks + Bump (老木板)
    {
      const c = makeCanvas(256, 256);
      const b = makeCanvas(256, 256);
      const g = c.getContext('2d');
      const bg = b.getContext('2d');
      const rnd = makeRng(404);
      g.fillStyle = '#6B4224';
      g.fillRect(0, 0, 256, 256);
      bg.fillStyle = '#888888';
      bg.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 32) {
        g.fillStyle = `rgb(${88 + Math.floor(rnd() * 34)}, ${52 + Math.floor(rnd() * 20)}, ${26 + Math.floor(rnd() * 14)})`;
        g.fillRect(x, 0, 30, 256);
        g.fillStyle = '#2B1609';
        g.fillRect(x + 30, 0, 2, 256);
        bg.fillStyle = '#202020';
        bg.fillRect(x + 30, 0, 2, 256);
      }
      for (let i = 0; i < 320; i++) {
        const x = rnd() * 256;
        g.strokeStyle = rnd() > 0.5 ? 'rgba(38, 18, 8, 0.22)' : 'rgba(182, 130, 82, 0.14)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * 4, 256); g.stroke();
        bg.strokeStyle = rnd() > 0.5 ? 'rgba(60,60,60,0.28)' : 'rgba(180,180,180,0.22)';
        bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, 256); bg.stroke();
      }
      cache.woodDark = toTexture(THREE, c, 1, 1, true);
      cache.woodBump = toTexture(THREE, b, 1, 1, false);
    }

    // 5. Mossy Blue-Stone Slab + Bump (青砖石板)
    {
      const c = makeCanvas(256, 256);
      const b = makeCanvas(256, 256);
      const g = c.getContext('2d');
      const bg = b.getContext('2d');
      const rnd = makeRng(505);
      g.fillStyle = '#929086';
      g.fillRect(0, 0, 256, 256);
      bg.fillStyle = '#909090';
      bg.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 300; i++) {
        const x = rnd() * 256, y = rnd() * 256, r = 3 + rnd() * 14;
        g.fillStyle = rnd() > 0.5 ? 'rgba(62, 62, 56, 0.10)' : 'rgba(220, 216, 204, 0.12)';
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        bg.fillStyle = rnd() > 0.5 ? 'rgba(150,150,150,0.16)' : 'rgba(80,80,80,0.16)';
        bg.beginPath(); bg.arc(x, y, r * 0.8, 0, Math.PI * 2); bg.fill();
      }
      // Subtle moss along outer bevel
      g.strokeStyle = 'rgba(86, 112, 60, 0.25)';
      g.lineWidth = 10;
      g.strokeRect(5, 5, 246, 246);
      cache.stone = toTexture(THREE, c, 1, 1, true);
      cache.stoneBump = toTexture(THREE, b, 1, 1, false);
    }

    // 6. Woven Golden Rattan & Straw (草藤鸡窝)
    {
      const c = makeCanvas(256, 256);
      const g = c.getContext('2d');
      g.fillStyle = '#C4903D';
      g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 10) {
        for (let x = 0; x < 256; x += 20) {
          const odd = ((y / 10) % 2) * 10;
          g.fillStyle = '#DDB056';
          g.fillRect((x + odd) % 256, y + 1, 16, 7);
          g.strokeStyle = '#754C16';
          g.lineWidth = 1.4;
          g.strokeRect((x + odd) % 256, y + 1, 16, 7);
        }
      }
      cache.straw = toTexture(THREE, c, 3, 2, true);
    }

    // 7. Chinese Wooden Lattice Window (中式暖光木格窗)
    {
      const c = makeCanvas(128, 128);
      const g = c.getContext('2d');
      const bg = g.createRadialGradient(64, 64, 10, 64, 64, 80);
      bg.addColorStop(0, '#FFF2C8');
      bg.addColorStop(1, '#CC8E3D');
      g.fillStyle = bg;
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#572E14';
      g.lineWidth = 8;
      g.strokeRect(4, 4, 120, 120);
      g.lineWidth = 4;
      for (let i = 32; i < 128; i += 32) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
      }
      cache.windowWarm = toTexture(THREE, c, 1, 1, true);
    }

    // 8. Botanical 1024x1024 Drooping Pointed Moso Bamboo Branch Texture (1024px 写实自然下垂细长毛竹枝叶!)
    // Anchored at left-middle stem base (x=36, y=500) radiating outward & gently drooping toward +X for 3D curved fronds!
    {
      const c = makeCanvas(1024, 1024);
      const g = c.getContext('2d');
      const rnd = makeRng(824);
      g.clearRect(0, 0, 1024, 1024);

      // Helper: draw one curved, razor-pointed lanceolate bamboo leaf with natural midrib & subtle highlight
      const drawLeaf = (x, y, ang, len, wid, droop, tone) => {
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        const mx = len * 0.45;
        const my = droop * len * 0.14;
        const ex = len;
        const ey = droop * len * 0.34;
        const lg = g.createLinearGradient(0, 0, ex, ey);
        lg.addColorStop(0.0, tone[0]);
        lg.addColorStop(0.55, tone[1]);
        lg.addColorStop(1.0, tone[2]);
        g.fillStyle = lg;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(mx, my - wid, ex, ey);
        g.quadraticCurveTo(mx, my + wid, 0, 0);
        g.closePath();
        g.fill();

        // Delicate pale backlit central vein (叶脉)
        g.strokeStyle = tone[3];
        g.lineWidth = Math.max(0.9, wid * 0.12);
        g.beginPath();
        g.moveTo(3, 0);
        g.quadraticCurveTo(mx, my, ex * 0.90, ey * 0.90);
        g.stroke();
        g.restore();
      };

      // Realistic Southern-Chinese Moso bamboo color palette (deep shaded forest green -> sunlit olive -> backlit tips)
      const backTones = [
        ['#1A3B16', '#254E1E', '#356629', 'rgba(130,175,92,0.22)'],
        ['#21461B', '#2E5B24', '#407430', 'rgba(145,190,104,0.24)']
      ];
      const midTones = [
        ['#2B5621', '#3E722C', '#588E3A', 'rgba(182,218,128,0.30)'],
        ['#346326', '#4A7F33', '#699E42', 'rgba(196,228,138,0.32)'],
        ['#27501E', '#3A6B29', '#528536', 'rgba(175,212,120,0.28)']
      ];
      const hiTones = [
        ['#43762E', '#5D923C', '#83B34C', 'rgba(226,246,168,0.38)'],
        ['#4D8233', '#6B9F42', '#95C157', 'rgba(235,250,180,0.40)']
      ];

      // Slender arching woody bamboo branchlets fanning naturally from stem anchor (36, 500)
      const branchPaths = [
        [36, 500, 340, 455, 860, 560, 7.5],   // Main arching central branch
        [150, 488, 360, 330, 690, 255, 5.2],  // Upper-mid sweeping sub-branch
        [240, 480, 490, 390, 845, 365, 4.4],  // Upper-far sub-branch
        [170, 505, 390, 625, 740, 745, 5.0],  // Lower-mid drooping sub-branch
        [320, 498, 570, 595, 895, 705, 4.0],  // Lower-far drooping sub-branch
        [95, 492, 235, 340, 420, 210, 4.0],   // Near upper delicate twig
        [120, 508, 265, 650, 470, 785, 3.8],  // Near lower delicate twig
        [440, 495, 645, 465, 935, 490, 3.6]   // Far fine tip twig
      ];

      // Draw fine dark-olive bamboo twigs first
      g.lineCap = 'round';
      for (const [x0, y0, cx, cy, x1, y1, lw] of branchPaths) {
        const bg = g.createLinearGradient(x0, y0, x1, y1);
        bg.addColorStop(0, '#3C5422');
        bg.addColorStop(0.5, '#4A682B');
        bg.addColorStop(1, '#395520');
        g.strokeStyle = bg;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(cx, cy, x1, y1);
        g.stroke();
      }

      // Sample natural leaf-cluster nodes along every twig (3 passes: back shaded -> mid -> sunlit top!)
      const evalQuad = (p, t) => {
        const it = 1 - t;
        return {
          x: it * it * p[0] + 2 * it * t * p[2] + t * t * p[4],
          y: it * it * p[1] + 2 * it * t * p[3] + t * t * p[5],
          dx: 2 * it * (p[2] - p[0]) + 2 * t * (p[4] - p[2]),
          dy: 2 * it * (p[3] - p[1]) + 2 * t * (p[5] - p[3])
        };
      };

      const clusters = [];
      for (let bi = 0; bi < branchPaths.length; bi++) {
        const bp = branchPaths[bi];
        const stops = bi === 0 ? [0.28, 0.48, 0.68, 0.84, 0.96] : [0.35, 0.60, 0.82, 0.97];
        for (const t of stops) {
          const pt = evalQuad(bp, t);
          const tang = Math.atan2(pt.dy, pt.dx);
          clusters.push({ x: pt.x, y: pt.y, tang, isTip: t > 0.8 });
        }
      }

      const drawPass = (passIdx) => {
        for (let ci = 0; ci < clusters.length; ci++) {
          const cl = clusters[ci];
          const count = passIdx === 0 ? 3 : (passIdx === 1 ? 3 : 2);
          for (let k = 0; k < count; k++) {
            // Natural asymmetric drooping fan of slender needle-pointed bamboo leaves (10:1..13:1 aspect!)
            const spread = (k - (count - 1) * 0.5) * 0.44 + (rnd() - 0.5) * 0.28;
            // Bias slightly downward (+Y in canvas) for realistic gravity droop!
            const ang = cl.tang + spread + 0.14 + (rnd() - 0.3) * 0.22;
            const len = (cl.isTip ? 115 : 138) + rnd() * 72;
            const wid = 8.5 + rnd() * 5.2; // Razor-slender authentic bamboo leaf width!
            const droop = 0.28 + rnd() * 0.45;
            const tones = passIdx === 0 ? backTones : (passIdx === 1 ? midTones : hiTones);
            const tone = tones[Math.floor(rnd() * tones.length)];
            const ox = (rnd() - 0.5) * 14;
            const oy = (rnd() - 0.5) * 14;
            drawLeaf(cl.x + ox, cl.y + oy, ang, len, wid, droop, tone);
          }
        }
      };
      drawPass(0);
      drawPass(1);
      drawPass(2);

      cache.bambooLeaves = toTexture(THREE, c, 1, 1, true, true);
      cache.bambooLeaves.anisotropy = 8;
    }

    // 8b. Aged Waxy Jointed Moso Bamboo Culm Texture (真实老毛竹竹竿：青黄过渡、纵向细丝、灰白竹节环)
    {
      const c = makeCanvas(128, 512);
      const g = c.getContext('2d');
      const rnd = makeRng(818);
      const bg = g.createLinearGradient(0, 0, 128, 0);
      bg.addColorStop(0, '#365422');
      bg.addColorStop(0.28, '#5E7D36');
      bg.addColorStop(0.55, '#789444');
      bg.addColorStop(0.80, '#54732F');
      bg.addColorStop(1, '#2D481B');
      g.fillStyle = bg;
      g.fillRect(0, 0, 128, 512);
      // Subtle vertical bamboo fibers & natural weathering mottles
      for (let i = 0; i < 110; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(218,228,158,0.10)' : 'rgba(28,46,16,0.16)';
        g.fillRect(rnd() * 128, 0, 1 + rnd() * 1.8, 512);
      }
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(84, 76, 46, 0.10)';
        g.beginPath(); g.ellipse(rnd() * 128, rnd() * 512, 4 + rnd() * 12, 8 + rnd() * 20, 0, 0, Math.PI * 2); g.fill();
      }
      // Authentic dark-brown + powdery pale-chalk bamboo node rings every ~85px
      for (let y = 42; y < 512; y += 85) {
        // Soft internode darkening right below node
        const ng = g.createLinearGradient(0, y - 14, 0, y + 14);
        ng.addColorStop(0, 'rgba(30, 44, 18, 0)');
        ng.addColorStop(0.45, 'rgba(36, 44, 20, 0.58)');
        ng.addColorStop(0.55, 'rgba(205, 208, 170, 0.72)');
        ng.addColorStop(0.70, 'rgba(42, 54, 22, 0.52)');
        ng.addColorStop(1, 'rgba(30, 44, 18, 0)');
        g.fillStyle = ng;
        g.fillRect(0, y - 14, 128, 28);
        g.fillStyle = 'rgba(48, 42, 24, 0.78)';
        g.fillRect(0, y - 2, 128, 2.5);
        g.fillStyle = 'rgba(222, 226, 192, 0.82)';
        g.fillRect(0, y + 1, 128, 3.0);
      }
      cache.bambooCulm = toTexture(THREE, c, 1, 2, true);
    }

    // 9. Alpha-Tested Persimmon Foliage Cluster Texture (柿子树叶簇 — 投射真实树叶斑驳影!)
    {
      const c = makeCanvas(256, 256);
      const g = c.getContext('2d');
      const rnd = makeRng(909);
      g.clearRect(0, 0, 256, 256);
      const cols = ['#3A662B', '#4B7B37', '#5E9143', '#6EA34E', '#335A25', '#7EB057'];
      for (let i = 0; i < 65; i++) {
        const ang = rnd() * Math.PI * 2;
        const dist = Math.sqrt(rnd()) * 88;
        const lx = 128 + Math.cos(ang) * dist;
        const ly = 128 + Math.sin(ang) * dist;
        const rx = 18 + rnd() * 16;
        const ry = 10 + rnd() * 9;
        g.save();
        g.translate(lx, ly);
        g.rotate(rnd() * Math.PI);
        g.fillStyle = cols[i % cols.length];
        g.beginPath();
        g.moveTo(-rx, 0);
        g.quadraticCurveTo(0, -ry * 1.4, rx, 0);
        g.quadraticCurveTo(0, ry * 1.4, -rx, 0);
        g.fill();
        g.restore();
      }
      cache.treeLeaves = toTexture(THREE, c, 1, 1, true, true);
    }

    // 10. Delicate Low-Profile Rural Wall-Edge Wildflowers & Soft Weeds (墙根细腻野草小白花)
    {
      const c = makeCanvas(256, 256);
      const g = c.getContext('2d');
      const rnd = makeRng(707);
      g.clearRect(0, 0, 256, 256);
      const cols = ['#3F662A', '#527C35', '#659041', '#355723', '#739D4B'];
      g.lineCap = 'round';
      for (let i = 0; i < 34; i++) {
        const bx = 42 + rnd() * 172;
        const spread = (bx - 128) * 0.65 + (rnd() - 0.5) * 70;
        const tx = Math.max(14, Math.min(242, bx + spread));
        const ty = 84 + rnd() * 104;
        g.strokeStyle = cols[i % cols.length];
        g.lineWidth = 3.2 + rnd() * 3.0;
        g.beginPath();
        g.moveTo(bx, 248);
        g.quadraticCurveTo((bx + tx) * 0.5, ty + 28, tx, ty);
        g.stroke();
      }
      // Clusters of delicate white & pale-yellow rural chamomile blossoms
      for (let f = 0; f < 9; f++) {
        const fx = 52 + rnd() * 152;
        const fy = 95 + rnd() * 82;
        const r = 5 + rnd() * 4;
        g.fillStyle = '#FFFDF4';
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          g.beginPath(); g.arc(fx + Math.cos(a) * r * 0.65, fy + Math.sin(a) * r * 0.65, r * 0.55, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#E8A82A';
        g.beginPath(); g.arc(fx, fy, r * 0.42, 0, Math.PI * 2); g.fill();
      }
      cache.wildGrass = toTexture(THREE, c, 1, 1, true, true);
    }

    // 11. Veined Lotus Pad Texture (荷叶叶脉)
    {
      const c = makeCanvas(128, 128);
      const g = c.getContext('2d');
      g.clearRect(0, 0, 128, 128);
      const rg = g.createRadialGradient(64, 64, 4, 64, 64, 60);
      rg.addColorStop(0, '#6BA350');
      rg.addColorStop(0.6, '#487F38');
      rg.addColorStop(1, '#36642A');
      g.fillStyle = rg;
      g.beginPath();
      g.moveTo(64, 64);
      g.arc(64, 64, 58, 0.22, Math.PI * 2 - 0.22);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(182, 218, 134, 0.42)';
      g.lineWidth = 1.4;
      for (let i = 0; i < 12; i++) {
        const a = 0.4 + (i / 11) * (Math.PI * 2 - 0.8);
        g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54); g.stroke();
      }
      cache.lotusLeaf = toTexture(THREE, c, 1, 1, true, true);
    }

    // 12. Radiant Azure Morning Sky Dome with Soft Painted Cumulus Clouds (晴朗蓝天白云穹顶!)
    {
      const c = makeCanvas(1024, 512);
      const g = c.getContext('2d');
      const rnd = makeRng(1212);
      const sg = g.createLinearGradient(0, 0, 0, 512);
      sg.addColorStop(0.0, '#2B79D1');
      sg.addColorStop(0.24, '#509EE6');
      sg.addColorStop(0.42, '#8BC6F3');
      sg.addColorStop(0.51, '#CFE8FA');
      sg.addColorStop(0.56, '#EEF5F0');
      sg.addColorStop(0.72, '#BDD0C2');
      sg.addColorStop(1.0, '#7B937E');
      g.fillStyle = sg;
      g.fillRect(0, 0, 1024, 512);

      // Soft airy white cumulus clouds drifting high above the mountain ridges
      for (let i = 0; i < 28; i++) {
        const cx = rnd() * 1024;
        const cy = 92 + rnd() * 128;
        const rw = 42 + rnd() * 88;
        const rh = 10 + rnd() * 18;
        for (let p = 0; p < 5; p++) {
          const px = cx + (p - 2) * rw * 0.28 + (rnd() - 0.5) * 14;
          const py = cy + (rnd() - 0.5) * rh * 0.7;
          const pr = rh * (0.9 + rnd() * 0.8);
          const cg = g.createRadialGradient(px, py - pr * 0.2, pr * 0.1, px, py, pr * 1.6);
          cg.addColorStop(0, 'rgba(255, 253, 248, 0.52)');
          cg.addColorStop(0.55, 'rgba(244, 250, 255, 0.24)');
          cg.addColorStop(1, 'rgba(244, 250, 255, 0)');
          g.fillStyle = cg;
          g.beginPath(); g.ellipse(px, py, pr * 2.2, pr * 1.0, 0, 0, Math.PI * 2); g.fill();
        }
      }
      cache.skySunny = toTexture(THREE, c, 1, 1, true, false);
    }

    // 12b. Lush Forested Southern-Chinese Mountain Texture (翠绿层叠森林远山肌理)
    {
      const c = makeCanvas(512, 256);
      const g = c.getContext('2d');
      const rnd = makeRng(1313);
      const mg = g.createLinearGradient(0, 0, 0, 256);
      mg.addColorStop(0, '#5A8D56');
      mg.addColorStop(0.45, '#437345');
      mg.addColorStop(0.85, '#305B3A');
      mg.addColorStop(1, '#264A32');
      g.fillStyle = mg;
      g.fillRect(0, 0, 512, 256);
      // Hundreds of sunlit & shaded tree-canopy dabs wrapped horizontally so 360° mountain ring has ZERO UV seam!
      for (let i = 0; i < 950; i++) {
        const x = rnd() * 512, y = rnd() * 256;
        const r = 3 + rnd() * 11;
        const hi = rnd();
        g.fillStyle = hi > 0.62
          ? `rgba(148, 194, 110, ${0.14 + rnd() * 0.18})`
          : (hi > 0.28 ? `rgba(48, 92, 52, ${0.16 + rnd() * 0.20})` : `rgba(26, 56, 36, ${0.18 + rnd() * 0.22})`);
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        if (x < r) { g.beginPath(); g.arc(x + 512, y, r, 0, Math.PI * 2); g.fill(); }
        else if (x > 512 - r) { g.beginPath(); g.arc(x - 512, y, r, 0, Math.PI * 2); g.fill(); }
      }
      cache.mountainForest = toTexture(THREE, c, 6, 1, true, false);
    }

    // 12c. Soft Feathered Valley Morning Mist Puff Texture (山腰轻柔晨雾)
    {
      const c = makeCanvas(256, 128);
      const g = c.getContext('2d');
      g.clearRect(0, 0, 256, 128);
      const rg = g.createRadialGradient(128, 64, 8, 128, 64, 120);
      rg.addColorStop(0, 'rgba(246, 251, 255, 0.72)');
      rg.addColorStop(0.45, 'rgba(238, 247, 253, 0.36)');
      rg.addColorStop(1, 'rgba(235, 246, 252, 0.0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, 256, 128);
      cache.mistCloud = toTexture(THREE, c, 1, 1, true, true);
    }

    // 13. Breed Feather Textures for all 6 realistic 3D chicken breeds
    const breedDefs = {
      sanhuang: { base: '#DDA034', hi: '#F6CF6E', lo: '#A86919', pattern: 'soft' },
      wenchang: { base: '#C4772E', hi: '#E8A852', lo: '#7A3E12', pattern: 'soft' },
      qingyuan: { base: '#AD8258', hi: '#CCA57B', lo: '#573A20', pattern: 'speckled' },
      taihe:    { base: '#F5F2EA', hi: '#FFFFFF', lo: '#D9D3C5', pattern: 'silkie' },
      xianju:   { base: '#CD7D2D', hi: '#EBA64E', lo: '#7F3F12', pattern: 'soft' },
      luhua:    { base: '#E2E2DE', hi: '#FFFFFF', lo: '#2E3136', pattern: 'barred' }
    };
    cache.breeds = {};
    for (const bid of Object.keys(breedDefs)) {
      const bd = breedDefs[bid];
      const c = makeCanvas(128, 128);
      const g = c.getContext('2d');
      const rnd = makeRng(bid.charCodeAt(0) * 97 + bid.charCodeAt(1));
      g.fillStyle = bd.base;
      g.fillRect(0, 0, 128, 128);
      if (bd.pattern === 'barred') {
        g.fillStyle = bd.lo;
        for (let y = 0; y < 128; y += 11) {
          g.fillRect(0, y, 128, 5);
        }
      } else if (bd.pattern === 'speckled') {
        for (let i = 0; i < 210; i++) {
          g.fillStyle = rnd() > 0.35 ? bd.lo : bd.hi;
          g.beginPath(); g.ellipse(rnd() * 128, rnd() * 128, 3.0, 1.6, 0.2, 0, Math.PI * 2); g.fill();
        }
      } else {
        for (let i = 0; i < 180; i++) {
          g.fillStyle = rnd() > 0.45 ? bd.hi : bd.lo;
          g.globalAlpha = 0.26;
          g.beginPath(); g.ellipse(rnd() * 128, rnd() * 128, 6.5, 3.2, 0, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
      }
      cache.breeds[bid] = toTexture(THREE, c, 2, 2, true);
    }

    return cache;
  }

  const Textures3D = { createTextures };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Textures3D;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.textures3d = Textures3D;
  }
})(typeof window !== 'undefined' ? window : globalThis);
