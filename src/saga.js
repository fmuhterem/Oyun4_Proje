// 2.5D Canvas Saga Map — Oyun_Proje3-style biome world (5,000 levels)
// Winding candy road, 15-level biome zones with unique palettes, procedural
// jelly props, rivers+bridges at zone borders, treasure chests, grand castle.
import { save, claimSagaChest, getActiveSkin, ads } from "./save.js";
import { levelDiff } from "./board.js";
import { DRAGON_SKIN_STYLES, IS_MOBILE_GPU } from "./world.js";
import { t as tr } from "./i18n.js";

// roundRect fallback for older WebViews
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}

export const TOTAL_LEVELS = 5000;
const ZONE_LEN = 15;
const BASE_ZONES = 24;

const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (n, s) => { const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// Path centerline: gentle S-wander, wider than the old 3D map
function pathX(lv) { return Math.sin(lv * 0.46) * 0.52 + Math.sin(lv * 0.19 + 1.3) * 0.30; }

// ---------------------------------------------------------------------------
// 24 base biome archetypes (ported from Oyun_Proje3 impossible_puzzle.js)
// skyMood: 'day' | 'rainbow' | 'stars'
// ---------------------------------------------------------------------------
const ARCH = [
 { skyMood:'rainbow', river:['#c8f8ff','#3dd5f3','#0fb9e8'], skyTop:[102,212,255], skyMid:[184,240,255], skyHor:[240,255,248], sunCol:[255,252,214], hillBack:[122,224,152], hillFront:[86,206,122], grassA:[122,229,130], grassB:[100,214,112], flankL:[84,198,102], flankR:[92,208,110], roadA:[255,156,188], roadB:[255,250,252], roadEdge:[255,255,255], moteCol:'#fff8b8', bridge:'wood', mascot:'default',
   props:['house_strawberry','house_cupcake_pink','house_mushroom_red','bear_waving_pink','bear_sleeping_mint','rock_gumdrop','rock_marshmallow','tree_choco','tree_mint','lollipop_rainbow','arch_gate','cube_stack'] },
 { skyMood:'stars', river:['#e4d4ff','#9b6bff','#5c32c8'], skyTop:[36,24,96], skyMid:[82,56,178], skyHor:[156,118,236], sunCol:[255,242,196], hillBack:[72,52,146], hillFront:[52,36,118], grassA:[94,74,174], grassB:[76,58,154], flankL:[60,44,132], flankR:[68,50,144], roadA:[232,132,218], roadB:[248,240,255], roadEdge:[255,232,164], moteCol:'#ffd875', bridge:'crystal', mascot:'wizard',
   props:['house_grape','house_mushroom_blue','house_pagoda','bear_waving_blue','bear_royal_gold','rock_crystal','rock_berry','spire_crystal','lantern','tree_violet','mushroom'] },
 { skyMood:'rainbow', river:['#ffe0ef','#ff82b8','#e83e8c'], skyTop:[255,168,208], skyMid:[255,214,234], skyHor:[255,244,250], sunCol:[255,245,205], hillBack:[255,156,196], hillFront:[240,118,168], grassA:[255,176,206], grassB:[246,154,190], flankL:[232,130,172], flankR:[242,140,180], roadA:[116,232,202], roadB:[255,252,254], roadEdge:[255,255,255], moteCol:'#ffd4eb', bridge:'berry', mascot:'default',
   props:['house_strawberry','house_cupcake_pink','house_pagoda','bear_waving_pink','bear_dancing_orange','rock_marshmallow','rock_berry','fountain','tree_sakura','tree_berry','lollipop_rainbow','arch_gate'] },
 { skyMood:'stars', river:['#c2f8ff','#00d2ff','#6c5ce7'], skyTop:[20,16,68], skyMid:[58,34,136], skyHor:[128,62,188], sunCol:[255,168,240], hillBack:[76,38,136], hillFront:[52,24,106], grassA:[74,48,144], grassB:[58,34,126], flankL:[44,24,104], flankR:[52,30,116], roadA:[0,218,242], roadB:[248,242,255], roadEdge:[255,126,226], moteCol:'#7ef9ff', bridge:'crystal', mascot:'ninja',
   props:['house_grape','house_igloo','house_mushroom_blue','bear_waving_blue','bear_waving_pink','rock_crystal','rock_berry','lantern','spire_crystal','fountain','tree_violet'] },
 { skyMood:'day', river:['#fff6c2','#ffd15c','#f5a623'], skyTop:[124,200,255], skyMid:[255,226,178], skyHor:[255,245,216], sunCol:[255,240,170], hillBack:[244,196,112], hillFront:[232,168,76], grassA:[245,202,108], grassB:[232,184,86], flankL:[216,162,68], flankR:[224,172,78], roadA:[255,148,168], roadB:[255,249,240], roadEdge:[255,252,242], moteCol:'#ffe57f', bridge:'caramel', mascot:'royal_chef',
   props:['house_honey','house_windmill','house_cupcake_choco','bear_royal_gold','bear_chef_berry','rock_caramel','rock_gumdrop','tree_choco','tree_citrus','pillar','cube_stack','lollipop_pink'] },
 { skyMood:'stars', river:['#f0e4ff','#b484ff','#6d38d8'], skyTop:[46,32,118], skyMid:[104,76,196], skyHor:[178,148,246], sunCol:[255,246,204], hillBack:[102,74,178], hillFront:[76,50,152], grassA:[116,90,194], grassB:[94,70,174], flankL:[74,52,152], flankR:[84,60,164], roadA:[255,156,214], roadB:[255,250,255], roadEdge:[255,238,176], moteCol:'#fff3b0', bridge:'royal', mascot:'wizard',
   props:['house_grape','house_pagoda','castle_tower','bear_royal_gold','bear_waving_blue','rock_crystal','rock_marshmallow','lantern','tree_violet','tree_sakura','spire_crystal'] },
 { skyMood:'rainbow', river:['#dcfffb','#48e8d8','#00b8a9'], skyTop:[82,218,245], skyMid:[172,248,246], skyHor:[234,255,252], sunCol:[255,255,228], hillBack:[108,228,210], hillFront:[72,208,188], grassA:[112,236,206], grassB:[88,220,188], flankL:[68,198,170], flankR:[80,210,182], roadA:[255,134,178], roadB:[255,255,255], roadEdge:[255,255,255], moteCol:'#b8fff4', bridge:'mint', mascot:'ninja',
   props:['house_mint','house_igloo','house_windmill','bear_sleeping_mint','bear_waving_blue','rock_crystal','rock_berry','fountain','lollipop_mint','tree_palm','cube_stack'] },
 { skyMood:'stars', river:['#e8d8ff','#8f5bff','#49209c'], skyTop:[24,18,74], skyMid:[66,40,148], skyHor:[142,96,216], sunCol:[255,236,162], hillBack:[66,42,134], hillFront:[46,26,104], grassA:[82,58,154], grassB:[64,42,134], flankL:[48,30,114], flankR:[56,36,124], roadA:[244,178,96], roadB:[250,242,255], roadEdge:[255,224,140], moteCol:'#ffe082', bridge:'royal', mascot:'wizard',
   props:['castle_tower','house_grape','house_pagoda','bear_royal_gold','bear_waving_blue','rock_crystal','lantern','spire_crystal','tree_violet','arch_gate'] },
 { skyMood:'day', river:['#f5d8b8','#c68248','#7c4218'], skyTop:[136,196,246], skyMid:[238,218,202], skyHor:[255,238,224], sunCol:[255,244,205], hillBack:[178,126,92], hillFront:[148,96,66], grassA:[196,144,104], grassB:[176,122,84], flankL:[152,100,66], flankR:[164,110,74], roadA:[255,158,186], roadB:[255,248,238], roadEdge:[255,252,245], moteCol:'#ffd8a8', bridge:'wood', mascot:'royal_chef',
   props:['house_cupcake_choco','house_honey','house_strawberry','bear_chef_berry','bear_royal_gold','rock_caramel','rock_marshmallow','tree_choco','cube_stack','lollipop_pink','arch_gate'] },
 { skyMood:'stars', river:['#dff8ff','#6ecbff','#2b8ef2'], skyTop:[32,68,148], skyMid:[78,134,218], skyHor:[164,216,255], sunCol:[240,252,255], hillBack:[92,148,224], hillFront:[62,118,204], grassA:[116,178,242], grassB:[92,154,228], flankL:[74,134,212], flankR:[84,144,220], roadA:[142,126,255], roadB:[248,252,255], roadEdge:[255,255,255], moteCol:'#d8f8ff', bridge:'crystal', mascot:'wizard',
   props:['house_igloo','house_mushroom_blue','house_mint','bear_waving_blue','bear_sleeping_mint','rock_crystal','rock_berry','spire_crystal','fountain','tree_violet','lollipop_mint'] },
 { skyMood:'rainbow', river:['#ffe4f4','#ff9ed4','#e65ca8'], skyTop:[132,208,255], skyMid:[248,214,242], skyHor:[255,242,248], sunCol:[255,250,224], hillBack:[244,172,210], hillFront:[226,138,186], grassA:[168,236,174], grassB:[144,222,152], flankL:[124,206,136], flankR:[136,214,146], roadA:[255,148,196], roadB:[255,250,253], roadEdge:[255,255,255], moteCol:'#ffcce6', bridge:'berry', mascot:'ninja',
   props:['house_pagoda','house_strawberry','house_cupcake_pink','bear_waving_pink','bear_royal_gold','rock_marshmallow','rock_gumdrop','tree_sakura','lantern','flower','lollipop_pink'] },
 { skyMood:'stars', river:['#d2f0ff','#7b68ee','#3a2496'], skyTop:[18,22,72], skyMid:[48,48,144], skyHor:[126,112,218], sunCol:[238,244,255], hillBack:[56,58,138], hillFront:[38,40,110], grassA:[72,74,162], grassB:[56,58,142], flankL:[42,44,120], flankR:[50,52,132], roadA:[168,140,255], roadB:[246,246,255], roadEdge:[180,238,255], moteCol:'#c8f0ff', bridge:'crystal', mascot:'wizard',
   props:['house_grape','castle_tower','house_mushroom_blue','bear_waving_blue','bear_royal_gold','rock_crystal','lantern','spire_crystal','fountain','tree_violet'] },
 { skyMood:'day', river:['#fff0c2','#ffae42','#ff7722'], skyTop:[98,204,255], skyMid:[190,242,255], skyHor:[255,246,224], sunCol:[255,248,198], hillBack:[148,230,138], hillFront:[110,208,114], grassA:[142,224,108], grassB:[120,206,88], flankL:[98,188,76], flankR:[112,198,86], roadA:[255,156,96], roadB:[255,252,244], roadEdge:[255,255,255], moteCol:'#fff59d', bridge:'wood', mascot:'brawler',
   props:['house_citrus','house_windmill','house_mushroom_red','bear_dancing_orange','bear_chef_berry','rock_gumdrop','rock_caramel','tree_citrus','tree_palm','cube_stack','lollipop_rainbow'] },
 { skyMood:'stars', river:['#ffd6f0','#d946ef','#701a75'], skyTop:[28,12,58], skyMid:[78,24,116], skyHor:[164,54,162], sunCol:[255,196,238], hillBack:[88,28,112], hillFront:[62,18,86], grassA:[94,40,126], grassB:[74,28,104], flankL:[56,20,84], flankR:[66,24,96], roadA:[255,92,188], roadB:[255,242,252], roadEdge:[126,248,255], moteCol:'#ff9ce8', bridge:'berry', mascot:'ninja',
   props:['house_pagoda','house_grape','castle_tower','bear_waving_pink','bear_waving_blue','rock_crystal','lantern','spire_crystal','tree_violet','tree_berry'] },
 { skyMood:'day', river:['#fff2cc','#ffb84d','#ff6b35'], skyTop:[255,126,118], skyMid:[255,186,128], skyHor:[255,234,178], sunCol:[255,244,176], hillBack:[248,154,96], hillFront:[228,122,72], grassA:[252,184,96], grassB:[238,162,74], flankL:[218,138,56], flankR:[228,150,64], roadA:[255,108,142], roadB:[255,248,236], roadEdge:[255,252,240], moteCol:'#ffe082', bridge:'caramel', mascot:'brawler',
   props:['house_citrus','house_pagoda','house_cupcake_choco','bear_dancing_orange','bear_royal_gold','rock_caramel','rock_gumdrop','tree_palm','tree_citrus','pillar','cube_stack'] },
 { skyMood:'stars', river:['#e8d4ff','#a855f7','#581c87'], skyTop:[26,14,64], skyMid:[70,32,138], skyHor:[148,88,214], sunCol:[255,234,178], hillBack:[72,38,132], hillFront:[52,24,102], grassA:[86,52,148], grassB:[68,38,128], flankL:[52,26,106], flankR:[60,32,118], roadA:[246,188,88], roadB:[250,242,255], roadEdge:[255,222,130], moteCol:'#fde047', bridge:'royal', mascot:'wizard',
   props:['castle_tower','house_grape','house_mushroom_blue','bear_royal_gold','bear_waving_blue','rock_crystal','lantern','spire_crystal','tree_violet','pillar'] },
 { skyMood:'day', river:['#ffeed0','#f6b93b','#d68910'], skyTop:[255,186,128], skyMid:[255,222,174], skyHor:[255,246,222], sunCol:[255,236,160], hillBack:[228,174,108], hillFront:[206,146,78], grassA:[234,184,116], grassB:[216,162,94], flankL:[196,142,76], flankR:[208,152,84], roadA:[255,134,110], roadB:[255,248,232], roadEdge:[255,250,236], moteCol:'#ffe082', bridge:'caramel', mascot:'royal_chef',
   props:['house_cupcake_choco','house_honey','house_windmill','bear_chef_berry','bear_royal_gold','rock_caramel','rock_marshmallow','tree_choco','tree_citrus','pillar','arch_gate'] },
 { skyMood:'stars', river:['#c8f6ff','#5ce1e6','#6c4cff'], skyTop:[16,26,74], skyMid:[38,76,142], skyHor:[108,172,208], sunCol:[230,255,246], hillBack:[48,78,136], hillFront:[34,56,112], grassA:[62,94,158], grassB:[48,76,138], flankL:[36,60,118], flankR:[42,68,128], roadA:[226,132,255], roadB:[246,252,255], roadEdge:[156,255,232], moteCol:'#a7f3d0', bridge:'royal', mascot:'wizard',
   props:['castle_tower','house_igloo','house_pagoda','bear_waving_blue','bear_royal_gold','rock_crystal','lantern','spire_crystal','fountain','arch_gate'] },
 { skyMood:'day', river:['#d2fff0','#42e8a8','#16b87c'], skyTop:[72,210,248], skyMid:[166,244,232], skyHor:[240,255,236], sunCol:[255,248,185], hillBack:[92,216,136], hillFront:[58,194,108], grassA:[94,224,132], grassB:[72,206,112], flankL:[54,186,96], flankR:[66,198,106], roadA:[255,102,138], roadB:[255,248,250], roadEdge:[232,255,234], moteCol:'#ff9ebb', bridge:'mint', mascot:'brawler',
   props:['house_mint','house_mushroom_red','house_cupcake_pink','bear_sleeping_mint','bear_dancing_orange','rock_gumdrop','rock_berry','tree_palm','tree_berry','cube_stack','mushroom'] },
 { skyMood:'rainbow', river:['#ffd8e8','#ff66a3','#c91868'], skyTop:[242,148,196], skyMid:[255,198,226], skyHor:[255,238,246], sunCol:[255,248,218], hillBack:[236,128,176], hillFront:[212,92,146], grassA:[134,226,158], grassB:[110,208,136], flankL:[90,188,116], flankR:[102,198,126], roadA:[255,108,162], roadB:[255,248,252], roadEdge:[255,255,255], moteCol:'#ffd4e8', bridge:'berry', mascot:'default',
   props:['house_cupcake_pink','house_strawberry','castle_tower','bear_waving_pink','bear_chef_berry','rock_gumdrop','rock_marshmallow','tree_sakura','tree_berry','flower','arch_gate'] },
 { skyMood:'stars', river:['#d8fcff','#22d3ee','#4f46e5'], skyTop:[16,20,66], skyMid:[44,54,148], skyHor:[108,128,228], sunCol:[240,250,255], hillBack:[52,64,146], hillFront:[34,44,116], grassA:[68,82,168], grassB:[52,64,146], flankL:[40,50,124], flankR:[46,56,136], roadA:[56,232,255], roadB:[248,252,255], roadEdge:[216,180,254], moteCol:'#a5f3fc', bridge:'crystal', mascot:'ninja',
   props:['castle_tower','house_igloo','house_grape','bear_royal_gold','bear_waving_blue','rock_crystal','lantern','spire_crystal','fountain','arch_gate'] },
 { skyMood:'rainbow', river:['#fffee0','#ffe866','#f9c722'], skyTop:[82,202,255], skyMid:[184,242,255], skyHor:[255,254,218], sunCol:[255,252,170], hillBack:[238,226,112], hillFront:[216,204,76], grassA:[236,232,116], grassB:[218,214,90], flankL:[196,192,70], flankR:[208,204,80], roadA:[255,144,174], roadB:[255,255,248], roadEdge:[255,255,255], moteCol:'#ffffff', bridge:'caramel', mascot:'default',
   props:['house_windmill','house_honey','house_citrus','bear_dancing_orange','bear_royal_gold','rock_gumdrop','rock_caramel','fountain','tree_palm','tree_citrus','lollipop_mint'] },
 { skyMood:'stars', river:['#e8d8ff','#8b5cf6','#3b0764'], skyTop:[22,12,58], skyMid:[64,34,132], skyHor:[144,92,216], sunCol:[255,240,182], hillBack:[68,38,136], hillFront:[48,24,108], grassA:[82,52,152], grassB:[64,36,132], flankL:[48,24,110], flankR:[56,30,122], roadA:[255,126,196], roadB:[252,246,255], roadEdge:[255,228,144], moteCol:'#fde68a', bridge:'royal', mascot:'wizard',
   props:['castle_tower','house_pagoda','house_grape','bear_royal_gold','bear_waving_pink','rock_crystal','lantern','fountain','arch_gate','pillar','spire_crystal'] },
 { skyMood:'day', river:['#d2ffff','#2ce0e8','#00a8cc'], skyTop:[56,196,255], skyMid:[146,236,255], skyHor:[232,255,250], sunCol:[255,252,202], hillBack:[112,226,184], hillFront:[76,204,158], grassA:[248,224,156], grassB:[234,206,132], flankL:[216,186,112], flankR:[226,196,122], roadA:[58,214,202], roadB:[255,252,244], roadEdge:[255,255,255], moteCol:'#fff9c4', bridge:'wood', mascot:'brawler',
   props:['house_mint','house_windmill','house_citrus','bear_sleeping_mint','bear_dancing_orange','rock_caramel','rock_berry','fountain','tree_palm','tree_citrus','lollipop_mint'] }
];

const PREFIX_KEYS = ['zp0','zp1','zp2','zp3','zp4','zp5','zp6','zp7','zp8','zp9','zp10','zp11','zp12','zp13','zp14','zp15'];
const MASCOT_POOL = ['default','royal_chef','brawler','ninja','wizard','web_weaver','arc_titan','storm_lord','chrono_sage'];
const BRIDGE_POOL = ['wood','caramel','mint','berry','crystal','royal'];
const EXTRA_PROPS = ['house_strawberry','house_honey','house_mint','house_grape','house_citrus','house_cupcake_pink','house_cupcake_choco','house_mushroom_red','house_mushroom_blue','house_windmill','house_pagoda','house_igloo','castle_tower','bear_waving_pink','bear_waving_blue','bear_royal_gold','bear_sleeping_mint','bear_dancing_orange','bear_chef_berry','rock_gumdrop','rock_marshmallow','rock_crystal','rock_caramel','rock_berry','cube_stack','fountain','arch_gate','tree_mint','tree_berry','tree_citrus','tree_violet','tree_choco','tree_palm','tree_sakura','lollipop_pink','lollipop_mint','lollipop_rainbow','spire_crystal','lantern','flower','mushroom','pillar'];

function shiftHueRGB(rgb, deg) {
  let r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) * 0.5;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  h = (((h + deg / 360) % 1) + 1) % 1;
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [Math.round(hue2rgb(p, q, h + 1 / 3) * 255), Math.round(hue2rgb(p, q, h) * 255), Math.round(hue2rgb(p, q, h - 1 / 3) * 255)];
}
const shiftCss = (hex, deg) => { const n = parseInt(hex.slice(1), 16); return rgb(shiftHueRGB([(n >> 16) & 255, (n >> 8) & 255, n & 255], deg)); };
const _zoneCache = new Map();
function getZone(zi) {
  zi = Math.max(0, zi | 0);
  if (_zoneCache.has(zi)) return _zoneCache.get(zi);
  const base = ARCH[zi % BASE_ZONES];
  let z;
  if (zi < BASE_ZONES) {
    z = { ...base, props: base.props.slice() };
  } else {
    const cycle = Math.floor(zi / BASE_ZONES);
    const hueShift = (cycle * 137.508 + (zi % 7) * 19) % 360;
    const skyShift = (hueShift * 0.45) % 360;
    const prefIdx = (zi * 5 + cycle * 3) % PREFIX_KEYS.length;
    const moodPick = (zi % 2 === 1) ? 'stars' : ((zi % 4 === 0) ? 'rainbow' : 'day');
    const customProps = base.props.slice(0, 7);
    customProps.push(EXTRA_PROPS[(zi * 7 + cycle * 3) % EXTRA_PROPS.length]);
    customProps.push(EXTRA_PROPS[(zi * 11 + cycle * 5 + 4) % EXTRA_PROPS.length]);
    customProps.push(EXTRA_PROPS[(zi * 13 + cycle * 7 + 9) % EXTRA_PROPS.length]);
    const rBase = shiftHueRGB([60, 212, 240], (zi * 53) % 360);
    const rLo = [Math.max(10, rBase[0] - 45), Math.max(10, rBase[1] - 45), Math.max(10, rBase[2] - 45)];
    const rHi = [Math.min(255, rBase[0] + 115), Math.min(255, rBase[1] + 115), Math.min(255, rBase[2] + 115)];
    z = {
      icon: '', prefixKey: PREFIX_KEYS[prefIdx], skyMood: moodPick,
      river: [rgb(rHi), rgb(rBase), rgb(rLo)],
      skyTop: moodPick === 'stars' ? shiftHueRGB([26, 18, 76], skyShift * 0.35) : shiftHueRGB(base.skyTop, skyShift),
      skyMid: moodPick === 'stars' ? shiftHueRGB([72, 42, 152], skyShift * 0.35) : shiftHueRGB(base.skyMid, skyShift),
      skyHor: moodPick === 'stars' ? shiftHueRGB([148, 98, 222], skyShift * 0.35) : shiftHueRGB(base.skyHor, skyShift * 0.6),
      sunCol: base.sunCol, hillBack: shiftHueRGB(base.hillBack, hueShift), hillFront: shiftHueRGB(base.hillFront, hueShift),
      grassA: shiftHueRGB(base.grassA, hueShift), grassB: shiftHueRGB(base.grassB, hueShift),
      flankL: shiftHueRGB(base.flankL, hueShift), flankR: shiftHueRGB(base.flankR, hueShift),
      roadA: shiftHueRGB(base.roadA, (hueShift + 150) % 360), roadB: base.roadB, roadEdge: base.roadEdge,
      moteCol: base.moteCol, bridge: BRIDGE_POOL[(zi + cycle * 2) % BRIDGE_POOL.length],
      mascot: MASCOT_POOL[(zi * 3 + cycle) % MASCOT_POOL.length], props: customProps
    };
  }
  if (_zoneCache.size > 48) _zoneCache.clear();
  _zoneCache.set(zi, z);
  return z;
}
const zoneOf = lv => getZone(Math.floor((lv - 1) / ZONE_LEN));
function zoneName(lv) {
  const zi = Math.floor((lv - 1) / ZONE_LEN);
  const z = getZone(zi);
  const base = tr(`zn${zi % BASE_ZONES}`);
  if (z.prefixKey) return `${tr(z.prefixKey)} ${base}`;
  return base;
}
// Smoothly blended theme for the sky/ground (focus zone <-> next zone)
function themeAt(flv) {
  const zi = Math.max(0, Math.floor((flv - 1) / ZONE_LEN));
  const frac = clamp(((flv - 1) % ZONE_LEN) / ZONE_LEN, 0, 1);
  const e = frac * frac * (3 - 2 * frac);
  const a = getZone(zi), b = getZone(zi + 1);
  const mix = (x, y) => [Math.round(lerp(x[0], y[0], e)), Math.round(lerp(x[1], y[1], e)), Math.round(lerp(x[2], y[2], e))];
  return {
    skyTop: mix(a.skyTop, b.skyTop), skyMid: mix(a.skyMid, b.skyMid), skyHor: mix(a.skyHor, b.skyHor),
    hillBack: mix(a.hillBack, b.hillBack), hillFront: mix(a.hillFront, b.hillFront),
    grassA: mix(a.grassA, b.grassA), grassB: mix(a.grassB, b.grassB),
    flankL: mix(a.flankL, b.flankL), flankR: mix(a.flankR, b.flankR),
    roadA: mix(a.roadA, b.roadA), roadEdge: a.roadEdge, roadB: a.roadB, moteCol: a.moteCol,
    mood: frac < 0.5 ? a.skyMood : b.skyMood,
    river: frac < 0.5 ? a.river : b.river,
    sunCol: a.sunCol
  };
}

