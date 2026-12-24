// Stores weighted pools for specific use cases

import type { ItemRarity, RegisterValues, StatusEffectTypeOverrides, WeightedItem } from "../types/types";
import { ALL_ITEMS } from "./items";

// ITEM POOLS
// These do NOT take any consideration of item rarity or item weight modifiers. Only the weights specified here are considered for the use cases.
// They also do not use ItemTypeRef to avoid cyclic reference issues

const itemBaseCategoryWeightings: Record<ItemRarity, number> = {
    dice: 0, // Handled seperately
    common: 900,
    uncommon: 400,
    rare: 200,
    epic: 95,
    legendary: 35,
}

export function getFullItemPoolWithRarityWeightings(removeUnique: boolean = false, removeTurnEnding: boolean = false, removeRarities: ItemRarity[] = []) : WeightedItem<string>[] {
    const rarityCounts = Object.values(ALL_ITEMS).reduce((acc, item) => {
        acc[item.rarity] = (acc[item.rarity] ?? 0) + 1
        return acc
    }, {} as Record<ItemRarity, number>)

    return Object.values(ALL_ITEMS)
        .filter(item => item.weightModifier != 0) // Remove non-shop items and dice
        .filter(item => !item.unique || !removeUnique)
        .filter(item => !("boolRegs" in item.regs && "turnEnding" in item.regs.boolRegs && item.regs.boolRegs.turnEnding) || !removeTurnEnding)
        .filter(item => !removeRarities.includes(item.rarity))
        .map(item => ({
            item: item.ref,
            w: (itemBaseCategoryWeightings[item.rarity] / rarityCounts[item.rarity]) * item.weightModifier
        }))
}

export function getStreamlinedFullItemPoolWithRarityWeightings(removeUnique: boolean = false, removeTurnEnding: boolean = false, removeRarities: ItemRarity[] = []) : WeightedItem<string>[] {
    return getFullItemPoolWithRarityWeightings(removeUnique, removeTurnEnding, removeRarities).map(i => {return {item: i.item, w: Math.sqrt(i.w)}})
}

// For TRUE random
export function getFullItemPoolWithBalancedWeightings(removeUnique: boolean = false, removeTurnEnding: boolean = false, removeRarities: ItemRarity[] = []) : WeightedItem<string>[] {
    return getFullItemPoolWithRarityWeightings(removeUnique, removeTurnEnding, removeRarities).map(i => {return {item: i.item, w: 1}})
}

export const itemPool_healing: WeightedItem<string>[] = [
    {item: "bandages",              w: 25},
    {item: "bison_steak",           w: 20},
    {item: "bungus",                w: 10},
    {item: "lesser_healing_potion", w: 20},
    {item: "meal_deal",             w: 24},
    {item: "medkit",                w: 22},
    {item: "pebble_green",          w: 16},
    {item: "pebble_blue",           w: 15},
    {item: "shield_cell",           w: 20},
    {item: "fortune_cookie",        w: 9},
    {item: "lepton_daisy",          w: 16},
    {item: "wungus",                w: 18},
    {item: "cake",                  w: 13},
    {item: "chug_jug",              w: 8},
    {item: "regeneration_potion",   w: 9},
    {item: "shield_bat",            w: 7},
    {item: "super_healing_potion",  w: 8},
    {item: "reju_rack",             w: 5},
    {item: "yazoo",                 w: 6},
    {item: "pearl",                 w: 1},
    {item: "power_elixir",          w: 4},
    // Update when necessary
]

export const itemPool_pebbles: WeightedItem<string>[] = [
    {item: "pebble",                    w: 25},
    {item: "pebble_blue",               w: 21},
    {item: "pebble_gold",               w: 17},
    {item: "pebble_green",              w: 19},
    {item: "pebble_fire",               w: 15},
    {item: "pebble_light",              w: 16},
    {item: "pebble_red",                w: 14},
    {item: "pebble_cold",               w: 10},
    {item: "pebble_glitch",             w: 7},
    {item: "pebble_heavy",              w: 11},
    {item: "pebble_purple",             w: 8},
    {item: "pebble_cursed",             w: 9},
    {item: "pebble_ice",                w: 6},
    {item: "pebble_osmium",             w: 7},
    {item: "pebble_anti",               w: 1},
    {item: "pebble_interdimensional",   w: 4},
]

