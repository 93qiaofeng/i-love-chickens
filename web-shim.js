(function (global) {
  'use strict';

  // Lightweight browser shim for WeChat Mini Game wx.* APIs (used ONLY by index.html preview; ignored in WeChat build)
  if (typeof global.wx !== 'undefined') return;

  const touchStartCbs = [];
  const touchMoveCbs = [];
  const touchEndCbs = [];
  const resizeCbs = [];
  const kbInputCbs = [];
  const kbConfirmCbs = [];
  const kbCompleteCbs = [];

  let mainCanvas = null;
  let stageEl = null;
  let kbOpen = false;
  let lastLogicalW = 390;
  let lastLogicalH = 760;

  function getStageSize() {
    if (stageEl) {
      return {
        w: Math.max(280, Math.round(stageEl.clientWidth)),
        h: Math.max(280, Math.round(stageEl.clientHeight))
      };
    }
    return { w: window.innerWidth, h: window.innerHeight };
  }

  function toCanvasEvent(ev) {
    const rect = mainCanvas ? mainCanvas.getBoundingClientRect() : { left: 0, top: 0, width: lastLogicalW, height: lastLogicalH };
    const pt = (ev.touches && ev.touches[0]) || (ev.changedTouches && ev.changedTouches[0]) || ev;
    const rw = rect.width || lastLogicalW || 1;
    const rh = rect.height || lastLogicalH || 1;
    // Map screen CSS coordinates proportionally into exact logical canvas coordinates (immune to mobile keyboard/zoom drift!)
    const x = (pt.clientX - rect.left) * (lastLogicalW / rw);
    const y = (pt.clientY - rect.top) * (lastLogicalH / rh);
    return {
      touches: [{ clientX: x, clientY: y }],
      changedTouches: [{ clientX: x, clientY: y }]
    };
  }

  // Built-in browser keyboard overlay for wx.showKeyboard
  let kbOverlay = null;
  function ensureKeyboardOverlay() {
    if (kbOverlay) return kbOverlay;
    const wrap = document.createElement('div');
    wrap.id = 'wx-kb-overlay';
    wrap.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(28,18,10,0.56);z-index:9999;align-items:flex-start;justify-content:center;padding-top:16vh;font-family:"PingFang SC","Microsoft YaHei",sans-serif;';
    wrap.innerHTML = `
      <div style="background:#FAF2E3;border:2.5px solid #996432;border-radius:14px;padding:18px;width:min(320px,88vw);box-shadow:0 10px 30px rgba(0,0,0,0.35);">
        <div id="wx-kb-title" style="font-size:16px;font-weight:700;color:#4B2D12;margin-bottom:10px;">请输入</div>
        <input id="wx-kb-input" type="text" autocomplete="off" style="width:100%;box-sizing:border-box;padding:11px 12px;border:2px solid #C49660;border-radius:9px;font-size:16px;line-height:1.3;outline:none;color:#3B220E;background:#FFF;" />
        <div style="display:flex;gap:10px;margin-top:14px;justify-content:flex-end;">
          <button id="wx-kb-cancel" type="button" style="padding:9px 18px;border:none;border-radius:8px;background:#D7C7B1;color:#5B3D22;font-size:14px;font-weight:700;cursor:pointer;">取消</button>
          <button id="wx-kb-ok" type="button" style="padding:9px 22px;border:none;border-radius:8px;background:#D96B27;color:#FFF;font-size:14px;font-weight:700;cursor:pointer;">确定</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const inputEl = wrap.querySelector('#wx-kb-input');
    const okBtn = wrap.querySelector('#wx-kb-ok');
    const cancelBtn = wrap.querySelector('#wx-kb-cancel');

    function finish(confirmed) {
      if (!kbOpen) return;
      kbOpen = false;
      const val = inputEl.value;
      try { inputEl.blur(); } catch (e) {}
      wrap.style.display = 'none';
      if (stageEl) stageEl.style.height = '';
      try { window.scrollTo(0, 0); } catch (e) {}
      if (confirmed) {
        kbConfirmCbs.forEach(cb => cb({ value: val }));
      }
      kbCompleteCbs.forEach(cb => cb({ value: val }));
      // Re-sync canvas cleanly after mobile soft keyboard finishes dismissing!
      setTimeout(() => { try { window.scrollTo(0, 0); } catch (e) {} global.wx.__triggerResize(); }, 120);
      setTimeout(() => { try { window.scrollTo(0, 0); } catch (e) {} global.wx.__triggerResize(); }, 380);
    }

    inputEl.addEventListener('input', () => {
      kbInputCbs.forEach(cb => cb({ value: inputEl.value }));
    });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    okBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); finish(true); });
    cancelBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); finish(false); });

    kbOverlay = { wrap, inputEl, titleEl: wrap.querySelector('#wx-kb-title') };
    return kbOverlay;
  }

  let isMouseDown = false;

  global.wx = {
    createCanvas() {
      if (mainCanvas) {
        // Secondary offscreen canvas (e.g., procedural grain texture)
        return document.createElement('canvas');
      }
      stageEl = document.getElementById('game-stage');
      mainCanvas = document.createElement('canvas');
      mainCanvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;user-select:none;cursor:pointer;';
      (stageEl || document.body).appendChild(mainCanvas);

      // Mouse events
      mainCanvas.addEventListener('mousedown', (e) => {
        isMouseDown = true;
        const ev = toCanvasEvent(e);
        touchStartCbs.forEach(cb => cb(ev));
      });
      window.addEventListener('mousemove', (e) => {
        if (!isMouseDown) return;
        const ev = toCanvasEvent(e);
        touchMoveCbs.forEach(cb => cb(ev));
      });
      window.addEventListener('mouseup', (e) => {
        if (!isMouseDown) return;
        isMouseDown = false;
        const ev = toCanvasEvent(e);
        touchEndCbs.forEach(cb => cb(ev));
      });

      // Touch events
      mainCanvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const ev = toCanvasEvent(e);
        touchStartCbs.forEach(cb => cb(ev));
      }, { passive: false });
      mainCanvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const ev = toCanvasEvent(e);
        touchMoveCbs.forEach(cb => cb(ev));
      }, { passive: false });
      mainCanvas.addEventListener('touchend', (e) => {
        e.preventDefault();
        const ev = toCanvasEvent(e);
        touchEndCbs.forEach(cb => cb(ev));
      }, { passive: false });

      // Mouse wheel scrolling inside modals
      mainCanvas.addEventListener('wheel', (e) => {
        if (global.__WO_AI_YANG_JI__) {
          global.__WO_AI_YANG_JI__.scrollBy(e.deltaY * 0.65);
        }
      }, { passive: true });

      return mainCanvas;
    },

    getSystemInfoSync() {
      const sz = getStageSize();
      lastLogicalW = sz.w;
      lastLogicalH = sz.h;
      return {
        windowWidth: sz.w,
        windowHeight: sz.h,
        pixelRatio: window.devicePixelRatio || 1,
        safeArea: { top: sz.w > sz.h ? 8 : 14 }
      };
    },

    onWindowResize(cb) {
      resizeCbs.push(cb);
    },

    __triggerResize() {
      if (kbOpen) return; // Ignore soft-keyboard viewport shrink while user is typing on mobile!
      const sz = getStageSize();
      lastLogicalW = sz.w;
      lastLogicalH = sz.h;
      resizeCbs.forEach(cb => cb({ windowWidth: sz.w, windowHeight: sz.h }));
    },

    onTouchStart(cb) { touchStartCbs.push(cb); },
    onTouchMove(cb) { touchMoveCbs.push(cb); },
    onTouchEnd(cb) { touchEndCbs.push(cb); },

    getStorageSync(key) {
      try { return localStorage.getItem(key); } catch (e) { return ''; }
    },
    setStorageSync(key, val) {
      try { localStorage.setItem(key, typeof val === 'string' ? val : JSON.stringify(val)); } catch (e) {}
    },
    removeStorageSync(key) {
      try { localStorage.removeItem(key); } catch (e) {}
    },

    showKeyboard(opts) {
      const kb = ensureKeyboardOverlay();
      kbOpen = true;
      // Lock stage height while mobile soft keyboard is open so background canvas never squishes!
      if (stageEl && stageEl.clientHeight > 200) {
        stageEl.style.height = stageEl.clientHeight + 'px';
      }
      kb.titleEl.textContent = (opts && opts.title) || '请输入名称';
      kb.inputEl.value = (opts && opts.defaultValue) || '';
      kb.inputEl.maxLength = (opts && opts.maxLength) || 12;
      kb.wrap.style.display = 'flex';
      setTimeout(() => {
        kb.inputEl.focus();
      }, 40);
    },
    hideKeyboard() {
      kbOpen = false;
      if (stageEl) stageEl.style.height = '';
      if (kbOverlay) {
        try { kbOverlay.inputEl.blur(); } catch (e) {}
        kbOverlay.wrap.style.display = 'none';
      }
    },
    onKeyboardInput(cb) { kbInputCbs.push(cb); },
    onKeyboardConfirm(cb) { kbConfirmCbs.push(cb); },
    onKeyboardComplete(cb) { kbCompleteCbs.push(cb); },

    createImage() {
      return new Image();
    },

    createWebAudioContext() {
      const AC = window.AudioContext || window.webkitAudioContext;
      return AC ? new AC() : null;
    },

    onHide() {},
    onShow() {}
  };

  window.addEventListener('resize', () => {
    global.wx.__triggerResize();
  });
})(window);
