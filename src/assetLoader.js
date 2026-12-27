(function (globalScope) {
  'use strict';

  // Universal image asset loader compatible with WeChat Mini Game (wx.createImage) & Browser (new Image)
  const ASSET_MANIFEST = {
    bg_portrait: 'assets/bg_portrait.jpg',
    bg_landscape: 'assets/bg_landscape.jpg',
    chicken_sanhuang: 'assets/chicken_sanhuang.png',
    chicken_wenchang: 'assets/chicken_wenchang.png',
    chicken_qingyuan: 'assets/chicken_qingyuan.png',
    chicken_taihe: 'assets/chicken_taihe.png',
    chicken_xianju: 'assets/chicken_xianju.png',
    chicken_luhua: 'assets/chicken_luhua.png',
    chicken_rooster: 'assets/chicken_rooster.png',
    chick_fluffy: 'assets/chick_fluffy.png',
    coop_straw: 'assets/coop_straw.png',
    coop_wood: 'assets/coop_wood.png',
    coop_tile: 'assets/coop_tile.png',
    coop_tile_2f: 'assets/coop_tile_2f.png',
    warehouse: 'assets/warehouse.png',
    dog_rural: 'assets/dog_rural.png',
    egg: 'assets/egg.png',
    grass_tuft: 'assets/grass_tuft.png',
    bug_grasshopper: 'assets/bug_grasshopper.png',
    bug_worm: 'assets/bug_worm.png'
  };

  class AssetManager {
    constructor() {
      this.images = {};
      this.loadedCount = 0;
      this.totalCount = Object.keys(ASSET_MANIFEST).length;
      this.loadAll();
    }

    createImg() {
      if (typeof wx !== 'undefined' && typeof wx.createImage === 'function') {
        return wx.createImage();
      }
      if (typeof Image !== 'undefined') {
        return new Image();
      }
      return null;
    }

    loadAll() {
      for (const key of Object.keys(ASSET_MANIFEST)) {
        const img = this.createImg();
        if (!img) continue;
        img._ready = false;
        img.onload = () => {
          img._ready = true;
          this.loadedCount++;
        };
        img.onerror = () => {
          img._ready = false;
        };
        img.src = ASSET_MANIFEST[key];
        this.images[key] = img;
      }
    }

    get(key) {
      const img = this.images[key];
      if (img && img._ready && img.width > 0 && img.height > 0) {
        return img;
      }
      return null;
    }
  }

  const Assets = { AssetManager, ASSET_MANIFEST };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Assets;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.assets = Assets;
  }
})(typeof window !== 'undefined' ? window : globalThis);
