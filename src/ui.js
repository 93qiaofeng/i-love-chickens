(function (globalScope) {
  'use strict';

  const Config = typeof require === 'function' ? require('./config') : globalScope.__G.config;
  const ArtKit = typeof require === 'function' ? require('./artKit') : globalScope.__G.artKit;
  const Renderer = typeof require === 'function' ? require('./renderer') : globalScope.__G.renderer;
  const {
    drawRoundedRect,
    drawGlossyButton,
    drawChineseCard,
    drawCoinIcon,
    drawMiniEggIcon,
    drawWeatherIcon,
    drawShopNavIcon,
    drawManageNavIcon,
    drawGearIcon,
    drawWrappedText
  } = ArtKit;
  const { formatDuration, drawChicken, drawEgg } = Renderer;

  // Color palettes for glossy beveled Chinese buttons
  const PAL = {
    vermilion: { top: '#E86343', mid: '#C94425', bot: '#992C14', border: '#5E1A0B', shadow: 'rgba(66,22,8,0.34)', rim: 'rgba(255,228,196,0.5)' },
    amber:     { top: '#F49A3E', mid: '#DB7320', bot: '#AE510E', border: '#6A2E07', shadow: 'rgba(66,30,8,0.34)', rim: 'rgba(255,240,200,0.55)' },
    jade:      { top: '#6AB568', mid: '#489149', bot: '#2E6B31', border: '#1B471E', shadow: 'rgba(20,52,22,0.34)', rim: 'rgba(220,255,220,0.5)' },
    indigo:    { top: '#6596CC', mid: '#4777B0', bot: '#2E588C', border: '#1C395E', shadow: 'rgba(20,38,66,0.34)', rim: 'rgba(218,236,255,0.5)' },
    wood:      { top: '#8C623D', mid: '#6E492A', bot: '#52341B', border: '#361F0D', shadow: 'rgba(38,20,8,0.36)', rim: 'rgba(244,218,176,0.42)' },
    disabled:  { top: '#CFC3B2', mid: '#BEB19E', bot: '#A89B87', border: '#857865', shadow: 'rgba(60,50,36,0.18)', rim: 'rgba(255,250,240,0.35)' }
  };

  function drawShopItemIcon(ctx, cx, cy, id) {
    ctx.save();
    ctx.translate(cx, cy);
    // Soft medallion backing circle
    const mg = ctx.createRadialGradient(-4, -4, 2, 0, 0, 22);
    mg.addColorStop(0, '#FFFDF7');
    mg.addColorStop(1, '#EFE0C4');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(164, 118, 62, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Use real photorealistic transparent sprites inside Shop medallions when loaded!
    const spriteMap = {
      wood_shed: 'coop_wood',
      tile_coop: 'coop_tile',
      second_floor: 'coop_tile_2f',
      dog: 'dog_rural',
      grass_seed: 'grass_tuft',
      worm: 'bug_worm',
      grasshopper: 'bug_grasshopper'
    };
    const spKey = spriteMap[id];
    const sp = spKey && Renderer.getSprite ? Renderer.getSprite(spKey) : null;
    if (sp) {
      const maxD = 36;
      const ratio = sp.width / Math.max(1, sp.height);
      let dw = maxD, dh = maxD;
      if (ratio >= 1) { dw = maxD; dh = maxD / ratio; }
      else { dh = maxD; dw = maxD * ratio; }
      ctx.drawImage(sp, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
      return;
    }

    if (id === 'wood_shed') {
      ctx.fillStyle = '#C48A4B';
      ctx.fillRect(-12, -3, 24, 15);
      ctx.strokeStyle = '#5B3414';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-12, -3, 24, 15);
      ctx.fillStyle = '#8A5226';
      ctx.beginPath(); ctx.moveTo(-16, -2); ctx.lineTo(0, -14); ctx.lineTo(16, -2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4B2E16';
      ctx.fillRect(-4.5, 3, 9, 9);
    } else if (id === 'tile_coop') {
      ctx.fillStyle = '#F7EFE0';
      ctx.fillRect(-12, -2, 24, 14);
      ctx.strokeStyle = '#6A3E1D';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-12, -2, 24, 14);
      ctx.fillStyle = '#4E5866';
      ctx.beginPath(); ctx.moveTo(-16, -1); ctx.lineTo(-8, -12); ctx.lineTo(8, -12); ctx.lineTo(16, -1); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFE296';
      ctx.fillRect(2.5, 1.5, 6.5, 6);
      ctx.fillStyle = '#563319';
      ctx.fillRect(-8.5, 3, 7.5, 9);
    } else if (id === 'ac') {
      drawRoundedRect(ctx, -14, -10, 28, 20, 3.5, '#F5F9FC', '#5C7286', 1.4);
      ctx.strokeStyle = '#4B6880';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(-4, 0, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(0, 0); ctx.moveTo(-4, -4); ctx.lineTo(-4, 4); ctx.stroke();
      ctx.fillStyle = '#41C967';
      ctx.beginPath(); ctx.arc(9, -4, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'expand') {
      drawRoundedRect(ctx, -13, -9, 26, 18, 3.5, '#F2DFBC', '#8B5A2B', 1.3);
      ctx.strokeStyle = '#C94425';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, 0); ctx.lineTo(9, 0);
      ctx.moveTo(-5.5, -3.5); ctx.lineTo(-9, 0); ctx.lineTo(-5.5, 3.5);
      ctx.moveTo(5.5, -3.5); ctx.lineTo(9, 0); ctx.lineTo(5.5, 3.5);
      ctx.stroke();
    } else if (id === 'second_floor') {
      ctx.fillStyle = '#F7EFE0';
      ctx.fillRect(-12, 1, 24, 11);
      ctx.fillRect(-8.5, -9, 17, 10);
      ctx.strokeStyle = '#6A3E1D';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-12, 1, 24, 11);
      ctx.strokeRect(-8.5, -9, 17, 10);
      ctx.fillStyle = '#4E5866';
      ctx.beginPath(); ctx.moveTo(-15, 2); ctx.lineTo(0, -3.5); ctx.lineTo(15, 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(0, -16); ctx.lineTo(12, -8); ctx.closePath(); ctx.fill();
    } else if (id === 'dog') {
      ctx.fillStyle = '#DB9A48';
      ctx.strokeStyle = '#533015';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(0, 1, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#A86724';
      ctx.beginPath(); ctx.ellipse(-10, 1, 4, 7, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(10, 1, 4, 7, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FBE8C6';
      ctx.beginPath(); ctx.ellipse(0, 5.5, 6.2, 4.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#241811';
      ctx.beginPath(); ctx.arc(-4, -2, 1.8, 0, Math.PI * 2); ctx.arc(4, -2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 3.8, 2.3, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'grass_seed') {
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.8;
      const blades = [[-8, 9, -12, -7, '#4B8F38'], [-3, 10, -4, -12, '#66B84C'], [3, 10, 6, -11, '#549E3F'], [8, 9, 13, -6, '#76C958']];
      for (const [x1, y1, x2, y2, col] of blades) {
        ctx.strokeStyle = col;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x1, -2, x2, y2); ctx.stroke();
      }
      ctx.fillStyle = '#FFF09E';
      ctx.beginPath(); ctx.arc(5, -10, 2.3, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'worm') {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#6EC13B' : '#96E05C';
        ctx.strokeStyle = '#386C1A';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(-9 + i * 6, (i % 2 === 0 ? 2 : -2), 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(10, -3, 1.3, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'grasshopper') {
      ctx.fillStyle = '#62B836';
      ctx.strokeStyle = '#35661A';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(0, 2, 10.5, 4.4, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3A741D';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-2, 1); ctx.lineTo(-8, -7); ctx.lineTo(-12.5, 4.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(14, -6); ctx.stroke();
    } else if (id === 'flower_seed') {
      // Blooming 5-petal wildflower icon
      ctx.strokeStyle = '#4B8230';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, 12); ctx.quadraticCurveTo(2, 4, 0, -2); ctx.stroke();
      ctx.fillStyle = '#F48FB1';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 6.2, -4 + Math.sin(a) * 6.2, 4.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FFD54F';
      ctx.beginPath(); ctx.arc(0, -4, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  class UIManager {
    constructor(state, sound, onRequestTextInput) {
      this.state = state;
      this.sound = sound;
      this.onRequestTextInput = onRequestTextInput;
      this.activeModal = null;
      this.shopTab = 'sell';
      this.buyMode = 'adult'; // 'adult' | 'chick' | 'egg'
      this.buyGender = 'hen';
      this.plantingFlowerMode = false;
      this.eggRememberChecked = false;
      this.selectedYardEggId = null;
      this.draftPlayerName = '';
      this.scrollY = 0;
      this.maxScrollY = 0;
      this.hitRegions = [];
      this.world3d = null;
      this.joystickState = { active: false, dx: 0, dy: 0 };
      this.lookJoystickState = { active: false, dx: 0, dy: 0 };
    }

    setWorld3D(w3d) {
      this.world3d = w3d;
    }

    openModal(name) {
      this.activeModal = name;
      this.scrollY = 0;
      this.maxScrollY = 0;
      if (this.sound) this.sound.playClick();
    }

    closeModal() {
      this.activeModal = null;
      this.selectedYardEggId = null;
      this.scrollY = 0;
      if (this.sound) this.sound.playClick();
    }

    scrollBy(deltaY) {
      if (!this.activeModal || this.maxScrollY <= 0) return;
      this.scrollY = Math.max(0, Math.min(this.maxScrollY, this.scrollY + deltaY));
    }

    registerHit(x, y, w, h, onClick, clipRect) {
      this.hitRegions.push({ x, y, w, h, onClick, clipRect: clipRect || null });
    }

    handleTap(px, py) {
      for (let i = this.hitRegions.length - 1; i >= 0; i--) {
        const r = this.hitRegions[i];
        if (r.clipRect) {
          const c = r.clipRect;
          if (px < c.x || px > c.x + c.w || py < c.y || py > c.y + c.h) continue;
        }
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
          r.onClick();
          return true;
        }
      }
      return false;
    }

    render(ctx, layout, time) {
      this.hitRegions = [];

      if (!this.state.data.enteredGame) {
        this.renderStartScreen(ctx, layout, time);
        this.renderToasts(ctx, layout);
        return;
      }

      if (this.world3d && !this.activeModal) {
        this.render3DLabels(ctx, layout);
      }

      this.renderHUD(ctx, layout);

      if (this.activeModal === 'shop') {
        this.renderShopModal(ctx, layout, time);
      } else if (this.activeModal === 'manage') {
        this.renderManageModal(ctx, layout, time);
      } else if (this.activeModal === 'egg_action') {
        this.renderEggActionModal(ctx, layout, time);
      } else if (this.activeModal === 'dog_action') {
        this.renderDogActionModal(ctx, layout);
      } else if (this.activeModal === 'settings') {
        this.renderSettingsModal(ctx, layout);
      }

      this.renderToasts(ctx, layout);
    }

    renderStartScreen(ctx, layout, time) {
      const { width, height, isLandscape } = layout;

      ctx.fillStyle = 'rgba(34, 20, 8, 0.34)';
      ctx.fillRect(0, 0, width, height);

      const cardW = isLandscape ? Math.min(440, width * 0.62) : Math.min(342, width * 0.88);
      const cardH = isLandscape ? Math.min(300, height * 0.84) : 378;
      const cx = (width - cardW) / 2;
      const cy = (height - cardH) / 2;

      drawChineseCard(ctx, cx, cy, cardW, cardH, 20);

      // Decorative imperial vermilion & gold scroll title banner
      const bannerW = Math.min(232, cardW - 44);
      const bx = cx + (cardW - bannerW) / 2;
      const by = cy - 20;
      drawGlossyButton(ctx, bx, by, bannerW, 44, 12, PAL.vermilion);
      drawRoundedRect(ctx, bx + 5, by + 5, bannerW - 10, 34, 8, null, 'rgba(255, 224, 146, 0.65)', 1.2);
      ctx.fillStyle = '#FFF5D2';
      ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('我爱养鸡', cx + cardW / 2, by + 23);

      // Soft sunlit medallion behind preview Sanhuang hen
      const previewY = cy + (isLandscape ? 78 : 104);
      const med = ctx.createRadialGradient(cx + cardW / 2, previewY, 6, cx + cardW / 2, previewY, isLandscape ? 42 : 52);
      med.addColorStop(0, 'rgba(255, 232, 160, 0.72)');
      med.addColorStop(1, 'rgba(255, 232, 160, 0)');
      ctx.fillStyle = med;
      ctx.beginPath(); ctx.arc(cx + cardW / 2, previewY, isLandscape ? 42 : 52, 0, Math.PI * 2); ctx.fill();

      const previewChicken = { breed: 'sanhuang', gender: 'hen', isChick: false, dir: 1, action: 'idle' };
      drawChicken(ctx, cx + cardW / 2, previewY, previewChicken, isLandscape ? 1.55 : 1.85, time, true);

      ctx.fillStyle = '#6B421E';
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('中式农村小院 · 开局一只三黄鸡', cx + cardW / 2, previewY + (isLandscape ? 38 : 48));

      // Name input box
      const inputW = cardW - 56;
      const inputH = 44;
      const inputX = cx + 28;
      const inputY = previewY + (isLandscape ? 54 : 74);

      drawRoundedRect(ctx, inputX, inputY, inputW, inputH, 11, '#FFFDF9', '#B37B42', 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      if (this.draftPlayerName) {
        ctx.fillStyle = '#3E230E';
        ctx.font = 'bold 15.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(this.draftPlayerName, inputX + 14, inputY + inputH / 2);
      } else {
        ctx.fillStyle = '#A89176';
        ctx.font = '14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText('点击设置你的名字（如：阿明）', inputX + 14, inputY + inputH / 2);
      }

      this.registerHit(inputX, inputY, inputW, inputH, () => {
        this.onRequestTextInput('请输入你的小院主人名字', this.draftPlayerName, 10, (val) => {
          this.draftPlayerName = (val || '').trim().slice(0, 10);
        });
      });

      // Glossy Enter Button
      const btnW = inputW;
      const btnH = 46;
      const btnX = inputX;
      const btnY = inputY + inputH + (isLandscape ? 15 : 22);
      drawGlossyButton(ctx, btnX, btnY, btnW, btnH, 13, PAL.amber);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 17px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('进入小院开始养鸡', btnX + btnW / 2, btnY + btnH / 2);

      this.registerHit(btnX, btnY, btnW, btnH, () => {
        const name = this.draftPlayerName.trim();
        if (!name) {
          this.onRequestTextInput('请先起个名字再进小院', '', 10, (val) => {
            const clean = (val || '').trim().slice(0, 10);
            if (clean) {
              this.draftPlayerName = clean;
              this.state.enterGame(clean);
            }
          });
          return;
        }
        this.state.enterGame(name);
      });

      // Live 3D courtyard preloading progress indicator while player types their name!
      const prog = (this.world3d && this.world3d.modelLoader && typeof this.world3d.modelLoader.getHeroPreloadProgress === 'function')
        ? this.world3d.modelLoader.getHeroPreloadProgress()
        : null;
      if (prog) {
        const barW = inputW;
        const barH = 6;
        const barX = inputX;
        const barY = cy + cardH - 30;
        const pct = prog.total > 0 ? (prog.loaded / prog.total) : 1;
        drawRoundedRect(ctx, barX, barY, barW, barH, 3, '#E8DCC6');
        drawRoundedRect(ctx, barX, barY, Math.max(8, barW * pct), barH, 3, prog.ready ? '#4FA65B' : '#E28C32');
        ctx.fillStyle = prog.ready ? '#3B7A44' : '#8F6842';
        ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          prog.ready ? '3D 小院与动物已预加载就绪，进入即可秒玩！' : `正在后台预加载 3D 场景与动物 (${prog.loaded}/${prog.total})...`,
          cx + cardW / 2, cy + cardH - 13
        );
      } else {
        ctx.fillStyle = '#8F6842';
        ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText('支持竖版 / 横版自适应 · 悠闲农家养成', cx + cardW / 2, cy + cardH - 18);
      }
    }

    renderHUD(ctx, layout) {
      const { hudBar, rightButtons, width, height } = layout;
      const d = this.state.data;

      // Top-left Resource Pill (sleek compact)
      ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      const coinStr = `${d.coins}`;
      const eggStr = `仓库${d.warehouseEggs.length} · 孵${d.coopEggs.length}`;
      const coinW = ctx.measureText(coinStr).width;
      const eggW = ctx.measureText(eggStr).width;
      const pillH = 30;
      const pillW = Math.min(width - 108, 30 + coinW + 28 + eggW + 14);

      drawRoundedRect(ctx, hudBar.x, hudBar.y + 2, pillW, pillH, 15, 'rgba(36, 20, 8, 0.28)');
      const pg = ctx.createLinearGradient(hudBar.x, hudBar.y, hudBar.x, hudBar.y + pillH);
      pg.addColorStop(0, 'rgba(84, 52, 24, 0.88)');
      pg.addColorStop(1, 'rgba(54, 32, 14, 0.90)');
      drawRoundedRect(ctx, hudBar.x, hudBar.y, pillW, pillH, 15, pg, '#EBC476', 1.4);

      drawCoinIcon(ctx, hudBar.x + 15, hudBar.y + pillH / 2, 8);
      ctx.fillStyle = '#FFE89A';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(coinStr, hudBar.x + 27, hudBar.y + pillH / 2 + 0.5);

      const divX = hudBar.x + 27 + coinW + 9;
      ctx.strokeStyle = 'rgba(244, 214, 152, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(divX, hudBar.y + 7); ctx.lineTo(divX, hudBar.y + pillH - 7); ctx.stroke();

      drawMiniEggIcon(ctx, divX + 12, hudBar.y + pillH / 2, 0.72);
      ctx.fillStyle = '#FFF7E4';
      ctx.fillText(eggStr, divX + 22, hudBar.y + pillH / 2 + 0.5);

      // Top-right Weather Pill (compact mini badge with snow support!)
      const wMap = { sunny: '晴朗', breeze: '微风', rain: '小雨', snow: '小雪' };
      const wLabel = wMap[d.weather] || '晴朗';
      ctx.font = 'bold 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      const wH = 22;
      const wY = hudBar.y + Math.round((pillH - wH) / 2);
      const wW = Math.ceil(ctx.measureText(wLabel).width) + 25;
      const wX = width - wW - 10;
      const rainWarn = d.weather === 'rain' && !Config.COOP_LEVELS[d.coop.level].rainProof;

      drawRoundedRect(ctx, wX, wY + 1.5, wW, wH, 11, 'rgba(36, 20, 8, 0.26)');
      drawRoundedRect(
        ctx, wX, wY, wW, wH, 11,
        rainWarn ? 'rgba(176, 50, 38, 0.92)' : pg,
        rainWarn ? '#FFB8A8' : '#EBC476', 1.1
      );
      drawWeatherIcon(ctx, wX + 11, wY + wH / 2, d.weather, 0.56);
      ctx.fillStyle = '#FFF7E4';
      ctx.textAlign = 'left';
      ctx.fillText(wLabel, wX + 20, wY + wH / 2 + 0.5);

      // In-game Portrait / Landscape toggle icon pill right beside Weather Pill!
      if (typeof wx !== 'undefined' && typeof wx.__toggleOrientation === 'function') {
        const isLand = typeof wx.__isLandscape === 'function' ? wx.__isLandscape() : (width > height);
        const oLabel = isLand ? '竖版' : '横版';
        const oW = Math.ceil(ctx.measureText(oLabel).width) + 24;
        const oX = wX - oW - 6;
        drawRoundedRect(ctx, oX, wY + 1.5, oW, wH, 11, 'rgba(36, 20, 8, 0.26)');
        drawRoundedRect(ctx, oX, wY, oW, wH, 11, pg, '#EBC476', 1.1);
        // Compact phone-rotate icon
        ctx.save();
        ctx.strokeStyle = '#FFE89A';
        ctx.lineWidth = 1.2;
        if (isLand) {
          ctx.strokeRect(oX + 8.5, wY + 6, 5.5, 9.5);
        } else {
          ctx.strokeRect(oX + 6.5, wY + 8, 9.5, 5.5);
        }
        ctx.restore();
        ctx.fillStyle = '#FFF7E4';
        ctx.textAlign = 'left';
        ctx.fillText(oLabel, oX + 19, wY + wH / 2 + 0.5);
        this.registerHit(oX - 2, wY - 3, oW + 4, wH + 6, () => {
          if (this.sound) this.sound.playClick();
          wx.__toggleOrientation();
        });
      }

      // Flower-seed HUD entry & active planting banner (always accessible on yard HUD when player owns flower seeds!)
      if (!this.activeModal && (d.flowerSeeds || 0) > 0) {
        const seedCnt = d.flowerSeeds || 0;
        if (this.plantingFlowerMode) {
          const msg = `点击院内泥地撒花籽种花 (余${seedCnt}颗)`;
          ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          const bw = Math.min(width - 24, ctx.measureText(msg).width + 66);
          const bh = 28;
          const bx = (width - bw) / 2;
          const by = hudBar.y + pillH + 8;
          drawRoundedRect(ctx, bx, by, bw, bh, 14, 'rgba(186, 62, 108, 0.94)', '#FFD6E6', 1.4);
          ctx.fillStyle = '#FFFDF5';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(msg, bx + 12, by + bh / 2 + 0.5);
          const ex = bx + bw - 46;
          drawRoundedRect(ctx, ex, by + 4, 40, bh - 8, 10, 'rgba(255, 255, 255, 0.26)', '#FFF', 1);
          ctx.textAlign = 'center';
          ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText('完成', ex + 20, by + bh / 2 + 0.5);
          this.registerHit(ex - 4, by, 48, bh, () => {
            this.plantingFlowerMode = false;
            if (this.sound) this.sound.playClick();
          });
        } else {
          // Persistent compact courtyard pill button so player can always scatter seeds anytime!
          const label = `撒花籽 (${seedCnt})`;
          ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
          const fbW = Math.ceil(ctx.measureText(label).width) + 26;
          const fbH = 26;
          const fbX = hudBar.x;
          const fbY = hudBar.y + pillH + 7;
          drawGlossyButton(ctx, fbX, fbY, fbW, fbH, 13, PAL.vermilion);
          ctx.fillStyle = '#FFFDF5';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, fbX + fbW / 2, fbY + fbH / 2 + 0.5);
          this.registerHit(fbX, fbY, fbW, fbH, () => {
            this.plantingFlowerMode = true;
            if (this.sound) this.sound.playClick();
            this.state.addToast('点击院内泥地空地即可撒花籽种花！');
          });
        }
      }

      // Compact right-side action buttons (~1/4 previous footprint: 38x38)
      this.drawRightButton(ctx, rightButtons.shop, 'shop', '商店', PAL.vermilion, () => {
        this.openModal('shop');
      });

      const whCount = d.warehouseEggs.length + (d.persimmons || 0) + (d.veggies || 0) + (d.flowerSeeds || 0);
      this.drawRightButton(ctx, rightButtons.manage, 'manage', '仓库', PAL.jade, () => {
        this.openModal('manage');
      }, whCount > 0 ? whCount : null);

      this.drawRightButton(ctx, rightButtons.settings, 'settings', '设置', PAL.wood, () => {
        this.openModal('settings');
      });

      // 3D Courtyard Navigation HUD: compact translucent Joystick (bottom-left) + Quick Viewpoints & Feed-Fish (bottom-right)
      if (this.world3d && !this.activeModal) {
        this.render3DControls(ctx, layout);
      }
    }

    render3DLabels() {
      // Per user preference: zero floating name tags, speech bubbles, or text over courtyard animals & plants — pure 3D animations & sounds!
    }

    getJoystickCenter(layout) {
      return { x: 52, y: layout.height - 54, r: 32 };
    }

    getLookJoystickCenter(layout) {
      // Positioned cleanly above the bottom-right viewpoint pills
      return { x: layout.width - 46, y: layout.height - 82, r: 28 };
    }

    render3DControls(ctx, layout) {
      const { width, height } = layout;

      // 1. Translucent compact virtual walk joystick (bottom-left: 移动)
      const jc = this.getJoystickCenter(layout);
      ctx.save();
      ctx.fillStyle = 'rgba(34, 22, 12, 0.30)';
      ctx.strokeStyle = 'rgba(255, 240, 206, 0.50)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(jc.x, jc.y, jc.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Subtle directional ticks inside move pad
      ctx.fillStyle = 'rgba(255, 244, 214, 0.45)';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▲', jc.x, jc.y - jc.r + 7);
      ctx.fillText('▼', jc.x, jc.y + jc.r - 7);
      ctx.fillText('◀', jc.x - jc.r + 7, jc.y);
      ctx.fillText('▶', jc.x + jc.r - 7, jc.y);

      const kx = jc.x + (this.joystickState.dx || 0) * (jc.r - 11);
      const ky = jc.y + (this.joystickState.dy || 0) * (jc.r - 11);
      ctx.fillStyle = 'rgba(255, 244, 214, 0.80)';
      ctx.strokeStyle = 'rgba(110, 66, 26, 0.75)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(kx, ky, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5A3412';
      ctx.font = 'bold 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('移动', kx, ky + 0.5);
      ctx.restore();

      // 2. Translucent compact camera look joystick (bottom-right above pills: 视角)
      const lc = this.getLookJoystickCenter(layout);
      ctx.save();
      ctx.fillStyle = 'rgba(34, 22, 12, 0.30)';
      ctx.strokeStyle = 'rgba(255, 240, 206, 0.50)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(lc.x, lc.y, lc.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = 'rgba(255, 244, 214, 0.45)';
      ctx.font = 'bold 7.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▲', lc.x, lc.y - lc.r + 6.5);
      ctx.fillText('▼', lc.x, lc.y + lc.r - 6.5);
      ctx.fillText('◀', lc.x - lc.r + 6.5, lc.y);
      ctx.fillText('▶', lc.x + lc.r - 6.5, lc.y);

      const lkx = lc.x + (this.lookJoystickState.dx || 0) * (lc.r - 10);
      const lky = lc.y + (this.lookJoystickState.dy || 0) * (lc.r - 10);
      ctx.fillStyle = 'rgba(255, 236, 188, 0.84)';
      ctx.strokeStyle = 'rgba(110, 66, 26, 0.75)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(lkx, lky, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5A3412';
      ctx.font = 'bold 8px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('视角', lkx, lky + 0.5);
      ctx.restore();

      // 3. Compact 3D Viewpoint pills (bottom-right)
      const pills = [
        { id: 'door', label: '门口' },
        { id: 'coop', label: '鸡窝' },
        { id: 'overview', label: '全览' }
      ];
      const pH = 26;
      const pW = 42;
      const gap = 6;
      const totalW = pills.length * pW + (pills.length - 1) * gap;
      let px = width - totalW - 10;
      const py = height - pH - 12;

      for (const pl of pills) {
        const isActive = (pl.id === 'overview' && this.world3d.player.viewMode === 'overview');
        if (pl.highlight) {
          drawGlossyButton(ctx, px, py, pW, pH, 8, PAL.indigo);
        } else if (isActive) {
          drawGlossyButton(ctx, px, py, pW, pH, 8, PAL.amber);
        } else {
          drawRoundedRect(ctx, px, py, pW, pH, 8, 'rgba(38, 24, 12, 0.68)', 'rgba(250, 224, 172, 0.55)', 1);
        }
        ctx.fillStyle = '#FFF8E8';
        ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pl.label, px + pW / 2, py + pH / 2 + 0.5);

        this.registerHit(px, py, pW, pH, () => {
          if (pl.id === 'feed_fish') {
            this.world3d.feedFish();
          } else {
            this.world3d.setPresetView(pl.id);
            if (this.sound) this.sound.playClick();
          }
        });
        px += pW + gap;
      }
    }

    drawRightButton(ctx, rect, iconKind, label, palette, onClick, badgeCount) {
      drawGlossyButton(ctx, rect.x, rect.y, rect.w, rect.h, 10, palette);
      const icx = rect.x + rect.w / 2;
      const icy = rect.y + rect.h * 0.38;
      if (iconKind === 'shop') {
        drawShopNavIcon(ctx, icx, icy, 0.62);
      } else if (iconKind === 'manage') {
        drawManageNavIcon(ctx, icx, icy, 0.62);
      } else {
        drawGearIcon(ctx, icx, icy, 6.5);
      }

      ctx.font = 'bold 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#FFFDF5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h * 0.80);

      // Tiny corner count badge for Management button
      if (typeof badgeCount === 'number' && badgeCount > 0) {
        const bx = rect.x + rect.w - 3;
        const by = rect.y + 3;
        ctx.fillStyle = '#D93B2B';
        ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#FFF3D4';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = '#FFF';
        ctx.font = 'bold 8.5px sans-serif';
        ctx.fillText(String(badgeCount), bx, by + 0.5);
      }

      if (!this.activeModal) {
        this.registerHit(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, onClick);
      }
    }

    drawModalFrame(ctx, layout, title, subtitle) {
      const { width, height, modal } = layout;

      ctx.fillStyle = 'rgba(24, 14, 6, 0.56)';
      ctx.fillRect(0, 0, width, height);

      this.registerHit(0, 0, width, height, () => this.closeModal());
      this.registerHit(modal.x, modal.y, modal.w, modal.h, () => {});

      drawChineseCard(ctx, modal.x, modal.y, modal.w, modal.h, 18);

      // Carved wooden header band
      const hg = ctx.createLinearGradient(modal.x, modal.y, modal.x, modal.y + 46);
      hg.addColorStop(0, '#A84B2E');
      hg.addColorStop(1, '#7D301A');
      drawRoundedRect(ctx, modal.x + 4, modal.y + 4, modal.w - 8, 42, 13, hg, '#E5B75A', 1.4);

      ctx.fillStyle = '#FFF6DF';
      ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, modal.x + 18, modal.y + 25);

      if (subtitle) {
        ctx.fillStyle = '#FBE29D';
        ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(subtitle, modal.x + modal.w - 50, modal.y + 25);
      }

      // Close X medallion button
      const closeX = modal.x + modal.w - 39;
      const closeY = modal.y + 11;
      drawRoundedRect(ctx, closeX, closeY, 28, 28, 14, 'rgba(62, 20, 8, 0.45)', 'rgba(255, 224, 166, 0.65)', 1.2);
      ctx.fillStyle = '#FFF8E8';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✕', closeX + 14, closeY + 14.5);
      this.registerHit(closeX - 4, closeY - 4, 36, 36, () => this.closeModal());
    }

    renderEggActionModal(ctx, layout, time) {
      const { width, height } = layout;
      const egg = this.state.data.yardEggs.find(e => e.id === this.selectedYardEggId);
      if (!egg) {
        this.activeModal = null;
        return;
      }
      const breed = Config.BREEDS[egg.breed] || Config.BREEDS.sanhuang;

      ctx.fillStyle = 'rgba(24, 14, 6, 0.52)';
      ctx.fillRect(0, 0, width, height);
      this.registerHit(0, 0, width, height, () => this.closeModal());

      const w = Math.min(336, width * 0.90);
      const h = 256;
      const x = (width - w) / 2;
      const y = (height - h) / 2;
      this.registerHit(x, y, w, h, () => {});

      drawChineseCard(ctx, x, y, w, h, 18);
      drawEgg(ctx, x + w / 2, y + 42, 1.55, true, time);

      ctx.fillStyle = '#4A2B11';
      ctx.font = 'bold 15.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`拾到一枚「${breed.name}」鸡蛋`, x + w / 2, y + 76);

      ctx.fillStyle = '#7E5734';
      ctx.font = '11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`售卖价 ${breed.eggPrice} 金币 · 放鸡窝 20 分钟孵出小鸡`, x + w / 2, y + 97);

      const curDef = this.state.data.eggDefaultAction;
      const toggleDefault = (dest) => {
        if (this.state.data.eggDefaultAction === dest) {
          this.state.data.eggDefaultAction = null;
          this.state.addToast('已取消默认操作');
        } else {
          this.state.data.eggDefaultAction = dest;
          const label = dest === 'warehouse' ? '收入仓库' : '放进鸡窝';
          this.state.addToast(`已设「${label}」为默认（单击直达，双击重选）`);
        }
        if (this.sound) this.sound.playClick();
        this.state.save(true);
      };

      const rows = [
        { dest: 'warehouse', label: '收入仓库（去商店卖钱）', pal: PAL.amber, ry: y + 116 },
        { dest: 'coop',      label: '放进鸡窝（孵20分钟）',   pal: PAL.jade,  ry: y + 168 }
      ];

      const checkAreaW = 64;
      const bW = w - 32 - checkAreaW - 8;
      const bH = 42;
      const bX = x + 16;

      for (const r of rows) {
        // Main action button
        drawGlossyButton(ctx, bX, r.ry, bW, bH, 11, r.pal);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.label, bX + bW / 2, r.ry + bH / 2);
        this.registerHit(bX, r.ry, bW, bH, () => {
          this.state.collectYardEgg(egg.id, r.dest);
          this.closeModal();
        });

        // Dedicated default checkbox right behind this option!
        const isChecked = curDef === r.dest;
        const cAreaX = bX + bW + 8;
        const cbSize = 18;
        const cbX = cAreaX + 4;
        const cbY = r.ry + (bH - cbSize) / 2;

        drawRoundedRect(
          ctx, cAreaX, r.ry + 4, checkAreaW, bH - 8, 9,
          isChecked ? 'rgba(201, 91, 43, 0.14)' : 'rgba(130, 96, 56, 0.08)',
          isChecked ? '#C95B2B' : '#CBB38E', 1.2
        );
        drawRoundedRect(
          ctx, cbX, cbY, cbSize, cbSize, 4,
          isChecked ? '#C95B2B' : '#FFFDF7',
          '#9E6E3B', 1.4
        );
        if (isChecked) {
          ctx.strokeStyle = '#FFFDF5';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cbX + 4, cbY + 9.2);
          ctx.lineTo(cbX + 7.5, cbY + 13);
          ctx.lineTo(cbX + 14, cbY + 5);
          ctx.stroke();
        }
        ctx.fillStyle = isChecked ? '#A63A14' : '#6A4728';
        ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('默认', cbX + cbSize + 5, r.ry + bH / 2 + 0.5);

        this.registerHit(cAreaX - 2, r.ry, checkAreaW + 4, bH, () => toggleDefault(r.dest));
      }

      ctx.fillStyle = '#8F6A44';
      ctx.font = '10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('勾选右侧「默认」后单击鸡蛋直达，双击鸡蛋仍可弹窗重选', x + w / 2, y + 232);
    }

    renderDogActionModal(ctx, layout) {
      const { width, height } = layout;
      const dog = this.state.data.dog;
      const yardEggCnt = this.state.data.yardEggs.length;
      const isFetching = dog.task === 'fetch_eggs';

      ctx.fillStyle = 'rgba(24, 14, 6, 0.50)';
      ctx.fillRect(0, 0, width, height);
      this.registerHit(0, 0, width, height, () => this.closeModal());

      const w = Math.min(316, width * 0.88);
      const h = isFetching ? 258 : 302;
      const x = (width - w) / 2;
      const y = (height - h) / 2;
      this.registerHit(x, y, w, h, () => {});

      drawChineseCard(ctx, x, y, w, h, 18);

      ctx.fillStyle = '#4A2B11';
      ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('和院子小狗互动', x + w / 2, y + 32);

      ctx.fillStyle = '#7E5734';
      ctx.font = '11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(
        isFetching
          ? `小狗正在帮忙捡院子鸡蛋（地上还有 ${yardEggCnt} 枚）`
          : `院子地上散落鸡蛋：${yardEggCnt} 枚`,
        x + w / 2, y + 54
      );

      const bW = w - 40;
      const bH = 42;
      const bX = x + 20;

      // 1. 抚摸小狗 (伸懒腰 / 摇尾巴)
      drawGlossyButton(ctx, bX, y + 76, bW, bH, 11, PAL.amber);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('抚摸小狗（伸懒腰 / 摇尾巴）', x + w / 2, y + 97);
      this.registerHit(bX, y + 76, bW, bH, () => {
        this.state.petDog();
        this.closeModal();
      });

      // 2. 喂食小狗
      drawGlossyButton(ctx, bX, y + 128, bW, bH, 11, PAL.vermilion);
      ctx.fillStyle = '#FFFDF5';
      ctx.fillText('喂食小狗（投喂肉骨头）', x + w / 2, y + 149);
      this.registerHit(bX, y + 128, bW, bH, () => {
        this.state.feedDog();
        this.closeModal();
      });

      // 3. 派去捡院子鸡蛋 / 停止捡蛋
      if (isFetching) {
        drawGlossyButton(ctx, bX, y + 180, bW, bH, 11, PAL.wood);
        ctx.fillStyle = '#FFFDF5';
        ctx.fillText('停止捡蛋（让小狗自由玩耍）', x + w / 2, y + 201);
        this.registerHit(bX, y + 180, bW, bH, () => {
          this.state.stopDogTask();
          this.closeModal();
        });
      } else {
        drawGlossyButton(ctx, bX, y + 180, bW, bH, 11, yardEggCnt > 0 ? PAL.jade : PAL.disabled);
        ctx.fillStyle = '#FFFDF5';
        ctx.fillText(`去捡地上鸡蛋 → 收入仓库 (${yardEggCnt}枚)`, x + w / 2, y + 201);
        this.registerHit(bX, y + 180, bW, bH, () => {
          this.state.assignDogFetchEggs('warehouse');
          this.closeModal();
        });

        drawGlossyButton(ctx, bX, y + 232, bW, bH, 11, yardEggCnt > 0 ? PAL.indigo : PAL.disabled);
        ctx.fillStyle = '#FFFDF5';
        ctx.fillText(`去捡地上鸡蛋 → 放进鸡窝 (${yardEggCnt}枚)`, x + w / 2, y + 253);
        this.registerHit(bX, y + 232, bW, bH, () => {
          this.state.assignDogFetchEggs('coop');
          this.closeModal();
        });
      }
    }

    renderShopModal(ctx, layout, time) {
      const { modal } = layout;
      const d = this.state.data;
      this.drawModalFrame(ctx, layout, '乡村杂货商店', `${d.coins} 金币`);

      const tabs = [
        { id: 'sell', label: '农产售卖' },
        { id: 'chicks', label: '买鸡/蛋' },
        { id: 'coop', label: '鸡舍道具' },
        { id: 'food', label: '食物花籽' }
      ];
      const tabY = modal.y + 54;
      const tabH = 34;
      const pad = 12;
      const tabW = (modal.w - pad * 2 - 18) / 4;

      for (let i = 0; i < tabs.length; i++) {
        const t = tabs[i];
        const tx = modal.x + pad + i * (tabW + 6);
        const active = this.shopTab === t.id;
        if (active) {
          drawGlossyButton(ctx, tx, tabY, tabW, tabH, 9, PAL.amber);
        } else {
          drawRoundedRect(ctx, tx, tabY, tabW, tabH, 9, '#EBDEC6', '#C6AA80', 1.3);
        }
        ctx.fillStyle = active ? '#FFFDF5' : '#6A4422';
        ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.label, tx + tabW / 2, tabY + tabH / 2);
        this.registerHit(tx, tabY, tabW, tabH, () => {
          this.shopTab = t.id;
          this.scrollY = 0;
          if (this.sound) this.sound.playClick();
        });
      }

      const clip = {
        x: modal.x + 10,
        y: tabY + tabH + 10,
        w: modal.w - 20,
        h: modal.y + modal.h - (tabY + tabH + 20)
      };

      ctx.save();
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();

      let contentHeight = 0;
      if (this.shopTab === 'sell') {
        contentHeight = this.renderShopSellTab(ctx, clip, time);
      } else if (this.shopTab === 'chicks') {
        contentHeight = this.renderShopChicksTab(ctx, clip, time);
      } else if (this.shopTab === 'coop') {
        contentHeight = this.renderShopCoopTab(ctx, clip);
      } else if (this.shopTab === 'food') {
        contentHeight = this.renderShopFoodTab(ctx, clip);
      }

      ctx.restore();
      this.maxScrollY = Math.max(0, contentHeight - clip.h);
      this.drawScrollbar(ctx, clip, contentHeight);
    }

    renderShopSellTab(ctx, clip, time) {
      const d = this.state.data;
      const eggs = d.warehouseEggs;
      const totalVal = this.state.getWarehouseTotalValue();
      const persimmons = d.persimmons || 0;
      const persimmonVal = persimmons * Config.HARVEST.PERSIMMON_PRICE;
      const veggies = d.veggies || 0;
      const veggieVal = veggies * Config.HARVEST.VEGGIE_PRICE;
      let y = clip.y + 6 - this.scrollY;
      const startY = y;

      // 1. Eggs Card
      drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 96, 12, '#FFFBF2', '#D8BA8E', 1.3);
      drawEgg(ctx, clip.x + 38, y + 48, 1.55, eggs.length > 0, time);

      ctx.fillStyle = '#4B2D12';
      ctx.font = 'bold 14.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`仓库鸡蛋：${eggs.length} 枚`, clip.x + 70, y + 24);

      ctx.fillStyle = '#9C5B1E';
      ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`预计可售：${totalVal} 金币`, clip.x + 70, y + 46);

      const btnW = (clip.w - 22) / 2;
      const btnY = y + 60;
      drawGlossyButton(ctx, clip.x + 70, btnY, (clip.w - 86) / 2 - 4, 28, 8, eggs.length > 0 ? PAL.amber : PAL.disabled);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      const halfEggBtn = (clip.w - 86) / 2 - 4;
      ctx.fillText(`全部卖出(+${totalVal}金)`, clip.x + 70 + halfEggBtn / 2, btnY + 14);
      if (eggs.length > 0) {
        this.registerHit(clip.x + 70, btnY, halfEggBtn, 28, () => this.state.sellEggs(eggs.length), clip);
      }

      const incX = clip.x + 70 + halfEggBtn + 8;
      drawGlossyButton(ctx, incX, btnY, halfEggBtn, 28, 8, eggs.length > 0 ? PAL.jade : PAL.disabled);
      ctx.fillStyle = '#FFFDF5';
      ctx.fillText('放1枚去孵小鸡', incX + halfEggBtn / 2, btnY + 14);
      if (eggs.length > 0) {
        this.registerHit(incX, btnY, halfEggBtn, 28, () => this.state.moveWarehouseEggToCoop(), clip);
      }
      y += 106;

      // 2. Persimmons Card (红柿子售卖)
      drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 82, 12, '#FFFBF2', '#D8BA8E', 1.3);
      // Persimmon icon
      ctx.save();
      ctx.translate(clip.x + 38, y + 42);
      ctx.fillStyle = '#EA5C1F';
      ctx.beginPath(); ctx.ellipse(0, 2, 15, 12.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3B6A26';
      ctx.beginPath(); ctx.ellipse(0, -10, 7, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const sbW = 86;
      const sbH = 34;
      const sbX = clip.x + clip.w - sbW - 12;
      const sbY = y + (82 - sbH) / 2;
      ctx.fillStyle = '#4B2D12';
      ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`红柿子：${persimmons} 个`, clip.x + 70, y + 25);
      ctx.fillStyle = '#9C5B1E';
      ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`单价 ${Config.HARVEST.PERSIMMON_PRICE}金/个 · 可售 ${persimmonVal}金`, clip.x + 70, y + 46);
      ctx.fillStyle = '#7E6146';
      ctx.font = '10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`树上可摘：${d.ripePersimmons || 0} 个（点击院内柿子树）`, clip.x + 70, y + 64);

      drawGlossyButton(ctx, sbX, sbY, sbW, sbH, 9, persimmons > 0 ? PAL.vermilion : PAL.disabled);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(persimmons > 0 ? `全卖 +${persimmonVal}金` : '暂无柿子', sbX + sbW / 2, sbY + sbH / 2);
      if (persimmons > 0) {
        this.registerHit(sbX, sbY, sbW, sbH, () => this.state.sellPersimmons(persimmons), clip);
      }
      y += 92;

      // 3. Garden Veggies Card (菜园蔬菜售卖)
      drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 82, 12, '#FFFBF2', '#D8BA8E', 1.3);
      ctx.save();
      ctx.translate(clip.x + 38, y + 42);
      ctx.fillStyle = '#5BA236';
      ctx.beginPath(); ctx.ellipse(-5, 1, 9, 13, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#78C247';
      ctx.beginPath(); ctx.ellipse(5, 1, 9, 13, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#E8F5D0';
      ctx.beginPath(); ctx.ellipse(0, 5, 5, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const vbY = y + (82 - sbH) / 2;
      ctx.fillStyle = '#4B2D12';
      ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`农家蔬菜：${veggies} 份`, clip.x + 70, y + 25);
      ctx.fillStyle = '#9C5B1E';
      ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`单价 ${Config.HARVEST.VEGGIE_PRICE}金/份 · 可售 ${veggieVal}金`, clip.x + 70, y + 46);
      ctx.fillStyle = '#7E6146';
      ctx.font = '10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`菜园可摘：${d.ripeVeggies || 0} 份（点击右侧菜园）`, clip.x + 70, y + 64);

      drawGlossyButton(ctx, sbX, vbY, sbW, sbH, 9, veggies > 0 ? PAL.jade : PAL.disabled);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(veggies > 0 ? `全卖 +${veggieVal}金` : '暂无蔬菜', sbX + sbW / 2, vbY + sbH / 2);
      if (veggies > 0) {
        this.registerHit(sbX, vbY, sbW, sbH, () => this.state.sellVeggies(veggies), clip);
      }
      y += 94;

      return y - startY + 10;
    }

    renderShopChicksTab(ctx, clip, time) {
      let y = clip.y + 6 - this.scrollY;
      const startY = y;

      // 3-way Mode Switcher: 买成鸡 / 买小鸡 / 买鸡蛋
      const modes = [
        { id: 'adult', label: '买成鸡(即下蛋)', pal: PAL.vermilion },
        { id: 'chick', label: '买小鸡(便宜)', pal: PAL.amber },
        { id: 'egg', label: '买鸡蛋(可孵)', pal: PAL.jade }
      ];
      const mW = (clip.w - 20) / 3;
      for (let i = 0; i < modes.length; i++) {
        const m = modes[i];
        const mx = clip.x + 4 + i * (mW + 6);
        const active = this.buyMode === m.id;
        if (active) drawGlossyButton(ctx, mx, y, mW, 32, 9, m.pal);
        else drawRoundedRect(ctx, mx, y, mW, 32, 9, '#EDE0C9', '#B99262', 1.2);
        ctx.fillStyle = active ? '#FFFDF5' : '#6A4728';
        ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.label, mx + mW / 2, y + 16);
        this.registerHit(mx, y, mW, 32, () => {
          this.buyMode = m.id;
          if (this.sound) this.sound.playClick();
        }, clip);
      }
      y += 38;

      const isEggMode = this.buyMode === 'egg';
      const isAdultMode = this.buyMode === 'adult';
      const isHen = this.buyGender === 'hen';

      if (!isEggMode) {
        const gW = (clip.w - 16) / 2;
        if (isHen) drawGlossyButton(ctx, clip.x + 4, y, gW, 30, 8, PAL.vermilion);
        else drawRoundedRect(ctx, clip.x + 4, y, gW, 30, 8, '#EDE0C9', '#B99262', 1.2);
        ctx.fillStyle = isHen ? '#FFFDF5' : '#6A4728';
        ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isAdultMode ? '成年母鸡 (马上能下蛋)' : '小母鸡 (15分钟长大)', clip.x + 4 + gW / 2, y + 15);
        this.registerHit(clip.x + 4, y, gW, 30, () => { this.buyGender = 'hen'; if (this.sound) this.sound.playClick(); }, clip);

        if (!isHen) drawGlossyButton(ctx, clip.x + 12 + gW, y, gW, 30, 8, PAL.indigo);
        else drawRoundedRect(ctx, clip.x + 12 + gW, y, gW, 30, 8, '#EDE0C9', '#B99262', 1.2);
        ctx.fillStyle = !isHen ? '#FFFDF5' : '#6A4728';
        ctx.fillText(isAdultMode ? '成年公鸡 (全群幸福+6)' : '小公鸡 (长大幸福+6)', clip.x + 12 + gW + gW / 2, y + 15);
        this.registerHit(clip.x + 12 + gW, y, gW, 30, () => { this.buyGender = 'rooster'; if (this.sound) this.sound.playClick(); }, clip);
        y += 36;
      }

      ctx.fillStyle = '#855E38';
      ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        isEggMode
          ? `仓库鸡蛋：${this.state.data.warehouseEggs.length} 枚 · 买蛋后可在「农产售卖」放进鸡窝孵小鸡`
          : `当前鸡舍容量：${this.state.data.chickens.length} / ${this.state.getCoopCapacity()} 只 · 每分钟自动+5金币`,
        clip.x + 8, y + 6
      );
      y += 20;

      for (const b of Config.BREED_LIST) {
        const cardH = 82;
        drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, cardH, 11, '#FFFBF2', '#D9BC90', 1.3);

        // Portrait medallion
        ctx.fillStyle = '#F5E8CE';
        ctx.beginPath(); ctx.arc(clip.x + 34, y + 41, 23, 0, Math.PI * 2); ctx.fill();
        if (isEggMode) {
          drawEgg(ctx, clip.x + 34, y + 42, 1.35, true, time);
        } else {
          const preview = { breed: b.id, gender: this.buyGender, isChick: false };
          drawChicken(ctx, clip.x + 34, y + 41, preview, 0.90, time, true);
        }

        const bw = 74;
        const bh = 34;
        const bx = clip.x + clip.w - bw - 10;
        const by = y + (cardH - bh) / 2;
        const textX = clip.x + 65;
        const maxDescW = Math.max(80, bx - textX - 8);

        const titleSuffix = isEggMode ? '种蛋' : (isAdultMode ? `成年${isHen ? '母鸡' : '公鸡'}` : `小${isHen ? '母鸡' : '公鸡'}`);
        const price = isEggMode ? b.eggPrice : (isAdultMode ? (b.adultPrice || Math.round(b.price * 1.6)) : b.price);

        ctx.fillStyle = '#4B2D12';
        ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${b.name}（${titleSuffix}）`, textX, y + 19);

        ctx.fillStyle = '#7E5E3E';
        ctx.font = '10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        drawWrappedText(ctx, b.desc, textX, y + 37, maxDescW, 14, 2);
        ctx.fillStyle = '#A66520';
        ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(`鸡蛋售价：${b.eggPrice} 金币`, textX, y + 67);

        const canAfford = this.state.data.coins >= price;
        drawGlossyButton(ctx, bx, by, bw, bh, 9, canAfford ? PAL.amber : PAL.disabled);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${price} 金`, bx + bw / 2, by + bh / 2);

        this.registerHit(bx, by, bw, bh, () => {
          if (isEggMode) this.state.buyEgg(b.id);
          else this.state.buyChicken(b.id, this.buyGender, isAdultMode);
        }, clip);

        y += cardH + 8;
      }

      return y - startY + 12;
    }

    renderShopCoopTab(ctx, clip) {
      const c = this.state.data.coop;
      const dog = this.state.data.dog;
      let y = clip.y + 6 - this.scrollY;
      const startY = y;

      const expandCfg = Config.SHOP_UPGRADES.expand;
      const expandPrice = expandCfg.basePrice + c.expandLevel * 80;

      const items = [
        { id: 'wood_shed', name: Config.SHOP_UPGRADES.wood_shed.name, desc: Config.SHOP_UPGRADES.wood_shed.desc, price: Config.SHOP_UPGRADES.wood_shed.price, owned: c.level >= 1, locked: false },
        { id: 'tile_coop', name: Config.SHOP_UPGRADES.tile_coop.name, desc: Config.SHOP_UPGRADES.tile_coop.desc, price: Config.SHOP_UPGRADES.tile_coop.price, owned: c.level >= 2, locked: c.level < 1 },
        { id: 'ac', name: Config.SHOP_UPGRADES.ac.name, desc: Config.SHOP_UPGRADES.ac.desc, price: Config.SHOP_UPGRADES.ac.price, owned: c.hasAC, locked: c.level < 1 },
        { id: 'expand', name: `${expandCfg.name} (${c.expandLevel}/${expandCfg.maxLevel})`, desc: expandCfg.desc, price: expandPrice, owned: c.expandLevel >= expandCfg.maxLevel, locked: false },
        { id: 'second_floor', name: Config.SHOP_UPGRADES.second_floor.name, desc: Config.SHOP_UPGRADES.second_floor.desc, price: Config.SHOP_UPGRADES.second_floor.price, owned: c.hasSecondFloor, locked: c.level < 2 },
        {
          id: 'dog',
          name: dog.owned ? `捡蛋小狗（${dog.name}）` : Config.SHOP_UPGRADES.dog.name,
          desc: dog.owned ? `已领养，当前捡蛋放入${dog.mode === 'warehouse' ? '仓库' : '鸡窝'}` : Config.SHOP_UPGRADES.dog.desc,
          price: Config.SHOP_UPGRADES.dog.price,
          owned: dog.owned,
          locked: false,
          isDogOwned: dog.owned
        }
      ];

      for (const it of items) {
        const cardH = 80;
        drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, cardH, 11, '#FFFBF2', '#D9BC90', 1.3);
        drawShopItemIcon(ctx, clip.x + 33, y + cardH / 2, it.id);

        const bw = 76;
        const bh = 34;
        const bx = clip.x + clip.w - bw - 10;
        const by = y + (cardH - bh) / 2;
        const textX = clip.x + 63;
        const maxDescW = Math.max(80, bx - textX - 8);

        ctx.fillStyle = '#4B2D12';
        ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.name, textX, y + 22);

        ctx.fillStyle = '#7E5E3E';
        ctx.font = '10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        drawWrappedText(ctx, it.desc, textX, y + 43, maxDescW, 15, 2);

        if (it.isDogOwned) {
          drawGlossyButton(ctx, bx, by, bw, bh, 9, PAL.jade);
          ctx.fillStyle = '#FFFDF5';
          ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(dog.mode === 'warehouse' ? '改放鸡窝' : '改放仓库', bx + bw / 2, by + bh / 2);
          this.registerHit(bx, by, bw, bh, () => this.state.toggleDogMode(), clip);
        } else if (it.owned) {
          drawRoundedRect(ctx, bx, by, bw, bh, 9, '#A7B89C', '#7F9174', 1.2);
          ctx.fillStyle = '#FFF';
          ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('已拥有', bx + bw / 2, by + bh / 2);
        } else {
          const canBuy = !it.locked && this.state.data.coins >= it.price;
          drawGlossyButton(ctx, bx, by, bw, bh, 9, canBuy ? PAL.amber : PAL.disabled);
          ctx.fillStyle = '#FFFDF5';
          ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(it.locked ? '需前置' : `${it.price} 金`, bx + bw / 2, by + bh / 2);
          this.registerHit(bx, by, bw, bh, () => this.state.buyUpgrade(it.id), clip);
        }

        y += cardH + 8;
      }

      return y - startY + 12;
    }

    renderShopFoodTab(ctx, clip) {
      let y = clip.y + 6 - this.scrollY;
      const startY = y;
      const seeds = this.state.data.flowerSeeds || 0;

      // Quick action bar to scatter owned flower seeds on open yard ground!
      if (seeds > 0) {
        drawGlossyButton(ctx, clip.x + 4, y, clip.w - 8, 38, 10, PAL.vermilion);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`去院内空地撒花籽种花（现有 ${seeds} 颗）`, clip.x + clip.w / 2, y + 19);
        this.registerHit(clip.x + 4, y, clip.w - 8, 38, () => {
          this.plantingFlowerMode = true;
          this.closeModal();
          this.state.addToast('点击院内泥地空地即可撒花籽种花！');
        }, clip);
        y += 46;
      }

      for (const f of Config.FOOD_ITEMS) {
        const cardH = 82;
        drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, cardH, 11, '#FFFBF2', '#D9BC90', 1.3);
        drawShopItemIcon(ctx, clip.x + 34, y + cardH / 2, f.id);

        const bw = 76;
        const bh = 36;
        const bx = clip.x + clip.w - bw - 10;
        const by = y + (cardH - bh) / 2;
        const textX = clip.x + 64;
        const maxDescW = Math.max(80, bx - textX - 8);

        ctx.fillStyle = '#4B2D12';
        ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.name, textX, y + 23);

        ctx.fillStyle = '#7E5E3E';
        ctx.font = '10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        drawWrappedText(ctx, f.desc, textX, y + 44, maxDescW, 15, 2);

        const canBuy = this.state.data.coins >= f.price;
        drawGlossyButton(ctx, bx, by, bw, bh, 9, canBuy ? PAL.jade : PAL.disabled);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`买 ${f.price}金`, bx + bw / 2, by + bh / 2);

        this.registerHit(bx, by, bw, bh, () => this.state.buyFood(f.id), clip);
        y += cardH + 10;
      }

      return y - startY + 12;
    }

    renderManageModal(ctx, layout, time) {
      const { modal } = layout;
      const d = this.state.data;
      const cap = this.state.getCoopCapacity();
      this.drawModalFrame(ctx, layout, '农家仓库', `鸡舍 ${d.chickens.length}/${cap}`);

      const clip = {
        x: modal.x + 10,
        y: modal.y + 54,
        w: modal.w - 20,
        h: modal.h - 64
      };

      ctx.save();
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();

      let y = clip.y + 4 - this.scrollY;
      const startY = y;
      const now = this.state.now();

      // =====================================================================
      // 1. 仓库物资与农产（鸡蛋、红柿子、农家蔬菜、花种子 — 同类合并 × N）
      // =====================================================================
      ctx.fillStyle = '#6B421E';
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('仓库物资与农产', clip.x + 8, y + 10);

      const goSellW = 76;
      const goSellX = clip.x + clip.w - goSellW - 6;
      drawGlossyButton(ctx, goSellX, y - 2, goSellW, 24, 7, PAL.amber);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('去商店售卖', goSellX + goSellW / 2, y + 10);
      this.registerHit(goSellX, y - 2, goSellW, 24, () => {
        this.shopTab = 'sell';
        this.openModal('shop');
      }, clip);
      y += 28;

      // Group warehouse eggs by breed
      const eggGroups = [];
      const eggMap = {};
      for (const e of d.warehouseEggs) {
        const bid = e.breed || 'sanhuang';
        if (!eggMap[bid]) {
          const b = Config.BREEDS[bid] || Config.BREEDS.sanhuang;
          eggMap[bid] = { breed: bid, name: `${b.name}蛋`, price: b.eggPrice, count: 0 };
          eggGroups.push(eggMap[bid]);
        }
        eggMap[bid].count++;
      }

      // Render grouped eggs (or 0-egg placeholder)
      if (eggGroups.length === 0) {
        drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 46, 10, '#FFFBF2', '#DEC8A2', 1.2);
        drawMiniEggIcon(ctx, clip.x + 24, y + 23, 0.85);
        ctx.fillStyle = '#7E5E3E';
        ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('鸡蛋 × 0', clip.x + 44, y + 23);
        y += 52;
      } else {
        for (const eg of eggGroups) {
          drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 50, 10, '#FFFBF2', '#DEC8A2', 1.2);
          drawMiniEggIcon(ctx, clip.x + 24, y + 25, 0.90);
          ctx.fillStyle = '#4B2D12';
          ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`${eg.name} × ${eg.count}`, clip.x + 44, y + 18);
          ctx.fillStyle = '#8F6A44';
          ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText(`单价 ${eg.price} 金币 · 可售 ${eg.price * eg.count} 金`, clip.x + 44, y + 36);

          const incW = 78;
          const incX = clip.x + clip.w - incW - 10;
          drawGlossyButton(ctx, incX, y + 11, incW, 28, 8, PAL.jade);
          ctx.fillStyle = '#FFFDF5';
          ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('放1蛋孵鸡', incX + incW / 2, y + 25);
          this.registerHit(incX, y + 11, incW, 28, () => this.state.moveWarehouseEggToCoop(), clip);
          y += 56;
        }
      }

      // Persimmons row (红柿子 × N)
      const perCnt = d.persimmons || 0;
      drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 50, 10, '#FFFBF2', '#DEC8A2', 1.2);
      ctx.save();
      ctx.translate(clip.x + 24, y + 25);
      ctx.fillStyle = '#EA5C1F';
      ctx.beginPath(); ctx.ellipse(0, 1, 10, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3B6A26';
      ctx.beginPath(); ctx.ellipse(0, -7, 4.8, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#4B2D12';
      ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`红柿子 × ${perCnt}`, clip.x + 44, y + 18);
      ctx.fillStyle = '#8F6A44';
      ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`单价 ${Config.HARVEST.PERSIMMON_PRICE} 金/个 · 可售 ${perCnt * Config.HARVEST.PERSIMMON_PRICE} 金`, clip.x + 44, y + 36);
      if (perCnt > 0) {
        const sbW = 72;
        const sbX = clip.x + clip.w - sbW - 10;
        drawGlossyButton(ctx, sbX, y + 11, sbW, 28, 8, PAL.vermilion);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('全部卖出', sbX + sbW / 2, y + 25);
        this.registerHit(sbX, y + 11, sbW, 28, () => this.state.sellPersimmons(perCnt), clip);
      }
      y += 56;

      // Veggies row (农家蔬菜 × N)
      const vegCnt = d.veggies || 0;
      drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 50, 10, '#FFFBF2', '#DEC8A2', 1.2);
      ctx.save();
      ctx.translate(clip.x + 24, y + 25);
      ctx.fillStyle = '#5BA236';
      ctx.beginPath(); ctx.ellipse(-3.5, 1, 6, 9, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#78C247';
      ctx.beginPath(); ctx.ellipse(3.5, 1, 6, 9, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#4B2D12';
      ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`农家蔬菜 × ${vegCnt}`, clip.x + 44, y + 18);
      ctx.fillStyle = '#8F6A44';
      ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`单价 ${Config.HARVEST.VEGGIE_PRICE} 金/份 · 可售 ${vegCnt * Config.HARVEST.VEGGIE_PRICE} 金`, clip.x + 44, y + 36);
      if (vegCnt > 0) {
        const sbW = 72;
        const sbX = clip.x + clip.w - sbW - 10;
        drawGlossyButton(ctx, sbX, y + 11, sbW, 28, 8, PAL.jade);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('全部卖出', sbX + sbW / 2, y + 25);
        this.registerHit(sbX, y + 11, sbW, 28, () => this.state.sellVeggies(vegCnt), clip);
      }
      y += 56;

      // Flower seeds row (花种子 × N)
      const seedCnt = d.flowerSeeds || 0;
      drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 50, 10, '#FFFBF2', '#DEC8A2', 1.2);
      drawShopItemIcon(ctx, clip.x + 24, y + 25, 'flower_seed');
      ctx.fillStyle = '#4B2D12';
      ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`花种子 × ${seedCnt}`, clip.x + 44, y + 18);
      ctx.fillStyle = '#8F6A44';
      ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(seedCnt > 0 ? '可在院内泥地空地撒花籽种野花' : '可在商店「食物花籽」购买', clip.x + 44, y + 36);
      if (seedCnt > 0) {
        const sbW = 72;
        const sbX = clip.x + clip.w - sbW - 10;
        drawGlossyButton(ctx, sbX, y + 11, sbW, 28, 8, PAL.vermilion);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('去撒花籽', sbX + sbW / 2, y + 25);
        this.registerHit(sbX, y + 11, sbW, 28, () => {
          this.plantingFlowerMode = true;
          this.closeModal();
          this.state.addToast('点击院内泥地空地即可撒花籽种花！');
        }, clip);
      }
      y += 62;

      // =====================================================================
      // 2. 鸡窝孵蛋（同类合并 × N + 手动派母鸡孵蛋 / 打断孵蛋）
      // =====================================================================
      if (d.coopEggs.length > 0) {
        const isBrooding = !!d.broodingHenId;
        ctx.fillStyle = '#6B421E';
        ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`鸡窝孵蛋（20分钟出壳 · ${isBrooding ? '母鸡孵化中' : '未派母鸡'}）`, clip.x + 8, y + 10);

        const bBtnW = 92;
        const bBtnX = clip.x + clip.w - bBtnW - 6;
        drawGlossyButton(ctx, bBtnX, y - 3, bBtnW, 26, 8, isBrooding ? PAL.amber : PAL.jade);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isBrooding ? '打断孵蛋' : '派母鸡孵蛋', bBtnX + bBtnW / 2, y + 10);
        this.registerHit(bBtnX, y - 3, bBtnW, 26, () => {
          if (isBrooding) this.state.stopBrooding();
          else this.state.assignBroodingHen();
        }, clip);
        y += 28;

        // Group coop eggs by breed
        const coopGroups = [];
        const coopMap = {};
        for (const egg of d.coopEggs) {
          const bid = egg.breed || 'sanhuang';
          const rem = Math.max(0, egg.hatchAt - now);
          if (!coopMap[bid]) {
            const b = Config.BREEDS[bid] || Config.BREEDS.sanhuang;
            coopMap[bid] = { name: `${b.name}蛋`, count: 0, minRem: rem };
            coopGroups.push(coopMap[bid]);
          }
          coopMap[bid].count++;
          if (rem < coopMap[bid].minRem) coopMap[bid].minRem = rem;
        }
        for (const cg of coopGroups) {
          const pct = Math.max(0, Math.min(1, 1 - cg.minRem / Config.RULES.HATCH_DURATION_MS));
          drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 44, 9, '#FFFDF7', '#DEC8A2', 1.2);
          drawMiniEggIcon(ctx, clip.x + 20, y + 16, 0.72);
          ctx.fillStyle = '#5B391A';
          ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`${cg.name} × ${cg.count}`, clip.x + 34, y + 16);

          ctx.fillStyle = '#9E5824';
          ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(
            !isBrooding ? '暂停中（需派母鸡）' : (cg.minRem <= 0 ? '待鸡舍空位破壳' : `最快剩 ${formatDuration(cg.minRem)}`),
            clip.x + clip.w - 14, y + 16
          );

          const barX = clip.x + 14;
          const barW = clip.w - 28;
          drawRoundedRect(ctx, barX, y + 30, barW, 7, 3.5, '#E9DEC8');
          drawRoundedRect(ctx, barX, y + 30, Math.max(6, barW * pct), 7, 3.5, isBrooding ? '#E28C32' : '#B8A890');
          y += 50;
        }
        y += 6;
      }

      // =====================================================================
      // 3. 我的鸡群（同类合并显示，例如「三黄鸡（母鸡） × 3」）
      // =====================================================================
      ctx.fillStyle = '#6B421E';
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`我的鸡群（共 ${d.chickens.length}/${cap} 只）`, clip.x + 8, y + 8);
      y += 22;

      const chkGroups = [];
      const chkMap = {};
      for (const c of d.chickens) {
        const key = `${c.breed}_${c.gender}_${c.isChick ? '1' : '0'}`;
        if (!chkMap[key]) {
          chkMap[key] = { sample: c, count: 0, totalHappy: 0, broodingCount: 0, minNextEgg: Infinity };
          chkGroups.push(chkMap[key]);
        }
        const grp = chkMap[key];
        grp.count++;
        grp.totalHappy += (c.happiness || 50);
        if (c.action === 'brood' || d.broodingHenId === c.id) grp.broodingCount++;
        if (!c.isChick && c.gender === 'hen') {
          const rem = Math.max(0, (c.nextEggAt || now) - now);
          if (rem < grp.minNextEgg) grp.minNextEgg = rem;
        }
      }

      for (const grp of chkGroups) {
        const c = grp.sample;
        const b = Config.BREEDS[c.breed] || Config.BREEDS.sanhuang;
        const avgHappy = Math.round(grp.totalHappy / grp.count);
        const genderTag = c.gender === 'rooster' ? '公鸡' : '母鸡';
        const stageTag = c.isChick ? '小' : '';
        const cardH = 74;

        drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, cardH, 11, '#FFFDF7', '#DEC8A2', 1.3);
        ctx.fillStyle = '#F5E8CE';
        ctx.beginPath(); ctx.arc(clip.x + 34, y + 37, 22, 0, Math.PI * 2); ctx.fill();
        drawChicken(ctx, clip.x + 34, y + 37, c, 0.88, time, true);

        ctx.fillStyle = '#4B2D12';
        ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${b.name}（${stageTag}${genderTag}） × ${grp.count}`, clip.x + 64, y + 19);

        const hBarX = clip.x + 64;
        const hBarY = y + 38;
        const hBarW = Math.min(130, clip.w - 140);
        ctx.fillStyle = '#6D4C2B';
        ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(`平均幸福 ${avgHappy}`, hBarX, hBarY);
        const bStart = hBarX + 66;
        drawRoundedRect(ctx, bStart, hBarY - 4, hBarW, 8, 4, '#E8DEC8');
        const hColor = avgHappy >= 75 ? '#55B85B' : (avgHappy >= 45 ? '#E6A832' : '#DF5B4C');
        drawRoundedRect(ctx, bStart, hBarY - 4, Math.max(6, hBarW * (avgHappy / 100)), 8, 4, hColor);

        let statusStr = '';
        if (c.isChick) {
          statusStr = `成长中（15分钟长成大鸡）`;
        } else if (c.gender === 'rooster') {
          statusStr = '威风巡院 · 提升全群幸福指数';
        } else if (grp.broodingCount > 0) {
          statusStr = `有 ${grp.broodingCount} 只正在鸡窝孵蛋中`;
        } else {
          statusStr = `最快预计下蛋：${formatDuration(grp.minNextEgg === Infinity ? 0 : grp.minNextEgg)}`;
        }
        ctx.fillStyle = '#8A633C';
        ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(statusStr, clip.x + 64, y + 57);

        y += cardH + 8;
      }

      // 4. 捡蛋小狗（若已领养）
      if (d.dog.owned) {
        y += 4;
        drawRoundedRect(ctx, clip.x + 4, y, clip.w - 8, 56, 10, '#FFF5E0', '#D4A564', 1.4);
        ctx.fillStyle = '#5B3414';
        ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`捡蛋小狗 × 1`, clip.x + 14, y + 20);
        ctx.fillStyle = '#855C34';
        ctx.font = '11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(`自动捡蛋放入：${d.dog.mode === 'warehouse' ? '仓库' : '鸡窝孵化'}`, clip.x + 14, y + 40);

        const mBtnX = clip.x + clip.w - 78;
        drawGlossyButton(ctx, mBtnX, y + 14, 68, 28, 8, PAL.jade);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.dog.mode === 'warehouse' ? '改放鸡窝' : '改放仓库', mBtnX + 34, y + 28);
        this.registerHit(mBtnX, y + 14, 68, 28, () => this.state.toggleDogMode(), clip);
        y += 66;
      }

      ctx.restore();
      const contentH = y - startY + 12;
      this.maxScrollY = Math.max(0, contentH - clip.h);
      this.drawScrollbar(ctx, clip, contentH);
    }

    renderSettingsModal(ctx, layout) {
      const { modal } = layout;
      this.drawModalFrame(ctx, layout, '设置与体验工具', this.state.data.playerName);

      const x = modal.x + 16;
      const w = modal.w - 32;
      let y = modal.y + 62;

      drawRoundedRect(ctx, x, y, w, 46, 11, '#FFFBF2', '#D9BC90', 1.3);
      ctx.fillStyle = '#4B2D12';
      ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('游戏音效（鸡叫 / 拍翅 / 金币）', x + 14, y + 23);
      const sBtnX = x + w - 76;
      drawGlossyButton(ctx, sBtnX, y + 9, 64, 28, 8, this.sound.muted ? PAL.disabled : PAL.jade);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.sound.muted ? '已静音' : '已开启', sBtnX + 32, y + 23);
      this.registerHit(sBtnX, y + 9, 64, 28, () => {
        this.sound.muted = !this.sound.muted;
      });
      y += 58;

      ctx.fillStyle = '#6E451F';
      ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('体验加速（快速测试 2小时首蛋 / 1-7天下蛋 / 30天孵小鸡）', x + 4, y + 8);
      y += 24;

      const jumps = [
        { label: '+1小时', ms: Config.HOUR_MS },
        { label: '+2小时', ms: 2 * Config.HOUR_MS },
        { label: '+3天', ms: 3 * Config.DAY_MS },
        { label: '+15天', ms: 15 * Config.DAY_MS },
        { label: '+30天', ms: 30 * Config.DAY_MS }
      ];
      const jbW = (w - 24) / 5;
      for (let i = 0; i < jumps.length; i++) {
        const jx = x + i * (jbW + 6);
        drawGlossyButton(ctx, jx, y, jbW, 38, 9, PAL.amber);
        ctx.fillStyle = '#FFFDF5';
        ctx.font = 'bold 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(jumps[i].label, jx + jbW / 2, y + 19);
        this.registerHit(jx, y, jbW, 38, () => {
          this.state.fastForward(jumps[i].ms);
          this.state.addToast(`时间已快进 ${jumps[i].label}`);
        });
      }
      y += 54;

      const halfW = (w - 10) / 2;
      drawGlossyButton(ctx, x, y, halfW, 42, 10, PAL.indigo);
      ctx.fillStyle = '#FFFDF5';
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('切换小院天气', x + halfW / 2, y + 21);
      this.registerHit(x, y, halfW, 42, () => {
        const order = ['sunny', 'breeze', 'rain'];
        const next = order[(order.indexOf(this.state.data.weather) + 1) % order.length];
        this.state.data.weather = next;
        this.state.recalcAllHappiness();
        this.state.save(true);
      });

      drawGlossyButton(ctx, x + halfW + 10, y, halfW, 42, 10, PAL.vermilion);
      ctx.fillStyle = '#FFFDF5';
      ctx.fillText('重置小院存档', x + halfW + 10 + halfW / 2, y + 21);
      this.registerHit(x + halfW + 10, y, halfW, 42, () => {
        this.state.resetSave();
        this.draftPlayerName = '';
        this.closeModal();
      });
    }

    drawScrollbar(ctx, clip, contentHeight) {
      if (contentHeight <= clip.h) return;
      const trackH = clip.h - 8;
      const thumbH = Math.max(26, trackH * (clip.h / contentHeight));
      const ratio = this.maxScrollY > 0 ? this.scrollY / this.maxScrollY : 0;
      const thumbY = clip.y + 4 + ratio * (trackH - thumbH);
      drawRoundedRect(ctx, clip.x + clip.w - 4, thumbY, 4, thumbH, 2, 'rgba(130, 88, 48, 0.48)');
    }

    renderToasts(ctx, layout) {
      const list = this.state.toasts;
      if (!list.length) return;
      let y = layout.topPad + 48;
      for (const t of list) {
        const alpha = Math.min(1, t.timer / 0.5);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = Math.min(layout.width - 36, ctx.measureText(t.text).width + 28);
        drawRoundedRect(ctx, (layout.width - tw) / 2, y, tw, 31, 15.5, 'rgba(54, 32, 14, 0.90)', '#EBC375', 1.3);
        ctx.fillStyle = '#FFF8E6';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.text, layout.width / 2, y + 16);
        ctx.restore();
        y += 37;
      }
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = UIManager;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.ui = UIManager;
  }
})(typeof window !== 'undefined' ? window : globalThis);
