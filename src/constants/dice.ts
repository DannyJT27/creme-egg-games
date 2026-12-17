// DICE TYPES AND DICE MODIFIERS
// Note that individual dice are attached to a Shop Item, which contain information regarding its rarity and price

import { accessCurrentTurnChar, accessDiceReg, accessDiceRollValueReg } from "../helpers/action-utils/action-register-access"
import { computeEffectiveValue_diceValueModifier } from "../helpers/action-utils/action-value-effects"
import { runAction_alert, runAction_overlay, runAction_damage, runAction_editDiceTurns, runAction_editDiceValues, runAction_effect, runAction_heal, runAction_ifElse_chance, runAction_ifElse_condition, runAction_loadReg_diceRolledValue, runAction_loadReg_movementsRemainingUpdate, runAction_loopGen_number, runAction_money, runAction_sound, runAction_waitSeconds } from "../helpers/actions"
import { randomNumberRange } from "../helpers/rng"
import type { DiceModifier, DiceType } from "../types/types"

// TBC:
// - Movement Mult in the future, added by some dice like the tetrahedrons. Can add Holographic as a modifier that gives +10% mult

export const DICE = { 

    coin: {
        ref: "coin", info: {name: "Coin",
        description: "1 and 2."},
        imgUrl: "coin",
        values: [1, 2],
        luck: 0,
        incompatibleModifiers: ["fragmented"],
        actionsOnRoll: [],
        cost: 1,
        weight: 250,
    },

    d0: {
        ref: "d0", info: {name: "D0",
        description: "0."},
        imgUrl: "d0",
        values: [0],
        luck: 0,
        incompatibleModifiers: [
            "evil",
            "contract",
            "foil",
            "gilded",
            "glass",
            "unbalanced",
            "polychrome",
            "loaded",
            "lucky", 
            "fragmented", 
            "tungsten",
        ],
        actionsOnRoll: [],
        cost: 1,
        weight: 0, // Not a shop item, used for immobile bots
        overrideRarity: "common",
    },

    d1: {
        ref: "d1", info: {name: "D1",
        description: "1."},
        imgUrl: "d1",
        values: [1],
        luck: 0,
        incompatibleModifiers: ["lucky", "loaded", "unbalanced", "fragmented", "tungsten"], // Already 1 value
        actionsOnRoll: [],
        cost: 1,
        weight: 200,
    },

    d10: {
        ref: "d10", info: {name: "D10",
        description: "1 to 10."},
        imgUrl: "d10",
        values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        luck: 0,
        incompatibleModifiers: [] ,
        actionsOnRoll: [],
        cost: 35,
        weight: 40,
    },

    d10_roam: {
        ref: "d10_roam", info: {name: "Roamer's D10",
        description: "-10 to 10 (excluding 0)."},
        imgUrl: "d10roam",
        values: [-10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        luck: 0,
        incompatibleModifiers: ["evil"], // Perfectly balanced
        actionsOnRoll: [],
        cost: 14,
        weight: 160,
    },

    d13: {
        ref: "d13", info: {name: "D13",
        description: "1 to 12, ?DEVIL[-13]."},
        imgUrl: "d13",
        values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, -13],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 52,
        weight: 30,
    },

    d2: {
        ref: "d2", info: {name: "D2",
        description: "1, 2."},
        imgUrl: "d2",
        values: [1],
        luck: 0,
        incompatibleModifiers: ["fragmented"],
        actionsOnRoll: [],
        cost: 2,
        weight: 0, // Non-shop
        overrideRarity: "common",
    },
    
    d20: {
        ref: "d20", info: {name: "D20",
        description: "1 to 20."},
        imgUrl: "d20",
        values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 80,
        weight: 5,
    },

    d20_rental: {
        ref: "d20_rental", info: {name: "?MONEY[Rental] D20",
        description: "1 to 20. Lose ?MONEY[Money] equal to the absolute value of the number rolled."},
        imgUrl: "rentald20",
        values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
        luck: 0,
        incompatibleModifiers: [
            "gilded", // Negation
            "glass", // Bugged, better to just not let happen than to fix :p
        ], 
        actionsOnRoll: [
            () => runAction_sound("money", 0.7, 0.8),
            () => runAction_money(accessCurrentTurnChar(), 0 - Math.abs(accessDiceRollValueReg())),
        ],
        cost: 10,
        weight: 30,
    },

    d20_sqrt: {
        ref: "d20_sqrt", info: {name: "D√20",
        description: "Square Roots of 1 to 20 (one decimal place)."},
        imgUrl: "sqrt",
        values: [1, 1.4, 1.7, 2, 2.2, 2.4, 2.6, 2.8, 3, 3.2, 3.3, 3.5, 3.6, 3.7, 3.9, 4, 4.1, 4.2, 4.4, 4.5],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 7.07,
        weight: 170,
    },

    d3: {
        ref: "d3", info: {name: "D3",
        description: "1 to 3."},
        imgUrl: "d3",
        values: [1, 2, 3],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 4,
        weight: 0, // Non-shop
        overrideRarity: "common",
    },

    d4: {
        ref: "d4", info: {name: "D4",
        description: "1 to 4."},
        imgUrl: "d4",
        values: [1, 2, 3, 4],
        luck: 0,
        incompatibleModifiers: [] ,
        actionsOnRoll: [],
        cost: 8,
        weight: 240,
    },

    d4_binary: {
        ref: "d4_binary", info: {name: "Binary D4",
        description: "0, 1, 10, 11."},
        imgUrl: "d4pixel",
        values: [0, 1, 10, 11],
        luck: 0,
        incompatibleModifiers: [] ,
        actionsOnRoll: [],
        cost: 48,
        weight: 24,
    },

    d4_factorial: {
        ref: "d4_factorial", info: {name: "D4!",
        description: "1, 2, 6, 24."},
        imgUrl: "factorial",
        values: [1, 2, 6, 24],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 120,
        weight: 19,
    },
    
    d5: {
        ref: "d5", info: {name: "D5",
        description: "1 to 5."},
        imgUrl: "d5",
        values: [1, 2, 3, 4, 5],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 12,
        weight: 0, // Non-shop
        overrideRarity: "common",
    },

    d6: {
        ref: "d6", info: {name: "D6",
        description: "1 to 6."},
        imgUrl: "d6",
        values: [1, 2, 3, 4, 5, 6],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 15,
        weight: 275,
    },

    d6_choose: {
        ref: "d6_choose", info: {name: "C(6, D6)",
        description: "1, 6, 6, 15, 15, 20."},
        imgUrl: "d6_choose",
        values: [1, 6, 6, 15, 15, 20],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 99,
        weight: 6,
    },

    d6_ext: {
        ref: "d6_ext", info: {name: "D6 - Extension Pack DLC",
        description: "-3, -2, -1, 7, 8, 9."},
        imgUrl: "d6plus",
        values: [-3, -2, -1, 7, 8, 9],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 16.5,
        weight: 125,
    },

    d6_green: {
        ref: "d6_green", info: {name: "Green D6",
        description: "1 to 6. ?HEAL[Heal] the rolled value (if positive)."},
        imgUrl: "greend6",
        values: [1, 2, 3, 4, 5, 6],
        luck: 0,
        incompatibleModifiers: [
            "contract", // Negation
            "glass", // Bugged, better to just not let happen than to fix :p
        ], 
        actionsOnRoll: [
            () => runAction_ifElse_condition(accessDiceRollValueReg() >= 0.5, 2, 0),
            // TRUE v
                () => runAction_sound("heal", 0.7, Math.min(1.5, 0.5 + (0.1 * Math.max(0, accessDiceRollValueReg())))),
                () => runAction_heal(accessCurrentTurnChar(), Math.round(accessDiceRollValueReg())),
        ],
        cost: 31,
        weight: 75,
    },

    d6_paint: {
        ref: "d6_paint", info: {name: "MS Paint D6",
        description: "6 random values between -6 and 10 (values chosen upon being equipped)."},
        imgUrl: "paintd6",
        values: [], // Special case handled in dice action
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 10.1,
        weight: 181,
    },

    d6_powder: {
        ref: "d6_powder", info: {name: "D6 Powder",
        description: "1.0 to 6.0 (increments of 0.1)."},
        imgUrl: "powder",
        values: Array.from({length: 51}, (_, i) => Math.round((1 + i * 0.1) * 10) / 10),
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 14.9,
        weight: 101,
    },

    d6_prime: {
        ref: "d6_prime", info: {name: "Prime D6",
        description: "2, 3, 5, 7, 11, ?DEVIL[-13]."},
        imgUrl: "d6odd",
        values: [2, 3, 5, 7, 11, -13],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 29,
        weight: 140,
    },

    d6_seven: {
        ref: "d6_seven", info: {name: "D6+7",
        description: "8 to 13."},
        imgUrl: "d67",
        values: [8, 9, 10, 11, 12, 13],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 67,
        weight: 6,
    },
    
    d6_susp: {
        ref: "d6_susp", info: {name: "Suspicious D6",
        description: "1 to 6. ?LUCK[Might be a bit Lucky]."}, // Is actually just 6 over and over realistically
        imgUrl: "d6",
        values: [1, 2, 3, 4, 5, 6],
        luck: 33,
        incompatibleModifiers: ["loaded", "lucky", "unbalanced"], // No point
        actionsOnRoll: [],
        cost: 30,
        weight: 77,
    },

    d7: {
        ref: "d7", info: {name: "D7",
        description: "1 to 7."},
        imgUrl: "d7",
        values: [1, 2, 3, 4, 5, 6, 7],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 21,
        weight: 0, // Non-shop
        overrideRarity: "uncommon",
    },

    d8: {
        ref: "d8", info: {name: "D8",
        description: "1 to 8."},
        imgUrl: "d8",
        values: [1, 2, 3, 4, 5, 6, 7, 8],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 27,
        weight: 150,
    },

    d8_fib: {
        ref: "d8_fib", info: {name: "Fibonacci D8",
        description: "1, 1, 2, 3, 5, 8, ?DEVIL[-13], 21."},
        imgUrl: "d8fib",
        values: [1, 1, 2, 3, 5, 8, -13, 21],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 55,
        weight: 55,
    },

    d9: {
        ref: "d9", info: {name: "D9",
        description: "1 to 9."},
        imgUrl: "d9",
        values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 30,
        weight: 0, // Non-shop
        overrideRarity: "rare",
    },

    dietosis: {
        ref: "d4", info: {name: "Dietosis",
        description: "All weighted possible values of rolling 2 D6s."},
        imgUrl: "dietosis",
        values: [2, 3,3, 4,4,4, 5,5,5,5, 6,6,6,6,6, 7,7,7,7,7,7, 8,8,8,8,8, 9,9,9,9, 10,10,10, 11,11, 12],
        luck: 0,
        incompatibleModifiers: [] ,
        actionsOnRoll: [],
        cost: 36,
        weight: 18,
    },

    exponent: {
        ref: "exponent", info: {name: "?METAL[D{e}]",
        description: "Starts as 1 to 5. Increase the maximum of the value range by the rolled value each roll."},
        imgUrl: "exponent",
        values: [1, 2, 3, 4, 5],
        luck: 0,
        incompatibleModifiers: [
            "foil", // Doesn't work
            "evil", // Ruins the logic with negative numbers
            "fragmented", // Too low starting point + would be instantly ignored after the first roll
            "tungsten", // Negation of the purpose of this dice
            "counterfeit",
        ], 
        actionsOnRoll: [
            () => runAction_editDiceValues(accessDiceReg(), Array.from({length: Math.max(...accessDiceReg().values) + Math.floor(accessDiceRollValueReg())}, (_, i) => i + 1)),
        ],
        cost: 27.18, // 10 * e
        weight: 2,
    },

    jackpot: {
        ref: "jackpot", info: {name: "?LUCK[The Jackpot].",
        description: "Fifty -1s, 33. ?LUCK[+1 Luck]. Gain ?MONEY[$150] if the rolled value is above 0."},
        imgUrl: "jackpot",
        values: [...Array(50).fill(-1), 33],
        luck: 1,
        incompatibleModifiers: [ // All of these ruin the fun
            "contract", 
            "glass",
            "unbalanced",
            "tungsten",
            "fragmented",
        ],
        actionsOnRoll: [
            () => runAction_ifElse_condition(accessDiceRollValueReg() > 0, 6, 0),
            // TRUE v
                () => runAction_money(accessCurrentTurnChar(), 150),
                () => runAction_sound("jackpot", 1, 1.1),
                () => runAction_loopGen_number(4, 3),
                // LOOP v
                    () => runAction_sound("money", 0.8, 1.2),
                    () => runAction_overlay("jackpot", '#c5c568', 0.1, 10, 0, 100),
                    () => runAction_waitSeconds(0.15),
        ],
        cost: 7.77,
        weight: 15,
    },

    magic8ball: {
        ref: "magic8ball", info: {name: "?VIOLET[Magic 8-Ball]",
        description: "?NRANGE[(1 -> 8)] (values chosen upon being equipped using your ?CHAOS[Variance Factor]). ?GRAY[-1 Luck]."},
        imgUrl: "8ball",
        values: [], // Special case handled in dice action
        luck: -1,
        incompatibleModifiers: [
            "loaded", // Way too OP with too much variance. Max luck should be 0.
            "fragmented", // Ruins the point of variance.
        ], 
        cost: 8,
        actionsOnRoll: [],
        weight: 2,
    },

    minmax: {
        ref: "minmax", info: {name: "Minmax D6",
        description: "1 and 6."},
        imgUrl: "minmax",
        values: [1, 6],
        luck: 0,
        incompatibleModifiers: ["fragmented"],
        actionsOnRoll: [],
        cost: 16,
        weight: 80,
    },

    pi: {
        ref: "pi", info: {name: "Pi",
        description: "First 10 digits of Pi."},
        imgUrl: "pi",
        values: [1, 1, 2, 3, 3, 4, 5, 5, 6, 9], 
        luck: 0,
        incompatibleModifiers: [] ,
        actionsOnRoll: [],
        cost: 59,
        weight: 59,
    },

    oops: {
        ref: "oops", info: {name: "Oops! All 6s",
        description: "Six 6s. Whilst equipped, all ?CHANCE[% Chance]-based effects are twice as likely to hit ?TURN[during your Turn]."},
        imgUrl: "oops",
        values: [6, 6, 6, 6, 6, 6],
        luck: 0,
        incompatibleModifiers:  [
            "loaded", "lucky", "unbalanced", "fragmented", // No point
            "glass" // This is because Glass has a 50% chance to break, meaning a Glass Oops would be guaranteed to break
        ],
        actionsOnRoll: [], // No actions - presence used in computeEffectiveValue_chance
        cost: 6.66,
        weight: 33,
    },

    revolver: {
        ref: "revolver", info: {name: "Russian Revolver",
        description: "Five 7s, ?EVIL[-25]."},
        imgUrl: "revolver",
        values: [-25, 7, 7, 7, 7, 7],
        luck: 0,
        incompatibleModifiers: [
            "fragmented",
            "loaded",
            "lucky",
            "unbalanced",
            "tungsten",
        ],
        actionsOnRoll: [
            () => runAction_ifElse_condition(accessDiceRollValueReg() <= -7, 1, 1),
            // TRUE v
                () => runAction_sound("gun", 0.5, randomNumberRange(0.9, 1.1)),
            // FALSE v
                () => runAction_sound("gun_click", 0.8, randomNumberRange(0.9, 1.1)),
        ],
        cost: 11.11,
        weight: 99,
    },

    tesseract: {
        ref: "tesseract", info: {name: "Tesseract",
        description: "1, 4, 9, 16, 25, 36."},
        imgUrl: "tesseract",
        values: [1, 4, 9, 16, 25, 36],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 100,
        weight: 4,
    },

    triangle: {
        ref: "triangle", info: {name: "Triangle of D6s",
        description: "1, 3, 6, 10, 15, 21."},
        imgUrl: "triangle",
        values: [1, 3, 6, 10, 15, 21],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 66,
        weight: 10,
    },

    two_d6: {
        ref: "two_d6", info: {name: "2-D6",
        description: "1, 2, 5, 6."},
        imgUrl: "2dd6",
        values: [1, 2, 5, 6],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 14,
        weight: 123,
    },

    two_power_d5: {
        ref: "two_power_d5", info: {name: "2^D5",
        description: "1, 2, 4, 8, 16."},
        imgUrl: "2xd5",
        values: [1, 2, 4, 8, 16],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 48,
        weight: 32,
    },

    void_orb: {
        ref: "void_orb", info: {name: "Otherworldly Transport",
        description: "15 to 30."},
        imgUrl: "void_orb",
        values: [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30],
        luck: 0,
        incompatibleModifiers: [],
        actionsOnRoll: [],
        cost: 4999,
        weight: 0, // Not accessible for players
        overrideRarity: "legendary",
    },

} satisfies Record<string, DiceType>