export const itemPool_ror2: WeightedItem<string>[] = [
    {item: "bandages",              w: 45},
    {item: "bison_steak",           w: 45},
    {item: "bungus",                w: 45},
    {item: "medkit",                w: 45},
    {item: "roll_of_pennies",       w: 45},
    {item: "tri_tip_dagger",        w: 45},
    {item: "queens_gland",          w: 45},
    {item: "gnarled_woodsprite",    w: 30},
    {item: "lepton_daisy",          w: 30},
    {item: "needletick",            w: 30},
    {item: "prayer_beads",          w: 30},
    {item: "red_whip",              w: 30},
    {item: "repulsion_armor_plate", w: 30},
    {item: "rusted_key",            w: 30},
    {item: "wungus",                w: 30},
    {item: "dark_alchemy",          w: 18},
    {item: "effigy_of_grief",       w: 9}, // Rarer cuz lunar
    {item: "egocentrism",           w: 9}, // ^^^
    {item: "eulogy_zero",           w: 9}, // ^^^
    {item: "gesture",               w: 9}, // ^^^
    {item: "mercurial_rachis",      w: 9}, // ^^^
    {item: "mocha",                 w: 18},
    {item: "neutronium_weight",     w: 9}, // ^^^
    {item: "purity",                w: 9}, // ^^^
    {item: "safer_spaces",          w: 18},
    {item: "shaped_glass",          w: 9}, // ^^^
    {item: "stone_flux",            w: 9}, // ^^^
    {item: "spinel_tonic",          w: 9}, // ^^^
    {item: "tougher_times",         w: 18},
    {item: "aegis",                 w: 10},
    {item: "band_fire",             w: 10},
    {item: "band_ice",              w: 10},
    {item: "blast_shower",          w: 10},
    {item: "chance_doll",           w: 10},
    {item: "growth_nectar",         w: 10},
    {item: "reju_rack",             w: 10},
    {item: "benthic_bloom",         w: 4},
    {item: "bottled_chaos",         w: 4},
    {item: "clover_57",             w: 4},
    {item: "duplicator",            w: 4},
    {item: "machina",               w: 4},
    {item: "pearl",                 w: 4},
    {item: "power_elixir",          w: 4},
    {item: "recycler",              w: 4},
]

export const itemPool_ror2Lunar: WeightedItem<string>[] = [
    {item: "effigy_of_grief",       w: 1},
    {item: "egocentrism",           w: 1},
    {item: "eulogy_zero",           w: 1},
    {item: "gesture",               w: 1},
    {item: "mercurial_rachis",      w: 1},
    {item: "neutronium_weight",     w: 1},
    {item: "purity",                w: 1},
    {item: "shaped_glass",          w: 1},
    {item: "stone_flux",            w: 1},
    {item: "spinel_tonic",          w: 1},
]

export const itemPool_spectralCards: WeightedItem<string>[] = [
    {item: "ankh",          w: 20},
    {item: "aura",          w: 27},
    {item: "black_hole",    w: 1},
    {item: "cryptid",       w: 2}, // This needs to be low to prevent spamming cryptid on spectral packs for infinite dice
    {item: "deja_vu",       w: 4},
    {item: "hex",           w: 16},
    {item: "ectoplasm",     w: 14},
    {item: "immolate",      w: 30},
    {item: "sigil",         w: 9},
    {item: "talisman",      w: 18},
    {item: "the_soul",      w: 1},
]

