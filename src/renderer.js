(function (globalScope) {
  'use strict';

  const Config = typeof require === 'function' ? require('./config') : globalScope.__G.config;
  const ArtKit = typeof require === 'function' ? require('./artKit') : globalScope.__G.artKit;
  const { roundRectPath, drawRoundedRect, fillEarthGrain } = ArtKit;

  const INK = '#4E2E17';
  let assetManager = null;
  const shadowCache = new WeakMap();

  function setAssets(mgr) {
    assetManager = mgr;
  }

  function getSprite(key) {
    return assetManager ? assetManager.get(key) : null;
  }

  // Generate cached tinted silhouette canvas for authentic directional sunlit cast shadows!
  function getShadowCanvas(sprite) {
    if (!sprite) return null;
    if (shadowCache.has(sprite)) return shadowCache.get(sprite);
    try {
      let c = null;
      if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
        c = wx.createCanvas();
      } else if (typeof document !== 'undefined') {
        c = document.createElement('canvas');
      }
      if (!c) return null;
      const maxDim = 160;
      const ratio = Math.min(maxDim / Math.max(1, sprite.width), maxDim / Math.max(1, sprite.height), 1);
      c.width = Math.max(4, Math.round(sprite.width * ratio));
      c.height = Math.max(4, Math.round(sprite.height * ratio));
      const g = c.getContext('2d');
      g.drawImage(sprite, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#2B1F14';
      g.fillRect(0, 0, c.width, c.height);
      shadowCache.set(sprite, c);
      return c;
    } catch (e) {
      return null;
    }
  }

  // Project a sprite's real silhouette onto the courtyard earth (matching upper-right morning sun!)
  function drawDirectionalCastShadow(ctx, sprite, cx, baseY, drawW, drawH, dir, opacity) {
    const sh = getShadowCanvas(sprite);
    if (!sh) return;
    ctx.save();
    ctx.translate(cx, baseY);
    // Morning sun from upper-right -> cast shadow stretches softly to lower-left!
    ctx.transform(1, 0, -0.78, 0.26, 0, 0);
    ctx.scale(dir || 1, 1);
    ctx.globalAlpha = opacity != null ? opacity : 0.26;
    ctx.drawImage(sh, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  }

  // True 3/4 perspective depth scaling (smaller near back wall, naturally larger near foreground!)
  function getDepthScale(ny) {
    const clamped = Math.max(0, Math.min(1, ny != null ? ny : 0.5));
    return 0.74 + clamped * 0.40;
  }

  // Subtle shade factor for the cool dappled bamboo/wall shade on upper-left yard
  function getSunFactor(nx, ny) {
    if (nx == null || ny == null) return 1.0;
    const inBambooShade = nx < 0.30 && ny < 0.42;
    const nearWall = ny < 0.14;
    return inBambooShade ? 0.62 : (nearWall ? 0.78 : 1.0);
  }

  function getChickenSpriteKey(chicken) {
    if (chicken.isChick) return 'chick_fluffy';
    if (chicken.gender === 'rooster') return 'chicken_rooster';
    return 'chicken_' + (chicken.breed || 'sanhuang');
  }

  function formatDuration(ms) {
    if (ms <= 0) return '即将完成';
    const totalSec = Math.ceil(ms / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    if (days > 0) return `${days}天${hours}时`;
    if (hours > 0) return `${hours}时${mins}分`;
    return `${Math.max(1, mins)}分钟`;
  }

  // =========================================================================
  // 1. CHARACTERS: High-craft hand-illustrated Chickens (6 Breeds) & Puppy
  // =========================================================================
  function drawChicken(ctx, x, y, chicken, scale, time, isIcon) {
    const breed = Config.BREEDS[chicken.breed] || Config.BREEDS.sanhuang;
    const col = breed.colors;
    const isChick = !!chicken.isChick;
    const isRooster = !isChick && chicken.gender === 'rooster';
    const dir = isIcon ? 1 : (chicken.dir || 1);
    const act = isIcon ? 'idle' : (chicken.action || 'idle');
    const phase = isIcon ? 0 : (chicken.walkPhase || 0);
    const seed = (chicken.nx || 0.5) * 37 + (chicken.ny || 0.5) * 19;

    const sizeMul = isChick ? 0.68 : (isRooster ? 1.14 : 1.02);
    const s = (scale || 1) * sizeMul;

    let hopY = 0;
    let bodyTilt = 0;
    let wingAngle = 0;
    let headBob = 0;
    let beakOpen = 0;
    let sx = 1;
    let sy = 1;

    if (!isIcon) {
      if (act === 'walk') {
        const step = Math.abs(Math.sin(phase));
        hopY = -step * 3.8 * s;
        bodyTilt = Math.sin(phase) * 0.055;
        sx = 1 + (1 - step) * 0.03;
        sy = 1 - (1 - step) * 0.03;
      } else if (act === 'flap') {
        const fl = Math.abs(Math.sin(phase * 1.45));
        hopY = -fl * 17 * s - 4 * s;
        wingAngle = Math.sin(phase * 2.4) * 0.92;
        bodyTilt = -0.12;
        sx = 0.95;
        sy = 1.07;
      } else if (act === 'cluck') {
        headBob = -Math.abs(Math.sin(time * 15)) * 3.2 * s;
        beakOpen = 0.5 + 0.5 * Math.sin(time * 22);
        sx = 0.96;
        sy = 1.05;
      } else if (act === 'poop') {
        hopY = 4 * s;
        bodyTilt = 0.2;
        sx = 1.08;
        sy = 0.9;
      } else if (act === 'peck') {
        const pk = Math.abs(Math.sin(time * 13));
        bodyTilt = 0.34 * pk;
        headBob = 6 * s * pk;
      } else if (act === 'brood') {
        hopY = 5.5 * s;
        sx = 1.1;
        sy = 0.9;
      } else {
        const br = Math.sin(time * 2.6 + seed);
        hopY = br * 1.1 * s;
        sx = 1 + br * 0.02;
        sy = 1 - br * 0.02;
      }
    }

    // Natural blinking every ~4 seconds
    const blinkCycle = (time + seed) % 4.3;
    const isBlinking = !isIcon && blinkCycle > 4.16;

    // Photorealistic articulated sprite rendering (true real-world scale, directional cast shadow, restrained natural gait!)
    const sprite = getSprite(getChickenSpriteKey(chicken));
    if (sprite) {
      const depth = isIcon ? 1.0 : getDepthScale(chicken.ny);
      const sunF = isIcon ? 1.0 : getSunFactor(chicken.nx, chicken.ny);
      // True architectural proportions relative to 2m wooden courtyard gate (~115px)!
      const targetH = isIcon
        ? (isChick ? 36 : (isRooster ? 48 : 44)) * (scale || 1)
        : (isChick ? 24 : (isRooster ? 54 : 46)) * (scale || 1) * depth;
      const ratio = sprite.width / Math.max(1, sprite.height);
      const drawH = targetH;
      const drawW = drawH * ratio;

      ctx.save();
      ctx.translate(x, y);

      const footY = isIcon ? drawH * 0.48 : 8 * (scale || 1) * depth;

      // 1. Real silhouette directional sunlight shadow + tight ambient occlusion under feet!
      if (!isIcon) {
        const shLift = act === 'flap' ? Math.abs(Math.sin(phase * 1.4)) * 7 * (scale || 1) * depth : 0;
        drawDirectionalCastShadow(ctx, sprite, 0, footY - 1, drawW * 0.96, drawH * 0.96, dir, 0.25 * sunF);

        const shW = Math.max(12, drawW * 0.34);
        const shH = Math.max(3.5, drawH * 0.085);
        const sg = ctx.createRadialGradient(0, footY - 1, 1, 0, footY - 1, shW);
        sg.addColorStop(0, 'rgba(38, 24, 10, 0.44)');
        sg.addColorStop(0.65, 'rgba(38, 24, 10, 0.16)');
        sg.addColorStop(1, 'rgba(38, 24, 10, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(0, footY - 1, shW, shH, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle lift only on genuine flap hop (restrained & natural!)
        ctx.translate(0, footY - shLift);
      } else {
        ctx.translate(0, footY);
      }

      ctx.scale(dir, 1);

      if (isIcon) {
        ctx.drawImage(sprite, -drawW / 2, -drawH, drawW, drawH);
      } else {
        const sw = sprite.width;
        const sh = sprite.height;
        const legYFrac = isChick ? 0.80 : (isRooster ? 0.76 : (chicken.breed === 'taihe' ? 0.82 : 0.78));
        const midXFrac = isRooster ? 0.61 : 0.51;
        const overlapFrac = 0.045;

        const isWalking = act === 'walk';
        const isFlapping = act === 'flap';
        const isBrooding = act === 'brood';
        const isPecking = act === 'peck';
        const isClucking = act === 'cluck';
        const isPooping = act === 'poop';

        // Restrained, lifelike real-chicken biomechanics (zero exaggerated cartoon bouncing!)
        const strideSin = Math.sin(phase);
        const legSwing = isWalking ? strideSin * 0.17 : (isFlapping ? Math.sin(phase * 1.6) * 0.24 : 0);
        const backLift = isWalking ? Math.max(0, strideSin) * 1.9 * (scale || 1) * depth : (isFlapping ? 2.5 * depth : 0);
        const frontLift = isWalking ? Math.max(0, -strideSin) * 1.9 * (scale || 1) * depth : (isFlapping ? 1.5 * depth : 0);

        // Subtle natural chicken head-nod synced to footsteps + quiet idle curiosity
        const walkHeadBob = isWalking ? Math.sin(phase * 2 - 0.35) * 0.026 : 0;
        const idleLook = act === 'idle' ? Math.sin(time * 1.4 + seed) * 0.012 : 0;
        const cluckStretch = isClucking ? Math.abs(Math.sin(time * 14)) : 0;
        // Realistic quick double-peck rhythm
        const peckDip = isPecking ? Math.pow(Math.abs(Math.sin(time * 11)), 1.5) : 0;
        // Subtle 3D perspective pitch when walking toward camera vs away toward wall
        const depthTilt = isWalking ? Math.max(-0.04, Math.min(0.04, (chicken.vy || 0) * 0.75)) : 0;

        const hipY = -drawH * (1 - legYFrac);
        const hipBackX = drawW * (midXFrac - 0.5) - drawW * 0.06;
        const hipFrontX = drawW * (midXFrac - 0.5) + drawW * 0.06;

        const srcLegTop = Math.max(0, Math.floor((legYFrac - overlapFrac) * sh));
        const srcLegH = sh - srcLegTop;
        const dstLegH = drawH * (srcLegH / sh);
        const splitSrcX = Math.floor(midXFrac * sw);

        if (!isBrooding) {
          ctx.save();
          ctx.translate(hipBackX, hipY - backLift);
          ctx.rotate(legSwing);
          ctx.drawImage(
            sprite,
            0, srcLegTop, splitSrcX, srcLegH,
            -drawW / 2 - hipBackX, -drawH * overlapFrac, drawW * midXFrac, dstLegH
          );
          ctx.restore();

          ctx.save();
          ctx.translate(hipFrontX, hipY - frontLift);
          ctx.rotate(-legSwing);
          ctx.drawImage(
            sprite,
            splitSrcX, srcLegTop, sw - splitSrcX, srcLegH,
            drawW * (midXFrac - 0.5) - hipFrontX, -drawH * overlapFrac, drawW * (1 - midXFrac), dstLegH
          );
          ctx.restore();
        }

        const srcBodyH = Math.min(sh, Math.ceil((legYFrac + 0.03) * sh));
        const dstBodyH = drawH * (srcBodyH / sh);
        const bodyBobY = isWalking
          ? -Math.abs(Math.sin(phase)) * 1.1 * (scale || 1) * depth
          : (isBrooding ? drawH * 0.16 : Math.sin(time * 2.2 + seed) * 0.35 * depth);
        const bodyRot = isWalking
          ? (0.015 + Math.sin(phase * 2) * 0.014 + depthTilt)
          : (isPecking ? peckDip * 0.28 : (isClucking ? -0.06 * cluckStretch : (isPooping ? 0.12 : 0)));
        const shearX = walkHeadBob + idleLook + (isPecking ? peckDip * 0.07 : 0) - (isClucking ? cluckStretch * 0.04 : 0);
        const bSx = 1 + (isPooping ? 0.05 : 0);
        const bSy = 1 + (isClucking ? cluckStretch * 0.04 : 0) - (isPooping ? 0.07 : 0);

        ctx.save();
        ctx.translate(0, hipY + bodyBobY);
        ctx.rotate(bodyRot);
        ctx.transform(bSx, 0, shearX, bSy, 0, 0);
        ctx.drawImage(
          sprite,
          0, 0, sw, srcBodyH,
          -drawW / 2, -drawH * legYFrac, drawW, dstBodyH
        );

        // Restrained natural wing flutter on flap
        if (isFlapping) {
          const wingAngle = Math.sin(phase * 2.4) * 0.42;
          const wCx = -drawW * 0.06;
          const wCy = -drawH * 0.44;
          ctx.save();
          ctx.translate(wCx, wCy);
          ctx.rotate(wingAngle);
          ctx.beginPath();
          ctx.ellipse(0, 0, drawW * 0.24, drawH * 0.14, -0.18, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(
            sprite,
            0, 0, sw, srcBodyH,
            -drawW / 2 - wCx, -drawH * legYFrac - wCy, drawW, dstBodyH
          );
          ctx.restore();
        }

        // Cool dappled shade tint when chicken walks under the bamboo/wall shade
        if (sunF < 0.85) {
          ctx.save();
          ctx.globalAlpha = (1 - sunF) * 0.22;
          const shSil = getShadowCanvas(sprite);
          if (shSil) ctx.drawImage(shSil, -drawW / 2, -drawH * legYFrac, drawW, drawH);
          ctx.restore();
        }

        if (isClucking) {
          ctx.strokeStyle = 'rgba(255, 246, 212, 0.82)';
          ctx.lineWidth = 1.6;
          const pulse = (time * 7) % 1;
          ctx.beginPath();
          ctx.arc(drawW * 0.44, -drawH * 0.60, 4 + pulse * 8, -0.45, 0.45);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      // Subtle, refined translucent name tag that doesn't overpower the realistic chicken
      if (!isIcon) {
        const tagY = y + footY - drawH - 9;
        const label = chicken.name + (isChick ? '(小)' : '');
        ctx.save();
        ctx.font = `600 ${Math.round(9.5 * (scale || 1))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        const tw = ctx.measureText(label).width;
        const pw = tw + 16;
        const ph = 15.5;

        drawRoundedRect(ctx, x - pw / 2, tagY - ph / 2, pw, ph, 8, 'rgba(34, 22, 12, 0.60)', 'rgba(255, 238, 200, 0.38)', 0.9);
        const h = chicken.happiness || 50;
        ctx.fillStyle = h >= 75 ? '#7EE081' : (h >= 45 ? '#F5C451' : '#EB6A5B');
        ctx.beginPath(); ctx.arc(x - pw / 2 + 6.5, tagY, 2.5, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#FFF8EA';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x - pw / 2 + 12, tagY + 0.5);

        if (act === 'brood') {
          const bText = '孵蛋中';
          const bw = ctx.measureText(bText).width + 10;
          drawRoundedRect(ctx, x - bw / 2, tagY - 22, bw, 15, 7.5, 'rgba(196, 62, 46, 0.88)');
          ctx.fillStyle = '#FFF';
          ctx.textAlign = 'center';
          ctx.fillText(bText, x, tagY - 14);
        }

        if (chicken.bubble) {
          ctx.font = `600 ${Math.round(10.5 * (scale || 1))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
          const bW = ctx.measureText(chicken.bubble).width + 14;
          const bH = 20;
          const bY = tagY - 22;
          drawRoundedRect(ctx, x - bW / 2, bY - bH / 2, bW, bH, 10, 'rgba(255, 251, 240, 0.92)', 'rgba(156, 112, 62, 0.65)', 1.1);
          ctx.fillStyle = '#4B2E14';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(chicken.bubble, x, bY + 0.5);
        }
        ctx.restore();
      }
      return;
    }

    ctx.save();
    ctx.translate(x, y);

    // Soft grounded contact shadow
    if (!isIcon) {
      const shScale = Math.max(0.65, 1 + hopY / (42 * s));
      const sg = ctx.createRadialGradient(0, 14.5 * s, 2 * s, 0, 14.5 * s, 21 * s * shScale);
      sg.addColorStop(0, 'rgba(74, 46, 18, 0.32)');
      sg.addColorStop(0.65, 'rgba(74, 46, 18, 0.14)');
      sg.addColorStop(1, 'rgba(74, 46, 18, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, 14.5 * s, 21 * s * shScale, 7 * s * shScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(0, hopY);
    ctx.scale(dir * sx, sy);
    ctx.rotate(bodyTilt);

    // Legs with toes (hidden when brooding)
    if (act !== 'brood') {
      const legSwing = act === 'walk' ? Math.sin(phase) * 5.2 * s : 0;
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(3, 3.8 * s);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const drawLeg = (ox, swing) => {
        // Outline
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(2.6, 3.5 * s);
        ctx.beginPath();
        ctx.moveTo(ox * s, 7 * s);
        ctx.lineTo((ox + swing) * s, 14.8 * s);
        ctx.lineTo((ox + swing + 4.8) * s, 15.8 * s);
        ctx.moveTo((ox + swing) * s, 14.8 * s);
        ctx.lineTo((ox + swing - 2.2) * s, 15.8 * s);
        ctx.stroke();
        // Inner color
        ctx.strokeStyle = col.legs;
        ctx.lineWidth = Math.max(1.5, 2.0 * s);
        ctx.stroke();
      };
      drawLeg(-4.2, -legSwing);
      drawLeg(4.2, legSwing);
    }

    if (isChick) {
      // Adorable fluffy storybook chick
      const bg = ctx.createRadialGradient(4 * s, -6 * s, 2 * s, 0, 1 * s, 18 * s);
      bg.addColorStop(0, '#FFF6B8');
      bg.addColorStop(0.55, col.chick);
      bg.addColorStop(1, col.wing);

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * s, 14 * s, 12.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Fluffy head
      const hg = ctx.createRadialGradient(10 * s, -12 * s, 1.5 * s, 8 * s, -9 * s, 11 * s);
      hg.addColorStop(0, '#FFF8C8');
      hg.addColorStop(0.6, col.chick);
      hg.addColorStop(1, col.wing);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(8 * s, -9 * s + headBob * 0.5, 9.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Tiny fluffy head tuft
      ctx.fillStyle = col.chick;
      ctx.beginPath();
      ctx.moveTo(6 * s, -18 * s + headBob * 0.5);
      ctx.quadraticCurveTo(4 * s, -22 * s + headBob * 0.5, 9 * s, -18.5 * s + headBob * 0.5);
      ctx.fill();

      // Little wing
      ctx.save();
      ctx.translate(-2 * s, 0.5 * s);
      ctx.rotate(wingAngle);
      ctx.fillStyle = col.wing;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.ellipse(0, 1 * s, 7.2 * s, 4.8 * s, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Beak
      ctx.fillStyle = col.beak;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(16.5 * s, -10.5 * s + headBob * 0.5);
      ctx.lineTo(22.5 * s, -8.5 * s + headBob * 0.5);
      ctx.lineTo(16.5 * s, -6 * s + headBob * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Big glossy eye
      const ey = -10.4 * s + headBob * 0.5;
      if (isBlinking) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(11.5 * s, ey + 1 * s, 2.3 * s, Math.PI, 0);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#23160E';
        ctx.beginPath();
        ctx.arc(11.5 * s, ey, 2.5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(12.3 * s, ey - 0.9 * s, 0.95 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rosy cheek blush
      ctx.fillStyle = 'rgba(244, 108, 114, 0.48)';
      ctx.beginPath();
      ctx.ellipse(9.5 * s, -6.8 * s + headBob * 0.5, 2.8 * s, 1.7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Adult Hen / Rooster — Rich Volumetric Storybook Style
      // 1. Multi-layered Tail Feathers
      ctx.save();
      ctx.translate(-14 * s, -2 * s);
      if (isRooster) {
        const plumes = [
          { col: '#1F4B47', cx: -15, cy: -22, ex: -23, ey: -8 },
          { col: col.tail, cx: -12, cy: -16, ex: -19, ey: -2 },
          { col: col.wing, cx: -9, cy: -11, ex: -15, ey: 3 }
        ];
        for (const p of plumes) {
          ctx.fillStyle = p.col;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(3 * s, 2 * s);
          ctx.quadraticCurveTo(p.cx * s, p.cy * s, p.ex * s, p.ey * s);
          ctx.quadraticCurveTo((p.cx + 5) * s, (p.cy + 10) * s, 4 * s, 7 * s);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        const tailH = col.pattern === 'sleek' ? 20 : 14;
        const tCols = [col.tail, col.wing];
        for (let i = 0; i < 2; i++) {
          ctx.fillStyle = tCols[i];
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(3 * s, (2 + i * 2) * s);
          ctx.quadraticCurveTo((-8 - i * 3) * s, (-tailH + i * 4) * s, (-14 + i * 2) * s, (-tailH + 6 + i * 4) * s);
          ctx.quadraticCurveTo(-7 * s, (5 + i) * s, 4 * s, 8 * s);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();

      // 2. Plump Shaded Body
      const bodyGrad = ctx.createRadialGradient(4 * s, -5 * s, 3 * s, 0, 2 * s, 20 * s);
      bodyGrad.addColorStop(0, col.belly);
      bodyGrad.addColorStop(0.55, col.body);
      bodyGrad.addColorStop(1, col.wing);

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * s, 17.5 * s, 13.2 * s, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Soft sunlit rim highlight on top back
      ctx.fillStyle = 'rgba(255, 252, 232, 0.28)';
      ctx.beginPath();
      ctx.ellipse(-2 * s, -8.5 * s, 10 * s, 3.2 * s, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Breed-specific plumage textures
      if (col.pattern === 'barred') {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0.5 * s, 17 * s, 12.8 * s, -0.08, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#34383F';
        for (let bx = -17; bx <= 17; bx += 4.8) {
          ctx.beginPath();
          ctx.ellipse(bx * s, 0, 1.4 * s, 14 * s, 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (col.pattern === 'speckled') {
        ctx.fillStyle = '#5E3D22';
        const spots = [[-8, -4], [-3, -6], [3, -4], [-10, 2], [-4, 2], [2, 4], [8, -1], [-1, -1]];
        for (const [sx0, sy0] of spots) {
          ctx.beginPath();
          ctx.ellipse(sx0 * s, sy0 * s, 2.1 * s, 1.15 * s, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (col.pattern === 'silkie') {
        ctx.fillStyle = '#FFFFFF';
        for (let a = 0; a < 8; a++) {
          const ang = -2.7 + a * 0.42;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * 14.5 * s, Math.sin(ang) * 10.5 * s, 4.8 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crisp warm-ink contour
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.ellipse(0, 0.5 * s, 17.5 * s, 13.2 * s, -0.08, 0, Math.PI * 2);
      ctx.stroke();

      // 3. Neck & Head
      const hx = 12 * s;
      const hy = -12.5 * s + headBob;

      // Neck & decorative hackle feathers
      ctx.fillStyle = col.pattern === 'hackle' ? '#F6D482' : col.body;
      ctx.beginPath();
      ctx.ellipse(9.5 * s, -6 * s + headBob * 0.5, 8.6 * s, 9.8 * s, 0.22, 0, Math.PI * 2);
      ctx.fill();
      if (col.pattern === 'hackle') {
        // Golden scalloped neck collar for Wenchang
        ctx.strokeStyle = '#B86A24';
        ctx.lineWidth = 1;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc((9 + i * 3.5) * s, -1.5 * s, 2.5 * s, 0, Math.PI);
          ctx.stroke();
        }
      }

      // Head sphere
      const headGrad = ctx.createRadialGradient(hx + 2 * s, hy - 3 * s, 1.5 * s, hx, hy, 9.5 * s);
      if (col.pattern === 'silkie') {
        headGrad.addColorStop(0, '#62506B');
        headGrad.addColorStop(1, '#3D2E45');
      } else {
        headGrad.addColorStop(0, col.belly);
        headGrad.addColorStop(0.65, col.body);
        headGrad.addColorStop(1, col.wing);
      }
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.arc(hx, hy, 8.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.55;
      ctx.stroke();

      // Comb (鸡冠)
      if (col.pattern === 'silkie') {
        ctx.fillStyle = col.comb;
        ctx.beginPath(); ctx.arc(hx + 3.5 * s, hy - 6.5 * s, 3.8 * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#C9C2B6';
        ctx.lineWidth = 1;
        const puffs = [[-2, -8, 5.2], [-6, -5, 4.2], [1, -9.5, 4]];
        for (const [px, py, pr] of puffs) {
          ctx.beginPath(); ctx.arc(hx + px * s, hy + py * s, pr * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      } else {
        const cs = isRooster ? 1.48 : 1.02;
        ctx.fillStyle = col.comb;
        ctx.strokeStyle = '#7E1A12';
        ctx.lineWidth = 1.1;
        const lobes = [[-2.4, -7.6, 3.3], [1.4, -8.8, 3.8], [5.0, -7.0, 2.9]];
        for (const [lx, ly, lr] of lobes) {
          ctx.beginPath();
          ctx.arc(hx + lx * s, hy + ly * s * cs, lr * s * cs, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Wattle (肉垂)
      ctx.fillStyle = col.comb;
      ctx.strokeStyle = '#7E1A12';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(hx + 6.6 * s, hy + 4.8 * s, 2.6 * s, (isRooster ? 4.6 : 3.0) * s, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Beak
      ctx.fillStyle = col.beak;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(hx + 7.2 * s, hy - 1.8 * s);
      ctx.lineTo(hx + 15 * s, hy + (0.2 - beakOpen * 1.6) * s);
      ctx.lineTo(hx + 7.2 * s, hy + 2.4 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (beakOpen > 0.12) {
        ctx.beginPath();
        ctx.moveTo(hx + 7.2 * s, hy + 1.5 * s);
        ctx.lineTo(hx + 13.5 * s, hy + (2.8 + beakOpen * 2.6) * s);
        ctx.lineTo(hx + 7.2 * s, hy + 3.8 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Expressive Eye & Rosy Cheek
      if (isBlinking) {
        ctx.strokeStyle = col.pattern === 'silkie' ? '#EFE8F5' : '#24170E';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(hx + 3.4 * s, hy - 1.4 * s, 2.2 * s, Math.PI, 0);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1D140E';
        ctx.beginPath();
        ctx.arc(hx + 3.4 * s, hy - 1.8 * s, 2.35 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(hx + 4.2 * s, hy - 2.6 * s, 0.9 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(hx + 2.8 * s, hy - 1.0 * s, 0.45 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(244, 106, 114, 0.42)';
      ctx.beginPath();
      ctx.ellipse(hx + 2.0 * s, hy + 2.0 * s, 2.6 * s, 1.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4. Layered Wing
      ctx.save();
      ctx.translate(-2 * s, -0.5 * s);
      ctx.rotate(wingAngle);
      const wingGrad = ctx.createLinearGradient(0, -6 * s, 0, 8 * s);
      wingGrad.addColorStop(0, col.pattern === 'barred' ? '#525760' : col.body);
      wingGrad.addColorStop(1, col.pattern === 'barred' ? '#2F333A' : col.wing);
      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      ctx.ellipse(0, 1.5 * s, 11 * s, 6.8 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
      if (col.pattern === 'barred') {
        ctx.strokeStyle = '#EAEAE6';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(-5 * s, -2 * s); ctx.lineTo(-5 * s, 5 * s);
        ctx.moveTo(0, -3 * s); ctx.lineTo(0, 6 * s);
        ctx.moveTo(5 * s, -2 * s); ctx.lineTo(5 * s, 5 * s);
        ctx.stroke();
      } else {
        // Delicate wing feather scallops
        ctx.strokeStyle = 'rgba(78, 46, 23, 0.32)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(-4 * s, 2.5 * s, 3.2 * s, 0.1, Math.PI - 0.1);
        ctx.arc(2 * s, 3 * s, 3.2 * s, 0.1, Math.PI - 0.1);
        ctx.stroke();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.ellipse(0, 1.5 * s, 11 * s, 6.8 * s, -0.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Overhead name tag & speech bubble (yard only)
    if (!isIcon) {
      const tagY = y - (isChick ? 31 : 40) * (scale || 1) + hopY;
      const label = chicken.name + (isChick ? '(小)' : '');
      ctx.save();
      ctx.font = `bold ${Math.round(11 * (scale || 1))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      const tw = ctx.measureText(label).width;
      const pw = tw + 20;
      const ph = 19;

      drawRoundedRect(ctx, x - pw / 2, tagY - ph / 2, pw, ph, 9.5, 'rgba(54, 33, 16, 0.82)', 'rgba(255, 235, 190, 0.65)', 1.1);

      // Happiness status gem dot
      const h = chicken.happiness || 50;
      ctx.fillStyle = h >= 75 ? '#6CE07A' : (h >= 45 ? '#F9C74F' : '#F26B5B');
      ctx.beginPath();
      ctx.arc(x - pw / 2 + 8, tagY, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFF9EC';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x - pw / 2 + 14.5, tagY + 0.5);

      if (act === 'brood') {
        const bText = '孵蛋中';
        const bw = ctx.measureText(bText).width + 14;
        drawRoundedRect(ctx, x - bw / 2, tagY - 28, bw, 17, 8.5, '#D4493A', '#FFE3B0', 1);
        ctx.fillStyle = '#FFF';
        ctx.textAlign = 'center';
        ctx.fillText(bText, x, tagY - 19);
      }

      if (chicken.bubble) {
        ctx.font = `bold ${Math.round(11.5 * (scale || 1))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        const bW = ctx.measureText(chicken.bubble).width + 18;
        const bH = 23;
        const bY = tagY - 27;
        drawRoundedRect(ctx, x - bW / 2, bY - bH / 2, bW, bH, 11, '#FFFDF7', '#B27E46', 1.4);
        ctx.fillStyle = '#533216';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(chicken.bubble, x, bY + 0.5);
      }
      ctx.restore();
    }
  }

  function drawDog(ctx, x, y, dog, scale, time) {
    const s = (scale || 1) * 1.06;
    const dir = dog.dir || 1;
    const moving = dog.state === 'walk' || dog.state === 'fetch' || dog.state === 'deliver';
    const trot = moving ? Math.abs(Math.sin(time * 12)) * 4.2 * s : 0;
    const wag = Math.sin(time * (moving ? 19 : 9)) * 0.48;

    const dogSprite = getSprite('dog_rural');
    if (dogSprite) {
      const depth = getDepthScale(dog.ny);
      const sunF = getSunFactor(dog.nx, dog.ny);
      const drawH = 52 * (scale || 1) * depth;
      const drawW = drawH * (dogSprite.width / Math.max(1, dogSprite.height));
      const tilt = moving ? Math.sin(time * 10) * 0.035 : 0;
      const sw = dogSprite.width;
      const sh = dogSprite.height;
      const legYFrac = 0.64;
      const midXFrac = 0.48;
      const dogSwing = moving ? Math.sin(time * 10) * 0.24 : 0;
      const dogFootY = 8 * (scale || 1) * depth;
      const gentleTrot = moving ? Math.abs(Math.sin(time * 10)) * 2.0 * (scale || 1) * depth : 0;

      ctx.save();
      ctx.translate(x, y);
      drawDirectionalCastShadow(ctx, dogSprite, 0, dogFootY - 1, drawW * 0.96, drawH * 0.96, dir, 0.25 * sunF);
      const sg = ctx.createRadialGradient(0, dogFootY - 1, 2, 0, dogFootY - 1, drawW * 0.42);
      sg.addColorStop(0, 'rgba(38, 24, 10, 0.40)');
      sg.addColorStop(1, 'rgba(38, 24, 10, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(0, dogFootY - 1, drawW * 0.42, 5.5 * (scale || 1) * depth, 0, 0, Math.PI * 2); ctx.fill();

      ctx.translate(0, dogFootY - gentleTrot);
      ctx.scale(dir, 1);

      const hipY = -drawH * (1 - legYFrac);
      const srcLegTop = Math.floor((legYFrac - 0.05) * sh);
      const srcLegH = sh - srcLegTop;
      const dstLegH = drawH * (srcLegH / sh);
      const splitX = Math.floor(midXFrac * sw);

      ctx.save();
      ctx.translate(-drawW * 0.22, hipY);
      ctx.rotate(dogSwing);
      ctx.drawImage(dogSprite, 0, srcLegTop, splitX, srcLegH, -drawW * 0.28, -drawH * 0.05, drawW * midXFrac, dstLegH);
      ctx.restore();

      ctx.save();
      ctx.translate(drawW * 0.20, hipY);
      ctx.rotate(-dogSwing);
      ctx.drawImage(dogSprite, splitX, srcLegTop, sw - splitX, srcLegH, -drawW * 0.22, -drawH * 0.05, drawW * (1 - midXFrac), dstLegH);
      ctx.restore();

      const srcBodyH = Math.ceil((legYFrac + 0.04) * sh);
      const dstBodyH = drawH * (srcBodyH / sh);
      const breath = moving ? 0 : Math.sin(time * 2.8) * 0.012;
      ctx.save();
      ctx.translate(0, hipY);
      ctx.rotate(tilt);
      ctx.scale(1 + breath, 1 - breath);
      ctx.drawImage(dogSprite, 0, 0, sw, srcBodyH, -drawW / 2, -drawH * legYFrac, drawW, dstBodyH);
      if (dog.carryingEgg) {
        drawEgg(ctx, drawW * 0.42, -drawH * 0.26, 0.72 * (scale || 1) * depth, false, time);
      }
      ctx.restore();
      ctx.restore();

      const tagY = y + dogFootY - drawH - 9 - gentleTrot;
      ctx.save();
      ctx.font = `600 ${Math.round(9.5 * (scale || 1))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      const label = dog.name;
      const pw = ctx.measureText(label).width + 16;
      drawRoundedRect(ctx, x - pw / 2, tagY - 7.5, pw, 15.5, 8, 'rgba(98, 44, 16, 0.68)', 'rgba(255, 232, 182, 0.45)', 0.9);
      ctx.fillStyle = '#FFD35C';
      ctx.beginPath(); ctx.arc(x - pw / 2 + 6.5, tagY, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFF8E8';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x - pw / 2 + 12, tagY + 0.5);

      if (dog.bubble) {
        ctx.font = `600 ${Math.round(10.5 * (scale || 1))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        const bW = ctx.measureText(dog.bubble).width + 14;
        drawRoundedRect(ctx, x - bW / 2, tagY - 30, bW, 20, 10, 'rgba(255, 251, 240, 0.92)', 'rgba(156, 112, 62, 0.65)', 1.1);
        ctx.fillStyle = '#4B2E14';
        ctx.textAlign = 'center';
        ctx.fillText(dog.bubble, x, tagY - 20);
      }
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(x, y);

    // Soft grounded shadow
    const sg = ctx.createRadialGradient(0, 15 * s, 2 * s, 0, 15 * s, 23 * s);
    sg.addColorStop(0, 'rgba(72, 46, 18, 0.3)');
    sg.addColorStop(1, 'rgba(72, 46, 18, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(0, 15 * s, 23 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -trot);
    ctx.scale(dir, 1);

    // Fluffy wagging tail
    ctx.save();
    ctx.translate(-17 * s, -2 * s);
    ctx.rotate(-0.6 + wag);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-7 * s, -9 * s, -2 * s, -15 * s);
    ctx.stroke();
    ctx.strokeStyle = '#DC9B48';
    ctx.lineWidth = 4.2 * s;
    ctx.stroke();
    ctx.restore();

    // Legs
    const legSwing = moving ? Math.sin(time * 12) * 5.2 * s : 0;
    const legs = [
      [-10, 6, -10 - legSwing, 15],
      [-5, 6, -5 + legSwing, 15],
      [7, 6, 7 + legSwing, 15],
      [12, 6, 12 - legSwing, 15]
    ];
    ctx.lineCap = 'round';
    for (const [x1, y1, x2, y2] of legs) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.4 * s;
      ctx.beginPath(); ctx.moveTo(x1 * s, y1 * s); ctx.lineTo(x2 * s, y2 * s); ctx.stroke();
      ctx.strokeStyle = '#C98738';
      ctx.lineWidth = 3.4 * s;
      ctx.stroke();
    }

    // Body with warm shading
    const bg = ctx.createRadialGradient(3 * s, -4 * s, 3 * s, 0, 2 * s, 20 * s);
    bg.addColorStop(0, '#F0B866');
    bg.addColorStop(0.65, '#D79542');
    bg.addColorStop(1, '#AE6E24');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 1 * s, 18.5 * s, 11.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FBE8C6';
    ctx.beginPath();
    ctx.ellipse(2 * s, 5.5 * s, 12 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 1 * s, 18.5 * s, 11.2 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Red collar + gleaming gold bell
    ctx.strokeStyle = '#C83226';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath(); ctx.moveTo(10 * s, -7 * s); ctx.lineTo(15.5 * s, 2.5 * s); ctx.stroke();
    ctx.fillStyle = '#FFD359';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(15.5 * s, 3 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Head
    const hg = ctx.createRadialGradient(18 * s, -13 * s, 2 * s, 16 * s, -9 * s, 11 * s);
    hg.addColorStop(0, '#F3BE6E');
    hg.addColorStop(1, '#CE8C3B');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(16 * s, -9.5 * s, 9.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Snout & nose
    ctx.fillStyle = '#FBEAD0';
    ctx.beginPath(); ctx.ellipse(23.5 * s, -7.2 * s, 5.8 * s, 4.4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#261B15';
    ctx.beginPath(); ctx.ellipse(27.5 * s, -8.8 * s, 2.4 * s, 1.9 * s, 0, 0, Math.PI * 2); ctx.fill();

    // Floppy ear
    ctx.fillStyle = '#A86724';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(10.5 * s, -9 * s, 4.4 * s, 7.6 * s, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Glossy eye & blush
    ctx.fillStyle = '#201610';
    ctx.beginPath(); ctx.arc(19.2 * s, -11.4 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.beginPath(); ctx.arc(19.9 * s, -12.1 * s, 0.85 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(244, 112, 118, 0.4)';
    ctx.beginPath(); ctx.ellipse(17.5 * s, -7.8 * s, 2.4 * s, 1.4 * s, 0, 0, Math.PI * 2); ctx.fill();

    if (dog.carryingEgg) {
      drawEgg(ctx, 27.5 * s, -3.5 * s, 0.88 * s, false, time);
    }

    ctx.restore();

    const tagY = y - 36 * (scale || 1) - trot;
    ctx.save();
    ctx.font = `bold ${Math.round(11 * (scale || 1))}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const label = dog.name;
    const pw = ctx.measureText(label).width + 20;
    drawRoundedRect(ctx, x - pw / 2, tagY - 9.5, pw, 19, 9.5, 'rgba(136, 58, 20, 0.86)', 'rgba(255, 232, 182, 0.78)', 1.2);
    ctx.fillStyle = '#FFD35C';
    ctx.beginPath(); ctx.arc(x - pw / 2 + 8, tagY, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF8E8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x - pw / 2 + 14, tagY + 0.5);

    if (dog.bubble) {
      const bW = ctx.measureText(dog.bubble).width + 18;
      drawRoundedRect(ctx, x - bW / 2, tagY - 35, bW, 21, 10.5, '#FFFDF7', '#B27E46', 1.3);
      ctx.fillStyle = '#533216';
      ctx.textAlign = 'center';
      ctx.fillText(dog.bubble, x, tagY - 24.5);
    }
    ctx.restore();
  }

  function drawEgg(ctx, x, y, scale, glowing, time) {
    const s = scale || 1;
    const eggSprite = getSprite('egg');
    ctx.save();
    ctx.translate(x, y);

    if (glowing) {
      const pulse = 0.34 + 0.18 * Math.sin(time * 4.5);
      const rg = ctx.createRadialGradient(0, 0, 2 * s, 0, 0, 19 * s);
      rg.addColorStop(0, `rgba(255, 236, 150, ${pulse})`);
      rg.addColorStop(1, 'rgba(255, 224, 120, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 19 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(72, 46, 18, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 8.5 * s, 8 * s, 3.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    if (eggSprite) {
      const eh = 15 * s;
      const ew = eh * (eggSprite.width / Math.max(1, eggSprite.height));
      // Subtle lower-left cast shadow
      ctx.fillStyle = 'rgba(42, 28, 12, 0.26)';
      ctx.beginPath(); ctx.ellipse(-3 * s, 5.5 * s, ew * 0.55, 2.4 * s, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(eggSprite, -ew / 2, -eh / 2, ew, eh);
      ctx.restore();
      return;
    }

    const grad = ctx.createRadialGradient(-2.5 * s, -3.5 * s, 1, 0, 0, 10.5 * s);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.55, '#FBE6C7');
    grad.addColorStop(1, '#CFA36E');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.9 * s, 9.0 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7F5327';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-2.3 * s, -3.4 * s, 1.8 * s, 3.1 * s, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPoop(ctx, x, y, scale) {
    // Natural realistic tiny mottled avian dropping (replaces cartoon brown spiral & green stink lines!)
    const s = (scale || 1) * 0.72;
    ctx.save();
    ctx.translate(x, y);
    // Soft directional lower-left ground shadow
    ctx.fillStyle = 'rgba(44, 30, 14, 0.28)';
    ctx.beginPath(); ctx.ellipse(-2.5 * s, 2.4 * s, 7.5 * s, 2.8 * s, -0.1, 0, Math.PI * 2); ctx.fill();

    // Organic dark olive-brown base clump
    const g1 = ctx.createRadialGradient(1 * s, -1 * s, 0.5, 0, 1 * s, 7 * s);
    g1.addColorStop(0, '#6B5A43');
    g1.addColorStop(0.6, '#4D402F');
    g1.addColorStop(1, '#362C20');
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.ellipse(-1.5 * s, 1 * s, 5.2 * s, 2.8 * s, 0.15, 0, Math.PI * 2);
    ctx.ellipse(2.2 * s, 0.4 * s, 4.0 * s, 2.4 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Natural realistic pale cream urate cap on top
    ctx.fillStyle = 'rgba(226, 220, 206, 0.84)';
    ctx.beginPath();
    ctx.ellipse(0.5 * s, -0.8 * s, 2.8 * s, 1.5 * s, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGrassPatch(ctx, x, y, patch, scale, time) {
    const depth = getDepthScale(patch.ny);
    const sunF = getSunFactor(patch.nx, patch.ny);
    const s = (scale || 1) * depth;
    const ratio = Math.max(0.45, patch.bites / (patch.maxBites || 5));
    const sway = Math.sin(time * 1.9 + patch.nx * 12) * 0.03;
    const sp = getSprite('grass_tuft');
    if (sp) {
      ctx.save();
      ctx.translate(x, y);
      const gw = 36 * s * (0.72 + 0.28 * ratio);
      const gh = gw * (sp.height / Math.max(1, sp.width));
      // Soft earth-integrated root bed + directional sunlight shadow
      drawDirectionalCastShadow(ctx, sp, 0, 3 * s, gw * 0.92, gh * 0.92, 1, 0.22 * sunF);
      const sg = ctx.createRadialGradient(0, 3 * s, 1, 0, 3 * s, gw * 0.50);
      sg.addColorStop(0, 'rgba(62, 46, 24, 0.42)');
      sg.addColorStop(0.65, 'rgba(72, 54, 28, 0.16)');
      sg.addColorStop(1, 'rgba(72, 54, 28, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(0, 3 * s, gw * 0.50, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.transform(1, 0, sway, 1, 0, 0);
      ctx.drawImage(sp, -gw / 2, -gh + 6 * s, gw, gh);
      ctx.restore();
      return;
    }

    const swayPx = Math.sin(time * 2.4 + patch.nx * 12) * 3.2;
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(92, 68, 34, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 4 * s, 18 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();

    const blades = [
      [-11, 1, -16, -13, '#4B8E38'],
      [-6, 2, -9, -19, '#62B347'],
      [-1, 3, -1, -22, '#438432'],
      [4, 2, 7, -19, '#74C754'],
      [10, 1, 16, -14, '#50963C'],
      [-3, 3, 2, -14, '#88D863']
    ];
    ctx.lineCap = 'round';
    for (const [bx, by, tx, ty, color] of blades) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(bx * s, by * s);
      ctx.quadraticCurveTo((bx + swayPx * 0.5) * s, (ty * ratio * 0.5) * s, (tx + swayPx) * s, (ty * ratio) * s);
      ctx.stroke();
    }
    // Tiny white/yellow wildflower dot when full
    if (ratio > 0.65) {
      ctx.fillStyle = '#FFF3A8';
      ctx.beginPath(); ctx.arc((5 + swayPx * 0.6) * s, (-15 * ratio) * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawBug(ctx, x, y, bug, scale, time) {
    const s = scale || 1;
    const sp = getSprite(bug.type === 'grasshopper' ? 'bug_grasshopper' : 'bug_worm');
    ctx.save();
    ctx.translate(x, y);
    if (sp) {
      const hop = bug.type === 'grasshopper' ? Math.abs(Math.sin(bug.hopPhase)) * 12 * s : 0;
      const wig = bug.type === 'worm' ? Math.sin(bug.hopPhase) * 0.08 : 0;
      ctx.fillStyle = 'rgba(54, 38, 16, 0.24)';
      ctx.beginPath(); ctx.ellipse(0, 5 * s, 11 * s, 3.2 * s, 0, 0, Math.PI * 2); ctx.fill();

      ctx.translate(0, -hop);
      ctx.scale((bug.vx >= 0 ? 1 : -1) * (1 + wig), 1 - wig * 0.5);
      const bw = (bug.type === 'grasshopper' ? 30 : 26) * s;
      const bh = bw * (sp.height / Math.max(1, sp.width));
      ctx.drawImage(sp, -bw / 2, -bh / 2, bw, bh);
      ctx.restore();
      return;
    }
    if (bug.type === 'grasshopper') {
      const hop = Math.abs(Math.sin(bug.hopPhase)) * 12 * s;
      ctx.fillStyle = 'rgba(60, 45, 20, 0.22)';
      ctx.beginPath(); ctx.ellipse(0, 4 * s, 7.5 * s, 2.6 * s, 0, 0, Math.PI * 2); ctx.fill();

      ctx.translate(0, -hop);
      ctx.scale(bug.vx >= 0 ? 1 : -1, 1);
      ctx.fillStyle = '#6CC03A';
      ctx.strokeStyle = '#336119';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(0, 0, 8 * s, 3.4 * s, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3B721D';
      ctx.lineWidth = 1.7 * s;
      ctx.beginPath();
      ctx.moveTo(-2 * s, 0); ctx.lineTo(-6.5 * s, -5.5 * s); ctx.lineTo(-10.5 * s, 2 * s);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6.5 * s, -1 * s); ctx.lineTo(11.5 * s, -5 * s); ctx.stroke();
    } else {
      ctx.scale(bug.vx >= 0 ? 1 : -1, 1);
      for (let i = 0; i < 4; i++) {
        const wy = Math.sin(bug.hopPhase + i * 1.1) * 2.2 * s;
        ctx.fillStyle = i % 2 === 0 ? '#74C740' : '#9CE25E';
        ctx.strokeStyle = '#3E751E';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc((-6.5 + i * 4.4) * s, wy, 3.4 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#1E1E1E';
      ctx.beginPath(); ctx.arc(8.2 * s, -1 * s, 1.1 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // =========================================================================
  // 2. LAUNCH-GRADE CHINESE RURAL COURTYARD SCENE
  // =========================================================================
  function drawCourtyardScene(ctx, layout, state, time) {
    const { width, height, skyHeight, wallTop, wallBottom } = layout;
    const weather = state.data.weather || 'sunny';

    // Optional drop-in photorealistic background photo (bg_landscape.jpg / bg_portrait.jpg)
    const customBg = getSprite(layout.isLandscape ? 'bg_landscape' : 'bg_portrait') || getSprite('bg_landscape') || getSprite('bg_portrait');
    if (customBg) {
      const imgRatio = customBg.width / Math.max(1, customBg.height);
      const viewRatio = width / Math.max(1, height);
      let dw = width, dh = height, dx = 0, dy = 0;
      if (imgRatio > viewRatio) {
        dh = height; dw = height * imgRatio; dx = (width - dw) / 2;
      } else {
        dw = width; dh = width / imgRatio; dy = (height - dh) / 2;
      }
      ctx.drawImage(customBg, dx, dy, dw, dh);
      if (weather === 'rain') {
        ctx.fillStyle = 'rgba(42, 62, 82, 0.22)';
        ctx.fillRect(0, 0, width, height);
      }
      drawCoop(ctx, layout.coop, state, time);
      drawWarehouse(ctx, layout.warehouse, state, time);
      return;
    }

    // 1. Rich Multi-Stop Pastoral Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, skyHeight + 24);
    if (weather === 'rain') {
      skyGrad.addColorStop(0, '#5B7285');
      skyGrad.addColorStop(0.55, '#8FA2B0');
      skyGrad.addColorStop(1, '#C4CFD4');
    } else if (weather === 'breeze') {
      skyGrad.addColorStop(0, '#5AA6DC');
      skyGrad.addColorStop(0.55, '#9FD2EC');
      skyGrad.addColorStop(1, '#E9F4E8');
    } else {
      skyGrad.addColorStop(0, '#5BA5DA');
      skyGrad.addColorStop(0.45, '#9BD1EC');
      skyGrad.addColorStop(0.82, '#E5F0DF');
      skyGrad.addColorStop(1, '#FBEFD4');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, skyHeight + 24);

    // Warm sunlit halo & crepuscular rays
    if (weather === 'sunny') {
      const sunX = width * 0.80;
      const sunY = skyHeight * 0.34;
      const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 95);
      glow.addColorStop(0, 'rgba(255, 250, 214, 0.96)');
      glow.addColorStop(0.32, 'rgba(255, 232, 162, 0.48)');
      glow.addColorStop(0.7, 'rgba(255, 224, 150, 0.12)');
      glow.addColorStop(1, 'rgba(255, 224, 150, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sunX, sunY, 95, 0, Math.PI * 2); ctx.fill();
    }

    // Soft shaded watercolor clouds
    for (let i = 0; i < 3; i++) {
      const cx = ((time * (6 + i * 2.5) + i * width * 0.39) % (width + 150)) - 75;
      const cy = skyHeight * (0.24 + (i % 2) * 0.24);
      drawFluffyCloud(ctx, cx, cy, 0.85 + (i % 2) * 0.2, weather === 'rain');
    }

    // 2. Three-Layer Misty Ink-Wash Shan-Shui Mountains + Distant Village Roofs & Chimney Smoke
    drawDistantLandscape(ctx, layout, weather, time);

    // 3. Articulated Bamboo Grove & Painterly Persimmon Tree behind courtyard wall
    drawBackyardFoliage(ctx, layout, time);

    // 4. Courtyard Wall (Weathered Plaster + Blue-Brick Dado + Layered 3D 青瓦 Eaves)
    const wallH = wallBottom - wallTop;
    const wallGrad = ctx.createLinearGradient(0, wallTop, 0, wallBottom);
    wallGrad.addColorStop(0, '#F7EFE0');
    wallGrad.addColorStop(0.55, '#ECE0C9');
    wallGrad.addColorStop(1, '#D8C5A5');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, wallTop, width, wallH);

    // Subtle organic plaster texture on wall
    fillEarthGrain(ctx, 0, wallTop, width, wallH);

    // Cast shadow beneath the roof eaves onto the plaster wall
    const eaveShadow = ctx.createLinearGradient(0, wallTop + 6, 0, wallTop + 26);
    eaveShadow.addColorStop(0, 'rgba(54, 38, 22, 0.26)');
    eaveShadow.addColorStop(1, 'rgba(54, 38, 22, 0)');
    ctx.fillStyle = eaveShadow;
    ctx.fillRect(0, wallTop + 6, width, 20);

    // Traditional Blue-Grey Brick Wainscot (青砖墙裙) at bottom of wall
    const dadoH = Math.min(22, Math.max(15, wallH * 0.2));
    const dadoY = wallBottom - dadoH;
    const brickGrad = ctx.createLinearGradient(0, dadoY, 0, wallBottom);
    brickGrad.addColorStop(0, '#96938C');
    brickGrad.addColorStop(1, '#75726B');
    ctx.fillStyle = brickGrad;
    ctx.fillRect(0, dadoY, width, dadoH);
    // Brick cap ledge
    ctx.fillStyle = '#B5AFA4';
    ctx.fillRect(0, dadoY - 2, width, 3);
    // Staggered brick mortar joints
    ctx.strokeStyle = 'rgba(52, 48, 42, 0.35)';
    ctx.lineWidth = 1;
    const rowH = dadoH / 2;
    ctx.beginPath();
    ctx.moveTo(0, dadoY + rowH);
    ctx.lineTo(width, dadoY + rowH);
    ctx.stroke();
    for (let bx = 0; bx < width + 24; bx += 24) {
      ctx.beginPath();
      ctx.moveTo(bx, dadoY); ctx.lineTo(bx, dadoY + rowH);
      ctx.moveTo(bx + 12, dadoY + rowH); ctx.lineTo(bx + 12, wallBottom);
      ctx.stroke();
    }

    // 3D Interlocking Blue-Grey Roof Tiles along top of wall (青瓦墙头)
    drawWallTiles(ctx, 0, wallTop, width);

    // 5. Traditional Chinese Courtyard Gatehouse (中式飞檐门楼 + 春联 + 摇曳红灯笼 + 玉米辣椒)
    drawGatehouse(ctx, layout, state, time);

    // 6. Rich Courtyard Ground + Organic Texture + Beveled Flagstone Path + Rural Props
    drawCourtyardGround(ctx, layout, weather, time);

    // 7. Coop & Warehouse
    drawCoop(ctx, layout.coop, state, time);
    drawWarehouse(ctx, layout.warehouse, state, time);
  }

  function drawFluffyCloud(ctx, x, y, s, dark) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Cool underside puff
    ctx.fillStyle = dark ? 'rgba(155, 168, 180, 0.55)' : 'rgba(218, 232, 240, 0.65)';
    ctx.beginPath(); ctx.ellipse(0, 5, 38, 9, 0, 0, Math.PI * 2); ctx.fill();
    // Warm sunlit puffs
    ctx.fillStyle = dark ? 'rgba(202, 212, 222, 0.65)' : 'rgba(255, 253, 246, 0.88)';
    const puffs = [[-18, 2, 19, 9], [0, -2, 26, 12], [20, 2, 18, 8.5], [-6, -7, 15, 9], [10, -5, 14, 8]];
    for (const [px, py, rx, ry] of puffs) {
      ctx.beginPath(); ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawDistantLandscape(ctx, layout, weather, time) {
    const { width, wallTop } = layout;

    // Far pale-blue misty ridge
    ctx.fillStyle = weather === 'rain' ? '#95A5AF' : '#B7CFCC';
    ctx.beginPath();
    ctx.moveTo(0, wallTop + 4);
    ctx.quadraticCurveTo(width * 0.18, wallTop - 48, width * 0.38, wallTop - 18);
    ctx.quadraticCurveTo(width * 0.62, wallTop - 54, width * 0.85, wallTop - 22);
    ctx.quadraticCurveTo(width * 0.94, wallTop - 32, width, wallTop - 16);
    ctx.lineTo(width, wallTop + 8);
    ctx.lineTo(0, wallTop + 8);
    ctx.closePath();
    ctx.fill();

    // Closer misty sage-green foothills
    ctx.fillStyle = weather === 'rain' ? '#7E9099' : '#96B8A5';
    ctx.beginPath();
    ctx.moveTo(0, wallTop + 4);
    ctx.quadraticCurveTo(width * 0.14, wallTop - 24, width * 0.30, wallTop - 8);
    ctx.quadraticCurveTo(width * 0.50, wallTop - 28, width * 0.72, wallTop - 10);
    ctx.quadraticCurveTo(width * 0.88, wallTop - 24, width, wallTop - 6);
    ctx.lineTo(width, wallTop + 8);
    ctx.lineTo(0, wallTop + 8);
    ctx.closePath();
    ctx.fill();

    // Distant tiny white-wall black-tile Jiangnan farmhouses + curling chimney smoke (袅袅炊烟)
    const vx = width * 0.28;
    const vy = wallTop - 8;
    ctx.fillStyle = '#EFE9DD';
    ctx.fillRect(vx - 14, vy - 10, 22, 12);
    ctx.fillRect(vx + 6, vy - 7, 15, 9);
    ctx.fillStyle = '#56616C';
    ctx.beginPath(); ctx.moveTo(vx - 17, vy - 9); ctx.lineTo(vx - 3, vy - 18); ctx.lineTo(vx + 11, vy - 9); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(vx + 4, vy - 6); ctx.lineTo(vx + 13.5, vy - 13); ctx.lineTo(vx + 23, vy - 6); ctx.closePath(); ctx.fill();

    // Soft curling chimney smoke wisps
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const p = ((time * 0.25 + i * 0.25) % 1);
      const sx = vx + 15 + Math.sin(time * 1.4 + i * 1.6) * 5 + p * 8;
      const sy = vy - 14 - p * 30;
      ctx.fillStyle = `rgba(255, 252, 245, ${(1 - p) * 0.42})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 3 + p * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBackyardFoliage(ctx, layout, time) {
    const { width, wallTop } = layout;
    const sway = Math.sin(time * 1.35) * 4.5;

    // 1. Articulated Bamboo Grove on Left (翠竹)
    const stalks = [
      { x: 16, h: 74, w: 4.5, col: '#47783F', hi: '#70A862' },
      { x: 30, h: 92, w: 5.2, col: '#558B4B', hi: '#82BD72' },
      { x: 46, h: 68, w: 4.2, col: '#3E6B38', hi: '#649A58' },
      { x: 60, h: 82, w: 4.8, col: '#59914F', hi: '#86C275' },
      { x: 74, h: 60, w: 3.8, col: '#4B7D42', hi: '#73AB65' }
    ];
    for (let i = 0; i < stalks.length; i++) {
      const st = stalks[i];
      const sw = sway * (0.65 + (i % 3) * 0.2);
      // Curved stalk
      ctx.strokeStyle = st.col;
      ctx.lineWidth = st.w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(st.x, wallTop + 2);
      ctx.quadraticCurveTo(st.x + sw * 0.4, wallTop - st.h * 0.5, st.x + sw, wallTop - st.h);
      ctx.stroke();

      // Bamboo segment nodes (竹节)
      ctx.strokeStyle = '#CBE3B8';
      ctx.lineWidth = 1.2;
      for (let seg = 1; seg <= 3; seg++) {
        const t = seg * 0.26;
        const nx = st.x + sw * t * t;
        const ny = wallTop - st.h * t;
        ctx.beginPath(); ctx.moveTo(nx - st.w * 0.6, ny); ctx.lineTo(nx + st.w * 0.6, ny); ctx.stroke();
      }

      // Pointed arching bamboo leaf sprays
      const lx = st.x + sw * 0.85;
      const ly = wallTop - st.h * 0.78;
      const leafAngles = [-0.85, -0.35, 0.25, 0.75];
      for (let j = 0; j < leafAngles.length; j++) {
        ctx.save();
        ctx.translate(lx + (j - 1.5) * 3, ly + (j % 2) * 8);
        ctx.rotate(leafAngles[j] + sway * 0.015);
        ctx.fillStyle = j % 2 === 0 ? st.hi : st.col;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(9, -3.5, 19, 0);
        ctx.quadraticCurveTo(9, 3.5, 0, 0);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Painterly Persimmon Tree on Right (老柿子树)
    const tx = width * 0.82;
    const ty = wallTop + 2;

    // Gnarled bark trunk & forked boughs
    ctx.strokeStyle = '#5E3D26';
    ctx.lineCap = 'round';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx - 2, ty - 22, tx + 2, ty - 38); ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(tx, ty - 26); ctx.quadraticCurveTo(tx - 16, ty - 36, tx - 24, ty - 46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx + 2, ty - 28); ctx.quadraticCurveTo(tx + 18, ty - 38, tx + 26, ty - 48); ctx.stroke();

    // Volumetric 3-tone foliage canopy (shadow base -> mid foliage -> sunlit golden-green tips)
    const backPuffs = [
      [-26, -34, 24], [24, -36, 26], [0, -40, 30], [-14, -56, 25], [14, -55, 24]
    ];
    for (const [px, py, pr] of backPuffs) {
      ctx.fillStyle = '#3C6A32';
      ctx.beginPath(); ctx.arc(tx + px + sway * 0.35, ty + py, pr, 0, Math.PI * 2); ctx.fill();
    }
    const midPuffs = [
      [-22, -39, 21], [20, -41, 22], [-2, -46, 26], [-12, -59, 21], [12, -58, 20]
    ];
    for (const [px, py, pr] of midPuffs) {
      ctx.fillStyle = '#538943';
      ctx.beginPath(); ctx.arc(tx + px + sway * 0.45, ty + py, pr, 0, Math.PI * 2); ctx.fill();
    }
    const hiPuffs = [
      [-16, -48, 13], [14, -50, 14], [0, -64, 16], [20, -46, 11]
    ];
    for (const [px, py, pr] of hiPuffs) {
      ctx.fillStyle = '#75AD58';
      ctx.beginPath(); ctx.arc(tx + px + sway * 0.55, ty + py, pr, 0, Math.PI * 2); ctx.fill();
    }

    // Glossy orange-red persimmons with dark 4-leaf calyx & highlight
    const fruits = [[-22, -38], [-8, -54], [6, -42], [20, -40], [-14, -28], [14, -56], [0, -62]];
    for (const [fx, fy] of fruits) {
      const x0 = tx + fx + sway * 0.45;
      const y0 = ty + fy;
      const fg = ctx.createRadialGradient(x0 - 1.5, y0 - 1.5, 0.8, x0, y0, 5.2);
      fg.addColorStop(0, '#FFAE42');
      fg.addColorStop(0.55, '#EC6522');
      fg.addColorStop(1, '#B83910');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(x0, y0, 4.9, 0, Math.PI * 2); ctx.fill();
      // Calyx cap (柿蒂)
      ctx.fillStyle = '#3B5924';
      ctx.beginPath(); ctx.ellipse(x0, y0 - 4.4, 2.8, 1.3, 0, 0, Math.PI * 2); ctx.fill();
      // Specular glint
      ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
      ctx.beginPath(); ctx.arc(x0 - 1.5, y0 - 1.5, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawWallTiles(ctx, x, y, w) {
    // Upper ridge beam (瓦脊)
    const ridgeG = ctx.createLinearGradient(0, y - 12, 0, y + 7);
    ridgeG.addColorStop(0, '#727D8B');
    ridgeG.addColorStop(0.5, '#525B67');
    ridgeG.addColorStop(1, '#39404A');
    ctx.fillStyle = ridgeG;
    ctx.fillRect(x, y - 10, w, 16);

    // Top bright ceramic ridge highlight
    ctx.fillStyle = 'rgba(218, 232, 245, 0.35)';
    ctx.fillRect(x, y - 10, w, 2.5);

    // Individual cylindrical semicircular eaves tiles (瓦当)
    for (let tx = x - 4; tx < x + w + 16; tx += 15) {
      const tg = ctx.createLinearGradient(tx, y - 8, tx + 15, y - 8);
      tg.addColorStop(0, '#3D444E');
      tg.addColorStop(0.45, '#737E8C');
      tg.addColorStop(1, '#394049');
      ctx.fillStyle = tg;
      ctx.fillRect(tx, y - 7, 14, 12);

      // Rounded tile end-cap (滴水/瓦当)
      ctx.fillStyle = '#5D6673';
      ctx.beginPath();
      ctx.arc(tx + 7, y + 5, 7.2, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#2F353D';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tiny pale circular motif on end-cap
      ctx.strokeStyle = 'rgba(204, 214, 226, 0.32)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(tx + 7, y + 6, 3.2, 0, Math.PI);
      ctx.stroke();
    }
  }

  function drawGatehouse(ctx, layout, state, time) {
    const { width, wallTop, wallBottom } = layout;
    const wallH = wallBottom - wallTop;
    const gateW = Math.min(122, width * 0.27);
    const gateH = wallH * 0.92;
    const gateX = width * 0.51 - gateW / 2;
    const gateY = wallBottom - gateH;
    const midX = gateX + gateW / 2;

    // Gate pillar brick frames
    ctx.fillStyle = '#7D7972';
    ctx.fillRect(gateX - 10, gateY + 6, 10, gateH - 6);
    ctx.fillRect(gateX + gateW, gateY + 6, 10, gateH - 6);

    // Red Spring Couplets (春联) on left & right door jambs
    const drawCouplet = (cx) => {
      drawRoundedRect(ctx, cx, gateY + 18, 8, Math.max(28, gateH - 32), 2, '#C83226', '#EBC162', 0.8);
      ctx.fillStyle = '#FDE39A';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(cx + 2.5, gateY + 23 + i * 7, 3, 4);
      }
    };
    drawCouplet(gateX - 9);
    drawCouplet(gateX + gateW + 1);

    // Wooden Double Doors with rich walnut plank shading
    const doorG = ctx.createLinearGradient(gateX, gateY + 8, gateX, wallBottom);
    doorG.addColorStop(0, '#995A30');
    doorG.addColorStop(0.5, '#824924');
    doorG.addColorStop(1, '#68381A');
    ctx.fillStyle = doorG;
    ctx.fillRect(gateX, gateY + 8, gateW, gateH - 8);

    // Vertical wood planks & horizontal structural rails
    ctx.strokeStyle = 'rgba(54, 26, 10, 0.45)';
    ctx.lineWidth = 1;
    for (let px = gateX + 11; px < gateX + gateW; px += 11) {
      ctx.beginPath(); ctx.moveTo(px, gateY + 8); ctx.lineTo(px, wallBottom); ctx.stroke();
    }
    ctx.fillStyle = '#6B3A1B';
    ctx.fillRect(gateX, gateY + gateH * 0.24, gateW, 4);
    ctx.fillRect(gateX, gateY + gateH * 0.78, gateW, 4);

    // Golden brass studs (门钉) along horizontal rails
    ctx.fillStyle = '#E8BA54';
    for (let sx = gateX + 10; sx < gateX + gateW - 4; sx += 18) {
      ctx.beginPath(); ctx.arc(sx, gateY + gateH * 0.24 + 2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx, gateY + gateH * 0.78 + 2, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    // Center seam & outer timber border
    ctx.strokeStyle = '#42220D';
    ctx.lineWidth = 2;
    ctx.strokeRect(gateX, gateY + 8, gateW, gateH - 8);
    ctx.beginPath(); ctx.moveTo(midX, gateY + 8); ctx.lineTo(midX, wallBottom); ctx.stroke();

    // Stone Threshold (石门槛)
    drawRoundedRect(ctx, gateX - 6, wallBottom - 5, gateW + 12, 7, 2, '#B6AFA2', '#6C665C', 1.2);

    // Bronze ring knockers
    ctx.fillStyle = '#C9953B';
    ctx.beginPath(); ctx.arc(midX - 11, gateY + gateH * 0.56, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(midX + 11, gateY + gateH * 0.56, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3B2616';
    ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(midX - 11, gateY + gateH * 0.58, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(midX + 11, gateY + gateH * 0.58, 5, 0, Math.PI * 2); ctx.stroke();

    // Festive Red 福 Diamond
    const fuY = gateY + gateH * 0.42;
    ctx.save();
    ctx.translate(midX, fuY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#C92E22';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.strokeStyle = '#F2C96B';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-7.8, -7.8, 15.6, 15.6);
    ctx.restore();
    ctx.fillStyle = '#FDE5A0';
    ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('福', midX, fuY + 0.5);

    // Traditional Upturned Flying-Eaves Gate Roof (飞檐门楼顶)
    const rTop = gateY - 18;
    const roofG = ctx.createLinearGradient(0, rTop, 0, gateY + 8);
    roofG.addColorStop(0, '#626D7A');
    roofG.addColorStop(1, '#39404A');
    ctx.fillStyle = roofG;
    ctx.beginPath();
    ctx.moveTo(gateX - 24, gateY + 6);
    ctx.quadraticCurveTo(gateX - 10, gateY - 4, gateX - 6, rTop);
    ctx.lineTo(gateX + gateW + 6, rTop);
    ctx.quadraticCurveTo(gateX + gateW + 10, gateY - 4, gateX + gateW + 24, gateY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2A3038';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Roof tile ribs
    ctx.strokeStyle = 'rgba(205, 220, 236, 0.22)';
    ctx.lineWidth = 1.1;
    for (let rx = gateX - 4; rx <= gateX + gateW + 4; rx += 11) {
      ctx.beginPath(); ctx.moveTo(rx, rTop + 2); ctx.lineTo(rx, gateY + 5); ctx.stroke();
    }

    // Vermilion decorative beam below eaves
    ctx.fillStyle = '#9E3727';
    ctx.fillRect(gateX - 14, gateY + 4, gateW + 28, 7);
    ctx.strokeStyle = '#5E1C12';
    ctx.lineWidth = 1;
    ctx.strokeRect(gateX - 14, gateY + 4, gateW + 28, 7);

    // Gently Swaying Red Lanterns (摇曳大红灯笼) on left & right eaves!
    const swing = Math.sin(time * 2.1) * 0.1;
    drawLantern(ctx, gateX - 14, gateY + 10, swing);
    drawLantern(ctx, gateX + gateW + 14, gateY + 10, -swing * 0.85);

    // Hanging Golden Corn Cobs & Red Chili Peppers under wall eaves (农家玉米辣椒串)
    drawHangingHarvest(ctx, gateX - 36, wallTop + 9);

    // Carved Wooden Plaque: [玩家名]的小院
    const plaqueText = state.data.playerName ? `${state.data.playerName}的小院` : '我爱养鸡小院';
    ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const plW = Math.max(gateW + 4, ctx.measureText(plaqueText).width + 28);
    const plH = 24;
    const plX = midX - plW / 2;
    const plY = rTop - 10;

    // Drop shadow + carved walnut wood plaque
    drawRoundedRect(ctx, plX, plY + 2, plW, plH, 6, 'rgba(38, 18, 6, 0.35)');
    const pg = ctx.createLinearGradient(plX, plY, plX, plY + plH);
    pg.addColorStop(0, '#78401F');
    pg.addColorStop(1, '#4C240E');
    drawRoundedRect(ctx, plX, plY, plW, plH, 6, pg, '#E7B95A', 1.8);
    drawRoundedRect(ctx, plX + 3, plY + 3, plW - 6, plH - 6, 4, null, 'rgba(255, 224, 146, 0.4)', 0.9);
    ctx.fillStyle = '#FFF0B8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plaqueText, midX, plY + plH / 2 + 0.5);
  }

  function drawLantern(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Warm radial lantern glow
    const lg = ctx.createRadialGradient(0, 12, 2, 0, 12, 22);
    lg.addColorStop(0, 'rgba(255, 198, 92, 0.5)');
    lg.addColorStop(1, 'rgba(255, 140, 50, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(0, 12, 22, 0, Math.PI * 2); ctx.fill();

    // Hanging cord
    ctx.strokeStyle = '#6E2B14';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 5); ctx.stroke();

    // Lantern body
    const bg = ctx.createRadialGradient(-2, 10, 1, 0, 12, 10);
    bg.addColorStop(0, '#FF7B47');
    bg.addColorStop(0.55, '#D92E20');
    bg.addColorStop(1, '#941910');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.ellipse(0, 12, 8.2, 6.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6D140B';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Gold ribs & top/bottom caps
    ctx.fillStyle = '#E8B84E';
    ctx.fillRect(-4, 4.5, 8, 2.2);
    ctx.fillRect(-4, 18.2, 8, 2.2);
    // Golden tassel
    ctx.strokeStyle = '#E6B242';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 20.5); ctx.lineTo(0, 27); ctx.stroke();
    ctx.restore();
  }

  function drawHangingHarvest(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    // Two golden corn cobs (玉米棒)
    for (let i = 0; i < 2; i++) {
      const cx = i * 9;
      ctx.fillStyle = '#F2BA34';
      ctx.strokeStyle = '#9E6B14';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(cx, 11, 3.6, 8.5, i === 0 ? -0.1 : 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#D9C284';
      ctx.beginPath(); ctx.moveTo(cx - 3, 4); ctx.lineTo(cx, 0); ctx.lineTo(cx + 3, 4); ctx.fill();
    }
    // Red chili pepper cluster (红辣椒)
    ctx.fillStyle = '#D42E22';
    for (let j = 0; j < 3; j++) {
      ctx.beginPath(); ctx.ellipse(-11 + j * 2.5, 9 + j * 3, 2, 5.5, 0.35 - j * 0.25, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawCourtyardGround(ctx, layout, weather, time) {
    const { width, height, wallBottom } = layout;
    const gh = height - wallBottom;

    // 1. Warm sunlit earthen courtyard gradient
    const gGrad = ctx.createLinearGradient(0, wallBottom, 0, height);
    if (weather === 'rain') {
      gGrad.addColorStop(0, '#B59D77');
      gGrad.addColorStop(0.5, '#C2AA82');
      gGrad.addColorStop(1, '#9E855E');
    } else {
      gGrad.addColorStop(0, '#D7BA87');
      gGrad.addColorStop(0.35, '#E4CA9B');
      gGrad.addColorStop(0.75, '#D8B780');
      gGrad.addColorStop(1, '#BA955F');
    }
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, wallBottom, width, gh);

    // Organic cached earthen brushwork grain
    fillEarthGrain(ctx, 0, wallBottom, width, gh);

    // Warm sunlight pool across center yard (when sunny)
    if (weather === 'sunny') {
      const sunPool = ctx.createRadialGradient(width * 0.56, wallBottom + gh * 0.42, 15, width * 0.56, wallBottom + gh * 0.42, Math.max(width, gh) * 0.58);
      sunPool.addColorStop(0, 'rgba(255, 246, 206, 0.28)');
      sunPool.addColorStop(0.65, 'rgba(255, 238, 186, 0.08)');
      sunPool.addColorStop(1, 'rgba(255, 238, 186, 0)');
      ctx.fillStyle = sunPool;
      ctx.fillRect(0, wallBottom, width, gh);
    }

    // Soft cast shadow along base of back wall
    const wallShadow = ctx.createLinearGradient(0, wallBottom, 0, wallBottom + 24);
    wallShadow.addColorStop(0, 'rgba(72, 48, 22, 0.24)');
    wallShadow.addColorStop(1, 'rgba(72, 48, 22, 0)');
    ctx.fillStyle = wallShadow;
    ctx.fillRect(0, wallBottom, width, 24);

    // 2. Beveled Mossy Flagstone Path (青石板路) leading from gate
    const stones = [
      { nx: 0.51, ny: 0.08, w: 58, h: 18, rot: 0.02 },
      { nx: 0.49, ny: 0.22, w: 66, h: 20, rot: -0.04 },
      { nx: 0.52, ny: 0.38, w: 62, h: 20, rot: 0.03 },
      { nx: 0.48, ny: 0.56, w: 72, h: 22, rot: -0.03 },
      { nx: 0.51, ny: 0.75, w: 76, h: 24, rot: 0.02 }
    ];
    for (const st of stones) {
      const sx = width * st.nx;
      const sy = wallBottom + gh * st.ny;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(st.rot);
      // Recessed earth shadow
      drawRoundedRect(ctx, -st.w / 2, -st.h / 2 + 3, st.w, st.h, 8, 'rgba(84, 60, 32, 0.26)');
      // Stone slab side thickness
      drawRoundedRect(ctx, -st.w / 2, -st.h / 2 + 1.5, st.w, st.h, 8, '#8E887B');
      // Sunlit flagstone top face
      const sg = ctx.createLinearGradient(0, -st.h / 2, 0, st.h / 2);
      sg.addColorStop(0, '#CCC5B6');
      sg.addColorStop(1, '#ABA393');
      drawRoundedRect(ctx, -st.w / 2, -st.h / 2 - 1, st.w, st.h - 1, 8, sg, 'rgba(98, 90, 76, 0.45)', 1.2);
      // Subtle top edge highlight
      ctx.strokeStyle = 'rgba(255, 252, 242, 0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-st.w * 0.36, -st.h / 2 + 1); ctx.lineTo(st.w * 0.36, -st.h / 2 + 1); ctx.stroke();
      ctx.restore();
    }

    // 3. Charming Perimeter Rural Props (don't block playable yard!)
    // Right-back wall between gate & warehouse: Traditional Terracotta Water Vat with Lotus Leaf (大水缸荷叶)
    const vatX = Math.min(layout.warehouse.x - 28, width * 0.66);
    const vatY = wallBottom + 6;
    if (vatX > width * 0.58) {
      drawWaterVat(ctx, vatX, vatY, time);
    }

    // Left-back wall corner: Stacked Rural Firewood (柴火垛)
    if (layout.coop.x > 16) {
      drawFirewoodStack(ctx, Math.max(22, layout.coop.x - 8), wallBottom + 6);
    }

    // Lush mossy grass & wildflower tufts tucked along the wall base and bottom corners
    drawEdgeFlora(ctx, layout, time);

    // Subtle warm foreground vignette for cinematic depth
    const vig = ctx.createLinearGradient(0, height - 48, 0, height);
    vig.addColorStop(0, 'rgba(72, 46, 18, 0)');
    vig.addColorStop(1, 'rgba(72, 46, 18, 0.18)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, height - 48, width, 48);
  }

  function drawWaterVat(ctx, x, y, time) {
    ctx.save();
    ctx.translate(x, y);
    // Shadow
    ctx.fillStyle = 'rgba(66, 44, 18, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 14, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Terracotta ceramic body
    const vg = ctx.createRadialGradient(-5, 0, 2, 0, 4, 18);
    vg.addColorStop(0, '#A8623D');
    vg.addColorStop(0.65, '#7D4124');
    vg.addColorStop(1, '#542A15');
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.quadraticCurveTo(-18, 8, -11, 14);
    ctx.lineTo(11, 14);
    ctx.quadraticCurveTo(18, 8, 14, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Rim & clear shimmering water surface
    ctx.fillStyle = '#8F4D2C';
    ctx.beginPath(); ctx.ellipse(0, -4, 15.5, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6CA7B2';
    ctx.beginPath(); ctx.ellipse(0, -4, 12.2, 3.8, 0, 0, Math.PI * 2); ctx.fill();

    // Floating green lotus leaf & tiny pink bud (荷叶与小荷花)
    const bob = Math.sin(time * 2) * 0.8;
    ctx.fillStyle = '#529844';
    ctx.beginPath(); ctx.ellipse(-3, -4 + bob, 6.2, 2.4, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F28DA0';
    ctx.beginPath(); ctx.ellipse(4, -6 + bob, 2.4, 3.2, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawFirewoodStack(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(66, 44, 18, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 10, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
    const logs = [[-8, 6], [0, 6], [8, 6], [-4, 1], [4, 1], [0, -4]];
    for (const [lx, ly] of logs) {
      ctx.fillStyle = '#7A4E29';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(lx, ly, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#E6C38E';
      ctx.beginPath(); ctx.arc(lx, ly, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawEdgeFlora(ctx, layout, time) {
    const { width, height, wallBottom } = layout;
    const sway = Math.sin(time * 2.1) * 2.5;
    const clusters = [
      { x: 18, y: height - 18, s: 1.25, flowers: ['#FFE47A', '#FFA8B8'] },
      { x: 46, y: height - 10, s: 0.95, flowers: ['#FFF4B8'] },
      { x: width - 26, y: height - 16, s: 1.15, flowers: ['#FFA8B8', '#FFE47A'] },
      { x: width * 0.34, y: wallBottom + 4, s: 0.85, flowers: ['#FFF4B8'] },
      { x: width * 0.72, y: wallBottom + 5, s: 0.8, flowers: ['#FFE47A'] }
    ];
    for (const cl of clusters) {
      ctx.save();
      ctx.translate(cl.x, cl.y);
      ctx.scale(cl.s, cl.s);
      ctx.lineCap = 'round';
      const blades = [[-9, 2, -13, -12, '#4A8C38'], [-3, 3, -5, -17, '#64B248'], [3, 3, 5, -15, '#52983E'], [9, 2, 13, -10, '#72C254']];
      for (const [x1, y1, x2, y2, col] of blades) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(x1 + sway * 0.4, y2 * 0.5, x2 + sway, y2);
        ctx.stroke();
      }
      cl.flowers.forEach((fCol, idx) => {
        ctx.fillStyle = fCol;
        ctx.beginPath();
        ctx.arc((idx === 0 ? -5 : 6) + sway * 0.7, (idx === 0 ? -15 : -12), 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }
  }

  // =========================================================================
  // 3. STORYBOOK COOP PROGRESSION & WAREHOUSE STAND
  // =========================================================================
  function drawCoop(ctx, rect, state, time) {
    const coop = state.data.coop;
    const { x, y, w, h } = rect;

    // Photorealistic Coop Sprite Rendering (草藤鸡窝 -> 木板鸡棚 -> 青瓦鸡舍 -> 二层豪华青瓦鸡舍)
    const coopKey = coop.level === 0
      ? 'coop_straw'
      : (coop.level === 1 ? 'coop_wood' : (coop.hasSecondFloor ? 'coop_tile_2f' : 'coop_tile'));
    const coopSprite = getSprite(coopKey);
    if (coopSprite) {
      ctx.save();
      const expandScale = 1 + (coop.expandLevel || 0) * 0.05;
      // Calibrated architectural scale: small 55cm straw nest vs 1.1m shed vs 1.4m cottage vs 1.8m two-story villa!
      const maxW = (coop.level === 0 ? w * 0.72 : (coop.level === 1 ? w * 1.12 : (coop.hasSecondFloor ? w * 1.52 : w * 1.32))) * expandScale;
      const maxH = (coop.level === 0 ? h * 0.62 : (coop.level === 1 ? h * 1.08 : (coop.hasSecondFloor ? h * 1.62 : h * 1.34))) * expandScale;
      const spRatio = coopSprite.width / Math.max(1, coopSprite.height);
      let drawW = maxW;
      let drawH = drawW / spRatio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * spRatio;
      }
      const cx = x + w * 0.5;
      const baseY = y + h - 4;

      // Authentic directional sunlit cast shadow + tight contact occlusion shadow
      drawDirectionalCastShadow(ctx, coopSprite, cx, baseY - 2, drawW, drawH, 1, 0.24);
      const shg = ctx.createRadialGradient(cx, baseY - 2, 6, cx, baseY - 2, drawW * 0.56);
      shg.addColorStop(0, 'rgba(38, 24, 10, 0.46)');
      shg.addColorStop(0.65, 'rgba(38, 24, 10, 0.18)');
      shg.addColorStop(1, 'rgba(38, 24, 10, 0)');
      ctx.fillStyle = shg;
      ctx.beginPath(); ctx.ellipse(cx, baseY - 2, drawW * 0.56, Math.max(7, drawH * 0.14), 0, 0, Math.PI * 2); ctx.fill();

      ctx.drawImage(coopSprite, cx - drawW / 2, baseY - drawH, drawW, drawH);

      // Subtle dappled bamboo shade integration on the left side
      const shSil = getShadowCanvas(coopSprite);
      if (shSil) {
        ctx.save();
        ctx.globalAlpha = 0.08;
        ctx.drawImage(shSil, cx - drawW / 2, baseY - drawH, drawW, drawH);
        ctx.restore();
      }

      if (state.data.coopEggs.length > 0) {
        const eggY = coop.level === 0 ? (baseY - drawH * 0.52) : (baseY - drawH * 0.18);
        const eggX = coop.level === 0 ? cx : (cx - drawW * 0.14);
        drawCoopEggsPreview(ctx, eggX, eggY, state.data.coopEggs.length, time);
      }

      if (coop.hasAC && coop.level >= 1) {
        const acX = cx + drawW * 0.24;
        const acY = baseY - drawH * 0.46;
        drawRoundedRect(ctx, acX, acY, 24, 18, 3, '#F1F5F8', '#6F8293', 1.2);
        ctx.strokeStyle = '#536A7E';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(acX + 8.5, acY + 9, 5.4, 0, Math.PI * 2); ctx.stroke();
        ctx.save();
        ctx.translate(acX + 8.5, acY + 9);
        ctx.rotate(time * 9.5);
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#43D16A';
        ctx.beginPath(); ctx.arc(acX + 19, acY + 5.5, 2, 0, Math.PI * 2); ctx.fill();
        drawRoundedRect(ctx, acX - 3, acY - 13, 30, 12, 6, 'rgba(28, 114, 166, 0.88)');
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('24°C', acX + 12, acY - 7);
      }

      // Refined subtle label pill below coop
      const cap = state.getCoopCapacity();
      const coopEggsCount = state.data.coopEggs.length;
      const baseLabel = coop.hasSecondFloor ? '二层鸡舍' : Config.COOP_LEVELS[coop.level].name;
      const pillText = coopEggsCount > 0
        ? `${baseLabel} ${state.data.chickens.length}/${cap} · 孵${coopEggsCount}`
        : `${baseLabel} ${state.data.chickens.length}/${cap}`;
      ctx.font = '600 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const pw = ctx.measureText(pillText).width + 14;
      drawRoundedRect(ctx, cx - pw / 2, baseY + 1, pw, 16, 8, 'rgba(34, 22, 12, 0.62)', 'rgba(252, 232, 186, 0.40)', 0.9);
      ctx.fillStyle = '#FFF6E2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, cx, baseY + 9.5);
      ctx.restore();
      return;
    }

    ctx.save();

    // Soft ambient occlusion ground shadow
    const shg = ctx.createRadialGradient(x + w * 0.5, y + h - 4, 8, x + w * 0.5, y + h - 4, w * 0.58);
    shg.addColorStop(0, 'rgba(66, 42, 16, 0.34)');
    shg.addColorStop(1, 'rgba(66, 42, 16, 0)');
    ctx.fillStyle = shg;
    ctx.beginPath(); ctx.ellipse(x + w * 0.5, y + h - 4, w * 0.58, 15, 0, 0, Math.PI * 2); ctx.fill();

    if (coop.level === 0) {
      // Stage 0: Exquisite Woven Straw & Rattan Nest (草藤鸡窝)
      const cx = x + w * 0.46;
      const cy = y + h * 0.70;
      const rx = Math.min(56, w * 0.38);
      const ry = 23;

      // Scattered straw wisps around base
      ctx.strokeStyle = '#E6BD5C';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + 0.15;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * rx * 0.76, cy + Math.sin(ang) * ry * 0.65);
        ctx.lineTo(cx + Math.cos(ang) * (rx + 9), cy + Math.sin(ang) * (ry + 4));
        ctx.stroke();
      }

      // Outer woven basket body with warm radial gradient
      const bg = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
      bg.addColorStop(0, '#E4B85D');
      bg.addColorStop(0.55, '#C48C38');
      bg.addColorStop(1, '#8C5B1D');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.7;
      ctx.stroke();

      // Braided rattan diagonal weave texture
      ctx.strokeStyle = 'rgba(110, 66, 20, 0.55)';
      ctx.lineWidth = 1.5;
      for (let i = -4; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * (rx * 0.2), cy - 3);
        ctx.quadraticCurveTo(cx + i * (rx * 0.2) + 4, cy + 10, cx + i * (rx * 0.18) + 9, cy + ry - 2);
        ctx.stroke();
      }

      // Deep cozy straw hollow inside
      const hg = ctx.createRadialGradient(cx, cy - 3, 4, cx, cy - 1, rx * 0.8);
      hg.addColorStop(0, '#78501E');
      hg.addColorStop(0.7, '#9E6E2B');
      hg.addColorStop(1, '#C99844');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.ellipse(cx, cy - 2, rx * 0.76, ry * 0.58, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#734B1A';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Bright braided rim highlight
      ctx.strokeStyle = '#F7D988';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(cx, cy - 1, rx * 0.86, ry * 0.68, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();

      drawCoopEggsPreview(ctx, cx, cy - 2, state.data.coopEggs.length, time);

      // Charming rustic wooden stake signpost
      ctx.fillStyle = '#73441E';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.fillRect(cx + rx + 4, cy - 16, 5, 24);
      ctx.strokeRect(cx + rx + 4, cy - 16, 5, 24);
      drawRoundedRect(ctx, cx + rx - 15, cy - 31, 46, 18, 5, '#F9EBD0', '#7B4C23', 1.4);
      ctx.fillStyle = '#533014';
      ctx.font = 'bold 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('草藤窝', cx + rx + 8, cy - 21.5);
    } else {
      // Stage 1 (木板鸡棚) or Stage 2 (青瓦房顶鸡舍) + Extensions + Second Floor + AC
      const bx = x + 6;
      const by = y + (coop.hasSecondFloor ? 16 : 22);
      const bw = w - 12 + Math.min(26, coop.expandLevel * 9);
      const bh = h - (coop.hasSecondFloor ? 22 : 28);

      // Expansion annex wing if expandLevel > 0
      if (coop.expandLevel > 0) {
        const exW = 24 + coop.expandLevel * 8;
        const exX = bx + bw - 8;
        const exY = by + bh * 0.32;
        const exH = bh * 0.68;
        ctx.fillStyle = coop.level === 2 ? '#F4E8D2' : '#BD8548';
        ctx.fillRect(exX, exY, exW, exH);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(exX, exY, exW, exH);
        // Annex roof
        ctx.fillStyle = coop.level === 2 ? '#545F6C' : '#8A5226';
        ctx.beginPath();
        ctx.moveTo(exX - 3, exY + 2);
        ctx.lineTo(exX + exW + 7, exY + 9);
        ctx.lineTo(exX + exW + 7, exY - 2);
        ctx.lineTo(exX - 3, exY - 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if (coop.level === 1) {
        // 木板鸡棚 (Warm shaded timber planks + shingled wooden roof)
        const wg = ctx.createLinearGradient(bx, by, bx, by + bh);
        wg.addColorStop(0, '#CE9555');
        wg.addColorStop(1, '#9E6830');
        ctx.fillStyle = wg;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.7;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(78, 46, 23, 0.4)';
        ctx.lineWidth = 1;
        for (let px = bx + 11; px < bx + bw; px += 11) {
          ctx.beginPath(); ctx.moveTo(px, by); ctx.lineTo(px, by + bh); ctx.stroke();
        }
        // Slanted wooden roof with thickness
        const rg = ctx.createLinearGradient(bx, by - 18, bx, by + 6);
        rg.addColorStop(0, '#9E5E2D');
        rg.addColorStop(1, '#6E3B16');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(bx - 12, by + 7);
        ctx.lineTo(bx + bw * 0.5, by - 18);
        ctx.lineTo(bx + bw + 12, by + 7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.7;
        ctx.stroke();
      } else {
        // Stage 2: 青瓦房顶鸡舍 (Chinese mini-pavilion cottage)
        const wg = ctx.createLinearGradient(bx, by, bx, by + bh);
        wg.addColorStop(0, '#FAF2E3');
        wg.addColorStop(1, '#E3D2B6');
        ctx.fillStyle = wg;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(bx, by, bw, bh);

        // Vermilion pillars
        ctx.fillStyle = '#9D3B2A';
        ctx.fillRect(bx, by, 7, bh);
        ctx.fillRect(bx + bw - 7, by, 7, bh);

        // Second floor loft (加盖二层)
        if (coop.hasSecondFloor) {
          const lfW = bw * 0.78;
          const lfH = 32;
          const lfX = bx + (bw - lfW) / 2;
          const lfY = by - lfH + 2;
          ctx.fillStyle = '#FBF4E7';
          ctx.fillRect(lfX, lfY, lfW, lfH);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(lfX, lfY, lfW, lfH);
          // Round moon window (圆月窗)
          ctx.fillStyle = '#6A3E20';
          ctx.beginPath(); ctx.arc(lfX + lfW / 2, lfY + lfH * 0.52, 8.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#FFE49E';
          ctx.beginPath(); ctx.arc(lfX + lfW / 2, lfY + lfH * 0.52, 6.2, 0, Math.PI * 2); ctx.fill();
          // Upper curved tiled roof
          ctx.fillStyle = '#4B5562';
          ctx.beginPath();
          ctx.moveTo(lfX - 16, lfY + 5);
          ctx.quadraticCurveTo(lfX + lfW / 2, lfY - 24, lfX + lfW + 16, lfY + 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Main blue-grey curved tiled roof (青瓦飞檐)
        const rg = ctx.createLinearGradient(0, by - 16, 0, by + 8);
        rg.addColorStop(0, '#626D7A');
        rg.addColorStop(1, '#3B434D');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(bx - 14, by + 7);
        ctx.quadraticCurveTo(bx, by - 2, bx + bw * 0.14, by - 16);
        ctx.lineTo(bx + bw * 0.86, by - 16);
        ctx.quadraticCurveTo(bx + bw, by - 2, bx + bw + 14, by + 7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#2B3139';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Warm glowing latticed window (木格窗)
        const winX = bx + bw * 0.62;
        const winY = by + bh * 0.22;
        drawRoundedRect(ctx, winX, winY, 24, 21, 3, '#FFE39A', '#723F1E', 1.7);
        ctx.strokeStyle = '#723F1E';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(winX + 12, winY); ctx.lineTo(winX + 12, winY + 21);
        ctx.moveTo(winX, winY + 10.5); ctx.lineTo(winX + 24, winY + 10.5);
        ctx.stroke();
      }

      // Cozy arched doorway with warm interior glow
      const doorW = Math.min(46, bw * 0.38);
      const doorH = Math.min(44, bh * 0.62);
      const doorX = bx + 15;
      const doorY = by + bh - doorH;
      const dg = ctx.createLinearGradient(doorX, doorY, doorX, doorY + doorH);
      dg.addColorStop(0, '#3C2412');
      dg.addColorStop(1, '#664021');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.moveTo(doorX, doorY + doorH);
      ctx.lineTo(doorX, doorY + 14);
      ctx.arc(doorX + doorW / 2, doorY + 14, doorW / 2, Math.PI, 0);
      ctx.lineTo(doorX + doorW, doorY + doorH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Golden straw bedding inside doorway
      ctx.fillStyle = '#E3B452';
      ctx.beginPath(); ctx.ellipse(doorX + doorW / 2, doorY + doorH - 4, doorW * 0.44, 6.2, 0, 0, Math.PI * 2); ctx.fill();
      drawCoopEggsPreview(ctx, doorX + doorW / 2, doorY + doorH - 7, state.data.coopEggs.length, time);

      // Constant-temperature AC unit (恒温空调)
      if (coop.hasAC) {
        const acX = bx + bw - 31;
        const acY = by + bh - 27;
        drawRoundedRect(ctx, acX, acY, 27, 21, 3.5, '#F5F9FC', '#6F8293', 1.4);
        ctx.strokeStyle = '#536A7E';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(acX + 9.5, acY + 10.5, 6.4, 0, Math.PI * 2); ctx.stroke();
        ctx.save();
        ctx.translate(acX + 9.5, acY + 10.5);
        ctx.rotate(time * 9.5);
        ctx.beginPath(); ctx.moveTo(-4.8, 0); ctx.lineTo(4.8, 0); ctx.moveTo(0, -4.8); ctx.lineTo(0, 4.8); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#43D16A';
        ctx.beginPath(); ctx.arc(acX + 21.5, acY + 6.5, 2.2, 0, Math.PI * 2); ctx.fill();
        drawRoundedRect(ctx, acX - 4, acY - 15, 35, 14, 7, 'rgba(30, 122, 174, 0.92)', '#CBEBFF', 0.9);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('24°C', acX + 13.5, acY - 8);
      }
    }

    // Status pill below coop
    const cap = state.getCoopCapacity();
    const coopEggsCount = state.data.coopEggs.length;
    const pillText = coopEggsCount > 0
      ? `鸡窝 ${state.data.chickens.length}/${cap} · 孵蛋${coopEggsCount}`
      : `${Config.COOP_LEVELS[coop.level].name} ${state.data.chickens.length}/${cap}`;
    ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const pw = ctx.measureText(pillText).width + 16;
    drawRoundedRect(ctx, x + w * 0.48 - pw / 2, y + h - 4, pw, 19, 9.5, 'rgba(62, 37, 16, 0.84)', 'rgba(250, 224, 172, 0.7)', 1.1);
    ctx.fillStyle = '#FFF6DF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, x + w * 0.48, y + h + 5.5);

    ctx.restore();
  }

  function drawCoopEggsPreview(ctx, cx, cy, count, time) {
    if (count <= 0) return;
    const shown = Math.min(4, count);
    for (let i = 0; i < shown; i++) {
      const ox = (i - (shown - 1) / 2) * 9.5;
      const oy = (i % 2) * -2;
      drawEgg(ctx, cx + ox, cy + oy, 0.72, true, time + i);
    }
  }

  function drawWarehouse(ctx, rect, state, time) {
    const { x, y, w, h } = rect;
    const count = state.data.warehouseEggs.length;
    const whSprite = getSprite('warehouse');
    if (whSprite) {
      ctx.save();
      const cx = x + w * 0.5;
      const baseY = y + h - 4;
      const spRatio = whSprite.width / Math.max(1, whSprite.height);
      let drawW = w * 1.06;
      let drawH = drawW / spRatio;
      if (drawH > h * 1.10) {
        drawH = h * 1.10;
        drawW = drawH * spRatio;
      }

      // Authentic directional sunlit cast shadow + grounded base occlusion shadow
      drawDirectionalCastShadow(ctx, whSprite, cx, baseY - 3, drawW, drawH, 1, 0.28);
      const shg = ctx.createRadialGradient(cx, baseY - 3, 6, cx, baseY - 3, drawW * 0.55);
      shg.addColorStop(0, 'rgba(38, 24, 10, 0.48)');
      shg.addColorStop(0.65, 'rgba(38, 24, 10, 0.18)');
      shg.addColorStop(1, 'rgba(38, 24, 10, 0)');
      ctx.fillStyle = shg;
      ctx.beginPath(); ctx.ellipse(cx, baseY - 3, drawW * 0.55, Math.max(8, drawH * 0.12), 0, 0, Math.PI * 2); ctx.fill();

      ctx.drawImage(whSprite, cx - drawW / 2, baseY - drawH, drawW, drawH);

      // Subtle translucent count pill
      const txt = `仓库 ${count}`;
      ctx.font = '600 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(txt).width + 22;
      const px = cx - tw / 2;
      drawRoundedRect(ctx, px, baseY + 1, tw, 16, 8, 'rgba(34, 22, 12, 0.62)', 'rgba(252, 232, 186, 0.40)', 0.9);
      ArtKit.drawMiniEggIcon(ctx, px + 9.5, baseY + 9, 0.56);
      ctx.fillStyle = '#FFF7E4';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, px + 16.5, baseY + 9.5);
      ctx.restore();
      return;
    }

    ctx.save();

    // Soft shadow
    const shg = ctx.createRadialGradient(x + w / 2, y + h - 5, 4, x + w / 2, y + h - 5, w * 0.52);
    shg.addColorStop(0, 'rgba(65, 42, 18, 0.3)');
    shg.addColorStop(1, 'rgba(65, 42, 18, 0)');
    ctx.fillStyle = shg;
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - 5, w * 0.52, 8, 0, 0, Math.PI * 2); ctx.fill();

    // Wooden granary/storage cabinet with plank grain
    const bg = ctx.createLinearGradient(x + 7, y + 14, x + 7, y + h - 6);
    bg.addColorStop(0, '#CFA062');
    bg.addColorStop(1, '#9A6732');
    drawRoundedRect(ctx, x + 7, y + 15, w - 14, h - 22, 6, bg, INK, 1.6);

    ctx.strokeStyle = 'rgba(78, 46, 23, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x + 7, y + 27); ctx.lineTo(x + w - 7, y + 27);
    ctx.moveTo(x + 7, y + 38); ctx.lineTo(x + w - 7, y + 38);
    ctx.stroke();

    // Terracotta curved mini roof
    const rg = ctx.createLinearGradient(0, y + 1, 0, y + 18);
    rg.addColorStop(0, '#B8543B');
    rg.addColorStop(1, '#7D301E');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(x, y + 18);
    ctx.quadraticCurveTo(x + w / 2, y - 2, x + w, y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Eggs visible on top basket shelf when count > 0
    if (count > 0) {
      const shown = Math.min(3, count);
      for (let i = 0; i < shown; i++) {
        drawEgg(ctx, x + w / 2 + (i - (shown - 1) / 2) * 9, y + 22, 0.58, false, time);
      }
    }

    // Label pill with custom drawn mini egg icon
    const txt = `仓库 ${count}`;
    ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(txt).width + 26;
    const px = x + w / 2 - tw / 2;
    drawRoundedRect(ctx, px, y + h - 9, tw, 19, 9.5, 'rgba(66, 40, 18, 0.86)', 'rgba(250, 224, 172, 0.72)', 1.1);
    ArtKit.drawMiniEggIcon(ctx, px + 11, y + h + 0.5, 0.65);
    ctx.fillStyle = '#FFF7E4';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, px + 19, y + h + 1);
    ctx.restore();
  }

  // =========================================================================
  // 4. LIVING AMBIENT EFFECTS (Butterflies, Sunbeams, Rain & Splashes)
  // =========================================================================
  function drawAmbientLife(ctx, layout, state, time) {
    const weather = state.data.weather;

    if (weather === 'rain') {
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 236, 250, 0.58)';
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 46; i++) {
        const rx = ((i * 73 + time * 145) % (layout.width + 40)) - 20;
        const ry = ((i * 97 + time * 440) % (layout.height + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 15);
        ctx.stroke();
      }
      // Subtle rain splash ripples on courtyard floor
      for (let j = 0; j < 6; j++) {
        const p = (time * 1.4 + j * 0.37) % 1;
        const sx = layout.yard.x + ((j * 137 + 41) % 86) / 100 * layout.yard.w;
        const sy = layout.yard.y + ((j * 89 + 19) % 82) / 100 * layout.yard.h;
        ctx.strokeStyle = `rgba(235, 246, 255, ${(1 - p) * 0.45})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 3 + p * 11, 1.2 + p * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Gentle painted butterflies fluttering lazily across sunny courtyard!
      for (let i = 0; i < 2; i++) {
        const bx = layout.width * (0.28 + i * 0.44) + Math.sin(time * (0.65 + i * 0.2) + i * 3) * 58;
        const by = layout.wallBottom + 28 + i * 45 + Math.cos(time * (1.1 + i * 0.25) + i * 2) * 18;
        const flap = Math.abs(Math.sin(time * 11 + i * 2));
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.sin(time * 0.8 + i) * 0.25);
        ctx.fillStyle = i === 0 ? '#FFE588' : '#FFB8C6';
        ctx.strokeStyle = 'rgba(110, 66, 30, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(-3 * flap, -1, 4.5 * Math.max(0.25, flap), 3.2, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(3 * flap, -1, 4.5 * Math.max(0.25, flap), 3.2, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // Soft warm sunlit pollen motes drifting in golden air
      ctx.save();
      for (let m = 0; m < 10; m++) {
        const mx = ((m * 113 + time * 10) % layout.width);
        const my = layout.skyHeight * 0.5 + ((m * 67 + Math.sin(time + m) * 18) % (layout.height * 0.72));
        const a = 0.22 + 0.18 * Math.sin(time * 2 + m);
        ctx.fillStyle = `rgba(255, 248, 206, ${a})`;
        ctx.beginPath(); ctx.arc(mx, my, 1.8 + (m % 2), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawParticlesAndTexts(ctx, layout, state) {
    for (const p of state.particles) {
      const pos = layout.yardToScreen(p.nx, p.ny);
      const alpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer || 1)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pos.x, pos.y);
      ctx.rotate(p.rot);
      if (p.kind === 'heart') {
        ctx.fillStyle = '#FF5E7E';
        ctx.beginPath();
        const hs = p.size * 0.9;
        ctx.moveTo(0, hs);
        ctx.bezierCurveTo(-hs * 1.4, 0, -hs * 1.2, -hs * 1.2, 0, -hs * 0.3);
        ctx.bezierCurveTo(hs * 1.2, -hs * 1.2, hs * 1.4, 0, 0, hs);
        ctx.fill();
      } else if (p.kind === 'feather') {
        ctx.fillStyle = '#FFF0CA';
        ctx.strokeStyle = 'rgba(132, 88, 36, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (p.kind === 'sparkle') {
        ctx.fillStyle = '#FFE478';
        ctx.beginPath();
        const r = p.size;
        ctx.moveTo(0, -r); ctx.lineTo(r * 0.3, -r * 0.3); ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.3, r * 0.3); ctx.lineTo(0, r); ctx.lineTo(-r * 0.3, r * 0.3);
        ctx.lineTo(-r, 0); ctx.lineTo(-r * 0.3, -r * 0.3); ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#6DC650';
        ctx.beginPath(); ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    for (const ft of state.floatingTexts) {
      const pos = layout.yardToScreen(ft.nx, ft.ny);
      const alpha = Math.max(0, Math.min(1, ft.timer / (ft.maxTimer || 1)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(56, 32, 12, 0.82)';
      ctx.lineWidth = 3.4;
      ctx.strokeText(ft.text, pos.x, pos.y);
      ctx.fillStyle = ft.color || '#FFF9E6';
      ctx.fillText(ft.text, pos.x, pos.y);
      ctx.restore();
    }
  }

  function renderWorld(ctx, layout, state, time, pressIndicator) {
    drawCourtyardScene(ctx, layout, state, time);

    for (const patch of state.data.grassPatches) {
      const pos = layout.yardToScreen(patch.nx, patch.ny);
      drawGrassPatch(ctx, pos.x, pos.y, patch, layout.scale, time);
    }

    for (const poop of state.data.poops) {
      const pos = layout.yardToScreen(poop.nx, poop.ny);
      drawPoop(ctx, pos.x, pos.y, layout.scale * getDepthScale(poop.ny));
    }

    for (const egg of state.data.yardEggs) {
      const pos = layout.yardToScreen(egg.nx, egg.ny);
      drawEgg(ctx, pos.x, pos.y, layout.scale * getDepthScale(egg.ny), true, time);
    }

    for (const bug of state.data.bugs) {
      const pos = layout.yardToScreen(bug.nx, bug.ny);
      drawBug(ctx, pos.x, pos.y, bug, layout.scale * 0.78 * getDepthScale(bug.ny), time);
    }

    const actors = [];
    for (const c of state.data.chickens) {
      actors.push({ type: 'chicken', ny: c.ny, ref: c });
    }
    if (state.data.dog.owned) {
      actors.push({ type: 'dog', ny: state.data.dog.ny, ref: state.data.dog });
    }
    actors.sort((a, b) => a.ny - b.ny);

    for (const a of actors) {
      const pos = layout.yardToScreen(a.ref.nx, a.ref.ny);
      if (a.type === 'chicken') {
        drawChicken(ctx, pos.x, pos.y, a.ref, layout.scale, time, false);
      } else {
        drawDog(ctx, pos.x, pos.y, a.ref, layout.scale, time);
      }
    }

    if (pressIndicator && pressIndicator.progress > 0.12) {
      ctx.save();
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        pressIndicator.x,
        pressIndicator.y,
        30 * layout.scale,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, pressIndicator.progress)
      );
      ctx.stroke();
      ctx.restore();
    }

    drawAmbientLife(ctx, layout, state, time);
    drawParticlesAndTexts(ctx, layout, state);
  }

  const Renderer = {
    setAssets,
    getSprite,
    roundRectPath,
    drawRoundedRect,
    formatDuration,
    drawChicken,
    drawDog,
    drawEgg,
    renderWorld
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Renderer;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.renderer = Renderer;
  }
})(typeof window !== 'undefined' ? window : globalThis);
