(function (globalScope) {
  'use strict';

  const HOUR_MS = 60 * 60 * 1000;
  const DAY_MS = 24 * HOUR_MS;

  const BREEDS = {
    sanhuang: {
      id: 'sanhuang',
      name: '三黄鸡',
      price: 24,
      adultPrice: 38,
      eggPrice: 12,
      desc: '黄羽黄喙黄脚，皮薄肉嫩，经典农家好鸡。',
      colors: {
        body: '#E8B23A',
        wing: '#D49526',
        belly: '#F6D478',
        tail: '#B56E18',
        comb: '#D83B2D',
        beak: '#F0A820',
        legs: '#E69F22',
        chick: '#FCE166',
        pattern: 'solid'
      }
    },
    wenchang: {
      id: 'wenchang',
      name: '文昌鸡',
      price: 42,
      adultPrice: 68,
      eggPrice: 16,
      desc: '海南名鸡，颈羽金黄微红，体型紧凑机灵。',
      colors: {
        body: '#D68936',
        wing: '#B86422',
        belly: '#F1C67E',
        tail: '#3A312C',
        comb: '#DC3A2B',
        beak: '#E8A534',
        legs: '#DF9B2C',
        chick: '#F7C96B',
        pattern: 'hackle'
      }
    },
    qingyuan: {
      id: 'qingyuan',
      name: '清远麻鸡',
      price: 38,
      adultPrice: 62,
      eggPrice: 15,
      desc: '广东名品，羽带细密褐麻斑，活泼爱刨食。',
      colors: {
        body: '#B2845A',
        wing: '#8C623D',
        belly: '#D8B794',
        tail: '#5A3E28',
        comb: '#D43B2E',
        beak: '#C99B58',
        legs: '#8D8B72',
        chick: '#D9B684',
        pattern: 'speckled'
      }
    },
    taihe: {
      id: 'taihe',
      name: '泰和乌鸡',
      price: 68,
      adultPrice: 108,
      eggPrice: 24,
      desc: '白羽丝毛，乌皮乌喙凤头冠，所产乌鸡蛋身价高。',
      colors: {
        body: '#F7F5EF',
        wing: '#E7E3D8',
        belly: '#FFFFFF',
        tail: '#E5E0D5',
        comb: '#4C3352',
        beak: '#463C4D',
        legs: '#3F3847',
        chick: '#F2EFE6',
        pattern: 'silkie'
      }
    },
    xianju: {
      id: 'xianju',
      name: '仙居鸡',
      price: 50,
      adultPrice: 80,
      eggPrice: 18,
      desc: '浙江高产蛋鸡，身姿轻盈尾羽翘，下蛋勤快。',
      colors: {
        body: '#DF9A3E',
        wing: '#C47727',
        belly: '#F4CE86',
        tail: '#6E421B',
        comb: '#E23D30',
        beak: '#E5A22E',
        legs: '#D99B2B',
        chick: '#F8D474',
        pattern: 'sleek'
      }
    },
    luhua: {
      id: 'luhua',
      name: '汶上芦花鸡',
      price: 56,
      adultPrice: 90,
      eggPrice: 20,
      desc: '山东名鸡，黑白横斑芦花羽，抗病耐寒性情好。',
      colors: {
        body: '#D8D8D6',
        wing: '#3A3D42',
        belly: '#EBEBE8',
        tail: '#2A2D32',
        comb: '#DE392B',
        beak: '#E0A938',
        legs: '#D8A236',
        chick: '#6F7278',
        pattern: 'barred'
      }
    }
  };

  const BREED_LIST = [
    BREEDS.sanhuang,
    BREEDS.wenchang,
    BREEDS.qingyuan,
    BREEDS.taihe,
    BREEDS.xianju,
    BREEDS.luhua
  ];

  const COOP_LEVELS = [
    {
      level: 0,
      id: 'straw_nest',
      name: '草藤鸡窝',
      desc: '草藤编的简陋草窝，不能遮风避雨。',
      baseCapacity: 4,
      happinessBonus: 0,
      rainProof: false,
      price: 0
    },
    {
      level: 1,
      id: 'wood_shed',
      name: '木板鸡棚',
      desc: '结实木板搭建的鸡棚，能挡风遮雨。',
      baseCapacity: 6,
      happinessBonus: 14,
      rainProof: true,
      price: 80
    },
    {
      level: 2,
      id: 'tile_coop',
      name: '青瓦鸡舍',
      desc: '有青瓦房顶和木窗的舒适鸡舍，冬暖夏凉。',
      baseCapacity: 9,
      happinessBonus: 26,
      rainProof: true,
      price: 200
    }
  ];

  const SHOP_UPGRADES = {
    wood_shed: {
      id: 'wood_shed',
      name: '木板鸡棚',
      price: 80,
      desc: '升级草窝为木板鸡棚，遮风避雨，容量+2，幸福+14'
    },
    tile_coop: {
      id: 'tile_coop',
      name: '青瓦房顶鸡舍',
      price: 200,
      desc: '升级为带房顶的中式鸡舍，容量+3，幸福+26'
    },
    ac: {
      id: 'ac',
      name: '恒温空调',
      price: 260,
      desc: '为鸡舍安装恒温空调，四季如春，全群幸福+20'
    },
    expand: {
      id: 'expand',
      name: '扩建鸡舍',
      basePrice: 140,
      maxLevel: 3,
      capBonus: 4,
      desc: '横向扩建鸡舍面积，每次容量+4，减少拥挤'
    },
    second_floor: {
      id: 'second_floor',
      name: '加盖二层',
      price: 320,
      capBonus: 6,
      desc: '青瓦鸡舍加盖二层阁楼，容量+6，幸福+10'
    },
    dog: {
      id: 'dog',
      name: '捡蛋小狗',
      price: 180,
      desc: '聪明田园小狗，自动巡逻捡院子里的鸡蛋，可改名！'
    }
  };

  const FOOD_ITEMS = [
    {
      id: 'flower_seed',
      name: '花种子（3颗）',
      price: 10,
      seedCount: 3,
      happiness: 0,
      desc: '每包得3颗花籽，点击院内空地撒花籽即可种出漂亮野花'
    },
    {
      id: 'grass_seed',
      name: '草籽',
      price: 10,
      happiness: 8,
      desc: '撒在院子里长出青草，鸡群随时可啄食，幸福+8'
    },
    {
      id: 'worm',
      name: '青虫',
      price: 18,
      happiness: 16,
      desc: '肥嫩小青虫，鸡群最爱的零食，吃掉幸福+16'
    },
    {
      id: 'grasshopper',
      name: '蚂蚱',
      price: 25,
      happiness: 24,
      desc: '活蹦乱跳的绿蚂蚱，追逐捕食超开心，幸福+24'
    }
  ];

  const HARVEST = {
    PERSIMMON_PRICE: 8,
    PERSIMMON_MAX_RIPE: 10,
    PERSIMMON_REGROW_MS: 75 * 1000,
    VEGGIE_PRICE: 6,
    VEGGIE_MAX_RIPE: 8,
    VEGGIE_REGROW_MS: 65 * 1000
  };

  const RULES = {
    INITIAL_COINS: 50,
    PASSIVE_COIN_INTERVAL_MS: 60 * 1000,   // 每60秒自动发放农家小院收益
    PASSIVE_COIN_AMOUNT: 5,                // 每次 +5 金币
    PASSIVE_COIN_MAX_OFFLINE: 10,          // 离线最多累计 10 次 (+50 金币)
    FIRST_EGG_MIN_MS: 3 * 60 * 1000,       // 3分钟 ~ 5分钟下第一个蛋
    FIRST_EGG_MAX_MS: 5 * 60 * 1000,
    EGG_INTERVAL_MIN_MS: 4 * 60 * 1000,    // 后续产蛋 4分钟 ~ 8分钟（幸福度越高越快）
    EGG_INTERVAL_MAX_MS: 8 * 60 * 1000,
    HATCH_DURATION_MS: 20 * 60 * 1000,     // 放进鸡窝20分钟孵化出小鸡
    CHICK_GROW_DURATION_MS: 15 * 60 * 1000, // 购买/孵出的小鸡15分钟长成大鸡
    MAX_POOP_ON_YARD: 10,
    MAX_GRASS_PATCHES: 8,
    MAX_BUGS_ON_YARD: 8,
    MAX_FLOWERS_ON_YARD: 40,
    LONG_PRESS_MS: 480,
    SAVE_KEY: 'wo_ai_yang_ji_save_v1',
    WEATHER_CYCLE_MIN_MS: 45 * 1000,       // 随机天气每 45~90 秒变换一次
    WEATHER_CYCLE_MAX_MS: 90 * 1000,
    WEATHER_CYCLE_MS: 60 * 1000
  };

  const Config = {
    HOUR_MS,
    DAY_MS,
    BREEDS,
    BREED_LIST,
    COOP_LEVELS,
    SHOP_UPGRADES,
    FOOD_ITEMS,
    HARVEST,
    RULES
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Config;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.config = Config;
  }
})(typeof window !== 'undefined' ? window : globalThis);