export const itemPool_tarotCards: WeightedItem<string>[] = [
    {item: "the_emperor",   w: 7}, // Lower to avoid repeats
    {item: "judgement",     w: 20},
    {item: "justice",       w: 13},
    {item: "the_moon",      w: 16},
    {item: "the_star",      w: 16},
    {item: "the_sun",       w: 16},
    {item: "the_tower",     w: 11},
    {item: "the_world",     w: 16},
    {item: "hanged_man",    w: 15},
    {item: "strength",      w: 14},
    {item: "temperance",    w: 7},
    {item: "death",         w: 6},
    {item: "hermit",        w: 4},
    {item: "the_fool",      w: 3},
]

export const itemPool_terrariaPotions: WeightedItem<string>[] = [
    {item: "dangersense_potion",    w: 15},
    {item: "lesser_healing_potion", w: 22},
    {item: "inferno_potion",        w: 18},
    {item: "swiftness_potion",      w: 19},
    {item: "luck_potion",           w: 14},
    {item: "recall_potion",         w: 10},
    {item: "regeneration_potion",   w: 12},
    {item: "super_healing_potion",  w: 11},
    {item: "ironskin_potion",       w: 8},
    {item: "red_potion",            w: 3},
    {item: "wormhole_potion",       w: 5},
    {item: "teleportation_potion",  w: 2},
]

export const itemPool_voucher: WeightedItem<string>[] = [
    {item: "antimatter",        w: 1},
    {item: "hone",              w: 2},
    {item: "liquidation",       w: 2},
    {item: "money_tree",        w: 2},
    {item: "observatory",       w: 1},
    {item: "overstock",         w: 2},
    {item: "palette",           w: 2},
    {item: "reroll_glut",       w: 2},
]

// STATUS EFFECT POOLS

// These have more details than just the effect ref due to many effect types being defined by their reg values
export const effectPool_positive: WeightedItem<{ref: string, typeOv: StatusEffectTypeOverrides, regOv: RegisterValues,}>[] = [
    {item: {ref: "dangersense", typeOv: {}, regOv: {}},                                                     w: 35},
    {item: {ref: "groundwork", typeOv: {}, regOv: {}},                                                      w: 6},
    {item: {ref: "modulus", typeOv: {}, regOv: {}},                                                         w: 15},
    {item: {ref: "parry", typeOv: {}, regOv: {}},                                                           w: 8},
    {item: {ref: "t_block_next_damage", typeOv: {}, regOv: {}},                                             w: 30},
    {item: {ref: "t_damage_fixed_to_others_on_turn_end", typeOv: {}, regOv: {}},                            w: 25},
    {item: {ref: "t_damage_inflicted_increase_modifier", typeOv: {}, regOv: {}},                            w: 15},
    {item: {ref: "t_damage_reduction_flat", typeOv: {}, regOv: {numRegs: {damageReduction: 5}}},            w: 20},
    {item: {ref: "t_damage_reduction_modifier", typeOv: {}, regOv: {}},                                     w: 18},
    {item: {ref: "t_heal_on_movement", typeOv: {}, regOv: {}},                                              w: 12},
    {item: {ref: "t_heal_fixed_on_turn_end", typeOv: {name: "Vitality"}, regOv: {numRegs: {heal: 5}}},      w: 7},
    {item: {ref: "t_heal_fixed_on_turn_start_and_end", typeOv: {}, regOv: {}},                              w: 15},
    {item: {ref: "t_luck_increase", typeOv: {}, regOv: {}},                                                 w: 10},
    {item: {ref: "t_movement_increase_flat", typeOv: {name: "Velocity"}, regOv: {numRegs: {increase: 3}}},  w: 8},
    {item: {ref: "t_movement_multiplier_increase_flat", typeOv: {name: "Movement Mult"}, regOv: {}},        w: 12},
    {item: {ref: "t_movement_increase_modifier", typeOv: {}, regOv: {numRegs: {percentIncrease: 0.3}}},     w: 4},
    {item: {ref: "t_luck_increase", typeOv: {}, regOv: {}},                                                 w: 10},
]

