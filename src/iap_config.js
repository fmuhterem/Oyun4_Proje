// Centralized Google Play Billing IAP configuration & signed receipt helpers.
// No third-party IAP service: purchases go straight through Google Play Billing
// (cordova-plugin-purchase / CdvPurchase.store). All products/prices are defined below.
export const IAP_LIVE = typeof window !== "undefined" && !!(window.CdvPurchase && window.CdvPurchase.store);

export const IAP_PRODUCTS = {
  first_spark: {
    sku: "com.rocketblock.first_spark",
    entitlement: "first_spark",
    price: "$0.99",
    gold: 1200,
    boosters: { hammer: 2, dragonFire: 1 },
    badgeKey: "badge75"
  },
  starter: {
    sku: "com.rocketblock.starter_rescue",
    entitlement: "starter_pack",
    price: "$1.99",
    nonConsumable: true,
    gold: 2500,
    boosters: { hammer: 3, refresh: 3, rotate: 2, dragonFire: 2 },
    bgTheme: "zumrut_ova",
    oneTime: true,
    badgeKey: "badge80"
  },
  remove_ads: {
    sku: "com.rocketblock.remove_ads",
    entitlement: "remove_ads",
    price: "$2.99",
    nonConsumable: true,
    noAds: true,
    gold: 500
  },
  boost_small: {
    sku: "com.rocketblock.boost_small",
    entitlement: "boost_small",
    price: "$0.99",
    boosters: { hammer: 2, undo: 2, rotate: 2, refresh: 2, dragonFire: 1 }
  },
  boost_medium: {
    sku: "com.rocketblock.boost_medium",
    entitlement: "boost_medium",
    price: "$2.49",
    boosters: { hammer: 6, undo: 6, rotate: 6, refresh: 6, dragonFire: 3 },
    anchorBadge: "⭐ En İyi Değer · %40 Fazla"
  },
  boost_large: {
    sku: "com.rocketblock.boost_large",
    entitlement: "boost_large",
    price: "$4.99",
    boosters: { hammer: 14, undo: 14, rotate: 14, refresh: 14, dragonFire: 8 },
    anchorBadge: "%60 Fazla Değer"
  },
  space_clear_pack: {
    sku: "com.rocketblock.space_clear_pack",
    entitlement: "space_clear_pack",
    price: "$0.99",
    boosters: { hammer: 2, dragonFire: 1 },
    clearRows: 4
  },
  continue_pack: {
    sku: "com.rocketblock.continue_pack",
    entitlement: "continue_pack",
    price: "$0.99",
    boosters: { hammer: 1, rotate: 1, dragonFire: 1 },
    clearRows: 4
  },
  vip: {
    sku: "com.rocketblock.vip_dragon_kingdom",
    entitlement: "vip_dragon",
    price: "$4.99",
    nonConsumable: true,
    gold: 2500,
    boosters: { hammer: 3, refresh: 3, dragonFire: 1 },
    vip: true,
    noAds: true,
    goldDragon: true,
    dailyGiftGold: 300,
    badgeKey: "badgePopular"
  },
  weekend: {
    sku: "com.rocketblock.weekend_feast",
    entitlement: "weekend_feast",
    price: "$2.99",
    gold: 1800,
    boosters: { hammer: 2, refresh: 2 },
    unlimitedEnergyHrs: 48,
    badgeKey: "badgeBest"
  },
  piggy: {
    sku: "com.rocketblock.piggy_3000",
    entitlement: "piggy_bank",
    price: "$1.99",
    gold: 3000,
    piggy: true,
    badgeKey: "badgeBest"
  },
  master_chest: {
    sku: "com.rocketblock.master_dragon_chest",
    entitlement: "master_chest",
    price: "$4.99",
    gold: 4000,
    boosters: { hammer: 4, refresh: 4, dragonFire: 2 },
    badgeKey: "badgePopular"
  },
  legend_treasure: {
    sku: "com.rocketblock.legendary_royal_treasure",
    entitlement: "legend_treasure",
    price: "$9.99",
    gold: 12000,
    boosters: { hammer: 8, refresh: 8, dragonFire: 5 },
    badgeKey: "badgeBest"
  },
  chest_gold: {
    sku: "com.rocketblock.gold_pouch_1000",
    entitlement: "gold_1000",
    price: "$0.99",
    gold: 1000
  },
  chest_royal: {
    sku: "com.rocketblock.royal_chest",
    entitlement: "royal_chest",
    price: "$6.99",
    gold: 5500,
    boosters: { hammer: 5, refresh: 5, dragonFire: 2 },
    badgeKey: "badgeBest"
  },
  dragon_fire: {
    sku: "com.rocketblock.dragon_fire_3",
    entitlement: "dragon_fire",
    price: "$1.99",
    boosters: { dragonFire: 3 },
    badgeKey: "badgePopular"
  },
  skin_unlock: {
    sku: "com.rocketblock.dragon_skin_unlock",
    entitlement: "dragon_skin",
    price: "$1.99"
  },
  rescue: {
    sku: "com.rocketblock.emergency_rescue",
    entitlement: "emergency_rescue",
    price: "$1.99",
    moves: 5,
    rainbow: true
  },
  // ---- High-LTV monetization layer ----
  dragon_pass: {
    sku: "com.rocketblock.dragon_pass",
    entitlement: "dragon_pass",
    price: "$4.99",
    nonConsumable: true
  },
  endless_energy_2h: {
    sku: "com.rocketblock.endless_energy_2h",
    entitlement: "endless_energy_2h",
    price: "$0.99",
    gold: 600,
    unlimitedEnergyHrs: 2
  },
  rescue_shield_pack: {
    sku: "com.rocketblock.rescue_shield_pack",
    entitlement: "rescue_shield_pack",
    price: "$1.49",
    gold: 1000,
    boosters: { dragonFire: 2, hammer: 2 },
    badgeKey: "badge70"
  },
  weekly_super_chest: {
    sku: "com.rocketblock.weekly_super_chest",
    entitlement: "weekly_super_chest",
    price: "$3.99",
    gold: 6000,
    boosters: { hammer: 4, shuffle: 4, hline: 2, vline: 2 },
    badgeKey: "badgePopular"
  },
  mega_pack: {
    sku: "com.rocketblock.mega_pack",
    entitlement: "mega_pack",
    price: "$7.99",
    gold: 8000,
    boosters: { hammer: 5, shuffle: 5, dragonFire: 3 },
    unlimitedEnergyHrs: 168,
    noAds: true,
    badgeKey: "badgeBest"
  },
  royal_treasury_25k: {
    sku: "com.rocketblock.royal_treasury_25k",
    entitlement: "royal_treasury_25k",
    price: "$19.99",
    gold: 25000,
    boosters: { hammer: 8, shuffle: 8, hline: 4, vline: 4, dragonFire: 5 },
    badgeKey: "badgeBest"
  },
  // ---- Background themes (non-consumable; SKUs must be created in Play Console) ----
  bg_dragon_cave:   { sku: "com.rocketblock.bg_dragon_cave",   entitlement: "bg_dragon_cave",   price: "$1.99", nonConsumable: true, bgTheme: "ejderha_dagi_magarasi" },
  bg_emerald_meadow:{ sku: "com.rocketblock.bg_emerald_meadow",entitlement: "bg_emerald_meadow",price: "$1.99", nonConsumable: true, bgTheme: "zumrut_ova" },
  bg_volcano_heart: { sku: "com.rocketblock.bg_volcano_heart", entitlement: "bg_volcano_heart", price: "$1.99", nonConsumable: true, bgTheme: "volkan_kalbi" },
  bg_snowy_summit:  { sku: "com.rocketblock.bg_snowy_summit",  entitlement: "bg_snowy_summit",  price: "$1.99", nonConsumable: true, bgTheme: "karli_zirve" },
  bg_cloud_isles:   { sku: "com.rocketblock.bg_cloud_isles",   entitlement: "bg_cloud_isles",   price: "$1.99", nonConsumable: true, bgTheme: "bulut_adalari" },
  bg_bundle_all:    { sku: "com.rocketblock.bg_bundle_all",    entitlement: "bg_bundle_all",    price: "$4.99", nonConsumable: true, bgBundle: true }
};

export const PURCHASE_STATE_PURCHASED = 1;

// Lightweight deterministic signature for local receipt integrity (tamper-evident client record)
export function signReceipt(sku, ts, token){
  const s = `${sku}|${ts}|${token || "local"}|GF_PLAY_V2`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
