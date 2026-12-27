(function (globalScope) {
  'use strict';

  const Config = typeof require === 'function' ? require('./config') : globalScope.__G.config;

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now().toString(36);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  class GameState {
    constructor(sound) {
      this.sound = sound || null;
      this.data = null;
      this.toasts = [];
      this.particles = [];
      this.floatingTexts = [];
      this.dirtySave = false;
      this.lastSaveAt = 0;
      this.loadOrInit();
    }

    now() {
      return Date.now() + (this.data ? (this.data.timeOffsetMs || 0) : 0);
    }

    pickRandomWeather(excludeCurrent) {
      const pool = ['sunny', 'breeze', 'rain', 'snow'];
      const weights = { sunny: 0.38, breeze: 0.28, rain: 0.17, snow: 0.17 };
      const candidates = excludeCurrent ? pool.filter(w => w !== excludeCurrent) : pool;
      let total = 0;
      for (const w of candidates) total += weights[w];
      let r = Math.random() * total;
      for (const w of candidates) {
        r -= weights[w];
        if (r <= 0) return w;
      }
      return candidates[0];
    }

    nextWeatherDurationMs() {
      return Math.round(randRange(Config.RULES.WEATHER_CYCLE_MIN_MS, Config.RULES.WEATHER_CYCLE_MAX_MS));
    }

    createDefaultData() {
      const t = Date.now();
      return {
        version: 1,
        playerName: '',
        enteredGame: false,
        enteredAt: 0,
        timeOffsetMs: 0,
        lastTickAt: t,
        coins: Config.RULES.INITIAL_COINS,
        nextCoinAt: t + Config.RULES.PASSIVE_COIN_INTERVAL_MS,
        weather: this.pickRandomWeather(null), // 'sunny' | 'breeze' | 'rain'
        weatherChangeAt: t + this.nextWeatherDurationMs(),
        persimmons: 0,
        ripePersimmons: 6,
        nextPersimmonAt: t + Config.HARVEST.PERSIMMON_REGROW_MS,
        veggies: 0,
        ripeVeggies: 5,
        nextVeggieAt: t + Config.HARVEST.VEGGIE_REGROW_MS,
        flowerSeeds: 0,
        flowers: [], // { id, x, z, colorIdx, scale }
        broodingHenId: null, // Only broods when player explicitly assigns a hen!
        eggDefaultAction: null, // null | 'warehouse' | 'coop' (single-tap default; double-tap still opens modal)
        coop: {
          level: 0,        // 0: 草窝, 1: 木板鸡棚, 2: 青瓦房顶鸡舍
          hasAC: false,
          expandLevel: 0,  // 0..3
          hasSecondFloor: false
        },
        dog: {
          owned: true,
          name: '大黄',
          mode: 'warehouse', // 'warehouse' | 'coop'
          task: null,        // null | 'fetch_eggs' (only fetches eggs when player assigns task!)
          nx: 0.42,
          ny: 0.64,
          targetNx: 0.56,
          targetNy: 0.58,
          dir: 1,
          state: 'walk',     // 'walk'|'rest'|'yawn'|'stretch'|'shake'|'wag'|'eat'|'chase_chicken'|'chase_cat'|'fetch'|'deliver'
          stateTimer: 0,
          chaseTargetId: null,
          carryingEgg: null,
          barkTimer: 0,
          bubble: '',
          bubbleTimer: 0
        },
        cat: {
          name: '小猫',
          zone: 'yard',       // 'yard' | 'wall' | 'tree' | 'outside'
          action: 'walk',     // 'walk' | 'rest' | 'jump' | 'meow'
          x: 2.3,
          y: 0,
          z: 4.6,
          yaw: 0.4,
          targetX: -1.8,
          targetY: 0,
          targetZ: 6.4,
          waypoints: [],
          walkPhase: 0,
          stateTimer: 4.5,
          outsideReturnTimer: 0,
          jumpStart: null,
          jumpEnd: null,
          jumpProgress: 0,
          jumpDuration: 0.85,
          jumpArcH: 0.9,
          afterJumpZone: null,
          afterJumpAction: null,
          bubble: '喵~ 我来巡视小院啦',
          bubbleTimer: 2.6
        },
        chickens: [],
        yardEggs: [],       // { id, breed, nx, ny, laidAt }
        coopEggs: [],       // { id, breed, laidAt, hatchAt }
        warehouseEggs: [],  // { id, breed, collectedAt }
        poops: [],          // { id, nx, ny, createdAt }
        grassPatches: [],   // { id, nx, ny, bites, maxBites, plantedAt }
        bugs: [],           // { id, type: 'worm'|'grasshopper', nx, ny, vx, vy, hopPhase }
        stats: {
          totalEggsLaid: 0,
          totalEggsSold: 0,
          totalHatched: 0,
          totalInteractions: 0
        }
      };
    }

    loadOrInit() {
      let saved = null;
      try {
        if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
          const raw = wx.getStorageSync(Config.RULES.SAVE_KEY);
          if (raw) saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
        }
      } catch (e) {
        saved = null;
      }

      if (saved && saved.version === 1) {
        this.data = Object.assign(this.createDefaultData(), saved);
        this.data.coop = Object.assign(this.createDefaultData().coop, saved.coop || {});
        this.data.dog = Object.assign(this.createDefaultData().dog, saved.dog || {});
        // Always ensure courtyard dog is present in the yard per user request!
        this.data.dog.owned = true;
        if (this.data.dog.task === undefined) this.data.dog.task = null;
        if (typeof this.data.dog.stateTimer !== 'number') this.data.dog.stateTimer = 0;
        this.data.cat = Object.assign(this.createDefaultData().cat, saved.cat || {});
        if (!Array.isArray(this.data.cat.waypoints)) this.data.cat.waypoints = [];
        this.data.stats = Object.assign(this.createDefaultData().stats, saved.stats || {});
        if (!Array.isArray(this.data.flowers)) this.data.flowers = [];
        if (this.data.broodingHenId === undefined) this.data.broodingHenId = null;
        if (this.data.eggDefaultAction === undefined) this.data.eggDefaultAction = null;
        const t = this.now();
        // Upgrade legacy saves cleanly: ensure starter coins >= 50 on fresh saves, fast weather & fast egg timers
        if (this.data.coins < Config.RULES.INITIAL_COINS && this.data.stats.totalEggsSold === 0 && this.data.chickens.length <= 1) {
          this.data.coins = Config.RULES.INITIAL_COINS;
        }
        if (!this.data.nextCoinAt || this.data.nextCoinAt > t + Config.RULES.PASSIVE_COIN_INTERVAL_MS * 2) {
          this.data.nextCoinAt = t + Config.RULES.PASSIVE_COIN_INTERVAL_MS;
        }
        if (!this.data.weatherChangeAt || this.data.weatherChangeAt > t + Config.RULES.WEATHER_CYCLE_MAX_MS * 1.5) {
          this.data.weather = this.pickRandomWeather(null);
          this.data.weatherChangeAt = t + this.nextWeatherDurationMs();
        }
        if (!this.data.nextPersimmonAt) this.data.nextPersimmonAt = t + Config.HARVEST.PERSIMMON_REGROW_MS;
        if (!this.data.nextVeggieAt) this.data.nextVeggieAt = t + Config.HARVEST.VEGGIE_REGROW_MS;
        // Ensure transient runtime fields on chickens exist & clamp old slow egg timers
        for (const c of this.data.chickens) {
          this.ensureChickenRuntimeFields(c);
          if (!c.isChick && c.gender === 'hen' && c.nextEggAt > t + Config.RULES.EGG_INTERVAL_MAX_MS * 1.5) {
            c.nextEggAt = t + randRange(Config.RULES.FIRST_EGG_MIN_MS, Config.RULES.FIRST_EGG_MAX_MS);
          }
        }
        // Catch up offline simulation
        if (this.data.enteredGame) {
          this.simulateOfflineProgress();
        }
      } else {
        this.data = this.createDefaultData();
      }
    }

    save(force) {
      const realNow = Date.now();
      if (!force && realNow - this.lastSaveAt < 1200) {
        this.dirtySave = true;
        return;
      }
      this.lastSaveAt = realNow;
      this.dirtySave = false;
      try {
        if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
          wx.setStorageSync(Config.RULES.SAVE_KEY, JSON.stringify(this.data));
        }
      } catch (e) {}
    }

    resetSave() {
      try {
        if (typeof wx !== 'undefined' && typeof wx.removeStorageSync === 'function') {
          wx.removeStorageSync(Config.RULES.SAVE_KEY);
        }
      } catch (e) {}
      this.data = this.createDefaultData();
      this.particles = [];
      this.floatingTexts = [];
      this.save(true);
    }

    ensureChickenRuntimeFields(c) {
      if (typeof c.nx !== 'number') c.nx = randRange(0.28, 0.78);
      if (typeof c.ny !== 'number') c.ny = randRange(0.32, 0.80);
      if (typeof c.targetNx !== 'number') c.targetNx = c.nx;
      if (typeof c.targetNy !== 'number') c.targetNy = c.ny;
      if (typeof c.dir !== 'number') c.dir = Math.random() > 0.5 ? 1 : -1;
      if (typeof c.walkPhase !== 'number') c.walkPhase = Math.random() * 6.28;
      if (typeof c.action !== 'number' && typeof c.action !== 'string') c.action = 'idle';
      c.action = c.action || 'idle'; // 'idle'|'walk'|'cluck'|'flap'|'poop'|'peck'|'brood'
      c.actionTimer = c.actionTimer || 0;
      c.aiTimer = c.aiTimer || randRange(1.2, 3.5);
      c.bubble = c.bubble || '';
      c.bubbleTimer = c.bubbleTimer || 0;
      c.lastInteractionIndex = c.lastInteractionIndex || 0;
      c.poopCooldown = c.poopCooldown || 0;
      if (typeof c.foodMood !== 'number') c.foodMood = 16;
      if (typeof c.companionMood !== 'number') c.companionMood = 14;
      if (typeof c.happiness !== 'number') c.happiness = 55;
    }

    createChicken(breedId, gender, isChick, isStarter) {
      const breed = Config.BREEDS[breedId] || Config.BREEDS.sanhuang;
      const t = this.now();
      const firstEggDelay = isStarter
        ? randRange(Config.RULES.FIRST_EGG_MIN_MS, Config.RULES.FIRST_EGG_MAX_MS)
        : this.computeEggIntervalMs(55, breedId);

      const chicken = {
        id: uid('chk'),
        breed: breed.id,
        name: breed.name, // Default name is breed name, e.g. 三黄鸡
        gender: gender || 'hen', // 'hen' | 'rooster'
        isChick: !!isChick,
        bornAt: t,
        growUpAt: isChick ? t + Config.RULES.CHICK_GROW_DURATION_MS : 0,
        foodMood: isStarter ? 18 : 16,
        companionMood: isStarter ? 16 : 14,
        happiness: 54,
        hasLaidFirstEgg: !isStarter,
        nextEggAt: (!isChick && (gender || 'hen') === 'hen') ? (t + firstEggDelay) : 0,
        lastLayIntervalMs: firstEggDelay,
        nx: isStarter ? 0.52 : randRange(0.24, 0.78),
        ny: isStarter ? 0.58 : randRange(0.32, 0.80),
        targetNx: 0.52,
        targetNy: 0.58,
        dir: 1,
        walkPhase: Math.random() * 6.28,
        action: 'idle',
        actionTimer: 0,
        aiTimer: randRange(1.0, 2.5),
        bubble: '',
        bubbleTimer: 0,
        lastInteractionIndex: 0,
        poopCooldown: 0
      };
      this.ensureChickenRuntimeFields(chicken);
      return chicken;
    }

    enterGame(playerName) {
      const trimmed = (playerName || '').trim().slice(0, 12);
      if (!trimmed) return false;
      const t = this.now();
      this.data.playerName = trimmed;
      this.data.enteredGame = true;
      this.data.enteredAt = t;
      this.data.lastTickAt = t;

      if (this.data.chickens.length === 0) {
        // Initial starter hen: 三黄鸡, lays first egg within 2 hours
        const starter = this.createChicken('sanhuang', 'hen', false, true);
        this.data.chickens.push(starter);
      }
      this.recalcAllHappiness();
      this.save(true);
      this.addToast(`欢迎来到「${trimmed}的小院」！点击三黄鸡互动，长按可改名`);
      return true;
    }

    getCoopCapacity() {
      const c = this.data.coop;
      const base = Config.COOP_LEVELS[c.level].baseCapacity;
      const expand = (c.expandLevel || 0) * Config.SHOP_UPGRADES.expand.capBonus;
      const floor = c.hasSecondFloor ? Config.SHOP_UPGRADES.second_floor.capBonus : 0;
      return base + expand + floor;
    }

    getHousingBonus() {
      const c = this.data.coop;
      let bonus = Config.COOP_LEVELS[c.level].happinessBonus;
      if (c.hasAC) bonus += 20;
      if (c.hasSecondFloor) bonus += 10;
      return bonus;
    }

    computeEggIntervalMs(happiness, breedId) {
      // Relaxed pastoral egg laying: 4..8 minutes, faster when happiness is high
      const h = clamp(happiness / 100, 0, 1);
      const minMs = Config.RULES.EGG_INTERVAL_MIN_MS + (1 - h) * 90000;
      const maxMs = Config.RULES.EGG_INTERVAL_MAX_MS - h * 120000;
      let ms = randRange(Math.min(minMs, maxMs), Math.max(minMs, maxMs));
      if (breedId === 'xianju') {
        ms *= 0.85; // 仙居鸡产蛋更勤快
      }
      return Math.round(clamp(ms, 3 * 60 * 1000, 9 * 60 * 1000));
    }

    recalcAllHappiness() {
      const coopCfg = Config.COOP_LEVELS[this.data.coop.level];
      const housingBonus = this.getHousingBonus();
      const cap = this.getCoopCapacity();
      const count = this.data.chickens.length;
      const crowdPenalty = count > cap ? (count - cap) * 10 : 0;
      const dirtyPenalty = Math.min(20, this.data.poops.length * 3);
      const rainPenalty = (this.data.weather === 'rain' && !coopCfg.rainProof) ? 14 : 0;
      const hasRooster = this.data.chickens.some(c => !c.isChick && c.gender === 'rooster');
      const roosterBonus = hasRooster ? 6 : 0;

      for (const c of this.data.chickens) {
        const raw = 20 + c.foodMood + c.companionMood + housingBonus * 0.65 + roosterBonus - crowdPenalty - dirtyPenalty - rainPenalty;
        const oldH = c.happiness;
        c.happiness = Math.round(clamp(raw, 5, 100));

        // If happiness significantly increased on an adult hen waiting for a subsequent egg, proportionally speed up remaining wait
        if (c.hasLaidFirstEgg && !c.isChick && c.gender === 'hen' && c.nextEggAt > this.now() && c.happiness > oldH + 3) {
          const remaining = c.nextEggAt - this.now();
          const speedup = 1 - Math.min(0.25, (c.happiness - oldH) * 0.008);
          c.nextEggAt = this.now() + Math.max(5 * 60 * 1000, remaining * speedup);
        }
      }
    }

    addToast(text) {
      this.toasts.push({ text, timer: 3.2, maxTimer: 3.2 });
      if (this.toasts.length > 3) this.toasts.shift();
    }

    addFloatingText(nx, ny, text, color) {
      this.floatingTexts.push({
        nx,
        ny,
        text,
        color: color || '#FFF8E1',
        timer: 1.4,
        maxTimer: 1.4
      });
    }

    spawnParticles(nx, ny, kind, count) {
      for (let i = 0; i < (count || 6); i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = randRange(0.03, 0.14);
        this.particles.push({
          nx,
          ny,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.08,
          kind: kind || 'feather', // 'feather'|'heart'|'sparkle'|'crumb'|'poop'
          size: randRange(3, 6),
          rot: Math.random() * 6.28,
          vrot: randRange(-5, 5),
          timer: randRange(0.55, 1.05),
          maxTimer: 1.05
        });
      }
    }

    // Core timed simulation (handles both live tick and offline / fast-forward catchup)
    simulateTimedEvents(elapsedMs) {
      const t = this.now();
      const elapsedDays = elapsedMs / Config.DAY_MS;

      // Gentle mood decay over days
      if (elapsedDays > 0) {
        for (const c of this.data.chickens) {
          c.foodMood = clamp(c.foodMood - elapsedDays * 5.5, 0, 35);
          c.companionMood = clamp(c.companionMood - elapsedDays * 4.5, 0, 30);
        }
      }

      // Random Weather Cycle (every 45~90s)
      if (t >= this.data.weatherChangeAt) {
        const nextW = this.pickRandomWeather(this.data.weather);
        this.data.weather = nextW;
        this.data.weatherChangeAt = t + this.nextWeatherDurationMs();
        this.dirtySave = true;
      }

      // Periodic Passive Coin Income (+5 coins every 60s, capped offline)
      if (!this.data.nextCoinAt) this.data.nextCoinAt = t + Config.RULES.PASSIVE_COIN_INTERVAL_MS;
      if (t >= this.data.nextCoinAt) {
        const intervals = Math.min(
          Config.RULES.PASSIVE_COIN_MAX_OFFLINE,
          Math.floor((t - this.data.nextCoinAt) / Config.RULES.PASSIVE_COIN_INTERVAL_MS) + 1
        );
        const earned = intervals * Config.RULES.PASSIVE_COIN_AMOUNT;
        this.data.coins += earned;
        this.data.nextCoinAt = t + Config.RULES.PASSIVE_COIN_INTERVAL_MS;
        if (elapsedMs < 5000 && this.data.enteredGame) {
          if (this.sound) this.sound.playCoin();
          this.addToast(`农家小院定时收益 +${earned} 金币！`);
        }
        this.dirtySave = true;
      }

      // Regrow ripe persimmons & garden veggies
      if (!this.data.nextPersimmonAt) this.data.nextPersimmonAt = t + Config.HARVEST.PERSIMMON_REGROW_MS;
      if (t >= this.data.nextPersimmonAt) {
        const grown = Math.floor((t - this.data.nextPersimmonAt) / Config.HARVEST.PERSIMMON_REGROW_MS) + 1;
        this.data.ripePersimmons = Math.min(Config.HARVEST.PERSIMMON_MAX_RIPE, (this.data.ripePersimmons || 0) + grown);
        this.data.nextPersimmonAt = t + Config.HARVEST.PERSIMMON_REGROW_MS;
      }
      if (!this.data.nextVeggieAt) this.data.nextVeggieAt = t + Config.HARVEST.VEGGIE_REGROW_MS;
      if (t >= this.data.nextVeggieAt) {
        const grown = Math.floor((t - this.data.nextVeggieAt) / Config.HARVEST.VEGGIE_REGROW_MS) + 1;
        this.data.ripeVeggies = Math.min(Config.HARVEST.VEGGIE_MAX_RIPE, (this.data.ripeVeggies || 0) + grown);
        this.data.nextVeggieAt = t + Config.HARVEST.VEGGIE_REGROW_MS;
      }

      this.recalcAllHappiness();

      // 1. Chick growth
      for (const c of this.data.chickens) {
        if (c.isChick && c.growUpAt > 0 && t >= c.growUpAt) {
          c.isChick = false;
          c.growUpAt = 0;
          if (c.gender === 'hen') {
            c.nextEggAt = t + this.computeEggIntervalMs(c.happiness, c.breed);
          }
          this.addToast(`「${c.name}」长大成${c.gender === 'hen' ? '母鸡' : '公鸡'}啦！`);
          this.spawnParticles(c.nx, c.ny, 'sparkle', 10);
          this.dirtySave = true;
        }
      }

      // 2. Egg laying (may loop if offline for many days, capped at 12 eggs per chicken per catchup)
      for (const c of this.data.chickens) {
        if (c.isChick || c.gender !== 'hen') continue;
        if (!c.nextEggAt || c.nextEggAt <= 0) {
          c.nextEggAt = t + this.computeEggIntervalMs(c.happiness, c.breed);
          continue;
        }
        let safety = 0;
        while (t >= c.nextEggAt && safety < 12) {
          safety++;
          const layTime = c.nextEggAt;
          this.layEggFromHen(c, layTime);
          c.hasLaidFirstEgg = true;
          const interval = this.computeEggIntervalMs(c.happiness, c.breed);
          c.lastLayIntervalMs = interval;
          c.nextEggAt = layTime + interval;
          this.dirtySave = true;
        }
        if (safety >= 12 && t >= c.nextEggAt) {
          c.nextEggAt = t + this.computeEggIntervalMs(c.happiness, c.breed);
        }
      }

      // 3. Coop egg hatching (only advances while a hen is manually assigned to brood!)
      const cap = this.getCoopCapacity();
      const hasBrooder = !!(this.data.broodingHenId && this.data.chickens.some(c => c.id === this.data.broodingHenId && !c.isChick && c.gender === 'hen'));
      if (!hasBrooder) {
        this.data.broodingHenId = null;
        if (elapsedMs > 0 && this.data.coopEggs.length > 0) {
          for (const egg of this.data.coopEggs) {
            egg.hatchAt += elapsedMs;
          }
        }
      } else {
        for (let i = this.data.coopEggs.length - 1; i >= 0; i--) {
          const egg = this.data.coopEggs[i];
          if (t >= egg.hatchAt) {
            if (this.data.chickens.length < cap) {
              this.data.coopEggs.splice(i, 1);
              const gender = Math.random() < 0.72 ? 'hen' : 'rooster';
              const chick = this.createChicken(egg.breed || 'sanhuang', gender, true, false);
              chick.nx = randRange(0.20, 0.34);
              chick.ny = randRange(0.28, 0.44);
              this.data.chickens.push(chick);
              this.data.stats.totalHatched++;
              if (this.sound) this.sound.playHatch();
              this.addToast(`喜报！鸡窝里孵出了一只「${chick.name}」小${gender === 'hen' ? '母鸡' : '公鸡'}！`);
              this.spawnParticles(chick.nx, chick.ny, 'sparkle', 14);
              this.dirtySave = true;
            }
          }
        }
        if (this.data.coopEggs.length === 0) {
          this.data.broodingHenId = null;
        }
      }

      // 4. Auto-collect offline yard eggs if dog is owned and offline > 10 minutes
      if (this.data.dog.owned && elapsedMs > 10 * 60 * 1000 && this.data.yardEggs.length > 0) {
        while (this.data.yardEggs.length > 0) {
          const egg = this.data.yardEggs.pop();
          this.deliverEgg(egg, this.data.dog.mode, true);
        }
      }

      this.data.lastTickAt = t;
    }

    simulateOfflineProgress() {
      const t = this.now();
      const elapsed = Math.max(0, t - (this.data.lastTickAt || t));
      if (elapsed > 1000) {
        this.simulateTimedEvents(elapsed);
        this.save(true);
      }
    }

    fastForward(ms) {
      this.data.timeOffsetMs = (this.data.timeOffsetMs || 0) + ms;
      this.simulateTimedEvents(ms);
      this.save(true);
    }

    layEggFromHen(hen, layTime) {
      this.data.stats.totalEggsLaid++;
      // Random placement: in coop nest or on the yard
      const coopChance = 0.45 + this.data.coop.level * 0.12;
      const inCoop = Math.random() < coopChance;

      if (inCoop) {
        const egg = {
          id: uid('cegg'),
          breed: hen.breed,
          laidAt: layTime,
          hatchAt: layTime + Config.RULES.HATCH_DURATION_MS
        };
        this.data.coopEggs.push(egg);
        if (this.sound) this.sound.playEgg();
        this.addToast(`「${hen.name}」在鸡窝里下了一个蛋！（30天后孵出小鸡）`);
        this.spawnParticles(0.18, 0.25, 'sparkle', 8);
      } else {
        const egg = {
          id: uid('yegg'),
          breed: hen.breed,
          nx: clamp(hen.nx + randRange(-0.04, 0.04), 0.12, 0.88),
          ny: clamp(hen.ny + randRange(0.01, 0.05), 0.28, 0.88),
          laidAt: layTime
        };
        this.data.yardEggs.push(egg);
        if (this.sound) this.sound.playEgg();
        this.addToast(`「${hen.name}」在院子里下了一个蛋！快去收拾吧`);
        this.spawnParticles(egg.nx, egg.ny, 'sparkle', 8);
      }
    }

    // Deliver a collected yard egg to 'warehouse' or 'coop'
    deliverEgg(egg, target, silent) {
      const t = this.now();
      if (target === 'coop') {
        this.data.coopEggs.push({
          id: uid('cegg'),
          breed: egg.breed || 'sanhuang',
          laidAt: t,
          hatchAt: t + Config.RULES.HATCH_DURATION_MS
        });
        if (!silent) {
          if (this.sound) this.sound.playEgg();
          this.addToast('鸡蛋已放入鸡窝，母鸡会自行孵蛋（30天后出壳）');
        }
      } else {
        this.data.warehouseEggs.push({
          id: uid('wegg'),
          breed: egg.breed || 'sanhuang',
          collectedAt: t
        });
        if (!silent) {
          if (this.sound) this.sound.playClick();
          this.addToast('鸡蛋已收入仓库！可去商店出售或放入鸡窝孵化');
        }
      }
      this.dirtySave = true;
      this.save();
    }

    collectYardEgg(eggId, target) {
      const idx = this.data.yardEggs.findIndex(e => e.id === eggId);
      if (idx === -1) return false;
      const [egg] = this.data.yardEggs.splice(idx, 1);
      this.spawnParticles(egg.nx, egg.ny, 'sparkle', 7);
      this.deliverEgg(egg, target, false);
      return true;
    }

    moveWarehouseEggToCoop() {
      if (this.data.warehouseEggs.length === 0) {
        this.addToast('仓库里还没有鸡蛋哦');
        return false;
      }
      const egg = this.data.warehouseEggs.pop();
      this.deliverEgg(egg, 'coop', false);
      return true;
    }

    // Player clicks/taps a chicken -> interact: cluck / flap / poop
    interactChicken(chickenId) {
      const c = this.data.chickens.find(item => item.id === chickenId);
      if (!c) return null;

      // If this hen is currently brooding eggs, tapping her interrupts brooding and sends her out to the yard!
      if (this.data.broodingHenId === c.id || c.action === 'brood') {
        this.data.broodingHenId = null;
        c.action = 'flap';
        c.actionTimer = 0.75;
        c.targetNx = randRange(0.32, 0.74);
        c.targetNy = randRange(0.46, 0.80);
        c.nx = clamp(c.nx + 0.08, 0.22, 0.78);
        c.ny = clamp(c.ny + 0.08, 0.34, 0.82);
        c.bubble = '不孵啦，去院子里放风~';
        c.bubbleTimer = 2.0;
        if (this.sound) this.sound.playFlap();
        this.spawnParticles(c.nx, c.ny - 0.02, 'feather', 6);
        this.addToast('已打断母鸡孵蛋，它回院子里玩啦（可在「仓库」重新安排孵蛋）');
        this.save(true);
        return 'interrupt_brood';
      }

      this.data.stats.totalInteractions++;
      // First 4 taps showcase 扑腾翅膀 -> 惊飞逃走 -> 拉屎 -> 咯咯叫, then lively weighted random!
      let act;
      const idx = c.lastInteractionIndex || 0;
      if (idx === 0) {
        act = 'flap';
      } else if (idx === 1) {
        act = 'fly';
      } else if (idx === 2 && c.poopCooldown <= 0) {
        act = 'poop';
      } else if (idx === 3) {
        act = 'cluck';
      } else {
        const r = Math.random();
        if (c.poopCooldown <= 0 && r < 0.26) act = 'poop';
        else if (r < 0.56) act = 'fly';
        else if (r < 0.84) act = 'flap';
        else act = 'cluck';
      }
      c.lastInteractionIndex = idx + 1;

      // Boost companionship mood
      const prevComp = c.companionMood;
      c.companionMood = clamp(c.companionMood + 5, 0, 30);
      this.recalcAllHappiness();

      if (act === 'cluck') {
        c.action = 'cluck';
        c.actionTimer = 1.1;
        if (c.isChick) {
          c.bubble = '叽叽叽~';
        } else if (c.gender === 'rooster') {
          c.bubble = '喔喔喔！';
        } else {
          const lines = ['咯咯咯~', '咯哒哒！', '咕咕~开心！'];
          c.bubble = lines[Math.floor(Math.random() * lines.length)];
        }
        c.bubbleTimer = 1.6;
        if (this.sound) this.sound.playCluck(c.gender === 'rooster', c.isChick);
        this.spawnParticles(c.nx, c.ny - 0.05, 'heart', 4);
      } else if (act === 'flap') {
        c.action = 'flap';
        c.actionTimer = 1.05;
        c.bubble = '扑棱棱~拍翅膀！';
        c.bubbleTimer = 1.5;
        if (this.sound) this.sound.playFlap();
        this.spawnParticles(c.nx, c.ny - 0.02, 'feather', 8);
      } else if (act === 'fly') {
        c.action = 'fly';
        c.actionTimer = 1.35;
        c.flyDuration = 1.35;
        // Pick a lively new spot across the yard so the chicken visibly takes off and flies away!
        const ang = Math.random() * Math.PI * 2;
        const dist = randRange(0.24, 0.42);
        c.targetNx = clamp(c.nx + Math.cos(ang) * dist, 0.12, 0.84);
        c.targetNy = clamp(c.ny + Math.sin(ang) * dist, 0.24, 0.86);
        if (Math.hypot(c.targetNx - c.nx, c.targetNy - c.ny) < 0.14) {
          c.targetNx = c.nx > 0.5 ? randRange(0.16, 0.36) : randRange(0.62, 0.82);
          c.targetNy = c.ny > 0.55 ? randRange(0.28, 0.45) : randRange(0.64, 0.84);
        }
        c.dir = c.targetNx >= c.nx ? 1 : -1;
        c.bubble = '咯哒！飞走啦~';
        c.bubbleTimer = 1.7;
        if (this.sound) this.sound.playFlap();
        this.spawnParticles(c.nx, c.ny - 0.03, 'feather', 10);
      } else if (act === 'poop') {
        c.action = 'poop';
        c.actionTimer = 0.85;
        c.poopCooldown = 6;
        c.bubble = '噗~ 拉了一坨！';
        c.bubbleTimer = 1.5;
        if (this.data.poops.length < Config.RULES.MAX_POOP_ON_YARD) {
          this.data.poops.push({
            id: uid('poop'),
            nx: clamp(c.nx - c.dir * 0.04, 0.08, 0.92),
            ny: clamp(c.ny + 0.02, 0.25, 0.90),
            createdAt: this.now()
          });
        }
        if (this.sound) this.sound.playPoop();
        this.recalcAllHappiness();
      }

      this.dirtySave = true;
      return act;
    }

    cleanPoop(poopId) {
      const idx = this.data.poops.findIndex(p => p.id === poopId);
      if (idx === -1) return false;
      const [poop] = this.data.poops.splice(idx, 1);
      if (this.sound) this.sound.playClick();
      this.spawnParticles(poop.nx, poop.ny, 'sparkle', 6);
      this.addFloatingText(poop.nx, poop.ny - 0.03, '已清理 院子更干净', '#7EE081');
      this.recalcAllHappiness();
      this.dirtySave = true;
      return true;
    }

    renameChicken(chickenId, newName) {
      const trimmed = (newName || '').trim().slice(0, 10);
      if (!trimmed) return false;
      const c = this.data.chickens.find(item => item.id === chickenId);
      if (!c) return false;
      c.name = trimmed;
      c.bubble = `我叫${trimmed}啦~`;
      c.bubbleTimer = 2.0;
      this.addToast(`改名成功：${trimmed}`);
      this.save(true);
      return true;
    }

    renameDog(newName) {
      const trimmed = (newName || '').trim().slice(0, 10);
      if (!trimmed || !this.data.dog.owned) return false;
      this.data.dog.name = trimmed;
      this.data.dog.bubble = `汪！我叫${trimmed}`;
      this.data.dog.bubbleTimer = 2.0;
      if (this.sound) this.sound.playBark();
      this.addToast(`小狗改名成功：${trimmed}`);
      this.save(true);
      return true;
    }

    assignBroodingHen(chickenId) {
      if (this.data.coopEggs.length === 0) {
        this.addToast('鸡窝里还没有待孵化的鸡蛋哦');
        return false;
      }
      const hen = chickenId
        ? this.data.chickens.find(c => c.id === chickenId && !c.isChick && c.gender === 'hen')
        : this.data.chickens.find(c => !c.isChick && c.gender === 'hen');
      if (!hen) {
        this.addToast('院子里暂时没有成年母鸡可以孵蛋哦');
        return false;
      }
      this.data.broodingHenId = hen.id;
      hen.bubble = '我去鸡窝孵蛋啦~';
      hen.bubbleTimer = 2.0;
      if (this.sound) this.sound.playCluck(false, false);
      this.addToast('已安排母鸡去鸡窝孵蛋！（点击母鸡可随时打断）');
      this.save(true);
      return true;
    }

    stopBrooding() {
      if (!this.data.broodingHenId) return false;
      const hen = this.data.chickens.find(c => c.id === this.data.broodingHenId);
      this.data.broodingHenId = null;
      if (hen) {
        hen.action = 'walk';
        hen.actionTimer = 0;
        hen.targetNx = randRange(0.32, 0.74);
        hen.targetNy = randRange(0.46, 0.80);
        hen.bubble = '出来溜达一下~';
        hen.bubbleTimer = 1.8;
      }
      this.addToast('已让母鸡暂停孵蛋，回院子里自由活动啦');
      this.save(true);
      return true;
    }

    interactDog() {
      if (!this.data.dog.owned) return;
      this.petDog();
    }

    petDog() {
      const dog = this.data.dog;
      if (!dog.owned) return;
      dog.state = Math.random() < 0.5 ? 'stretch' : 'wag';
      dog.stateTimer = dog.state === 'stretch' ? 2.4 : 2.6;
      dog.chaseTargetId = null;
      if (this.sound) this.sound.playBark();
      this.spawnParticles(dog.nx, dog.ny - 0.04, 'heart', 5);
      this.save(true);
    }

    feedDog() {
      const dog = this.data.dog;
      if (!dog.owned) return;
      dog.state = 'eat';
      dog.stateTimer = 2.8;
      dog.chaseTargetId = null;
      if (this.sound) this.sound.playBark();
      this.spawnParticles(dog.nx, dog.ny - 0.04, 'sparkle', 6);
      this.save(true);
    }

    assignDogFetchEggs(mode) {
      const dog = this.data.dog;
      if (!dog.owned) return false;
      if (this.data.yardEggs.length === 0) {
        this.addToast('院子地上现在没有散落的鸡蛋哦');
        return false;
      }
      dog.mode = mode === 'coop' ? 'coop' : 'warehouse';
      dog.task = 'fetch_eggs';
      dog.state = 'fetch';
      dog.stateTimer = 0;
      dog.chaseTargetId = null;
      if (this.sound) this.sound.playBark();
      this.addToast(`已派小狗去捡院子鸡蛋（放入${dog.mode === 'coop' ? '鸡窝' : '仓库'}）！`);
      this.save(true);
      return true;
    }

    stopDogTask() {
      const dog = this.data.dog;
      if (!dog.owned) return;
      dog.task = null;
      dog.state = 'walk';
      dog.stateTimer = 0;
      this.addToast('小狗已停止捡蛋，继续在院子里自由玩耍啦');
      this.save(true);
    }

    interactCat() {
      const cat = this.data.cat;
      if (!cat) return;
      if (this.sound && this.sound.playMeow) this.sound.playMeow();
      const lines = ['喵呜~', '呼噜呼噜~ 好舒服', '蹭蹭你的裤脚~', '喵！太阳真暖和'];
      cat.bubble = lines[Math.floor(Math.random() * lines.length)];
      cat.bubbleTimer = 2.0;
      if (cat.action !== 'jump') {
        cat.action = 'meow';
        cat.stateTimer = 1.2;
      }
      this.dirtySave = true;
    }

    toggleDogMode() {
      if (!this.data.dog.owned) return;
      this.data.dog.mode = this.data.dog.mode === 'warehouse' ? 'coop' : 'warehouse';
      this.addToast(`${this.data.dog.name}现在捡到鸡蛋会：${this.data.dog.mode === 'warehouse' ? '收入仓库' : '放进鸡窝孵蛋'}`);
      this.save(true);
    }

    // Shop operations
    getWarehouseTotalValue() {
      let total = 0;
      for (const egg of this.data.warehouseEggs) {
        const b = Config.BREEDS[egg.breed] || Config.BREEDS.sanhuang;
        total += b.eggPrice;
      }
      return total;
    }

    sellEggs(count) {
      const n = Math.min(count || 1, this.data.warehouseEggs.length);
      if (n <= 0) {
        this.addToast('仓库没有可卖的鸡蛋哦');
        return 0;
      }
      let earned = 0;
      for (let i = 0; i < n; i++) {
        const egg = this.data.warehouseEggs.pop();
        const b = Config.BREEDS[egg.breed] || Config.BREEDS.sanhuang;
        earned += b.eggPrice;
      }
      this.data.coins += earned;
      this.data.stats.totalEggsSold += n;
      if (this.sound) this.sound.playCoin();
      this.addToast(`卖出 ${n} 个鸡蛋，获得 ${earned} 金币！`);
      this.save(true);
      return earned;
    }

    // Harvest & Sell Persimmons (柿子树采摘与售卖)
    harvestPersimmons() {
      const ripe = this.data.ripePersimmons || 0;
      if (ripe <= 0) {
        this.addToast('柿子树上的红柿子刚摘完，过一会儿还会再长出来哦~');
        return 0;
      }
      this.data.persimmons = (this.data.persimmons || 0) + ripe;
      this.data.ripePersimmons = 0;
      this.data.nextPersimmonAt = this.now() + Config.HARVEST.PERSIMMON_REGROW_MS;
      if (this.sound) this.sound.playClick();
      this.addToast(`摘下了 ${ripe} 个红彤彤的柿子！可在商店「售卖」换金币（${Config.HARVEST.PERSIMMON_PRICE}金/个）`);
      this.save(true);
      return ripe;
    }

    sellPersimmons(count) {
      const have = this.data.persimmons || 0;
      const n = Math.min(count || have, have);
      if (n <= 0) {
        this.addToast('还没有采摘柿子，去院子右侧点击柿子树采摘吧！');
        return 0;
      }
      const earned = n * Config.HARVEST.PERSIMMON_PRICE;
      this.data.persimmons -= n;
      this.data.coins += earned;
      if (this.sound) this.sound.playCoin();
      this.addToast(`卖出 ${n} 个红柿子，获得 ${earned} 金币！`);
      this.save(true);
      return earned;
    }

    // Harvest & Sell Garden Veggies (菜园子蔬菜采摘与售卖)
    harvestVeggies() {
      const ripe = this.data.ripeVeggies || 0;
      if (ripe <= 0) {
        this.addToast('菜园里的蔬菜刚收割完，稍等片刻就会长出新菜哦~');
        return 0;
      }
      this.data.veggies = (this.data.veggies || 0) + ripe;
      this.data.ripeVeggies = 0;
      this.data.nextVeggieAt = this.now() + Config.HARVEST.VEGGIE_REGROW_MS;
      if (this.sound) this.sound.playClick();
      this.addToast(`采摘了 ${ripe} 份新鲜农家蔬菜！可在商店「售卖」换金币（${Config.HARVEST.VEGGIE_PRICE}金/份）`);
      this.save(true);
      return ripe;
    }

    sellVeggies(count) {
      const have = this.data.veggies || 0;
      const n = Math.min(count || have, have);
      if (n <= 0) {
        this.addToast('还没有采摘蔬菜，去院子右侧菜园点击采摘吧！');
        return 0;
      }
      const earned = n * Config.HARVEST.VEGGIE_PRICE;
      this.data.veggies -= n;
      this.data.coins += earned;
      if (this.sound) this.sound.playCoin();
      this.addToast(`卖出 ${n} 份农家鲜蔬，获得 ${earned} 金币！`);
      this.save(true);
      return earned;
    }

    // Buy fertile egg directly from Shop
    buyEgg(breedId) {
      const breed = Config.BREEDS[breedId];
      if (!breed) return false;
      const price = breed.eggPrice;
      if (this.data.coins < price) {
        this.addToast(`金币不足，需要 ${price} 金币`);
        return false;
      }
      this.data.coins -= price;
      this.data.warehouseEggs.push({
        id: uid('egg'),
        breed: breed.id,
        collectedAt: this.now()
      });
      if (this.sound) this.sound.playCoin();
      this.addToast(`购买了 1 枚「${breed.name}」鸡蛋，已存入仓库（可在售卖页放进鸡窝孵小鸡）！`);
      this.save(true);
      return true;
    }

    // Buy Chick OR Adult Chicken (支持买小鸡和成鸡!)
    buyChicken(breedId, gender, isAdult) {
      const breed = Config.BREEDS[breedId];
      if (!breed) return false;
      const cap = this.getCoopCapacity();
      if (this.data.chickens.length >= cap) {
        this.addToast(`鸡舍已满(${cap}只)，请先在商店扩建或升级鸡舍！`);
        return false;
      }
      const price = isAdult ? (breed.adultPrice || Math.round(breed.price * 1.6)) : breed.price;
      if (this.data.coins < price) {
        this.addToast(`金币不足，需要 ${price} 金币`);
        return false;
      }
      this.data.coins -= price;
      const chicken = this.createChicken(breedId, gender || 'hen', !isAdult, false);
      this.data.chickens.push(chicken);
      this.recalcAllHappiness();
      if (this.sound) this.sound.playCluck(gender === 'rooster', !isAdult);
      this.spawnParticles(chicken.nx, chicken.ny, 'sparkle', 10);
      const stageStr = isAdult ? '成年' : '小';
      this.addToast(`购买了一只「${breed.name}」${stageStr}${gender === 'rooster' ? '公鸡' : '母鸡'}！`);
      this.save(true);
      return true;
    }

    buyChick(breedId, gender) {
      return this.buyChicken(breedId, gender, false);
    }

    // Plant flowers on open courtyard ground (院内空地撒花籽种花!)
    plantFlowerAt(worldX, worldZ) {
      if ((this.data.flowerSeeds || 0) <= 0) {
        this.addToast('花种子用完啦，去商店「食物花籽」再买几包吧！');
        return false;
      }
      if (!Array.isArray(this.data.flowers)) this.data.flowers = [];
      if (this.data.flowers.length >= Config.RULES.MAX_FLOWERS_ON_YARD) {
        this.addToast('院子里的鲜花已经开满啦！');
        return false;
      }
      if (Math.abs(worldX) > 15.6 || Math.abs(worldZ) > 15.6) {
        this.addToast('请点击院墙里面的空地撒花籽哦~');
        return false;
      }
      if (Math.abs(worldX) < 1.15 && worldZ > -4.6) {
        this.addToast('青石板路上不好生根，撒在旁边的泥地空地上吧~');
        return false;
      }
      this.data.flowerSeeds--;
      this.data.flowers.push({
        id: uid('flw'),
        x: Number(worldX.toFixed(2)),
        z: Number(worldZ.toFixed(2)),
        colorIdx: Math.floor(Math.random() * 5),
        scale: Number(randRange(0.88, 1.25).toFixed(2))
      });
      if (this.sound) this.sound.playClick();
      this.addToast(`撒下花籽，院子里绽放了一簇鲜花！（剩余 ${this.data.flowerSeeds} 颗花籽）`);
      this.save(true);
      return true;
    }

    buyUpgrade(upgradeId) {
      const c = this.data.coop;
      if (upgradeId === 'wood_shed') {
        if (c.level >= 1) return false;
        const price = Config.SHOP_UPGRADES.wood_shed.price;
        if (this.data.coins < price) { this.addToast(`金币不足，需要 ${price} 金币`); return false; }
        this.data.coins -= price;
        c.level = 1;
        this.addToast('鸡窝升级为「木板鸡棚」！能遮风避雨啦');
      } else if (upgradeId === 'tile_coop') {
        if (c.level >= 2) return false;
        if (c.level < 1) { this.addToast('请先升级为木板鸡棚！'); return false; }
        const price = Config.SHOP_UPGRADES.tile_coop.price;
        if (this.data.coins < price) { this.addToast(`金币不足，需要 ${price} 金币`); return false; }
        this.data.coins -= price;
        c.level = 2;
        this.addToast('升级为「青瓦房顶鸡舍」！鸡群幸福度大幅提高');
      } else if (upgradeId === 'ac') {
        if (c.hasAC) return false;
        if (c.level < 1) { this.addToast('请先搭建木板鸡棚或鸡舍再装空调！'); return false; }
        const price = Config.SHOP_UPGRADES.ac.price;
        if (this.data.coins < price) { this.addToast(`金币不足，需要 ${price} 金币`); return false; }
        this.data.coins -= price;
        c.hasAC = true;
        this.addToast('已安装「恒温空调」，四季如春！');
      } else if (upgradeId === 'expand') {
        const cfg = Config.SHOP_UPGRADES.expand;
        if (c.expandLevel >= cfg.maxLevel) return false;
        const price = cfg.basePrice + c.expandLevel * 80;
        if (this.data.coins < price) { this.addToast(`金币不足，需要 ${price} 金币`); return false; }
        this.data.coins -= price;
        c.expandLevel++;
        this.addToast(`鸡舍扩建成功(第${c.expandLevel}次)，容量+${cfg.capBonus}！`);
      } else if (upgradeId === 'second_floor') {
        if (c.hasSecondFloor) return false;
        if (c.level < 2) { this.addToast('需先升级到「青瓦房顶鸡舍」才能加盖二层！'); return false; }
        const price = Config.SHOP_UPGRADES.second_floor.price;
        if (this.data.coins < price) { this.addToast(`金币不足，需要 ${price} 金币`); return false; }
        this.data.coins -= price;
        c.hasSecondFloor = true;
        this.addToast('鸡舍加盖二层阁楼成功，容量+6！');
      } else if (upgradeId === 'dog') {
        if (this.data.dog.owned) return false;
        const price = Config.SHOP_UPGRADES.dog.price;
        if (this.data.coins < price) { this.addToast(`金币不足，需要 ${price} 金币`); return false; }
        this.data.coins -= price;
        this.data.dog.owned = true;
        this.data.dog.nx = 0.58;
        this.data.dog.ny = 0.72;
        this.data.dog.bubble = '汪汪！我会帮忙捡鸡蛋！';
        this.data.dog.bubbleTimer = 2.6;
        if (this.sound) this.sound.playBark();
        this.addToast('领养了捡蛋小狗「大黄」！长按小狗可改名');
      } else {
        return false;
      }

      if (this.sound && upgradeId !== 'dog') this.sound.playCoin();
      this.recalcAllHappiness();
      this.save(true);
      return true;
    }

    buyFood(foodId) {
      const item = Config.FOOD_ITEMS.find(f => f.id === foodId);
      if (!item) return false;
      if (this.data.coins < item.price) {
        this.addToast(`金币不足，需要 ${item.price} 金币`);
        return false;
      }
      if (foodId === 'flower_seed') {
        this.data.coins -= item.price;
        const addCnt = item.seedCount || 3;
        this.data.flowerSeeds = (this.data.flowerSeeds || 0) + addCnt;
        if (this.sound) this.sound.playClick();
        this.addToast(`买到 ${addCnt} 颗花种子！点击「去院子撒花籽」即可在空地种花`);
        this.save(true);
        return true;
      }
      if (foodId === 'grass_seed') {
        if (this.data.grassPatches.length >= Config.RULES.MAX_GRASS_PATCHES) {
          this.addToast('院子里的青草已经很茂盛啦！');
          return false;
        }
        this.data.coins -= item.price;
        this.data.grassPatches.push({
          id: uid('grass'),
          nx: randRange(0.18, 0.84),
          ny: randRange(0.36, 0.86),
          bites: 5,
          maxBites: 5,
          plantedAt: this.now()
        });
        if (this.sound) this.sound.playClick();
        this.addToast('撒下了草籽，院子里长出了嫩青草！');
      } else {
        if (this.data.bugs.length >= Config.RULES.MAX_BUGS_ON_YARD) {
          this.addToast('院子里已经有好多虫子啦，等鸡吃完再买吧');
          return false;
        }
        this.data.coins -= item.price;
        const spawnCount = foodId === 'worm' ? 2 : 2;
        for (let i = 0; i < spawnCount; i++) {
          this.data.bugs.push({
            id: uid('bug'),
            type: foodId,
            nx: randRange(0.20, 0.84),
            ny: randRange(0.36, 0.84),
            vx: randRange(-0.04, 0.04),
            vy: randRange(-0.025, 0.025),
            hopPhase: Math.random() * 6.28
          });
        }
        if (this.sound) this.sound.playClick();
        this.addToast(`放出了活蹦乱跳的${item.name}，鸡群闻声赶来！`);
      }
      this.save(true);
      return true;
    }

    // Per-frame animation & AI update (dt in seconds)
    update(dt) {
      const clampedDt = Math.min(0.1, Math.max(0.001, dt));

      // Update toasts
      for (let i = this.toasts.length - 1; i >= 0; i--) {
        this.toasts[i].timer -= clampedDt;
        if (this.toasts[i].timer <= 0) this.toasts.splice(i, 1);
      }

      // Update floating texts
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.timer -= clampedDt;
        ft.ny -= clampedDt * 0.04;
        if (ft.timer <= 0) this.floatingTexts.splice(i, 1);
      }

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.timer -= clampedDt;
        p.nx += p.vx * clampedDt;
        p.ny += p.vy * clampedDt;
        p.vy += 0.22 * clampedDt;
        p.rot += p.vrot * clampedDt;
        if (p.timer <= 0) this.particles.splice(i, 1);
      }

      if (!this.data.enteredGame) return;

      // Run timed simulation once every ~1s
      const t = this.now();
      if (t - this.data.lastTickAt >= 1000) {
        this.simulateTimedEvents(t - this.data.lastTickAt);
      }

      // Update bugs (grasshoppers hop, worms wiggle)
      for (const b of this.data.bugs) {
        b.hopPhase += clampedDt * (b.type === 'grasshopper' ? 7 : 4.5);
        const speedMul = b.type === 'grasshopper' ? 1.5 : 0.45;
        b.nx += b.vx * speedMul * clampedDt;
        b.ny += b.vy * speedMul * clampedDt;
        if (b.nx < 0.14 || b.nx > 0.88) b.vx *= -1;
        if (b.ny < 0.30 || b.ny > 0.88) b.vy *= -1;
        b.nx = clamp(b.nx, 0.14, 0.88);
        b.ny = clamp(b.ny, 0.30, 0.88);
      }

      // Determine brooding hen ONLY if player manually assigned one AND there are coop eggs!
      let broodingHenId = null;
      if (this.data.coopEggs.length > 0 && this.data.broodingHenId) {
        const assigned = this.data.chickens.find(c => c.id === this.data.broodingHenId && !c.isChick && c.gender === 'hen');
        if (assigned) broodingHenId = assigned.id;
        else this.data.broodingHenId = null;
      } else if (this.data.coopEggs.length === 0 && this.data.broodingHenId) {
        this.data.broodingHenId = null;
      }

      // Update chickens AI
      for (const c of this.data.chickens) {
        if (c.poopCooldown > 0) c.poopCooldown -= clampedDt;
        if (c.bubbleTimer > 0) {
          c.bubbleTimer -= clampedDt;
          if (c.bubbleTimer <= 0) c.bubble = '';
        }

        // Handle active interaction animation first
        if (c.actionTimer > 0) {
          c.actionTimer -= clampedDt;
          if (c.action === 'flap') {
            c.walkPhase += clampedDt * 18;
          } else if (c.action === 'fly') {
            c.walkPhase += clampedDt * 24;
            const fdx = c.targetNx - c.nx;
            const fdy = c.targetNy - c.ny;
            const fdist = Math.hypot(fdx, fdy);
            if (fdist > 0.015) {
              const flySpeed = 0.34;
              c.nx = clamp(c.nx + (fdx / fdist) * flySpeed * clampedDt, 0.10, 0.88);
              c.ny = clamp(c.ny + (fdy / fdist) * flySpeed * clampedDt, 0.22, 0.88);
              c.dir = fdx >= 0 ? 1 : -1;
            }
          }
          if (c.actionTimer <= 0) c.action = 'idle';
          continue;
        }

        // Brooding hen sits inside the coop nest (unless chasing a bug!)
        if (c.id === broodingHenId && this.data.bugs.length === 0) {
          const nestNx = 0.14;
          const nestNy = 0.22;
          const dx = nestNx - c.nx;
          const dy = nestNy - c.ny;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.025) {
            const speed = 0.12;
            c.nx += (dx / dist) * speed * clampedDt;
            c.ny += (dy / dist) * speed * clampedDt;
            c.dir = dx >= 0 ? 1 : -1;
            c.action = 'walk';
            c.walkPhase += clampedDt * 10;
          } else {
            c.action = 'brood';
            c.dir = 1;
          }
          continue;
        }

        // Priority 1: Chase bugs (grasshoppers / worms)
        if (this.data.bugs.length > 0) {
          let nearest = null;
          let bestDist = 999;
          for (const b of this.data.bugs) {
            const d = Math.hypot(b.nx - c.nx, b.ny - c.ny);
            if (d < bestDist) { bestDist = d; nearest = b; }
          }
          if (nearest) {
            if (bestDist < 0.045) {
              // Eat the bug!
              const idx = this.data.bugs.indexOf(nearest);
              if (idx !== -1) this.data.bugs.splice(idx, 1);
              const cfg = Config.FOOD_ITEMS.find(f => f.id === nearest.type);
              const gain = cfg ? cfg.happiness : 16;
              c.foodMood = clamp(c.foodMood + gain * 0.65, 0, 35);
              c.action = 'peck';
              c.actionTimer = 0.65;
              c.bubble = nearest.type === 'grasshopper' ? '抓到蚂蚱啦！' : '青虫真香~';
              c.bubbleTimer = 1.6;
              if (this.sound) this.sound.playCluck(false, c.isChick);
              this.spawnParticles(c.nx, c.ny - 0.04, 'heart', 5);
              this.recalcAllHappiness();
              this.dirtySave = true;
              continue;
            } else {
              const speed = 0.18;
              const dx = nearest.nx - c.nx;
              const dy = nearest.ny - c.ny;
              c.nx += (dx / bestDist) * speed * clampedDt;
              c.ny += (dy / bestDist) * speed * clampedDt;
              c.dir = dx >= 0 ? 1 : -1;
              c.action = 'walk';
              c.walkPhase += clampedDt * 14;
              continue;
            }
          }
        }

        // Priority 2: Eat planted grass when hungry
        if (c.foodMood < 26 && this.data.grassPatches.length > 0 && c.aiTimer <= 0.4) {
          const patch = this.data.grassPatches[0];
          const dx = patch.nx - c.nx;
          const dy = patch.ny - c.ny;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.045) {
            patch.bites--;
            if (patch.bites <= 0) {
              this.data.grassPatches.shift();
            }
            c.foodMood = clamp(c.foodMood + 6, 0, 35);
            c.action = 'peck';
            c.actionTimer = 0.8;
            c.bubble = '青草真嫩~';
            c.bubbleTimer = 1.4;
            this.spawnParticles(patch.nx, patch.ny, 'crumb', 5);
            this.recalcAllHappiness();
            this.dirtySave = true;
            continue;
          } else {
            const speed = 0.10;
            c.nx += (dx / dist) * speed * clampedDt;
            c.ny += (dy / dist) * speed * clampedDt;
            c.dir = dx >= 0 ? 1 : -1;
            c.action = 'walk';
            c.walkPhase += clampedDt * 9;
            continue;
          }
        }

        // Priority 3: Natural calm 360-degree courtyard foraging (full depth + organic pauses & double-pecks)
        const dx = c.targetNx - c.nx;
        const dy = c.targetNy - c.ny;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.018) {
          // Gentle organic foraging pace (slower in vertical depth to respect 3/4 perspective)
          const baseSpeed = c.isChick ? 0.052 : 0.044;
          const vx = (dx / dist) * baseSpeed;
          const vy = (dy / dist) * baseSpeed * 0.82;
          c.vx = (c.vx || 0) * 0.84 + vx * 0.16;
          c.vy = (c.vy || 0) * 0.84 + vy * 0.16;
          c.nx = clamp(c.nx + c.vx * clampedDt, 0.10, 0.90);
          c.ny = clamp(c.ny + c.vy * clampedDt, 0.08, 0.92);
          if (Math.abs(c.vx) > 0.006) {
            c.dir = c.vx >= 0 ? 1 : -1;
          }
          const actualSpeed = Math.hypot(c.vx, c.vy);
          c.action = 'walk';
          // Step cadence strictly matched to ground speed so planted foot never skates!
          c.walkPhase += clampedDt * Math.max(5.8, actualSpeed * 145);
        } else {
          c.vx = 0;
          c.vy = 0;
          c.action = 'idle';
          c.aiTimer -= clampedDt;
          if (c.aiTimer <= 0) {
            c.aiTimer = randRange(1.8, 4.2);
            const roll = Math.random();
            if (roll < 0.62) {
              // Pick natural organic target anywhere across the 3D courtyard depth (near/far/diagonal!)
              const stepR = randRange(0.14, 0.42);
              const ang = Math.random() * Math.PI * 2;
              c.targetNx = clamp(c.nx + Math.cos(ang) * stepR, 0.14, 0.86);
              c.targetNy = clamp(c.ny + Math.sin(ang) * stepR * 1.15, 0.10, 0.90);
            } else if (roll < 0.88) {
              // Realistic brief foraging double-peck on the earthen yard
              c.action = 'peck';
              c.actionTimer = 0.72;
            } else {
              // Quietly turn head / change facing direction while resting
              c.dir = -c.dir;
            }
          }
        }
      }

      // Update Egg-Collecting Dog AI
      if (this.data.dog.owned) {
        this.updateDog(clampedDt);
      }

      // Update Courtyard Cat AI (walks in yard, lies down to rest, climbs persimmon tree, patrols yard wall, roams outside & returns!)
      if (this.data.cat) {
        this.updateCat(clampedDt);
      }

      if (this.dirtySave) {
        this.save(false);
      }
    }

    updateCat(dt) {
      const cat = this.data.cat;
      if (!cat) return;
      if (cat.bubbleTimer > 0) {
        cat.bubbleTimer -= dt;
        if (cat.bubbleTimer <= 0) cat.bubble = '';
      }

      // 1. Active Crouch-before-Jump (realistic coiled feline crouch before springing onto wall/tree!)
      if (cat.action === 'crouch') {
        cat.stateTimer -= dt;
        if (cat.pendingJump) {
          const dx = cat.pendingJump.toX - cat.x;
          const dz = cat.pendingJump.toZ - cat.z;
          if (Math.hypot(dx, dz) > 0.02) cat.yaw = Math.atan2(dx, dz);
        }
        if (cat.stateTimer <= 0 && cat.pendingJump) {
          const pj = cat.pendingJump;
          cat.pendingJump = null;
          cat.jumpStart = { x: cat.x, y: cat.y, z: cat.z };
          cat.jumpEnd = { x: pj.toX, y: pj.toY, z: pj.toZ };
          cat.jumpProgress = 0;
          cat.jumpArcH = pj.arcH || 1.05;
          cat.jumpDuration = pj.dur || 0.78;
          cat.afterJumpZone = pj.nextZone;
          cat.afterJumpAction = pj.nextAct || 'walk';
          cat.action = 'jump';
          cat.waypoints = [];
        } else if (cat.stateTimer <= 0) {
          cat.action = 'walk';
        }
        return;
      }

      // 2. Active Jump / Climb Arc (athletic feline spring + stretched mid-air arch + landing!)
      if (cat.action === 'jump' && cat.jumpStart && cat.jumpEnd) {
        cat.jumpProgress += dt / Math.max(0.45, cat.jumpDuration || 0.78);
        const p = clamp(cat.jumpProgress, 0, 1);
        // Slightly faster take-off horizontal curve so cat rises steeply near wall face instead of floating sideways!
        const horiz = Math.pow(p, 0.92);
        cat.x = cat.jumpStart.x + (cat.jumpEnd.x - cat.jumpStart.x) * horiz;
        cat.z = cat.jumpStart.z + (cat.jumpEnd.z - cat.jumpStart.z) * horiz;
        const linY = cat.jumpStart.y + (cat.jumpEnd.y - cat.jumpStart.y) * p;
        cat.y = linY + Math.sin(p * Math.PI) * (cat.jumpArcH || 1.05);
        const dx = cat.jumpEnd.x - cat.jumpStart.x;
        const dz = cat.jumpEnd.z - cat.jumpStart.z;
        if (Math.hypot(dx, dz) > 0.02) cat.yaw = Math.atan2(dx, dz);

        if (p >= 1) {
          cat.x = cat.jumpEnd.x;
          cat.y = cat.jumpEnd.y;
          cat.z = cat.jumpEnd.z;
          cat.zone = cat.afterJumpZone || cat.zone;
          cat.action = cat.afterJumpAction || 'walk';
          cat.jumpStart = null;
          cat.jumpEnd = null;
          cat.jumpProgress = 0;
          cat.fleeing = false;
          cat.stateTimer = cat.action === 'rest' ? randRange(7, 12) : randRange(3.5, 7.0);
        }
        return;
      }

      // Helper to launch a realistic 2-stage crouch -> leap jump!
      const startJump = (toX, toY, toZ, nextZone, nextAct, arcH, dur) => {
        cat.action = 'crouch';
        cat.stateTimer = 0.36; // Brief coiled crouch looking UP before explosive leap!
        cat.pendingJump = { toX, toY, toZ, nextZone, nextAct: nextAct || 'walk', arcH: arcH || 1.05, dur: dur || 0.78 };
        cat.waypoints = [];
      };

      // 2. Active Rest (lying down) or Meow reaction
      if (cat.action === 'rest' || cat.action === 'meow') {
        cat.stateTimer -= dt;
        if (cat.stateTimer <= 0) {
          cat.action = 'walk';
          cat.stateTimer = randRange(2.0, 4.5);
          this.pickNextCatGoal(cat, startJump);
        }
        return;
      }

      // 3. Outside return timer countdown
      if (cat.zone === 'outside') {
        cat.outsideReturnTimer = (cat.outsideReturnTimer || 0) - dt;
      }

      // 4. Follow current waypoint queue or direct target
      if (cat.waypoints && cat.waypoints.length > 0) {
        const wp = cat.waypoints[0];
        const dx = wp.x - cat.x;
        const dz = wp.z - cat.z;
        const dist = Math.hypot(dx, dz);
        const speed = cat.fleeing ? 1.55 : (cat.zone === 'wall' ? 0.50 : (cat.zone === 'tree' ? 0.36 : 0.72));
        if (dist > 0.14) {
          cat.x += (dx / dist) * speed * dt;
          cat.z += (dz / dist) * speed * dt;
          cat.y += ((wp.y || 0) - cat.y) * Math.min(1, dt * 8);
          cat.yaw = Math.atan2(dx, dz);
          cat.action = 'walk';
          cat.walkPhase += dt * (speed * 6.8);
          return;
        } else {
          cat.x = wp.x;
          cat.z = wp.z;
          cat.y = wp.y || 0;
          const arrived = cat.waypoints.shift();
          if (arrived && arrived.onArrive === 'jumpToWall') {
            // Leap straight up onto the wall directly above cat's crouch spot (no horizontal sideways slide!)
            const wx = cat.x >= 0 ? clamp(cat.x, 3.6, 13.0) : clamp(cat.x, -13.0, -3.6);
            startJump(wx, 2.68, 16.95, 'wall', 'walk', 1.05, 0.76);
            return;
          } else if (arrived && arrived.onArrive === 'jumpToTree') {
            startJump(-7.5, 2.86, 12.8, 'tree', 'rest', 1.15, 0.85);
            return;
          } else if (arrived && arrived.onArrive === 'jumpDownToYard') {
            const landX = clamp(cat.x, -4.6, 11.0);
            const landZ = cat.zone === 'tree' ? 11.4 : 15.2;
            startJump(landX, 0, landZ, 'yard', 'walk', 0.65, 0.72);
            return;
          } else if (arrived && arrived.onArrive === 'enteredOutside') {
            cat.zone = 'outside';
            cat.outsideReturnTimer = randRange(20, 34);
            cat.waypoints.push({ x: randRange(-8.5, 8.5), y: 0, z: randRange(21.5, 27.5) });
            return;
          } else if (arrived && arrived.onArrive === 'returnedYard') {
            cat.zone = 'yard';
            cat.stateTimer = randRange(3.5, 6.0);
            return;
          }
        }
      }

      // 5. Reached destination -> pick next organic feline activity!
      this.pickNextCatGoal(cat, startJump);
    }

    pickNextCatGoal(cat, startJump) {
      if (cat.zone === 'outside') {
        if ((cat.outsideReturnTimer || 0) <= 0) {
          // Walk back through the South main gate into the courtyard!
          cat.waypoints = [
            { x: 0, y: 0, z: 18.8 },
            { x: 0, y: 0, z: 14.2, onArrive: 'returnedYard' },
            { x: randRange(-3.2, 5.5), y: 0, z: randRange(4.0, 10.0) }
          ];
        } else if (Math.random() < 0.35) {
          cat.action = 'rest';
          cat.stateTimer = randRange(4.5, 7.5);
          cat.bubble = '在院外晒会儿太阳~';
          cat.bubbleTimer = 2.0;
        } else {
          cat.waypoints = [{ x: randRange(-9.5, 9.5), y: 0, z: randRange(20.0, 28.0) }];
        }
        return;
      }

      if (cat.zone === 'wall') {
        const r = Math.random();
        if (r < 0.36) {
          // Patrol along South courtyard wall coping (keep clear of central gatehouse roof |x| < 3.2)
          const sameSide = cat.x >= 0;
          const nx = sameSide ? randRange(3.5, 13.8) : randRange(-13.8, -3.5);
          cat.waypoints = [{ x: nx, y: 2.68, z: 16.95 }];
        } else if (r < 0.70) {
          cat.action = 'rest';
          cat.stateTimer = randRange(7.0, 12.0);
          cat.bubble = '院墙上暖洋洋的~ 躺会儿';
          cat.bubbleTimer = 2.2;
        } else {
          // Jump gracefully back down into the courtyard
          const landX = cat.x >= 0 ? clamp(cat.x, 3.2, 11.5) : -3.8;
          startJump(landX, 0, 14.4, 'yard', 'walk', 0.85, 0.90);
          cat.bubble = '跳回院子啦~';
          cat.bubbleTimer = 1.8;
        }
        return;
      }

      if (cat.zone === 'tree') {
        const r = Math.random();
        if (r < 0.45) {
          cat.action = 'rest';
          cat.stateTimer = randRange(7.5, 12.5);
          cat.bubble = '在柿子树杈上打个盹~';
          cat.bubbleTimer = 2.2;
        } else if (r < 0.70) {
          // Shift to another branch of the persimmon tree
          cat.waypoints = [{ x: -7.8 + randRange(-0.7, 0.7), y: randRange(2.78, 3.05), z: 13.0 + randRange(-0.6, 0.5) }];
        } else {
          // Leap back down from the persimmon tree into the open yard
          startJump(-4.6, 0, 11.8, 'yard', 'walk', 0.95, 0.95);
          cat.bubble = '从树上跳下来喽~';
          cat.bubbleTimer = 1.8;
        }
        return;
      }

      // Currently in 'yard': decide among yard walk, lie down to rest, climb wall, climb tree, or go outside!
      const roll = Math.random();
      if (roll < 0.34) {
        // Walk freely across open courtyard earth & bluestone path
        cat.waypoints = [{
          x: randRange(-4.6, 10.6),
          y: 0,
          z: randRange(-2.5, 14.2)
        }];
      } else if (roll < 0.56) {
        // Lie down & nap peacefully on courtyard ground
        cat.action = 'rest';
        cat.stateTimer = randRange(7.0, 12.0);
        cat.bubble = '呼噜呼噜~ 躺地上歇会儿';
        cat.bubbleTimer = 2.2;
      } else if (roll < 0.73) {
        // Walk right up close to South wall base (Z=15.65) so crouch -> vertical leap looks super authentic!
        const side = Math.random() < 0.6 ? 1 : -1;
        const approachX = side > 0 ? randRange(3.8, 11.5) : randRange(-4.6, -3.6);
        cat.waypoints = [{ x: approachX, y: 0, z: 15.65, onArrive: 'jumpToWall' }];
      } else if (roll < 0.87) {
        // Go climb the Persimmon Tree!
        cat.waypoints = [
          { x: -4.8, y: 0, z: 11.8, onArrive: 'jumpToTree' }
        ];
      } else {
        // Stroll out through the South main gate to roam outside the courtyard!
        cat.waypoints = [
          { x: 0, y: 0, z: 14.8 },
          { x: 0, y: 0, z: 19.2, onArrive: 'enteredOutside' }
        ];
      }
    }

    updateDog(dt) {
      const dog = this.data.dog;
      if (dog.bubbleTimer > 0) {
        dog.bubbleTimer -= dt;
        if (dog.bubbleTimer <= 0) dog.bubble = '';
      }

      // 1. Active timed expressive state (rest / stretch / yawn / shake / wag / eat)
      if (dog.stateTimer > 0 && ['rest', 'stretch', 'yawn', 'shake', 'wag', 'eat'].includes(dog.state)) {
        dog.stateTimer -= dt;
        if (dog.stateTimer <= 0) {
          dog.state = dog.task === 'fetch_eggs' ? 'fetch' : 'walk';
          dog.targetNx = randRange(0.24, 0.80);
          dog.targetNy = randRange(0.36, 0.84);
        }
        return;
      }

      // 2. Active Egg-Fetching Task (ONLY when player explicitly assigned task via tapping dog!)
      if (dog.task === 'fetch_eggs') {
        if (dog.carryingEgg) {
          const destNx = dog.mode === 'coop' ? 0.16 : 0.50;
          const destNy = dog.mode === 'coop' ? 0.25 : 0.16;
          const dx = destNx - dog.nx;
          const dy = destNy - dog.ny;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.045) {
            this.deliverEgg(dog.carryingEgg, dog.mode, true);
            dog.carryingEgg = null;
            if (this.sound) this.sound.playBark();
            this.spawnParticles(destNx, destNy, 'sparkle', 5);
            if (this.data.yardEggs.length === 0) {
              dog.task = null;
              dog.state = 'wag';
              dog.stateTimer = 2.4;
              this.addToast('小狗已把院子里的鸡蛋全部收完啦！');
            } else {
              dog.state = 'fetch';
            }
          } else {
            const speed = 0.15;
            dog.nx += (dx / dist) * speed * dt;
            dog.ny += (dy / dist) * speed * dt;
            dog.dir = dx >= 0 ? 1 : -1;
            dog.state = 'deliver';
          }
          return;
        }
        if (this.data.yardEggs.length > 0) {
          const egg = this.data.yardEggs[0];
          const dx = egg.nx - dog.nx;
          const dy = egg.ny - dog.ny;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.045) {
            this.data.yardEggs.shift();
            dog.carryingEgg = egg;
            dog.state = 'deliver';
            if (this.sound) this.sound.playBark();
          } else {
            const speed = 0.145;
            dog.nx += (dx / dist) * speed * dt;
            dog.ny += (dy / dist) * speed * dt;
            dog.dir = dx >= 0 ? 1 : -1;
            dog.state = 'fetch';
          }
          return;
        } else {
          dog.task = null;
          dog.state = 'wag';
          dog.stateTimer = 2.0;
          this.addToast('院子地上已经没有散落的鸡蛋啦！');
          return;
        }
      }

      // 3. Playful Chasing: Chase Chicken!
      if (dog.state === 'chase_chicken') {
        dog.stateTimer -= dt;
        const target = this.data.chickens.find(c => c.id === dog.chaseTargetId && c.action !== 'brood');
        if (!target || dog.stateTimer <= 0) {
          dog.chaseTargetId = null;
          dog.state = 'wag';
          dog.stateTimer = 1.6;
          return;
        }
        const dx = target.nx - dog.nx;
        const dy = target.ny - dog.ny;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.085) {
          // Startle chicken into flapping/running away playfully!
          if (target.actionTimer <= 0) {
            target.action = 'fly';
            target.actionTimer = 1.1;
            target.flyDuration = 1.1;
            target.targetNx = clamp(target.nx + (dx >= 0 ? 0.22 : -0.22), 0.14, 0.84);
            target.targetNy = clamp(target.ny + (dy >= 0 ? 0.22 : -0.22), 0.26, 0.86);
            if (this.sound) this.sound.playFlap();
          }
          dog.chaseTargetId = null;
          dog.state = 'wag';
          dog.stateTimer = 2.0;
        } else {
          const speed = 0.14;
          dog.nx = clamp(dog.nx + (dx / dist) * speed * dt, 0.14, 0.86);
          dog.ny = clamp(dog.ny + (dy / dist) * speed * dt, 0.24, 0.86);
          dog.dir = dx >= 0 ? 1 : -1;
        }
        return;
      }

      // 4. Playful Chasing: Chase Cat (when cat is on courtyard ground)!
      if (dog.state === 'chase_cat') {
        dog.stateTimer -= dt;
        const cat = this.data.cat;
        if (!cat || cat.zone !== 'yard' || dog.stateTimer <= 0) {
          dog.state = 'wag';
          dog.stateTimer = 1.6;
          return;
        }
        // Convert cat world (x, z) to approx yard (nx, ny): x = 14 - nx*19, z = -3.8 + ny*18.8
        const catNx = clamp((14 - cat.x) / 19.0, 0.10, 0.90);
        const catNy = clamp((cat.z + 3.8) / 18.8, 0.10, 0.90);
        const dx = catNx - dog.nx;
        const dy = catNy - dog.ny;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.09) {
          // Cat dashes playfully toward South wall to escape!
          if (cat.action !== 'jump' && cat.action !== 'crouch') {
            cat.fleeing = true;
            cat.action = 'walk';
            cat.waypoints = [{ x: randRange(4.0, 11.0), y: 0, z: 15.65, onArrive: 'jumpToWall' }];
          }
          dog.state = 'wag';
          dog.stateTimer = 2.0;
        } else {
          const speed = 0.145;
          dog.nx = clamp(dog.nx + (dx / dist) * speed * dt, 0.14, 0.86);
          dog.ny = clamp(dog.ny + (dy / dist) * speed * dt, 0.24, 0.86);
          dog.dir = dx >= 0 ? 1 : -1;
        }
        return;
      }

      // 5. Leisurely Courtyard Stroll & Organic Idle Behaviors (闲逛 / 躺下 / 打哈欠 / 伸懒腰 / 抖身子 / 追鸡 / 追猫!)
      const dx = dog.targetNx - dog.nx;
      const dy = dog.targetNy - dog.ny;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.025) {
        const speed = 0.072; // Realistic calm rural dog stroll (~0.85 m/s)
        dog.nx += (dx / dist) * speed * dt;
        dog.ny += (dy / dist) * speed * dt;
        dog.dir = dx >= 0 ? 1 : -1;
        dog.state = 'walk';
      } else {
        // Reached patrol waypoint -> choose next lively organic dog behavior!
        const roll = Math.random();
        if (roll < 0.28) {
          // Keep strolling to a new spot
          dog.targetNx = randRange(0.20, 0.82);
          dog.targetNy = randRange(0.32, 0.85);
          dog.state = 'walk';
        } else if (roll < 0.46) {
          // Lie down & nap peacefully
          dog.state = 'rest';
          dog.stateTimer = randRange(8.0, 13.5);
        } else if (roll < 0.58) {
          // Big relaxed yawn (打哈欠)
          dog.state = 'yawn';
          dog.stateTimer = 2.1;
        } else if (roll < 0.70) {
          // Canine play-bow stretch (伸懒腰)
          dog.state = 'stretch';
          dog.stateTimer = 2.3;
        } else if (roll < 0.80) {
          // Full-body shake (抖身子)
          dog.state = 'shake';
          dog.stateTimer = 1.4;
        } else if (roll < 0.91 && this.data.chickens.some(c => c.action !== 'brood')) {
          // Playfully chase a random chicken!
          const pool = this.data.chickens.filter(c => c.action !== 'brood');
          const pick = pool[Math.floor(Math.random() * pool.length)];
          dog.chaseTargetId = pick.id;
          dog.state = 'chase_chicken';
          dog.stateTimer = randRange(3.2, 5.2);
        } else if (this.data.cat && this.data.cat.zone === 'yard') {
          // Playfully chase the courtyard cat!
          dog.state = 'chase_cat';
          dog.stateTimer = randRange(3.2, 5.2);
        } else {
          dog.targetNx = randRange(0.20, 0.82);
          dog.targetNy = randRange(0.32, 0.85);
          dog.state = 'walk';
        }
      }
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GameState;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.gameState = GameState;
  }
})(typeof window !== 'undefined' ? window : globalThis);