export const effectPool_negative: WeightedItem<{ref: string, typeOv: StatusEffectTypeOverrides, regOv: RegisterValues,}>[] = [
    {item: {ref: "antiheal", typeOv: {}, regOv: {}},                                                                            w: 10},
    {item: {ref: "directionally_challenged", typeOv: {}, regOv: {}},                                                            w: 13},
    {item: {ref: "plague", typeOv: {}, regOv: {}},                                                                              w: 2},
    {item: {ref: "stupidity", typeOv: {}, regOv: {}},                                                                           w: 18},
    {item: {ref: "t_card_on_turn_start_negative", typeOv: {hidden: false}, regOv: {}},                                          w: 5},
    {item: {ref: "t_damage_on_movement", typeOv: {}, regOv: {}},                                                                w: 12},
    {item: {ref: "t_damage_fixed_on_turn_end", typeOv: {}, regOv: {}},                                                          w: 25},
    {item: {ref: "t_damage_fixed_nl_on_turn_start", typeOv: {name: "Withered"}, regOv: {numRegs: {damage: 3}}},                 w: 7},
    {item: {ref: "t_damage_increase_flat", typeOv: {}, regOv: {numRegs: {damageIncrease: 4}}},                                  w: 19},
    {item: {ref: "t_damage_increase_modifier", typeOv: {name: "Glass Soul"}, regOv: {numRegs: {percentDamageIncrease: 2}}},     w: 4},
    {item: {ref: "t_death_mark", typeOv: {}, regOv: {}},                                                                        w: 2},
    {item: {ref: "t_explode_on_effect_end", typeOv: {}, regOv: {}},                                                             w: 8},
    {item: {ref: "t_immobile", typeOv: {name: "?ICE[Frozen]", imgOverride: "frozen",}, regOv: {}},                              w: 5},
    {item: {ref: "t_movement_cap", typeOv: {}, regOv: {}},                                                                      w: 10},
    {item: {ref: "t_movement_reduction_flat", typeOv: {name: "Fatigued"}, regOv: {numRegs: {decrease: 3}}},                     w: 9},
    {item: {ref: "t_movement_reduction_modifier", typeOv: {}, regOv: {}},                                                       w: 25},
    {item: {ref: "t_silence", typeOv: {}, regOv: {}},                                                                           w: 15},
    {item: {ref: "t_slip_chance", typeOv: {name: "Slippery"}, regOv: {numRegs: {chance: 0.15}}},                                w: 9},
    {item: {ref: "wobbly", typeOv: {}, regOv: {}},                                                                              w: 4},
]

// TILE POOLS

// General Random Tile Roll
export const tilePool_generalRandom: WeightedItem<string>[] = [
    {item: "acupuncture",       w: 16},
    {item: "balatro",           w: 1},
    {item: "blessingCard",      w: 3},
    {item: "bloodShrine",       w: 2},
    {item: "booster",           w: 7},
    {item: "booster_massive",     w: 1},
    {item: "booster_slow",      w: 3},
    {item: "cataclysmCard",     w: 12},
    {item: "cataclysmCard_many",w: 1},
    {item: "chanceShrine",      w: 2},
    {item: "chaos_small",       w: 9},
    {item: "chaos_large",       w: 6},
    {item: "curseCard",         w: 22},
    {item: "curseCard_many",    w: 2},
    {item: "damage_small",      w: 18},
    {item: "damage_large",      w: 14},
    {item: "death",             w: 6},
    {item: "dropOfChaos",       w: 3},
    {item: "halt",              w: 1},
    {item: "heal_small",        w: 18},
    {item: "heal_large",        w: 10},
    {item: "hydrate_small",     w: 11},
    {item: "hydrate_large",     w: 4},
    {item: "investment",        w: 1},
    {item: "item_box",          w: 7},
    {item: "item_box_corrupt",  w: 2},
    {item: "job",               w: 5},
    {item: "loki",              w: 1},
    {item: "lose_money_small",  w: 15},
    {item: "lose_money_large",  w: 9},
    {item: "minigame_gamble",   w: 1},
    {item: "minigame_solo",     w: 3},
    {item: "minus_3",           w: 12},
    {item: "minus_5",           w: 6},
    {item: "minus_7",           w: 3},
    {item: "money_small",       w: 18},
    {item: "money_large",       w: 10},
    {item: "money_massive",     w: 5},
    {item: "mysteryCard",       w: 8},
    {item: "payout_small",      w: 9},
    {item: "payout_large",      w: 3},
    {item: "plusMinus_2",       w: 17},
    {item: "plusMinus_4",       w: 13},
    {item: "plusMinus_6",       w: 6},
    {item: "portal_hell",       w: 3},
    //{item: "shop_basic",        w: 2},
    //{item: "shop_corrupt",      w: 1},
    //{item: "shop_dice",         w: 2},
    //{item: "shop_highEnd",      w: 1},
    {item: "twilight_lotus",    w: 1},
    {item: "voice",             w: 5},
    {item: "whirlpool",         w: 8},
]

