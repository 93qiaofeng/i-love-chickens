(function (globalScope) {
  'use strict';

  const Textures3D = typeof require === 'function' ? require('./textures3d') : globalScope.__G.textures3d;
  const Models3D = typeof require === 'function' ? require('./models3d') : globalScope.__G.models3d;
  const ModelLoader3DMod = typeof require === 'function' ? require('./modelLoader3d') : (globalScope.__G && globalScope.__G.modelLoader3d);
  const PostFX3DMod = typeof require === 'function' ? require('./postfx3d') : (globalScope.__G && globalScope.__G.postfx3d);
  const { setShadow } = Models3D;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  class World3D {
    constructor(THREE, webglCanvas, state, sound) {
      this.THREE = THREE;
      this.state = state;
      this.sound = sound;

      // Renderer
      this.renderer = new THREE.WebGLRenderer({
        canvas: webglCanvas,
        antialias: true,
        powerPreference: 'high-performance'
      });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.04;

      // Scene & Crisp Morning Sky Atmosphere (light azure depth haze so lush green mountains & blue sky shine!)
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#6BB3EA');
      this.scene.fog = new THREE.FogExp2('#CFE5F5', 0.0042);

      this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);

      this.postfx = PostFX3DMod ? new PostFX3DMod.PostFX3D(THREE, this.renderer) : null;

      this.textures = Textures3D.createTextures(THREE);
      this.raycaster = new THREE.Raycaster();
      this.swapSlots = new Map(); // modelKey -> [{ group, placeholder, opts }]
      this.modelLoader = ModelLoader3DMod
        ? new ModelLoader3DMod.ModelLoader3D(THREE, (key, stats) => this.onGLBModelReady(key, stats))
        : null;

      // Walkable player controller (starts standing on North Main House doorway steps looking South toward Gate!)
      this.player = {
        x: 0.0,
        z: -5.50,
        y: 0.62,          // grand porch elevation
        eyeHeight: 1.48,
        yaw: 0.0,         // 0 = looking straight South (+Z) toward inside of Courtyard Gate!
        pitch: -0.09,     // balanced cinematic framing of grand 34m courtyard, stone path, bamboo, gate & mountains
        targetX: null,
        targetZ: null,
        walkSpeed: 4.8,
        viewMode: 'walk', // 'walk' | 'overview'
        overviewYaw: 0.44,
        overviewPitch: 0.50,
        overviewDist: 37.5,
        stepBob: 0
      };

      // Key / Joystick movement input
      this.moveInput = { forward: 0, right: 0 };

      // Dynamic 3D scene registries
      this.chickenMeshes = new Map();
      this.eggMeshes = new Map();
      this.poopMeshes = new Map();
      this.grassMeshes = new Map();
      this.bugMeshes = new Map();
      this.dogMesh = null;
      this.coopGroup = null;
      this.coopSignature = '';
      this.coopEggGroup = new THREE.Group();
      this.walkables = [];
      this.interactables = [];

      // Ambient animated lists
      this.bambooStalks = [];
      this.smokePuffs = [];
      this.springDrops = [];
      this.koiList = [];
      this.duckList = [];
      this.butterflies = [];
      this.ripples = [];
      this.skyDome = null;
      this.rainGroup = null;
      this.rainDrops = [];
      this.feedPoint = null;
      this.feedTimer = 0;

      // Courtyard play-area mapping for chickens (nx, ny -> 3D X, Z)
      // Doubled 34m x 34m courtyard — keep free-range chickens & dog cleanly outside the West vegetable garden fence (X > -4.8)!
      this.yardBounds = { minX: -4.8, maxX: 8.6, minZ: -3.2, maxZ: 14.2 };
      this.coopPos = { x: 12.6, z: 9.6 };
      this.warehousePos = { x: 12.4, z: 0.2 };
      this.stonePathSurfaceY = 0.056; // Exact top surface height of stone slabs so chicken feet never sink!
      this.bakedMaterials = [];       // Materials driven by Blender Cycles Ray-Traced GI Lightmaps!

      this.buildLights();
      this.buildEnvironment();
      this.buildBuildings();
      this.buildVegetableGarden();
      this.buildFlora();
      this.buildMicroDetails();
      this.buildContactAO();
      this.buildRain();

      this.scene.add(this.coopEggGroup);
      this.rebuildCoopIfNeeded();
      this.applyCamera();

      // Auto-discover & hot-swap any Hunyuan 3D .glb models dropped into assets/models/
      if (this.modelLoader) {
        this.modelLoader.scanAndLoadAll();
      }
      // Zero-404 auto-discovery for optional AI photorealistic 360° sky panorama & bamboo foliage PNG
      this.scanOptionalVisualUpgrades();
      if (typeof window !== 'undefined') {
        window.__yard3d = this;
      }
    }

    // Register a named landmark slot that seamlessly swaps procedural placeholder -> Hunyuan 3D .glb
    registerSwapSlot(key, parent, placeholder, opts) {
      if (!this.swapSlots.has(key)) this.swapSlots.set(key, []);
      this.swapSlots.get(key).push({ parent, placeholder, glbNode: null, opts: opts || {} });
      if (this.modelLoader && this.modelLoader.has(key)) {
        this.applySwapSlotsForKey(key);
      }
    }

    applySwapSlotsForKey(key) {
      const slots = this.swapSlots.get(key);
      if (!slots || !this.modelLoader || !this.modelLoader.has(key)) return;
      for (const slot of slots) {
        if (slot.glbNode) {
          slot.parent.remove(slot.glbNode);
          slot.glbNode = null;
        }
        const inst = this.modelLoader.instantiate(key);
        if (!inst || !inst.group) continue;
        const node = inst.group;
        if (slot.opts.offset) node.position.copy(slot.opts.offset);
        if (slot.opts.rotY) node.rotation.y += slot.opts.rotY;
        // Hero Blender-crafted gate_house.glb already includes exact 3D concave barrel-tile roof, Wa-dang, Dougong,
        // Chiwen finials, outer iron knockers & inner wooden crossbar at true 1:1 scale (outer = +Z, inner = -Z)!
        if (key === 'gate_house') {
          if (this.gateEavesGroup && this.gateEavesGroup.parent) {
            this.gateEavesGroup.parent.remove(this.gateEavesGroup);
            this.gateEavesGroup = null;
          }
        }
        // Scanned stone lions: sit the model's lowest point on the plinth top
        if (key === 'stone_lion' && this.gateLionRoots) {
          for (const r of this.gateLionRoots) r.visible = true;
        }
        if (slot.opts.scale) node.scale.multiplyScalar(slot.opts.scale);
        if (slot.opts.entityType) node.userData.entityType = slot.opts.entityType;
        slot.parent.add(node);
        slot.glbNode = node;
        if (slot.placeholder) slot.placeholder.visible = false;
      }
    }

    onGLBModelReady(key, stats) {
      // 1. Static landmark slots (buildings, pavilion, trees, bamboo, vat, rocks, warehouse)
      if (key === 'stone_path' && this.stonePathRoot) {
        this.applyStonePathGLB(stats);
      } else if (key === 'yard_ground' && this.yardGroundRoot) {
        this.applyYardGroundGLB(stats);
      } else if (key === 'yard_wall' && this.wallSegments) {
        this.applyYardWallGLB(stats);
      } else if (this.swapSlots.has(key)) {
        this.applySwapSlotsForKey(key);
      }
      if (key === 'gate_house') this.layoutGateOuterDecor();
      // 2. Dynamic coop upgrades
      if (key.indexOf('coop_') === 0) {
        this.coopSignature = '';
        this.rebuildCoopIfNeeded();
      }
      // 3. Chickens (force instant rebuild of matching breed / rooster / chick)
      if (key.indexOf('chicken_') === 0 || key === 'chick_fluffy') {
        for (const [id, mesh] of this.chickenMeshes.entries()) {
          if (mesh.userData && mesh.userData.modelKey === key) {
            mesh.userData.sig = '__reload__';
          }
        }
      }
      // 4. Rural Egg-Collecting Dog
      if (key === 'dog_rural' && this.dogMesh) {
        this.scene.remove(this.dogMesh);
        this.dogMesh = null;
      }
      // 5. Swimming Koi Fish
      if (key === 'koi_fish' && this.koiList.length > 0) {
        for (let i = 0; i < this.koiList.length; i++) {
          const old = this.koiList[i];
          const fresh = Models3D.createKoi3D(this.THREE, i, this.modelLoader);
          fresh.position.copy(old.position);
          fresh.rotation.copy(old.rotation);
          fresh.userData.orbitAng = old.userData.orbitAng;
          fresh.userData.orbitRad = old.userData.orbitRad;
          fresh.userData.speed = old.userData.speed;
          this.scene.remove(old);
          this.scene.add(fresh);
          this.koiList[i] = fresh;
        }
      }
      // 6. Swimming Mandarin Ducks
      if (key === 'mandarin_duck' && this.duckList.length > 0) {
        for (let i = 0; i < this.duckList.length; i++) {
          const old = this.duckList[i];
          const fresh = Models3D.createMandarinDuck3D(this.THREE, i === 0, this.modelLoader);
          fresh.position.copy(old.position);
          fresh.rotation.copy(old.rotation);
          fresh.userData.ang = old.userData.ang;
          fresh.userData.rad = old.userData.rad;
          this.scene.remove(old);
          this.scene.add(fresh);
          this.duckList[i] = fresh;
        }
      }
      // 7. Fluttering 3D Butterflies (replace placeholder flat wings with real flapping butterfly.glb!)
      if (key === 'butterfly' && this.butterflies.length > 0) {
        for (let i = 0; i < this.butterflies.length; i++) {
          const bf = this.butterflies[i];
          if (bf.userData.placeholderGroup) bf.userData.placeholderGroup.visible = false;
          if (bf.userData.glbNode) bf.remove(bf.userData.glbNode);
          const inst = this.modelLoader.instantiate('butterfly');
          if (inst && inst.group) {
            const node = inst.group;
            // Pitch upright butterfly model gently forward into natural horizontal flight attitude!
            node.rotation.x = Math.PI * 0.38;
            const sc = 0.85 + (i % 3) * 0.16;
            node.scale.setScalar(sc);
            bf.add(node);
            bf.userData.glbNode = node;
            bf.userData.isGLB = true;
          }
        }
      }
      // Quietly swap models without spamming 25 startup toasts
    }

    // Build authentic Chinese curved concave overhanging gatehouse roof eaves (中式曲面飞檐青瓦门楼大屋檐)
    attachChineseGateEaves(gateParent, baseY) {
      const THREE = this.THREE;
      if (this.gateEavesGroup && this.gateEavesGroup.parent) {
        this.gateEavesGroup.parent.remove(this.gateEavesGroup);
      }
      const g = new THREE.Group();
      g.position.set(0, baseY || 3.38, 0);

      const tileMat = new THREE.MeshStandardMaterial({
        map: (this.textures.roofTilesReal && this.textures.makeTiledClone)
          ? this.textures.makeTiledClone(this.textures.roofTilesReal, 2.2, 1.5)
          : this.textures.roofTiles,
        bumpMap: (this.textures.roofTilesRealBump && this.textures.makeTiledClone)
          ? this.textures.makeTiledClone(this.textures.roofTilesRealBump, 2.2, 1.5)
          : this.textures.roofTilesBump,
        bumpScale: 0.06,
        color: '#B6BBC0',
        roughness: 0.68,
        side: THREE.DoubleSide
      });
      const ridgeMat = new THREE.MeshStandardMaterial({
        color: '#343940',
        roughness: 0.78
      });
      const woodMat = new THREE.MeshStandardMaterial({
        map: this.textures.woodDark,
        bumpMap: this.textures.woodBump,
        bumpScale: 0.04,
        color: '#5A361F',
        roughness: 0.80
      });
      const gableMat = new THREE.MeshStandardMaterial({
        map: this.textures.plasterWall,
        roughness: 0.90
      });

      // 1. Dark carved timber lintel beam + under-eave exposed rafters (木构挑檐与飞椽)
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.40, 0.24, 1.18), woodMat);
      beam.position.y = 0.06;
      g.add(beam);

      // Rafters projecting forward & backward under the overhanging eaves
      for (let x = -2.15; x <= 2.16; x += 0.28) {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.075, 2.28), woodMat);
        rafter.position.set(x, 0.20, 0);
        g.add(rafter);
      }

      // Traditional multi-tier wooden Dougong bracket sets (三踩斗拱与雀替) along front & back eaves
      for (const sx of [-1.72, -0.88, 0.0, 0.88, 1.72]) {
        for (const sz of [-1, 1]) {
          // Base Lu-dou block (坐斗)
          const dou = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.22), woodMat);
          dou.position.set(sx, -0.06, sz * 0.62);
          g.add(dou);
          // Stepped projecting Gong arms (翘昂斗拱)
          const gong1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.36), woodMat);
          gong1.position.set(sx, 0.02, sz * 0.72);
          g.add(gong1);
          const gong2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.48), woodMat);
          gong2.position.set(sx, 0.10, sz * 0.82);
          g.add(gong2);
        }
      }

      // Triangular gable infill panels with carved wooden bargeboards (悬山山花与博风板)
      const gableGeo = new THREE.ConeGeometry(0.95, 0.82, 4);
      gableGeo.rotateY(Math.PI / 4);
      for (const sx of [-1, 1]) {
        const gable = new THREE.Mesh(gableGeo, gableMat);
        gable.scale.set(0.14, 1.0, 1.15);
        gable.position.set(sx * 2.08, 0.54, 0);
        g.add(gable);
      }

      // 2. Grand concave curved Chinese double-slope blue-grey tiled roof with upturned flying eaves!
      const roofW = 5.25;
      const slopeLen = 1.66;
      const slopeN = this.createCurvedRoofSlope(roofW, slopeLen, 0.27, tileMat);
      slopeN.position.set(0, 0.62, -0.68);
      slopeN.rotation.x = -Math.PI / 2 + 0.48;
      slopeN.rotation.y = Math.PI;
      g.add(slopeN);

      const slopeS = this.createCurvedRoofSlope(roofW, slopeLen, 0.27, tileMat);
      slopeS.position.set(0, 0.62, 0.68);
      slopeS.rotation.x = -Math.PI / 2 + 0.48;
      g.add(slopeS);

      // 2b. Authentic 3D Semi-Cylindrical Ribbed Barrel Tile Rows (立体青瓦筒瓦瓦垄) + Carved Circular Eave Medallions (圆形瓦当)!
      const barrelMat = new THREE.MeshStandardMaterial({ color: '#3E454D', roughness: 0.64, metalness: 0.08 });
      const wadangMat = new THREE.MeshStandardMaterial({ color: '#525A62', roughness: 0.58, metalness: 0.10 });
      const tileRowCount = 22;
      const barrelGeo = new THREE.CylinderGeometry(0.036, 0.040, slopeLen * 0.96, 6);
      const wadangGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.032, 8);
      wadangGeo.rotateX(Math.PI / 2);
      for (let ti = 0; ti < tileRowCount; ti++) {
        const u = (ti / (tileRowCount - 1)) * 2 - 1; // -1..+1 across roof width
        const rx = u * (roofW * 0.485);
        const cornerLift = Math.pow(Math.abs(u), 2.4) * 0.17;
        for (const sz of [-1, 1]) {
          const rib = new THREE.Mesh(barrelGeo, barrelMat);
          rib.position.set(rx, 0.65 + cornerLift * 0.45, sz * 0.69);
          rib.rotation.x = sz * (Math.PI / 2 - 0.48);
          g.add(rib);
          // Circular carved Wa-dang (瓦当) medallion capping the outer drip-edge of each tile row!
          const wd = new THREE.Mesh(wadangGeo, wadangMat);
          wd.position.set(rx, 0.26 + cornerLift, sz * 1.44);
          g.add(wd);
        }
      }

      // 3. Sculpted Chinese Main Roof Ridge (正脊), Sloped Hip Ridges (垂脊), Curled Chiwen Finials (鸱吻翘角) & Roof Beasts (脊兽)!
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(5.06, 0.21, 0.24), ridgeMat);
      ridge.position.y = 1.06;
      g.add(ridge);
      const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(5.12, 0.07, 0.28), wadangMat);
      ridgeCap.position.y = 1.18;
      g.add(ridgeCap);

      for (const sx of [-1, 1]) {
        // Ornate curled Chiwen dragon-tail finial at each end of main ridge (正脊鸱吻)
        const chiwenBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), ridgeMat);
        chiwenBase.position.set(sx * 2.46, 1.22, 0);
        chiwenBase.rotation.z = -sx * 0.22;
        g.add(chiwenBase);
        const chiwenCurl = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.052, 6, 12, Math.PI * 1.25), ridgeMat);
        chiwenCurl.position.set(sx * 2.54, 1.42, 0);
        chiwenCurl.rotation.z = sx > 0 ? -0.35 : Math.PI + 0.35;
        g.add(chiwenCurl);

        // Sloped gable hip ridges (垂脊) + 3 miniature roof beasts (小脊兽) descending toward each upturned flying-eave corner!
        for (const sz of [-1, 1]) {
          const hipRidge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, slopeLen * 1.02), ridgeMat);
          hipRidge.position.set(sx * (roofW * 0.49), 0.72, sz * 0.70);
          hipRidge.rotation.x = sz * 0.44;
          g.add(hipRidge);
          for (let bi = 0; bi < 3; bi++) {
            const bt = 0.62 + bi * 0.16;
            const beast = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13 - bi * 0.015, 5), wadangMat);
            beast.position.set(sx * (roofW * 0.49), 0.34 + (1 - bt) * 0.62 + 0.14, sz * (0.25 + bt * 1.15));
            g.add(beast);
          }
        }
      }

      setShadow(g, true, true);
      gateParent.add(g);
      this.gateEavesGroup = g;
    }

    // Automatically tile or fit stone_path.glb seamlessly from Main House steps (Z=-1.9) to Gate (Z=+11.1)
    applyStonePathGLB(stats) {
      if (!this.modelLoader || !this.modelLoader.has('stone_path') || !this.stonePathGLBGroup) return;
      while (this.stonePathGLBGroup.children.length > 0) {
        this.stonePathGLBGroup.remove(this.stonePathGLBGroup.children[0]);
      }
      const startZ = -4.6;
      const endZ = 16.1;
      const totalLen = endZ - startZ; // 20.7m grand courtyard stone footpath!
      const rs = stats && stats.rawSize ? stats.rawSize : { x: 1, y: 0.1, z: 3 };
      const sc = stats && stats.appliedScale ? stats.appliedScale : 1;
      const segLen = Math.max(1.2, Math.max(rs.x, rs.z) * sc);
      const segH = rs.y * sc;
      // Keep stone slabs naturally embedded while tucking the flat dirt skirt below Y=0 so ONLY the 3D stepping stones emerge from our Cycles-lightmapped mud!
      const targetH = 0.080;
      const ySquash = segH > targetH ? (targetH / segH) : (targetH / Math.max(0.02, segH));
      const sinkY = -0.020;
      this.stonePathSurfaceY = Math.max(0.052, segH * ySquash + sinkY - 0.004);

      const count = Math.max(1, Math.round(totalLen / segLen));
      const actualStep = totalLen / count;
      const zStretch = actualStep / segLen;
      const hasYardLM = !!(this.textures && this.textures.lightmaps && this.textures.lightmaps.yardGround);

      for (let i = 0; i < count; i++) {
        const inst = this.modelLoader.instantiate('stone_path');
        if (!inst || !inst.group) continue;
        const node = inst.group;
        node.scale.set(0.88, ySquash, zStretch);
        // Flip every second tile 180° for natural stone variation without seams
        if (i % 2 === 1) node.rotation.y += Math.PI;
        node.position.set(0, sinkY, startZ + (i + 0.5) * actualStep);
        node.traverse((ch) => {
          if (ch.isMesh && ch.material) {
            const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
            for (const m of mats) {
              if (m.color) m.color.set('#D2BE9E');
              m.roughness = 0.90;
              if (hasYardLM) {
                this.applyWorldCyclesLightmap(m, this.textures.lightmaps.yardGround, 1.36, 2.38);
                ch.receiveShadow = false;
              }
            }
          }
        });
        this.stonePathGLBGroup.add(node);
      }
      if (this.stonePathPlaceholder) this.stonePathPlaceholder.visible = false;
    }

    // Fit yard_ground.glb wall-to-wall (24.4m x 24.4m) with top surface flush at Y=0 so chickens & stone path rest cleanly on top!
    applyYardGroundGLB(stats) {
      if (!this.modelLoader || !this.modelLoader.has('yard_ground') || !this.yardGroundGLBGroup) return;
      while (this.yardGroundGLBGroup.children.length > 0) {
        this.yardGroundGLBGroup.remove(this.yardGroundGLBGroup.children[0]);
      }
      const inst = this.modelLoader.instantiate('yard_ground');
      if (!inst || !inst.group) return;
      const node = inst.group;
      const rs = stats && stats.rawSize ? stats.rawSize : { x: 1, y: 0.1, z: 1 };
      const sc = stats && stats.appliedScale ? stats.appliedScale : 1;
      const curW = Math.max(0.1, rs.x * sc);
      const curD = Math.max(0.1, rs.z * sc);
      const curH = Math.max(0.01, rs.y * sc);
      // Scale cleanly to exact doubled courtyard inner footprint (34.4m x 34.4m) & flatten thickness to <= 0.08m below Y=0
      const sx = 34.4 / curW;
      const sz = 34.4 / curD;
      const sy = curH > 0.08 ? (0.06 / curH) : 1.0;
      node.scale.set(sx, sy, sz);
      this.yardGroundGLBGroup.add(node);
      if (this.yardFloorMesh) this.yardFloorMesh.visible = false;
    }

    // Tile yard_wall.glb cleanly along all 4 perimeter wall runs (North, East, West, and South left/right of gate!)
    applyYardWallGLB(stats) {
      if (!this.modelLoader || !this.modelLoader.has('yard_wall') || !this.wallSegments) return;
      const rs = stats && stats.rawSize ? stats.rawSize : { x: 2.0, y: 1.0, z: 0.3 };
      const sc = stats && stats.appliedScale ? stats.appliedScale : 1;
      // Align longest horizontal dimension of wall segment along local X (length of wall run)
      const needsSwap = rs.z > rs.x * 1.15;
      const segLen = Math.max(1.0, Math.max(rs.x, rs.z) * sc);
      const curThick = Math.max(0.2, Math.min(rs.x, rs.z) * sc);
      // Authentic Chinese tiled courtyard wall thickness (~0.92m including eave overhang) so corners never bloat or overlap!
      const thickScale = curThick > 1.05 ? (0.92 / curThick) : 1.0;

      for (const seg of this.wallSegments) {
        while (seg.glbGroup.children.length > 0) {
          seg.glbGroup.remove(seg.glbGroup.children[0]);
        }
        const count = Math.max(1, Math.round(seg.len / segLen));
        const actualStep = seg.len / count;
        const lenStretch = (actualStep / segLen) * 1.01; // tiny 1% overlap prevents hairline seams
        for (let i = 0; i < count; i++) {
          const inst = this.modelLoader.instantiate('yard_wall');
          if (!inst || !inst.group) continue;
          const node = inst.group;
          if (needsSwap) {
            node.rotation.y += Math.PI / 2;
            // After 90° Y rotation: local X is wall thickness, local Z is wall length!
            node.scale.set(thickScale, 1, lenStretch);
          } else {
            node.scale.set(lenStretch, 1, thickScale);
          }
          node.position.set(-seg.len / 2 + (i + 0.5) * actualStep, 0, 0);
          seg.glbGroup.add(node);
        }
        if (seg.placeholder) seg.placeholder.visible = false;
      }
    }

    resize(w, h, dpr) {
      this.viewWidth = w;
      this.viewHeight = h;
      const clampedDpr = Math.min(2, dpr || 1);
      this.renderer.setPixelRatio(clampedDpr);
      this.renderer.setSize(w, h, false);
      if (this.postfx) this.postfx.resize(w, h, clampedDpr);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.fov = w > h ? 46 : 56;
      this.camera.updateProjectionMatrix();
    }

    // Map normalized gameState yard coords (nx, ny) -> 3D courtyard earth coords
    // Notice: nx=0 is East (player's LEFT, near bamboo & coop!), nx=1 is West (player's RIGHT, near pond/persimmon)
    yardToWorld(nx, ny) {
      const x = this.yardBounds.maxX - clamp(nx, 0, 1) * (this.yardBounds.maxX - this.yardBounds.minX);
      const z = this.yardBounds.minZ + clamp(ny, 0, 1) * (this.yardBounds.maxZ - this.yardBounds.minZ);
      return { x, z };
    }

    buildLights() {
      const THREE = this.THREE;
      // Cool azure morning sky ambient + warm ochre earth bounce (film-grade warm/cool shadow contrast!)
      this.hemiLight = new THREE.HemisphereLight('#92C9F8', '#876038', 0.46);
      this.scene.add(this.hemiLight);

      // Low-angle warm golden morning sun shining from East-North-East (+X, +Y, -Z):
      // Directly illuminates the inner South white plaster wall & gate eaves while casting crisp diagonal
      // dappled bamboo & persimmon leaf shadows across both the white courtyard wall and golden mud!
      this.sunLight = new THREE.DirectionalLight('#FFE0A6', 1.68);
      this.sunLight.position.set(22, 15.0, -9.5);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 82;
      const d = 32.0;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.00045;
      this.sunLight.shadow.normalBias = 0.028;
      this.scene.add(this.sunLight);

      // Pseudo-GI warm ochre earth upward bounce light (softens under-eaves, chicken bellies & lower plaster!)
      this.groundBounceLight = new THREE.DirectionalLight('#E8A458', 0.22);
      this.groundBounceLight.position.set(-4, -12, 3);
      this.scene.add(this.groundBounceLight);

      // Warm cozy interior/porch fill light
      this.warmLight = new THREE.PointLight('#FFB960', 0.38, 16);
      this.warmLight.position.set(0, 2.6, -3.2);
      this.scene.add(this.warmLight);

      // Bake procedural sunlit Chinese countryside Sky + Earth PMREM Environment Map (PBR IBL!)
      this.buildEnvironmentMap();
    }

    buildEnvironmentMap() {
      const THREE = this.THREE;
      if (!THREE.PMREMGenerator) return;
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        pmrem.compileEquirectangularShader();

        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color('#5394D4');

        // Crisp blue morning sky dome inside IBL scene
        const envSky = new THREE.Mesh(
          new THREE.SphereGeometry(20, 20, 14),
          new THREE.MeshBasicMaterial({ map: this.textures.skySunny, side: THREE.BackSide })
        );
        envScene.add(envSky);

        // Warm golden morning sun specular disc aligned with East-North-East directional sun
        const sunPanel = new THREE.Mesh(
          new THREE.SphereGeometry(2.0, 12, 10),
          new THREE.MeshBasicMaterial({ color: '#FFE4A6' })
        );
        sunPanel.position.set(11, 7.5, -5);
        envScene.add(sunPanel);

        // Warm packed-ochre lower hemisphere bounce
        const groundBounce = new THREE.Mesh(
          new THREE.CircleGeometry(18, 24),
          new THREE.MeshBasicMaterial({ color: '#6E4F30' })
        );
        groundBounce.rotation.x = -Math.PI / 2;
        groundBounce.position.y = -4;
        envScene.add(groundBounce);

        // Subtle cool-jade pond bounce on West side
        const jadeBounce = new THREE.Mesh(
          new THREE.PlaneGeometry(8, 8),
          new THREE.MeshBasicMaterial({ color: '#457670', side: THREE.DoubleSide })
        );
        jadeBounce.position.set(-10, -1, 2);
        jadeBounce.rotation.y = Math.PI / 2;
        envScene.add(jadeBounce);

        const envRT = pmrem.fromScene(envScene, 0.035);
        this.scene.environment = envRT.texture;
        this.envRT = envRT;
        pmrem.dispose();
      } catch (e) {
        // Fallback safely if WebGL1 device doesn't support PMREM render target
      }
    }

    // Helper: upgrade a PBR MeshStandardMaterial to use Blender Cycles Ray-Traced GI Lightmap (Direct + Multi-Bounce Indirect)
    // with optional Route 1 photorealistic 3-layer ground splatting (dry earth + mossy leaf soil + worn path grit)
    // OR aged wall weathering (wall-base damp moss + eave rainwater streaks), keeping zero double shadows!
    applyCyclesLightmap(mat, lmTex, intensity, gamma, opts) {
      if (!mat || !lmTex) return mat;
      const baseInt = intensity || 1.42;
      const gStr = (gamma || 2.32).toFixed(2);
      const o = opts || {};
      const mode = o.mode || 'plain'; // 'plain' | 'ground3' | 'wallAged'
      mat.lightMap = lmTex;
      mat.lightMapIntensity = baseInt;
      mat.userData.baseLmIntensity = baseInt;
      mat.onBeforeCompile = (shader) => {
        if (mode === 'ground3' && o.mossTex) {
          shader.uniforms.uMossTex = { value: o.mossTex };
        }
        if (mode !== 'plain') {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLmWPos;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLmWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        }
        if (mode === 'ground3' && o.mossTex) {
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              [
                '#include <common>',
                'uniform sampler2D uMossTex;',
                'varying vec3 vLmWPos;',
                'float lmHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
                'float lmNoise(vec2 p) {',
                '  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
                '  return mix(mix(lmHash(i), lmHash(i + vec2(1.0, 0.0)), f.x), mix(lmHash(i + vec2(0.0, 1.0)), lmHash(i + vec2(1.0, 1.0)), f.x), f.y);',
                '}',
                'float lmFbm(vec2 p) { return lmNoise(p)*0.55 + lmNoise(p*2.13)*0.30 + lmNoise(p*4.47)*0.15; }'
              ].join('\n')
            )
            .replace(
              '#include <map_fragment>',
              [
                '#include <map_fragment>',
                '  float gN1 = lmFbm(vLmWPos.xz * 0.24);',
                '  float gN2 = lmFbm(vLmWPos.xz * 0.85 + vec2(7.3, -4.1));',
                '  // Break up any macro tile repetition with natural dry/damp soil color variation',
                '  diffuseColor.rgb *= mix(0.84, 1.12, gN1 * 0.65 + gN2 * 0.35);',
                '  // Layer 2: Organic mossy damp leaf-strewn earth creeping inward from all 4 wall bases, SE bamboo corner & West garden',
                '  float wallDist = min(17.0 - abs(vLmWPos.x), 16.8 - abs(vLmWPos.z));',
                '  float edgeMoss = smoothstep(3.6, 0.35, wallDist + (gN1 - 0.5) * 2.4);',
                '  float bambooMoss = smoothstep(5.4, 1.5, length(vLmWPos.xz - vec2(13.6, 14.0)) + (gN2 - 0.5) * 1.8);',
                '  float vatMoss = smoothstep(2.4, 0.5, length(vLmWPos.xz - vec2(-4.4, 13.8)));',
                '  float mossMask = clamp(max(max(edgeMoss * 0.85, bambooMoss * 0.92), vatMoss * 0.65), 0.0, 0.92);',
                '  vec3 mossCol = pow(texture2D(uMossTex, vLmWPos.xz * 0.32).rgb, vec3(2.2)) * vec3(0.72, 0.80, 0.56);',
                '  diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mossMask);',
                '  // Layer 3: Subtle worn darker gravel/dirt border hugging both sides of the central bluestone path',
                '  float pathEdge = smoothstep(2.1, 0.95, abs(vLmWPos.x)) * smoothstep(-5.2, -3.5, vLmWPos.z) * smoothstep(16.5, 15.2, vLmWPos.z);',
                '  diffuseColor.rgb *= mix(1.0, 0.88 + 0.08 * gN2, pathEdge * 0.65);'
              ].join('\n')
            );
        } else if (mode === 'wallAged') {
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              [
                '#include <common>',
                'varying vec3 vLmWPos;',
                'float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
                'float wNoise(vec2 p) {',
                '  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
                '  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);',
                '}'
              ].join('\n')
            )
            .replace(
              '#include <map_fragment>',
              [
                '#include <map_fragment>',
                '  float wCoord = vLmWPos.x + vLmWPos.z;',
                '  float wN1 = wNoise(vec2(wCoord * 0.65, vLmWPos.y * 1.1));',
                '  float wN2 = wNoise(vec2(wCoord * 2.4, vLmWPos.y * 0.7));',
                '  // Damp mossy green-brown weathering creeping up from bluestone wall plinth (Y = 0..0.62m)',
                '  float botDamp = smoothstep(0.68, 0.08, vLmWPos.y + (wN1 - 0.5) * 0.36);',
                '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.68, 0.56), botDamp * 0.68);',
                '  // Subtle rainwater drip weathering beneath tiled wall coping (Y = 2.15..2.65m)',
                '  float topStreak = smoothstep(2.10, 2.62, vLmWPos.y + (wN2 - 0.5) * 0.28);',
                '  diffuseColor.rgb *= mix(1.0, 0.84, topStreak * 0.55);',
                '  // Subtle aged lime plaster tonal variation',
                '  diffuseColor.rgb *= mix(0.93, 1.04, wN1);'
              ].join('\n')
            );
        }
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          [
            '#include <lights_fragment_end>',
            '#ifdef USE_LIGHTMAP',
            '  vec3 cLm = pow(texture2D(lightMap, vUv2).rgb, vec3(' + gStr + '));',
            '  float cBump = 0.84 + 0.32 * clamp(dot(normal, normalize(vec3(0.75, 0.52, -0.35))), 0.0, 1.0);',
            '  reflectedLight.directDiffuse = diffuseColor.rgb * cLm * lightMapIntensity * cBump;',
            '  reflectedLight.indirectDiffuse = vec3(0.0);',
            '  reflectedLight.directSpecular *= 0.24;',
            '#endif'
          ].join('\n')
        );
      };
      mat.customProgramCacheKey = () => 'cycles_gi_lm_' + mode + '_' + gStr;
      this.bakedMaterials.push(mat);
      return mat;
    }

    // World-space Cycles GI Lightmap projection for ground-hugging GLB props (e.g. bluestone stepping stones)
    // so dappled bamboo & persimmon leaf shadows flow seamlessly across stone & mud with zero seams!
    applyWorldCyclesLightmap(mat, lmTex, intensity, gamma) {
      if (!mat || !lmTex || mat.userData.hasWorldCyclesLM) return mat;
      mat.userData.hasWorldCyclesLM = true;
      const baseInt = intensity || 1.36;
      const gStr = (gamma || 2.38).toFixed(2);
      mat.userData.baseLmIntensity = baseInt;
      mat.userData.uWorldLmIntensity = { value: baseInt };
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uYardCyclesLM = { value: lmTex };
        shader.uniforms.uWorldLmIntensity = mat.userData.uWorldLmIntensity;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vCyclesWPos;'
          )
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvCyclesWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform sampler2D uYardCyclesLM;\nuniform float uWorldLmIntensity;\nvarying vec3 vCyclesWPos;'
          )
          .replace(
            '#include <lights_fragment_end>',
            [
              '#include <lights_fragment_end>',
              '  vec2 wLmUv = clamp(vec2((vCyclesWPos.x + 17.2) / 34.4, (17.2 - vCyclesWPos.z) / 34.4), 0.002, 0.998);',
              '  vec3 wLm = pow(texture2D(uYardCyclesLM, wLmUv).rgb, vec3(' + gStr + '));',
              '  float wBump = 0.86 + 0.28 * clamp(dot(normal, normalize(vec3(0.75, 0.52, -0.35))), 0.0, 1.0);',
              '  reflectedLight.directDiffuse = diffuseColor.rgb * wLm * uWorldLmIntensity * wBump;',
              '  reflectedLight.indirectDiffuse = vec3(0.0);',
              '  reflectedLight.directSpecular *= 0.25;'
            ].join('\n')
          );
      };
      mat.customProgramCacheKey = () => 'cycles_world_lm_' + gStr;
      this.bakedMaterials.push(mat);
      return mat;
    }

    // Courtyard packed-earth ground with 3-Layer Poly Haven PBR Normal/Roughness + 2048px Blender Cycles GI Lightmap!
    buildYardFloor() {
      const THREE = this.THREE;
      this.yardGroundRoot = new THREE.Group();
      this.yardGroundGLBGroup = new THREE.Group();
      const floorGeo = new THREE.PlaneGeometry(34.4, 34.4);
      floorGeo.setAttribute('uv2', floorGeo.attributes.uv);
      const pbr = this.textures.pbr || {};
      const floorMat = new THREE.MeshStandardMaterial({
        map: pbr.mudGritDiff || this.textures.earthReal || this.textures.earth,
        normalMap: pbr.mudGritNorm || null,
        normalScale: pbr.mudGritNorm ? new THREE.Vector2(1.15, 1.15) : undefined,
        roughnessMap: pbr.mudGritRough || null,
        bumpMap: pbr.mudGritNorm ? null : (this.textures.earthRealBump || this.textures.earthBump),
        bumpScale: 0.062,
        color: pbr.mudGritDiff ? '#D8B282' : '#C79C6C',
        roughness: 0.94,
        metalness: 0.02
      });
      const hasLM = !!(this.textures.lightmaps && this.textures.lightmaps.yardGround);
      if (hasLM) {
        this.applyCyclesLightmap(floorMat, this.textures.lightmaps.yardGround, 1.44, 2.38, {
          mode: pbr.mudMossDiff ? 'ground3' : 'plain',
          mossTex: pbr.mudMossDiff || null
        });
      }
      const yardFloor = new THREE.Mesh(floorGeo, floorMat);
      yardFloor.rotation.x = -Math.PI / 2;
      yardFloor.receiveShadow = !hasLM; // Zero double-shadows when Cycles GI lightmap is active!
      yardFloor.userData = { walkable: true };
      this.yardFloorMesh = yardFloor;
      this.yardGroundRoot.add(yardFloor, this.yardGroundGLBGroup);
      this.scene.add(this.yardGroundRoot);
      this.walkables.push(yardFloor);
    }
    // Helper: create authentic curved concave Chinese roof slope (中式曲面飞檐瓦顶)
    createCurvedRoofSlope(width, slopeLen, curveSag, mat) {
      const THREE = this.THREE;
      const geo = new THREE.PlaneGeometry(width, slopeLen, 10, 8);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i) / (width * 0.5);   // -1..1 along ridge
        const vy = pos.getY(i) / (slopeLen * 0.5); // -1 (eave) .. +1 (ridge)
        // Classic Chinese concave sag along slope + gentle upturned flying-eave corners!
        const sag = -curveSag * (1 - vy * vy);
        const cornerLift = (vy < 0 ? Math.pow(-vy, 1.8) : 0) * Math.pow(Math.abs(vx), 2.4) * (curveSag * 1.15);
        pos.setZ(i, sag + cornerLift);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    // Helper: build smooth multi-octave undulating distant mountain ring (远山连绵水墨山脉)
    createMountainRange(radius, segs, baseH, amp, seed, color) {
      const THREE = this.THREE;
      const geo = new THREE.CylinderGeometry(radius, radius * 1.06, baseH, segs, 6, true);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ang = Math.atan2(z, x);
        const hNorm = (y + baseH / 2) / baseH; // 0 at base .. 1 at crest
        const ridge =
          Math.sin(ang * 3 + seed) * 0.45 +
          Math.sin(ang * 7 + seed * 1.7) * 0.28 +
          Math.cos(ang * 11 + seed * 2.3) * 0.16 +
          Math.sin(ang * 17 + seed * 0.9) * 0.11;
        const newY = (y + baseH / 2) * (0.55 + Math.max(0.05, 0.5 + ridge * 0.55) * (amp / baseH)) - 1.5;
        // Gently slope outward at base for authentic mountain silhouette
        const spread = 1 + (1 - hNorm) * 0.22;
        pos.setXYZ(i, x * spread, newY, z * spread);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.mountainForest || null,
        color,
        roughness: 0.94,
        side: THREE.BackSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.y = Math.PI; // Keep UV seam away from primary South doorway horizon
      return mesh;
    }

    buildEnvironment() {
      const THREE = this.THREE;

      // 1. Radiant Pastoral Morning Sky Gradient Dome + Soft Sun Disc
      this.skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(145, 28, 18),
        new THREE.MeshBasicMaterial({ map: this.textures.skySunny, side: THREE.BackSide, fog: false })
      );
      this.scene.add(this.skyDome);

      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(3.8, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#FFF6CE', fog: false })
      );
      sunDisc.position.set(62, 42, -26);
      this.scene.add(sunDisc);

      // =========================================================================
      // SURROUNDING PASTORAL VALLEY TERRAIN (背靠连绵群山 · 左边农田 · 右边水湖 · 门前小路与农田 · 远处群山!)
      // Compass (looking South +Z out of Main House doorway):
      //   Back  (-Z): Continuous rolling forested mountain range (Z < -17)
      //   Left  (+X): Expansive terraced rural farmlands (X = +14..+56)
      //   Right (-X): Sparkling natural mountain lake (X = -16..-72, Z = -22..+30)
      //   Front (+Z): Winding country lane (X ~ 0, Z = +12..+65), farmlands on both sides, distant mountains beyond (Z > +58)
      // =========================================================================
      this.getLakeNormDist = (x, z) => {
        // Multi-cove organic mountain lake set peacefully 13-16m west of the courtyard wall (X ~ -25..-82)
        const cx = -61.5, cz = 4.0;
        const dx = (x - cx) / 26.2;
        const dz = (z - cz) / 29.0;
        const ang = Math.atan2(dz, dx);
        const wiggle =
          1.0 +
          0.13 * Math.sin(ang * 2 + 0.9) +
          0.10 * Math.sin(ang * 3 - 0.5) +
          0.07 * Math.cos(ang * 5 + 1.4) +
          0.04 * Math.sin(ang * 8 - 0.8);
        return Math.hypot(dx, dz) / wiggle;
      };

      this.getOuterHillY = (x, z) => {
        // 1. Doubled 34m Courtyard & immediate apron stays cleanly level
        if (Math.abs(x) <= 18.8 && Math.abs(z) <= 18.8) return -0.07;

        let y = -0.07;

        // 2. Right (West, -X) Natural Mountain Lake Basin: smooth gently shelving pebble/mud shoreline down to -2.6m
        const ld = this.getLakeNormDist(x, z);
        if (ld < 1.24) {
          const t = clamp((1.24 - ld) / 0.44, 0, 1);
          const smoothDepth = t * t * (3 - 2 * t);
          y -= smoothDepth * 2.55;
        }

        // 3. Back (North, -Z) Continuous Rolling Mountain Range directly behind the courtyard (院子后面连绵群山!)
        if (z < -20.5) {
          const dN = -20.5 - z;
          const rampN = clamp(dN / 34.0, 0, 1);
          const sN = rampN * rampN * (3 - 2 * rampN);
          const ridgeN =
            1.0 +
            0.34 * Math.sin(x * 0.045 + 0.5) +
            0.24 * Math.cos(x * 0.088 - z * 0.032) +
            0.16 * Math.sin(x * 0.14 + z * 0.06);
          const crestN = (8.5 + Math.pow(clamp(dN / 95.0, 0, 1), 1.25) * 26.0) * Math.max(0.45, ridgeN);
          y = Math.max(y, -0.07 + sN * crestN);
        }

        // 4. Front (South, +Z) kept completely open & flat in front of the main gate (正门前视野开阔，无近山遮挡，远处自然衔接全景远山天际线!)

        // 5. Far East (beyond left farmlands X > 62, fading out in front) & Far West (far shore behind lake X < -78)
        if (x > 62.0 && z < 40.0) {
          const dE = x - 62.0;
          const rampE = clamp(dE / 28.0, 0, 1);
          const sE = rampE * rampE * (3 - 2 * rampE) * clamp((40.0 - z) / 28.0, 0, 1);
          const ridgeE = 1.0 + 0.28 * Math.sin(z * 0.06 + 1.1) + 0.18 * Math.cos(x * 0.07 - z * 0.05);
          y = Math.max(y, -0.07 + sE * (7.0 + dE * 0.28) * ridgeE);
        }
        if (x < -78.0) {
          const dW = -78.0 - x;
          const rampW = clamp(dW / 24.0, 0, 1);
          const sW = rampW * rampW * (3 - 2 * rampW);
          const ridgeW = 1.0 + 0.30 * Math.sin(z * 0.055 - 0.4) + 0.18 * Math.cos(x * 0.065 + z * 0.04);
          y = Math.max(y, -0.07 + sW * (8.0 + dW * 0.30) * ridgeW);
        }

        // Subtle organic ground undulation across open plain
        if (ld >= 1.18 && z >= -20.5 && x >= -78 && x <= 62) {
          y += Math.sin(x * 0.09) * Math.cos(z * 0.09) * 0.07;
        }
        return y;
      };

      const hillGeo = new THREE.PlaneGeometry(250, 250, 124, 124);
      hillGeo.rotateX(-Math.PI / 2);
      const hPos = hillGeo.attributes.position;
      const hCols = new Float32Array(hPos.count * 3);
      const cLakeBed = new THREE.Color('#273B35');
      const cWetBank = new THREE.Color('#534B36');
      const cShore = new THREE.Color('#787354');
      const cLow = new THREE.Color('#7D975E');
      const cMid = new THREE.Color('#4E7A44');
      const cHigh = new THREE.Color('#396442');
      const cPeak = new THREE.Color('#567B70');
      const cTmp = new THREE.Color();
      for (let i = 0; i < hPos.count; i++) {
        const vx = hPos.getX(i);
        const vz = hPos.getZ(i);
        const vy = this.getOuterHillY(vx, vz);
        hPos.setY(i, vy);
        const n = 0.5 + 0.5 * Math.sin(vx * 0.09 + vz * 0.08) * Math.cos(vx * 0.04 - vz * 0.05);
        if (vy < -0.65) {
          cTmp.copy(cLakeBed);
        } else if (vy < -0.22) {
          cTmp.copy(cLakeBed).lerp(cWetBank, clamp((vy + 0.65) / 0.43, 0, 1));
        } else if (vy < -0.04) {
          cTmp.copy(cWetBank).lerp(cShore, clamp((vy + 0.22) / 0.18, 0, 1));
        } else if (vy < 1.2) {
          cTmp.copy(cShore).lerp(cLow, clamp((vy + 0.04) / 0.36, 0, 1));
        } else if (vy < 12.0) {
          cTmp.copy(cLow).lerp(cMid, clamp((vy - 1.2) / 10.8, 0, 1));
        } else if (vy < 24.0) {
          cTmp.copy(cMid).lerp(cHigh, clamp((vy - 12.0) / 12.0, 0, 1));
        } else {
          cTmp.copy(cHigh).lerp(cPeak, clamp((vy - 24.0) / 12.0, 0, 1));
        }
        cTmp.multiplyScalar(0.88 + n * 0.22);
        hCols[i * 3] = cTmp.r;
        hCols[i * 3 + 1] = cTmp.g;
        hCols[i * 3 + 2] = cTmp.b;
      }
      hillGeo.setAttribute('color', new THREE.BufferAttribute(hCols, 3));
      hillGeo.computeVertexNormals();

      const outerGround = new THREE.Mesh(
        hillGeo,
        new THREE.MeshStandardMaterial({
          map: this.textures.outerMeadow || this.textures.earth,
          bumpMap: this.textures.outerMeadowBump || this.textures.earthBump,
          bumpScale: 0.14,
          vertexColors: true,
          roughness: 0.94,
          metalness: 0.01
        })
      );
      outerGround.receiveShadow = true;
      this.scene.add(outerGround);

      // Photorealistic Depth-Shaded Mountain Lake Water Shader (真实水深渐变 + 柔化岸线消除锯齿 + 动态波光 + 菲涅尔天光倒影!)
      const lakeY = -0.36;
      const lakeGeo = new THREE.PlaneGeometry(78, 84, 78, 78);
      lakeGeo.rotateX(-Math.PI / 2);
      const lPos = lakeGeo.attributes.position;
      const lDepth = new Float32Array(lPos.count);
      for (let i = 0; i < lPos.count; i++) {
        const wx = lPos.getX(i) - 56.5;
        const wz = lPos.getZ(i) + 3.5;
        lPos.setXYZ(i, wx, lakeY, wz);
        lDepth[i] = Math.max(-0.5, lakeY - this.getOuterHillY(wx, wz));
      }
      lakeGeo.setAttribute('aDepth', new THREE.BufferAttribute(lDepth, 1));

      this.lakeUniforms = {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(22, 15, -9.5).normalize() }
      };
      this.lakeWaterMat = new THREE.ShaderMaterial({
        uniforms: this.lakeUniforms,
        vertexShader: [
          'attribute float aDepth;',
          'varying float vDepth;',
          'varying vec3 vWorldPos;',
          'void main() {',
          '  vDepth = aDepth;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWorldPos = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'varying float vDepth;',
          'varying vec3 vWorldPos;',
          'float hash21(vec2 p) {',
          '  p = fract(p * vec2(123.34, 456.21));',
          '  p += dot(p, p + 45.32);',
          '  return fract(p.x * p.y);',
          '}',
          'float noise2(vec2 p) {',
          '  vec2 i = floor(p); vec2 f = fract(p);',
          '  f = f * f * (3.0 - 2.0 * f);',
          '  float a = hash21(i);',
          '  float b = hash21(i + vec2(1.0, 0.0));',
          '  float c = hash21(i + vec2(0.0, 1.0));',
          '  float d = hash21(i + vec2(1.0, 1.0));',
          '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
          '}',
          'void main() {',
          '  if (vDepth <= 0.005) discard;',
          '  vec2 uv = vWorldPos.xz;',
          '  // Multi-layered gentle organic lake ripples (two wind wave directions)',
          '  float w1 = noise2(uv * 0.55 + vec2(uTime * 0.24, uTime * 0.16));',
          '  float w2 = noise2(uv * 1.35 + vec2(-uTime * 0.19, uTime * 0.28));',
          '  float w3 = noise2(uv * 2.80 + vec2(uTime * 0.35, -uTime * 0.22));',
          '  float wave = w1 * 0.5 + w2 * 0.35 + w3 * 0.15;',
          '  vec3 N = normalize(vec3((w2 - 0.5) * 0.18 + (w3 - 0.5) * 0.10, 1.0, (w1 - 0.5) * 0.18 - (w3 - 0.5) * 0.10));',
          '  vec3 V = normalize(cameraPosition - vWorldPos);',
          '  float NdotV = clamp(dot(N, V), 0.0, 1.0);',
          '  // Physically grounded Schlick Fresnel reflection (rich deep jade when looking down, sky-mirror at grazing angles!)',
          '  float fresnel = 0.05 + 0.72 * pow(1.0 - NdotV, 3.6);',
          '  // Depth-based natural mountain-lake water absorption (olive-pebble shallow -> jade mid -> deep forest-teal)',
          '  float dMid = smoothstep(0.06, 0.95, vDepth);',
          '  float dDeep = smoothstep(0.65, 2.20, vDepth);',
          '  vec3 shallowCol = vec3(0.24, 0.34, 0.24);',
          '  vec3 midCol     = vec3(0.11, 0.28, 0.29);',
          '  vec3 deepCol    = vec3(0.07, 0.19, 0.24);',
          '  vec3 waterBody  = mix(shallowCol, midCol, dMid);',
          '  waterBody       = mix(waterBody, deepCol, dDeep);',
          '  // Subtle organic cloud/mountain shadow variation across lake surface',
          '  float patchVar  = noise2(uv * 0.07 + vec2(1.4, 2.7));',
          '  waterBody *= (0.86 + patchVar * 0.26);',
          '  // Sky & green mountain reflection tint',
          '  vec3 skyRefl = mix(vec3(0.32, 0.48, 0.42), vec3(0.46, 0.68, 0.86), smoothstep(0.2, 0.9, wave));',
          '  vec3 col = mix(waterBody, skyRefl, fresnel);',
          '  // Subtle crisp sunlit ripple sparkles',
          '  vec3 H = normalize(uSunDir + V);',
          '  float spec = pow(max(dot(N, H), 0.0), 96.0) * 0.65 * smoothstep(0.12, 0.45, vDepth);',
          '  col += vec3(1.0, 0.92, 0.72) * spec;',
          '  // Gentle subtle shoreline water-edge foam/shimmer right where water laps earth',
          '  float shoreEdge = (1.0 - smoothstep(0.02, 0.20, vDepth)) * (0.45 + 0.55 * wave);',
          '  col = mix(col, vec3(0.62, 0.68, 0.62), shoreEdge * 0.28);',
          '  // Smooth shoreline alpha feathering (COMPLETELY eliminates jagged sawtooth polygon borders!)',
          '  float alpha = smoothstep(0.01, 0.34, vDepth) * 0.94;',
          '  gl_FragColor = vec4(col, alpha);',
          '}'
        ].join('\n'),
        transparent: true,
        depthWrite: false
      });
      const lakeWater = new THREE.Mesh(lakeGeo, this.lakeWaterMat);
      lakeWater.renderOrder = 2;
      this.scene.add(lakeWater);

      // Courtyard packed-earth ground with Blender Cycles Ray-Traced GI Lightmap!
      this.buildYardFloor();

      // Central Blue-Brick & Stone Path with PBR bump (青砖石头小路, hot-swappable with stone_path.glb!)
      const stoneMat = new THREE.MeshStandardMaterial({
        map: this.textures.stone,
        bumpMap: this.textures.stoneBump,
        bumpScale: 0.035,
        roughness: 0.86
      });
      this.stonePathRoot = new THREE.Group();
      this.stonePathPlaceholder = new THREE.Group();
      this.stonePathGLBGroup = new THREE.Group();
      this.stonePathRoot.add(this.stonePathPlaceholder, this.stonePathGLBGroup);
      this.scene.add(this.stonePathRoot);

      for (let z = -1.7; z <= 10.7; z += 0.80) {
        const w = 1.62 + ((Math.round(z * 10) % 3) - 1) * 0.09;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, 0.68), stoneMat);
        slab.position.set(((Math.round(z * 5) % 2) - 0.5) * 0.05, 0.025, z);
        slab.rotation.y = ((Math.round(z * 7) % 3) - 1) * 0.018;
        slab.receiveShadow = true;
        slab.userData = { walkable: true };
        this.stonePathPlaceholder.add(slab);
        this.walkables.push(slab);
      }

      // North Backyard Ring Stepping-Stone Path (绕屋环行小径)
      for (let x = -9.2; x <= 10.2; x += 0.92) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.74), stoneMat);
        st.position.set(x, 0.02, -10.35 + Math.sin(x * 0.6) * 0.14);
        st.receiveShadow = true;
        st.userData = { walkable: true };
        this.scene.add(st);
        this.walkables.push(st);
      }
      for (let z = -9.5; z <= -2.2; z += 0.92) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.72), stoneMat);
        st.position.set(10.85, 0.02, z);
        st.receiveShadow = true;
        st.userData = { walkable: true };
        this.scene.add(st);
        this.walkables.push(st);
      }

      // 2. Three Lush Forested Southern-Chinese Mountain Ranges (翠绿层叠森林远山 — 自动在加载实景360°全景图后隐藏!)
      this.mountainMeshes = [
        this.createMountainRange(54, 72, 17, 17, 0.8, '#8EC082'),
        this.createMountainRange(82, 72, 26, 25, 2.5, '#7EA89A'),
        this.createMountainRange(112, 72, 36, 32, 4.1, '#98B8C8')
      ];
      for (const mm of this.mountainMeshes) this.scene.add(mm);

      // Soft feathered morning valley mist ribbons tucked cleanly between mountain ridges (山腰飘浮乳白晨雾!)
      const mistMat = new THREE.MeshBasicMaterial({
        map: this.textures.mistCloud || null,
        color: '#F5FAFF',
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
      });
      this.valleyMists = [];
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const rad = 40 + (i % 3) * 14;
        const puff = new THREE.Mesh(new THREE.PlaneGeometry(26 + (i % 3) * 10, 7.5 + (i % 2) * 3.5), mistMat);
        puff.position.set(Math.cos(ang) * rad, 6.2 + (i % 3) * 2.1, Math.sin(ang) * rad);
        puff.lookAt(0, puff.position.y, 0);
        puff.userData = { ang, rad, speed: 0.008 + (i % 3) * 0.003 };
        this.scene.add(puff);
        this.valleyMists.push(puff);
      }

      // 3. Beyond-the-Wall Village Backdrop (墙外邻家青瓦屋顶与茂密绿树冠 — 彻底消除孤立盒子感!)
      this.buildOuterVillageBackdrop();

      // 4-Sided Traditional Chinese Courtyard Perimeter Walls (青瓦白墙院墙)
      this.buildCourtyardWalls();
    }

    buildOuterVillageBackdrop() {
      const THREE = this.THREE;
      const getY = (x, z) => (this.getOuterHillY ? this.getOuterHillY(x, z) : -0.06);
      const isDryLand = (x, z) => (!this.getLakeNormDist || this.getLakeNormDist(x, z) > 1.09);
      const getRoadX = (z) => Math.sin(Math.max(0, z - 17.2) * 0.065) * 2.8;
      // Strict front-gate & country-road clear corridor so NO tree, shrub, field, or grass tuft ever lands on the road!
      const isOnFrontRoad = (x, z, pad) => (z >= 16.2 && Math.abs(x - getRoadX(z)) < (pad || 4.2));

      const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.85 });

      // 1. Winding Rural Country Road directly in front of the South Gate (大门正前乡间小路, Z = 17.1..73.1m!)
      const roadGeo = new THREE.PlaneGeometry(3.4, 56, 4, 36);
      roadGeo.rotateX(-Math.PI / 2);
      const rPos = roadGeo.attributes.position;
      for (let i = 0; i < rPos.count; i++) {
        const lx = rPos.getX(i);
        const lz = rPos.getZ(i) + 45.1; // Z = 17.1 .. 73.1
        const wx = lx + getRoadX(lz);
        rPos.setXYZ(i, wx, getY(wx, lz) + 0.06, lz);
      }
      roadGeo.computeVertexNormals();
      const roadMesh = new THREE.Mesh(
        roadGeo,
        new THREE.MeshStandardMaterial({
          map: this.textures.outerRoad || this.textures.earthReal || this.textures.earth,
          roughness: 0.94
        })
      );
      roadMesh.receiveShadow = true;
      this.scene.add(roadMesh);

      // 2. ORGANIC CURVED-CONTOUR CHINESE TERRACED FARMLANDS (自然曲线不规则田块 + 泥草圆润田埂 + 镜面水田/稻田/麦田/翻耕土!)
      const bundMat = new THREE.MeshStandardMaterial({
        map: this.textures.outerMeadow || this.textures.earthReal || this.textures.earth,
        bumpMap: this.textures.outerMeadowBump || this.textures.earthBump,
        bumpScale: 0.08,
        color: '#79724E',
        roughness: 0.95
      });
      const cropRiceMat = new THREE.MeshStandardMaterial({
        map: this.textures.cropRice || this.textures.outerMeadow,
        bumpMap: this.textures.earthBump,
        bumpScale: 0.05,
        roughness: 0.90
      });
      const cropWheatMat = new THREE.MeshStandardMaterial({
        map: this.textures.cropWheat || this.textures.outerMeadow,
        bumpMap: this.textures.earthBump,
        bumpScale: 0.05,
        roughness: 0.92
      });
      const cropPlowedMat = new THREE.MeshStandardMaterial({
        map: this.textures.cropPlowed || this.textures.gardenSoil,
        bumpMap: this.textures.gardenSoilBump || this.textures.earthBump,
        bumpScale: 0.07,
        roughness: 0.96
      });
      const cropFloodedPaddyMat = new THREE.MeshStandardMaterial({
        map: this.textures.cropRice || this.textures.outerMeadow,
        bumpMap: this.textures.lakeWaterBump || null,
        bumpScale: 0.015,
        color: '#637C58',
        roughness: 0.18,
        metalness: 0.16,
        envMapIntensity: 0.95
      });

      // Helper: build an organic hand-dug irregular curved-contour field hugging the terrain per vertex!
      const addOrganicField = (pts2d, mat, seed) => {
        const curve2d = new THREE.SplineCurve(pts2d.map(([x, z]) => new THREE.Vector2(x, z)));
        const sampled = curve2d.getPoints(36);
        const shape = new THREE.Shape();
        shape.moveTo(sampled[0].x, -sampled[0].y);
        for (let i = 1; i < sampled.length; i++) shape.lineTo(sampled[i].x, -sampled[i].y);
        shape.closePath();

        // Terrain-hugging crop surface: lift every vertex cleanly above getY(wx, wz) so fields NEVER sink partially underground!
        const sGeo = new THREE.ShapeGeometry(shape, 1);
        const sp = sGeo.attributes.position;
        const uv = sGeo.attributes.uv;
        sGeo.rotateX(-Math.PI / 2);
        for (let i = 0; i < sp.count; i++) {
          const wx = sp.getX(i);
          const wz = sp.getZ(i);
          sp.setY(i, getY(wx, wz) + 0.055);
          uv.setXY(i, (wx + seed * 3.1) * 0.14, (wz + seed * 2.3) * 0.14);
        }
        sGeo.computeVertexNormals();
        const surf = new THREE.Mesh(sGeo, mat);
        surf.receiveShadow = true;
        this.scene.add(surf);

        // Soft organic undulating muddy-grassy earthen bund (圆润凹凸田埂) hugging terrain along every point!
        const pts3d = sampled.map((p, idx) => new THREE.Vector3(
          p.x,
          getY(p.x, p.y) + 0.08 + Math.sin(idx * 0.7 + seed) * 0.03,
          p.y
        ));
        const closedCurve = new THREE.CatmullRomCurve3(pts3d, true);
        const bundGeo = new THREE.TubeGeometry(closedCurve, 42, 0.36, 6, true);
        const bp = bundGeo.attributes.position;
        for (let i = 0; i < bp.count; i++) {
          const bx = bp.getX(i);
          const bz = bp.getZ(i);
          const gy = getY(bx, bz) + 0.06;
          bp.setY(i, gy + (bp.getY(i) - gy) * 0.42);
        }
        bundGeo.computeVertexNormals();
        const bundMesh = new THREE.Mesh(bundGeo, bundMat);
        bundMesh.receiveShadow = true;
        bundMesh.castShadow = true;
        this.scene.add(bundMesh);

        // Scatter 2–3 natural Poly Haven grass/weed clumps along bunds — strictly NEVER near the front country road!
        for (let k = 0; k < 3; k++) {
          const bpPt = sampled[(Math.floor((k + 0.3) * sampled.length / 3) + seed * 3) % sampled.length];
          if (isOnFrontRoad(bpPt.x, bpPt.y, 4.8)) continue;
          if (!isDryLand(bpPt.x, bpPt.y)) continue;
          const gSlot = new THREE.Group();
          gSlot.position.set(bpPt.x, getY(bpPt.x, bpPt.y) + 0.06, bpPt.y);
          this.scene.add(gSlot);
          this.registerSwapSlot((k + seed) % 2 === 0 ? 'grass_clump' : 'weed_clump', gSlot, null, { rotY: seed + k * 1.9, scale: 1.08 });
        }
      };

      // Organic irregular terraced field contours (Left/East side + Both sides of Front South country lane, strictly outside 34m courtyard!)
      const organicFields = [
        // --- LEFT OF COURTYARD (院子左侧 / 东侧连片自然曲边梯田, X >= 19.6) ---
        { pts: [[19.8,-14.5],[30.0,-15.8],[31.4,-4.2],[29.0,3.2],[20.4,2.4],[19.5,-6.0]], mat: cropFloodedPaddyMat },
        { pts: [[20.2,3.8],[29.6,4.6],[31.5,13.5],[29.0,19.8],[20.4,18.4],[19.6,10.2]], mat: cropRiceMat },
        { pts: [[32.0,-15.2],[43.5,-13.5],[45.2,-2.5],[42.5,4.0],[32.4,3.0],[31.0,-5.5]], mat: cropWheatMat },
        { pts: [[32.2,4.8],[43.8,5.6],[46.0,15.5],[42.2,21.2],[31.8,19.4],[31.0,11.5]], mat: cropPlowedMat },
        { pts: [[45.5,-11.5],[53.2,-9.8],[54.0,2.0],[52.0,7.5],[45.8,5.8],[44.5,-2.0]], mat: cropRiceMat },
        { pts: [[45.8,8.5],[53.8,9.8],[54.2,21.8],[51.5,26.5],[44.2,23.5],[44.8,15.2]], mat: cropFloodedPaddyMat },

        // --- FRONT-LEFT OF COUNTRY LANE (门前小路左侧不规则田块, Z >= 22.8 & X >= 6.8!) ---
        { pts: [[7.2,22.8],[17.0,23.4],[19.2,31.2],[16.5,35.8],[7.8,34.5],[6.8,28.2]], mat: cropRiceMat },
        { pts: [[20.0,23.2],[30.5,24.5],[32.8,33.0],[29.2,37.8],[19.6,36.0],[18.6,29.5]], mat: cropWheatMat },
        { pts: [[7.8,36.5],[18.5,37.6],[20.2,46.5],[16.8,50.2],[7.2,48.0],[6.5,41.8]], mat: cropFloodedPaddyMat },
        { pts: [[20.5,38.8],[33.2,40.2],[34.8,49.5],[30.0,53.8],[19.5,51.2],[18.8,44.5]], mat: cropRiceMat },

        // --- FRONT-RIGHT OF COUNTRY LANE (门前小路右侧田块, Z >= 22.8 & X <= -5.5!) ---
        { pts: [[-18.5,23.2],[-6.2,22.8],[-5.5,30.8],[-7.2,34.5],[-18.0,33.6],[-19.8,28.2]], mat: cropWheatMat },
        { pts: [[-20.0,35.8],[-6.4,35.5],[-5.8,44.2],[-8.2,47.8],[-20.2,46.5],[-21.5,40.6]], mat: cropRiceMat },
        { pts: [[-22.0,48.5],[-6.6,48.8],[-6.0,54.8],[-9.2,56.5],[-22.5,55.5],[-24.0,51.2]], mat: cropFloodedPaddyMat },
        { pts: [[-34.0,41.8],[-23.0,43.2],[-22.2,51.5],[-26.2,55.2],[-35.0,53.4],[-36.2,47.2]], mat: cropPlowedMat }
      ];
      for (let fi = 0; fi < organicFields.length; fi++) {
        addOrganicField(organicFields[fi].pts, organicFields[fi].mat, fi + 1);
      }

      // 3. Natural Lakeside Shoreline Dressing: Mossy Boulders, Swaying Reeds (芦苇荡), Ferns & Weathered Wooden Jetty!
      const boulderMat = new THREE.MeshStandardMaterial({
        map: this.textures.stone,
        bumpMap: this.textures.stoneBump,
        bumpScale: 0.05,
        color: '#63655A',
        roughness: 0.90
      });
      const reedMat = new THREE.MeshStandardMaterial({ color: '#4E6B32', roughness: 0.80, side: THREE.DoubleSide });
      const cattailMat = new THREE.MeshStandardMaterial({ color: '#5A3A22', roughness: 0.88 });

      // Trace the exact East shoreline of the distant West mountain lake (center cx = -61.5, cz = 4.0)
      const lakeCx = -61.5, lakeCz = 4.0;
      const shoreAngles = [];
      for (let a = -1.25; a <= 1.25; a += 0.14) shoreAngles.push(a);
      for (let si = 0; si < shoreAngles.length; si++) {
        const ang = shoreAngles[si];
        let lo = 16, hi = 38;
        for (let it = 0; it < 8; it++) {
          const mid = (lo + hi) * 0.5;
          const tx = lakeCx + Math.cos(ang) * mid;
          const tz = lakeCz + Math.sin(ang) * mid;
          if (this.getLakeNormDist(tx, tz) < 1.04) lo = mid; else hi = mid;
        }
        const sx = lakeCx + Math.cos(ang) * lo;
        const sz = lakeCz + Math.sin(ang) * lo;
        if (Math.abs(sz - 4.2) < 2.4) continue;
        const sy = getY(sx, sz);

        // Cluster of 2–3 weathered shoreline rocks half-submerged in the shallow bank
        if (si % 2 === 0) {
          const rockGroup = new THREE.Group();
          rockGroup.position.set(sx, sy, sz);
          for (let r = 0; r < 3; r++) {
            const rad = 0.26 + ((si * 7 + r * 3) % 5) * 0.09;
            const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), boulderMat);
            rk.scale.set(1.35, 0.58 + (r % 2) * 0.18, 1.05);
            rk.position.set((r - 1) * 0.45, rad * 0.25, ((r % 2) - 0.5) * 0.42);
            rk.rotation.set(r * 0.4, si * 1.1 + r, 0.1);
            rk.castShadow = true;
            rk.receiveShadow = true;
            rockGroup.add(rk);
          }
          this.scene.add(rockGroup);
        }

        // Swaying lakeside reeds & cattails (芦苇丛) wading in shallow water!
        if (si % 2 === 1 || si % 3 === 0) {
          const reedGroup = new THREE.Group();
          const rx = sx - Math.cos(ang) * 0.65;
          const rz = sz - Math.sin(ang) * 0.65;
          reedGroup.position.set(rx, -0.42, rz);
          for (let b = 0; b < 9; b++) {
            const rh = 0.85 + ((si * 13 + b * 5) % 7) * 0.12;
            const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.020, rh, 4), reedMat);
            const ox = Math.cos(b * 0.9 + si) * (0.25 + (b % 3) * 0.18);
            const oz = Math.sin(b * 0.9 + si) * (0.25 + (b % 3) * 0.18);
            blade.position.set(ox, rh * 0.5, oz);
            blade.rotation.set(((b % 3) - 1) * 0.14, 0, (((b + si) % 3) - 1) * 0.14);
            reedGroup.add(blade);
            if (b % 3 === 0) {
              const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.18, 5), cattailMat);
              tip.position.set(ox, rh * 0.88, oz);
              reedGroup.add(tip);
            }
          }
          this.scene.add(reedGroup);
        }

        // Poly Haven 3D ferns & grass tufts hugging the damp upper grassy bank!
        if (si % 3 === 0) {
          const fSlot = new THREE.Group();
          const fx = sx + Math.cos(ang) * 0.95;
          const fz = sz + Math.sin(ang) * 0.95;
          fSlot.position.set(fx, getY(fx, fz), fz);
          this.scene.add(fSlot);
          this.registerSwapSlot(si % 6 === 0 ? 'fern_clump' : 'grass_clump', fSlot, null, { rotY: si * 1.3, scale: 1.25 });
        }
      }

      // Compute exact shoreline X at Z = 4.2 so the weathered wooden jetty connects cleanly from dry bank out over water!
      let jLo = 16, jHi = 38;
      for (let it = 0; it < 10; it++) {
        const mid = (jLo + jHi) * 0.5;
        if (this.getLakeNormDist(lakeCx + mid, 4.2) < 1.05) jLo = mid; else jHi = mid;
      }
      const jettyShoreX = lakeCx + jLo;
      const jetty = new THREE.Group();
      jetty.position.set(jettyShoreX + 0.8, -0.18, 4.2);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.09, 1.38), woodMat);
      deck.position.set(-1.8, 0.26, 0);
      jetty.add(deck);
      for (const px of [-0.2, -1.8, -3.5]) {
        for (const pz of [-0.55, 0.55]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.3, 6), woodMat);
          post.position.set(px, -0.25, pz);
          jetty.add(post);
        }
      }
      setShadow(jetty, true, true);
      this.scene.add(jetty);

      // 4. REAL 3D POLY HAVEN PHOTOGRAMMETRY TREES & SHRUBS (山脚、湖畔草坡与远路边真实3D树林，严格避开34m院墙、水湖与大门口小路!)
      const treePlacements = [
        // Foothills of Back Mountains (北面连绵群山山脚, Z <= -22)
        [-22.5, -23.5, 'outer_tree_a', 1.22, 0.5],
        [ -8.5, -22.5, 'outer_tree_b', 1.15, 3.7],
        [  4.8, -23.2, 'outer_tree_a', 1.22, 2.1],
        [ 16.5, -22.0, 'outer_tree_b', 1.12, 0.9],
        [ 28.0, -24.5, 'outer_tree_a', 1.28, 1.8],
        [-34.5, -27.0, 'outer_tree_b', 1.32, 2.6],
        [ -2.0, -32.5, 'outer_tree_b', 1.38, 5.1],
        [ 18.0, -33.0, 'outer_tree_a', 1.32, 1.2],
        [-19.0, -34.0, 'outer_tree_a', 1.30, 3.3],
        // Lakeside Grassy Meadow Trees (西院墙 X=-17 与湖泊之间的宽阔湖畔草坡!)
        [-23.5, -11.5, 'outer_tree_b', 1.06, 1.4],
        [-24.8,  11.8, 'outer_tree_a', 1.10, 2.5],
        [-26.0,  26.5, 'outer_tree_b', 1.12, 0.7],
        [-32.5, -21.0, 'outer_tree_a', 1.18, 3.0],
        // Farther along Countryside Farmland & Distant Mountain Foothills (严格远离34m院墙与大门口小路!)
        [ 19.6,  19.8, 'outer_tree_b', 1.00, 0.4],
        [  9.8,  34.5, 'outer_tree_a', 1.08, 2.8],
        [ -9.2,  33.8, 'outer_tree_b', 1.05, 1.1],
        [-12.0,  62.0, 'outer_tree_a', 1.45, 0.9],
        [ 14.0,  63.0, 'outer_tree_b', 1.45, 3.4]
      ];
      for (const [tx, tz, key, sc, rot] of treePlacements) {
        if (!isDryLand(tx, tz) || isOnFrontRoad(tx, tz, 5.6)) continue;
        if (Math.abs(tx) < 19.2 && Math.abs(tz) < 19.2) continue;
        const slot = new THREE.Group();
        slot.position.set(tx, getY(tx, tz) - 0.08, tz);
        this.scene.add(slot);
        this.registerSwapSlot(key, slot, null, { scale: sc, rotY: rot });
      }

      const shrubPlacements = [
        [18.8, 15.2, 1.0, 0.5], [18.8, -17.8, 0.95, 1.3],
        [ 9.5, -18.8, 1.05, 3.0], [-4.5, -18.8, 0.90, 0.8],
        [-20.2, -6.5, 1.05, 2.4], [-20.8, 3.2, 0.95, 4.1],
        [-21.0, 14.5, 1.10, 1.9], [-22.2, 21.5, 1.05, 1.1]
      ];
      for (const [sx, sz, sc, rot] of shrubPlacements) {
        if (!isDryLand(sx, sz) || isOnFrontRoad(sx, sz, 5.0)) continue;
        if (Math.abs(sx) < 18.2 && Math.abs(sz) < 18.2) continue;
        const slot = new THREE.Group();
        slot.position.set(sx, getY(sx, sz) - 0.05, sz);
        this.scene.add(slot);
        this.registerSwapSlot('outer_shrub', slot, null, { scale: sc, rotY: rot });
      }
    }

    buildCourtyardWalls() {
      const THREE = this.THREE;
      const basePlasterCol = this.textures.plasterWallReal || this.textures.plasterWall;
      const basePlasterBmp = this.textures.plasterWallRealBump || this.textures.plasterBump;
      const baseTileCol = this.textures.roofTilesReal || this.textures.roofTiles;
      const baseTileBmp = this.textures.roofTilesRealBump || this.textures.roofTilesBump;

      const wallMat = new THREE.MeshStandardMaterial({
        map: basePlasterCol,
        bumpMap: basePlasterBmp,
        bumpScale: 0.045,
        roughness: 0.91,
        metalness: 0.02
      });
      const tileMat = new THREE.MeshStandardMaterial({
        map: baseTileCol,
        bumpMap: baseTileBmp,
        bumpScale: 0.06,
        roughness: 0.70,
        side: THREE.DoubleSide
      });
      const plinthMat = new THREE.MeshStandardMaterial({
        map: this.textures.stone,
        bumpMap: this.textures.stoneBump,
        bumpScale: 0.03,
        color: '#80827D',
        roughness: 0.92
      });
      const ridgeMat = new THREE.MeshStandardMaterial({
        color: '#4F555C',
        roughness: 0.74
      });
      const wallH = 2.65;
      const wallT = 0.44;

      this.wallSegments = [];
      const addWallSeg = (x, z, len, rotY, lmKey, innerFaceSign) => {
        const root = new THREE.Group();
        root.position.set(x, 0, z);
        root.rotation.y = rotY || 0;
        const g = new THREE.Group();
        const glbGroup = new THREE.Group();
        root.add(g, glbGroup);

        // Give each wall run its exact physical horizontal repeat (~4.2m per brick-plaster tile) so brick seams stay razor-sharp!
        const repWall = Math.max(1, Math.round(len / 4.2));
        const wallAlbedo = this.textures.makeTiledClone ? this.textures.makeTiledClone(basePlasterCol, repWall, 1) : basePlasterCol;
        const wallBump = this.textures.makeTiledClone ? this.textures.makeTiledClone(basePlasterBmp, repWall, 1) : basePlasterBmp;
        const segWallMat = new THREE.MeshStandardMaterial({
          map: wallAlbedo,
          bumpMap: wallBump,
          bumpScale: 0.048,
          roughness: 0.91,
          metalness: 0.02
        });
        const repTile = Math.max(2, Math.round(len / 2.2));
        const segTileMat = this.textures.makeTiledClone
          ? new THREE.MeshStandardMaterial({
              map: this.textures.makeTiledClone(baseTileCol, repTile, 1),
              bumpMap: this.textures.makeTiledClone(baseTileBmp, repTile, 1),
              bumpScale: 0.06,
              roughness: 0.68,
              side: THREE.DoubleSide
            })
          : tileMat;

        const body = new THREE.Mesh(new THREE.BoxGeometry(len, wallH, wallT), segWallMat);
        body.position.y = wallH / 2;
        g.add(body);

        // Dedicated inner wall face driven by Blender Cycles Ray-Traced GI Lightmap (soft bamboo/persimmon leaf shadows + warm mud bounce!)
        const lmTex = (this.textures.lightmaps && lmKey) ? this.textures.lightmaps[lmKey] : null;
        if (lmTex && innerFaceSign) {
          const innerGeo = new THREE.PlaneGeometry(len, wallH);
          innerGeo.setAttribute('uv2', innerGeo.attributes.uv);
          const pbrW = this.textures.pbr || {};
          const wNorm = (pbrW.wallAgedNorm && this.textures.makeTiledClone)
            ? this.textures.makeTiledClone(pbrW.wallAgedNorm, repWall, 1)
            : (pbrW.wallAgedNorm || null);
          const wRough = (pbrW.wallAgedRough && this.textures.makeTiledClone)
            ? this.textures.makeTiledClone(pbrW.wallAgedRough, repWall, 1)
            : (pbrW.wallAgedRough || null);
          const innerMat = new THREE.MeshStandardMaterial({
            map: wallAlbedo,
            normalMap: wNorm,
            normalScale: wNorm ? new THREE.Vector2(0.88, 0.88) : undefined,
            roughnessMap: wRough,
            bumpMap: wNorm ? null : wallBump,
            bumpScale: 0.055,
            color: '#F5EDE0',
            roughness: 0.92,
            metalness: 0.02,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1
          });
          this.applyCyclesLightmap(innerMat, lmTex, 1.44, 2.32, { mode: 'wallAged' });
          const innerFace = new THREE.Mesh(innerGeo, innerMat);
          innerFace.position.set(0, wallH / 2, innerFaceSign * (wallT * 0.5 + 0.004));
          if (innerFaceSign < 0) innerFace.rotation.y = Math.PI;
          innerFace.castShadow = false;
          innerFace.receiveShadow = false;
          g.add(innerFace);
        }

        // Grounded weathered bluestone plinth footing along wall base (墙脚勒脚青石)
        const footing = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.14, wallT + 0.08), plinthMat);
        footing.position.y = 0.07;
        g.add(footing);

        // Subtle stone cornice trim directly beneath wall roof tiles (檐下砖雕线脚)
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.08, wallT + 0.12), plinthMat);
        cornice.position.y = wallH - 0.02;
        g.add(cornice);

        // Sloped Chinese curved-tile coping on top of wall (青瓦墙头滴水檐)
        for (const s of [-1, 1]) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.14, 0.09, 0.56), segTileMat);
          cap.position.set(0, wallH + 0.11, s * 0.20);
          cap.rotation.x = s * 0.36;
          g.add(cap);
        }
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(len + 0.16, 0.13, 0.16), ridgeMat);
        ridge.position.y = wallH + 0.23;
        g.add(ridge);
        setShadow(g, true, true);
        // Keep baked innerFace free of double real-time shadows
        for (const ch of g.children) {
          if (ch.material && ch.material.lightMap) {
            ch.castShadow = false;
            ch.receiveShadow = false;
          }
        }
        this.scene.add(root);
        this.wallSegments.push({ root, placeholder: g, glbGroup, len });
      };

      // Doubled 34m x 34m Courtyard Perimeter Walls (面积扩大一倍: 34.4m x 34.4m = 1183 m²!)
      // North wall (Z = -17.0, inner face points +Z)
      addWallSeg(0, -17.0, 34.4, 0, 'wallNorth', 1);
      // East wall (X = +17.0, inner face points -X = local -Z)
      addWallSeg(17.0, 0, 34.4, Math.PI / 2, 'wallEast', -1);
      // West wall (X = -17.0, inner face points +X = local +Z)
      addWallSeg(-17.0, 0, 34.4, Math.PI / 2, 'wallWest', 1);
      // South wall split around Courtyard Main Gate (Z = 16.8, inner face points -Z)
      addWallSeg(-9.25, 16.8, 15.6, 0, 'wallSouthR', -1);
      addWallSeg(9.25, 16.8, 15.6, 0, 'wallSouthL', -1);

      // SOUTH COURTYARD MAIN GATE (院子大门 · 内侧严格无福字、无灯笼、无门帘!)
      const gateRoot = new THREE.Group();
      gateRoot.position.set(0, 0, 16.8);
      const gate = new THREE.Group();
      gateRoot.add(gate);
      const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.85 });
      const ironMat = new THREE.MeshStandardMaterial({ color: '#262322', roughness: 0.5, metalness: 0.65 });
      const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stone, roughness: 0.9 });

      // Stone threshold (青石门槛)
      const thresh = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.22, 0.65), stoneMat);
      thresh.position.y = 0.11;
      gate.add(thresh);

      // Left & right brick/wood gate pillars
      for (const sx of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.35, 0.72), wallMat);
        pil.position.set(sx * 1.48, 1.675, 0);
        gate.add(pil);
      }

      // Double weathered timber gate doors (slightly inset)
      for (const sx of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.58, 0.14), woodMat);
        leaf.position.set(sx * 0.63, 1.48, 0);
        gate.add(leaf);
        // INSIDE (North-facing, -Z): Forged iron strap hinges (铁合页) — NO 福字, NO lanterns!
        for (const hy of [0.85, 2.15]) {
          const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.03), ironMat);
          hinge.position.set(sx * 1.0, hy, -0.08);
          gate.add(hinge);
        }
      }

      // INSIDE (North-facing, -Z): Heavy traditional wooden door crossbar (粗木门闩!) + brackets
      const boltBar = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.13, 0.11), woodMat);
      boltBar.position.set(0, 1.38, -0.14);
      gate.add(boltBar);
      for (const sx of [-1, 1]) {
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.18), ironMat);
        brk.position.set(sx * 0.85, 1.38, -0.13);
        gate.add(brk);
      }

      // OUTSIDE decorations (couplets, 福, lanterns, stone lions) live in buildGateOuterDecor() on gateRoot,
      // so they survive the gate_house.glb hot-swap and are re-fitted onto the real GLB surface.
      const goldMat = new THREE.MeshStandardMaterial({ color: '#E8B84E', roughness: 0.4, metalness: 0.4 });

      // Gatehouse curved concave double-slope tiled roof (门楼飞檐青瓦顶)
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.34, 0.84), woodMat);
      lintel.position.set(0, 3.02, 0);
      gate.add(lintel);
      const gSlopeN = this.createCurvedRoofSlope(4.65, 1.55, 0.22, tileMat);
      gSlopeN.position.set(0, 3.55, -0.56);
      gSlopeN.rotation.x = -Math.PI / 2 + 0.44;
      gSlopeN.rotation.y = Math.PI;
      gate.add(gSlopeN);
      const gSlopeS = this.createCurvedRoofSlope(4.65, 1.55, 0.22, tileMat);
      gSlopeS.position.set(0, 3.55, 0.56);
      gSlopeS.rotation.x = -Math.PI / 2 + 0.44;
      gate.add(gSlopeS);
      const gRidge = new THREE.Mesh(new THREE.BoxGeometry(4.78, 0.18, 0.20), tileMat);
      gRidge.position.y = 3.92;
      gate.add(gRidge);
      const ridgeOrnL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.24), goldMat);
      ridgeOrnL.position.set(-2.25, 4.02, 0);
      const ridgeOrnR = ridgeOrnL.clone();
      ridgeOrnR.position.x = 2.25;
      gate.add(ridgeOrnL, ridgeOrnR);

      setShadow(gate, true, true);
      this.scene.add(gateRoot);
      this.registerSwapSlot('gate_house', gateRoot, gate, { rotY: 0 });
      this.gateRootRef = gateRoot;
      this.gatePlaceholder = gate;
      this.buildGateOuterDecor(gateRoot);
    }

    // ===================================================================================
    // GATE OUTER-SIDE DECORATIONS (门外侧：春联 + 横批 + 门上福字 + 檐下红灯笼 + 一对石狮)
    // Strictly on the OUTER (+Z) face. Inner side keeps only the wooden crossbar.
    // ===================================================================================
    buildGateOuterDecor(gateRoot) {
      const THREE = this.THREE;
      const decor = new THREE.Group();
      decor.name = 'gateOuterDecor';
      gateRoot.add(decor);
      this.gateDecor = decor;

      const loadDecorTex = (file) => {
        if (!THREE.TextureLoader || typeof window === 'undefined') return null;
        const t = new THREE.TextureLoader().load('./assets/decor/' + file + '?v=1');
        if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 8;
        return t;
      };
      const paperMat = (file, fallbackColor) => {
        const tex = loadDecorTex(file);
        return new THREE.MeshStandardMaterial({
          map: tex,
          color: tex ? '#FFFFFF' : fallbackColor,
          transparent: false,
          alphaTest: 0.45,
          roughness: 0.82,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        });
      };

      // Modern reading order: 横批 left→right, so 上联 sits on the viewer's LEFT (-X) when facing the gate from outside.
      this.gateDecals = [];
      const addDecal = (w, h, mat, x, y, key) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        m.position.set(x, y, 0.56);
        m.receiveShadow = true;
        m.userData.decal = { w, h, x, y, key };
        decor.add(m);
        this.gateDecals.push(m);
        return m;
      };
      addDecal(0.30, 2.00, paperMat('couplet_up.png', '#B8281E'), -1.34, 1.58, 'coupletUp');
      addDecal(0.30, 2.00, paperMat('couplet_down.png', '#B8281E'), 1.34, 1.58, 'coupletDown');
      addDecal(1.50, 0.33, paperMat('couplet_hengpi.png', '#B8281E'), 0, 2.84, 'hengpi');
      const fuMat = paperMat('fu_diamond.png', '#B8281E');
      addDecal(0.50, 0.50, fuMat, -0.50, 1.66, 'fuL');
      addDecal(0.50, 0.50, fuMat, 0.50, 1.66, 'fuR');

      // A pair of red silk lanterns hanging from the outer eaves (檐下一对大红灯笼)
      this.gateLanterns = [];
      for (const sx of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx * 1.22, 3.30, 0.92);
        const ph = this.createRedLantern3D();
        pivot.add(ph);
        decor.add(pivot);
        pivot.userData.swayPhase = sx > 0 ? 1.7 : 0;
        this.gateLanterns.push(pivot);
        this.registerSwapSlot('red_lantern', pivot, ph, { offset: new THREE.Vector3(0, -0.70, 0) });
      }

      // A pair of guardian stone lions on carved bluestone plinths (门前一对石狮 + 须弥座)
      // Male (paw on ball) on the East side (+X), female mirrored on the West side (-X).
      const plinthMat = new THREE.MeshStandardMaterial({
        map: this.textures.stone,
        bumpMap: this.textures.stoneBump,
        bumpScale: 0.04,
        color: '#9A9890',
        roughness: 0.90
      });
      this.gateLionRoots = [];
      for (const sx of [-1, 1]) {
        const root = new THREE.Group();
        root.position.set(sx * 1.98, 0, 1.42);
        root.rotation.y = -sx * 0.10; // turned slightly toward the path, like real gate lions
        const base = new THREE.Group();
        const tiers = [
          { w: 0.92, d: 0.78, h: 0.12, y: 0.06 },
          { w: 0.80, d: 0.66, h: 0.20, y: 0.22 },
          { w: 0.88, d: 0.74, h: 0.10, y: 0.37 }
        ];
        for (const t of tiers) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), plinthMat);
          b.position.y = t.y;
          base.add(b);
        }
        root.add(base);
        const lionSlot = new THREE.Group();
        lionSlot.position.y = 0.42;
        if (sx < 0) lionSlot.scale.x = -1; // mirrored female/male pair
        const lionPh = this.createStoneLion3D(plinthMat);
        lionSlot.add(lionPh);
        root.add(lionSlot);
        setShadow(root, true, true);
        decor.add(root);
        this.gateLionRoots.push(root);
        this.registerSwapSlot('stone_lion', lionSlot, lionPh, {});
      }

      this.layoutGateOuterDecor();
    }

    // Sculpted traditional Chinese bluestone guardian lion (青石镇宅石狮占位模型，放入 stone_lion.glb 后自动热替换)
    createStoneLion3D(stoneMat) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      // Seated haunches & upright muscular torso
      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), stoneMat);
      haunch.scale.set(1.05, 0.88, 1.25);
      haunch.position.set(0, 0.20, -0.10);
      g.add(haunch);

      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.42, 14), stoneMat);
      chest.position.set(0, 0.42, 0.04);
      chest.rotation.x = 0.22;
      g.add(chest);

      // Carved neck collar & hanging stone bell (项圈铃铛)
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.032, 8, 18), stoneMat);
      collar.rotation.x = Math.PI / 2 + 0.18;
      collar.position.set(0, 0.54, 0.08);
      g.add(collar);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), stoneMat);
      bell.position.set(0, 0.49, 0.25);
      g.add(bell);

      // Proud lion head + snout + brow + ears
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), stoneMat);
      head.scale.set(1.06, 0.96, 1.05);
      head.position.set(0, 0.72, 0.12);
      g.add(head);

      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.11, 0.13), stoneMat);
      snout.position.set(0, 0.67, 0.26);
      g.add(snout);

      for (const ex of [-1, 1]) {
        const brow = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), stoneMat);
        brow.scale.set(1.2, 0.7, 0.9);
        brow.position.set(ex * 0.072, 0.76, 0.27);
        g.add(brow);
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), stoneMat);
        ear.scale.set(0.6, 1.1, 0.8);
        ear.position.set(ex * 0.18, 0.80, 0.09);
        g.add(ear);
      }

      // Traditional curly mane whorls (螺髻卷鬃) around crown & cheeks
      for (let i = 0; i < 11; i++) {
        const a = -Math.PI * 0.78 + (i / 10) * Math.PI * 1.56;
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), stoneMat);
        curl.position.set(Math.sin(a) * 0.20, 0.74 + Math.cos(a) * 0.12, 0.06 - Math.abs(Math.sin(a)) * 0.05);
        g.add(curl);
      }

      // Strong forelegs & paws (left paw resting on carved stone ball 绣球!)
      const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.36, 10), stoneMat);
      legL.position.set(0.13, 0.22, 0.18);
      legL.rotation.x = -0.15;
      const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.42, 10), stoneMat);
      legR.position.set(-0.13, 0.20, 0.15);
      legR.rotation.x = -0.06;
      const pawR = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), stoneMat);
      pawR.scale.set(1.0, 0.55, 1.35);
      pawR.position.set(-0.13, 0.04, 0.20);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), stoneMat);
      ball.position.set(0.14, 0.095, 0.24);
      g.add(legL, legR, pawR, ball);

      // Curled stone tail sweeping up the back
      const tail = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.036, 8, 14, Math.PI * 1.15), stoneMat);
      tail.rotation.y = Math.PI / 2;
      tail.position.set(0, 0.28, -0.26);
      g.add(tail);

      return g;
    }

    // Procedural silk lantern (红纸绸宫灯) – used until red_lantern.glb is supplied.
    createRedLantern3D() {
      const THREE = this.THREE;
      const g = new THREE.Group();
      const silk = new THREE.MeshStandardMaterial({
        color: '#B8080A', emissive: '#6E0204', emissiveIntensity: 0.22, roughness: 0.52, metalness: 0.04, side: THREE.DoubleSide
      });
      const gold = new THREE.MeshStandardMaterial({ color: '#D9A43E', roughness: 0.35, metalness: 0.75 });
      const cordMat = new THREE.MeshStandardMaterial({ color: '#6E0608', roughness: 0.8 });
      const R = 0.25, H = 0.40, ribs = 14;
      // Ribbed oblate body: lathe profile + radial rib bulge
      const prof = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const y = (t - 0.5) * H;
        const r = Math.max(0.085, R * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.5) * 2, 2))));
        prof.push(new THREE.Vector2(r, y));
      }
      const bodyGeo = new THREE.LatheGeometry(prof, ribs * 4);
      const bp = bodyGeo.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i), z = bp.getZ(i);
        const a = Math.atan2(z, x);
        const k = 1 + 0.035 * Math.abs(Math.cos(a * ribs * 0.5));
        bp.setX(i, x * k);
        bp.setZ(i, z * k);
      }
      bodyGeo.computeVertexNormals();
      const body = new THREE.Mesh(bodyGeo, silk);
      body.position.y = -0.48;
      g.add(body);
      // Thin gold rib lines
      for (let i = 0; i < ribs; i++) {
        const a = (i / ribs) * Math.PI * 2;
        const ribGeo = new THREE.TorusGeometry(R * 0.995, 0.004, 3, 24, Math.PI);
        const rib = new THREE.Mesh(ribGeo, gold);
        rib.scale.set(1, H / (2 * R), 1);
        rib.rotation.set(0, a, Math.PI / 2);
        rib.position.y = -0.48;
        g.add(rib);
      }
      // Gold caps
      const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 0.06, 20), gold);
      capT.position.y = -0.48 + H / 2 + 0.02;
      const capB = capT.clone();
      capB.position.y = -0.48 - H / 2 - 0.02;
      g.add(capT, capB);
      // Hanging cord + hook
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 6), cordMat);
      cord.position.y = -0.13;
      g.add(cord);
      // Tassel (流苏)
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), gold);
      knot.position.y = capB.position.y - 0.05;
      g.add(knot);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.003, 0.20, 3), i % 3 === 0 ? gold : silk);
        strand.position.set(Math.cos(a) * 0.022, knot.position.y - 0.12, Math.sin(a) * 0.022);
        g.add(strand);
      }
      setShadow(g, true, false);
      return g;
    }

    // Fit couplets / 福 / 横批 flush onto whatever gate surface is present (procedural or gate_house.glb)
    // by ray-casting from outside toward the gate. Prevents floating or buried paper.
    layoutGateOuterDecor() {
      const THREE = this.THREE;
      const root = this.gateRootRef;
      if (!root || !this.gateDecals || !THREE.Raycaster) return;
      root.updateMatrixWorld(true);
      const targets = [];
      for (const ch of root.children) {
        if (ch === this.gateDecor || ch === this.gateEavesGroup) continue;
        if (ch.visible === false) continue;
        targets.push(ch);
      }
      if (!targets.length) return;
      const rc = new THREE.Raycaster();
      const dirW = new THREE.Vector3(0, 0, -1);
      const hitLocalZ = (x, y) => {
        const o = root.localToWorld(new THREE.Vector3(x, y, 3.0));
        rc.set(o, dirW);
        rc.far = 4.5;
        const hits = rc.intersectObjects(targets, true).filter(h => h.object.visible !== false);
        if (!hits.length) return null;
        return root.worldToLocal(hits[0].point.clone()).z;
      };

      // 1) Find the recessed door opening edge at mid height so couplets sit on the frame/pilasters.
      let doorHalf = null;
      const zc = hitLocalZ(0, 1.5);
      if (zc !== null) {
        for (let x = 0.4; x <= 1.9; x += 0.03) {
          const zs = hitLocalZ(x, 1.5);
          const zs2 = hitLocalZ(-x, 1.5);
          if (zs !== null && zs2 !== null && Math.min(zs, zs2) > zc + 0.035) { doorHalf = x; break; }
        }
      }
      const dh = doorHalf !== null ? Math.min(1.35, Math.max(0.75, doorHalf)) : 1.12;

      for (const m of this.gateDecals) {
        const d = m.userData.decal;
        let x = d.x;
        if (d.key === 'coupletUp') x = -(dh + 0.20);
        if (d.key === 'coupletDown') x = dh + 0.20;
        if (d.key === 'fuL') x = -dh * 0.5;
        if (d.key === 'fuR') x = dh * 0.5;
        // Sample centre + 4 corners; use the most outward hit so paper never sinks into geometry.
        let best = null;
        const pts = [[0, 0], [-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]];
        for (const [px, py] of pts) {
          const z = hitLocalZ(x + px * d.w, d.y + py * d.h);
          if (z !== null && (best === null || z > best)) best = z;
        }
        m.position.set(x, d.y, (best !== null ? best : 0.52) + 0.012);
      }

      // Lions & lanterns sit just outside the outermost gate face.
      const zFace = hitLocalZ(dh + 0.25, 1.2);
      const outer = zFace !== null ? zFace : 0.52;
      if (this.gateLionRoots) for (const r of this.gateLionRoots) r.position.z = outer + 0.95;
      if (this.gateLanterns) for (const l of this.gateLanterns) {
        l.position.z = Math.max(outer + 0.32, 0.78);
        l.position.x = Math.sign(l.position.x) * Math.max(0.95, dh + 0.05);
      }
    }

    buildBuildings() {
      const THREE = this.THREE;
      const plasterMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterWall, roughness: 0.88 });
      const tileMat = new THREE.MeshStandardMaterial({ map: this.textures.roofTiles, roughness: 0.72 });
      const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.82 });
      const redPillarMat = new THREE.MeshStandardMaterial({ color: '#7D2C20', roughness: 0.62 });
      const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stone, roughness: 0.88 });
      const winMat = new THREE.MeshStandardMaterial({ map: this.textures.windowWarm, emissive: '#D48A30', emissiveIntensity: 0.22, roughness: 0.45 });

      // =====================================================================
      // 1. NORTH MAIN HOUSE — GRAND & FINELY DETAILED (精雕青瓦两层正房主屋, X:-6.3..+6.3, Z:-13.6..-6.0)
      // =====================================================================
      const houseRoot = new THREE.Group();
      houseRoot.position.set(0, 0, -9.8);
      const house = new THREE.Group();
      houseRoot.add(house);

      // Multi-tier carved bluestone foundation plinth & front veranda porch (三阶青石须弥台基, Y = 0.62m, walkable!)
      const plinthDarkMat = new THREE.MeshStandardMaterial({ map: this.textures.stone, color: '#6E716D', roughness: 0.90 });
      const plinthBase = new THREE.Mesh(new THREE.BoxGeometry(12.85, 0.16, 7.85), plinthDarkMat);
      plinthBase.position.set(0, 0.08, 0.40);
      houseRoot.add(plinthBase);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.50, 0.46, 7.50), stoneMat);
      plinth.position.set(0, 0.39, 0.40);
      plinth.userData = { walkable: true };
      houseRoot.add(plinth);
      this.walkables.push(plinth);
      const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(12.68, 0.06, 7.68), plinthDarkMat);
      plinthCap.position.set(0, 0.61, 0.40);
      houseRoot.add(plinthCap);

      // Wide 4-Step Stone Entrance Staircase + Sloped Carved Stone Cheek Walls (垂带踏跺, Z = -5.8..-4.3)
      for (let i = 0; i < 4; i++) {
        const sh = 0.62 - (i + 1) * 0.135;
        const step = new THREE.Mesh(new THREE.BoxGeometry(3.2, Math.max(0.10, sh), 0.38), stoneMat);
        step.position.set(0, sh / 2, 4.18 + i * 0.35);
        step.userData = { walkable: true };
        houseRoot.add(step);
        this.walkables.push(step);
      }
      // Left & right carved stone cheek-walls (垂带石) flanking the steps
      for (const sx of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 1.55), plinthDarkMat);
        cheek.position.set(sx * 1.72, 0.24, 4.72);
        cheek.rotation.x = 0.26;
        houseRoot.add(cheek);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.44, 10), plinthDarkMat);
        drum.position.set(sx * 1.72, 0.22, 5.42);
        houseRoot.add(drum);
      }

      // Carved dark-wood veranda railing (美人靠 / 雕花廊栏) & stone column plinths along front porch!
      const railWoodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, color: '#5D321B', roughness: 0.72 });
      const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#D4A244', roughness: 0.40, metalness: 0.55 });
      for (const sx of [-1, 1]) {
        const railLen = 4.25;
        const rx = sx * 3.92;
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.08, 0.11), railWoodMat);
        topRail.position.set(rx, 0.62 + 0.78, 4.02);
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.06, 0.08), railWoodMat);
        midRail.position.set(rx, 0.62 + 0.22, 4.02);
        houseRoot.add(topRail, midRail);
        for (let bi = 0; bi <= 10; bi++) {
          const bx = rx - railLen * 0.5 + (bi / 10) * railLen;
          const post = new THREE.Mesh(new THREE.BoxGeometry(bi === 0 || bi === 10 ? 0.11 : 0.045, bi === 0 || bi === 10 ? 0.86 : 0.56, bi === 0 || bi === 10 ? 0.11 : 0.045), railWoodMat);
          post.position.set(bx, 0.62 + (bi === 0 || bi === 10 ? 0.43 : 0.50), 4.02);
          houseRoot.add(post);
        }
        // Symmetrical carved hexagonal wooden porch lanterns glowing warmly under the front veranda eaves (廊下六角宫灯)
        const lx = sx * 2.15;
        const lantCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), railWoodMat);
        lantCord.position.set(lx, 3.68, 3.55);
        const lantFrame = new THREE.Mesh(
          new THREE.CylinderGeometry(0.20, 0.16, 0.36, 6),
          new THREE.MeshStandardMaterial({ color: '#F5C470', emissive: '#FF9E32', emissiveIntensity: 0.52, roughness: 0.45 })
        );
        lantFrame.position.set(lx, 3.30, 3.55);
        const lantCapT = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.12, 6), railWoodMat);
        lantCapT.position.set(lx, 3.54, 3.55);
        const lantCapB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.06, 6), railWoodMat);
        lantCapB.position.set(lx, 3.09, 3.55);
        houseRoot.add(lantCord, lantFrame, lantCapT, lantCapB);
      }
      // Carved Wooden Lintel Plaque Frame above Main House Front Door (堂号匾额框)
      const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.68, 0.09), railWoodMat);
      plaqueFrame.position.set(0, 3.72, 3.62);
      const plaqueInner = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.52, 0.10), new THREE.MeshStandardMaterial({ color: '#1E1916', roughness: 0.50 }));
      plaqueInner.position.set(0, 3.72, 3.63);
      const plaqueTrim = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.58, 0.095), goldTrimMat);
      plaqueTrim.position.set(0, 3.72, 3.625);
      houseRoot.add(plaqueFrame, plaqueTrim, plaqueInner);

      // Main 3-bay house body (Z local: -2.4..+2.0 -> world Z: -8.4..-4.0)
      const hBody = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.25, 4.4), plasterMat);
      hBody.position.set(0, 0.55 + 1.625, -0.2);
      house.add(hBody);

      // Front Veranda Pillars (廊柱) & wooden eaves beam
      for (const px of [-4.2, -1.6, 1.6, 4.2]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.15, 10), redPillarMat);
        col.position.set(px, 0.55 + 1.575, 3.1);
        house.add(col);
      }
      const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.24, 0.24), woodMat);
      frontBeam.position.set(0, 3.62, 3.1);
      house.add(frontBeam);

      // Carved Wooden Main Front Door + Side Lattice Windows + Rear Windows (so walking around the back looks rich!)
      const mainDoor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.35, 0.14), woodMat);
      mainDoor.position.set(0, 0.55 + 1.18, 2.02);
      house.add(mainDoor);

      for (const wx of [-2.9, 2.9]) {
        const fw = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.28, 0.10), winMat);
        fw.position.set(wx, 0.55 + 1.65, 2.02);
        house.add(fw);
        // Back windows visible when player circles around behind the house!
        const bw = fw.clone();
        bw.position.z = -2.42;
        house.add(bw);
      }

      // Grand Chinese Curved Double-Slope Tiled Roof covering house + front veranda
      const roofLen = 10.6;
      const roofDepth = 3.85;
      const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(roofLen, 0.18, roofDepth + 0.5), tileMat);
      frontSlope.position.set(0, 4.42, 1.85);
      frontSlope.rotation.x = 0.44;
      house.add(frontSlope);

      const backSlope = new THREE.Mesh(new THREE.BoxGeometry(roofLen, 0.18, roofDepth), tileMat);
      backSlope.position.set(0, 4.52, -1.55);
      backSlope.rotation.x = -0.44;
      house.add(backSlope);

      const hRidge = new THREE.Mesh(new THREE.BoxGeometry(roofLen + 0.35, 0.24, 0.28), tileMat);
      hRidge.position.set(0, 5.32, 0.05);
      house.add(hRidge);

      // Warm hanging porch lantern under main house front eaves (inside porch, authentic!)
      const porchLant = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#E89C42', emissive: '#FFB347', emissiveIntensity: 0.45 })
      );
      porchLant.position.set(0, 3.25, 2.75);
      house.add(porchLant);

      setShadow(houseRoot, true, true);
      this.scene.add(houseRoot);
      this.registerSwapSlot('main_house', houseRoot, house, { offset: new THREE.Vector3(0, 0.60, -0.15) });

      // =====================================================================
      // 2. EAST WING: SPACIOUS 1-STORY CHINESE KITCHEN (精雕大面积一层中式灶房, X=+11.8, Z=-8.8) + CHIMNEY SMOKE
      // =====================================================================
      const kitchenRoot = new THREE.Group();
      kitchenRoot.position.set(11.8, 0, -8.8);
      const kitchen = new THREE.Group();
      kitchenRoot.add(kitchen);
      const kBase = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.36, 6.8), stoneMat);
      kBase.position.y = 0.18;
      kitchen.add(kBase);
      const kBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.85, 6.4), plasterMat);
      kBody.position.y = 0.36 + 1.425;
      kitchen.add(kBody);
      const kDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.15, 1.35), woodMat);
      kDoor.position.set(-2.22, 0.36 + 1.08, 0);
      kitchen.add(kDoor);
      for (const kz of [-2.0, 2.0]) {
        const kWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 1.25), winMat);
        kWin.position.set(-2.22, 0.36 + 1.55, kz);
        kitchen.add(kWin);
      }
      for (const sx of [-1, 1]) {
        const ks = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.16, 7.6), tileMat);
        ks.position.set(sx * 1.15, 3.68, 0);
        ks.rotation.z = -sx * 0.42;
        kitchen.add(ks);
      }
      const kRidge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 7.8), tileMat);
      kRidge.position.y = 4.28;
      kitchen.add(kRidge);

      // Brick kitchen chimney (CC0 real 3D brick_chimney.glb) tucked cleanly behind the spacious 1-story kitchen!
      const chimRoot = new THREE.Group();
      chimRoot.position.set(14.3, 0, -11.5);
      this.scene.add(chimRoot);
      this.registerSwapSlot('brick_chimney', chimRoot, null, { rotY: Math.PI / 2, scale: 0.85 });

      const smokeMat = new THREE.MeshBasicMaterial({ color: '#F7F5EE', transparent: true, opacity: 0.36, depthWrite: false });
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), smokeMat.clone());
        sp.userData = { phase: i / 6, baseX: 14.3, baseY: 3.75, baseZ: -11.5 };
        this.scene.add(sp);
        this.smokePuffs.push(sp);
      }

      setShadow(kitchen, true, true);
      this.scene.add(kitchenRoot);
      this.registerSwapSlot('kitchen', kitchenRoot, kitchen, { rotY: -Math.PI / 2 });

      // (In-yard East-wing shop/warehouse removed per user request; top-right HUD Shop button is the sole entry)

      // 3b. DEDICATED RURAL FIREWOOD SHED WITH STACKED LOGS (独立木质满垛柴火棚 firewood_shed.glb, X=+13.4, Z=+5.4!)
      const fwRoot = new THREE.Group();
      fwRoot.position.set(13.4, 0, 5.4);
      this.scene.add(fwRoot);
      this.registerSwapSlot('firewood_shed', fwRoot, null, { rotY: -Math.PI / 2 });
    }

    buildPondAndPavilion() {
      const THREE = this.THREE;
      const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stone, roughness: 0.88 });
      const rockMat = new THREE.MeshStandardMaterial({ color: '#6B6A63', roughness: 0.92 });
      const tileMat = new THREE.MeshStandardMaterial({ map: this.textures.roofTiles, roughness: 0.72 });
      const redMat = new THREE.MeshStandardMaterial({ color: '#872D20', roughness: 0.62 });
      const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.82 });

      // =====================================================================
      // 1. ANCIENT-STYLE KOI & MANDARIN DUCK POND (古风山泉锦鲤鸳鸯鱼池)
      // =====================================================================
      const pondGroup = new THREE.Group();
      pondGroup.position.set(this.pondCenter.x, 0, this.pondCenter.z);
      pondGroup.userData = { entityType: 'pond' };

      // Recessed dark pond basin
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(2.75, 2.35, 0.45, 26),
        new THREE.MeshStandardMaterial({ color: '#274344', roughness: 0.9 })
      );
      basin.scale.set(0.95, 1, 1.32);
      basin.position.y = -0.22;
      pondGroup.add(basin);

      // Shimmering translucent jade-turquoise crystal mountain-spring pond water
      this.pondWaterMat = new THREE.MeshStandardMaterial({
        color: '#46938E',
        roughness: 0.12,
        metalness: 0.16,
        transparent: true,
        opacity: 0.64
      });
      const waterMesh = new THREE.Mesh(new THREE.CircleGeometry(2.68, 28), this.pondWaterMat);
      waterMesh.rotation.x = -Math.PI / 2;
      waterMesh.scale.set(0.95, 1.32, 1);
      waterMesh.position.y = 0.03;
      waterMesh.userData = { entityType: 'pond' };
      pondGroup.add(waterMesh);
      this.interactables.push(waterMesh);

      // Stacked Taihu / mountain shoreline rocks around the pond (假山叠石驳岸)
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const rx = Math.cos(ang) * 2.62;
        const rz = Math.sin(ang) * 3.55;
        const rSize = 0.36 + (i % 4) * 0.12;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rSize, 0), rockMat);
        rock.scale.set(1.2, 0.72, 1.0);
        rock.position.set(rx, 0.16, rz);
        rock.rotation.set(i * 0.5, i * 0.9, 0);
        pondGroup.add(rock);
      }

      // Mountain-spring rockery waterfall pile on West edge of pond (假山引水石)
      const rockeryRoot = new THREE.Group();
      rockeryRoot.position.set(-2.3, 0, -0.8);
      const rockeryPh = new THREE.Group();
      rockeryRoot.add(rockeryPh);
      for (let i = 0; i < 5; i++) {
        const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 - i * 0.07, 0), rockMat);
        rk.position.set((i % 2) * 0.3, 0.42 + i * 0.32, (i % 3 - 1) * 0.35);
        rockeryPh.add(rk);
      }
      pondGroup.add(rockeryRoot);
      this.registerSwapSlot('pond_rock', rockeryRoot, rockeryPh, { scale: 1.55 });

      // Floating Veined Lotus Pads & Multi-Petal Pink Lotus Blossoms (荷叶荷花)
      const leafMat = new THREE.MeshStandardMaterial({
        map: this.textures.lotusLeaf,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.72
      });
      const flowerMat = new THREE.MeshStandardMaterial({ color: '#F7A6BA', roughness: 0.45, emissive: '#5E2030', emissiveIntensity: 0.12 });
      const centerMat = new THREE.MeshStandardMaterial({ color: '#F5C948', roughness: 0.5 });
      const lotusPos = [[-0.9, -1.2, 0.72], [-1.35, -0.45, 0.56], [0.85, 1.35, 0.68], [1.25, 0.85, 0.52], [-0.45, 2.05, 0.60], [0.6, -1.65, 0.58]];
      for (let i = 0; i < lotusPos.length; i++) {
        const [lx, lz, ls] = lotusPos[i];
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(ls, ls), leafMat);
        pad.rotation.x = -Math.PI / 2;
        pad.rotation.z = i * 1.1;
        pad.position.set(lx, 0.045, lz);
        pondGroup.add(pad);
        if (i % 2 === 0) {
          const bloom = new THREE.Group();
          bloom.position.set(lx, 0.07, lz);
          for (let p = 0; p < 6; p++) {
            const pa = (p / 6) * Math.PI * 2;
            const petal = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 5), flowerMat);
            petal.position.set(Math.cos(pa) * 0.055, 0.05, Math.sin(pa) * 0.055);
            petal.rotation.z = -Math.cos(pa) * 0.55;
            petal.rotation.x = Math.sin(pa) * 0.55;
            bloom.add(petal);
          }
          bloom.add(new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), centerMat));
          pondGroup.add(bloom);
        }
      }

      setShadow(pondGroup, true, true);
      this.scene.add(pondGroup);

      // BAMBOO MOUNTAIN-SPRING AQUEDUCT (从西墙外山上引入山泉水的竹筒流泉!)
      const bambooMat = new THREE.MeshStandardMaterial({ color: '#6E8F48', roughness: 0.7 });
      const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 4.6, 10), bambooMat);
      chute.rotation.z = Math.PI / 2 - 0.18;
      chute.position.set(-10.4, 2.25, 1.2);
      this.scene.add(chute);
      // Bamboo support fork legs
      for (const sx of [-9.4, -10.8]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.2, 7), bambooMat);
        leg.position.set(sx, 1.1, 1.2);
        this.scene.add(leg);
      }

      // Sparkling falling spring water stream droplets (动态山泉水流!)
      const dropMat = new THREE.MeshBasicMaterial({ color: '#DDF6FA', transparent: true, opacity: 0.85 });
      for (let i = 0; i < 14; i++) {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), dropMat);
        drop.userData = { t: i / 14 };
        this.scene.add(drop);
        this.springDrops.push(drop);
      }

      // 8 Swimming Koi Fish (红白/黄金/大正锦鲤, vividly visible through clear mountain spring water!)
      for (let i = 0; i < 8; i++) {
        const koi = Models3D.createKoi3D(THREE, i, this.modelLoader);
        if (!koi.userData.isGLB) koi.scale.set(1.38, 1.38, 1.38);
        const ang = (i / 8) * Math.PI * 2;
        const rad = 0.65 + (i % 3) * 0.55;
        koi.position.set(this.pondCenter.x + Math.cos(ang) * rad, 0.005, this.pondCenter.z + Math.sin(ang) * rad * 1.2);
        koi.userData.orbitAng = ang;
        koi.userData.orbitRad = rad;
        koi.userData.speed = 0.28 + (i % 3) * 0.11;
        this.scene.add(koi);
        this.koiList.push(koi);
      }

      // 2 Swimming Mandarin Ducks (成对戏水鸳鸯: 雄雌各一)
      for (let i = 0; i < 2; i++) {
        const duck = Models3D.createMandarinDuck3D(THREE, i === 0, this.modelLoader);
        duck.position.set(this.pondCenter.x + (i === 0 ? 0.5 : -0.3), 0.02, this.pondCenter.z + (i === 0 ? -0.4 : 0.3));
        duck.userData.ang = i * 2.4;
        duck.userData.rad = 1.0 + i * 0.35;
        this.scene.add(duck);
        this.duckList.push(duck);
      }

      // =====================================================================
      // 2. COVERED CORRIDOR (青瓦游廊，连正房西侧与凉亭，带美人靠，玩家可入内行走!)
      // =====================================================================
      const buildCorridorSeg = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const ang = Math.atan2(x2 - x1, z2 - z1);
        const cg = new THREE.Group();
        cg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
        cg.rotation.y = ang;

        const floor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, len + 0.3), stoneMat);
        floor.position.y = 0.14;
        floor.userData = { walkable: true };
        cg.add(floor);
        this.walkables.push(floor);

        const cUpper = new THREE.Group();
        cg.add(cUpper);

        // Pillars & wooden railings (美人靠)
        const steps = Math.max(2, Math.round(len / 2.2));
        for (let i = 0; i <= steps; i++) {
          const pz = -len / 2 + (i / steps) * len;
          for (const sx of [-0.76, 0.76]) {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 2.55, 8), redMat);
            p.position.set(sx, 0.28 + 1.275, pz);
            cUpper.add(p);
          }
        }
        // Wooden bench rail on pond side
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.10, len), woodMat);
        bench.position.set(0.70, 0.72, 0);
        cUpper.add(bench);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), redMat);
        rail.position.set(0.76, 1.08, 0);
        cUpper.add(rail);

        // Curved tiled corridor roof
        for (const sx of [-1, 1]) {
          const rs = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.10, len + 0.4), tileMat);
          rs.position.set(sx * 0.56, 3.05, 0);
          rs.rotation.z = -sx * 0.38;
          cUpper.add(rs);
        }
        const cr = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, len + 0.5), tileMat);
        cr.position.y = 3.34;
        cUpper.add(cr);

        setShadow(cg, true, true);
        this.scene.add(cg);

        const bays = Math.max(1, Math.round(len / 4.2));
        for (let b = 0; b < bays; b++) {
          const bz = -len / 2 + ((b + 0.5) / bays) * len;
          const bayAnchor = new THREE.Group();
          bayAnchor.position.set(0, 0.28, bz);
          cg.add(bayAnchor);
          this.registerSwapSlot('corridor_module', bayAnchor, b === 0 ? cUpper : null);
        }
      };

      // West-going corridor from Main House west side (-4.5, -5.0) to (-9.6, -5.0)
      buildCorridorSeg(-4.4, -5.0, -9.6, -5.0);
      // South-going lakeside corridor (-9.6, -5.0) down to Waterside Pavilion (-9.6, +3.4)
      buildCorridorSeg(-9.6, -5.0, -9.6, 3.4);

      // =====================================================================
      // 3. HEXAGONAL WATERSIDE PAVILION (临水六角观雨凉亭, X=-9.3, Z=+4.4)
      // =====================================================================
      const pavRoot = new THREE.Group();
      pavRoot.position.set(-9.3, 0, 4.4);
      const pFloor = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.28, 0.32, 6), stoneMat);
      pFloor.position.y = 0.16;
      pFloor.userData = { walkable: true };
      pavRoot.add(pFloor);
      this.walkables.push(pFloor);

      const pav = new THREE.Group();
      pavRoot.add(pav);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 1.82;
        const pz = Math.sin(a) * 1.82;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 2.75, 8), redMat);
        col.position.set(px, 0.32 + 1.375, pz);
        pav.add(col);
        // Wooden railings between pillars (leaving North entry from corridor open!)
        if (i !== 4) {
          const na = ((i + 1) / 6) * Math.PI * 2;
          const mx = (px + Math.cos(na) * 1.82) / 2;
          const mz = (pz + Math.sin(na) * 1.82) / 2;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.09, 0.14), woodMat);
          bar.position.set(mx, 0.85, mz);
          bar.rotation.y = -a - Math.PI / 6;
          pav.add(bar);
        }
      }
      // Hexagonal upturned pavilion tiled roof + golden finial (六角攒尖青瓦顶 + 宝顶)
      const pRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 1.55, 6), tileMat);
      pRoof.position.y = 3.78;
      pav.add(pRoof);
      const finial = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#E6B84C', roughness: 0.3, metalness: 0.65 })
      );
      finial.position.y = 4.62;
      pav.add(finial);

      setShadow(pavRoot, true, true);
      this.scene.add(pavRoot);
      this.registerSwapSlot('pavilion', pavRoot, pav, { offset: new THREE.Vector3(0, 0.28, 0) });
    }

    buildFlora() {
      const THREE = this.THREE;

      // 1. ORGANIC BOTANICAL 3D MOSO BAMBOO GROVE WITH UNIFIED GPU VERTEX WIND SHADER (全株统一风场，细枝与主干永不分离!)
      // Strictly grounded inside the Southeast corner (X: 6.9..10.6, Z: 7.4..10.4) — >5.5m clear of all building roofs
      // and leaning naturally inward away from wall copings so NO bamboo ever clips a wall or roof!
      const windU = (this.modelLoader && this.modelLoader.windUniforms)
        ? this.modelLoader.windUniforms
        : { uWindTime: { value: 0 }, uWindStrength: { value: 0.85 } };
      this.bambooWindUniforms = windU;

      // Apply ONE mathematically identical world-space bending field to culms, node rings & photographic leaf fronds
      // so attachment joints move in 100% lockstep and NEVER detach!
      const attachUnifiedBambooWind = (mat, isLeaf) => {
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uWindTime = windU.uWindTime;
          shader.uniforms.uWindStrength = windU.uWindStrength;
          shader.vertexShader = 'uniform float uWindTime;\nuniform float uWindStrength;\n' + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            [
              '#include <begin_vertex>',
              'vec4 bWorldPos = modelMatrix * vec4(transformed, 1.0);',
              'float bH = clamp(bWorldPos.y / 5.6, 0.0, 1.0);',
              'float bBend = bH * bH;',
              'float bPh = bWorldPos.x * 0.42 + bWorldPos.z * 0.42;',
              'vec3 bWindWorld = vec3(',
              '  sin(uWindTime * 1.38 + bPh) * 0.14 * uWindStrength * bBend,',
              '  0.0,',
              '  cos(uWindTime * 1.12 + bPh * 1.25) * 0.10 * uWindStrength * bBend',
              ');',
              isLeaf
                ? 'float bTip = clamp(uv.x, 0.0, 1.0); bWindWorld.y += sin(uWindTime * 3.1 + bWorldPos.x * 2.2 + bWorldPos.z * 2.0) * 0.022 * uWindStrength * bTip;'
                : '',
              '// Convert world displacement cleanly into local mesh space so rotated fronds & culms displace identically!',
              'mat3 bInvRot = mat3(modelMatrix);',
              'transformed += vec3(dot(bWindWorld, bInvRot[0]), dot(bWindWorld, bInvRot[1]), dot(bWindWorld, bInvRot[2])) / max(0.0001, dot(bInvRot[0], bInvRot[0]));'
            ].join('\n')
          );
        };
        mat.customProgramCacheKey = () => (isLeaf ? 'bamboo_wind_leaf_v2' : 'bamboo_wind_culm_v2');
        return mat;
      };

      const bStalkMats = [
        attachUnifiedBambooWind(new THREE.MeshStandardMaterial({ map: this.textures.bambooCulm || null, color: '#7D9146', roughness: 0.56, metalness: 0.02 }), false),
        attachUnifiedBambooWind(new THREE.MeshStandardMaterial({ map: this.textures.bambooCulm || null, color: '#5E8039', roughness: 0.54, metalness: 0.02 }), false),
        attachUnifiedBambooWind(new THREE.MeshStandardMaterial({ map: this.textures.bambooCulm || null, color: '#4B6E2F', roughness: 0.60, metalness: 0.02 }), false)
      ];
      const bNodeMat = attachUnifiedBambooWind(new THREE.MeshStandardMaterial({ color: '#485A29', roughness: 0.72 }), false);
      const bLeafMat = attachUnifiedBambooWind(new THREE.MeshStandardMaterial({
        map: this.textures.bambooLeaves,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.72
      }), true);
      this.bambooLeafMat = bLeafMat;

      // Helper: build a true 3D gently arched drooping frond whose stem starts cleanly embedded (-0.025m) inside the culm!
      const createCurvedFrondGeo = (len, wid) => {
        const geo = new THREE.PlaneGeometry(len, wid, 5, 4);
        const p = geo.attributes.position;
        for (let vi = 0; vi < p.count; vi++) {
          const lx = p.getX(vi) + len * 0.5 - 0.025; // Embed 2.5cm inside culm node so stem NEVER has a gap!
          const ly = p.getY(vi);
          const u = clamp((lx + 0.025) / len, 0, 1);
          const v = ly / (wid * 0.5);
          const droopY = Math.sin(u * Math.PI * 0.68) * 0.12 - u * u * 0.28;
          const cupZ = -Math.abs(v) * 0.09 * (0.3 + u * 0.7) + Math.sin(u * Math.PI) * 0.05 * v;
          p.setXYZ(vi, lx, ly * 0.90 + droopY, cupZ);
        }
        geo.computeVertexNormals();
        return geo;
      };
      const frondGeoLarge = createCurvedFrondGeo(1.52, 1.38);
      const frondGeoSmall = createCurvedFrondGeo(1.12, 1.02);

      // 4 organic root clumps in Southeast corner (clustered growth, varied ages/heights/thicknesses & strong natural arching curves!)
      // [x, z, height, leanX, leanZ, baseRadius, matIdx, baseTiltX, baseTiltZ, leafStartFrac]
      const bambooCulms = [
        // Clump 1: Deep Southeast Corner (6 radiating culms around X=10.1, Z=9.9)
        [10.25, 10.15, 6.4, -1.65, -1.35, 0.056, 0, -0.10, -0.08, 0.48],
        [ 9.95, 10.28, 5.5, -1.20, -1.55, 0.048, 1, -0.06, -0.14, 0.44],
        [10.48,  9.78, 6.0, -1.85, -0.80, 0.052, 2, -0.15, -0.04, 0.50],
        [ 9.75,  9.85, 4.3, -0.95, -0.90, 0.036, 1, -0.12, -0.10, 0.38],
        [10.12,  9.58, 3.4, -0.75, -0.55, 0.026, 2, -0.16, -0.08, 0.34],
        [10.52, 10.22, 4.9, -1.35, -1.25, 0.042, 0, -0.08, -0.12, 0.45],

        // Clump 2: Mid South Wall Cluster (5 organically splayed culms around X=8.2, Z=10.2)
        [ 8.35, 10.22, 5.8, -0.85, -1.65, 0.050, 0, -0.05, -0.16, 0.46],
        [ 8.05, 10.35, 4.7,  0.45, -1.35, 0.040, 1,  0.10, -0.12, 0.40],
        [ 8.58,  9.95, 3.8, -0.55, -0.95, 0.030, 2, -0.08, -0.14, 0.36],
        [ 7.85, 10.05, 5.2, -1.15, -1.25, 0.044, 1, -0.12, -0.10, 0.44],
        [ 8.20,  9.82, 2.9,  0.30, -0.70, 0.022, 2,  0.08, -0.12, 0.34],

        // Clump 3: East Wall Sweeping Arch Cluster (5 tall graceful culms around X=10.2, Z=8.1 — arches inward over yard!)
        [10.35,  8.25, 6.2, -1.95, -0.45, 0.054, 0, -0.16, -0.04, 0.48],
        [10.12,  7.90, 5.3, -1.55, -0.65, 0.045, 1, -0.14, -0.08, 0.42],
        [10.48,  7.65, 4.5, -1.35,  0.25, 0.038, 2, -0.12,  0.06, 0.40],
        [ 9.88,  8.35, 3.6, -1.05, -0.30, 0.028, 1, -0.18, -0.05, 0.35],
        [10.22,  8.62, 5.0, -1.45,  0.35, 0.042, 0, -0.10,  0.08, 0.43],

        // Clump 4: Inner Coop-Corner Tender Cluster (4 slender natural canes around X=7.0, Z=9.6)
        [ 7.12,  9.75, 4.6, -0.95, -1.10, 0.036, 1, -0.10, -0.10, 0.40],
        [ 6.88,  9.92, 3.5, -0.65, -0.85, 0.026, 2, -0.12, -0.12, 0.34],
        [ 7.30,  9.48, 2.7, -0.45, -0.55, 0.020, 1, -0.08, -0.14, 0.32],
        [ 6.95,  9.45, 4.1,  0.35, -0.95, 0.032, 0,  0.08, -0.10, 0.38]
      ];

      const bambooGroveRoot = new THREE.Group();
      // Shift SE bamboo grove cleanly into the doubled 34m courtyard SE corner (X:+11.7..15.6, Z:+12.4..15.5)
      bambooGroveRoot.position.set(4.8, 0, 5.0);
      const bambooPlaceholder = new THREE.Group();
      bambooGroveRoot.add(bambooPlaceholder);

      // Grounding mossy earth mounds & rustic edging stones around each of the 4 bamboo root clumps
      const moundMat = new THREE.MeshStandardMaterial({
        map: this.textures.gardenSoil || this.textures.earth,
        color: '#5D533C',
        roughness: 0.96
      });
      const edgeStoneMat = new THREE.MeshStandardMaterial({
        map: this.textures.stone,
        color: '#7B7C74',
        roughness: 0.92
      });
      const clumpCenters = [
        [10.1, 9.9, 1.05], [8.2, 10.1, 0.92], [10.2, 8.1, 0.95], [7.05, 9.65, 0.78]
      ];
      for (let ci = 0; ci < clumpCenters.length; ci++) {
        const [cx, cz, cr] = clumpCenters[ci];
        const mound = new THREE.Mesh(new THREE.CylinderGeometry(cr * 0.72, cr, 0.14, 12), moundMat);
        mound.position.set(cx, 0.05, cz);
        mound.receiveShadow = true;
        bambooPlaceholder.add(mound);
        // 3 small weathered natural edging stones tucked around front of each root bed
        for (let si = 0; si < 3; si++) {
          const sa = Math.PI * 0.85 + si * 0.75 + ci * 0.4;
          const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 + (si % 2) * 0.05, 0), edgeStoneMat);
          st.scale.set(1.3, 0.58, 1.0);
          st.position.set(cx + Math.cos(sa) * (cr * 0.88), 0.06, cz + Math.sin(sa) * (cr * 0.88));
          st.rotation.set(0.1, si * 1.1, 0.08);
          st.castShadow = true;
          st.receiveShadow = true;
          bambooPlaceholder.add(st);
        }
      }

      for (let i = 0; i < bambooCulms.length; i++) {
        const [bx, bz, bh, leanX, leanZ, rad, matIdx, tiltX, tiltZ, leafStart] = bambooCulms[i];
        const bg = new THREE.Group();
        bg.position.set(bx, 0, bz);

        // Organic CubicBezierCurve3 culm: slightly crooked natural root emergence -> graceful sweeping upper arch!
        const curve = new THREE.CubicBezierCurve3(
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(tiltX, bh * 0.30, tiltZ),
          new THREE.Vector3(leanX * 0.44 + tiltX * 0.4, bh * 0.68, leanZ * 0.44 + tiltZ * 0.4),
          new THREE.Vector3(leanX, bh, leanZ)
        );
        const tubeGeo = new THREE.TubeGeometry(curve, 16, rad, 8, false);
        const pos = tubeGeo.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          const vy = pos.getY(v);
          const t = clamp(vy / bh, 0, 1);
          const center = curve.getPoint(t);
          // Natural smooth bamboo taper from sturdy base (1.08x) to slender flexible whip-tip (0.38x)
          const taper = 1.08 - t * 0.70;
          pos.setXYZ(
            v,
            center.x + (pos.getX(v) - center.x) * taper,
            vy,
            center.z + (pos.getZ(v) - center.z) * taper
          );
        }
        tubeGeo.computeVertexNormals();
        const stalk = new THREE.Mesh(tubeGeo, bStalkMats[matIdx % bStalkMats.length]);
        bg.add(stalk);

        // Sculpted 3D physical bamboo node rings every ~0.50m along the lower & mid culm!
        const nodeCount = Math.floor(bh / 0.52);
        const upVec = new THREE.Vector3(0, 1, 0);
        for (let ni = 1; ni < nodeCount; ni++) {
          const nt = ni / (nodeCount + 0.5);
          if (nt > 0.85) break;
          const nPt = curve.getPoint(nt);
          const nTan = curve.getTangent(nt).normalize();
          const nRad = rad * (1.08 - nt * 0.70) * 1.12;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(nRad, rad * 0.14, 5, 8), bNodeMat);
          ring.position.copy(nPt);
          ring.quaternion.setFromUnitVectors(upVec, nTan);
          ring.rotateX(Math.PI / 2);
          bg.add(ring);
        }

        // Attach photographic curved drooping bamboo branches DIRECTLY to the culm node points!
        // Because culm, node rings & branch fronds share the identical world-space GPU wind shader, they NEVER detach!
        const sprayCount = bh > 5.0 ? 8 : (bh > 3.8 ? 6 : 5);
        for (let l = 0; l < sprayCount; l++) {
          const prog = l / Math.max(1, sprayCount - 1);
          const frac = clamp(leafStart + prog * (0.96 - leafStart), 0.34, 0.97);
          const pt = curve.getPoint(frac);

          // Fan azimuths organically around the culm (favoring sunlit inward yard directions)
          const azim = Math.PI * 0.52 + ((i * 2.13 + l * 2.39) % (Math.PI * 1.38));
          const pitchUp = 0.22 - prog * 0.16 + ((l % 3) - 1) * 0.07;
          const branchScale = (0.62 + Math.sin(prog * Math.PI * 0.85) * 0.50) * (bh > 4.5 ? 1.0 : 0.84);

          const branchNode = new THREE.Group();
          branchNode.position.copy(pt);
          branchNode.rotation.set(0, azim, pitchUp);

          const frond = new THREE.Mesh(l % 3 === 0 ? frondGeoSmall : frondGeoLarge, bLeafMat);
          frond.scale.setScalar(branchScale);
          frond.rotation.x = ((l % 2 === 0 ? 1 : -1) * (0.24 + (i % 3) * 0.09));
          branchNode.add(frond);

          // Paired cross-angled spray emerging from the EXACT same culm node for rich 3D volume!
          if (l % 2 === 0) {
            const frond2 = new THREE.Mesh(frondGeoSmall, bLeafMat);
            frond2.scale.setScalar(branchScale * 0.84);
            frond2.rotation.set(-0.46, 0.42, -0.10);
            branchNode.add(frond2);
          }

          bg.add(branchNode);
        }

        setShadow(bg, true, false);
        bambooPlaceholder.add(bg);
      }
      this.scene.add(bambooGroveRoot);
      const bambooAnchor = new THREE.Group();
      bambooAnchor.position.set(9.7, 0, 9.6);
      bambooAnchor.scale.set(0.72, 1.0, 0.72);
      bambooGroveRoot.add(bambooAnchor);
      this.registerSwapSlot('bamboo_clump', bambooAnchor, bambooPlaceholder, { rotY: 0.35 });

      // 2. SCULPTED GLAZED DARK-BROWN CERAMIC WATER VAT (院门右侧古朴粗陶大水缸, X=-4.4, Z=+13.8)
      const vatRoot = new THREE.Group();
      vatRoot.position.set(-4.4, 0, 13.8);
      const vat = new THREE.Group();
      vatRoot.add(vat);
      const vatMat = new THREE.MeshStandardMaterial({
        color: '#3D2516',
        roughness: 0.44,
        metalness: 0.08,
        envMapIntensity: 0.45
      });
      const vatProfile = [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.42, 0.02),
        new THREE.Vector2(0.56, 0.28),
        new THREE.Vector2(0.61, 0.56),
        new THREE.Vector2(0.57, 0.78),
        new THREE.Vector2(0.62, 0.86),
        new THREE.Vector2(0.56, 0.90),
        new THREE.Vector2(0.50, 0.84)
      ];
      const vatBody = new THREE.Mesh(new THREE.LatheGeometry(vatProfile, 26), vatMat);
      vat.add(vatBody);
      const vatWater = new THREE.Mesh(
        new THREE.CircleGeometry(0.51, 22),
        new THREE.MeshStandardMaterial({ color: '#396E70', roughness: 0.08, metalness: 0.28 })
      );
      vatWater.rotation.x = -Math.PI / 2;
      vatWater.position.y = 0.80;
      vat.add(vatWater);
      const vatLeaf = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.42),
        new THREE.MeshStandardMaterial({ map: this.textures.lotusLeaf, alphaTest: 0.45, side: THREE.DoubleSide })
      );
      vatLeaf.rotation.x = -Math.PI / 2;
      vatLeaf.position.set(0.07, 0.815, -0.04);
      vat.add(vatLeaf);
      setShadow(vat, true, true);
      this.scene.add(vatRoot);
      this.registerSwapSlot('water_vat', vatRoot, vat);

      // 3. LUSH GNARLED OLD PERSIMMON TREE WITH PAINTED FOLIAGE CLUSTERS & 28 PERSIMMONS (老柿子树 · 可点击采摘!)
      const treeRoot = new THREE.Group();
      treeRoot.position.set(-7.8, 0, 13.0);
      treeRoot.userData = { entityType: 'persimmon' };
      const tree = new THREE.Group();
      tree.userData = { entityType: 'persimmon' };
      treeRoot.add(tree);
      const barkMat = new THREE.MeshStandardMaterial({
        map: this.textures.woodDark,
        bumpMap: this.textures.woodBump,
        bumpScale: 0.05,
        color: '#6E523A',
        roughness: 0.94
      });
      const foliageMat = new THREE.MeshStandardMaterial({
        map: this.textures.treeLeaves,
        alphaTest: 0.44,
        side: THREE.DoubleSide,
        roughness: 0.84
      });
      const fruitMat = new THREE.MeshStandardMaterial({ color: '#EE621B', roughness: 0.30, emissive: '#6B2406', emissiveIntensity: 0.16 });
      const calyxMat = new THREE.MeshStandardMaterial({ color: '#335220', roughness: 0.8 });

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.35, 2.75, 10), barkMat);
      trunk.position.y = 1.35;
      trunk.rotation.z = 0.08;
      tree.add(trunk);

      const branches = [
        [-0.65, 2.55, 0.25, 0.58, 0.1],
        [0.72, 2.68, -0.22, -0.52, -0.1],
        [0.12, 2.75, 0.75, 0.28, 0.48],
        [-0.25, 2.65, -0.68, 0.32, -0.50]
      ];
      for (const [bx, by, bz, rz, rx] of branches) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 1.65, 8), barkMat);
        br.position.set(bx, by, bz);
        br.rotation.set(rx, 0, rz);
        tree.add(br);
      }

      // Rich layered crossed leaf-cluster cards casting real dappled shadows onto courtyard & wall!
      const crownCenters = [
        [0, 3.85, 0, 2.3], [-1.35, 3.45, 0.45, 1.9], [1.25, 3.55, -0.35, 1.95],
        [0.25, 3.45, 1.25, 1.85], [-0.45, 4.45, -0.25, 1.85], [-0.5, 3.35, -1.15, 1.75],
        [0.9, 4.15, 0.7, 1.65], [-1.05, 4.1, -0.65, 1.65]
      ];
      for (let i = 0; i < crownCenters.length; i++) {
        const [cx, cy, cz, sz] = crownCenters[i];
        const fg = new THREE.PlaneGeometry(sz, sz);
        for (let k = 0; k < 3; k++) {
          const leafCard = new THREE.Mesh(fg, foliageMat);
          leafCard.position.set(cx, cy, cz);
          leafCard.rotation.set((k === 2 ? 0.55 : 0.12), i * 0.7 + k * 1.05, (k - 1) * 0.2);
          tree.add(leafCard);
        }
      }

      // 28 glossy orange-red persimmons with dark green calyx caps (带柿蒂的橘红柿子!)
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 * 2.35;
        const r = 0.75 + (i % 4) * 0.45;
        const fy = 2.85 + (i % 5) * 0.34;
        const fg = new THREE.Group();
        fg.position.set(Math.cos(a) * r, fy, Math.sin(a) * r);
        const fr = new THREE.Mesh(new THREE.SphereGeometry(0.115, 9, 8), fruitMat);
        fr.scale.set(1.08, 0.88, 1.08);
        fg.add(fr);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.02, 0.025, 4), calyxMat);
        cap.position.y = 0.095;
        fg.add(cap);
        tree.add(fg);
      }
      setShadow(tree, true, true);
      this.scene.add(treeRoot);
      this.interactables.push(treeRoot);
      this.registerSwapSlot('persimmon_tree', treeRoot, tree, { entityType: 'persimmon' });

      // 4. REAL PHOTOGRAMMETRY 3D WALL-EDGE FERNS, WEEDS & GRASS CLUMPS (Poly Haven CC0 实景扫描野草蕨类!)
      const grassCardMat = new THREE.MeshStandardMaterial({
        map: this.textures.wildGrass,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.88
      });
      const grassGeo = new THREE.PlaneGeometry(0.68, 0.42);
      // Mix real Poly Haven CC0 fern_clump, grass_clump & weed_clump organically along walls, bamboo roots & water vat!
      const spots = [
        [3.6, 16.05, 'weed_clump', 1.05], [6.4, 16.1, 'grass_clump', 0.95], [9.8, 15.9, 'fern_clump', 1.15],
        [13.0, 15.7, 'fern_clump', 1.25], [15.0, 15.3, 'fern_clump', 1.32], [11.8, 14.1, 'fern_clump', 1.05],
        [-3.1, 16.05, 'grass_clump', 0.95], [-6.8, 16.0, 'weed_clump', 1.1], [-9.6, 15.9, 'fern_clump', 1.08],
        [-5.4, 14.3, 'weed_clump', 0.95], [15.8, 8.2, 'grass_clump', 1.05], [14.4, 12.6, 'fern_clump', 1.18],
        [-10.5, -15.8, 'grass_clump', 1.05], [3.5, -16.0, 'weed_clump', 1.0], [12.5, -15.8, 'fern_clump', 1.12]
      ];
      for (let i = 0; i < spots.length; i++) {
        const [gx, gz, modelKey, sc] = spots[i];
        const slotRoot = new THREE.Group();
        slotRoot.position.set(gx, 0, gz);
        const cl = new THREE.Group();
        const s = 0.78 + (i % 3) * 0.20;
        cl.scale.set(s, s, s);
        for (let b = 0; b < 2; b++) {
          const card = new THREE.Mesh(grassGeo, grassCardMat);
          card.position.y = 0.19;
          card.rotation.y = i * 0.8 + b * (Math.PI / 2);
          cl.add(card);
        }
        slotRoot.add(cl);
        this.scene.add(slotRoot);
        this.registerSwapSlot(modelKey, slotRoot, cl, { rotY: i * 1.17, scale: sc });
      }

      // 4b. RURAL COURTYARD LIFE DETAILS ON INNER SOUTH WALL (农家烟火气：玉米串、红辣椒、木梯、瓦盆 — 严格不碰院门内侧!)
      this.buildRuralWallProps();

      // 5. FLUTTERING 3D PAINTED BUTTERFLIES (院中翩翩飞舞的彩蝶 — 支持热替换 butterfly.glb!)
      const bfCols = ['#FFE27A', '#FFB5C5', '#FFF2C2'];
      for (let i = 0; i < 3; i++) {
        const bf = new THREE.Group();
        const ph = new THREE.Group();
        const wMat = new THREE.MeshBasicMaterial({ color: bfCols[i], side: THREE.DoubleSide });
        const wGeo = new THREE.CircleGeometry(0.065, 6);
        const lw = new THREE.Mesh(wGeo, wMat); lw.position.x = -0.05;
        const rw = new THREE.Mesh(wGeo, wMat); rw.position.x = 0.05;
        ph.add(lw, rw);
        bf.add(ph);
        bf.userData = { lw, rw, placeholderGroup: ph, baseX: (i - 1) * 3.4, baseZ: 3.0 + i * 1.6, phase: i * 2.1 };
        this.scene.add(bf);
        this.butterflies.push(bf);
      }
    }

    buildRuralWallProps() {
      const THREE = this.THREE;
      const g = new THREE.Group();
      const cornMat = new THREE.MeshStandardMaterial({ color: '#E8B12E', roughness: 0.62 });
      const huskMat = new THREE.MeshStandardMaterial({ color: '#D4B67A', roughness: 0.85 });
      const chiliMat = new THREE.MeshStandardMaterial({ color: '#C9251A', roughness: 0.36 });
      const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.86 });
      const potMat = new THREE.MeshStandardMaterial({ color: '#7D4E34', roughness: 0.78 });

      // Helper: hanging golden dried corn bundle (金黄玉米串)
      const addCornCluster = (x, y, z) => {
        const cg = new THREE.Group();
        cg.position.set(x, y, z);
        for (let i = 0; i < 4; i++) {
          const cob = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.046, 0.34, 7), cornMat);
          cob.position.set((i - 1.5) * 0.055, -0.18 - (i % 2) * 0.06, (i % 2) * 0.02);
          cob.rotation.z = (i - 1.5) * 0.08;
          cg.add(cob);
        }
        const tie = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), huskMat);
        cg.add(tie);
        g.add(cg);
      };

      // Helper: hanging dried red chili pepper string (晒干红辣椒串)
      const addChiliString = (x, y, z) => {
        const sg = new THREE.Group();
        sg.position.set(x, y, z);
        for (let i = 0; i < 9; i++) {
          const pep = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 5), chiliMat);
          pep.position.set(Math.sin(i * 1.4) * 0.045, -i * 0.068, Math.cos(i * 1.4) * 0.025);
          pep.rotation.z = Math.sin(i * 1.4) * 0.65 + Math.PI;
          sg.add(pep);
        }
        g.add(sg);
      };

      // Hang sun-dried corn & chilies cleanly on inner South white wall (well clear of the gate doors!)
      addCornCluster(3.15, 2.28, 16.24);
      addCornCluster(3.68, 2.25, 16.24);
      addCornCluster(-3.15, 2.26, 16.24);
      addChiliString(-3.68, 2.28, 16.24);
      addChiliString(-4.12, 2.24, 16.24);

      // Rustic wooden ladder near right South wall (Poly Haven CC0 wooden_ladder.glb!)
      const ladderRoot = new THREE.Group();
      ladderRoot.position.set(-10.2, 0, 15.65);
      const ladder = new THREE.Group();
      ladder.rotation.x = 0.24;
      for (const sx of [-0.26, 0.26]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.75, 7), woodMat);
        rail.position.set(sx, 1.36, 0);
        ladder.add(rail);
      }
      for (let ry = 0.35; ry <= 2.45; ry += 0.35) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.54, 6), woodMat);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(0, ry, 0);
        ladder.add(rung);
      }
      ladderRoot.add(ladder);
      g.add(ladderRoot);
      this.registerSwapSlot('wooden_ladder', ladderRoot, ladder, { rotY: 0.22 });

      // Terracotta clay pot sitting near left wall plinth (Poly Haven CC0 clay_pot.glb!)
      const potRoot = new THREE.Group();
      potRoot.position.set(3.2, 0, 15.85);
      const pot = new THREE.Group();
      const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.30, 12), potMat);
      pBody.position.y = 0.15;
      pot.add(pBody);
      potRoot.add(pot);
      g.add(potRoot);
      this.registerSwapSlot('clay_pot', potRoot, pot, { rotY: 0.5 });

      // Antique iron-hooped wooden farm bucket next to ceramic water vat (Poly Haven CC0 wooden_bucket.glb!)
      const bucketRoot = new THREE.Group();
      bucketRoot.position.set(-3.45, 0, 14.05);
      g.add(bucketRoot);
      this.registerSwapSlot('wooden_bucket', bucketRoot, null, { rotY: -0.6 });

      g.userData = { entityType: 'garden' };
      setShadow(g, true, true);
      this.scene.add(g);
      this.interactables.push(g);
    }

    // =========================================================================
    // FENCED RURAL VEGETABLE GARDEN (院子右侧竹木篱笆菜园，将老柿子树围在篱笆里面!)
    // Footprint: X = -11.2..-4.1 (West wall to East fence), Z = -0.8..+11.2 (North fence to South wall)
    // =========================================================================
    buildVegetableGarden() {
      const THREE = this.THREE;
      const g = new THREE.Group();

      const soilMat = new THREE.MeshStandardMaterial({
        map: this.textures.gardenSoil || this.textures.earth,
        bumpMap: this.textures.gardenSoilBump || this.textures.earthBump,
        bumpScale: 0.06,
        roughness: 0.96
      });
      const fenceWoodMat = new THREE.MeshStandardMaterial({
        map: this.textures.woodDark,
        bumpMap: this.textures.woodBump,
        bumpScale: 0.04,
        color: '#9C7850',
        roughness: 0.88
      });
      const stakeMat = new THREE.MeshStandardMaterial({
        map: this.textures.bambooCulm || this.textures.woodDark,
        color: '#B2945E',
        roughness: 0.78
      });
      const ropeMat = new THREE.MeshStandardMaterial({ color: '#4A3622', roughness: 0.95 });
      const leafDarkMat = new THREE.MeshStandardMaterial({ color: '#3B6E2A', roughness: 0.78, side: THREE.DoubleSide });
      const leafBrightMat = new THREE.MeshStandardMaterial({ color: '#5D983E', roughness: 0.74, side: THREE.DoubleSide });
      const stemPaleMat = new THREE.MeshStandardMaterial({ color: '#D7E8B6', roughness: 0.65 });
      const tomatoMat = new THREE.MeshStandardMaterial({ color: '#DE3420', roughness: 0.28 });
      const radishMat = new THREE.MeshStandardMaterial({ color: '#F0ECE0', roughness: 0.55 });
      const pumpkinMat = new THREE.MeshStandardMaterial({ color: '#E07D1E', roughness: 0.45 });
      const trelMat = new THREE.MeshStandardMaterial({ color: '#8F8254', roughness: 0.72 });

      // 1. Dark fertile garden earth pad inside the fence (X: -16.3..-5.8, Z: -1.5..16.1)
      const gardenPad = new THREE.Mesh(
        new THREE.PlaneGeometry(10.5, 17.6),
        new THREE.MeshStandardMaterial({
          map: this.textures.gardenSoil || this.textures.earth,
          color: '#9A8268',
          roughness: 0.96
        })
      );
      gardenPad.rotation.x = -Math.PI / 2;
      gardenPad.position.set(-11.05, 0.008, 7.3);
      gardenPad.receiveShadow = true;
      g.add(gardenPad);

      // 2. Six Raised Tilled Vegetable Beds (整齐肥沃的起垄菜畦 — 巧妙避开(-7.8, 13.0)老柿子树主干周围!)
      const beds = [
        { x: -13.6, z: 1.2,  w: 3.4, d: 3.2, crop: 'cabbage' },  // 北西垄：翠绿大白菜
        { x: -8.8,  z: 1.2,  w: 3.2, d: 3.2, crop: 'scallion' }, // 北东垄：齐整青葱蒜苗
        { x: -13.6, z: 5.8,  w: 3.4, d: 3.4, crop: 'tomato' },   // 中西垄：竹架红西红柿
        { x: -8.8,  z: 5.8,  w: 3.2, d: 3.4, crop: 'radish' },   // 中东垄：白萝卜青叶
        { x: -13.6, z: 10.6, w: 3.4, d: 3.4, crop: 'cabbage' },  // 南西垄：青菜与瓜蔓
        { x: -13.6, z: 14.4, w: 3.4, d: 2.2, crop: 'scallion' }  // 墙根垄：小葱青菜
      ];

      for (const bed of beds) {
        const mound = new THREE.Mesh(new THREE.BoxGeometry(bed.w, 0.16, bed.d), soilMat);
        mound.position.set(bed.x, 0.08, bed.z);
        mound.receiveShadow = true;
        g.add(mound);

        // Populate lush, recognizable CC0 3D Chinese rural vegetables on each ridge (with procedural fallback)!
        if (bed.crop === 'cabbage') {
          const isBok = bed.z > 5.0;
          for (let r = -1; r <= 1; r++) {
            for (let c = -1; c <= 1; c++) {
              const cx = bed.x + c * 0.76 + (r % 2) * 0.08;
              const cz = bed.z + r * 0.78;
              const slot = new THREE.Group();
              slot.position.set(cx, 0.15, cz);
              const cab = new THREE.Group();
              const heart = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 7), stemPaleMat);
              heart.scale.set(1, 0.85, 1);
              heart.position.y = 0.09;
              cab.add(heart);
              for (let l = 0; l < 6; l++) {
                const a = (l / 6) * Math.PI * 2 + r * 0.4;
                const lf = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 6), l % 2 === 0 ? leafBrightMat : leafDarkMat);
                lf.scale.set(1.15, 0.42, 0.75);
                lf.position.set(Math.cos(a) * 0.14, 0.10, Math.sin(a) * 0.14);
                lf.rotation.set(Math.sin(a) * 0.35, -a, -Math.cos(a) * 0.35);
                cab.add(lf);
              }
              slot.add(cab);
              g.add(slot);
              this.registerSwapSlot(isBok ? 'veg_bokchoy' : 'veg_cabbage', slot, cab, { rotY: (r * 3 + c) * 0.9, scale: 0.95 + ((r + c + 4) % 3) * 0.12 });
            }
          }
        } else if (bed.crop === 'scallion') {
          for (let r = -1; r <= 1; r++) {
            for (let c = -1; c <= 1; c++) {
              const sx = bed.x + c * 0.72;
              const sz = bed.z + r * 0.72;
              const slot = new THREE.Group();
              slot.position.set(sx, 0.15, sz);
              const ph = new THREE.Group();
              for (let s = 0; s < 3; s++) {
                const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 0.36 + (s % 2) * 0.08, 5), leafBrightMat);
                blade.position.set((s - 1) * 0.04, 0.18, ((s + c) % 2 - 0.5) * 0.04);
                blade.rotation.z = (s - 1) * 0.16;
                ph.add(blade);
              }
              slot.add(ph);
              g.add(slot);
              this.registerSwapSlot('veg_bokchoy', slot, ph, { rotY: (r * 2 + c) * 1.1, scale: 1.05 });
            }
          }
        } else if (bed.crop === 'radish') {
          for (let r = -1; r <= 1; r++) {
            for (let c = -1; c <= 1; c++) {
              const rx = bed.x + c * 0.72;
              const rz = bed.z + r * 0.78;
              const slot = new THREE.Group();
              slot.position.set(rx, 0.15, rz);
              const ph = new THREE.Group();
              const root = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), radishMat);
              root.position.set(0, 0.02, 0);
              ph.add(root);
              for (let l = 0; l < 5; l++) {
                const a = (l / 5) * Math.PI * 2;
                const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), leafDarkMat);
                leaf.position.set(Math.cos(a) * 0.08, 0.13, Math.sin(a) * 0.08);
                leaf.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
                ph.add(leaf);
              }
              slot.add(ph);
              g.add(slot);
              this.registerSwapSlot('veg_radish', slot, ph, { rotY: (r * 4 + c) * 0.8, scale: 1.0 });
            }
          }
        } else if (bed.crop === 'tomato') {
          // Real CC0 3D Tomato Plants on stakes (with A-frame trellis fallback)!
          const tSpots = [
            [-0.82, -0.68], [0.0, -0.68], [0.82, -0.68],
            [-0.82,  0.68], [0.0,  0.68], [0.82,  0.68]
          ];
          for (let ti = 0; ti < tSpots.length; ti++) {
            const [ox, oz] = tSpots[ti];
            const slot = new THREE.Group();
            slot.position.set(bed.x + ox, 0.14, bed.z + oz);
            const ph = new THREE.Group();
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.25, 6), trelMat);
            pole.position.y = 0.62;
            ph.add(pole);
            const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), leafDarkMat);
            bush.position.y = 0.56;
            ph.add(bush);
            slot.add(ph);
            g.add(slot);
            this.registerSwapSlot('veg_tomato', slot, ph, { rotY: ti * 1.15, scale: 0.92 + (ti % 2) * 0.14 });
          }
        }
      }

      // 3. Real CC0 3D Sprawling Pumpkin Vines tucked near the Persimmon Tree inside the fence (柿子树下大南瓜藤!)
      const pumpkinSpots = [[-9.4, 13.3, 1.08, 0.4], [-8.4, 14.5, 0.92, 2.1], [-10.3, 14.4, 1.00, 4.0]];
      for (const [px, pz, psc, prot] of pumpkinSpots) {
        const slot = new THREE.Group();
        slot.position.set(px, 0.02, pz);
        const ph = new THREE.Group();
        const pk = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), pumpkinMat);
        pk.scale.set(1.15, 0.78, 1.15);
        pk.position.y = 0.14;
        ph.add(pk);
        slot.add(ph);
        g.add(slot);
        this.registerSwapSlot('veg_pumpkin', slot, ph, { rotY: prot, scale: psc });
      }

      // 4. REAL CC0 HAND-TIED BAMBOO FENCE PANELS (开源 CC0 真实绑扎竹篱笆 — 围住整块菜地与老柿子树!)
      const addFenceRun = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const ang = Math.atan2(x2 - x1, z2 - z1);
        const fg = new THREE.Group();
        fg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
        fg.rotation.y = ang;

        const ph = new THREE.Group();
        for (const ry of [0.34, 0.74]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, len, 7), fenceWoodMat);
          rail.rotation.x = Math.PI / 2;
          rail.position.set(0.02, ry, 0);
          ph.add(rail);
        }
        const picketCount = Math.max(4, Math.round(len / 0.21));
        for (let i = 0; i <= picketCount; i++) {
          const pz = -len / 2 + (i / picketCount) * len;
          const h = 0.88 + ((i * 37) % 10) * 0.014;
          const picket = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, h, 6), i % 3 === 0 ? fenceWoodMat : stakeMat);
          picket.position.set(0.04, h / 2, pz);
          ph.add(picket);
        }
        fg.add(ph);

        // Tile real CC0 bamboo_fence.glb panels (~1.20m wide each at height 1.06m) cleanly end-to-end along local Z!
        const panelW = 1.20;
        const count = Math.max(1, Math.round(len / panelW));
        const step = len / count;
        for (let i = 0; i < count; i++) {
          const pSlot = new THREE.Group();
          pSlot.position.set(0, 0, -len / 2 + (i + 0.5) * step);
          // Stretch gently along local Z so panels connect seamlessly with zero gaps
          pSlot.scale.set(1, 1, (step / panelW) * 1.02);
          fg.add(pSlot);
          this.registerSwapSlot('bamboo_fence', pSlot, i === 0 ? ph : null, { rotY: Math.PI / 2 });
        }
        g.add(fg);
      };

      // North fence run (from West wall X=-16.4 to corner X=-5.8 at Z=-1.5)
      addFenceRun(-16.4, -1.5, -5.8, -1.5);
      // East fence run north of gate (X=-5.8, Z=-1.5 to Z=4.5)
      addFenceRun(-5.8, -1.5, -5.8, 4.5);
      // East fence run south of gate (X=-5.8, Z=6.0 to South wall Z=16.2 — encloses the persimmon tree cleanly inside!)
      addFenceRun(-5.8, 6.0, -5.8, 16.2);

      // Charming half-open bamboo garden gate (半掩的竹篱笆小门 at X=-5.8, Z=4.5..6.0!)
      const gatePivot = new THREE.Group();
      gatePivot.position.set(-5.8, 0, 4.5);
      gatePivot.rotation.y = -0.68;
      const gateFrame = new THREE.Group();
      for (const ry of [0.32, 0.74]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.24, 6), fenceWoodMat);
        bar.rotation.x = Math.PI / 2;
        bar.position.set(0, ry, 0.62);
        gateFrame.add(bar);
      }
      for (let i = 0; i <= 5; i++) {
        const pk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.94, 6), stakeMat);
        pk.position.set(0.03, 0.47, 0.1 + i * 0.21);
        gateFrame.add(pk);
      }
      gatePivot.add(gateFrame);
      const gateLeafSlot = new THREE.Group();
      gateLeafSlot.position.set(0, 0, 0.62);
      gatePivot.add(gateLeafSlot);
      this.registerSwapSlot('bamboo_fence', gateLeafSlot, gateFrame, { rotY: Math.PI / 2 });
      g.add(gatePivot);

      g.userData = { entityType: 'garden' };
      setShadow(g, true, true);
      this.scene.add(g);
      this.interactables.push(g);
    }

    // =========================================================================
    // ROUTE 1C: 920+ GPU INSTANCED HIGH-FREQUENCY MICRO-DETAILS (仅3次DrawCall，60FPS零卡顿!)
    // Scattered weathered pebbles, fallen bamboo/persimmon leaves & fine wall-base grass blades!
    // =========================================================================
    buildMicroDetails() {
      const THREE = this.THREE;
      if (!THREE.InstancedMesh) return;
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      let seed = 4219;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

      // 1. 320 Weathered Courtyard Pebbles & Flat Stones (墙脚、石板路边与树根自然散落碎青石!)
      const pebGeo = new THREE.DodecahedronGeometry(0.058, 0);
      const pebMat = new THREE.MeshStandardMaterial({ color: '#8A867B', roughness: 0.92, metalness: 0.02 });
      const pebMesh = new THREE.InstancedMesh(pebGeo, pebMat, 320);
      const pebCols = ['#7D7A70', '#969083', '#68665E', '#A1947F', '#5E625B'];
      for (let i = 0; i < 320; i++) {
        let x, z;
        if (i < 130) {
          // Along bluestone footpath edges
          x = (rnd() < 0.5 ? -1 : 1) * (0.98 + rnd() * 1.15);
          z = -4.2 + rnd() * 20.0;
        } else if (i < 250) {
          // Along all 4 courtyard wall footings
          const side = i % 4;
          if (side === 0) { x = -15.5 + rnd() * 31.0; z = 15.2 + rnd() * 1.1; }
          else if (side === 1) { x = -15.5 + rnd() * 31.0; z = -16.4 + rnd() * 1.1; }
          else if (side === 2) { x = 15.2 + rnd() * 1.1; z = -15.5 + rnd() * 31.0; }
          else { x = -16.4 + rnd() * 1.1; z = -15.5 + rnd() * 31.0; }
        } else {
          // Scattered across open mud yard & around water vat / bamboo / persimmon
          x = -5.0 + rnd() * 19.5;
          z = -3.0 + rnd() * 18.5;
        }
        const s = 0.55 + rnd() * 1.15;
        dummy.position.set(x, 0.015 * s, z);
        dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
        dummy.scale.set(s * (0.9 + rnd() * 0.5), s * (0.32 + rnd() * 0.25), s * (0.8 + rnd() * 0.5));
        dummy.updateMatrix();
        pebMesh.setMatrixAt(i, dummy.matrix);
        col.set(pebCols[i % pebCols.length]);
        pebMesh.setColorAt(i, col);
      }
      pebMesh.receiveShadow = true;
      pebMesh.instanceMatrix.needsUpdate = true;
      if (pebMesh.instanceColor) pebMesh.instanceColor.needsUpdate = true;
      this.scene.add(pebMesh);

      // 2. 420 Fallen Bamboo Leaves & Golden Autumn Persimmon Leaves (竹林与柿子树下漫地落叶!)
      const leafGeo = new THREE.PlaneGeometry(0.125, 0.048);
      leafGeo.rotateX(-Math.PI / 2);
      const leafMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.85, side: THREE.DoubleSide });
      const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, 420);
      const bamLeafCols = ['#B69554', '#9A7D42', '#7E8641', '#C4A460', '#876B38'];
      const perLeafCols = ['#C45A24', '#D97E2E', '#B54B1E', '#C99036', '#8C5222'];
      for (let i = 0; i < 420; i++) {
        let x, z, isPersimmon = false;
        if (i < 190) {
          // Dense fallen bamboo leaves in SE bamboo corner & sweeping across left mud yard
          const ang = rnd() * Math.PI * 2;
          const r = Math.pow(rnd(), 0.72) * 6.8;
          x = 12.6 + Math.cos(ang) * r;
          z = 13.6 + Math.sin(ang) * r;
          x = clamp(x, 2.2, 16.3);
          z = clamp(z, 6.2, 16.3);
        } else if (i < 330) {
          // Fallen orange-gold persimmon leaves around persimmon tree & water vat
          isPersimmon = true;
          const ang = rnd() * Math.PI * 2;
          const r = Math.pow(rnd(), 0.75) * 6.0;
          x = -7.2 + Math.cos(ang) * r;
          z = 12.8 + Math.sin(ang) * r;
          x = clamp(x, -16.2, -1.6);
          z = clamp(z, 7.0, 16.3);
        } else {
          // Light natural wind-drifted leaves across central yard
          x = -4.5 + rnd() * 14.5;
          z = -2.5 + rnd() * 18.0;
          isPersimmon = (x < 0);
        }
        dummy.position.set(x, 0.016 + rnd() * 0.008, z);
        dummy.rotation.set((rnd() - 0.5) * 0.22, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.22);
        const ls = isPersimmon ? (0.85 + rnd() * 0.65) : (0.95 + rnd() * 0.85);
        dummy.scale.set(ls, 1, isPersimmon ? ls * 1.65 : ls * 0.72);
        dummy.updateMatrix();
        leafMesh.setMatrixAt(i, dummy.matrix);
        const pal = isPersimmon ? perLeafCols : bamLeafCols;
        col.set(pal[i % pal.length]);
        leafMesh.setColorAt(i, col);
      }
      leafMesh.receiveShadow = true;
      leafMesh.instanceMatrix.needsUpdate = true;
      if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
      this.scene.add(leafMesh);

      // 3. 280 Finely Detailed Multi-Blade Arched Botanical Grass Tufts (7片弧形细叶簇，墙脚/青石缝/菜园边自然柔美摇曳!)
      const buildGrassTuftGeo = () => {
        const positions = [];
        const normals = [];
        const indices = [];
        const bladeCount = 7;
        const segs = 3;
        let vOffset = 0;

        for (let b = 0; b < bladeCount; b++) {
          const ang = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.28;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          // Perpendicular tangent for blade width
          const px = -sinA;
          const pz = cosA;
          const baseRad = (b === 0) ? 0.008 : (0.022 + (b % 3) * 0.014);
          const h = 0.13 + ((b * 37) % 10) * 0.014;
          const lean = (b === 0) ? 0.035 : (0.08 + (b % 3) * 0.038);
          const halfW0 = 0.0145 + (b % 2) * 0.004;

          for (let s = 0; s <= segs; s++) {
            const t = s / segs;
            const y = h * t - (t * t * t) * lean * 0.35;
            const out = baseRad + (t * t) * lean;
            const hw = halfW0 * (1 - t * 0.92);
            const cx = cosA * out;
            const cz = sinA * out;

            if (s < segs) {
              positions.push(cx - px * hw, y, cz - pz * hw);
              positions.push(cx + px * hw, y, cz + pz * hw);
              normals.push(cosA * 0.35, 0.93, sinA * 0.35);
              normals.push(cosA * 0.35, 0.93, sinA * 0.35);
            } else {
              // Crisp tapered grass tip vertex
              positions.push(cx, y, cz);
              normals.push(cosA * 0.45, 0.89, sinA * 0.45);
            }
          }

          // Connect quads for lower segments, triangle for tapered tip
          for (let s = 0; s < segs - 1; s++) {
            const i0 = vOffset + s * 2;
            const i1 = i0 + 1;
            const i2 = i0 + 2;
            const i3 = i0 + 3;
            indices.push(i0, i1, i2, i1, i3, i2);
          }
          const lastPair = vOffset + (segs - 1) * 2;
          const tipIdx = lastPair + 2;
          indices.push(lastPair, lastPair + 1, tipIdx);
          vOffset = tipIdx + 1;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      };

      const tuftGeo = buildGrassTuftGeo();
      const tuftMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.84,
        side: THREE.DoubleSide
      });
      // Subtle GPU wind sway on grass blade tips (roots at y=0 stay firmly planted!)
      this.grassWindUniforms = { uTime: { value: 0 }, uAmp: { value: 0.032 } };
      tuftMat.onBeforeCompile = (shader) => {
        shader.uniforms.uGrassTime = this.grassWindUniforms.uTime;
        shader.uniforms.uGrassAmp = this.grassWindUniforms.uAmp;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uGrassTime;\nuniform float uGrassAmp;')
          .replace(
            '#include <begin_vertex>',
            [
              '#include <begin_vertex>',
              '  float gBend = smoothstep(0.02, 0.22, position.y);',
              '  vec3 gInstPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);',
              '  float gWave = sin(uGrassTime * 2.1 + gInstPos.x * 0.65 + gInstPos.z * 0.55) * uGrassAmp * gBend;',
              '  transformed.x += gWave;',
              '  transformed.z += gWave * 0.55;'
            ].join('\n')
          );
      };
      tuftMat.customProgramCacheKey = () => 'fine_grass_tuft_wind_v1';

      const tuftCount = 280;
      const bladeMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
      const grassCols = ['#4C6E2A', '#5F8436', '#3F5E24', '#708E3E', '#547530', '#668139'];
      for (let i = 0; i < tuftCount; i++) {
        let x, z;
        if (i < 115) {
          // Along South wall inner plinth & gate jamb corners
          x = (rnd() < 0.5 ? -1 : 1) * (2.2 + rnd() * 13.9);
          z = 15.65 + rnd() * 0.78;
        } else if (i < 185) {
          // Tucked along bluestone footpath edges & water vat
          x = (rnd() < 0.5 ? -1 : 1) * (0.94 + rnd() * 0.48);
          z = -4.2 + rnd() * 19.6;
        } else if (i < 235) {
          // Along East & West courtyard walls and garden fence base
          if (i % 2 === 0) {
            x = 15.3 + rnd() * 0.9;
            z = -12.0 + rnd() * 27.0;
          } else {
            x = -5.9 + (rnd() - 0.5) * 0.65;
            z = -1.4 + rnd() * 16.5;
          }
        } else {
          // Soft natural scattered tufts near bamboo grove, veranda steps & open mud edges
          x = (rnd() < 0.55 ? 1 : -1) * (2.6 + rnd() * 11.5);
          z = -5.5 + rnd() * 20.0;
        }
        dummy.position.set(x, 0.0, z);
        dummy.rotation.set((rnd() - 0.5) * 0.14, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
        const sXZ = 0.78 + rnd() * 0.68;
        const sY = 0.72 + rnd() * 0.85;
        dummy.scale.set(sXZ, sY, sXZ);
        dummy.updateMatrix();
        bladeMesh.setMatrixAt(i, dummy.matrix);
        col.set(grassCols[i % grassCols.length]);
        bladeMesh.setColorAt(i, col);
      }
      bladeMesh.receiveShadow = true;
      bladeMesh.instanceMatrix.needsUpdate = true;
      if (bladeMesh.instanceColor) bladeMesh.instanceColor.needsUpdate = true;
      this.scene.add(bladeMesh);
    }

    // =========================================================================
    // CONTACT AO GROUNDING STRIPS (墙根/青石路/水缸/门槛柔和接触暗影 — 消除一切贴图漂浮感!)
    // =========================================================================
    buildContactAO() {
      const THREE = this.THREE;
      if (!this.textures.contactAO || !this.textures.contactAORound) return;
      const g = new THREE.Group();
      const hasCyclesLM = !!(this.textures.lightmaps && this.textures.lightmaps.yardGround);
      const stripMat = new THREE.MeshBasicMaterial({
        map: this.textures.contactAO,
        transparent: true,
        opacity: hasCyclesLM ? 0.22 : 0.82,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      const subtleStripMat = new THREE.MeshBasicMaterial({
        map: this.textures.contactAO,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      const roundMat = new THREE.MeshBasicMaterial({
        map: this.textures.contactAORound,
        transparent: true,
        opacity: hasCyclesLM ? 0.42 : 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });

      // Helper: flat ground AO strip where dark edge sits along local -Z (top of UV) and fades to +Z
      const addStrip = (x, z, len, depth, rotY, mat) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(len, depth), mat || stripMat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rotY || 0;
        m.position.set(x, 0.012, z);
        g.add(m);
      };
      const addRound = (x, z, rx, rz, op) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(rx * 2, rz * 2),
          op ? roundMat.clone() : roundMat
        );
        if (op) m.material.opacity = op;
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, 0.014, z);
        g.add(m);
      };

      // Inner wall base AO strips (all 4 courtyard walls — doubled 34m x 34m courtyard!)
      addStrip(-9.25, 16.12, 15.6, 0.90, Math.PI, stripMat);
      addStrip(9.25, 16.12, 15.6, 0.90, Math.PI, stripMat);
      // Gate threshold soft shadow
      addStrip(0, 16.05, 3.8, 0.72, Math.PI, stripMat);
      // North wall inner face (Z=-16.75)
      addStrip(0, -16.35, 34.0, 0.85, 0, stripMat);
      // East wall inner face (X=+16.75)
      addStrip(16.35, 0, 34.0, 0.85, Math.PI / 2, stripMat);
      // West wall inner face (X=-16.75)
      addStrip(-16.35, 0, 34.0, 0.85, -Math.PI / 2, stripMat);

      // Both edges of the central bluestone path (gluing slabs organically into the ochre earth!)
      addStrip(1.04, 5.75, 20.6, 0.44, -Math.PI / 2, subtleStripMat);
      addStrip(-1.04, 5.75, 20.6, 0.44, Math.PI / 2, subtleStripMat);

      // Main House plinth & East Kitchen foundation (warehouse removed — trimmed cleanly to Kitchen only!)
      addStrip(0, -5.55, 12.8, 0.75, 0, stripMat);
      addStrip(9.25, -8.6, 7.6, 0.70, Math.PI / 2, stripMat);

      // Round soft grounding shadows under props, vat, tree, coop & ladder
      addRound(-4.4, 13.8, 0.85, 0.85, 0.82);   // Ceramic water vat
      addRound(-7.8, 13.0, 1.15, 1.15, 0.70);   // Persimmon tree trunk base
      addRound(12.6, 9.6, 1.20, 1.20, 0.68);    // Chicken coop
      addRound(3.2, 15.85, 0.40, 0.40, 0.76);   // Terracotta herb pot
      addRound(-10.2, 15.65, 0.55, 0.45, 0.62); // Wooden ladder feet

      this.scene.add(g);
    }

    // =========================================================================
    // ZERO-404 AUTO-LOADER FOR OPTIONAL PHOTOREALISTIC AI SKY PANO & BAMBOO PNG
    // Drop `assets/sky_pano.jpg` (or `.png`) or `assets/bamboo_leaf_real.png` and reload — zero console errors if absent!
    // =========================================================================
    scanOptionalVisualUpgrades() {
      const applyFiles = (names) => {
        if (!names || !names.length) return;
        const lowerMap = {};
        for (const n of names) lowerMap[n.toLowerCase()] = n;

        const skyFile = lowerMap['sky_pano.jpg'] || lowerMap['sky_pano.png'] || lowerMap['sky_pano.jpeg'];
        if (skyFile) this.applyRealSkyPanorama('./assets/' + skyFile);

        const bambooFile = lowerMap['bamboo_leaf_real.png'];
        if (bambooFile) this.applyRealBambooLeafTexture('./assets/' + bambooFile);
      };

      // Direct static-server load (zero directory listing required on Nginx/Apache/CDN!)
      this.applyRealSkyPanorama('./assets/sky_pano.jpg');
      this.applyRealBambooLeafTexture('./assets/bamboo_leaf_real.png');
    }

    applyRealSkyPanorama(url) {
      const THREE = this.THREE;
      if (!THREE.TextureLoader || !this.skyDome) return;
      const tl = new THREE.TextureLoader();
      tl.load(url + '?v=' + Date.now(), (tex) => {
        if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = 8;
        tex.needsUpdate = true;

        this.skyDome.material.map = tex;
        this.skyDome.material.needsUpdate = true;
        this.skyDome.rotation.y = 0.55; // Frame sunlit alpine green mountain peaks cleanly behind South courtyard gate!

        // Hide procedural mountain rings & flat mist billboards so the real photo-grade 360° mountain panorama shines!
        if (this.mountainMeshes) {
          for (const mm of this.mountainMeshes) mm.visible = false;
        }
        if (this.valleyMists) {
          for (const vm of this.valleyMists) vm.visible = false;
        }

        // Rebake real HDRI PBR reflections from the 360° panorama!
        if (THREE.PMREMGenerator) {
          try {
            const pmrem = new THREE.PMREMGenerator(this.renderer);
            pmrem.compileEquirectangularShader();
            const envRT = pmrem.fromEquirectangular(tex);
            if (this.envRT) this.envRT.dispose();
            this.envRT = envRT;
            this.scene.environment = envRT.texture;
            pmrem.dispose();
          } catch (e) { /* keep existing IBL */ }
        }
      });
    }

    applyRealBambooLeafTexture(url) {
      const THREE = this.THREE;
      if (!THREE.TextureLoader || !this.bambooLeafMat) return;
      const tl = new THREE.TextureLoader();
      tl.load(url + '?v=' + Date.now(), (tex) => {
        if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        this.bambooLeafMat.map = tex;
        this.bambooLeafMat.alphaTest = 0.36;
        this.bambooLeafMat.needsUpdate = true;
      });
    }

    buildRain() {
      const THREE = this.THREE;
      this.rainGroup = new THREE.Group();
      this.rainGroup.visible = false;
      const mat = new THREE.MeshBasicMaterial({ color: '#D4E8F5', transparent: true, opacity: 0.55 });
      const geo = new THREE.BoxGeometry(0.015, 0.55, 0.015);
      for (let i = 0; i < 140; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set((Math.random() - 0.5) * 28, Math.random() * 11, (Math.random() - 0.5) * 28);
        this.rainGroup.add(m);
        this.rainDrops.push(m);
      }
      this.scene.add(this.rainGroup);

      // Gentle 3D drifting winter snowfall (小雪飘落!)
      this.snowGroup = new THREE.Group();
      this.snowGroup.visible = false;
      this.snowFlakes = [];
      const snowMat = new THREE.MeshBasicMaterial({ color: '#F4FAFF', transparent: true, opacity: 0.88 });
      const snowGeo = new THREE.IcosahedronGeometry(0.042, 0);
      for (let i = 0; i < 280; i++) {
        const m = new THREE.Mesh(snowGeo, snowMat);
        m.position.set((Math.random() - 0.5) * 34, Math.random() * 12, (Math.random() - 0.5) * 34);
        const sc = 0.6 + Math.random() * 0.9;
        m.scale.set(sc, sc, sc);
        m.userData = {
          speed: 1.05 + Math.random() * 0.95,
          phase: Math.random() * Math.PI * 2,
          drift: 0.45 + Math.random() * 0.65
        };
        this.snowGroup.add(m);
        this.snowFlakes.push(m);
      }
      this.scene.add(this.snowGroup);
    }

    rebuildCoopIfNeeded() {
      const c = this.state.data.coop;
      const sig = `${c.level}_${c.expandLevel}_${c.hasSecondFloor}_${c.hasAC}`;
      if (sig === this.coopSignature && this.coopGroup) return;
      this.coopSignature = sig;
      if (this.coopGroup) {
        const idx = this.interactables.indexOf(this.coopGroup);
        if (idx !== -1) this.interactables.splice(idx, 1);
        this.scene.remove(this.coopGroup);
      }
      this.coopGroup = Models3D.createCoop3D(this.THREE, this.textures, c, this.modelLoader);
      this.coopGroup.position.set(this.coopPos.x, 0, this.coopPos.z);
      // Face slightly inward toward the central yard (-X / -Z)
      this.coopGroup.rotation.y = -Math.PI * 0.54;
      this.scene.add(this.coopGroup);
      this.interactables.push(this.coopGroup);
    }

    // Feed the koi & mandarin ducks! (喂鱼互动!)
    feedFish(worldPoint) {
      const THREE = this.THREE;
      const fx = worldPoint ? clamp(worldPoint.x, this.pondCenter.x - 1.8, this.pondCenter.x + 1.8) : this.pondCenter.x;
      const fz = worldPoint ? clamp(worldPoint.z, this.pondCenter.z - 2.4, this.pondCenter.z + 2.4) : this.pondCenter.z;
      this.feedPoint = { x: fx, z: fz };
      this.feedTimer = 5.5;
      if (this.sound) this.sound.playClick();
      this.spawnRipple(fx, fz, '#FFE8A8');
      this.state.addToast('撒下鱼食，锦鲤与鸳鸯游过来欢快抢食啦~');
    }

    spawnRipple(x, z, color) {
      const THREE = this.THREE;
      const r = new THREE.Mesh(
        new THREE.RingGeometry(0.08, 0.13, 18),
        new THREE.MeshBasicMaterial({ color: color || '#DCF4F8', transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      r.rotation.x = -Math.PI / 2;
      r.position.set(x, 0.045, z);
      r.userData = { age: 0, maxAge: 1.2 };
      this.scene.add(r);
      this.ripples.push(r);
    }

    // Exact walkable surface elevation for chickens, dog, eggs & props so feet ALWAYS rest ON TOP of bluestone slabs!
    getYardSurfaceY(x, z) {
      if (z >= -4.7 && z <= 16.2) {
        const ax = Math.abs(x);
        if (ax <= 0.88) return this.stonePathSurfaceY || 0.062;
        if (ax < 1.08) {
          const t = 1.0 - (ax - 0.88) / 0.20;
          return (this.stonePathSurfaceY || 0.062) * t;
        }
      }
      return 0;
    }

    // Ground height & collision validation (allows walking freely across doubled 34m yard, steps, house porch, & through open garden gate!)
    getGroundHeight(x, z) {
      // Main House raised front porch (X:-6.2..+6.2, Z:-7.2..-5.55)
      if (x >= -6.2 && x <= 6.2 && z >= -7.2 && z <= -5.55) return 0.62;
      // Front 4 stone steps (X:-1.7..+1.7, Z:-5.55..-4.2)
      if (x >= -1.7 && x <= 1.7 && z > -5.55 && z <= -4.2) {
        const t = clamp((-4.2 - z) / 1.35, 0, 1);
        return t * 0.62;
      }
      return this.getYardSurfaceY(x, z);
    }

    isBlocked(x, z) {
      // Outer courtyard walls (34m x 34m courtyard)
      if (x < -16.2 || x > 16.2 || z < -16.3 || z > 16.1) return true;
      // Main House solid interior (leaves porch Z > -7.2 and North rear path Z < -13.6 open!)
      if (x > -6.1 && x < 6.1 && z > -13.6 && z < -7.2) return true;
      // East Kitchen solid interior (leaves East back path X > 14.8 & former warehouse open!)
      if (x > 9.1 && x < 14.8 && z > -12.4 && z < -4.8) return true;
      // West Vegetable Garden Fence (X=-5.8 East rail with open gate Z=4.5..6.0, and Z=-1.5 North rail)
      if (z >= -1.7 && z <= 16.1 && Math.abs(x - (-5.8)) < 0.34 && (z < 4.5 || z > 6.0)) return true;
      if (x >= -16.4 && x <= -5.6 && Math.abs(z - (-1.5)) < 0.34) return true;
      // Persimmon tree trunk inside garden
      if (Math.hypot(x - (-7.8), z - 13.0) < 0.62) return true;
      return false;
    }

    setPresetView(name) {
      this.player.targetX = null;
      this.player.targetZ = null;
      if (name === 'door') {
        this.player.viewMode = 'walk';
        this.player.x = 0; this.player.z = -5.50;
        this.player.yaw = 0; this.player.pitch = -0.09;
      } else if (name === 'coop') {
        this.player.viewMode = 'walk';
        this.player.x = 7.4; this.player.z = 9.2;
        this.player.yaw = Math.PI * 0.48; this.player.pitch = -0.14;
      } else if (name === 'overview') {
        this.player.viewMode = 'overview';
        this.player.overviewYaw = 0.44;
        this.player.overviewPitch = 0.50;
        this.player.overviewDist = 37.5;
      }
      this.applyCamera();
    }

    rotateCamera(dx, dy) {
      if (this.player.viewMode === 'overview') {
        this.player.overviewYaw -= dx * 0.0065;
        this.player.overviewPitch = clamp(this.player.overviewPitch + dy * 0.005, 0.24, 1.25);
      } else {
        this.player.yaw -= dx * 0.0052;
        this.player.pitch = clamp(this.player.pitch - dy * 0.0042, -0.82, 0.65);
      }
    }

    zoomCamera(delta) {
      if (this.player.viewMode === 'overview') {
        this.player.overviewDist = clamp(this.player.overviewDist + delta * 0.025, 14, 48);
      }
    }

    // Raycast tap in 3D world -> returns { type, id, point }
    raycastTap(px, py) {
      const ndc = new this.THREE.Vector2(
        (px / Math.max(1, this.viewWidth)) * 2 - 1,
        -(py / Math.max(1, this.viewHeight)) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);

      // 1. Check interactive entities first (eggs, chickens, dog, cat, poop, coop, persimmon, garden)
      const targets = [
        ...Array.from(this.eggMeshes.values()),
        ...Array.from(this.chickenMeshes.values()),
        ...Array.from(this.poopMeshes.values()),
        ...(this.dogMesh ? [this.dogMesh] : []),
        ...(this.catMesh ? [this.catMesh] : []),
        ...this.interactables
      ];
      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && (!obj.userData || !obj.userData.entityType)) {
          obj = obj.parent;
        }
        if (obj && obj.userData && obj.userData.entityType) {
          return { type: obj.userData.entityType, id: obj.userData.id, point: hits[0].point };
        }
      }

      // 2. Check walkable ground / steps / corridor / pavilion
      const gHits = this.raycaster.intersectObjects(this.walkables, false);
      if (gHits.length > 0) {
        return { type: 'ground', point: gHits[0].point };
      }
      return null;
    }

    // Dedicated ground-only raycast for scattering flower seeds anywhere on courtyard mud!
    raycastGround(px, py) {
      const ndc = new this.THREE.Vector2(
        (px / Math.max(1, this.viewWidth)) * 2 - 1,
        -(py / Math.max(1, this.viewHeight)) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const gHits = this.raycaster.intersectObjects(this.walkables, false);
      if (gHits.length > 0) {
        return { type: 'ground', point: gHits[0].point };
      }
      return null;
    }

    walkPlayerTo(pt) {
      if (!pt) return;
      if (this.player.viewMode === 'overview') {
        this.player.viewMode = 'walk';
      }
      if (!this.isBlocked(pt.x, pt.z)) {
        this.player.targetX = pt.x;
        this.player.targetZ = pt.z;
      }
    }

    applyCamera() {
      const p = this.player;
      if (p.viewMode === 'overview') {
        const r = p.overviewDist;
        const cx = Math.sin(p.overviewYaw) * Math.cos(p.overviewPitch) * r;
        const cy = Math.sin(p.overviewPitch) * r;
        const cz = Math.cos(p.overviewYaw) * Math.cos(p.overviewPitch) * r;
        this.camera.position.set(cx, cy, cz);
        this.camera.lookAt(0, 0.8, 0.5);
      } else {
        const targetH = this.getGroundHeight(p.x, p.z);
        p.y += (targetH - p.y) * 0.22;
        const bob = Math.sin(p.stepBob) * 0.032;
        this.camera.position.set(p.x, p.y + p.eyeHeight + bob, p.z);
        const lookDist = 4.0;
        const lx = p.x + Math.sin(p.yaw) * Math.cos(p.pitch) * lookDist;
        const ly = p.y + p.eyeHeight + Math.sin(p.pitch) * lookDist;
        const lz = p.z + Math.cos(p.yaw) * Math.cos(p.pitch) * lookDist;
        this.camera.lookAt(lx, ly, lz);
      }
    }

    syncEntities(dt, time) {
      const THREE = this.THREE;
      const d = this.state.data;

      this.rebuildCoopIfNeeded();
      if (this.coopGroup && this.coopGroup.userData.acFan) {
        this.coopGroup.userData.acFan.rotation.x += dt * 10;
      }

      // Sync coop incubating eggs visually inside coop
      while (this.coopEggGroup.children.length > Math.min(4, d.coopEggs.length)) {
        this.coopEggGroup.remove(this.coopEggGroup.children[this.coopEggGroup.children.length - 1]);
      }
      while (this.coopEggGroup.children.length < Math.min(4, d.coopEggs.length)) {
        const idx = this.coopEggGroup.children.length;
        const em = Models3D.createEgg3D(THREE, 'cegg_' + idx);
        em.position.set(this.coopPos.x + (idx - 1.5) * 0.14, 0.20, this.coopPos.z + (idx % 2 - 0.5) * 0.12);
        this.coopEggGroup.add(em);
      }

      // Sync Chickens (auto-upgrades procedural fallback -> rigged GLB the instant its .glb finishes downloading!)
      const aliveChk = new Set();
      for (const c of d.chickens) {
        aliveChk.add(c.id);
        const wantModelKey = ModelLoader3DMod ? ModelLoader3DMod.getChickenModelKey(c) : 'chicken_sanhuang';
        const hasGLBNow = !!(this.modelLoader && this.modelLoader.has(wantModelKey));
        const keySig = `${c.breed}_${c.gender}_${c.isChick}_${hasGLBNow ? 'glb' : 'proc'}`;
        let mesh = this.chickenMeshes.get(c.id);
        if (!mesh || mesh.userData.sig !== keySig) {
          if (mesh) this.scene.remove(mesh);
          mesh = Models3D.createChicken3D(THREE, this.textures, c, this.modelLoader);
          mesh.userData.sig = keySig;
          this.scene.add(mesh);
          this.chickenMeshes.set(c.id, mesh);
        }
        const wp = c.action === 'brood' ? this.coopPos : this.yardToWorld(c.nx, c.ny);
        const prevX = mesh.position.x;
        const prevZ = mesh.position.z;
        mesh.position.x = wp.x;
        mesh.position.z = wp.z;
        const targetY = c.action === 'brood' ? 0.15 : this.getYardSurfaceY(wp.x, wp.z);
        mesh.position.y += (targetY - mesh.position.y) * Math.min(1, dt * 18);

        // Smooth 360° heading rotation based on true movement vector!
        const mvx = wp.x - prevX;
        const mvz = wp.z - prevZ;
        if (Math.hypot(mvx, mvz) > 0.001) {
          const desiredYaw = Math.atan2(mvx, mvz);
          let diff = desiredYaw - mesh.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          mesh.rotation.y += diff * Math.min(1, dt * 8);
        }
        Models3D.animateChicken3D(mesh, c, time, dt);
      }
      for (const [id, mesh] of this.chickenMeshes.entries()) {
        if (!aliveChk.has(id)) {
          this.scene.remove(mesh);
          this.chickenMeshes.delete(id);
        }
      }

      // Sync Courtyard Rural Dog (auto-upgrades to rigged dog_rural.glb once loaded!)
      if (d.dog.owned) {
        const hasDogGLB = this.modelLoader && this.modelLoader.has('dog_rural');
        if (!this.dogMesh || (!this.dogMesh.userData.isGLB && hasDogGLB)) {
          if (this.dogMesh) this.scene.remove(this.dogMesh);
          this.dogMesh = Models3D.createDog3D(THREE, this.modelLoader);
          this.scene.add(this.dogMesh);
        }
        const wp = this.yardToWorld(d.dog.nx, d.dog.ny);
        const mvx = wp.x - this.dogMesh.position.x;
        const mvz = wp.z - this.dogMesh.position.z;
        const dogY = this.getYardSurfaceY(wp.x, wp.z);
        this.dogMesh.position.set(wp.x, dogY, wp.z);
        if (Math.hypot(mvx, mvz) > 0.001) {
          const desired = Math.atan2(mvx, mvz);
          let diff = desired - this.dogMesh.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.dogMesh.rotation.y += diff * Math.min(1, dt * 9);
        }
        Models3D.animateDog3D(this.dogMesh, d.dog, time, dt);
      } else if (this.dogMesh) {
        this.scene.remove(this.dogMesh);
        this.dogMesh = null;
      }

      // Sync Courtyard Cat (auto-upgrades from fallback to cat.glb once loaded!)
      if (d.cat) {
        const hasCatGLB = this.modelLoader && this.modelLoader.has('cat');
        if (!this.catMesh || (!this.catMesh.userData.isGLB && hasCatGLB)) {
          if (this.catMesh) this.scene.remove(this.catMesh);
          this.catMesh = Models3D.createCat3D(THREE, this.modelLoader);
          this.scene.add(this.catMesh);
        }
        const cat = d.cat;
        const groundY = (cat.zone === 'yard' && cat.action !== 'jump')
          ? this.getYardSurfaceY(cat.x, cat.z)
          : (cat.zone === 'outside' ? -0.05 : cat.y);
        this.catMesh.position.set(cat.x, groundY, cat.z);
        let diff = (cat.yaw || 0) - this.catMesh.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.catMesh.rotation.y += diff * Math.min(1, dt * 8);
        Models3D.animateCat3D(this.catMesh, cat, time, dt);
      }

      // Sync Yard Eggs
      const aliveEgg = new Set();
      for (const e of d.yardEggs) {
        aliveEgg.add(e.id);
        let m = this.eggMeshes.get(e.id);
        if (!m) {
          m = Models3D.createEgg3D(THREE, e.id);
          this.scene.add(m);
          this.eggMeshes.set(e.id, m);
        }
        const wp = this.yardToWorld(e.nx, e.ny);
        m.position.set(wp.x, this.getYardSurfaceY(wp.x, wp.z) + 0.01 + Math.sin(time * 3 + wp.x) * 0.01, wp.z);
      }
      for (const [id, m] of this.eggMeshes.entries()) {
        if (!aliveEgg.has(id)) { this.scene.remove(m); this.eggMeshes.delete(id); }
      }

      // Sync Poops
      const alivePoop = new Set();
      for (const p of d.poops) {
        alivePoop.add(p.id);
        let m = this.poopMeshes.get(p.id);
        if (!m) {
          m = Models3D.createPoop3D(THREE, p.id);
          this.scene.add(m);
          this.poopMeshes.set(p.id, m);
        }
        const wp = this.yardToWorld(p.nx, p.ny);
        m.position.set(wp.x, this.getYardSurfaceY(wp.x, wp.z), wp.z);
      }
      for (const [id, m] of this.poopMeshes.entries()) {
        if (!alivePoop.has(id)) { this.scene.remove(m); this.poopMeshes.delete(id); }
      }

      // Sync Grass Patches (upgrade automatically to Poly Haven 3D grass_clump.glb & keep off the bluestone path!)
      const aliveGrass = new Set();
      for (const g of d.grassPatches) {
        aliveGrass.add(g.id);
        let m = this.grassMeshes.get(g.id);
        if (!m || (!m.userData.isGLB && this.modelLoader && this.modelLoader.has('grass_clump'))) {
          if (m) this.scene.remove(m);
          m = Models3D.createGrass3D(THREE, g.id, this.textures, this.modelLoader);
          this.scene.add(m);
          this.grassMeshes.set(g.id, m);
        }
        const wp = this.yardToWorld(g.nx, g.ny);
        const gx = Math.abs(wp.x) < 1.25 ? (wp.x >= 0 ? 1.45 : -1.45) : wp.x;
        const sc = 0.65 + 0.35 * (g.bites / (g.maxBites || 5));
        m.position.set(gx, 0, wp.z);
        m.scale.set(sc, sc, sc);
      }
      for (const [id, m] of this.grassMeshes.entries()) {
        if (!aliveGrass.has(id)) { this.scene.remove(m); this.grassMeshes.delete(id); }
      }

      // Sync Bugs
      const aliveBugs = new Set();
      for (const b of d.bugs) {
        aliveBugs.add(b.id);
        let m = this.bugMeshes.get(b.id);
        if (!m) {
          m = Models3D.createBug3D(THREE, b);
          this.scene.add(m);
          this.bugMeshes.set(b.id, m);
        }
        const wp = this.yardToWorld(b.nx, b.ny);
        const hop = b.type === 'grasshopper' ? Math.abs(Math.sin(b.hopPhase)) * 0.22 : 0;
        m.position.set(wp.x, this.getYardSurfaceY(wp.x, wp.z) + hop, wp.z);
      }
      for (const [id, m] of this.bugMeshes.entries()) {
        if (!aliveBugs.has(id)) { this.scene.remove(m); this.bugMeshes.delete(id); }
      }

      // Sync Planted Wildflower Clusters (玩家在院内空地撒花籽种出的野花!)
      if (!this.flowerMeshes) this.flowerMeshes = new Map();
      const aliveFlowers = new Set();
      for (const f of (d.flowers || [])) {
        aliveFlowers.add(f.id);
        let m = this.flowerMeshes.get(f.id);
        if (!m) {
          m = Models3D.createFlowerCluster3D(THREE, f);
          this.scene.add(m);
          this.flowerMeshes.set(f.id, m);
        }
        m.position.set(f.x, this.getYardSurfaceY(f.x, f.z), f.z);
        const seed = m.userData.swaySeed || 0;
        m.rotation.z = Math.sin(time * 1.8 + seed) * 0.06;
        m.rotation.x = Math.cos(time * 1.4 + seed) * 0.04;
      }
      for (const [id, m] of this.flowerMeshes.entries()) {
        if (!aliveFlowers.has(id)) { this.scene.remove(m); this.flowerMeshes.delete(id); }
      }
    }

    update(dt, time) {
      const weather = this.state.data.weather || 'sunny';

      // Weather lighting, sky dome, rain & snowfall
      if (this.skyDome) this.skyDome.visible = weather !== 'rain' && weather !== 'snow';
      if (this.postfx) this.postfx.setWeather(weather === 'snow' ? 'breeze' : weather);
      if (this.bakedMaterials && this.bakedMaterials.length) {
        const weatherMult = weather === 'rain' ? 0.50 : (weather === 'snow' ? 0.84 : (weather === 'breeze' ? 0.96 : 1.04));
        for (const bm of this.bakedMaterials) {
          const val = (bm.userData && bm.userData.baseLmIntensity ? bm.userData.baseLmIntensity : 1.40) * weatherMult;
          if (bm.lightMap) bm.lightMapIntensity = val;
          if (bm.userData && bm.userData.uWorldLmIntensity) bm.userData.uWorldLmIntensity.value = val;
        }
      }
      if (weather === 'rain') {
        if (this.scene.background && this.scene.background.set) this.scene.background.set('#7A8E9C');
        if (this.scene.fog) { this.scene.fog.color.set('#8DA0AC'); this.scene.fog.density = 0.011; }
        this.sunLight.intensity = 0.65;
        this.hemiLight.intensity = 0.85;
        if (this.groundBounceLight) this.groundBounceLight.intensity = 0.12;
        this.rainGroup.visible = true;
        if (this.snowGroup) this.snowGroup.visible = false;
        for (const rd of this.rainDrops) {
          rd.position.y -= dt * 13;
          rd.position.x -= dt * 1.4;
          if (rd.position.y < 0) {
            rd.position.y = 10 + Math.random() * 2;
            rd.position.x = (Math.random() - 0.5) * 34;
          }
        }
      } else if (weather === 'snow') {
        if (this.scene.background && this.scene.background.set) this.scene.background.set('#A8BDD0');
        if (this.scene.fog) { this.scene.fog.color.set('#CBDCEB'); this.scene.fog.density = 0.0082; }
        this.sunLight.intensity = 1.05;
        this.hemiLight.intensity = 0.78;
        if (this.groundBounceLight) this.groundBounceLight.intensity = 0.24;
        this.rainGroup.visible = false;
        if (this.snowGroup) {
          this.snowGroup.visible = true;
          for (const sf of this.snowFlakes) {
            const u = sf.userData;
            sf.position.y -= dt * u.speed;
            sf.position.x += Math.sin(time * 1.3 + u.phase) * dt * u.drift;
            sf.position.z += Math.cos(time * 1.0 + u.phase) * dt * (u.drift * 0.6);
            sf.rotation.x += dt * 1.2;
            sf.rotation.y += dt * 0.9;
            if (sf.position.y < 0) {
              sf.position.y = 10.5 + Math.random() * 2.5;
              sf.position.x = (Math.random() - 0.5) * 34;
              sf.position.z = (Math.random() - 0.5) * 34;
            }
          }
        }
      } else {
        if (this.scene.background && this.scene.background.set) this.scene.background.set(weather === 'breeze' ? '#5FA8E4' : '#6BB3EA');
        if (this.scene.fog) { this.scene.fog.color.set('#CFE5F5'); this.scene.fog.density = 0.0042; }
        this.sunLight.intensity = weather === 'breeze' ? 1.56 : 1.68;
        this.hemiLight.intensity = 0.44;
        if (this.groundBounceLight) this.groundBounceLight.intensity = 0.22;
        this.rainGroup.visible = false;
        if (this.snowGroup) this.snowGroup.visible = false;
      }

      // Player walking (from joystick / keyboard)
      const p = this.player;
      let moving = false;
      if (p.viewMode === 'walk') {
        let vx = 0, vz = 0;
        if (Math.abs(this.moveInput.forward) > 0.05 || Math.abs(this.moveInput.right) > 0.05) {
          p.targetX = null;
          p.targetZ = null;
          const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
          const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw);
          vx = (fx * this.moveInput.forward + rx * this.moveInput.right) * p.walkSpeed;
          vz = (fz * this.moveInput.forward + rz * this.moveInput.right) * p.walkSpeed;
        } else if (p.targetX !== null && p.targetZ !== null) {
          const dx = p.targetX - p.x;
          const dz = p.targetZ - p.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.16) {
            p.targetX = null;
            p.targetZ = null;
          } else {
            vx = (dx / dist) * p.walkSpeed;
            vz = (dz / dist) * p.walkSpeed;
          }
        }
        if (Math.hypot(vx, vz) > 0.05) {
          const nx = p.x + vx * dt;
          const nz = p.z + vz * dt;
          if (!this.isBlocked(nx, p.z)) p.x = nx;
          if (!this.isBlocked(p.x, nz)) p.z = nz;
          moving = true;
          p.stepBob += dt * 9.5;
        }
      }

      this.applyCamera();
      this.syncEntities(dt, time);

      // Animate unified GPU foliage wind shader + fine grass tufts + depth-shaded lake water ripples!
      if (this.grassWindUniforms) {
        this.grassWindUniforms.uTime.value = time;
        this.grassWindUniforms.uAmp.value = weather === 'breeze' ? 0.058 : (weather === 'rain' ? 0.048 : 0.026);
      }
      if (this.modelLoader && typeof this.modelLoader.updateWind === 'function') {
        this.modelLoader.updateWind(time, weather);
      }
      if (this.lakeUniforms) {
        this.lakeUniforms.uTime.value = time * (weather === 'breeze' ? 1.5 : (weather === 'rain' ? 1.8 : 1.0));
      }
      if (this.textures && this.textures.lakeWaterBump) {
        const rippleSpd = weather === 'breeze' ? 0.055 : (weather === 'rain' ? 0.075 : 0.028);
        this.textures.lakeWaterBump.offset.x = (time * rippleSpd) % 1;
        this.textures.lakeWaterBump.offset.y = (time * rippleSpd * 0.65) % 1;
      }

      // Red gate lanterns sway gently in the breeze
      if (this.gateLanterns) {
        const amp = weather === 'breeze' ? 0.10 : (weather === 'rain' ? 0.08 : 0.04);
        for (const l of this.gateLanterns) {
          const ph = l.userData.swayPhase || 0;
          l.rotation.z = Math.sin(time * 1.3 + ph) * amp;
          l.rotation.x = Math.sin(time * 0.9 + ph * 1.3) * amp * 0.6;
        }
      }

      // Gently drift mountain valley morning mist ribbons
      if (this.valleyMists) {
        for (const m of this.valleyMists) {
          m.userData.ang += dt * m.userData.speed;
          m.position.x = Math.cos(m.userData.ang) * m.userData.rad;
          m.position.z = Math.sin(m.userData.ang) * m.userData.rad;
          m.lookAt(0, m.position.y, 0);
        }
      }

      // Animate kitchen chimney smoke
      for (const sp of this.smokePuffs) {
        sp.userData.phase = (sp.userData.phase + dt * 0.16) % 1;
        const t = sp.userData.phase;
        sp.position.set(
          sp.userData.baseX + Math.sin(time + t * 5) * 0.25 + t * 0.6,
          sp.userData.baseY + t * 2.8,
          sp.userData.baseZ + Math.cos(time + t * 4) * 0.2
        );
        const s = 0.6 + t * 1.8;
        sp.scale.set(s, s * 0.8, s);
        sp.material.opacity = (1 - t) * 0.34;
      }

      // Animate flowing mountain spring water chute droplets
      for (const dr of this.springDrops) {
        dr.userData.t = (dr.userData.t + dt * 1.4) % 1;
        const t = dr.userData.t;
        dr.position.set(-8.2 + t * 0.75, 1.85 - t * t * 1.82, 1.2 + Math.sin(t * 9) * 0.05);
        if (t > 0.94 && Math.random() < 0.25) {
          this.spawnRipple(-7.45, 1.2);
        }
      }

      // Animate Koi Fish & Mandarin Ducks (swim peacefully, or rush to eat when player feeds!)
      if (this.feedTimer > 0) this.feedTimer -= dt;
      for (const koi of this.koiList) {
        if (koi.userData.mixer) koi.userData.mixer.update(dt);
        if (koi.userData.tailPivot) {
          koi.userData.tailPivot.rotation.y = Math.sin(time * (this.feedTimer > 0 ? 15 : 8) + koi.userData.orbitAng) * 0.45;
        } else if (koi.userData.glbInner) {
          koi.userData.glbInner.rotation.y = Math.sin(time * (this.feedTimer > 0 ? 12 : 6) + koi.userData.orbitAng) * 0.14;
        }
        let tx, tz;
        if (this.feedTimer > 0 && this.feedPoint) {
          tx = this.feedPoint.x + Math.cos(time * 2 + koi.userData.orbitAng) * 0.45;
          tz = this.feedPoint.z + Math.sin(time * 2 + koi.userData.orbitAng) * 0.45;
        } else {
          koi.userData.orbitAng += dt * koi.userData.speed;
          tx = this.pondCenter.x + Math.cos(koi.userData.orbitAng) * koi.userData.orbitRad;
          tz = this.pondCenter.z + Math.sin(koi.userData.orbitAng) * koi.userData.orbitRad * 1.25;
        }
        const dx = tx - koi.position.x;
        const dz = tz - koi.position.z;
        koi.position.x += dx * Math.min(1, dt * 1.8);
        koi.position.z += dz * Math.min(1, dt * 1.8);
        if (Math.hypot(dx, dz) > 0.01) koi.rotation.y = Math.atan2(dx, dz);
      }

      for (const duck of this.duckList) {
        if (duck.userData.mixer) duck.userData.mixer.update(dt);
        duck.userData.ang += dt * 0.22;
        const tx = (this.feedTimer > 0 && this.feedPoint)
          ? this.feedPoint.x + Math.cos(duck.userData.ang) * 0.65
          : this.pondCenter.x + Math.cos(duck.userData.ang) * duck.userData.rad;
        const tz = (this.feedTimer > 0 && this.feedPoint)
          ? this.feedPoint.z + Math.sin(duck.userData.ang) * 0.65
          : this.pondCenter.z + Math.sin(duck.userData.ang) * duck.userData.rad * 1.15;
        const dx = tx - duck.position.x;
        const dz = tz - duck.position.z;
        duck.position.x += dx * Math.min(1, dt * 1.1);
        duck.position.z += dz * Math.min(1, dt * 1.1);
        duck.position.y = 0.02 + Math.sin(time * 2.5 + duck.userData.ang) * 0.015;
        if (Math.hypot(dx, dz) > 0.01) duck.rotation.y = Math.atan2(dx, dz);
      }

      // Animate fluttering 3D butterflies (hidden in rain & snow)
      for (const bf of this.butterflies) {
        bf.visible = weather !== 'rain' && weather !== 'snow';
        if (!bf.visible) continue;
        const ph = bf.userData.phase;
        const nx = bf.userData.baseX + Math.sin(time * 0.55 + ph) * 2.2;
        const ny = 1.05 + Math.sin(time * 2.1 + ph) * 0.34;
        const nz = bf.userData.baseZ + Math.cos(time * 0.48 + ph) * 2.0;
        const vx = nx - bf.position.x;
        const vz = nz - bf.position.z;
        bf.position.set(nx, ny, nz);
        if (Math.hypot(vx, vz) > 0.0005) {
          bf.rotation.y = Math.atan2(vx, vz);
        }
        if (bf.userData.isGLB && bf.userData.glbNode) {
          bf.userData.glbNode.rotation.z = Math.sin(time * 3.2 + ph) * 0.14;
        } else {
          const flap = Math.sin(time * 16 + ph) * 0.85;
          bf.userData.lw.rotation.y = flap;
          bf.userData.rw.rotation.y = -flap;
        }
      }

      // Animate water ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.userData.age += dt;
        const pAge = r.userData.age / r.userData.maxAge;
        if (pAge >= 1) {
          this.scene.remove(r);
          this.ripples.splice(i, 1);
        } else {
          const sc = 1 + pAge * 4.5;
          r.scale.set(sc, sc, 1);
          r.material.opacity = (1 - pAge) * 0.65;
        }
      }
    }

    render() {
      if (this.postfx) {
        this.postfx.render(this.scene, this.camera);
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    }

    // Project 3D world positions to 2D screen coordinates for crisp floating name tags & speech bubbles
    project3D(x, y, z) {
      const v = new this.THREE.Vector3(x, y, z);
      v.project(this.camera);
      if (v.z > 1) return null; // behind camera
      return {
        x: (v.x * 0.5 + 0.5) * this.viewWidth,
        y: (-v.y * 0.5 + 0.5) * this.viewHeight
      };
    }

    getProjectedLabels() {
      const labels = [];
      const d = this.state.data;
      for (const c of d.chickens) {
        const m = this.chickenMeshes.get(c.id);
        if (!m) continue;
        const hOff = c.isChick ? 0.42 : (c.gender === 'rooster' ? 0.85 : 0.72);
        const pt = this.project3D(m.position.x, m.position.y + hOff, m.position.z);
        if (pt) {
          labels.push({
            kind: 'chicken',
            x: pt.x,
            y: pt.y,
            name: c.name + (c.isChick ? '(小)' : ''),
            happiness: c.happiness,
            bubble: c.bubble,
            brooding: c.action === 'brood'
          });
        }
      }
      if (d.dog.owned && this.dogMesh) {
        const pt = this.project3D(this.dogMesh.position.x, 0.85, this.dogMesh.position.z);
        if (pt) {
          labels.push({ kind: 'dog', x: pt.x, y: pt.y, name: d.dog.name, bubble: d.dog.bubble });
        }
      }
      if (d.cat && this.catMesh) {
        const pt = this.project3D(this.catMesh.position.x, this.catMesh.position.y + 0.56, this.catMesh.position.z);
        if (pt && d.cat.bubble) {
          labels.push({ kind: 'cat', x: pt.x, y: pt.y, name: '', bubble: d.cat.bubble });
        }
      }
      // Per user preference: zero floating labels above courtyard plants/food (persimmon tree, garden, etc.) — players explore naturally!
      return labels;
    }

    isNearPond() {
      return false;
    }
  }

  const World3DModule = { World3D };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = World3DModule;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.world3d = World3DModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
