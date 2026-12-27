(function (globalScope) {
  'use strict';

  // High-craft procedural art primitives, cached offscreen textures, Chinese UI chrome & bespoke vector icons
  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r || 0, Math.max(0, w / 2), Math.max(0, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawRoundedRect(ctx, x, y, w, h, r, fill, stroke, lineWidth) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.5;
      ctx.stroke();
    }
  }

  // Glossy beveled button with warm shadow, vertical gradient, top specular highlight & subtle inner rim
  function drawGlossyButton(ctx, x, y, w, h, r, palette) {
    const p = palette || {
      top: '#F0883E',
      mid: '#D96424',
      bot: '#B04612',
      border: '#6E2B0A',
      shadow: 'rgba(68, 30, 8, 0.34)',
      rim: 'rgba(255, 240, 200, 0.55)'
    };
    ctx.save();
    // Drop shadow
    roundRectPath(ctx, x, y + 3, w, h, r);
    ctx.fillStyle = p.shadow;
    ctx.fill();

    // Main body gradient
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, p.top);
    g.addColorStop(0.55, p.mid);
    g.addColorStop(1, p.bot);
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = g;
    ctx.fill();

    // Soft top glossy highlight
    roundRectPath(ctx, x + 2.5, y + 2, w - 5, Math.max(6, h * 0.42), Math.max(2, r - 2));
    const hg = ctx.createLinearGradient(x, y + 2, x, y + h * 0.44);
    hg.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
    hg.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
    ctx.fillStyle = hg;
    ctx.fill();

    // Inner bright rim
    roundRectPath(ctx, x + 1.5, y + 1.5, w - 3, h - 3, Math.max(2, r - 1.5));
    ctx.strokeStyle = p.rim;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Crisp outer warm ink border
    roundRectPath(ctx, x, y, w, h, r);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // Tactile Chinese wooden/parchment modal frame with gold corner ornaments
  function drawChineseCard(ctx, x, y, w, h, r) {
    ctx.save();
    // Soft deep shadow
    roundRectPath(ctx, x + 2, y + 8, w, h, r);
    ctx.fillStyle = 'rgba(26, 14, 6, 0.42)';
    ctx.fill();

    // Outer wooden border frame
    const wood = ctx.createLinearGradient(x, y, x, y + h);
    wood.addColorStop(0, '#9B5F32');
    wood.addColorStop(0.5, '#7D4722');
    wood.addColorStop(1, '#5D3214');
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = wood;
    ctx.fill();
    ctx.strokeStyle = '#40200B';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Warm parchment interior
    const pad = 5;
    const parch = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
    parch.addColorStop(0, '#FDF7EA');
    parch.addColorStop(0.5, '#F8EDD7');
    parch.addColorStop(1, '#EFE0C2');
    roundRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, Math.max(4, r - 4));
    ctx.fillStyle = parch;
    ctx.fill();
    ctx.strokeStyle = 'rgba(182, 134, 72, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Subtle Chinese double-line corner motifs (回纹角饰)
    drawCornerOrnament(ctx, x + 11, y + 11, 1, 1);
    drawCornerOrnament(ctx, x + w - 11, y + 11, -1, 1);
    drawCornerOrnament(ctx, x + 11, y + h - 11, 1, -1);
    drawCornerOrnament(ctx, x + w - 11, y + h - 11, -1, -1);
    ctx.restore();
  }

  function drawCornerOrnament(ctx, x, y, sx, sy) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = 'rgba(180, 126, 62, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, 0);
    ctx.lineTo(12, 0);
    ctx.moveTo(4, 9);
    ctx.lineTo(4, 4);
    ctx.lineTo(9, 4);
    ctx.stroke();
    ctx.restore();
  }

  // Create reusable procedural grain pattern canvas (works in both WeChat Mini Game & Browser)
  let cachedGrainPattern = null;
  let cachedGrainCanvas = null;
  function getEarthGrainCanvas() {
    if (cachedGrainCanvas) return cachedGrainCanvas;
    try {
      let c = null;
      if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
        c = wx.createCanvas();
      } else if (typeof document !== 'undefined') {
        c = document.createElement('canvas');
      }
      if (!c) return null;
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      // Deterministic organic speckle & soft earth brushwork
      let seed = 4219;
      function rnd() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      }
      for (let i = 0; i < 240; i++) {
        const px = rnd() * 128;
        const py = rnd() * 128;
        const r = 0.6 + rnd() * 2.2;
        g.fillStyle = rnd() > 0.5
          ? `rgba(120, 82, 38, ${0.03 + rnd() * 0.055})`
          : `rgba(255, 245, 220, ${0.03 + rnd() * 0.06})`;
        g.beginPath();
        g.ellipse(px, py, r * 1.4, r * 0.85, rnd() * 3.14, 0, Math.PI * 2);
        g.fill();
      }
      // Subtle organic fiber strokes
      for (let i = 0; i < 36; i++) {
        const px = rnd() * 128;
        const py = rnd() * 128;
        g.strokeStyle = `rgba(146, 102, 50, ${0.035 + rnd() * 0.04})`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + 6 + rnd() * 10, py + (rnd() - 0.5) * 3);
        g.stroke();
      }
      cachedGrainCanvas = c;
      return c;
    } catch (e) {
      return null;
    }
  }

  function fillEarthGrain(ctx, x, y, w, h) {
    const gc = getEarthGrainCanvas();
    if (!gc) return;
    if (!cachedGrainPattern) {
      try { cachedGrainPattern = ctx.createPattern(gc, 'repeat'); } catch (e) { cachedGrainPattern = null; }
    }
    if (!cachedGrainPattern) return;
    ctx.save();
    ctx.fillStyle = cachedGrainPattern;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  // Bespoke high-craft vector icons (eliminates cheap system emojis everywhere!)
  function drawCoinIcon(ctx, cx, cy, r) {
    const s = r || 10;
    ctx.save();
    ctx.translate(cx, cy);
    // Warm golden coin with square Chinese hole (铜钱/金币)
    const g = ctx.createRadialGradient(-s * 0.3, -s * 0.3, 1, 0, 0, s);
    g.addColorStop(0, '#FFF2A6');
    g.addColorStop(0.55, '#F2B830');
    g.addColorStop(1, '#B87414');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7A4809';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Inner ring
    ctx.strokeStyle = 'rgba(255, 246, 198, 0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.74, 0, Math.PI * 2);
    ctx.stroke();

    // Classic Chinese square hole
    const hs = s * 0.32;
    ctx.fillStyle = '#7E4A0B';
    ctx.fillRect(-hs, -hs, hs * 2, hs * 2);
    ctx.strokeStyle = '#FFE894';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-hs, -hs, hs * 2, hs * 2);
    ctx.restore();
  }

  function drawMiniEggIcon(ctx, cx, cy, s) {
    const k = s || 1;
    ctx.save();
    ctx.translate(cx, cy);
    const g = ctx.createRadialGradient(-2 * k, -3 * k, 1, 0, 0, 9 * k);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.55, '#F9E4C4');
    g.addColorStop(1, '#CFA26C');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.2 * k, 8 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7C5124';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-2 * k, -3 * k, 1.5 * k, 2.7 * k, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWeatherIcon(ctx, cx, cy, weather, s) {
    const k = s || 1;
    ctx.save();
    ctx.translate(cx, cy);
    if (weather === 'sunny') {
      // Radiant warm sun
      ctx.strokeStyle = '#FFD95A';
      ctx.lineWidth = 1.8 * k;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6.5 * k, Math.sin(a) * 6.5 * k);
        ctx.lineTo(Math.cos(a) * 9.5 * k, Math.sin(a) * 9.5 * k);
        ctx.stroke();
      }
      const sg = ctx.createRadialGradient(-1.5 * k, -1.5 * k, 1, 0, 0, 5.5 * k);
      sg.addColorStop(0, '#FFF8C4');
      sg.addColorStop(1, '#F5A623');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2 * k, 0, Math.PI * 2);
      ctx.fill();
    } else if (weather === 'breeze') {
      // Gentle swirling wind + green leaf
      ctx.strokeStyle = '#CBEFD4';
      ctx.lineWidth = 1.8 * k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8 * k, -2 * k);
      ctx.quadraticCurveTo(0, -4 * k, 6 * k, -2 * k);
      ctx.arc(6 * k, -4.5 * k, 2.5 * k, Math.PI * 0.5, -Math.PI * 0.5, true);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6 * k, 3 * k);
      ctx.quadraticCurveTo(1 * k, 2 * k, 8 * k, 3 * k);
      ctx.stroke();
      ctx.fillStyle = '#7BE07E';
      ctx.beginPath();
      ctx.ellipse(-4 * k, -6 * k, 4 * k, 2 * k, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (weather === 'snow') {
      // Crisp 6-pointed snowflake icon
      ctx.strokeStyle = '#E8F7FF';
      ctx.lineWidth = 1.6 * k;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ca * 8.2 * k, sa * 8.2 * k);
        ctx.stroke();
        // Little crystal branches
        const bx = ca * 5.2 * k, by = sa * 5.2 * k;
        for (const da of [-0.6, 0.6]) {
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + da) * 2.8 * k, by + Math.sin(a + da) * 2.8 * k);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, 0, 1.8 * k, 0, Math.PI * 2); ctx.fill();
    } else {
      // Rain cloud + blue droplets
      ctx.fillStyle = '#DCE8F2';
      ctx.beginPath(); ctx.arc(-4 * k, -2 * k, 4.5 * k, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3 * k, -3 * k, 5.2 * k, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(6 * k, -1 * k, 3.8 * k, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-5 * k, -2 * k, 11 * k, 4.5 * k);
      ctx.strokeStyle = '#79C7FF';
      ctx.lineWidth = 1.6 * k;
      ctx.lineCap = 'round';
      for (const rx of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.moveTo(rx * k, 4 * k);
        ctx.lineTo((rx - 1.5) * k, 8.5 * k);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawShopNavIcon(ctx, cx, cy, s) {
    const k = s || 1;
    ctx.save();
    ctx.translate(cx, cy);
    // Charming Chinese village shop pavilion
    ctx.fillStyle = '#FFF5E1';
    ctx.fillRect(-11 * k, -2 * k, 22 * k, 13 * k);
    ctx.strokeStyle = '#6D3418';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-11 * k, -2 * k, 22 * k, 13 * k);
    // Striped red & cream awning
    const stripes = 4;
    const sw = (26 * k) / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#D93B2B' : '#FFF3D4';
      ctx.beginPath();
      ctx.moveTo(-13 * k + i * sw, -2 * k);
      ctx.lineTo(-11 * k + i * sw, -10 * k);
      ctx.lineTo(-11 * k + (i + 1) * sw, -10 * k);
      ctx.lineTo(-13 * k + (i + 1) * sw, -2 * k);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#6D3418';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-13 * k, -2 * k);
    ctx.lineTo(-11 * k, -10 * k);
    ctx.lineTo(11 * k, -10 * k);
    ctx.lineTo(13 * k, -2 * k);
    ctx.closePath();
    ctx.stroke();
    // Shop wooden counter & gold coin badge
    ctx.fillStyle = '#B87236';
    ctx.fillRect(-7 * k, 3 * k, 14 * k, 8 * k);
    drawCoinIcon(ctx, 0, 4 * k, 3.6 * k);
    ctx.restore();
  }

  function drawManageNavIcon(ctx, cx, cy, s) {
    const k = s || 1;
    ctx.save();
    ctx.translate(cx, cy);
    // Cute stylized golden hen emblem
    ctx.fillStyle = '#F7C948';
    ctx.beginPath();
    ctx.arc(0, 2 * k, 9.5 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6E4114';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Comb
    ctx.fillStyle = '#DF3B2C';
    ctx.beginPath(); ctx.arc(-3 * k, -7.5 * k, 3.2 * k, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1.5 * k, -8.5 * k, 3.6 * k, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5.5 * k, -6.5 * k, 2.6 * k, 0, Math.PI * 2); ctx.fill();
    // Beak
    ctx.fillStyle = '#F08E1E';
    ctx.beginPath();
    ctx.moveTo(8 * k, 0); ctx.lineTo(14 * k, 2 * k); ctx.lineTo(8 * k, 4.5 * k);
    ctx.closePath(); ctx.fill();
    // Eye & blush
    ctx.fillStyle = '#2B1B10';
    ctx.beginPath(); ctx.arc(3.5 * k, 0, 1.8 * k, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.beginPath(); ctx.arc(4.1 * k, -0.6 * k, 0.7 * k, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(240, 96, 100, 0.45)';
    ctx.beginPath(); ctx.ellipse(2 * k, 4 * k, 2.6 * k, 1.5 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawGearIcon(ctx, cx, cy, r) {
    const s = r || 8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#FFF2D6';
    ctx.strokeStyle = '#5D3616';
    ctx.lineWidth = 1.2;
    const teeth = 8;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? s : s * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#784A24';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // CJK-aware wrapped text (avoids orphan leading punctuation like ，。、！）)
  const NO_START_PUNCT = '，。、！？；：）》】,.!?;:)';
  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    if (!text) return;
    const limit = maxLines || 2;
    const lines = [];
    let current = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        const keepTogether = NO_START_PUNCT.indexOf(ch) !== -1 || (/[0-9]/.test(ch) && /[+\-0-9]$/.test(current));
        if (keepTogether && lines.length + 1 < limit) {
          // Keep punctuation or signed numbers (+6, +10) intact on the next line
          const match = current.match(/[+\-0-9]+$/);
          const pullCount = (/[0-9]/.test(ch) && match) ? match[0].length : 1;
          if (current.length > pullCount + 1) {
            const pulled = current.slice(-pullCount);
            lines.push(current.slice(0, -pullCount));
            current = pulled + ch;
          } else {
            lines.push(current + ch);
            current = '';
          }
        } else {
          lines.push(current);
          current = ch;
        }
        if (lines.length >= limit) break;
      } else {
        current = test;
      }
    }
    if (current && lines.length < limit) {
      lines.push(current);
    } else if (current && lines.length === limit) {
      // Ellipsize last line if overflowed
      let last = lines[limit - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[limit - 1] = last + '…';
    }
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x, y + i * lineHeight);
    }
  }

  const ArtKit = {
    roundRectPath,
    drawRoundedRect,
    drawGlossyButton,
    drawChineseCard,
    drawCornerOrnament,
    fillEarthGrain,
    drawCoinIcon,
    drawMiniEggIcon,
    drawWeatherIcon,
    drawShopNavIcon,
    drawManageNavIcon,
    drawGearIcon,
    drawWrappedText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ArtKit;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.artKit = ArtKit;
  }
})(typeof window !== 'undefined' ? window : globalThis);