// Dance Floor Tiles swap randomly between different types with slight weightings for balance
export const tilePool_danceFloor: WeightedItem<string>[] = [
    {item: "dance_black",       w: 3},
    {item: "dance_blue",        w: 15},
    {item: "dance_crimson",     w: 10},
    {item: "dance_cyan",        w: 15},
    {item: "dance_green",       w: 14},
    {item: "dance_orange",      w: 7},
    {item: "dance_pink",        w: 7},
    {item: "dance_purple",      w: 15},
    {item: "dance_rainbow",     w: 2},
    {item: "dance_red",         w: 14},
    {item: "dance_sangria",     w: 7},
    {item: "dance_turquoise",   w: 10},
    {item: "dance_verdant",     w: 9},
    {item: "dance_white",       w: 6},
    {item: "dance_yellow",      w: 15},
]

// General Random Healing Tile Roll
export const tilePool_healing: WeightedItem<string>[] = [
    {item: "acupuncture",       w: 6},
    {item: "blessingCard",      w: 5},
    {item: "heal_small",        w: 22},
    {item: "heal_large",        w: 20},
    {item: "hydrate_small",     w: 18},
    {item: "hydrate_large",     w: 13},
    {item: "hydrate_massive",   w: 1},
    {item: "loki",              w: 4},
]

// General Random Money Tile Roll
export const tilePool_money: WeightedItem<string>[] = [
    {item: "blessingCard",      w: 5},
    {item: "bloodShrine",       w: 3},
    {item: "chanceShrine",      w: 4},
    {item: "item_box",          w: 14},
    {item: "item_box_corrupt",  w: 3},
    {item: "minigame_gamble",   w: 2},
    {item: "money_small",       w: 19},
    {item: "money_large",       w: 16},
    {item: "money_massive",     w: 11},
    {item: "payout_small",      w: 13},
    {item: "payout_large",      w: 5},
]

// MISC POOLS

// Modifier pool limited to options used by items, with dice that are assumed to already be equipped and hence cannot have their durability changed
export const modifierPool_randomEquippedStreamlined: WeightedItem<string>[] = [
    {item: "contract",      w: 3},
    {item: "foil",          w: 40},
    {item: "gilded",        w: 25},
    {item: "heirloom",      w: 1},
    {item: "loaded",        w: 15},
    {item: "lucky",         w: 50},
    {item: "polychrome",    w: 30},
    {item: "glass",         w: 5},
    {item: "tungsten",      w: 9},
]

// Playing Card pools. Does NOT include suit, just rank details
export const playingCardPool_regular: WeightedItem<{values: number[], pokerValues: number[], charOverride: string, largeLetter: boolean, name?: string}>[] = [
    {item: {values: [1, 11],    pokerValues: [1, 14],   charOverride: 'A',      largeLetter: false, name: "Ace"},   w: 5},  // Ace
    {item: {values: [2],        pokerValues: [2],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [3],        pokerValues: [3],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [4],        pokerValues: [4],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [5],        pokerValues: [5],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [6],        pokerValues: [6],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [7],        pokerValues: [7],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [8],        pokerValues: [8],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [9],        pokerValues: [9],       charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [10],       pokerValues: [10],      charOverride: '',       largeLetter: false},   w: 4},
    {item: {values: [10],       pokerValues: [11],      charOverride: 'J',      largeLetter: true,  name: "Jack"},    w: 5},  // Jack
    {item: {values: [10],       pokerValues: [12],      charOverride: 'Q',      largeLetter: true,  name: "Queen"},   w: 5},  // Queen
    {item: {values: [10],       pokerValues: [13],      charOverride: 'K',      largeLetter: true,  name: "King"},    w: 5},  // King
]

