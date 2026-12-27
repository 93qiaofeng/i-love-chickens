(function (globalScope) {
  'use strict';

  const THREE = typeof require === 'function' ? require('./libs/three.min') : globalScope.THREE;
  if (typeof globalScope !== 'undefined' && !globalScope.THREE) globalScope.THREE = THREE;
  if (typeof require === 'function' && !THREE.GLTFLoader) {
    try { require('./libs/GLTFLoader'); } catch (e) {}
  }
  const Config = typeof require === 'function' ? require('./src/config') : globalScope.__G.config;
  const SoundManager = typeof require === 'function' ? require('./src/sound') : globalScope.__G.sound;
  const Layout = typeof require === 'function' ? require('./src/layout') : globalScope.__G.layout;
  const Assets = typeof require === 'function' ? require('./src/assetLoader') : globalScope.__G.assets;
  const GameState = typeof require === 'function' ? require('./src/gameState') : globalScope.__G.gameState;
  const Renderer = typeof require === 'function' ? require('./src/renderer') : globalScope.__G.renderer;
  const UIManager = typeof require === 'function' ? require('./src/ui') : globalScope.__G.ui;
  const World3DMod = typeof require === 'function' ? require('./src/world3d') : globalScope.__G.world3d;

  // Dual-canvas setup: 3D WebGL canvas underneath + crisp 2D HUD/Modal overlay canvas on top!
  const glCanvas = wx.createCanvas();
  const isBrowserDOM = typeof document !== 'undefined' && typeof document.getElementById === 'function';
  let hudCanvas = null;
  let hudCtx = null;

  if (isBrowserDOM) {
    hudCanvas = document.createElement('canvas');
    hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
    const stage = document.getElementById('game-stage') || document.body;
    stage.appendChild(hudCanvas);
    hudCtx = hudCanvas.getContext('2d');
  } else {
    // WeChat Mini Game: offscreen 2D HUD canvas composited as orthographic texture quad over WebGL
    hudCanvas = wx.createCanvas();
    hudCtx = hudCanvas.getContext('2d');
  }

  let viewWidth = 390;
  let viewHeight = 760;
  let dpr = 1;
  let safeTop = 16;
  let layout = Layout.computeLayout(viewWidth, viewHeight, safeTop);

  const assets = new Assets.AssetManager();
  Renderer.setAssets(assets);
  const sound = new SoundManager();
  const state = new GameState(sound);
  const world = new World3DMod.World3D(THREE, glCanvas, state, sound);

  // Offscreen HUD quad compositor for native WeChat Mini Game (when DOM overlay isn't available)
  let wxHudScene = null, wxHudCam = null, wxHudTex = null;
  if (!isBrowserDOM) {
    wxHudScene = new THREE.Scene();
    wxHudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    wxHudTex = new THREE.CanvasTexture(hudCanvas);
    wxHudTex.minFilter = THREE.LinearFilter;
    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: wxHudTex, transparent: true, depthTest: false, depthWrite: false })
    );
    wxHudScene.add(quad);
  }

  function syncCanvasSize(w, h) {
    const sys = wx.getSystemInfoSync();
    dpr = Math.min(2, sys.pixelRatio || 1);
    viewWidth = w || sys.windowWidth || 390;
    viewHeight = h || sys.windowHeight || 760;
    safeTop = (sys.safeArea && sys.safeArea.top) ? sys.safeArea.top : (viewWidth > viewHeight ? 10 : 18);

    hudCanvas.width = Math.round(viewWidth * dpr);
    hudCanvas.height = Math.round(viewHeight * dpr);
    hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    world.resize(viewWidth, viewHeight, dpr);
    layout = Layout.computeLayout(viewWidth, viewHeight, safeTop);
  }

  syncCanvasSize();
  if (typeof wx.onWindowResize === 'function') {
    wx.onWindowResize((res) => syncCanvasSize(res.windowWidth, res.windowHeight));
  }

  // Unified text input bridge (WeChat wx.showKeyboard + browser shim)
  let activeTextCallback = null;
  let latestKeyboardValue = '';

  function requestTextInput(title, initialValue, maxLen, callback) {
    activeTextCallback = callback;
    latestKeyboardValue = initialValue || '';
    if (typeof wx.showKeyboard === 'function') {
      wx.showKeyboard({
        defaultValue: initialValue || '',
        maxLength: maxLen || 12,
        multiple: false,
        confirmHold: false,
        confirmType: 'done',
        title: title || '请输入'
      });
    }
  }

  if (typeof wx.onKeyboardInput === 'function') {
    wx.onKeyboardInput((res) => { latestKeyboardValue = res.value || ''; });
  }
  if (typeof wx.onKeyboardConfirm === 'function') {
    wx.onKeyboardConfirm((res) => {
      const val = (res && typeof res.value === 'string') ? res.value : latestKeyboardValue;
      const cb = activeTextCallback;
      activeTextCallback = null;
      if (typeof wx.hideKeyboard === 'function') wx.hideKeyboard();
      if (cb) cb(val);
    });
  }

  const ui = new UIManager(state, sound, requestTextInput);
  ui.setWorld3D(world);

  // Desktop WASD / Arrow keyboard movement support
  const keys = {};
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });
  }

  function updateKeyboardWalk() {
    if (ui.joystickState.active) return;
    let fwd = 0, rgt = 0;
    if (keys.KeyW || keys.ArrowUp) fwd += 1;
    if (keys.KeyS || keys.ArrowDown) fwd -= 1;
    if (keys.KeyD || keys.ArrowRight) rgt += 1;
    if (keys.KeyA || keys.ArrowLeft) rgt -= 1;
    world.moveInput.forward = fwd;
    world.moveInput.right = rgt;
  }

  // Touch & Pointer Gesture Handling (On-screen Move & Look Joysticks / Long-press rename / 3D Entity Tap ONLY!)
  let pointerDown = false;
  let startX = 0, startY = 0;
  let lastX = 0, lastY = 0;
  let downTime = 0;
  let moved = false;
  let dragMode = 'none'; // 'joystick' | 'look' | 'modal' | 'none'
  let longPressTarget = null;
  let longPressTriggered = false;
  let pendingEggTap = null; // { id, timerId } for single-tap default vs double-tap modal!

  wx.onTouchStart((e) => {
    if (!e.touches || e.touches.length === 0) return;
    const t = e.touches[0];
    pointerDown = true;
    startX = lastX = t.clientX;
    startY = lastY = t.clientY;
    downTime = Date.now();
    moved = false;
    longPressTriggered = false;
    longPressTarget = null;
    dragMode = 'none';

    if (!state.data.enteredGame || ui.activeModal) {
      dragMode = 'modal';
      return;
    }

    // 1. Check virtual movement joystick hit (bottom-left)
    const jc = ui.getJoystickCenter(layout);
    if (Math.hypot(startX - jc.x, startY - jc.y) <= jc.r + 12) {
      dragMode = 'joystick';
      ui.joystickState.active = true;
      updateJoystick(startX, startY);
      return;
    }

    // 2. Check virtual camera look joystick hit (bottom-right)
    const lc = ui.getLookJoystickCenter(layout);
    if (Math.hypot(startX - lc.x, startY - lc.y) <= lc.r + 12) {
      dragMode = 'look';
      ui.lookJoystickState.active = true;
      updateLookJoystick(startX, startY);
      return;
    }

    // 3. Check if pressing on a 3D chicken or dog for long-press rename (no free-canvas drag!)
    const hit = world.raycastTap(startX, startY);
    if (hit && (hit.type === 'chicken' || hit.type === 'dog')) {
      longPressTarget = { type: hit.type, id: hit.id, x: startX, y: startY };
    }
    dragMode = 'none';
  });

  function updateJoystick(px, py) {
    const jc = ui.getJoystickCenter(layout);
    let dx = (px - jc.x) / jc.r;
    let dy = (py - jc.y) / jc.r;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) { dx /= mag; dy /= mag; }
    ui.joystickState.dx = dx;
    ui.joystickState.dy = dy;
    world.moveInput.right = dx;
    world.moveInput.forward = -dy;
  }

  function updateLookJoystick(px, py) {
    const lc = ui.getLookJoystickCenter(layout);
    let dx = (px - lc.x) / lc.r;
    let dy = (py - lc.y) / lc.r;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) { dx /= mag; dy /= mag; }
    ui.lookJoystickState.dx = dx;
    ui.lookJoystickState.dy = dy;
  }

  wx.onTouchMove((e) => {
    if (!pointerDown || !e.touches || e.touches.length === 0) return;
    const t = e.touches[0];
    const totalDist = Math.hypot(t.clientX - startX, t.clientY - startY);
    // Allow forgiving 20px thumb-tap slop on real mobile screens before treating as a drag!
    if (totalDist > 20) {
      moved = true;
      longPressTarget = null;
    }

    if (dragMode === 'joystick') {
      updateJoystick(t.clientX, t.clientY);
    } else if (dragMode === 'look') {
      updateLookJoystick(t.clientX, t.clientY);
    } else if (dragMode === 'modal') {
      ui.scrollBy(lastY - t.clientY);
    }
    // Canvas free-drag camera rotation is intentionally disabled so only on-screen controls move/turn the view!
    lastX = t.clientX;
    lastY = t.clientY;
  });

  wx.onTouchEnd((e) => {
    if (!pointerDown) return;
    pointerDown = false;
    const wasJoystick = dragMode === 'joystick';
    const wasLook = dragMode === 'look';
    const wasLongPress = longPressTriggered;
    dragMode = 'none';
    longPressTarget = null;
    longPressTriggered = false;

    if (wasJoystick) {
      ui.joystickState.active = false;
      ui.joystickState.dx = 0;
      ui.joystickState.dy = 0;
      world.moveInput.forward = 0;
      world.moveInput.right = 0;
      return;
    }
    if (wasLook) {
      ui.lookJoystickState.active = false;
      ui.lookJoystickState.dx = 0;
      ui.lookJoystickState.dy = 0;
      return;
    }
    if (wasLongPress || moved) return;

    const pt = (e.changedTouches && e.changedTouches[0]) || { clientX: startX, clientY: startY };
    const px = pt.clientX;
    const py = pt.clientY;

    // 1. Try 2D HUD buttons & modals first
    if (ui.handleTap(px, py)) return;

    // 2. Interactive 3D entities ONLY (tapping blank ground does NOT walk/move player — unless scattering flower seeds!)
    if (state.data.enteredGame && !ui.activeModal) {
      if (ui.plantingFlowerMode) {
        const gHit = world.raycastGround(px, py);
        if (gHit && gHit.point) {
          state.plantFlowerAt(gHit.point.x, gHit.point.z);
          if ((state.data.flowerSeeds || 0) <= 0) {
            ui.plantingFlowerMode = false;
          }
        } else {
          state.addToast('请点击院内泥地空地来撒花籽哦~');
        }
        return;
      }
      const hit = world.raycastTap(px, py);
      if (!hit) return;
      if (hit.type === 'egg') {
        const defAct = state.data.eggDefaultAction;
        if (!defAct) {
          ui.selectedYardEggId = hit.id;
          ui.openModal('egg_action');
        } else if (pendingEggTap && pendingEggTap.id === hit.id) {
          // Double-tap detected within 260ms -> cancel default & open selection modal!
          clearTimeout(pendingEggTap.timerId);
          pendingEggTap = null;
          ui.selectedYardEggId = hit.id;
          ui.openModal('egg_action');
        } else {
          if (pendingEggTap) {
            clearTimeout(pendingEggTap.timerId);
            pendingEggTap = null;
          }
          const eggId = hit.id;
          const timerId = setTimeout(() => {
            pendingEggTap = null;
            if (!ui.activeModal) {
              state.collectYardEgg(eggId, state.data.eggDefaultAction || defAct);
            }
          }, 260);
          pendingEggTap = { id: eggId, timerId };
        }
      } else if (hit.type === 'chicken') {
        state.interactChicken(hit.id);
      } else if (hit.type === 'dog') {
        ui.openModal('dog_action');
      } else if (hit.type === 'cat') {
        state.interactCat();
      } else if (hit.type === 'poop') {
        state.cleanPoop(hit.id);
      } else if (hit.type === 'coop') {
        ui.openModal('manage');
      } else if (hit.type === 'persimmon') {
        state.harvestPersimmons();
      } else if (hit.type === 'garden') {
        state.harvestVeggies();
      } else if (hit.type === 'pond') {
        world.feedFish(hit.point);
      }
    }
  });

  if (typeof globalScope !== 'undefined') {
    globalScope.__WO_AI_YANG_JI__ = {
      state,
      ui,
      world,
      scrollBy: (delta) => {
        if (ui.activeModal) ui.scrollBy(delta);
      },
      resize: (w, h) => syncCanvasSize(w, h)
    };
  }

  if (typeof wx.onHide === 'function') wx.onHide(() => state.save(true));
  if (typeof wx.onShow === 'function') {
    wx.onShow(() => {
      if (state.data.enteredGame) state.simulateOfflineProgress();
    });
  }

  let lastFrameAt = Date.now();
  let elapsedSec = 0;

  function loop() {
    const nowMs = Date.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameAt) / 1000));
    lastFrameAt = nowMs;
    elapsedSec += dt;

    updateKeyboardWalk();

    // Smooth camera rotation driven strictly by on-screen Look Joystick!
    if (ui.lookJoystickState.active && state.data.enteredGame && !ui.activeModal) {
      const lx = ui.lookJoystickState.dx || 0;
      const ly = ui.lookJoystickState.dy || 0;
      if (Math.abs(lx) > 0.04 || Math.abs(ly) > 0.04) {
        world.rotateCamera(lx * 320 * dt, ly * 220 * dt);
      }
    }

    // Long-press rename detection on 3D chicken or dog
    let pressRing = null;
    if (pointerDown && longPressTarget && !moved && !longPressTriggered) {
      const heldMs = nowMs - downTime;
      const progress = heldMs / Config.RULES.LONG_PRESS_MS;
      pressRing = { x: longPressTarget.x, y: longPressTarget.y, progress };
      if (heldMs >= Config.RULES.LONG_PRESS_MS) {
        longPressTriggered = true;
        const target = longPressTarget;
        longPressTarget = null;
        if (target.type === 'chicken') {
          const c = state.data.chickens.find(x => x.id === target.id);
          if (c) {
            requestTextInput(`给「${c.name}」修改名字`, c.name, 10, (val) => state.renameChicken(c.id, val));
          }
        } else if (target.type === 'dog') {
          requestTextInput(`给小狗「${state.data.dog.name}」修改名字`, state.data.dog.name, 10, (val) => state.renameDog(val));
        }
      }
    }

    state.update(dt);
    world.update(dt, elapsedSec);
    world.render();

    // Render 2D HUD & modals on overlay canvas
    hudCtx.clearRect(0, 0, viewWidth, viewHeight);
    ui.render(hudCtx, layout, elapsedSec);

    if (pressRing && pressRing.progress > 0.14) {
      hudCtx.save();
      hudCtx.strokeStyle = '#FFE066';
      hudCtx.lineWidth = 3.5;
      hudCtx.lineCap = 'round';
      hudCtx.beginPath();
      hudCtx.arc(pressRing.x, pressRing.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pressRing.progress));
      hudCtx.stroke();
      hudCtx.restore();
    }

    if (!isBrowserDOM && wxHudTex) {
      wxHudTex.needsUpdate = true;
      world.renderer.autoClear = false;
      world.renderer.render(wxHudScene, wxHudCam);
      world.renderer.autoClear = true;
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})(typeof window !== 'undefined' ? window : globalThis);