// ---------------------------------------------------------------------------
// Procedural prop painters — each draws with base at (x,y), height ~ s px
// ---------------------------------------------------------------------------
const PROP_W = { house: 1.5, castle_tower: 1.1, bear: 0.85, tree: 1.25, rock: 0.7, lollipop: 0.8, arch: 1.3, lantern: 0.55, mushroom: 0.6, fountain: 1.0, flower: 0.4, spire: 0.9, cube: 0.6, pillar: 1.0 };
function propBaseW(name) {
  for (const k in PROP_W) if (name.startsWith(k)) return PROP_W[k];
  return 0.8;
}
function propDraw(ctx, name, x, y, s, th, t) {
  // s = full height in px — richer candy-jelly prop painters
  ctx.save();
  ctx.translate(x, y);
  const u = s / 100;
  const shade = (c, f) => `rgb(${Math.min(255, c[0] * f) | 0},${Math.min(255, c[1] * f) | 0},${Math.min(255, c[2] * f) | 0})`;
  const hex2rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const ell = (cx, cy, rx, ry, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
  const ellG = (cx, cy, rx, ry, c0, c1) => { const g = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
  const rr = (cx, cy, w, h, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, r); ctx.fill(); };
  const rrG = (cx, cy, w, h, r, c0, c1) => { const g = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, r); ctx.fill(); };
  const tri = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
  const glow = (cx, cy, r, col) => { const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); };
  // soft contact shadow
  ctx.fillStyle = 'rgba(45,20,5,.20)';
  ctx.beginPath(); ctx.ellipse(0, 2 * u, 40 * u, 10 * u, 0, 0, 7); ctx.fill();

  const G = th.grassA, GB = th.grassB;

  if (name.startsWith('house') || name === 'castle_tower') {
    const wall = name.includes('choco') ? '#9a6a3d' : name.includes('mint') ? '#c8f2ea' : name.includes('grape') ? '#d3c0f5' : name.includes('citrus') ? '#ffedb0' : name.includes('honey') ? '#ffd98a' : name.includes('igloo') ? '#f2f8ff' : name.includes('pagoda') ? '#ffb0cf' : name.includes('windmill') ? '#f9e8bc' : '#ffeccb';
    const wallD = shade(hex2rgb(wall), 0.86);
    const roof = name.includes('strawberry') ? '#ff4d72' : name.includes('cupcake_pink') ? '#ff7fc0' : name.includes('cupcake_choco') ? '#5e3419' : name.includes('mushroom_red') ? '#ff4040' : name.includes('mushroom_blue') ? '#3d8fff' : name.includes('grape') ? '#7c4dff' : name.includes('mint') ? '#1fc4ae' : name.includes('honey') ? '#e07f00' : name.includes('citrus') ? '#ff9500' : name.includes('igloo') ? '#7db9ff' : name.includes('pagoda') ? '#d63a70' : name.includes('windmill') ? '#b03024' : name.includes('choco') ? '#3d2412' : '#ff5d80';
    const roofD = shade(hex2rgb(roof), 0.78);
    const w = 62 * u, h = 46 * u;
    // wall with vertical gradient + outline
    rrG(0, -h / 2, w, h, 9 * u, wall, wallD);
    ctx.strokeStyle = 'rgba(90,40,10,.35)'; ctx.lineWidth = 2.4 * u;
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 9 * u); ctx.stroke();
    // icing drip along roofline
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = -3; i <= 3; i++) {
      const dx = i * (w / 7.5);
      ctx.beginPath(); ctx.arc(dx, -h / 2 + 2 * u, (5 + (i % 2 ? 2 : 0)) * u, 0, Math.PI); ctx.fill();
    }
    // roof with gradient + scalloped edge
    const rg = ctx.createLinearGradient(0, -h - 30 * u, 0, -h / 2);
    rg.addColorStop(0, roof); rg.addColorStop(1, roofD);
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(-w * 0.66, -h / 2); ctx.lineTo(0, -h - 28 * u); ctx.lineTo(w * 0.66, -h / 2);
    ctx.quadraticCurveTo(w * 0.4, -h / 2 - 8 * u, w * 0.18, -h / 2); ctx.quadraticCurveTo(0, -h / 2 - 12 * u, -w * 0.18, -h / 2);
    ctx.quadraticCurveTo(-w * 0.4, -h / 2 - 8 * u, -w * 0.66, -h / 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,15,30,.4)'; ctx.lineWidth = 2 * u; ctx.stroke();
    // door + windows with glow
    rr(0, -h * 0.26, 15 * u, 21 * u, 6 * u, '#6e3d1c');
    rr(0, -h * 0.26, 15 * u, 21 * u, 6 * u, 'rgba(255,220,150,.18)');
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(4 * u, -h * 0.26, 2 * u, 0, 7); ctx.fill();
    [-1, 1].forEach(s => {
      glow(s * w * 0.27, -h * 0.62, 12 * u, 'rgba(255,230,140,.55)');
      ell(s * w * 0.27, -h * 0.62, 7.5 * u, 7.5 * u, '#ffe9a8');
      ctx.strokeStyle = 'rgba(90,40,10,.4)'; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.arc(s * w * 0.27, -h * 0.62, 7.5 * u, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * w * 0.27, -h * 0.62 - 7.5 * u); ctx.lineTo(s * w * 0.27, -h * 0.62 + 7.5 * u); ctx.stroke();
    });
    if (name === 'castle_tower') {
      rrG(0, -h - 34 * u, 18 * u, 34 * u, 5 * u, wall, wallD);
      tri([-13 * u, -h - 62 * u, 0, -h - 88 * u, 13 * u, -h - 62 * u], roof);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(0, -h - 88 * u); ctx.lineTo(0, -h - 110 * u); ctx.stroke();
      tri([0, -h - 110 * u, 24 * u, -h - 103 * u, 0, -h - 96 * u], '#ffd24a');
      glow(0, -h - 40 * u, 14 * u, 'rgba(255,220,140,.5)');
      ell(0, -h - 40 * u, 4.5 * u, 6 * u, '#ffe9a8');
    }
    if (name.includes('windmill')) {
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 4 * u;
      const wa = t * 0.8;
      for (let i = 0; i < 4; i++) {
        const a = wa + i * Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(0, -h - 30 * u); ctx.lineTo(Math.cos(a) * 26 * u, -h - 30 * u + Math.sin(a) * 26 * u); ctx.stroke();
      }
    }
  } else if (name.startsWith('bear')) {
    const col = name.includes('pink') ? '#ff9ec4' : name.includes('blue') ? '#8ecfff' : name.includes('gold') || name.includes('royal') ? '#ffd76a' : name.includes('mint') ? '#9bf5d8' : name.includes('orange') || name.includes('dancing') ? '#ffb877' : name.includes('chef') ? '#ffc4a3' : '#ffb9cf';
    const c = hex2rgb(col);
    const earIn = shade(c, 0.72);
    const snout = '#ffe4c8';
    // ears with inner
    ell(-27 * u, -60 * u, 13 * u, 13 * u, col); ell(27 * u, -60 * u, 13 * u, 13 * u, col);
    ell(-27 * u, -60 * u, 6.5 * u, 6.5 * u, earIn); ell(27 * u, -60 * u, 6.5 * u, 6.5 * u, earIn);
    // body gradient
    ellG(0, -48 * u, 36 * u, 34 * u, shade(c, 1.12), shade(c, 0.9));
    // head
    ellG(0, -72 * u, 25 * u, 22 * u, shade(c, 1.1), shade(c, 0.92));
    // muzzle
    ellG(0, -62 * u, 15 * u, 11 * u, snout, shade(hex2rgb(snout), 0.9));
    // eyes
    if (name.includes('sleeping')) {
      ctx.strokeStyle = '#4a2c20'; ctx.lineWidth = 3.2 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-9 * u, -74 * u, 5.5 * u, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.beginPath(); ctx.arc(9 * u, -74 * u, 5.5 * u, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.font = `${Math.round(11 * u)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('💤', 20 * u, -88 * u);
    } else {
      ell(-10 * u, -75 * u, 5 * u, 6 * u, '#fff'); ell(10 * u, -75 * u, 5 * u, 6 * u, '#fff');
      ell(-9.5 * u, -75 * u, 2.8 * u, 3.4 * u, '#2a1a12'); ell(10.5 * u, -75 * u, 2.8 * u, 3.4 * u, '#2a1a12');
      ell(-10.5 * u, -76.5 * u, 1.2 * u, 1.4 * u, '#fff'); ell(9.5 * u, -76.5 * u, 1.2 * u, 1.4 * u, '#fff');
    }
    // nose + mouth
    ell(0, -66 * u, 4.6 * u, 3.6 * u, '#4a2c20');
    ctx.strokeStyle = '#4a2c20'; ctx.lineWidth = 2.2 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -61 * u, 6 * u, 0.4, Math.PI - 0.4); ctx.stroke();
    // blush
    ctx.fillStyle = 'rgba(255,120,150,.4)';
    ctx.beginPath(); ctx.arc(-17 * u, -64 * u, 4.5 * u, 0, 7); ctx.arc(17 * u, -64 * u, 4.5 * u, 0, 7); ctx.fill();
    // accessories
    if (name.includes('chef')) {
      rr(-17 * u, -92 * u, 34 * u, 17 * u, 7 * u, '#fff');
      rr(-24 * u, -105 * u, 13 * u, 15 * u, 6 * u, '#fff'); rr(11 * u, -105 * u, 13 * u, 15 * u, 6 * u, '#fff');
      ctx.fillStyle = 'rgba(200,200,220,.35)'; ctx.beginPath(); ctx.arc(-10 * u, -96 * u, 3 * u, 0, 7); ctx.arc(6 * u, -90 * u, 2.4 * u, 0, 7); ctx.fill();
    }
    if (name.includes('royal')) {
      tri([-19 * u, -88 * u, -19 * u, -107 * u, -9 * u, -95 * u], '#ffd24a');
      tri([0, -88 * u, 0, -111 * u, 10 * u, -95 * u], '#ffd24a');
      tri([19 * u, -88 * u, 19 * u, -107 * u, 9 * u, -95 * u], '#ffd24a');
      rr(-21 * u, -90 * u, 42 * u, 8 * u, 3 * u, '#ffd24a');
      ell(-14 * u, -99 * u, 2.6 * u, 2.6 * u, '#ff4d6a'); ell(0, -103 * u, 2.6 * u, 2.6 * u, '#3d8fff'); ell(14 * u, -99 * u, 2.6 * u, 2.6 * u, '#3ddc84');
    }
    if (name.includes('waving') || name.includes('dancing')) {
      // raised paw
      ell(30 * u, -78 * u, 8 * u, 11 * u, col);
      ell(33 * u, -90 * u, 5 * u, 5 * u, shade(c, 1.1));
    }
  } else if (name.startsWith('tree')) {
    const fol = name.includes('choco') ? '#8a5a2e' : name.includes('mint') ? '#54e0c0' : name.includes('berry') ? '#ff8fc0' : name.includes('citrus') ? '#86d84f' : name.includes('violet') ? '#ab7ef5' : name.includes('palm') ? '#43b968' : name.includes('sakura') ? '#ffbfe0' : '#5fce74';
    const fc = hex2rgb(fol);
    // trunk
    rrG(-5 * u, -26 * u, 11 * u, 30 * u, 4 * u, '#9a6234', '#6e421f');
    // canopy: 3 overlapping gradient blobs
    ellG(0, -56 * u, 32 * u, 28 * u, shade(fc, 1.15), shade(fc, 0.85));
    ellG(-19 * u, -68 * u, 19 * u, 16 * u, shade(fc, 1.22), shade(fc, 0.95));
    ellG(19 * u, -66 * u, 17 * u, 14 * u, shade(fc, 1.1), shade(fc, 0.9));
    // highlights + fruit dots
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.beginPath(); ctx.ellipse(-8 * u, -72 * u, 10 * u, 6 * u, -0.4, 0, 7); ctx.fill();
    if (name.includes('sakura') || name.includes('berry')) {
      for (let i = 0; i < 4; i++) ell((hash(i, 3) - 0.5) * 44 * u, -50 * u - hash(i, 5) * 26 * u, 3.4 * u, 3.4 * u, '#fff0f6');
    }
    if (name.includes('citrus') || name.includes('palm')) {
      for (let i = 0; i < 3; i++) ell((hash(i, 7) - 0.5) * 40 * u, -52 * u - hash(i, 9) * 24 * u, 4 * u, 4 * u, '#ffb03a');
    }
  } else if (name.startsWith('rock')) {
    const col = name.includes('crystal') ? '#cfeaff' : name.includes('caramel') ? '#d99a55' : name.includes('berry') ? '#e5a0bc' : name.includes('marshmallow') ? '#fff8f0' : '#ff9ec4';
    const c = hex2rgb(col);
    ellG(0, -14 * u, 36 * u, 21 * u, shade(c, 1.12), shade(c, 0.88));
    ellG(-24 * u, -10 * u, 19 * u, 14 * u, shade(c, 1.2), shade(c, 0.95));
    ellG(25 * u, -9 * u, 17 * u, 12 * u, shade(c, 1.05), shade(c, 0.85));
    // facet lines
    ctx.strokeStyle = 'rgba(90,50,30,.28)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(-14 * u, -26 * u); ctx.lineTo(-4 * u, -8 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16 * u, -22 * u); ctx.lineTo(8 * u, -6 * u); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.ellipse(-10 * u, -24 * u, 9 * u, 4 * u, -0.3, 0, 7); ctx.fill();
    if (name.includes('crystal')) {
      glow(0, -40 * u, 30 * u, 'rgba(180,230,255,.6)');
      tri([-9 * u, -30 * u, 0, -56 * u, 9 * u, -30 * u], '#f0faff');
      tri([10 * u, -26 * u, 18 * u, -46 * u, 26 * u, -24 * u], '#d8f0ff');
      tri([-26 * u, 0, -24 * u, -28 * u, -13 * u, -9 * u], '#d8f0ff');
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.moveTo(0, -56 * u); ctx.lineTo(0, -30 * u); ctx.stroke();
    }
  } else if (name.startsWith('lollipop')) {
    ctx.strokeStyle = '#fffdf5'; ctx.lineWidth = 7.5 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 4 * u); ctx.lineTo(0, -76 * u); ctx.stroke();
    ctx.strokeStyle = 'rgba(180,160,140,.4)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(2.5 * u, 0); ctx.lineTo(2.5 * u, -72 * u); ctx.stroke();
    const col = name.includes('pink') ? '#ff4d88' : name.includes('mint') ? '#1fd8b8' : '#ff4d72';
    const c = hex2rgb(col);
    ellG(0, -90 * u, 27 * u, 27 * u, shade(c, 1.2), shade(c, 0.85));
    ctx.strokeStyle = shade(c, 0.7); ctx.lineWidth = 5 * u;
    ctx.beginPath(); ctx.arc(0, -90 * u, 15 * u, t * 0.6, t * 0.6 + 4.2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -90 * u, 8 * u, -t * 0.8, -t * 0.8 + 4.0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 5 * u;
    ctx.beginPath(); ctx.arc(0, -90 * u, 21 * u, t * 0.4 + 2, t * 0.4 + 3.4); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(-9 * u, -102 * u, 8 * u, 5 * u, -0.5, 0, 7); ctx.fill();
  } else if (name === 'arch_gate') {
    // two candy pillars + arc with jewel tops
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 12 * u;
    ctx.beginPath(); ctx.moveTo(-48 * u, 0); ctx.lineTo(-48 * u, -64 * u); ctx.quadraticCurveTo(0, -120 * u, 48 * u, -64 * u); ctx.lineTo(48 * u, 0); ctx.stroke();
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 6 * u;
    ctx.beginPath(); ctx.moveTo(-48 * u, 0); ctx.lineTo(-48 * u, -64 * u); ctx.quadraticCurveTo(0, -120 * u, 48 * u, -64 * u); ctx.lineTo(48 * u, 0); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.moveTo(-48 * u, 0); ctx.lineTo(-48 * u, -64 * u); ctx.quadraticCurveTo(0, -120 * u, 48 * u, -64 * u); ctx.lineTo(48 * u, 0); ctx.stroke();
    [-48, 48].forEach(px => {
      ell(px * u, -70 * u, 8 * u, 8 * u, '#ff4d88');
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(px * u - 2.5 * u, -72 * u, 2.4 * u, 0, 7); ctx.fill();
    });
    ell(0, -112 * u, 9 * u, 9 * u, '#7cc4ff');
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(-3 * u, -115 * u, 2.6 * u, 0, 7); ctx.fill();
  } else if (name === 'lantern') {
    rrG(0, -50 * u, 6 * u, 56 * u, 3 * u, '#7a5230', '#4a2f16');
    glow(0, -68 * u, 30 * u, 'rgba(255,220,120,.55)');
    rrG(0, -68 * u, 24 * u, 28 * u, 9 * u, '#ffe08a', '#ffb83a');
    ctx.strokeStyle = 'rgba(140,80,20,.5)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(-12 * u, -68 * u); ctx.lineTo(-12 * u, -54 * u); ctx.moveTo(12 * u, -68 * u); ctx.lineTo(12 * u, -54 * u); ctx.stroke();
    rr(0, -88 * u, 16 * u, 7 * u, 3 * u, '#8a5a33');
    rr(0, -50 * u, 14 * u, 6 * u, 3 * u, '#8a5a33');
    tri([-7 * u, -88 * u, 0, -100 * u, 7 * u, -88 * u], '#ff5d7e');
  } else if (name === 'mushroom') {
    rrG(-6 * u, -24 * u, 13 * u, 26 * u, 6 * u, '#fff2dc', '#e8c9a0');
    const mg = ctx.createLinearGradient(0, -78 * u, 0, -30 * u);
    mg.addColorStop(0, '#ff7d9c'); mg.addColorStop(1, '#e83e6e');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(0, -30 * u, 28 * u, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(120,10,40,.35)'; ctx.lineWidth = 2 * u; ctx.stroke();
    ell(-11 * u, -44 * u, 5.5 * u, 5.5 * u, '#fff'); ell(12 * u, -52 * u, 4 * u, 4 * u, '#fff');
    ell(4 * u, -62 * u, 4.5 * u, 4.5 * u, '#fff'); ell(-2 * u, -38 * u, 3 * u, 3 * u, '#ffd0dc');
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ctx.beginPath(); ctx.ellipse(-8 * u, -66 * u, 12 * u, 5 * u, -0.3, 0, 7); ctx.fill();
  } else if (name === 'fountain') {
    ellG(0, -6 * u, 44 * u, 16 * u, '#e8eef5', '#b9c6d4');
    const wg = ctx.createRadialGradient(0, -14 * u, 4, 0, -14 * u, 34 * u);
    wg.addColorStop(0, '#a8ecff'); wg.addColorStop(1, '#3aa8d8');
    ell(0, -13 * u, 34 * u, 11 * u, wg);
    rrG(0, -36 * u, 11 * u, 30 * u, 5 * u, '#cfd8e3', '#9aa8ba');
    ellG(0, -38 * u, 10 * u, 7 * u, '#d8f4ff', '#7fd4ff');
    // animated water arcs
    ctx.strokeStyle = 'rgba(220,245,255,.85)'; ctx.lineWidth = 3.2 * u; ctx.lineCap = 'round';
    const wob = Math.sin(t * 3) * 4 * u;
    ctx.beginPath(); ctx.moveTo(-16 * u, -44 * u); ctx.quadraticCurveTo(-24 * u + wob, -62 * u, -12 * u, -68 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16 * u, -44 * u); ctx.quadraticCurveTo(24 * u - wob, -62 * u, 12 * u, -68 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -46 * u); ctx.quadraticCurveTo(wob, -72 * u, 0, -76 * u); ctx.stroke();
    // basin jewels
    for (let i = 0; i < 4; i++) ell(Math.cos(i * 1.7) * 38 * u, -8 * u + Math.sin(i * 1.7) * 4 * u, 3 * u, 3 * u, '#7cc4ff');
  } else if (name === 'flower') {
    rr(-2.4 * u, -9 * u, 4.8 * u, 11 * u, 2 * u, '#3f9e4d');
    ell(-5 * u, -4 * u, 5 * u, 2.6 * u, '#54b968');
    const pc = name.includes('berry') ? '#ff7fb0' : '#ff8fc0';
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + t * 0.12;
      ellG(Math.cos(a) * 11 * u, -20 * u + Math.sin(a) * 11 * u, 7.5 * u, 7.5 * u, '#ffd0e4', pc);
    }
    ellG(0, -20 * u, 6.5 * u, 6.5 * u, '#fff3b0', '#ffd24a');
  } else if (name === 'spire_crystal' || name.startsWith('spire')) {
    glow(0, -46 * u, 46 * u, 'rgba(170,225,255,.55)');
    const cg = ctx.createLinearGradient(-16 * u, 0, 16 * u, -92 * u);
    cg.addColorStop(0, '#9adcff'); cg.addColorStop(0.5, '#e8f7ff'); cg.addColorStop(1, '#b8e6ff');
    tri([-17 * u, 0, -9 * u, -62 * u, 0, -94 * u], cg);
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(-6 * u, -8 * u); ctx.lineTo(-3 * u, -70 * u); ctx.stroke();
    tri([9 * u, 0, 15 * u, -46 * u, 24 * u, -22 * u], 'rgba(190,230,255,.9)');
    tri([-27 * u, 0, -25 * u, -28 * u, -14 * u, -9 * u], 'rgba(190,230,255,.85)');
    ell(0, -2 * u, 26 * u, 7 * u, 'rgba(150,210,255,.5)');
  } else if (name.startsWith('cube')) {
    const cols = ['#ff9ec7', '#7cc4ff', '#ffd24a'];
    [[-18, -18, 30, '#ff9ec7'], [16, -36, 24, '#7cc4ff'], [-6, -62, 20, '#ffd24a']].forEach(([cx, cy, w, col], i) => {
      const c = hex2rgb(col);
      rrG(cx * u, cy * u, w * u, w * u, 6 * u, shade(c, 1.15), shade(c, 0.85));
      ctx.strokeStyle = 'rgba(90,40,60,.35)'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.roundRect((cx - w / 2) * u, (cy - w / 2) * u, w * u, w * u, 6 * u); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath(); ctx.roundRect((cx - w / 2 + 3) * u, (cy - w / 2 + 3) * u, w * 0.4 * u, w * 0.25 * u, 4 * u); ctx.fill();
      void i;
    });
  } else if (name === 'pillar') {
    const pg = ctx.createLinearGradient(-10 * u, 0, 10 * u, 0);
    pg.addColorStop(0, '#e8b8d0'); pg.addColorStop(0.5, '#fff3d6'); pg.addColorStop(1, '#d89ec0');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.roundRect(-10 * u, -100 * u, 20 * u, 100 * u, 8 * u); ctx.fill();
    ctx.strokeStyle = 'rgba(140,80,110,.4)'; ctx.lineWidth = 2 * u; ctx.stroke();
    // candy stripes
    ctx.fillStyle = 'rgba(255,120,170,.55)';
    for (let i = 0; i < 4; i++) ctx.fillRect(-10 * u, (-92 + i * 22) * u, 20 * u, 7 * u);
    tri([-19 * u, -100 * u, 0, -126 * u, 19 * u, -100 * u], '#ff8fc0');
    ell(0, -12 * u, 22 * u, 9 * u, '#ecd9b8');
    ell(0, -14 * u, 15 * u, 6 * u, '#d8c4a0');
  }
  ctx.restore();
}


// Jelly dragon pawn (skin-tinted)
function drawDragon(ctx, x, y, s, skin, t, hop) {
  const body = skin.body !== undefined ? skin.body : 0xff3618;
  const belly = skin.belly !== undefined ? skin.belly : 0xffaa2b;
  const wing = skin.wing !== undefined ? skin.wing : 0xff5a22;
  const horn = skin.horn !== undefined ? skin.horn : 0xffd24a;
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  const B = hex(body), BL = hex(belly), W = hex(wing), H = hex(horn);
  const u = s / 100;
  ctx.save();
  ctx.translate(x, y - hop * s * 0.9);
  // tail curl
  ctx.strokeStyle = B; ctx.lineWidth = 14 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-30 * u, -18 * u); ctx.quadraticCurveTo(-58 * u, -10 * u, -52 * u, 14 * u); ctx.stroke();
  // wings
  ctx.fillStyle = W;
  ctx.beginPath(); ctx.ellipse(-30 * u, -52 * u, 22 * u, 12 * u, -0.5 + Math.sin(t * 6) * 0.15, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(30 * u, -52 * u, 22 * u, 12 * u, 0.5 - Math.sin(t * 6) * 0.15, 0, 7); ctx.fill();
  // body (vertical gradient)
  const bg = ctx.createLinearGradient(0, -66 * u, 0, 4 * u);
  bg.addColorStop(0, B); bg.addColorStop(1, shadeHex(B, 0.82));
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(0, -34 * u, 34 * u, 30 * u, 0, 0, 7); ctx.fill();
  ctx.fillStyle = BL;
  ctx.beginPath(); ctx.ellipse(0, -26 * u, 22 * u, 20 * u, 0, 0, 7); ctx.fill();
  // spine spikes
  ctx.fillStyle = H;
  for (let i = 0; i < 4; i++) {
    const sy = -58 * u + i * 12 * u;
    tri2(ctx, -8 * u, sy, 8 * u, sy, 0, sy - 9 * u);
  }
  // head
  ctx.fillStyle = B;
  ctx.beginPath(); ctx.arc(0, -72 * u, 26 * u, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -64 * u, 15 * u, 11 * u, 0, 0, 7); ctx.fill(); // snout
  // blush
  ctx.fillStyle = 'rgba(255,110,140,.45)';
  ctx.beginPath(); ctx.arc(-17 * u, -64 * u, 4.5 * u, 0, 7); ctx.arc(17 * u, -64 * u, 4.5 * u, 0, 7); ctx.fill();
  // eyes
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-10 * u, -78 * u, 7 * u, 0, 7); ctx.arc(10 * u, -78 * u, 7 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(-9 * u, -78 * u, 3.4 * u, 0, 7); ctx.arc(11 * u, -78 * u, 3.4 * u, 0, 7); ctx.fill();
  // smile + nostrils
  ctx.strokeStyle = '#7a2a10'; ctx.lineWidth = 2.4 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -68 * u, 8 * u, 0.3, Math.PI - 0.3); ctx.stroke();
  ctx.fillStyle = '#7a2a10';
  ctx.beginPath(); ctx.arc(-4 * u, -66 * u, 2 * u, 0, 7); ctx.arc(4 * u, -66 * u, 2 * u, 0, 7); ctx.fill();
  // horns
  ctx.fillStyle = H;
  ctx.beginPath(); ctx.moveTo(-16 * u, -92 * u); ctx.lineTo(-24 * u, -116 * u); ctx.lineTo(-6 * u, -96 * u); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16 * u, -92 * u); ctx.lineTo(24 * u, -116 * u); ctx.lineTo(6 * u, -96 * u); ctx.closePath(); ctx.fill();
  // feet
  ctx.fillStyle = B;
  ctx.beginPath(); ctx.ellipse(-14 * u, -4 * u, 9 * u, 5 * u, 0, 0, 7); ctx.ellipse(14 * u, -4 * u, 9 * u, 5 * u, 0, 0, 7); ctx.fill();
  ctx.restore();
}

// Zone mascot jelly face with class accessory
function drawMascot(ctx, x, y, s, mascot, t) {
  const u = s / 100;
  const rr = (cx, cy, w, h, r, col) => rr2(ctx, cx - w / 2, cy - h / 2, w, h, r, col);
  const ell = (cx, cy, rx, ry, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
  ctx.save(); ctx.translate(x, y);
  const bob = Math.sin(t * 2.4) * 3 * u;
  ctx.translate(0, bob);
  const bodyCol = mascot === 'wizard' ? '#b79cff' : mascot === 'ninja' ? '#5a6b8c' : mascot === 'royal_chef' ? '#ffd9ec' : mascot === 'brawler' ? '#ffb27a' : '#8fd8ff';
  ctx.fillStyle = bodyCol;
  ctx.beginPath(); ctx.ellipse(0, -40 * u, 34 * u, 38 * u, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath(); ctx.ellipse(-10 * u, -52 * u, 10 * u, 14 * u, -0.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a2033';
  ctx.beginPath(); ctx.arc(-11 * u, -44 * u, 4.4 * u, 0, 7); ctx.arc(11 * u, -44 * u, 4.4 * u, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2a2033'; ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -34 * u, 9 * u, 0.35, Math.PI - 0.35); ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,150,.5)';
  ctx.beginPath(); ctx.arc(-20 * u, -32 * u, 5 * u, 0, 7); ctx.arc(20 * u, -32 * u, 5 * u, 0, 7); ctx.fill();
  if (mascot === 'wizard') {
    ctx.fillStyle = '#6a4fd0';
    tri2(ctx, -18 * u, -66 * u, 18 * u, -66 * u, 0, -104 * u);
    rr(-22 * u, -70 * u, 44 * u, 8 * u, 4 * u, '#ffd24a');
    ell(0, -108 * u, 5 * u, 5 * u, '#ffd24a');
  } else if (mascot === 'ninja') {
    rr(-34 * u, -58 * u, 68 * u, 10 * u, 5 * u, '#2a2033');
    tri2(ctx, 18 * u, -58 * u, 44 * u, -64 * u, 30 * u, -50 * u);
  } else if (mascot === 'royal_chef' || mascot === 'chef') {
    rr(-14 * u, -84 * u, 28 * u, 16 * u, 6 * u, '#fff');
    rr(-20 * u, -96 * u, 12 * u, 14 * u, 5 * u, '#fff'); rr(8 * u, -96 * u, 12 * u, 14 * u, 5 * u, '#fff');
    ctx.fillStyle = '#ffd24a';
    tri2(ctx, -12 * u, -70 * u, -12 * u, -86 * u, -2 * u, -76 * u);
    tri2(ctx, 0, -70 * u, 0, -90 * u, 10 * u, -76 * u);
    tri2(ctx, 12 * u, -70 * u, 12 * u, -86 * u, 2 * u, -76 * u);
  } else if (mascot === 'brawler') {
    rr(-34 * u, -56 * u, 68 * u, 9 * u, 4 * u, '#e0455a');
    ell(-24 * u, -60 * u, 5 * u, 5 * u, '#ffd24a'); ell(0, -60 * u, 5 * u, 5 * u, '#ffd24a'); ell(24 * u, -60 * u, 5 * u, 5 * u, '#ffd24a');
  } else {
    // default: flower clip
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; ell(24 * u + Math.cos(a) * 7 * u, -66 * u + Math.sin(a) * 7 * u, 4.5 * u, 4.5 * u, '#ff8fc0'); }
    ell(24 * u, -66 * u, 3.6 * u, 3.6 * u, '#ffd24a');
  }
  ctx.restore();
}
function tri2(ctx, x1, y1, x2, y2, x3, y3) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
}

function drawChest(ctx, x, y, s, t, ready) {
  const u = s / 100;
  ctx.save(); ctx.translate(x, y + (ready ? Math.sin(t * 5) * 4 * u : 0));
  // glow when claimable
  if (ready) {
    const gl = ctx.createRadialGradient(0, -30 * u, 4, 0, -30 * u, 60 * u);
    gl.addColorStop(0, 'rgba(255,215,80,.5)'); gl.addColorStop(1, 'rgba(255,215,80,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -30 * u, 60 * u, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(60,30,10,.25)';
  ctx.beginPath(); ctx.ellipse(0, 2 * u, 34 * u, 8 * u, 0, 0, 7); ctx.fill();
  // lid
  ctx.fillStyle = '#8a4a1f';
  ctx.beginPath(); ctx.ellipse(0, -34 * u, 32 * u, 18 * u, 0, Math.PI, 0); ctx.fill();
  // body
  rr2(ctx, -32 * u, -34 * u, 64 * u, 36 * u, 6 * u, '#a05a26');
  // gold bands
  ctx.fillStyle = '#ffd24a';
  rr2(ctx, -6 * u, -36 * u, 12 * u, 40 * u, 3 * u, '#ffd24a');
  rr2(ctx, -34 * u, -22 * u, 68 * u, 8 * u, 3 * u, '#ffd24a');
  // lock
  ctx.fillStyle = '#ffe89a';
  ctx.beginPath(); ctx.arc(0, -16 * u, 8 * u, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2.4 * u;
  ctx.beginPath(); ctx.arc(0, -20 * u, 5 * u, Math.PI, 0); ctx.stroke();
  // sparkles
  if (ready) {
    ctx.fillStyle = '#fff6c8';
    for (let i = 0; i < 3; i++) {
      const a = t * 2.2 + i * 2.1, px = Math.cos(a) * 38 * u, py = -50 * u + Math.sin(a * 1.3) * 18 * u;
      star4(ctx, px, py, 4.5 * u);
    }
  }
  ctx.restore();
}
function rr2(ctx, x, y, w, h, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
function star4(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// Grand finale castle (lv 5000)
function drawGrandCastle(ctx, x, y, s) {
  const u = s / 100;
  const ell = (cx, cy, rx, ry, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill(); };
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(60,30,10,.25)';
  ctx.beginPath(); ctx.ellipse(0, 2 * u, 90 * u, 14 * u, 0, 0, 7); ctx.fill();
  const wall = '#fdf0c8', wallD = '#ecd9a8', roof = '#9b30ff', roof2 = '#ff2442', gold = '#ffd24a';
  // main keep
  rr2(ctx, -34 * u, -120 * u, 68 * u, 122 * u, 6 * u, wall);
  tri2c(ctx, -46 * u, -120 * u, 0, -168 * u, 46 * u, -120 * u, roof);
  // side towers
  [-58, 58].forEach((tx, i) => {
    rr2(ctx, tx * u - 16 * u, -96 * u, 32 * u, 98 * u, 5 * u, wall);
    tri2c(ctx, (tx - 18) * u, -96 * u, tx * u, -140 * u, (tx + 18) * u, -96 * u, i ? roof2 : roof);
    ell(tx * u, -104 * u, 5 * u, 5 * u, '#7a4a22');
  });
  // gate
  ctx.fillStyle = '#6b3a14';
  ctx.beginPath(); ctx.roundRect(-16 * u, -44 * u, 32 * u, 46 * u, 14 * u); ctx.fill();
  ctx.fillStyle = gold;
  ctx.beginPath(); ctx.arc(0, -22 * u, 4 * u, 0, 7); ctx.fill();
  // windows
  ctx.fillStyle = '#ffe9a8';
  [-20, 0, 20].forEach(wx => { ctx.beginPath(); ctx.arc(wx * u, -140 * u, 4.5 * u, 0, 7); ctx.fill(); });
  // flags
  ctx.strokeStyle = gold; ctx.lineWidth = 3 * u;
  ctx.beginPath(); ctx.moveTo(0, -168 * u); ctx.lineTo(0, -192 * u); ctx.stroke();
  tri2c(ctx, 0, -192 * u, 26 * u, -186 * u, 0, -180 * u, '#ff2442');
  ctx.beginPath(); ctx.moveTo(-58 * u, -140 * u); ctx.lineTo(-58 * u, -158 * u); ctx.stroke();
  tri2c(ctx, -58 * u, -158 * u, -34 * u, -153 * u, -58 * u, -148 * u, '#1284ff');
  ctx.beginPath(); ctx.moveTo(58 * u, -140 * u); ctx.lineTo(58 * u, -158 * u); ctx.stroke();
  tri2c(ctx, 58 * u, -158 * u, 82 * u, -153 * u, 58 * u, -148 * u, '#22c55e');
  void wallD;
  ctx.restore();
}
function tri2c(ctx, x1, y1, x2, y2, x3, y3, col) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
}

// ---------------------------------------------------------------------------
// SagaMap
// ---------------------------------------------------------------------------
export class SagaMap {
  constructor(canvas, realmEl, opts) {
    // Support both (canvas, realmEl, opts) and (canvas, opts)
    if (realmEl && !(realmEl instanceof HTMLElement) && typeof realmEl === 'object') { opts = realmEl; realmEl = null; }
    this.canvas = canvas;
    this.realmEl = realmEl || document.getElementById('sagaRealm');
    this.opts = opts || {};
    this.onSelectLevel = this.opts.onSelectLevel;
    this.onChestClaimed = this.opts.onChestClaimed;
    this.active = false;
    this.cam = Math.max(1, save.unlockedLevel || 1);   // fractional "camera" level
    this.vel = 0;            // levels per second inertia
    this.dragging = false;
    this.dragMoved = false;
    this.lastY = 0;
    this.movedPx = 0;
    this.anim = null;        // {from,to,t0,dur,onDone}
    this._raf = 0;
    this._chestLv = null;
    this._lastZoneLabel = '';
    this._hits = [];
    this._skin = null;
    this._sprites = new Map();   // prerendered prop sprites (perf: 1 drawImage vs ~20 gradient fills)

    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, IS_MOBILE_GPU ? 1.25 : 2);
    this.resize();
    this._wireInput();
    this._wireChestModal();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(canvas.parentElement || canvas);
    }
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.W = w; this.H = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  // ---- metrics: screen px per level & anchor ----
  _lvH() { return this.H * 0.150; }
  _anchorY() { return this.H * 0.70; }
  _u() { return Math.min(this.W, this.H) / 720; }
  _sx(lv) { return this.W / 2 + pathX(lv) * this.W * 0.335; }
  _sy(lv) { return this._anchorY() - (lv - this.cam) * this._lvH(); }
  _sc(lv) {
    const d = lv - this.cam;
    return clamp(1.02 - d * 0.030, 0.62, 1.42);
  }
  // interpolated position for fractional level (bridges/rivers)
  _posAt(flv) {
    const l0 = Math.floor(flv), f = flv - l0;
    return { x: lerp(this._sx(l0), this._sx(l0 + 1), f), y: lerp(this._sy(l0), this._sy(l0 + 1), f), sc: lerp(this._sc(l0), this._sc(l0 + 1), f) };
  }

  setDragonSkin(id) { this._skin = DRAGON_SKIN_STYLES[id] || DRAGON_SKIN_STYLES.ruby; }

  // Props are theme-independent & deterministic — bake each painter once into a
  // sprite and blit it. Animated props (windmill/fountain/flower/lollipop) stay live.
  _propSprite(name) {
    let c = this._sprites.get(name);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = 240; c.height = 180;
    propDraw(c.getContext('2d'), name, 120, 168, 100, {}, 0);
    this._sprites.set(name, c);
    return c;
  }
  _drawProp(ctx, name, x, y, s, th, t) {
    if (name.includes('windmill') || name === 'fountain' || name === 'flower' || name.startsWith('lollipop')) {
      propDraw(ctx, name, x, y, s, th, t); return;
    }
    const spr = this._propSprite(name), k = s / 100;
    ctx.drawImage(spr, x - 120 * k, y - 168 * k, 240 * k, 180 * k);
  }

  _wireChestModal() {
    const ov = document.getElementById('chestOverlay');
    if (!ov) return;
    const T = id => { const el = document.getElementById(id); return el; };
    if (T('chestTitle')) T('chestTitle').textContent = tr('chestTitle');
    if (T('btnChestAd')) T('btnChestAd').textContent = tr('chestAdBtn');
    if (T('btnChestClose')) T('btnChestClose').textContent = tr('chestClose');
    if (T('btnChestClose')) T('btnChestClose').onclick = () => ov.classList.remove('show');
    if (T('btnChestAd')) T('btnChestAd').onclick = async () => {
      const lv = this._chestLv;
      if (lv == null) return;
      const btn = T('btnChestAd');
      btn.disabled = true; btn.textContent = tr('chestLoading');
      const ok = await ads.showRewarded('saga_chest');
      btn.disabled = false; btn.textContent = tr('chestAdBtn');
      if (!ok) return;
      const rew = claimSagaChest(lv);
      ov.classList.remove('show');
      this._chestLv = null;
      if (rew && this.onChestClaimed) this.onChestClaimed(lv, rew);
    };
  }

  _openChestModal(lv) {
    const ov = document.getElementById('chestOverlay');
    if (!ov) return;
    const rew = { gold: 200 + (lv % 50 === 0 ? 300 : 0) };
    const d = document.getElementById('chestDesc');
    if (d) d.textContent = tr('chestDesc').replace('{lv}', lv).replace('{gold}', rew.gold);
    this._chestLv = lv;
    ov.classList.add('show');
  }

  _wireInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', e => {
      if (this.anim) return;
      this.dragging = true; this.dragMoved = false; this.movedPx = 0;
      this.lastY = e.clientY; this.vel = 0;
      c.setPointerCapture && c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', e => {
      if (!this.dragging) return;
      const dy = e.clientY - this.lastY; this.lastY = e.clientY;
      this.movedPx += Math.abs(dy);
      if (this.movedPx > 8) this.dragMoved = true;
      this.cam = clamp(this.cam + dy / this._lvH(), 1, TOTAL_LEVELS + 0.5);
      this.vel = dy / this._lvH() * 60; // px/frame-ish -> converted below
    });
    const endDrag = e => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!this.dragMoved) this._handleTap(e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', endDrag);
    c.addEventListener('pointercancel', () => { this.dragging = false; });
    c.addEventListener('wheel', e => {
      if (!this.active) return;
      e.preventDefault();
      this.cam = clamp(this.cam - e.deltaY * 0.004, 1, TOTAL_LEVELS + 0.5);
    }, { passive: false });
  }

  _handleTap(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    const px = cx - r.left, py = cy - r.top;
    let best = null, bestD = 1e9;
    for (const h of this._hits) {
      const d = Math.hypot(px - h.x, py - (h.y - h.r * 0.55));
      if (d < h.r * 1.35 && d < bestD) { best = h; bestD = d; }
    }
    if (!best) return;
    if (best.kind === 'chest') {
      if (!save.claimedChests[best.lv] && best.lv <= (save.unlockedLevel || 1)) this._openChestModal(best.lv);
      return;
    }
    if (best.lv <= (save.unlockedLevel || 1) && this.onSelectLevel) this.onSelectLevel(best.lv);
  }

  open(focus) {
    this.active = true;
    this.resize();
    if (focus && typeof focus === 'object') {
      // Dragon hop advance: {from,to,onDone}
      this.anim = { from: focus.from || 1, to: focus.to || 2, t0: performance.now(), dur: 1400, onDone: focus.onDone };
      this.cam = this.anim.from;
      this.vel = 0;
    } else {
      this.anim = null;
      this.cam = clamp(typeof focus === 'number' ? focus : (save.unlockedLevel || 1), 1, TOTAL_LEVELS);
      this.vel = 0;
    }
    this.setDragonSkin(getActiveSkin());
    this._updateZoneUI();
    if (!this._raf) {
      const tick = () => {
        if (!this.active) { this._raf = 0; return; }
        this._raf = requestAnimationFrame(tick);
        this._render();
      };
      this._raf = requestAnimationFrame(tick);
    }
  }

  close() {
    this.active = false;
    this.anim = null;
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
  }

  scrollToCurrent(animate) {
    const target = clamp(save.unlockedLevel || 1, 1, TOTAL_LEVELS);
    if (animate) {
      this._scrollAnim = { from: this.cam, to: target, t0: performance.now(), dur: 650 };
    } else this.cam = target;
  }

  playAdvance(fromLv, toLv, onDone) { this.open({ from: fromLv, to: toLv, onDone }); }

  _updateZoneUI() {
    const lv = Math.round(clamp(this.cam, 1, TOTAL_LEVELS));
    const label = `${Math.floor((lv - 1) / ZONE_LEN) + 1}. ${zoneName(lv)} · ${lv}/${TOTAL_LEVELS}`;
    if (label !== this._lastZoneLabel && this.realmEl) {
      this._lastZoneLabel = label;
      this.realmEl.textContent = label;
    }
    const fill = document.getElementById('sagaRealmFill');
    if (fill) fill.style.width = `${Math.round((lv / TOTAL_LEVELS) * 100)}%`;
  }

  _render() {
    const now = performance.now();
    const t = now * 0.001;
    const ctx = this.ctx, W = this.W, H = this.H;
    if (!W || !H) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._hits = [];

    // --- camera updates ---
    let pawnLv = save.unlockedLevel || 1;
    let hop = Math.abs(Math.sin(t * 4.2)) * 0.10;
    if (this.anim) {
      const p = clamp((now - this.anim.t0) / this.anim.dur, 0, 1);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) * 0.5;
      pawnLv = this.anim.from + (this.anim.to - this.anim.from) * e;
      this.cam = pawnLv;
      hop = Math.sin(p * Math.PI) * 0.9;
      if (p >= 1) {
        const done = this.anim.onDone;
        this.anim = null;
        if (done) done();
        return;
      }
    } else {
      if (this._scrollAnim) {
        const p = clamp((now - this._scrollAnim.t0) / this._scrollAnim.dur, 0, 1);
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) * 0.5;
        this.cam = lerp(this._scrollAnim.from, this._scrollAnim.to, e);
        if (p >= 1) this._scrollAnim = null;
      } else if (!this.dragging && Math.abs(this.vel) > 0.05) {
        this.cam = clamp(this.cam + this.vel * 0.016, 1, TOTAL_LEVELS + 0.5);
        this.vel *= 0.92;
      }
    }
    this.cam = clamp(this.cam, 1, TOTAL_LEVELS + 0.5);
    this._updateZoneUI();

    const th = themeAt(this.cam);
    const u = this._u();
    const horizon = H * 0.30;

    // ================= SKY =================
    const sky = ctx.createLinearGradient(0, 0, 0, horizon + 10);
    sky.addColorStop(0, rgb(th.skyTop));
    sky.addColorStop(0.62, rgb(th.skyMid));
    sky.addColorStop(1, rgb(th.skyHor));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon + 12);

    // stars / moon / sun / rainbow per mood
    if (th.mood === 'stars') {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 46; i++) {
        const sx = hash(i, 3) * W, sy = hash(i, 7) * horizon * 0.9;
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.7 + i));
        ctx.globalAlpha = tw * 0.9;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
      // moon with craters + glow
      const mx = W * 0.78, my = H * 0.10;
      const mg2 = ctx.createRadialGradient(mx, my, 10, mx, my, 70 * u + 30);
      mg2.addColorStop(0, 'rgba(255,250,230,.4)'); mg2.addColorStop(1, 'rgba(255,250,230,0)');
      ctx.fillStyle = mg2; ctx.beginPath(); ctx.arc(mx, my, 70 * u + 30, 0, 7); ctx.fill();
      ctx.fillStyle = '#fdf6d8';
      ctx.beginPath(); ctx.arc(mx, my, 26 * u + 8, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(190,180,220,.4)';
      [[-8, -4, 4], [7, 5, 3.4], [2, 10, 2.6]].forEach(([ox, oy, r]) => {
        ctx.beginPath(); ctx.arc(mx + ox * u, my + oy * u, r * u, 0, 7); ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.ellipse(mx - 9 * u, my - 10 * u, 8 * u, 5 * u, -0.5, 0, 7); ctx.fill();
      ctx.fillStyle = rgb(th.skyMid);
      ctx.beginPath(); ctx.arc(mx + 10 * u, my - 6 * u, 22 * u + 6, 0, 7); ctx.fill();
    } else {
      // sun
      const sunX = W * 0.74, sunY = H * 0.11;
      const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90 * u + 40);
      sg.addColorStop(0, 'rgba(255,250,200,.95)'); sg.addColorStop(0.35, rgba(th.sunCol, 0.85)); sg.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, 90 * u + 40, 0, 7); ctx.fill();
      ctx.fillStyle = th.sunCol ? `rgb(${th.sunCol[0]},${th.sunCol[1]},${th.sunCol[2]})` : '#fff4c2';
      ctx.beginPath(); ctx.arc(sunX, sunY, 24 * u + 10, 0, 7); ctx.fill();
      // rotating candy rays
      ctx.strokeStyle = 'rgba(255,244,190,.55)'; ctx.lineWidth = 4.5 * u; ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2 + t * 0.12;
        ctx.beginPath();
        ctx.moveTo(sunX + Math.cos(a) * (34 * u + 14), sunY + Math.sin(a) * (34 * u + 14));
        ctx.lineTo(sunX + Math.cos(a) * (50 * u + 20), sunY + Math.sin(a) * (50 * u + 20));
        ctx.stroke();
      }
      if (th.mood === 'rainbow') {
        const cols = ['#ff2442', '#ff9200', '#ffe01a', '#1ee05a', '#1694ff', '#a838ff'];
        ctx.save(); ctx.globalAlpha = 0.5;
        cols.forEach((c, i) => {
          ctx.strokeStyle = c; ctx.lineWidth = 7 * u;
          ctx.beginPath(); ctx.arc(W * 0.24, horizon + 30, (120 + i * 9) * u + 46, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        });
        ctx.restore();
      }
    }

    // horizon castle silhouette (always visible, zone-tinted)
    this._drawHorizonCastle(ctx, W, horizon, th, u, t);

    // ================= FAR HILLS (2 parallax layers) =================
    const hillY = horizon + 6;
    const drawHillLayer = (col, amp, base, freq, speed, alpha) => {
      ctx.fillStyle = rgba(col, alpha);
      ctx.beginPath(); ctx.moveTo(0, hillY + 40);
      for (let x = 0; x <= W + 24; x += 24) {
        const wx = x + this.cam * 2.2 * speed * 10;
        const y = hillY - (Math.sin(wx * 0.004 * freq + speed * 9) * 0.5 + 0.5) * amp * u - base * u;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, hillY + 40); ctx.closePath(); ctx.fill();
    };
    drawHillLayer(th.hillBack, 90, 26, 1.0, 0.35, 0.85);
    drawHillLayer(th.hillFront, 60, 8, 1.6, 0.7, 0.95);

    // ================= GROUND =================
    const gg = ctx.createLinearGradient(0, hillY, 0, H);
    gg.addColorStop(0, rgb(th.grassA)); gg.addColorStop(1, rgb(th.grassB));
    ctx.fillStyle = gg;
    ctx.fillRect(0, hillY, W, H - hillY);
    // darker flanks
    ctx.fillStyle = rgba(th.flankL, 0.55);
    ctx.beginPath(); ctx.moveTo(0, hillY); ctx.lineTo(W * 0.10, hillY + 30); ctx.lineTo(W * 0.10, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(th.flankR, 0.55);
    ctx.beginPath(); ctx.moveTo(W, hillY); ctx.lineTo(W * 0.90, hillY + 30); ctx.lineTo(W * 0.90, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();

    // scattered meadow details (flowers, pebbles, sparkles) — deterministic per zone band
    for (let i = 0; i < 60; i++) {
      const gx = hash(i, 71) * W;
      const gy = hillY + 20 + hash(i, 73) * (H - hillY - 30);
      const kind = hash(i, 75);
      const near = Math.abs(gx - this.W / 2) < this.W * 0.34; // keep path corridor cleaner
      if (near && kind < 0.5) continue;
      ctx.globalAlpha = 0.5 + hash(i, 77) * 0.4;
      if (kind < 0.3) {
        const fc = ['#ff8fc0', '#ffd24a', '#ffffff', '#c4a7ff', '#7ee8c7'][i % 5];
        for (let p = 0; p < 4; p++) {
          const a = p / 4 * Math.PI * 2;
          ctx.fillStyle = fc;
          ctx.beginPath(); ctx.arc(gx + Math.cos(a) * 3.4, gy + Math.sin(a) * 3.4, 2.1, 0, 7); ctx.fill();
        }
        ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(gx, gy, 1.8, 0, 7); ctx.fill();
      } else if (kind < 0.62) {
        ctx.fillStyle = rgba(shadeArr(th.grassB, 0.82), 0.8);
        ctx.beginPath(); ctx.ellipse(gx, gy, 4.5, 2.6, hash(i, 79) * 3, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = th.moteCol || '#fff8b8';
        ctx.beginPath(); ctx.arc(gx, gy, 1.5, 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // ================= RIVERS at zone borders =================
    const lvMin = Math.floor(this.cam) - 4;
    const lvMax = Math.ceil(this.cam + this._anchorY() / this._lvH()) + 2;
    const rivers = [];
    for (let b = Math.max(ZONE_LEN, Math.ceil(lvMin / ZONE_LEN) * ZONE_LEN); b <= lvMax; b += ZONE_LEN) {
      if (b < 1 || b >= TOTAL_LEVELS) continue;
      const frac = b + 0.5;
      const p = this._posAt(frac);
      if (p.y < -60 || p.y > H + 60) continue;
      rivers.push({ frac, y: p.y, zone: zoneOf(b + 1), themeRiver: getZone(Math.floor(b / ZONE_LEN)).river });
    }
    for (const rv of rivers) {
      const thick = this._lvH() * 0.62;
      const rg = ctx.createLinearGradient(0, rv.y - thick, 0, rv.y + thick);
      rg.addColorStop(0, rv.themeRiver[0]); rg.addColorStop(0.5, rv.themeRiver[1]); rg.addColorStop(1, rv.themeRiver[2]);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(-20, rv.y - thick * 0.7);
      for (let x = -20; x <= W + 20; x += 30) ctx.lineTo(x, rv.y - thick * 0.7 + Math.sin(x * 0.02 + t * 1.4 + rv.frac) * 7);
      for (let x = W + 20; x >= -20; x -= 30) ctx.lineTo(x, rv.y + thick * 0.7 + Math.sin(x * 0.02 + t * 1.2 + rv.frac * 2) * 7);
      ctx.closePath(); ctx.fill();
      // sparkle
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const sx = hash(i, rv.frac) * W;
        const sy = rv.y + (hash(i, rv.frac + 9) - 0.5) * thick;
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 3 + i * 2 + rv.frac);
        ctx.beginPath(); ctx.moveTo(sx - 8, sy); ctx.lineTo(sx + 8, sy); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ================= CANDY PATH =================
    const unlocked = save.unlockedLevel || 1;
    for (let lv = Math.max(1, Math.floor(lvMin)); lv <= Math.min(TOTAL_LEVELS - 1, lvMax); lv++) {
      // skip link crossing a river (boundary link lv -> lv+1 when lv%15==0)
      if (lv % ZONE_LEN === 0 && lv >= ZONE_LEN && lv + 1 <= TOTAL_LEVELS) continue;
      const p0 = { x: this._sx(lv), y: this._sy(lv), sc: this._sc(lv) };
      const p1 = { x: this._sx(lv + 1), y: this._sy(lv + 1), sc: this._sc(lv + 1) };
      if (p1.y < -80 || p0.y > H + 80) continue;
      const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
      const w = 30 * ((p0.sc + p1.sc) / 2) * u * 2.2;
      const ln = Math.hypot(p1.x - p0.x, p1.y - p0.y) + w;
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      ctx.save();
      ctx.translate(mx, my); ctx.rotate(ang + Math.PI / 2);
      // outer edge
      ctx.fillStyle = th.roadEdge;
      ctx.beginPath(); ctx.roundRect(-w / 2, -ln / 2, w, ln, w / 2); ctx.fill();
      // inner road
      ctx.fillStyle = rgb(th.roadA);
      ctx.beginPath(); ctx.roundRect(-w * 0.36, -ln / 2, w * 0.72, ln, w * 0.3); ctx.fill();
      // glossy top highlight
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.roundRect(-w * 0.30, -ln / 2 + 3, w * 0.60, 5, 2.5); ctx.fill();
      // center dashes
      ctx.fillStyle = rgb(th.roadB);
      for (let d = -ln / 2 + 8; d < ln / 2 - 8; d += 22) {
        ctx.beginPath(); ctx.roundRect(-2.5, d, 5, 10, 2.5); ctx.fill();
      }
      // candy sprinkles
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (let d = -ln / 2 + 14; d < ln / 2 - 14; d += 34) {
        const sx = (hash(lv * 31 + Math.round(d), 83) - 0.5) * w * 0.5;
        ctx.beginPath(); ctx.arc(sx, d, 1.8, 0, 7); ctx.fill();
      }
      ctx.restore();
    }

    // ================= ENTITIES (painter sort by y) =================
    const ents = [];
    for (let lv = Math.max(1, Math.floor(lvMin)); lv <= Math.min(TOTAL_LEVELS, lvMax); lv++) {
      const z = zoneOf(lv);
      const x = this._sx(lv), y = this._sy(lv), sc = this._sc(lv);
      if (y < -140 || y > H + 140) continue;

      // --- props (deterministic per level) ---
      const r1 = hash(lv, 17), r2 = hash(lv, 29), r3 = hash(lv, 41);
      const side = pathX(lv) >= 0 ? -1 : 1;
      const pickProp = s => z.props[Math.floor(hash(lv, s) * z.props.length) % z.props.length];
      // near prop
      const pA = pickProp(23);
      const offA = (34 + r1 * 30) * u * (0.8 + sc * 0.35);
      ents.push({ y: y + 6, draw: () => {
        const sz = 76 * u * sc * propBaseW(pA) * (propBaseW(pA) > 1.2 ? 1.3 : 1);
        this._drawProp(ctx, pA, x + side * offA, y + 8, sz, th, t);
      }});
      // far prop on opposite side (smaller, higher)
      if (r2 < 0.62) {
        const pB = pickProp(31);
        const offB = (58 + r3 * 34) * u * (0.8 + sc * 0.35);
        ents.push({ y: y - 26, draw: () => {
          const sz = 62 * u * sc * 0.85 * propBaseW(pB) * (propBaseW(pB) > 1.2 ? 1.3 : 1);
          ctx.globalAlpha = 0.92;
          this._drawProp(ctx, pB, x - side * offB, y - 14, sz, th, t);
          ctx.globalAlpha = 1;
        }});
      }
      // zone mascot at each biome start
      if ((lv - 1) % ZONE_LEN === 0 && lv > 1) {
        ents.push({ y: y - 40, draw: () => drawMascot(ctx, x - side * (70 + r1 * 30) * u, y - 30, 74 * u * sc * 0.9, z.mascot, t) });
      }
      // chest every 10 levels
      if (lv % 10 === 0 && lv < TOTAL_LEVELS) {
        const ready = !save.claimedChests[lv] && lv <= unlocked;
        const cx = x - side * (46 + r2 * 22) * u;
        ents.push({ y: y + 10, draw: () => {
          drawChest(ctx, cx, y + 12, 74 * u * sc, t, ready);
          if (ready) this._hits.push({ x: cx, y: y + 12, r: 40 * u * sc, kind: 'chest', lv });
        }});
      }
      // bridge planks over river links are drawn in river pass below
    }

    // bridges on river crossings (sorted with entities by frac y)
    for (const rv of rivers) {
      const bp = this._posAt(rv.frac);
      const z = zoneOf(Math.round(rv.frac));
      const bc = { wood: '#a06328', caramel: '#c98d4b', mint: '#2dd4bf', berry: '#ff7fb0', crystal: '#9adcff', royal: '#b79cff' }[z.bridge] || '#a06328';
      ents.push({ y: bp.y + 4, draw: () => {
        ctx.save();
        ctx.translate(bp.x, bp.y);
        ctx.rotate(Math.atan2(pathX(Math.ceil(rv.frac)) - pathX(Math.floor(rv.frac)), 1) * 0.4);
        ctx.fillStyle = 'rgba(60,30,10,.25)';
        ctx.beginPath(); ctx.ellipse(0, 6, 46 * bp.sc * u, 10 * bp.sc * u, 0, 0, 7); ctx.fill();
        ctx.fillStyle = bc;
        ctx.beginPath(); ctx.roundRect(-16 * bp.sc * u, -34 * bp.sc * u, 32 * bp.sc * u, 68 * bp.sc * u, 8 * bp.sc * u); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.5;
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-16 * bp.sc * u, i * 20 * bp.sc * u); ctx.lineTo(16 * bp.sc * u, i * 20 * bp.sc * u); ctx.stroke(); }
        ctx.restore();
      }});
    }

    // --- level nodes ---
    for (let lv = Math.max(1, Math.floor(lvMin)); lv <= Math.min(TOTAL_LEVELS, lvMax); lv++) {
      const x = this._sx(lv), y = this._sy(lv), sc = this._sc(lv);
      if (y < -160 || y > H + 160) continue;
      if (lv === TOTAL_LEVELS) {
        ents.push({ y: y + 30, draw: () => {
          drawGrandCastle(ctx, x, y + 26 * sc * u, 190 * u * sc);
          this._hits.push({ x, y: y + 20, r: 90 * u * sc, kind: 'level', lv });
        }});
        continue;
      }
      const isDone = lv < unlocked, isCur = lv === unlocked, isLocked = lv > unlocked;
      const diff = levelDiff(lv);
      const nodeCol = isCur ? '#2ee06a' : isLocked ? '#8fa3c8' : diff === 'red' ? '#ff3d5e' : diff === 'purple' ? '#9b30ff' : diff === 'easy' ? '#35c759' : '#ffc81a';
      const r = 30 * u * sc * (isCur ? 1.12 : 1);
      ents.push({ y: y + r * 0.4, draw: () => {
        // ground shadow
        ctx.fillStyle = 'rgba(50,25,10,.22)';
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.82, r * 1.05, r * 0.36, 0, 0, 7); ctx.fill();
        // pulsing halo for current
        if (isCur) {
          ctx.strokeStyle = 'rgba(46,224,106,.8)'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.ellipse(x, y, r * (1.35 + Math.sin(t * 5) * 0.12), r * (1.35 + Math.sin(t * 5) * 0.12) * 0.72, 0, 0, 7); ctx.stroke();
        }
        // jelly disc
        const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.38, r * 0.12, x, y, r * 1.05);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.22, nodeCol); g.addColorStop(1, shadeHex(nodeCol, 0.66));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.94, 0, 0, 7); ctx.fill();
        // candy inner ring pattern
        ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = r * 0.07;
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.68, r * 0.62, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        for (let d = 0; d < 6; d++) {
          const a = d / 6 * Math.PI * 2 + 0.3;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.46, r * 0.05, 0, 7); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max(2, r * 0.09);
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.94, r * 0.88, 0, 0, 7); ctx.stroke();
        // state rim
        ctx.strokeStyle = isCur ? '#a7ffce' : isLocked ? 'rgba(200,215,240,.8)' : 'rgba(255,255,255,.95)';
        ctx.lineWidth = Math.max(1.6, r * 0.05);
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.86, r * 0.80, 0, 0, 7); ctx.stroke();
        // jelly shine
        ctx.fillStyle = 'rgba(255,255,255,.65)';
        ctx.beginPath(); ctx.ellipse(x - r * 0.34, y - r * 0.4, r * 0.2, r * 0.12, -0.5, 0, 7); ctx.fill();
        // label
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (isLocked) {
          ctx.font = `${Math.round(r * 0.95)}px sans-serif`;
          ctx.fillText('🔒', x, y - r * 0.12);
          ctx.font = `900 ${Math.round(r * 0.62)}px 'Trebuchet MS',sans-serif`;
          ctx.lineWidth = r * 0.18; ctx.strokeStyle = 'rgba(20,30,60,.75)';
          ctx.strokeText(String(lv), x, y + r * 0.5);
          ctx.fillStyle = '#eef3ff'; ctx.fillText(String(lv), x, y + r * 0.5);
        } else {
          ctx.font = `900 ${Math.round(r * (lv >= 1000 ? 0.82 : lv >= 100 ? 0.95 : 1.05))}px 'Trebuchet MS',sans-serif`;
          ctx.lineWidth = r * 0.2; ctx.strokeStyle = 'rgba(40,18,4,.8)';
          ctx.strokeText(String(lv), x, y + r * 0.08);
          ctx.fillStyle = '#fff'; ctx.fillText(String(lv), x, y + r * 0.08);
          if (isDone) {
            const st = Math.max(1, Math.min(3, (save.stars && save.stars[lv]) || 3));
            ctx.font = `${Math.round(r * 0.42)}px sans-serif`;
            ctx.lineWidth = r * 0.1; ctx.strokeStyle = 'rgba(60,30,0,.7)';
            const sTxt = '★'.repeat(st);
            ctx.strokeText(sTxt, x, y + r * 0.78);
            ctx.fillStyle = '#ffe04a'; ctx.fillText(sTxt, x, y + r * 0.78);
          }
        }
        this._hits.push({ x, y, r: r * 1.15, kind: 'level', lv });
      }});
    }

    // dragon pawn last (always on top near its node)
    const dx = this._sx(pawnLv), dy = this._sy(pawnLv);
    const dsc = this._sc(pawnLv);
    if (dy > -160 && dy < H + 160) {
      const skin = this._skin || DRAGON_SKIN_STYLES.ruby;
      ents.push({ y: dy + 40, draw: () => drawDragon(ctx, dx, dy - 26 * u * dsc, 120 * u * dsc, skin, t, hop) });
    }

    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) e.draw();

    // ================= CLOUDS & MOTES =================
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 5; i++) {
      const cx = ((hash(i, 51) * (W + 240) + t * (8 + i * 3)) % (W + 240)) - 120;
      const cy = H * (0.05 + hash(i, 53) * 0.16);
      const cs = (26 + hash(i, 57) * 22) * u;
      ctx.globalAlpha = 0.5 + hash(i, 59) * 0.3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cs * 1.5, cs * 0.55, 0, 0, 7);
      ctx.ellipse(cx - cs * 0.9, cy + cs * 0.15, cs, cs * 0.45, 0, 0, 7);
      ctx.ellipse(cx + cs * 0.9, cy + cs * 0.15, cs, cs * 0.45, 0, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // floating motes
    for (let i = 0; i < 22; i++) {
      const mx = hash(i, 61) * W;
      const span = H + 80;
      const my = ((hash(i, 63) * span - t * (10 + hash(i, 65) * 16)) % span + span) % span - 40;
      const a = 0.25 + 0.55 * Math.abs(Math.sin(t * 2 + i * 1.7));
      ctx.fillStyle = th.moteCol || '#fff8b8';
      ctx.globalAlpha = a * 0.7;
      ctx.beginPath(); ctx.arc(mx, my, 1.8 + hash(i, 67) * 2.2, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // soft top vignette for readability
    const vg = ctx.createLinearGradient(0, 0, 0, 60);
    vg.addColorStop(0, 'rgba(0,0,0,.18)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, 60);
  }

  _drawHorizonCastle(ctx, W, horizon, th, u, t) {
    const cx = W * 0.80 + Math.sin(this.cam * 0.05) * 8;
    const base = horizon - 4;
    const s = (46 + 14 * u) * (this.H / 720);
    ctx.save(); ctx.translate(cx, base);
    const col = shadeArr(th.hillFront, 0.8);
    ctx.fillStyle = rgba(col, 0.9);
    // keep
    ctx.fillRect(-s * 0.5, -s * 1.5, s, s * 1.5);
    tri2c(ctx, -s * 0.62, -s * 1.5, 0, -s * 2.1, s * 0.62, -s * 1.5, rgba(col, 0.9));
    // towers
    [-0.85, 0.85].forEach(tx => {
      ctx.fillRect(tx * s - s * 0.16, -s * 1.25, s * 0.32, s * 1.25);
      tri2c(ctx, tx * s - s * 0.24, -s * 1.25, tx * s, -s * 1.7, tx * s + s * 0.24, -s * 1.25, rgba(col, 0.9));
    });
    // flag wave
    ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.moveTo(0, -s * 2.1); ctx.lineTo(0, -s * 2.45); ctx.stroke();
    const fx = Math.sin(t * 3) * s * 0.08;
    tri2c(ctx, 0, -s * 2.45, s * 0.34 + fx, -s * 2.36, 0, -s * 2.27, rgba(col, 0.95));
    ctx.restore();
  }
}
function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f) | 0, g = Math.min(255, ((n >> 8) & 255) * f) | 0, b = Math.min(255, (n & 255) * f) | 0;
  return `rgb(${r},${g},${b})`;
}
function shadeArr(c, f) { return [Math.min(255, c[0] * f) | 0, Math.min(255, c[1] * f) | 0, Math.min(255, c[2] * f) | 0]; }
