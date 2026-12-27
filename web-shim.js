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

  function getStageSize() {
    if (stageEl) {
      return {
        w: Math.max(300, Math.round(stageEl.clientWidth)),
        h: Math.max(300, Math.round(stageEl.clientHeight))
      };
    }
    return { w: window.innerWidth, h: window.innerHeight };
  }

  function toCanvasEvent(ev) {
    const rect = mainCanvas ? mainCanvas.getBoundingClientRect() : { left: 0, top: 0 };
    const pt = (ev.touches && ev.touches[0]) || (ev.changedTouches && ev.changedTouches[0]) || ev;
    const x = pt.clientX - rect.left;
    const y = pt.clientY - rect.top;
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
    wrap.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(28,18,10,0.52);z-index:9999;align-items:center;justify-content:center;font-family:"PingFang SC","Microsoft YaHei",sans-serif;';
    wrap.innerHTML = `
      <div style="background:#FAF2E3;border:2.5px solid #996432;border-radius:14px;padding:18px;width:min(320px,88vw);box-shadow:0 10px 30px rgba(0,0,0,0.35);">
        <div id="wx-kb-title" style="font-size:15px;font-weight:700;color:#4B2D12;margin-bottom:10px;">请输入</div>
        <input id="wx-kb-input" type="text" style="width:100%;box-sizing:border-box;padding:10px 12px;border:2px solid #C49660;border-radius:9px;font-size:15px;outline:none;color:#3B220E;background:#FFF;" />
        <div style="display:flex;gap:10px;margin-top:14px;justify-content:flex-end;">
          <button id="wx-kb-cancel" style="padding:8px 16px;border:none;border-radius:8px;background:#D7C7B1;color:#5B3D22;font-weight:700;cursor:pointer;">取消</button>
          <button id="wx-kb-ok" style="padding:8px 20px;border:none;border-radius:8px;background:#D96B27;color:#FFF;font-weight:700;cursor:pointer;">确定</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const inputEl = wrap.querySelector('#wx-kb-input');
    const okBtn = wrap.querySelector('#wx-kb-ok');
    const cancelBtn = wrap.querySelector('#wx-kb-cancel');

    function finish(confirmed) {
      const val = inputEl.value;
      wrap.style.display = 'none';
      if (confirmed) {
        kbConfirmCbs.forEach(cb => cb({ value: val }));
      }
      kbCompleteCbs.forEach(cb => cb({ value: val }));
    }

    inputEl.addEventListener('input', () => {
      kbInputCbs.forEach(cb => cb({ value: inputEl.value }));
    });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    okBtn.addEventListener('click', () => finish(true));
    cancelBtn.addEventListener('click', () => finish(false));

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
      const sz = getStageSize();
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
      kb.titleEl.textContent = (opts && opts.title) || '请输入名称';
      kb.inputEl.value = (opts && opts.defaultValue) || '';
      kb.inputEl.maxLength = (opts && opts.maxLength) || 12;
      kb.wrap.style.display = 'flex';
      setTimeout(() => {
        kb.inputEl.focus();
        kb.inputEl.select();
      }, 20);
    },
    hideKeyboard() {
      if (kbOverlay) kbOverlay.wrap.style.display = 'none';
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
