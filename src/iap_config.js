// Centralized Google Play Billing IAP configuration.
// Honest badges ONLY: "badgeOneTime", "badgeBestValue", "badgeNew" (ZERO fake % OFF badges!).
// Product prices are displayed only when provided by Play Billing.
export const IAP_LIVE = typeof window !== "undefined" && !!(window.CdvPurchase && window.CdvPurchase.store);

export const IAP_PRODUCTS = {
  starter: {
    sku: "com.drakoblock.starter_rescue",
    entitlement: "starter_pack",
    nonConsumable: true,
    oneTime: true,
    gold: 5000,
    boosters: { hammer: 4, undo: 4, rotate: 4, refresh: 4, dragonFire: 4, dragonClaw: 4 },
    bgTheme: "zumrut_ova",
    badgeKey: "badgeOneTime",
  },
  remove_ads: {
    sku: "com.drakoblock.remove_ads",
    entitlement: "remove_ads",
    nonConsumable: true,
    noAds: true,
    gold: 2000,
    boosters: { hammer: 3, rotate: 3, dragonFire: 3 },
  },
  boost_small: {
    sku: "com.drakoblock.boost_small",
    entitlement: "boost_small",
    gold: 750,
    boosters: { hammer: 3, undo: 3, rotate: 3, refresh: 3, dragonFire: 3, dragonClaw: 3 },
  },
  boost_medium: {
    sku: "com.drakoblock.boost_medium",
    entitlement: "boost_medium",
    gold: 2500,
    boosters: { hammer: 8, undo: 8, rotate: 8, refresh: 8, dragonFire: 8, dragonClaw: 8 },
  },
  boost_large: {
    sku: "com.drakoblock.boost_large",
    entitlement: "boost_large",
    gold: 7500,
    boosters: { hammer: 18, undo: 18, rotate: 18, refresh: 18, dragonFire: 18, dragonClaw: 18 },
    badgeKey: "badgeBestValue",
  },
  space_clear_pack: {
    sku: "com.drakoblock.space_clear_pack",
    entitlement: "space_clear_pack",
    boosters: { hammer: 2, dragonClaw: 2, dragonFire: 2 },
    clearRows: 4,
  },
  continue_pack: {
    sku: "com.drakoblock.continue_pack",
    entitlement: "continue_pack",
    boosters: { hammer: 2, rotate: 2, dragonClaw: 1 },
    clearRows: 5,
  },
  vip: {
    sku: "com.drakoblock.vip_dragon_kingdom",
    entitlement: "vip_dragon",
    nonConsumable: true,
    gold: 6000,
    boosters: { hammer: 6, undo: 6, rotate: 6, refresh: 6, dragonFire: 5, dragonClaw: 5 },
    vip: true,
    noAds: true,
    goldDragon: true,
    badgeKey: "badgeBestValue",
  },
  chest_gold: {
    sku: "com.drakoblock.gold_pouch_1000",
    entitlement: "gold_1000",
    gold: 3000,
    boosters: { hammer: 2, rotate: 2 },
  },
  chest_royal: {
    sku: "com.drakoblock.royal_chest",
    entitlement: "chest_royal",
    gold: 15000,
    boosters: { hammer: 10, undo: 10, rotate: 10, refresh: 10, dragonFire: 10, dragonClaw: 10 },
    vouchers: 3,
    evoXp: 150,
    badgeKey: "badgeBestValue",
  },
  skin_unlock: {
    sku: "com.drakoblock.dragon_skin_unlock",
    entitlement: "dragon_skin",
    nonConsumable: false,
  },
  block_skin_unlock: {
    sku: "com.drakoblock.block_skin_unlock",
    entitlement: "block_skin",
    nonConsumable: false,
  },
  bg_bundle_all: {
    sku: "com.drakoblock.bg_bundle_all",
    entitlement: "bg_bundle_all",
    nonConsumable: true,
    bgBundle: true,
    badgeKey: "badgeBestValue",
  },
  bg_gunbatimi:     { sku: "com.drakoblock.bg_gunbatimi",     entitlement: "bg_gunbatimi",     nonConsumable: true, bgTheme: "gunbatimi_vadi" },
  bg_gece:          { sku: "com.drakoblock.bg_gece",          entitlement: "bg_gece",          nonConsumable: true, bgTheme: "gece_yildizli" },
  bg_kristal:       { sku: "com.drakoblock.bg_kristal",       entitlement: "bg_kristal",       nonConsumable: true, bgTheme: "kristal_buzul" },
  bg_bulut:         { sku: "com.drakoblock.bg_bulut",         entitlement: "bg_bulut",         nonConsumable: true, bgTheme: "bulut_kralligi" },
  bg_zumrut:        { sku: "com.drakoblock.bg_zumrut",        entitlement: "bg_zumrut",        nonConsumable: true, bgTheme: "zumrut_ova" },
  bg_altin_tapinak: { sku: "com.drakoblock.bg_altin_tapinak", entitlement: "bg_altin_tapinak", nonConsumable: true, bgTheme: "altin_tapinak" },
  bg_kozmik:        { sku: "com.drakoblock.bg_kozmik",        entitlement: "bg_kozmik",        nonConsumable: true, bgTheme: "kozmik_nebula" },
  bg_lav:           { sku: "com.drakoblock.bg_lav",           entitlement: "bg_lav",           nonConsumable: true, bgTheme: "lav_kalesi" },
  bg_ejderha_dagi:  { sku: "com.drakoblock.bg_ejderha_dagi",  entitlement: "bg_ejderha_dagi",  nonConsumable: true, bgTheme: "ejderha_dagi_magarasi" },
  // Board themes (8 designs; ids match boards.json)
  board_royal:   { sku: "com.drakoblock.board_royal",   entitlement: "board_royal",   nonConsumable: true, boardTheme: "royal_velvet",  badgeKey: "badgeNew" },
  board_stone:   { sku: "com.drakoblock.board_stone",   entitlement: "board_stone",   nonConsumable: true, boardTheme: "stone_keep",    badgeKey: "badgeNew" },
  board_ice:     { sku: "com.drakoblock.board_ice",     entitlement: "board_ice",     nonConsumable: true, boardTheme: "ice_palace",    badgeKey: "badgeNew" },
  board_lava:    { sku: "com.drakoblock.board_lava",    entitlement: "board_lava",    nonConsumable: true, boardTheme: "lava_core",     badgeKey: "badgeNew" },
  board_forest:  { sku: "com.drakoblock.board_forest",  entitlement: "board_forest",  nonConsumable: true, boardTheme: "forest",         badgeKey: "badgeNew" },
  board_neon:    { sku: "com.drakoblock.board_neon",    entitlement: "board_neon",    nonConsumable: true, boardTheme: "neon_arcade",   badgeKey: "badgeNew" },
  board_sky:     { sku: "com.drakoblock.board_sky",     entitlement: "board_sky",     nonConsumable: true, boardTheme: "sky_glass",     badgeKey: "badgeNew" },
  boards_all:    { sku: "com.drakoblock.boards_all",    entitlement: "boards_all",    nonConsumable: true, boardsBundle: true,      badgeKey: "badgeBestValue" }
};

export function signReceipt(sku, ts, token){
  const str = `${sku}|${ts}|${token}|RB3D_SALT_v1`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
