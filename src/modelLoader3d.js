(function (globalScope) {
  'use strict';

  // Target courtyard calibration specs for all 25 Hunyuan 3D .glb assets
  // Drop any matching `<key>.glb` into `assets/models/` and refresh to hot-swap automatically!
  const MODEL_SPECS = {
    // 6 Breeds + Rooster + Chick + Dog + Cat (calibrated realistic rural proportions: Dog 0.72 > Cat 0.50 > Rooster 0.48 > Hen 0.42 > Chick 0.19)
    chicken_sanhuang: { fitAxis: 'height', targetSize: 0.42, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.08 },
    chicken_wenchang: { fitAxis: 'height', targetSize: 0.42, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.08 },
    chicken_qingyuan: { fitAxis: 'height', targetSize: 0.40, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.08 },
    chicken_taihe:    { fitAxis: 'height', targetSize: 0.39, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.72, maxMetalness: 0.06 },
    chicken_xianju:   { fitAxis: 'height', targetSize: 0.40, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.08 },
    chicken_luhua:    { fitAxis: 'height', targetSize: 0.43, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.08 },
    chicken_rooster:  { fitAxis: 'height', targetSize: 0.48, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.52, maxMetalness: 0.14 },
    chick_fluffy:     { fitAxis: 'height', targetSize: 0.19, autoAlignLongAxis: true, autoRig: 'chicken', shadowCast: true, shadowReceive: true, roughnessMin: 0.74, maxMetalness: 0.05 },
    dog_rural:        { fitAxis: 'height', targetSize: 0.72, autoAlignLongAxis: true, shadowCast: true, shadowReceive: true, roughnessMin: 0.66, maxMetalness: 0.08 },
    cat:              { fitAxis: 'height', targetSize: 0.50, autoAlignLongAxis: true, shadowCast: true, shadowReceive: true, roughnessMin: 0.68, maxMetalness: 0.06 },
    koi_fish:         { fitAxis: 'maxDim', targetSize: 0.58, autoAlignLongAxis: true, yOffset: -0.04, shadowCast: false, shadowReceive: true, roughnessMin: 0.20, maxMetalness: 0.16 },
    mandarin_duck:    { fitAxis: 'maxDim', targetSize: 0.52, autoAlignLongAxis: true, yOffset: -0.05, shadowCast: true, shadowReceive: false, roughnessMin: 0.52, maxMetalness: 0.12 },

    // Dynamic Upgradeable Chicken Coops + Warehouse
    coop_straw:       { fitAxis: 'maxDim', targetSize: 1.32, shadowCast: true, shadowReceive: true, roughnessMin: 0.76, maxMetalness: 0.05 },
    coop_wood:        { fitAxis: 'maxDim', targetSize: 2.45, shadowCast: true, shadowReceive: true, roughnessMin: 0.70, maxMetalness: 0.08 },
    coop_tile:        { fitAxis: 'maxDim', targetSize: 2.95, shadowCast: true, shadowReceive: true, roughnessMin: 0.64, maxMetalness: 0.10 },
    coop_tile_2f:     { fitAxis: 'maxDim', targetSize: 3.45, shadowCast: true, shadowReceive: true, roughnessMin: 0.64, maxMetalness: 0.10 },
    warehouse:        { fitAxis: 'maxDim', targetSize: 4.65, shadowCast: true, shadowReceive: true, roughnessMin: 0.70, maxMetalness: 0.10 },

    // Courtyard Landmarks, CC0 Poly Haven Rural Props & CC0 Vegetable Garden Assets
    main_house:       { fitAxis: 'width',  targetSize: 12.2, shadowCast: true, shadowReceive: true, roughnessMin: 0.68, maxMetalness: 0.10 },
    gate_house:       { fitAxis: 'width',  targetSize: 5.45, shadowCast: true, shadowReceive: true, roughnessMin: 0.42, maxMetalness: 0.85 },
    // Gate outer-side decor (Sketchfab CC-BY scans: drop stone_lion.glb / red_lantern.glb into assets/models/)
    stone_lion:       { fitAxis: 'height', targetSize: 1.08, shadowCast: true, shadowReceive: true, roughnessMin: 0.82, maxMetalness: 0.04 },
    red_lantern:      { fitAxis: 'height', targetSize: 0.62, shadowCast: true, shadowReceive: false, roughnessMin: 0.55, maxMetalness: 0.30 },
    kitchen:          { fitAxis: 'maxDim', targetSize: 7.40, shadowCast: true, shadowReceive: true, roughnessMin: 0.68, maxMetalness: 0.10 },
    firewood_shed:    { fitAxis: 'height', targetSize: 2.25, shadowCast: true, shadowReceive: true, roughnessMin: 0.76, maxMetalness: 0.05 },
    brick_chimney:    { fitAxis: 'height', targetSize: 4.35, shadowCast: true, shadowReceive: true, roughnessMin: 0.80, maxMetalness: 0.05 },
    neighbor_house:   { fitAxis: 'height', targetSize: 5.40, shadowCast: true, shadowReceive: true, roughnessMin: 0.72, maxMetalness: 0.08 },
    pavilion:         { fitAxis: 'maxDim', targetSize: 5.40, shadowCast: true, shadowReceive: true, roughnessMin: 0.64, maxMetalness: 0.12 },
    corridor_module:  { fitAxis: 'maxDim', targetSize: 4.80, shadowCast: true, shadowReceive: true, roughnessMin: 0.64, maxMetalness: 0.10 },
    persimmon_tree:   { fitAxis: 'height', targetSize: 6.20, windShader: true, windAmp: 0.55, shadowCast: true, shadowReceive: true, roughnessMin: 0.66, maxMetalness: 0.06 },
    bamboo_clump:     { fitAxis: 'height', targetSize: 5.10, yOffset: -0.28, windShader: true, windAmp: 1.0, shadowCast: true, shadowReceive: false, roughnessMin: 0.56, maxMetalness: 0.08 },
    water_vat:        { fitAxis: 'height', targetSize: 0.96, shadowCast: true, shadowReceive: true, roughnessMin: 0.24, maxMetalness: 0.18 },
    pond_rock:        { fitAxis: 'maxDim', targetSize: 1.45, shadowCast: true, shadowReceive: true, roughnessMin: 0.78, maxMetalness: 0.06 },
    stone_path:       { fitAxis: 'shortHorizontal', targetSize: 1.92, autoAlignLongAxis: true, shadowCast: false, shadowReceive: true, roughnessMin: 0.76, maxMetalness: 0.05, yOffset: -0.005 },
    yard_ground:      { fitAxis: 'width', targetSize: 24.4, alignTop: true, shadowCast: false, shadowReceive: true, roughnessMin: 0.88, maxMetalness: 0.02, yOffset: -0.003 },
    yard_wall:        { fitAxis: 'height', targetSize: 2.95, shadowCast: true, shadowReceive: true, roughnessMin: 0.72, maxMetalness: 0.06 },
    butterfly:        { fitAxis: 'maxDim', targetSize: 0.24, wingFlapShader: true, shadowCast: true, shadowReceive: false, roughnessMin: 0.42, maxMetalness: 0.08 },
    wooden_ladder:    { fitAxis: 'height', targetSize: 1.95, shadowCast: true, shadowReceive: true, roughnessMin: 0.74, maxMetalness: 0.05 },
    clay_pot:         { fitAxis: 'height', targetSize: 0.36, shadowCast: true, shadowReceive: true, roughnessMin: 0.78, maxMetalness: 0.04 },
    wooden_bucket:    { fitAxis: 'height', targetSize: 0.44, shadowCast: true, shadowReceive: true, roughnessMin: 0.70, maxMetalness: 0.14 },
    fern_clump:       { fitAxis: 'maxDim', targetSize: 0.96, windShader: true, windAmp: 0.28, shadowCast: true, shadowReceive: true, roughnessMin: 0.70, maxMetalness: 0.04 },
    grass_clump:      { fitAxis: 'maxDim', targetSize: 0.62, windShader: true, windAmp: 0.22, shadowCast: false, shadowReceive: true, roughnessMin: 0.78, maxMetalness: 0.04 },
    weed_clump:       { fitAxis: 'maxDim', targetSize: 0.54, windShader: true, windAmp: 0.18, shadowCast: false, shadowReceive: true, roughnessMin: 0.74, maxMetalness: 0.04 },
    bamboo_fence:     { fitAxis: 'height', targetSize: 1.06, shadowCast: true, shadowReceive: true, roughnessMin: 0.72, maxMetalness: 0.05 },
    veg_cabbage:      { fitAxis: 'height', targetSize: 0.34, shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.04 },
    veg_bokchoy:      { fitAxis: 'height', targetSize: 0.32, shadowCast: true, shadowReceive: true, roughnessMin: 0.58, maxMetalness: 0.04 },
    veg_tomato:       { fitAxis: 'height', targetSize: 1.24, shadowCast: true, shadowReceive: true, roughnessMin: 0.64, maxMetalness: 0.04 },
    veg_pumpkin:      { fitAxis: 'maxDim', targetSize: 0.96, shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.04 },
    veg_radish:       { fitAxis: 'height', targetSize: 0.42, yOffset: -0.15, shadowCast: true, shadowReceive: true, roughnessMin: 0.62, maxMetalness: 0.04 },
    outer_tree_a:     { fitAxis: 'height', targetSize: 6.4, windShader: true, windAmp: 0.35, shadowCast: true, shadowReceive: true, roughnessMin: 0.72, maxMetalness: 0.04 },
    outer_tree_b:     { fitAxis: 'height', targetSize: 7.2, windShader: true, windAmp: 0.38, shadowCast: true, shadowReceive: true, roughnessMin: 0.72, maxMetalness: 0.04 },
    outer_shrub:      { fitAxis: 'height', targetSize: 1.45, windShader: true, windAmp: 0.22, shadowCast: true, shadowReceive: true, roughnessMin: 0.76, maxMetalness: 0.04 }
  };

  class ModelLoader3D {
    constructor(THREE, onModelReady) {
      this.THREE = THREE;
      this.onModelReady = onModelReady || function () {};
      this.loader = (THREE && typeof THREE.GLTFLoader === 'function') ? new THREE.GLTFLoader() : null;
      this.templates = new Map(); // key -> { wrapper, animations, spec, stats }
      this.loading = new Set();
      this.baseDir = './assets/models/';
      this.overrides = {};
      this.windUniforms = {
        uWindTime: { value: 0 },
        uWindStrength: { value: 0.85 }
      };
    }

    updateWind(time, weather) {
      this.windUniforms.uWindTime.value = time;
      this.windUniforms.uWindStrength.value = weather === 'breeze' ? 1.65 : (weather === 'rain' ? 1.25 : 0.75);
    }

    has(key) {
      return this.templates.has(key);
    }

    getLoadedKeys() {
      return Array.from(this.templates.keys());
    }

    // Report preload progress of core courtyard hero models while player is on the name-entry screen
    getHeroPreloadProgress() {
      const heroKeys = [
        'chicken_sanhuang', 'cat', 'dog_rural', 'coop_straw',
        'gate_house', 'persimmon_tree', 'main_house', 'kitchen'
      ];
      let loaded = 0;
      for (const k of heroKeys) {
        if (this.templates.has(k)) loaded++;
      }
      return { loaded, total: heroKeys.length, ready: loaded >= heroKeys.length };
    }

    // Auto-discover any .glb files dropped into assets/models/ (zero 404 console spam!)
    scanAndLoadAll() {
      if (!this.loader) return Promise.resolve([]);

      // 1. WeChat Mini Game native filesystem discovery
      if (typeof wx !== 'undefined' && typeof wx.getFileSystemManager === 'function' && typeof window === 'undefined') {
        try {
          const fs = wx.getFileSystemManager();
          const files = fs.readdirSync('assets/models') || [];
          const glbs = files.filter(f => /\.(glb|gltf)$/i.test(f));
          glbs.forEach(f => this.loadLocalWxFile(f));
          return Promise.resolve(glbs);
        } catch (e) {
          return Promise.resolve([]);
        }
      }

      // 2. Static-server friendly manifest.json FIRST with 3-wave mobile priority queue (Hero animals & buildings load FIRST!)
      if (typeof fetch === 'function') {
        return fetch(this.baseDir + 'manifest.json?v=65', { cache: 'default' })
          .then(res => (res.ok ? res.json() : null))
          .then(manifest => {
            if (manifest && Array.isArray(manifest.models) && manifest.models.length > 0) {
              if (manifest.overrides && typeof manifest.overrides === 'object') {
                this.overrides = manifest.overrides;
              }
              this.loadWithPriorityQueue(manifest.models);
              return manifest.models;
            }
            return fetch(this.baseDir, { cache: 'no-store' })
              .then(res => (res.ok ? res.text() : ''))
              .then(html => {
                if (!html) return [];
                const found = [];
                const re = /href="([^"]+\.(?:glb|gltf))"/gi;
                let m;
                while ((m = re.exec(html)) !== null) {
                  const rawName = decodeURIComponent(m[1]).split('/').pop();
                  if (!rawName || rawName.startsWith('.')) continue;
                  found.push(rawName);
                }
                this.loadWithPriorityQueue(found);
                return found;
              });
          })
          .catch(() => []);
      }

      return Promise.resolve([]);
    }

    // Load hero animals (chicken, cat, dog) & key courtyard landmarks FIRST with bounded concurrency (4 at a time)
    // so mobile phones on overseas GitHub Pages render realistic 3D animals within seconds!
    loadWithPriorityQueue(files) {
      const heroOrder = [
        'chicken_sanhuang.glb', 'cat.glb', 'dog_rural.glb', 'coop_straw.glb',
        'gate_house.glb', 'persimmon_tree.glb', 'main_house.glb', 'kitchen.glb',
        'stone_path.glb', 'bamboo_fence.glb', 'stone_lion.glb', 'red_lantern.glb',
        'chicken_wenchang.glb', 'chicken_rooster.glb', 'chick_fluffy.glb',
        'chicken_luhua.glb', 'chicken_qingyuan.glb', 'chicken_taihe.glb', 'chicken_xianju.glb'
      ];
      const rank = (fn) => {
        const idx = heroOrder.indexOf(fn.toLowerCase());
        return idx === -1 ? 100 : idx;
      };
      const queue = files.slice().sort((a, b) => rank(a) - rank(b));
      let active = 0;
      const maxConc = 6;
      const pump = () => {
        while (active < maxConc && queue.length > 0) {
          const nextFile = queue.shift();
          active++;
          this.loadBrowserFile(nextFile, () => {
            active--;
            pump();
          });
        }
      };
      pump();
    }

    loadBrowserFile(filename, onDone) {
      const key = filename.replace(/\.(glb|gltf)$/i, '').toLowerCase();
      if (this.templates.has(key) || this.loading.has(key)) {
        if (onDone) onDone();
        return;
      }
      this.loading.add(key);
      // Use stable cache version (?v=65) instead of Date.now() so mobile phones cache all 3D models cleanly!
      const url = this.baseDir + encodeURIComponent(filename) + '?v=65';
      this.loader.load(
        url,
        (gltf) => {
          this.loading.delete(key);
          this.registerGLTF(key, gltf, filename);
          if (onDone) onDone();
        },
        undefined,
        (err) => {
          this.loading.delete(key);
          console.warn('[ModelLoader3D] Failed to load ' + filename, err);
          if (onDone) onDone();
        }
      );
    }

    loadLocalWxFile(filename) {
      const key = filename.replace(/\.(glb|gltf)$/i, '').toLowerCase();
      if (this.templates.has(key) || this.loading.has(key)) return;
      this.loading.add(key);
      try {
        const fs = wx.getFileSystemManager();
        fs.readFile({
          filePath: 'assets/models/' + filename,
          success: (res) => {
            this.loader.parse(
              res.data,
              'assets/models/',
              (gltf) => {
                this.loading.delete(key);
                this.registerGLTF(key, gltf, filename);
              },
              () => { this.loading.delete(key); }
            );
          },
          fail: () => { this.loading.delete(key); }
        });
      } catch (e) {
        this.loading.delete(key);
      }
    }

    registerGLTF(key, gltf, filename) {
      const THREE = this.THREE;
      const baseSpec = MODEL_SPECS[key] || { fitAxis: 'height', targetSize: 1.0, shadowCast: true, shadowReceive: true };
      const ov = (this.overrides && this.overrides[key]) || {};
      const spec = Object.assign({}, baseSpec, ov);

      const rawScene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!rawScene) return;

      let triCount = 0;
      let meshCount = 0;

      // Polish PBR materials & shadow flags so Hunyuan 3D exports look rich under sunlight + sky IBL
      rawScene.traverse((child) => {
        if (!child.isMesh) return;
        meshCount++;
        if (child.geometry) {
          const idx = child.geometry.index;
          const pos = child.geometry.attributes && child.geometry.attributes.position;
          triCount += idx ? Math.round(idx.count / 3) : (pos ? Math.round(pos.count / 3) : 0);
        }
        child.castShadow = spec.shadowCast !== false;
        child.receiveShadow = spec.shadowReceive !== false;

        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          if (!mat) continue;
          if (mat.map && THREE.sRGBEncoding) mat.map.encoding = THREE.sRGBEncoding;
          if (mat.emissiveMap && THREE.sRGBEncoding) mat.emissiveMap.encoding = THREE.sRGBEncoding;
          if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
            if (!mat.roughnessMap && spec.roughnessMin != null) {
              mat.roughness = Math.max(spec.roughnessMin, mat.roughness != null ? mat.roughness : 0.75);
            }
            if (!mat.metalnessMap && spec.maxMetalness != null && mat.metalness != null) {
              mat.metalness = Math.min(mat.metalness, spec.maxMetalness);
            }
            mat.envMapIntensity = spec.envMapIntensity != null ? spec.envMapIntensity : 0.92;
          }
          mat.needsUpdate = true;
        }
      });

      // Normalize scale, center X/Z, snap min.y = 0, and align forward (+Z)
      rawScene.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(rawScene);
      const rawSize = new THREE.Vector3();
      const rawCenter = new THREE.Vector3();
      rawBox.getSize(rawSize);
      rawBox.getCenter(rawCenter);

      // Attach GPU foliage vertex wind shader (roots stay 100% locked in ground; upper canopy & leaves sway independently!)
      if (spec.windShader) {
        const minY = rawBox.min.y;
        const height = Math.max(0.01, rawSize.y);
        const amp = spec.windAmp != null ? spec.windAmp : 1.0;
        const windUniforms = this.windUniforms;
        const patchedMats = new Set();
        rawScene.traverse((child) => {
          if (!child.isMesh) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (!mat || patchedMats.has(mat)) continue;
            patchedMats.add(mat);
            mat.onBeforeCompile = (shader) => {
              shader.uniforms.uWindTime = windUniforms.uWindTime;
              shader.uniforms.uWindStrength = windUniforms.uWindStrength;
              shader.uniforms.uWindMinY = { value: minY };
              shader.uniforms.uWindHeight = { value: height };
              shader.uniforms.uWindAmp = { value: amp };
              shader.vertexShader =
                'uniform float uWindTime;\n' +
                'uniform float uWindStrength;\n' +
                'uniform float uWindMinY;\n' +
                'uniform float uWindHeight;\n' +
                'uniform float uWindAmp;\n' +
                shader.vertexShader;
              shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\n' +
                'float wHNorm = clamp((position.y - uWindMinY) / uWindHeight, 0.0, 1.0);\n' +
                'float wBend = pow(max(0.0, (wHNorm - 0.18) / 0.82), 2.1);\n' +
                'float wSway = sin(uWindTime * 1.45 + position.x * 2.2 + position.z * 1.9) * 0.022 * uWindStrength * uWindAmp;\n' +
                'float wFlutter = sin(uWindTime * 3.9 + position.x * 12.0 + position.y * 7.5 + position.z * 10.5) * 0.011 * uWindStrength * uWindAmp;\n' +
                'transformed.x += (wSway + wFlutter) * wBend * uWindHeight;\n' +
                'transformed.z += (wSway * 0.65 - wFlutter * 0.8) * wBend * uWindHeight;\n'
              );
            };
            mat.customProgramCacheKey = () => 'foliage_wind_' + key;
            mat.needsUpdate = true;
          }
        });
      }

      // Auto-orient elongated side-profile Hunyuan 3D animals (+X -> +Z)
      let autoRotY = 0;
      if (spec.rotY != null) {
        autoRotY = spec.rotY;
      } else if (spec.autoAlignLongAxis && rawSize.x > rawSize.z * 1.15) {
        // Side-view reference images facing right map head -> +X; rotate -90° around Y to face +Z
        autoRotY = -Math.PI / 2;
      }

      // Attach GPU symmetric butterfly wing-flap vertex shader (left & right wings hinge cleanly around thorax X=0!)
      if (spec.wingFlapShader) {
        const cx = rawCenter.x;
        const halfSpan = Math.max(0.05, rawSize.x * 0.5);
        const windUniforms = this.windUniforms;
        const patchedMats = new Set();
        rawScene.traverse((child) => {
          if (!child.isMesh) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (!mat || patchedMats.has(mat)) continue;
            patchedMats.add(mat);
            mat.side = THREE.DoubleSide;
            mat.onBeforeCompile = (shader) => {
              shader.uniforms.uWindTime = windUniforms.uWindTime;
              shader.uniforms.uWingCX = { value: cx };
              shader.uniforms.uWingHalfSpan = { value: halfSpan };
              shader.vertexShader =
                'uniform float uWindTime;\n' +
                'uniform float uWingCX;\n' +
                'uniform float uWingHalfSpan;\n' +
                shader.vertexShader;
              shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\n' +
                'float wRelX = position.x - uWingCX;\n' +
                'float wAbs = abs(wRelX);\n' +
                'float wMask = smoothstep(uWingHalfSpan * 0.08, uWingHalfSpan * 0.22, wAbs);\n' +
                'float wFlap = sin(uWindTime * 15.0) * 0.78 * wMask;\n' +
                'float wSign = wRelX >= 0.0 ? 1.0 : -1.0;\n' +
                'float wAng = wSign * wFlap;\n' +
                'float wC = cos(wAng); float wS = sin(wAng);\n' +
                'float wDz = transformed.z;\n' +
                'transformed.x = uWingCX + wRelX * wC - wDz * wS;\n' +
                'transformed.z = wRelX * wS + wDz * wC;\n'
              );
            };
            mat.customProgramCacheKey = () => 'butterfly_wing_flap';
            mat.needsUpdate = true;
          }
        });
      }

      // Compute uniform scale from target dimension
      let refDim = rawSize.y;
      if (spec.fitAxis === 'width') refDim = Math.max(rawSize.x, rawSize.z);
      else if (spec.fitAxis === 'shortHorizontal') refDim = Math.min(rawSize.x, rawSize.z);
      else if (spec.fitAxis === 'maxDim') refDim = Math.max(rawSize.x, rawSize.y, rawSize.z);
      const scale = (refDim > 1e-4 ? (spec.targetSize / refDim) : 1.0) * (spec.scaleMul || 1.0);

      // Automatic GPU 4-bone skeletal rigging (Body + LeftLeg + RightLeg + Neck/Head) BEFORE moving rawScene into inner!
      let rigTemplate = null;
      if (spec.autoRig === 'chicken' && (!gltf.animations || gltf.animations.length === 0) && THREE.SkinnedMesh && THREE.Bone && THREE.Skeleton) {
        rigTemplate = this.buildChickenRigTemplate(rawScene, rawBox, rawSize, rawCenter, scale, autoRotY, spec);
      }

      const pivot = new THREE.Group();
      pivot.name = 'glb_' + key;

      const inner = new THREE.Group();
      inner.add(rawScene);
      // Center X/Z; snap bottom (min.y=0) normally, or top surface (max.y=0) for ground slabs so feet never sink!
      const anchorY = spec.alignTop ? -rawBox.max.y : -rawBox.min.y;
      rawScene.position.set(-rawCenter.x, anchorY, -rawCenter.z);

      inner.scale.setScalar(scale);
      inner.rotation.y = autoRotY;
      if (spec.yOffset) inner.position.y += spec.yOffset;
      pivot.add(inner);

      const stats = {
        key,
        filename,
        meshes: meshCount,
        triangles: triCount,
        rawSize: { x: +rawSize.x.toFixed(3), y: +rawSize.y.toFixed(3), z: +rawSize.z.toFixed(3) },
        appliedScale: +scale.toFixed(4),
        appliedRotYDeg: Math.round((autoRotY * 180) / Math.PI),
        animations: (gltf.animations || []).length,
        autoRigged: !!rigTemplate
      };

      this.templates.set(key, {
        template: pivot,
        rigTemplate,
        animations: gltf.animations || [],
        spec,
        stats
      });

      if (typeof console !== 'undefined' && console.info) {
        console.info('[ModelLoader3D] Loaded ' + filename, stats);
      }

      this.onModelReady(key, stats);
    }

    // Automatically converts a static Hunyuan 3D chicken mesh into a GPU-skinned 4-bone rig:
    // Bone 0: Root/Body | Bone 1: Left Leg | Bone 2: Right Leg | Bone 3: Neck & Head
    buildChickenRigTemplate(rawScene, rawBox, rawSize, rawCenter, scale, autoRotY, spec) {
      const THREE = this.THREE;
      rawScene.updateMatrixWorld(true);

      const parts = [];
      rawScene.traverse((child) => {
        if (!child.isMesh || !child.geometry) return;
        const geo = child.geometry.clone();
        geo.applyMatrix4(child.matrixWorld);
        parts.push({ geo, mat: child.material });
      });
      if (parts.length === 0) return null;

      // Recompute exact unified bounding box in baked space
      const box = new THREE.Box3();
      const vTmp = new THREE.Vector3();
      for (const part of parts) {
        const pos = part.geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          vTmp.fromBufferAttribute(pos, i);
          box.expandByPoint(vTmp);
        }
      }
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const H = Math.max(1e-4, size.y);
      const forwardAxis = (size.x > size.z * 1.15) ? 'x' : 'z';
      const L = Math.max(1e-4, forwardAxis === 'x' ? size.x : size.z);
      const sideSpan = Math.max(1e-4, forwardAxis === 'x' ? size.z : size.x);
      const minFwd = forwardAxis === 'x' ? box.min.x : box.min.z;
      const centerSide = forwardAxis === 'x' ? center.z : center.x;

      // Measure actual left/right bare shin centers in lower 6%..14% height slice
      let lSumF = 0, lSumS = 0, lCnt = 0;
      let rSumF = 0, rSumS = 0, rCnt = 0;
      for (const part of parts) {
        const pos = part.geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
          const yn = (vy - box.min.y) / H;
          if (yn >= 0.06 && yn <= 0.14) {
            const fwd = forwardAxis === 'x' ? vx : vz;
            const side = forwardAxis === 'x' ? vz : vx;
            if (side < centerSide) { lSumF += fwd; lSumS += side; lCnt++; }
            else { rSumF += fwd; rSumS += side; rCnt++; }
          }
        }
      }

      // Hip pivot at drumstick joint (0.24*H) so legs swing in a crisp visible /\ scissors stride below belly!
      const hipY = box.min.y + 0.24 * H;
      const hipFwdL = lCnt > 0 ? (lSumF / lCnt) : (minFwd + 0.54 * L);
      const hipSideL = lCnt > 0 ? (lSumS / lCnt) : (centerSide - 0.22 * sideSpan);
      const hipFwdR = rCnt > 0 ? (rSumF / rCnt) : (minFwd + 0.54 * L);
      const hipSideR = rCnt > 0 ? (rSumS / rCnt) : (centerSide + 0.22 * sideSpan);
      const hipFwdAvg = (hipFwdL + hipFwdR) * 0.5;

      const neckFwd = minFwd + 0.67 * L;
      const neckY = box.min.y + 0.59 * H;

      const makeVec = (fwd, y, side) => forwardAxis === 'x'
        ? new THREE.Vector3(fwd, y, side)
        : new THREE.Vector3(side, y, fwd);

      const rootPos = new THREE.Vector3(center.x, box.min.y, center.z);
      const leftHipPos = makeVec(hipFwdL, hipY, hipSideL);
      const rightHipPos = makeVec(hipFwdR, hipY, hipSideR);
      const neckPos = makeVec(neckFwd, neckY, centerSide);

      const smoothstep = (e0, e1, x) => {
        const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
        return t * t * (3 - 2 * t);
      };

      // Assign smooth GPU skinIndex & skinWeight attributes to every vertex
      for (const part of parts) {
        const pos = part.geo.attributes.position;
        const count = pos.count;
        const skinIndices = new Uint16Array(count * 4);
        const skinWeights = new Float32Array(count * 4);

        for (let i = 0; i < count; i++) {
          const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
          const yn = (vy - box.min.y) / H;
          const fwd = forwardAxis === 'x' ? vx : vz;
          const side = forwardAxis === 'x' ? vz : vx;
          const fwdNorm = (fwd - minFwd) / L;
          const sideRel = side - centerSide;

          let wLeg = 0;
          if (yn <= 0.16) {
            wLeg = 1.0; // Rigid bare yellow shins & claws (zero toe distortion!)
          } else if (yn < 0.26) {
            const ty = 1.0 - smoothstep(0.16, 0.26, yn);
            const sideFade = smoothstep(0.02 * sideSpan, 0.10 * sideSpan, Math.abs(sideRel));
            const fwdFade = 1.0 - smoothstep(0.16 * L, 0.32 * L, Math.abs(fwd - hipFwdAvg));
            wLeg = ty * sideFade * fwdFade;
          }

          let wHead = 0;
          if (wLeg < 0.001 && yn >= 0.55 && fwdNorm >= 0.54) {
            wHead = smoothstep(0.55, 0.72, yn) * smoothstep(0.54, 0.68, fwdNorm);
          }

          const o = i * 4;
          if (wLeg > 0.001) {
            skinIndices[o] = sideRel < 0 ? 1 : 2;
            skinIndices[o + 1] = 0;
            skinWeights[o] = wLeg;
            skinWeights[o + 1] = 1.0 - wLeg;
          } else if (wHead > 0.001) {
            skinIndices[o] = 3;
            skinIndices[o + 1] = 0;
            skinWeights[o] = wHead;
            skinWeights[o + 1] = 1.0 - wHead;
          } else {
            skinIndices[o] = 0;
            skinWeights[o] = 1.0;
          }
        }

        part.geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        part.geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      }

      return {
        parts,
        center,
        minY: box.min.y,
        H,
        L,
        scale,
        autoRotY,
        yOffset: spec.yOffset || 0,
        shadowCast: spec.shadowCast !== false,
        shadowReceive: spec.shadowReceive !== false,
        forwardAxis,
        rootPos,
        leftHipLocal: leftHipPos.clone().sub(rootPos),
        rightHipLocal: rightHipPos.clone().sub(rootPos),
        neckLocal: neckPos.clone().sub(rootPos)
      };
    }

    instantiateRiggedChicken(key, rt) {
      const THREE = this.THREE;
      const pivot = new THREE.Group();
      pivot.name = 'glb_rig_' + key;

      const inner = new THREE.Group();
      inner.scale.setScalar(rt.scale);
      inner.rotation.y = rt.autoRotY;
      if (rt.yOffset) inner.position.y += rt.yOffset;
      pivot.add(inner);

      const rootBone = new THREE.Bone();
      rootBone.position.copy(rt.rootPos);
      const leftLegBone = new THREE.Bone();
      leftLegBone.position.copy(rt.leftHipLocal);
      const rightLegBone = new THREE.Bone();
      rightLegBone.position.copy(rt.rightHipLocal);
      const headBone = new THREE.Bone();
      headBone.position.copy(rt.neckLocal);
      rootBone.add(leftLegBone, rightLegBone, headBone);

      const skeleton = new THREE.Skeleton([rootBone, leftLegBone, rightLegBone, headBone]);

      // Bind primary skinned mesh with rootBone as direct child so matrixWorld stays exact when moving!
      const primary = rt.parts[0];
      const primaryMesh = new THREE.SkinnedMesh(primary.geo, primary.mat);
      primaryMesh.castShadow = rt.shadowCast;
      primaryMesh.receiveShadow = rt.shadowReceive;
      primaryMesh.frustumCulled = false;
      primaryMesh.add(rootBone);
      primaryMesh.updateMatrixWorld(true);
      primaryMesh.bind(skeleton);
      primaryMesh.position.set(-rt.center.x, -rt.minY, -rt.center.z);
      inner.add(primaryMesh);

      for (let i = 1; i < rt.parts.length; i++) {
        const extra = new THREE.SkinnedMesh(rt.parts[i].geo, rt.parts[i].mat);
        extra.castShadow = rt.shadowCast;
        extra.receiveShadow = rt.shadowReceive;
        extra.frustumCulled = false;
        extra.updateMatrixWorld(true);
        extra.bind(skeleton);
        extra.position.set(-rt.center.x, -rt.minY, -rt.center.z);
        inner.add(extra);
      }

      return {
        group: pivot,
        mixer: null,
        rig: {
          rootBone,
          leftLegBone,
          rightLegBone,
          headBone,
          rootRest: rt.rootPos.clone(),
          leftHipRest: rt.leftHipLocal.clone(),
          rightHipRest: rt.rightHipLocal.clone(),
          neckRest: rt.neckLocal.clone(),
          H: rt.H,
          L: rt.L || rt.H,
          forwardAxis: rt.forwardAxis
        }
      };
    }

    // Proper SkinnedMesh-aware clone (rebinds every cloned SkinnedMesh to its cloned Bone hierarchy!)
    cloneSkinnedGroup(source) {
      const THREE = this.THREE;
      const sourceLookup = new Map();
      const cloneLookup = new Map();
      const clone = source.clone(true);

      const walkPair = (src, dst) => {
        sourceLookup.set(dst, src);
        cloneLookup.set(src, dst);
        for (let i = 0; i < src.children.length; i++) {
          if (dst.children[i]) walkPair(src.children[i], dst.children[i]);
        }
      };
      walkPair(source, clone);

      clone.traverse((node) => {
        if (!node.isSkinnedMesh) return;
        const srcMesh = sourceLookup.get(node);
        if (!srcMesh || !srcMesh.skeleton) return;
        const clonedBones = srcMesh.skeleton.bones.map((b) => cloneLookup.get(b) || b);
        const inverses = srcMesh.skeleton.boneInverses.map((m) => m.clone());
        node.bind(new THREE.Skeleton(clonedBones, inverses), srcMesh.bindMatrix.clone());
        node.frustumCulled = false;
      });
      return clone;
    }

    // Clone a ready-to-use normalized 3D Group instance (with Blender 14-bone Skeletal AnimationMixer OR GPU auto-rig)
    instantiate(key) {
      const entry = this.templates.get(key);
      if (!entry) return null;
      if (entry.rigTemplate) {
        const rigged = this.instantiateRiggedChicken(key, entry.rigTemplate);
        rigged.spec = entry.spec;
        rigged.stats = entry.stats;
        return rigged;
      }
      const hasAnims = !!(entry.animations && entry.animations.length > 0);
      const clone = hasAnims ? this.cloneSkinnedGroup(entry.template) : entry.template.clone(true);
      const THREE = this.THREE;
      let mixer = null;
      let actions = null;
      if (hasAnims && THREE.AnimationMixer) {
        mixer = new THREE.AnimationMixer(clone);
        actions = {};
        for (const clip of entry.animations) {
          const nm = (clip.name || '').toLowerCase();
          const act = mixer.clipAction(clip);
          if (nm.indexOf('walk') !== -1) actions.walk = act;
          else if (nm.indexOf('run') !== -1) actions.run = act;
          else if (nm.indexOf('peck') !== -1) actions.peck = act;
          else if (nm.indexOf('rest') !== -1) actions.rest = act;
          else if (nm.indexOf('stretch') !== -1) actions.stretch = act;
          else if (nm.indexOf('yawn') !== -1) actions.yawn = act;
          else if (nm.indexOf('shake') !== -1) actions.shake = act;
          else if (nm.indexOf('wag') !== -1) actions.wag = act;
          else if (nm.indexOf('crouch') !== -1) actions.crouch = act;
          else if (nm.indexOf('jump') !== -1) actions.jump = act;
          else if (nm.indexOf('idle') !== -1) actions.idle = act;
          else if (!actions.idle) actions.idle = act;
        }
        const firstAct = actions.idle || actions.walk || mixer.clipAction(entry.animations[0]);
        if (firstAct) firstAct.play();
      }
      return { group: clone, mixer, actions, rig: null, spec: entry.spec, stats: entry.stats };
    }

    // Live helper to adjust orientation or scale of a loaded model at runtime
    setOverride(key, patch) {
      this.overrides[key] = Object.assign({}, this.overrides[key] || {}, patch);
    }
  }

  function getChickenModelKey(chickenData) {
    if (chickenData.isChick) return 'chick_fluffy';
    if (chickenData.gender === 'rooster') return 'chicken_rooster';
    return 'chicken_' + (chickenData.breed || 'sanhuang');
  }

  function getCoopModelKey(coopState) {
    if (!coopState || coopState.level === 0) return 'coop_straw';
    if (coopState.level === 1) return 'coop_wood';
    return coopState.hasSecondFloor ? 'coop_tile_2f' : 'coop_tile';
  }

  const ModelLoader3DModule = {
    MODEL_SPECS,
    ModelLoader3D,
    getChickenModelKey,
    getCoopModelKey
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ModelLoader3DModule;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.modelLoader3d = ModelLoader3DModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
