// Centralized Google Play Billing IAP configuration.
// Honest badges ONLY: "badgeOneTime", "badgeBestValue", "badgeNew" (ZERO fake % OFF badges!).
// Live prices always come from Play Billing (CdvPurchase.store); fallbackPrices are used ONLY in debug sandbox mode.
export const IAP_LIVE = typeof window !== "undefined" && !!(window.CdvPurchase && window.CdvPurchase.store);

export const IAP_PRODUCTS = {
  starter: {
    sku: "com.rocketblock.starter_rescue",
    entitlement: "starter_pack",
    nonConsumable: true,
    oneTime: true,
    gold: 5000,
    boosters: { hammer: 4, undo: 4, rotate: 4, refresh: 4, dragonFire: 4, dragonClaw: 4 },
    bgTheme: "zumrut_ova",
    badgeKey: "badgeOneTime",
    debugPrice: "₺59,99"
  },
  remove_ads: {
    sku: "com.rocketblock.remove_ads",
    entitlement: "remove_ads",
    nonConsumable: true,
    noAds: true,
    gold: 2000,
    boosters: { hammer: 3, rotate: 3, dragonFire: 3 },
    debugPrice: "₺89,99"
  },
  boost_small: {
    sku: "com.rocketblock.boost_small",
    entitlement: "boost_small",
    gold: 750,
    boosters: { hammer: 3, undo: 3, rotate: 3, refresh: 3, dragonFire: 3, dragonClaw: 3 },
    debugPrice: "₺29,99"
  },
  boost_medium: {
    sku: "com.rocketblock.boost_medium",
    entitlement: "boost_medium",
    gold: 2500,
    boosters: { hammer: 8, undo: 8, rotate: 8, refresh: 8, dragonFire: 8, dragonClaw: 8 },
    debugPrice: "₺74,99"
  },
  boost_large: {
    sku: "com.rocketblock.boost_large",
    entitlement: "boost_large",
    gold: 7500,
    boosters: { hammer: 18, undo: 18, rotate: 18, refresh: 18, dragonFire: 18, dragonClaw: 18 },
    badgeKey: "badgeBestValue",
    debugPrice: "₺149,99"
  },
  space_clear_pack: {
    sku: "com.rocketblock.space_clear_pack",
    entitlement: "space_clear_pack",
    boosters: { hammer: 2, dragonClaw: 2, dragonFire: 2 },
    clearRows: 4,
    debugPrice: "₺29,99"
  },
  continue_pack: {
    sku: "com.rocketblock.continue_pack",
    entitlement: "continue_pack",
    boosters: { hammer: 2, rotate: 2, dragonClaw: 1 },
    clearRows: 5,
    debugPrice: "₺29,99"
  },
  vip: {
    sku: "com.rocketblock.vip_dragon_kingdom",
    entitlement: "vip_dragon",
    nonConsumable: true,
    gold: 6000,
    boosters: { hammer: 6, undo: 6, rotate: 6, refresh: 6, dragonFire: 5, dragonClaw: 5 },
    vip: true,
    noAds: true,
    goldDragon: true,
    badgeKey: "badgeBestValue",
    debugPrice: "₺149,99"
  },
  chest_gold: {
    sku: "com.rocketblock.gold_pouch_1000",
    entitlement: "gold_1000",
    gold: 3000,
    boosters: { hammer: 2, rotate: 2 },
    debugPrice: "₺29,99"
  },
  chest_royal: {
    sku: "com.rocketblock.royal_chest",
    entitlement: "chest_royal",
    gold: 15000,
    boosters: { hammer: 10, undo: 10, rotate: 10, refresh: 10, dragonFire: 10, dragonClaw: 10 },
    vouchers: 3,
    evoXp: 150,
    badgeKey: "badgeBestValue",
    debugPrice: "₺199,99"
  },
  skin_unlock: {
    sku: "com.rocketblock.dragon_skin_unlock",
    entitlement: "dragon_skin",
    nonConsumable: false,
    debugPrice: "₺59,99"
  },
  block_skin_unlock: {
    sku: "com.rocketblock.block_skin_unlock",
    entitlement: "block_skin",
    nonConsumable: false,
    debugPrice: "₺49,99"
  },
  bg_bundle_all: {
    sku: "com.rocketblock.bg_bundle_all",
    entitlement: "bg_bundle_all",
    nonConsumable: true,
    bgBundle: true,
    badgeKey: "badgeBestValue",
    debugPrice: "₺149,99"
  },
  bg_gunbatimi:     { sku: "com.rocketblock.bg_gunbatimi",     entitlement: "bg_gunbatimi",     nonConsumable: true, bgTheme: "gunbatimi_vadi",       debugPrice: "₺49,99" },
  bg_gece:          { sku: "com.rocketblock.bg_gece",          entitlement: "bg_gece",          nonConsumable: true, bgTheme: "gece_yildizli",        debugPrice: "₺49,99" },
  bg_kristal:       { sku: "com.rocketblock.bg_kristal",       entitlement: "bg_kristal",       nonConsumable: true, bgTheme: "kristal_buzul",        debugPrice: "₺49,99" },
  bg_bulut:         { sku: "com.rocketblock.bg_bulut",         entitlement: "bg_bulut",         nonConsumable: true, bgTheme: "bulut_kralligi",       debugPrice: "₺49,99" },
  bg_zumrut:        { sku: "com.rocketblock.bg_zumrut",        entitlement: "bg_zumrut",        nonConsumable: true, bgTheme: "zumrut_ova",           debugPrice: "₺49,99" },
  bg_altin_tapinak: { sku: "com.rocketblock.bg_altin_tapinak", entitlement: "bg_altin_tapinak", nonConsumable: true, bgTheme: "altin_tapinak",        debugPrice: "₺49,99" },
  bg_kozmik:        { sku: "com.rocketblock.bg_kozmik",        entitlement: "bg_kozmik",        nonConsumable: true, bgTheme: "kozmik_nebula",        debugPrice: "₺49,99" },
  bg_lav:           { sku: "com.rocketblock.bg_lav",           entitlement: "bg_lav",           nonConsumable: true, bgTheme: "lav_kalesi",           debugPrice: "₺49,99" },
  bg_ejderha_dagi:  { sku: "com.rocketblock.bg_ejderha_dagi",  entitlement: "bg_ejderha_dagi",  nonConsumable: true, bgTheme: "ejderha_dagi_magarasi",debugPrice: "₺49,99" },
  // Board themes (8 designs; ids match boards.json)
  board_royal:   { sku: "com.rocketblock.board_royal",   entitlement: "board_royal",   nonConsumable: true, boardTheme: "royal_velvet",  badgeKey: "badgeNew", debugPrice: "₺29,99" },
  board_stone:   { sku: "com.rocketblock.board_stone",   entitlement: "board_stone",   nonConsumable: true, boardTheme: "stone_keep",    badgeKey: "badgeNew", debugPrice: "₺29,99" },
  board_ice:     { sku: "com.rocketblock.board_ice",     entitlement: "board_ice",     nonConsumable: true, boardTheme: "ice_palace",    badgeKey: "badgeNew", debugPrice: "₺29,99" },
  board_lava:    { sku: "com.rocketblock.board_lava",    entitlement: "board_lava",    nonConsumable: true, boardTheme: "lava_core",     badgeKey: "badgeNew", debugPrice: "₺29,99" },
  board_forest:  { sku: "com.rocketblock.board_forest",  entitlement: "board_forest",  nonConsumable: true, boardTheme: "forest",         badgeKey: "badgeNew", debugPrice: "₺29,99" },
  board_neon:    { sku: "com.rocketblock.board_neon",    entitlement: "board_neon",    nonConsumable: true, boardTheme: "neon_arcade",   badgeKey: "badgeNew", debugPrice: "₺29,99" },
  board_sky:     { sku: "com.rocketblock.board_sky",     entitlement: "board_sky",     nonConsumable: true, boardTheme: "sky_glass",     badgeKey: "badgeNew", debugPrice: "₺29,99" },
  boards_all:    { sku: "com.rocketblock.boards_all",    entitlement: "boards_all",    nonConsumable: true, boardsBundle: true,      badgeKey: "badgeBestValue", debugPrice: "₺129,99" }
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
