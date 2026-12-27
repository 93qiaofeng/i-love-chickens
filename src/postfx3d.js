(function (globalScope) {
  'use strict';

  // Mobile & WeChat Mini Game friendly lightweight Post-Processing Pipeline:
  // Full-res Linear Scene RT -> 1/4-res Warm Sunlit Bloom (threshold + separable Gaussian blur)
  // -> Final Filmic ACES Tone Mapping + Warm-Sun / Cool-Shadow Color Grading + Subtle Vignette!
  class PostFX3D {
    constructor(THREE, renderer) {
      this.THREE = THREE;
      this.renderer = renderer;
      this.enabled = true;
      this.width = 512;
      this.height = 512;

      // Use HalfFloatType HDR render targets when WebGL2 + EXT_color_buffer_float is available
      // for zero banding and true sunlit highlight bloom; safely fall back to UnsignedByteType on WebGL1.
      const supportsHDR = !!(
        renderer &&
        renderer.capabilities &&
        renderer.capabilities.isWebGL2 &&
        renderer.extensions &&
        renderer.extensions.get('EXT_color_buffer_float') &&
        THREE.HalfFloatType
      );
      this.isHDR = supportsHDR;

      const rtOpts = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: supportsHDR ? THREE.HalfFloatType : THREE.UnsignedByteType
      };
      this.sceneRT = new THREE.WebGLRenderTarget(this.width, this.height, Object.assign({ depthBuffer: true, stencilBuffer: false }, rtOpts));
      this.bloomRTA = new THREE.WebGLRenderTarget(128, 128, Object.assign({ depthBuffer: false, stencilBuffer: false }, rtOpts));
      this.bloomRTB = new THREE.WebGLRenderTarget(128, 128, Object.assign({ depthBuffer: false, stencilBuffer: false }, rtOpts));

      this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.fsGeo = new THREE.PlaneGeometry(2, 2);

      const basicVert = [
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  gl_Position = vec4(position.xy, 0.0, 1.0);',
        '}'
      ].join('\n');

      // Pass 1: Extract true sunlit highlights for subtle atmospheric bloom (never blooms midtone walls/chickens!)
      this.brightMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uThreshold: { value: supportsHDR ? 1.18 : 0.90 }
        },
        vertexShader: basicVert,
        fragmentShader: [
          'uniform sampler2D tDiffuse;',
          'uniform float uThreshold;',
          'varying vec2 vUv;',
          'void main() {',
          '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
          '  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));',
          '  float knee = smoothstep(uThreshold, uThreshold + 0.55, lum);',
          '  // Subtle warm golden sunlight tint on bloom halo',
          '  gl_FragColor = vec4(c * knee * vec3(1.05, 0.98, 0.88), 1.0);',
          '}'
        ].join('\n'),
        depthTest: false,
        depthWrite: false
      });

      // Pass 2: Fast 9-tap separable Gaussian blur
      this.blurMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          uDir: { value: new THREE.Vector2(1 / 128, 0) }
        },
        vertexShader: basicVert,
        fragmentShader: [
          'uniform sampler2D tDiffuse;',
          'uniform vec2 uDir;',
          'varying vec2 vUv;',
          'void main() {',
          '  vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027;',
          '  s += texture2D(tDiffuse, vUv + uDir * 1.384615).rgb * 0.316216;',
          '  s += texture2D(tDiffuse, vUv - uDir * 1.384615).rgb * 0.316216;',
          '  s += texture2D(tDiffuse, vUv + uDir * 3.230769).rgb * 0.070270;',
          '  s += texture2D(tDiffuse, vUv - uDir * 3.230769).rgb * 0.070270;',
          '  gl_FragColor = vec4(s, 1.0);',
          '}'
        ].join('\n'),
        depthTest: false,
        depthWrite: false
      });

      // Pass 3: Filmic ACES + Warm Golden Morning / Cool Shadow Grading + Subtle Vignette
      this.gradeMat = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          tBloom: { value: null },
          uBloomStrength: { value: 0.16 },
          uExposure: { value: 1.00 },
          uWarmth: { value: 1.0 },
          uVignette: { value: 0.12 }
        },
        vertexShader: basicVert,
        fragmentShader: [
          'uniform sampler2D tScene;',
          'uniform sampler2D tBloom;',
          'uniform float uBloomStrength;',
          'uniform float uExposure;',
          'uniform float uWarmth;',
          'uniform float uVignette;',
          'varying vec2 vUv;',
          'vec3 acesFilm(vec3 x) {',
          '  float a = 2.51; float b = 0.03; float c = 2.43; float d = 0.59; float e = 0.14;',
          '  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);',
          '}',
          'void main() {',
          '  vec3 col = texture2D(tScene, vUv).rgb;',
          '  vec3 bloom = texture2D(tBloom, vUv).rgb;',
          '  col += bloom * uBloomStrength;',
          '  // Match Three.js physical ACESFilmic 0.60 pre-exposure scale so whites, plaster & chickens NEVER blow out!',
          '  col *= uExposure * 0.60;',
          '  // Film-grade split toning: crisp cool-azure shadows + warm golden morning highlights',
          '  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));',
          '  vec3 shadowTint = mix(vec3(1.0), vec3(0.94, 0.98, 1.07), (1.0 - smoothstep(0.04, 0.36, lum)) * uWarmth);',
          '  vec3 highTint   = mix(vec3(1.0), vec3(1.04, 1.00, 0.92), smoothstep(0.34, 0.95, lum) * uWarmth);',
          '  col *= shadowTint * highTint;',
          '  // ACES Filmic tone mapping',
          '  col = acesFilm(col);',
          '  // Gentle natural vibrance (+10%)',
          '  float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));',
          '  col = mix(vec3(l2), col, 1.10);',
          '  // Subtle cinematic edge vignette',
          '  vec2 d = vUv - 0.5;',
          '  float vig = 1.0 - dot(d, d) * uVignette * 2.4;',
          '  col *= clamp(vig, 0.80, 1.0);',
          '  // Linear -> sRGB output encoding',
          '  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));',
          '  gl_FragColor = vec4(col, 1.0);',
          '}'
        ].join('\n'),
        depthTest: false,
        depthWrite: false
      });

      this.brightScene = new THREE.Scene();
      this.brightScene.add(new THREE.Mesh(this.fsGeo, this.brightMat));

      this.blurScene = new THREE.Scene();
      this.blurScene.add(new THREE.Mesh(this.fsGeo, this.blurMat));

      this.gradeScene = new THREE.Scene();
      this.gradeScene.add(new THREE.Mesh(this.fsGeo, this.gradeMat));
    }

    resize(w, h, dpr) {
      const pw = Math.max(64, Math.round(w * (dpr || 1)));
      const ph = Math.max(64, Math.round(h * (dpr || 1)));
      this.width = pw;
      this.height = ph;
      this.sceneRT.setSize(pw, ph);
      const bw = Math.max(64, Math.round(pw / 4));
      const bh = Math.max(64, Math.round(ph / 4));
      this.bloomRTA.setSize(bw, bh);
      this.bloomRTB.setSize(bw, bh);
    }

    setWeather(weather) {
      if (weather === 'rain') {
        this.gradeMat.uniforms.uBloomStrength.value = 0.08;
        this.gradeMat.uniforms.uWarmth.value = 0.25;
        this.gradeMat.uniforms.uExposure.value = 0.90;
      } else if (weather === 'breeze') {
        this.gradeMat.uniforms.uBloomStrength.value = 0.13;
        this.gradeMat.uniforms.uWarmth.value = 0.85;
        this.gradeMat.uniforms.uExposure.value = 0.98;
      } else {
        this.gradeMat.uniforms.uBloomStrength.value = 0.16;
        this.gradeMat.uniforms.uWarmth.value = 1.0;
        this.gradeMat.uniforms.uExposure.value = 1.02;
      }
    }

    render(scene, camera) {
      const r = this.renderer;
      if (!this.enabled) {
        r.setRenderTarget(null);
        r.render(scene, camera);
        return;
      }
      try {
        // 1. Render 3D courtyard into linear sceneRT
        r.setRenderTarget(this.sceneRT);
        r.clear();
        r.render(scene, camera);

        // 2. Extract golden highlights into 1/4-res bloomRTA
        this.brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
        r.setRenderTarget(this.bloomRTA);
        r.render(this.brightScene, this.fsCam);

        // 3. Separable Gaussian blur (Horizontal -> Vertical)
        const bw = this.bloomRTA.width;
        const bh = this.bloomRTA.height;
        this.blurMat.uniforms.tDiffuse.value = this.bloomRTA.texture;
        this.blurMat.uniforms.uDir.value.set(1.6 / bw, 0);
        r.setRenderTarget(this.bloomRTB);
        r.render(this.blurScene, this.fsCam);

        this.blurMat.uniforms.tDiffuse.value = this.bloomRTB.texture;
        this.blurMat.uniforms.uDir.value.set(0, 1.6 / bh);
        r.setRenderTarget(this.bloomRTA);
        r.render(this.blurScene, this.fsCam);

        // 4. Composite & Filmic Color Grade directly to screen
        this.gradeMat.uniforms.tScene.value = this.sceneRT.texture;
        this.gradeMat.uniforms.tBloom.value = this.bloomRTA.texture;
        r.setRenderTarget(null);
        r.render(this.gradeScene, this.fsCam);
      } catch (e) {
        this.enabled = false;
        r.setRenderTarget(null);
        r.render(scene, camera);
      }
    }
  }

  const PostFX3DModule = { PostFX3D };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PostFX3DModule;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.postfx3d = PostFX3DModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
