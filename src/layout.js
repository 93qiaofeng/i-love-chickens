(function (globalScope) {
  'use strict';

  // Responsive layout calculator supporting both Portrait (竖版) and Landscape (横版)
  function computeLayout(width, height, safeTop) {
    const isLandscape = width > height;
    const minDim = Math.min(width, height);
    const scale = Math.max(0.75, Math.min(1.35, minDim / 390));
    const topPad = Math.max(safeTop || 0, isLandscape ? 10 : 18);

    // Horizon / wall line calibrated to cleaned bg_portrait.jpg & bg_landscape.jpg
    const skyHeight = isLandscape ? height * 0.35 : height * 0.31;
    const wallTop = skyHeight;
    const wallBottom = isLandscape ? height * 0.62 : height * 0.50;

    // Playable yard spans full sunlit & shaded courtyard earth from wall base to foreground
    const yardLeft = isLandscape ? width * 0.12 : width * 0.08;
    const yardRight = isLandscape ? width * 0.86 : width * 0.86;
    const yardTop = wallBottom + (isLandscape ? 4 : 10);
    const yardBottom = height - (isLandscape ? 16 : 24);

    // Compact Coop / Nest tucked right beside the left bamboo grove (scaled to real-world ~0.55m..1.8m!)
    const coopW = isLandscape ? Math.min(92, width * 0.115) : Math.min(78, width * 0.20);
    const coopH = isLandscape ? Math.min(72, height * 0.175) : Math.min(64, height * 0.088);
    const coopX = isLandscape ? width * 0.135 : width * 0.11;
    const coopY = wallBottom - coopH * (isLandscape ? 0.36 : 0.12);

    // Enclosed Warehouse granary (~1.6m real walk-in rural shed calibrated against the 2m courtyard gate!)
    const warehouseW = isLandscape ? Math.min(156, width * 0.19) : Math.min(118, width * 0.30);
    const warehouseH = isLandscape ? Math.min(138, height * 0.33) : Math.min(106, height * 0.145);
    const warehouseX = isLandscape
      ? Math.min(width * 0.67, width - 52 - warehouseW)
      : (width - 48 - warehouseW - 2);
    const warehouseY = isLandscape
      ? (wallBottom - warehouseH * 0.44)
      : (wallBottom - warehouseH * 0.24);

    // Top HUD bar (sleek compact pills)
    const hudH = isLandscape ? 32 : 34;
    const hudBar = {
      x: 10,
      y: topPad,
      w: width - 20,
      h: hudH
    };

    // Compact right-side action buttons (~1/4 previous area: 38x38 squircle icons!)
    const btnW = 38;
    const btnH = 38;
    const btnX = width - btnW - 8;
    const btnStartY = topPad + hudH + (isLandscape ? 14 : 20);
    const btnGap = 10;

    const rightButtons = {
      shop: { x: btnX, y: btnStartY, w: btnW, h: btnH, label: '商店' },
      manage: { x: btnX, y: btnStartY + btnH + btnGap, w: btnW, h: btnH, label: '管理' },
      settings: { x: btnX, y: btnStartY + (btnH + btnGap) * 2, w: btnW, h: btnH, label: '设置' }
    };

    // Modal card geometry (centered, responsive for both portrait and landscape)
    const modalW = isLandscape ? Math.min(620, width * 0.78) : Math.min(390, width * 0.92);
    const modalH = isLandscape ? Math.min(360, height * 0.86) : Math.min(600, height * 0.78);
    const modal = {
      x: (width - modalW) / 2,
      y: (height - modalH) / 2,
      w: modalW,
      h: modalH
    };

    return {
      width,
      height,
      isLandscape,
      scale,
      topPad,
      skyHeight,
      wallTop,
      wallBottom,
      yard: {
        x: yardLeft,
        y: yardTop,
        w: yardRight - yardLeft,
        h: yardBottom - yardTop,
        right: yardRight,
        bottom: yardBottom
      },
      coop: {
        x: coopX,
        y: coopY,
        w: coopW,
        h: coopH,
        cx: coopX + coopW * 0.5,
        cy: coopY + coopH * 0.68
      },
      warehouse: {
        x: warehouseX,
        y: warehouseY,
        w: warehouseW,
        h: warehouseH,
        cx: warehouseX + warehouseW * 0.5,
        cy: warehouseY + warehouseH * 0.55
      },
      hudBar,
      rightButtons,
      modal,
      yardToScreen(nx, ny) {
        return {
          x: yardLeft + nx * (yardRight - yardLeft),
          y: yardTop + ny * (yardBottom - yardTop)
        };
      },
      screenToYard(sx, sy) {
        return {
          nx: Math.max(0.04, Math.min(0.96, (sx - yardLeft) / Math.max(1, yardRight - yardLeft))),
          ny: Math.max(0.14, Math.min(0.94, (sy - yardTop) / Math.max(1, yardBottom - yardTop)))
        };
      }
    };
  }

  const Layout = { computeLayout };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Layout;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.layout = Layout;
  }
})(typeof window !== 'undefined' ? window : globalThis);