export const playingCardPool_weird: WeightedItem<{values: number[], pokerValues: number[], charOverride: string, largeLetter: boolean, name?: string}>[] = [
    // Whole values
    {item: {values: [0],            pokerValues: [0],           charOverride: '',       largeLetter: false},    w: 11},
    {item: {values: [1],            pokerValues: [1],           charOverride: '',       largeLetter: false},    w: 8},  // 1, not 11, so not same as ace
    {item: {values: [4],            pokerValues: [4],           charOverride: '4',      largeLetter: true},     w: 2},  // Just a 4 but with the symbol
    {item: {values: [2, 7],         pokerValues: [2, 7],        charOverride: '2|7',    largeLetter: true},     w: 1},  // Worst Poker hand
    {item: {values: [11],           pokerValues: [11],          charOverride: '',       largeLetter: false},    w: 7},
    {item: {values: [12],           pokerValues: [12],          charOverride: '',       largeLetter: false},    w: 4},
    {item: {values: [13],           pokerValues: [13],          charOverride: '',       largeLetter: false},    w: 4},
    {item: {values: [14],           pokerValues: [14],          charOverride: '',       largeLetter: false},    w: 4},
    {item: {values: [15],           pokerValues: [15],          charOverride: '',       largeLetter: false},    w: 4},
    {item: {values: [16],           pokerValues: [16],          charOverride: '',       largeLetter: false},    w: 3},
    {item: {values: [21],           pokerValues: [21],          charOverride: '',       largeLetter: false},    w: 6},
    {item: {values: [2, 22],        pokerValues: [2, 28],       charOverride: '2A',     largeLetter: true,      name: "2*Ace"},    w: 2},
    {item: {values: [50],           pokerValues: [50],          charOverride: '',       largeLetter: false},    w: 1},
    {item: {values: [10, 110],      pokerValues: [10, 140],     charOverride: '10A',    largeLetter: true,      name: "10*Ace"},   w: 1},
    {item: {values: [661],          pokerValues: [661],         charOverride: '',       largeLetter: false},    w: 1},

    // Halfs    
    {item: {values: [0.5, 5.5],     pokerValues: [0.5, 7],      charOverride: 'A/2',    largeLetter: true,      name: "Half Ace"}, w: 5},
    {item: {values: [0.5],          pokerValues: [0.5],         charOverride: '',       largeLetter: false},    w: 9},  // Half
    {item: {values: [1.5],          pokerValues: [1.5],         charOverride: '',       largeLetter: false},    w: 4},
    {item: {values: [2.5],          pokerValues: [2.5],         charOverride: '',       largeLetter: false},    w: 3},
    {item: {values: [3.5],          pokerValues: [3.5],         charOverride: '',       largeLetter: false},    w: 3},
    {item: {values: [4.5],          pokerValues: [4.5],         charOverride: '',       largeLetter: false},    w: 3},
    // Decimals beyond these ^^^ are accounted for in the RNG rank event

    // Base Negatives
    {item: {values: [-11, -1],      pokerValues: [-14, -1],     charOverride: '-A',     largeLetter: true,      name: "-Ace"},     w: 1},
    {item: {values: [-1],           pokerValues: [-1],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-2],           pokerValues: [-2],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-3],           pokerValues: [-3],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-4],           pokerValues: [-4],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-5],           pokerValues: [-5],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-6],           pokerValues: [-6],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-7],           pokerValues: [-7],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-8],           pokerValues: [-8],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-9],           pokerValues: [-9],          charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-10],          pokerValues: [-10],         charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-10],          pokerValues: [-11],         charOverride: '-J',     largeLetter: true,      name: "-Jack"},    w: 1},
    {item: {values: [-10],          pokerValues: [-12],         charOverride: '-Q',     largeLetter: true,      name: "-Queen"},   w: 1},
    {item: {values: [-10],          pokerValues: [-13],         charOverride: '-K',     largeLetter: true,      name: "-King"},    w: 1},

    // Extra Negatives  
    {item: {values: [-0.5],         pokerValues: [-0.5],        charOverride: '',       largeLetter: false},    w: 1},
    {item: {values: [-11],          pokerValues: [-11],         charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [-21],          pokerValues: [-21],         charOverride: '',       largeLetter: false},    w: 1},

    // Other niche decimals 
    {item: {values: [0.1],          pokerValues: [0.1],         charOverride: '',       largeLetter: false},    w: 8},
    {item: {values: [4.99],         pokerValues: [4.99],        charOverride: '',       largeLetter: false},    w: 3},
    {item: {values: [6.7],          pokerValues: [6.7],         charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [7.77],         pokerValues: [7.77],        charOverride: '',       largeLetter: false},    w: 2},
    {item: {values: [9.99],         pokerValues: [9.99],        charOverride: '',       largeLetter: false},    w: 3},
    {item: {values: [10.1],         pokerValues: [10.1],        charOverride: '',       largeLetter: false},    w: 4},

    // Special symbols  
    {item: {values: [-3.14159],     pokerValues: [-3.14159],    charOverride: '-π',     largeLetter: false},    w: 1},
    {item: {values: [-1],           pokerValues: [-1],          charOverride: 'e^(iπ)', largeLetter: false},    w: 1},
    {item: {values: [0.000001],     pokerValues: [0.000001],    charOverride: 'ε₀',     largeLetter: true},     w: 3},
    {item: {values: [1.008],        pokerValues: [1.008],       charOverride: 'H',      largeLetter: true,      name: "Hydrogen Atomic Weight"},    w: 1},
    {item: {values: [2.71828],      pokerValues: [2.71828],     charOverride: 'e',      largeLetter: false},    w: 7},
    {item: {values: [3.14159],      pokerValues: [3.14159],     charOverride: 'π',      largeLetter: false},    w: 8},
    {item: {values: [3.333333],     pokerValues: [3.333333],    charOverride: '10/3',   largeLetter: false},    w: 2},
    {item: {values: [6],            pokerValues: [6],           charOverride: '14-9',   largeLetter: false},    w: 3},
    {item: {values: [7.28172],      pokerValues: [7.28172],     charOverride: '10-e',   largeLetter: false},    w: 1},
    {item: {values: [8.314],        pokerValues: [8.314],       charOverride: 'R',      largeLetter: false,     name: "Universal Gas Constant"},    w: 1},
    {item: {values: [9.81],         pokerValues: [9.81],        charOverride: 'g',      largeLetter: false},    w: 6},
    {item: {values: [21],           pokerValues: [21],          charOverride: '9+10',   largeLetter: false},    w: 1},
    {item: {values: [47.642],       pokerValues: [47.642],      charOverride: 'bala',   largeLetter: true,      name: "Bala"},    w: 1},  // BA1A in hex /100

    // Other
    {item: {values: [0, 1],         pokerValues: [0, 1],        charOverride: 'b',      largeLetter: true,      name: "Bit"},     w: 4},
    {item: {values: [-5, 5],        pokerValues: [-5, 5],       charOverride: '±5',     largeLetter: true},     w: 2},
    {item: {values: [-8, 8],        pokerValues: [-8, 8],       charOverride: '±8',     largeLetter: true},     w: 2},
    {item: {values: [11],           pokerValues: [14],          charOverride: 'K+1',    largeLetter: true,      name: "King+1"},  w: 3},
    {item: {values: [12],           pokerValues: [15],          charOverride: 'K+2',    largeLetter: true,      name: "King+2"},  w: 1},
]