export type DiceTypeRef = keyof typeof DICE

export const DICE_MODIFIERS = {

    // FOR BASE D6 ONLY (?)

    eternal: { 
        ref: "eternal", info: {name: "Eternal",
        description: " ?TURN[Unlimited Durability]. Cannot be destroyed.", quip: "This dice will never leave you."},
        material: true, // Most material effects counteract the point of eternal
        costModifier: 5,
        valueModifier: 1,
        extraTurnsLeft: 0,
        extraLuck: 0,
        chanceInTenThousand: 0, //1 for the lols?
        actionsOnRoll: [],
        // Presence is searched for in durability algorithm
    },

    // Available in shop:

    contract: {
        ref: "contract", info: {name: "?DEVIL[Contract]",
        description: "?DEVIL[*3 Roll Value]. Take ?DMG[Non-Lethal Damage] equal to half of the absolute rolled value (rounded down). If you end up on ?HEALTH[1 Health], this dice will be ?DEEPRED[destroyed] and you will be ?DEVIL[marked for death].", quip: ""},
        material: false,
        costModifier: 0,
        valueModifier: 3,
        extraTurnsLeft: 0,
        extraLuck: 0,
        chanceInTenThousand: 33,
        actionsOnRoll: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), Math.floor(Math.abs(accessDiceRollValueReg()) / 2), "$name somehow died to a Non-Lethal damage source.", {sfx: "damage_taken", vol: 0.5}, true),
            () => runAction_ifElse_condition(accessCurrentTurnChar().currentHealth === 1, 3, 0),
            // TRUE v
                () => runAction_sound("contract", 0.6, 1),
                () => runAction_editDiceTurns(accessDiceReg(), 0), // Marks dice to be broken
                () => runAction_effect(accessCurrentTurnChar(), "t_death_mark", {name: "Broken Contract", hidden: true}, {strRegs: {damageMessage: "$name didn't read the ?DEVIL[terms and conditions]."}}, 1, false)
        ],
    },

    counterfeit: {
        ref: "counterfeit", info: {name: "?BROWN[Counterfeit]",
        description: "Cheaper. ?TURN[-1 Durability].", quip: ""},
        material: false,
        costModifier: 0.4,
        valueModifier: 1,
        extraTurnsLeft: -1,
        extraLuck: 0,
        chanceInTenThousand: 300,
        actionsOnRoll: [],
    },

    evil: {
        ref: "evil", info: {name: "?EVIL[Evil]",
        description: "?EVIL[*-1 Roll Value]. ?TURN[+1 Durability].", quip: ""},
        material: false,
        costModifier: 0.8,
        valueModifier: -1,
        extraTurnsLeft: 1,
        extraLuck: 0,
        chanceInTenThousand: 66,
        actionsOnRoll: [],
    },

    foil: {
        ref: "foil", info: {name: "?MOVE[Foil]",
        description: "?MOVE[+1 Turn Movement] (added after multiplicative effects).", quip: ""},
        material: false,
        costModifier: 1.3,
        valueModifier: 1,
        extraTurnsLeft: 0,
        extraLuck: 0,
        chanceInTenThousand: 120,
        actionsOnRoll: [
            () => runAction_sound("foil", 0.8, randomNumberRange(0.8, 1.2)),
            () => runAction_loadReg_movementsRemainingUpdate(1, false), // second param prevents movement trigger
            () => runAction_loadReg_diceRolledValue(accessDiceRollValueReg() + 1, "#87c9d4"), // Bug: currently doesn't properly work with tungsten dice first roll.
        ],
    },

    gilded: {
        ref: "gilded", info: {name: "?GOLDEN[Gilded]",
        description: "Obtain ?MONEY[Money] equal to twice the rolled value.", quip: ""},
        material: false,
        costModifier: 1.5,
        valueModifier: 1,
        extraTurnsLeft: 0,
        extraLuck: 0,
        chanceInTenThousand: 50,
        actionsOnRoll: [
            () => runAction_sound("money", 1, 1.1),
            () => runAction_money(accessCurrentTurnChar(), accessDiceRollValueReg() * 2),
        ]
    },

    heirloom: {
        ref: "heirloom", info: {name: "?HEIRLOOM[Heirloom]",
        description: "?TURN[-1 Durability]. Durability decrements on ?DEEPRED[Death] instead of on ?TURN[Turn End].", quip: ""},
        material: false,
        costModifier: 4,
        valueModifier: 1,
        extraTurnsLeft: -1,
        extraLuck: 0,
        chanceInTenThousand: 8,
        actionsOnRoll: [],
    },

    loaded: {
        ref: "loaded", info: {name: "?TURN[Loaded]",
        description: "?LUCK[+2 Luck]. ?TURN[-1 Durability].", quip: ""},
        material: false,
        costModifier: 1.6,
        valueModifier: 1,
        extraTurnsLeft: -1,
        extraLuck: 2,
        chanceInTenThousand: 75,
        actionsOnRoll: [],
    },

    lucky: {
        ref: "lucky", info: {name: "?LUCK[Lucky]",
        description: "?LUCK[+1 Luck].", quip: ""},
        material: false,
        costModifier: 1.2,
        valueModifier: 1,
        extraTurnsLeft: 0,
        extraLuck: 1,
        chanceInTenThousand: 177,
        actionsOnRoll: [],
    },

    polychrome: {
        ref: "polychrome", info: {name: "?RAINBOW[Polychrome]",
        description: "?RAINBOW[*1.5 Roll Value].", quip: ""},
        material: false,
        costModifier: 2,
        valueModifier: 1.5,
        extraTurnsLeft: 0,
        extraLuck: 0,
        chanceInTenThousand: 40,
        actionsOnRoll: [
            () => runAction_sound("polychrome", 0.8, randomNumberRange(1.3, 1.6)),
        ],
    },
        
    refined: {
        ref: "refined", info: {name: "?SPAWN[Refined]",
        description: "?TURN[+2 Durability].", quip: ""},
        material: false,
        costModifier: 1.2,
        valueModifier: 1,
        extraTurnsLeft: 2,
        extraLuck: 0,
        chanceInTenThousand: 250,
        actionsOnRoll: [],
    },

    unbalanced: {
        ref: "unbalanced", info: {name: "?GRAY[Unbalanced]",
        description: "?GRAY[-1 Luck].", quip: ""},
        material: false,
        costModifier: 0.6,
        valueModifier: 1,
        extraTurnsLeft: 0,
        extraLuck: -1,
        chanceInTenThousand: 400,
        actionsOnRoll: [],
    },

    // MATERIALS - SPECIAL EFFECTS THAT CANNOT STACK

    fragmented: {
        ref: "fragmented", info: {name: "?LIME[Fragmented]",
        description: "Removes roughly 40% of the possible values.",
        quip: "Well at least its not made of glass..."},
        material: true,
        costModifier: 0.75,
        valueModifier: 1,
        extraTurnsLeft: 0,
        extraLuck: 0,
        chanceInTenThousand: 120,
        actionsOnRoll: []
    },

    glass: {
        ref: "glass", info: {name: "?GLASS[Glass]",
        description: "?GLASS[*2 Roll Value]. ?CHANCE[50% Chance] to ?GLASS[shatter] on each roll, losing the value rolled and ?DEEPRED[destroying] the Dice.",
        quip: "Whose idea was this?"},
        material: true,
        costModifier: 0.6,
        valueModifier: 2,
        extraTurnsLeft: 0,
        extraLuck: 0,
        chanceInTenThousand: 200,
        actionsOnRoll: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.5, 4, 1),
            // TRUE v
                () => runAction_sound("glass", 1, randomNumberRange(0.9, 1.1)),
                () => runAction_editDiceTurns(accessDiceReg(), 0), // Marks dice to be broken
                // Below action is commented out because after some changes to fix foil it seems to not be needed anymore
                //() => runAction_loadReg_movementsRemainingUpdate(0/* - accessDiceRollValueReg()*/, false), // Negate the added movement.
                () => runAction_loadReg_diceRolledValue(0, "#575757"),
                () => runAction_alert("Shattered!", {cols: ['#73f3d3', '#f4fffe', '#afffeb'], dir: 50}, false),
            // FALSE v
                () => runAction_sound("glasshit", 1, randomNumberRange(1, 1.3)),
        ]
    },

    tungsten: {
        ref: "tungsten", info: {name: "?METAL[Tungsten]",
        description: "?TURN[+2 Durability]. The first number rolled will become the only number this Dice can output.",
        quip: "It's too heavy to pick up and roll again..."},
        material: true,
        costModifier: 3,
        valueModifier: 1,
        extraTurnsLeft: 3,
        extraLuck: 0,
        chanceInTenThousand: 170,
        actionsOnRoll: [
            () => runAction_ifElse_condition(accessDiceReg().values.length === 1, 0, 4),
            // TRUE v
                // Do nothing, value is already decided as there is only one element in the value list
            // FALSE v
                () => runAction_sound("tungsten", 1, 0.8),
                () => runAction_editDiceValues(accessDiceReg(), [Math.round((accessDiceRollValueReg()) / computeEffectiveValue_diceValueModifier(accessDiceReg(), accessCurrentTurnChar()))]),
                () => runAction_loadReg_diceRolledValue(accessDiceRollValueReg(), "#949494"), // Don't change value, just colour
                () => runAction_alert("Dropped!", {cols: ['#666666', '#f0f0f0', '#aaaaaa'], dir: 10}, false),
        ]
    },

} satisfies Record<string, DiceModifier>

export type DiceModifierRef = keyof typeof DICE_MODIFIERS