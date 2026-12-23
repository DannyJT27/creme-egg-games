// BLESSINGS, CURSES, AND CATACLYSMS

import { preconditionEval } from "../helpers/action-utils/action-utils"
import { accessBotCharReg, accessCharListReg, accessCharReg, accessCurrentLoopChar, accessCurrentLoopTile, accessCurrentTurnChar, accessDiceReg, accessFullCharList, accessItemReg, accessNumValueReg, accessRngRangeRegisterVal } from "../helpers/action-utils/action-register-access"
import { chList_alive, chList_inDimension, chList_notThisTurn, chList_onTile, chList_players, chListJoin_addChar, chListSort_furthest, chListSort_randomise, chListSort_reverseOrder, tlList_adjacent, tlList_inDimension, tlList_notTile, tlList_withinDist, tlList_xPosGreaterThan } from "../helpers/action-utils/list-filters"
import { runAction_alert, runAction_card, runAction_overlay, runAction_damage, runAction_editCharDice, runAction_effect, runAction_healthSet, runAction_ifElse_condition, runAction_ifElse_currentTurnCharIs, runAction_loadReg_charList, runAction_loadReg_movementsRemainingUpdate, runAction_loadReg_newDice, runAction_loadReg_numValueReg, runAction_loadReg_randomChar, runAction_loadReg_rollRangeRng, runAction_loopGen_charList, runAction_loopGen_number, runAction_loopGen_tileList, runAction_message, runAction_money, runAction_move, runAction_shuffleCharacters, runAction_sound, runAction_transitionIn, runAction_transitionOut, runAction_trap, runAction_varianceFactor, runAction_waitSeconds, runAction_loadReg_newItem, runAction_loadReg_newItem_ACYCLIC, runAction_editCharItems, runAction_bot, runAction_heal, runAction_killPlayer, runAction_job, runAction_voiceRule, runAction_updateStoreValueNumeric, runAction_teleport, runAction_dimension, runAction_ifElse_chance } from "../helpers/actions"
import { anyPlayersInEnd, botSpawnConditions, charCanEquipDice, charCanGetItems, charCanOpenTurnStore, charHasEffect, getDiceTypeStreamlinedWeightedList, getListOfDiceWithBlacklistedModifier, isCharInDimension, isCharInFirst, isCharsCurrentTurn } from "../helpers/char-utils"
import { getTileDimension } from "../helpers/map-utils"
import { randomMultipleElementsFromBalancedList, randomNumberRange, randomSingleItemRefFromWeightedPool, randomSingleItemRefFromWeightedPool_ACYCLIC, randomSingleElementFromBalancedList, randomSingleElementFromWeightedList } from "../helpers/rng"
import { MapDimension, type EventCard, type Precondition } from "../types/types"
import { tileUnitsToDist } from "./map-tile-layouts"
import { getStreamlinedFullItemPoolWithRarityWeightings, itemPool_healing, itemPool_pebbles } from "./weighted-pools"
import { itemPriceInflationMult, voiceRuleExtraDuration } from "../store/store"

// Guaranteed true precondition
const NO_COND : Precondition = () => preconditionEval(true)

const VOICE_RULE_EXPLANATION = "\n\nThis will override your current ?VOICE[Voice Rule] if you already have one, and will take effect the moment this card is closed. Must be followed even outside of ?TURN[your turn] until it expires."

export const ALL_CARDS = {
    
    empty: {
        ref: "empty", category: "blessing", info: {name: "Urm..",
        description: "Does absolutely nothing. If you managed to pull this something might be wrong."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [],
        weightModifier: 0
    },

    // - BLESSING CARDS -
    // Major benefits to a single character

    //advance to GO to teleport to next spawn

    agility_charm: {
        ref: "agility_charm", category: "blessing", info: {name: "Charm of Agility",
        description: "?MOVE[+2 Turn Movement] and ?MOVEMULT[+0.2 Movement Multiplier] for ?TURN[3 Turns]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_increase_flat", {
                name: "Agility Charm",
                colourOverride: "#e9de7e",
            }, {
                numRegs: {increase: 2},
            }, 3),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_multiplier_increase_flat", {
                name: "Agility Charm Multiplier",
                colourOverride: "#e9de7e",
            }, {
                numRegs: {increase: 0.2},
            }, 3),
        ],
        weightModifier: 0.9
    },

    agility_charm_supreme: {
        ref: "agility_charm_supreme", category: "blessing", info: {name: "?BRIGHT[Supreme Charm of Agility]",
        description: "Gain the ?BRIGHT[Groundwork] Effect and ?MOVE[+4 Turn Movement] for ?TURNS[3 Turns]\nThe ?BRIGHT[Groundwork] Effect changes Tile Movements to only have an ?CHANCE[66% Chance] of consuming ?TURN[Remaining Movement].", 
        quip: "\"Fast is what you do best, ain't it? Just keep running.\""},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_increase_flat", {
                name: "Agility Charm",
                colourOverride: "#e9de7e",
            }, {
                numRegs: {increase: 4},
            }, 3),
            () => runAction_effect(accessCurrentTurnChar(), "groundwork", {}, {}, 3),
        ],
        weightModifier: 0.08
    },

    chaos_the_clown: {
        // Appearance:
        ref: "chaos_the_clown", category: "blessing", info: {name: "One Thousand Perishable Chaos the Clowns",
        description: "Rerolls in ?SHOP[Turn Shops] are ?MONEY[free] for ?TURN[5 Turns]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "chaos_the_clown", {}, {}, 5, true),
        ],
        weightModifier: 0.3
    },

    christmas: {
        ref: "christmas", category: "blessing", info: {name: "?SUPERHELL[Merry Christmas]",
        description: "Take ?DMG[1000 Non-Lethal Damage]. Send every other alive character in the ?OHEAL[Overworld] to ?HELL[Hell].",
        quip: "?DEVIL[\"My heart and my beloved children... I pledge to you.\"]"},
        pullCondition: () => preconditionEval(!anyPlayersInEnd() && chList_alive(true, chList_inDimension(MapDimension.overworld, true, chList_notThisTurn())).length > 0),
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 1000, "$name ?HELL[pledged their heart].", {sfx: "ding", vol: 0}, true, false),
            () => runAction_overlay("christmas", "#000000", 1, 0, 800, 0),
            () => runAction_sound("dimension", 0.5, 0.5),
            () => runAction_sound("cataclysm", 0.3, 0.4),
            () => runAction_waitSeconds(0.2),
            () => runAction_loopGen_charList(chList_alive(true, chList_inDimension(MapDimension.overworld, true, chList_notThisTurn())), 1),
            // LOOP v
                () => runAction_dimension(accessCurrentLoopChar(), MapDimension.hell),
            () => runAction_waitSeconds(0.7),
        ],
        weightModifier: 0.1
    },

    every_little: {
        ref: "every_little", category: "blessing", info: {name: "Every little counts",
        description: "+?MONEY[$3]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("money", 1, 3.5),
            () => runAction_money(accessCurrentTurnChar(), 3),
        ],
        weightModifier: 0.1
    },

    flash_step: {
        ref: "flash_step", category: "blessing", info: {name: "?REDBLUE[Flash Step]",
        description: "Silently teleport to one Tile behind the character in ?GOLDEN[first place] (within your Dimension). You will not trigger any of the Tile's effects.",},
        pullCondition: () => preconditionEval(
            !isCharInFirst(accessCurrentTurnChar()) && // Char isn't already in first in their dimension
            !isCharInDimension(accessCurrentTurnChar(), MapDimension.end)
        ), 
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loadReg_charList(
                    chListSort_furthest(                                    // ^ Sort by distance
                        chListSort_randomise(                                   // ^ Randomise order
                            chList_inDimension(getTileDimension(accessCurrentTurnChar().onTile), true)))),  // Get list of players in same dimension as currentTurnChar
            () => runAction_overlay("flashstep", "#ffffff", 1, 10, 50, 400),
            () => runAction_sound("shrine", 0.7, 1.5),
            () => runAction_teleport(accessCurrentTurnChar(), 1, false, "teleport", 
                // The Tile to teleport to is either a random prev tile from the person in first, or just their tile if not valid
                accessCharListReg()[0].onTile.prevTiles.length > 0 ? randomSingleElementFromBalancedList(accessCharListReg()[0].onTile.prevTiles) : accessCharListReg()[0].onTile
            )
        ],
        weightModifier: 0.3
    },

    groceries: {
        ref: "groceries", category: "blessing", info: {name: "Groceries",
        description: "Gain 3 random ?HEAL[Healing Items]."},
        pullCondition: () => preconditionEval(charCanGetItems(accessCurrentTurnChar())),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loopGen_number(3, 2),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(itemPool_healing)), 
                () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
        ],
        weightModifier: 0.9
    },

    huss: {
        ref: "huss", category: "blessing", info: {name: "Huss Huss Huss",
        description: "?MOVEMULT[+1 Movement Multiplier] for ?TURN[this Turn]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_multiplier_increase_flat", {
                name: "Huss Huss Huss",
                colourOverride: "#6d924d",
            }, {
                numRegs: {increase: 1},
            }, 1, true),
        ],
        weightModifier: 0.8
    },

    on_my_homies_life: {
        ref: "on_my_homies_life", category: "blessing", info: {name: "\"On my homies soul I'm winnin' this.\"",
        description: "Send the character in ?GOLDEN[first place] to ?HELL[Hell]."},
        pullCondition: () => preconditionEval(
            isCharInDimension(accessCurrentTurnChar(), MapDimension.overworld) && 
            !isCharInFirst(accessCurrentTurnChar()) && // Char isn't already in first in overworld
            !anyPlayersInEnd()
        ), 
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loadReg_charList(
                    chListSort_furthest(                                    // ^ Sort by distance
                        chListSort_randomise(                                   // ^ Randomise order
                            chList_inDimension(getTileDimension(accessCurrentTurnChar().onTile), true)))),  // Get list of players in same dimension as currentTurnChar
            () => runAction_dimension(accessCharListReg()[0], MapDimension.hell),
        ],
        weightModifier: 0.7
    },

    one_up: {
        ref: "one_up", category: "blessing", info: {name: "1UP",
        description: "Gain a ?LEGENDARY[Power Elixir] which grants an extra life."},
        pullCondition: () => preconditionEval(charCanGetItems(accessCurrentTurnChar())),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_newItem("power_elixir"),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
        ],
        weightModifier: 0.8
    },

    pass_go: {
        ref: "pass_go", category: "blessing", info: {name: "Pass GO",
        description: "Gain ?MONEY[$200]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("money", 1, 1.2),
            () => runAction_money(accessCurrentTurnChar(), 200),
        ],
        weightModifier: 1
    },

    perfect: {
        ref: "perfect", category: "blessing", info: {name: "?GOLDEN[Perfection.]",
        description: "You're perfect just the way you are :)"},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            // Genuinely does nothing.
        ],
        weightModifier: 0.2
    },

    pirate_token: {
        // Appearance:
        ref: "pirate_token", category: "blessing", info: {name: "?GOLDEN[Pirate Token]",
        description: "Everything in your ?SHOP[Turn Shops] is ?MONEY[free] for ?TURN[3 Turns].",
        quip: "It's real."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("spark", 0.6, 1.1),
            () => runAction_effect(accessCurrentTurnChar(), "pirate_token", {}, {}, 3, true),
        ],
        weightModifier: 0.01 // Insanely rare
    },

    prot_charm: {
        ref: "prot_charm", category: "blessing", info: {name: "Charm of Protection",
        description: "Reduce incoming ?DMG[Damage] by 70% for ?TURN[2 Turns]. You will still take a minimum of ?DMG[1 Damage])."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_damage_reduction_modifier", {
                name: "Protection Charm",
                colourOverride: "#e9de7e",
            }, {
                numRegs: {percentDamageReduction: 0.7},
            }, 2),
        ],
        weightModifier: 1
    },

    prot_charm_supreme: {
        ref: "prot_charm_supreme", category: "blessing", info: {name: "?BRIGHT[Supreme Charm of Protection]",
        description: "Obtain the ?LEGENDARY[Fist of] ?LIME[Iron].",
        quip: "?LIME[\"My power is a gift from Shou-Lao the Undying.\"]"},
        pullCondition: () => preconditionEval(charCanGetItems(accessCurrentTurnChar())),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_newItem("iron_fist"),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true)
        ],
        weightModifier: 0.04
    },
    
    return_to_sender: {
        ref: "return_to_sender", category: "blessing", info: {name: "Return to Sender",
        description: "Gain the ?HELL[Parry] Effect for ?TURNS[3 Turns]" + 
        "\nUpon taking ?DMG[Damage] from an ?RARE[Item] or ?TRAP[Trap] cast by another character, you will perfectly ?HELL[Parry] it and cause them to take the ?DMG[Damage] instead."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("parry", 0.5, 2),
            () => runAction_effect(accessCurrentTurnChar(), "parry", {}, {}, 3),
        ],
        weightModifier: 1
    },

    tenfold: {
        ref: "tenfold", category: "blessing", info: {name: "?MONEY[Tenfold]",
        description: "Multiply your ?MONEY[Money] by 10.",
        quip: "Might backfire."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("money", 1, 1.5),
            () => runAction_money(accessCurrentTurnChar(), 10, true),
        ],
        weightModifier: 0.3
    },

    special_super_hell_card_event: {
        ref: "special_super_hell_card_event", category: "blessing", info: {name: "?DEVIL[there's no deity to save you here.]",
        description: "Pull 7 ?DEEPRED[Curse Cards]."},
        pullCondition: () => preconditionEval(isCharInDimension(accessCurrentTurnChar(), MapDimension.super_hell)),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
        ],
        weightModifier: 0 // Replaces all blessing cards in super_hell. A high weight modifier would cause lag.
    },

    // - CATACLYSM CARDS -
    // Major downsides to all characters

    blind_tourney: {
        ref: "blind_tourney", category: "cataclysm", info: {name: "?CSGO[The Blind Tourney]",
        description: "All alive players have a ?CHANCE[50% Chance] of being Blinded for ?TURN[2 Turns]. " + 
        "If a player isn't blinded, ?ICE[Freeze] them for ?TURN[2 Turns] instead."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_sound("whoosh_small", 1, 2.5),
            () => runAction_loopGen_charList(chList_alive(true, chList_players()), 5),
            // LOOP v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.5, 3, 1),
                // TRUE v
                    () => runAction_effect(accessCurrentLoopChar(), "blindness", {}, {}, 2),
                    () => runAction_ifElse_condition(isCharsCurrentTurn(accessCurrentLoopChar()), 1, 0),
                    // TRUE v
                        () => runAction_overlay("blindness", "#000000", 1, 250, 0, 0, true),
                // FALSE v
                    () => runAction_effect(accessCurrentLoopChar(), "t_immobile", {
                        name: "?ICE[Frozen]",
                        quip: "You're just a spectator.",
                        colourOverride: '#7da7ea',
                        imgOverride: "frozen",
                    }, {}, 2),
        ],
        weightModifier: 0.2
    },

    chaos_theory: {
        ref: "chaos_theory", category: "cataclysm", info: {name: "?CHAOS[Chaos Theory]",
        description: "Permanently increase each Player's ?NRANGE[Variance Factor] by ?NRANGE[(4 -> 8)]*5% (rounded up, individual ?NRANGE[Variance] applies to each Player).\n\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
        quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)"},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loopGen_charList(chList_players(), 2),
            // LOOP v
                () => runAction_loadReg_rollRangeRng(accessCurrentLoopChar(), 4, 8, 1, null),
                () => runAction_varianceFactor(accessCurrentLoopChar(), Math.ceil(accessCurrentLoopChar().varianceFactor * (0.05 * accessRngRangeRegisterVal())))
        ],
        weightModifier: 0.3
    },

    communism: {
        ref: "communism", category: "cataclysm", info: {name: "Communism",
        description: "Balance all character's ?MONEY[Money].",
        quip: "Sharing is caring."},
        pullCondition: NO_COND,
        preventDoubling: true, // Would do nothing
        actionsOnPull: [
            () => runAction_loadReg_numValueReg(accessFullCharList().reduce((sum, p) => sum + p.money, 0) / accessFullCharList().length), // Average money
            () => runAction_loopGen_charList(accessFullCharList(), 1),
            // LOOP v
                () => runAction_money(accessCurrentLoopChar(), accessNumValueReg() - accessCurrentLoopChar().money), // Add difference to set money to numValueReg
            () => runAction_sound("money", 1, 1.1),
            () => runAction_waitSeconds(0.5),
        ],
        weightModifier: 0.7
    },

    final_destination: {
        ref: "final_destination", category: "cataclysm", info: {name: "?DEEPRED[Final Destination]",
        description: "Mark each Player for ?DEEPRED[death] in ?NRANGE[(3 -> 6)] ?TURN[Turns] (individual ?NRANGE[Variance] applies to each Player).\n\nAt the end of the ?TURN[final turn], they will take ?DMG[999 Damage].",
        quip: "\"Death doesn't like to be cheated.\""},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loopGen_charList(chList_players(), 2),
            // LOOP v
                () => runAction_loadReg_rollRangeRng(accessCurrentLoopChar(), 3, 6, 1, 12),
                () => runAction_effect(accessCurrentLoopChar(), "t_death_mark", {uncurable: true, hidden: true}, {strRegs: {damageMessage: "$name reached their ?DEEPRED[final destination]."}}, accessRngRangeRegisterVal(), false),
        ],
        weightModifier: 0.8
    },

    full_house: {
        ref: "full_house", category: "cataclysm", info: {name: "?BLUE[Full House]",
        description: "Pull another ?FIRE[Cataclysm] Card and 3 ?DEEPRED[Curse Cards]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_waitSeconds(0.2),
            () => runAction_card("cataclysm"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("curse"),
        ],
        weightModifier: 0.2
    },

    great_depression: {
        ref: "great_depression", category: "cataclysm", info: {name: "The Great Depression",
        description: "All Players lose 80% of their ?MONEY[Money] (if positive) and become ?JOB[Unemployed].",
        quip: "\"So nothing changes.\""},
        pullCondition: () => preconditionEval(chList_players().some(p => p.job.ref !== "unemployed")),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("death_bell", 0.7, 0.5),
            () => runAction_loopGen_charList(chList_players(), 2),
            // LOOP v
                () => runAction_ifElse_condition(accessCurrentLoopChar().money > 0, 1, 0),
                // TRUE v
                    () => runAction_money(accessCurrentLoopChar(), 0.2, true),
                () => runAction_job(accessCurrentLoopChar(), "unemployed"),
                
        ],
        weightModifier: 0.9
    },

    harshad: {
        ref: "harshad", category: "cataclysm", info: {name: "Curse of Harshad",
        description: "Divide each character's ?MONEY[Money] by the sum of its digits."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("money", 0.6, 0.6),
            () => runAction_loopGen_charList(chList_alive(), 1),
            // LOOP v
                () => runAction_money(accessCurrentLoopChar(), 1 / (accessCurrentLoopChar().money.toString().split('').reduce((sum, i) => sum + Number(i), 0)), true),
        ],
        weightModifier: 0.6
    },

    health_slash: {
        ref: "health_slash", category: "cataclysm", info: {name: "/health @a rand",
        description: "Set every character's ?HEALTH[current Health] to ?NRANGE[(5 -> 75)]% of their ?HEALTH[Max Health] (rounded up, individual ?NRANGE[Variance] applies to each Player)."},
        pullCondition: NO_COND,
        preventDoubling: true, // Each trigger overrides previous
        actionsOnPull: [
            () => runAction_loopGen_charList(chList_alive(), 4),
            // LOOP v
                () => runAction_loadReg_rollRangeRng(accessCurrentLoopChar(), 5, 75),
                () => runAction_ifElse_condition(accessRngRangeRegisterVal() <= 0, 1, 1), // Check if char is being set to below 0%
                // TRUE v
                    () => runAction_killPlayer(accessCurrentTurnChar(), accessCurrentLoopChar(), "$name has their ?DEEPRED[health set to " + accessRngRangeRegisterVal() + "%]."),
                // FALSE v
                    () => runAction_healthSet(accessCurrentLoopChar(), Math.ceil(accessCurrentLoopChar().maxHealth * accessRngRangeRegisterVal() * 0.01), false, true),
            () => runAction_sound("damage_taken", 0.5, 0.8),
        ],
        weightModifier: 0.8
    },
    
    hot_potato: {
        ref: "hot_potato", category: "cataclysm", info: {name: "?FIRE[Hot Potato]",
        description: "For the next ?GTURN[12 Global Turns], the ?TURN[Turn] order will be completely randomised, with each ?TURN[Turn] have equal, independent odds of being any character.",
        quip: "Takes effect after the next turn."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect("global", "hot_potato", {}, {}, 12)
        ],
        weightModifier: 1.2
    },

    inflation: {
        ref: "inflation", category: "cataclysm", info: {name: "Economic Inflation",
        description: "Permanently increase all ?SHOP[Shop] ?MONEY[Prices] by 15%."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_updateStoreValueNumeric(itemPriceInflationMult, 0.15, true),
        ],
        weightModifier: 0.7
    },

    malevolent_shrine: {
        ref: "malevolent_shrine", category: "cataclysm", info: {name: "?FIRE[Malevolent Shrine]",
        description: "Deal ?DMG[3 Damage] to a random alive character. Repeat this 66 times, stopping early if the character who drew this card ?DEEPRED[dies].",
        quip: "?HELL[\"You can see it, Mahoraga!\"]"},
        pullCondition: () => preconditionEval(!isCharInDimension(accessCurrentTurnChar(), MapDimension.super_hell)),
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_overlay("shrine", "#ff0000", 0.7, 10, 10, 2000),
            () => runAction_sound("shrine", 1, 1),
            () => runAction_waitSeconds(0.5),
            () => runAction_loopGen_number(66, 6),
            // LOOP v
                () => runAction_ifElse_condition(chList_alive().length > 0, 5, 0),
                // TRUE v
                    () => runAction_loadReg_randomChar(chList_alive()),
                    () => runAction_overlay("shrineslash", "#d22f2f", 0.2, 10, 10, 100),
                    () => runAction_sound("slash", 0.8, randomNumberRange(0.9, 1.1)),
                    () => runAction_damage(accessCurrentTurnChar(), accessCharReg(), 3, "$name was ?DEEPRED[dismantled].", {sfx: "damage_taken", vol: 0.5}, false, false),
                    () => runAction_waitSeconds(0.12),
        ],
        weightModifier: 0.2
    },

    nat_1: {
        ref: "nat_1", category: "cataclysm", info: {name: "?EVIL[Nat 1]",
        description: "Give every Player a ?WHITE[Negative] ?EVIL[Evil] D20 that lasts ?TURN[2 Turns]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loopGen_charList(chList_players(), 2),
            // LOOP v
                () => runAction_loadReg_newDice("d20", ["evil", "negative"], 2),
                () => runAction_editCharDice(accessCurrentLoopChar(), accessDiceReg()),
        ],
        weightModifier: 0.4
    },

    sock_and_buskin: {
        ref: "sock_and_buskin", category: "cataclysm", info: {name: "Sock and Buskin",
        description: "For the next ?GTURN[10 Global Turns], all pulled Cards will have their effects retriggered once (excluding this card).",
        quip: "Because Pareidolia is also in play."},
        pullCondition: NO_COND,
        preventDoubling: true, // This can get out of hand...
        actionsOnPull: [
            () => runAction_effect("global", "t_retrigger_cards", {
                name: "Sock and Buskin",
                colourOverride: '#ffffff',
                imgOverride: "sock",
            }, {}, 10),
        ],
        weightModifier: 0.7
    },

    reorganisation: {
        ref: "reorganisation", category: "cataclysm", info: {name: "Grand Reorganisation",
        description: "Shuffle the positions of all alive characters.", 
        quip: "One day this might be a reference to something."},
        // pullCondition prevents this card from triggering if there is a player in the End.
        pullCondition: () => preconditionEval(chList_alive().length > 1 && !anyPlayersInEnd()),
        preventDoubling: true, // Would do nothing
        actionsOnPull: [
            () => runAction_sound("whoosh_up", 1, 1.5),
            () => runAction_transitionIn(0.4),
            () => runAction_shuffleCharacters(chList_alive(), true),
            () => runAction_transitionOut(0.4),
            () => runAction_waitSeconds(1),
        ],
        weightModifier: 0.7
    },

    seeing_double: {
        ref: "seeing_double", category: "cataclysm", info: {name: "?REDBLUE[Seeing Double]",
        description: "For the next ?GTURN[22 Global Turns], all ?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Card pull events will give two random Cards instead of one."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect("global", "t_extra_cards", {name: "?REDBLUE[Seeing Double]", colourOverride: "#cf64d9", persistThroughDeath: true}, {}, 22)
        ],
        weightModifier: 0.7
    },

    soulbond: {
        ref: "soulbond", category: "cataclysm", info: {name: "?GOLDEN[Soulbond]",
        description: "For the next ?GTURN[6 Global Turns], inflicted ?DMG[Damage] is shared equally across all alive characters.\n\nThe divided value is rounded up, guaranteeing all characters take at least ?DMG[1 Damage].",
        quip: "?GOLDEN[\"Stronger together.\"]"},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("soulbond", 1, 1.1),
            () => runAction_effect("global", "soulbond", {}, {}, 6),
        ],
        weightModifier: 1.1
    },

    the_crimson_suit: {
        ref: "the_crimson_suit", category: "cataclysm", info: {name: "The Crimson Suit",
        description: "Give a ?DEEPRED[Curse Card] to a random character to be drawn at the start of their ?TURN[next turn]. Repeat this 7 times."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loopGen_number(7, 2),
            // LOOP v
                () => runAction_loadReg_randomChar(accessFullCharList()),
                () => runAction_effect(accessCharReg(), "t_card_on_turn_start_negative", {}, {}, 2, false),
        ],
        weightModifier: 0.4
    },

    the_plague: {
        ref: "the_plague", category: "cataclysm", info: {name: "?PLAGUE[The Plague]",
        description: "Give all characters an incurable ?PLAGUE[Plague], which deals ?NRANGE[(1 -> 2)] ?DMG[Damage] at the ?TURN[end of your turn] and lasts until ?DEEPRED[death].\n\nIf you pass a character who has already lost the ?PLAGUE[Plague], they will be re-infected."},
        pullCondition: NO_COND,
        preventDoubling: true, // Plague is a unique, non-stacking effect
        actionsOnPull: [
            () => runAction_loopGen_charList(chList_alive(), 1),
            // LOOP v
                () => runAction_effect(accessCurrentLoopChar(), "plague", {}, {}, -1, false),
        ],
        weightModifier: 0.5
    },

    the_show_must: {
        ref: "the_show_must", category: "cataclysm", info: {name: "?VOICE[The Show Must Go On]",
        description: "All ?VOICE[Voice Rules] permanently last for 2 more ?TURN[Turns], stacking with any previous time this card was pulled."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_updateStoreValueNumeric(voiceRuleExtraDuration, 2, true),
        ],
        weightModifier: 0.8
    },

    /*turbocharger: { Commented out because this system has been removed
        ref: "turbocharger", category: "cataclysm", info: {name: "?CHANGE[Turbocharger]",
        description: "Permanently half the odds of ?DEEPRED[NOT] rolling a ?HAVOC[Havoc Modifier] after each ?ALLP[Turn Cycle Minigame]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_updateStoreValueNumeric(chanceForNoHavoc, 0.5, false, true),
            () => runAction_sound("havoc", 0.4, 1.5),
        ],
        weightModifier: 0.3 // After a few pulls becomes useless, so not point being common
    },*/

    twosday: {
        ref: "twosday", category: "cataclysm", info: {name: "Twosday",
        description: "Set each alive character's ?HEALTH[Health] to 2.",
        quip: "Innit"},
        pullCondition: NO_COND,
        preventDoubling: true, // Would do nothing
        actionsOnPull: [
            () => runAction_loopGen_charList(chList_alive(), 1),
            // LOOP v
                () => runAction_healthSet(accessCurrentLoopChar(), 2, false, true),
            () => runAction_sound("damage_taken", 0.5, 0.8),
        ],
        weightModifier: 1
    },

    // - CURSE CARDS -
    // Major downsides to a single character

    antiheal: {
        ref: "antiheal", category: "curse", info: {name: "Touch of ?OHEAL[Malachite]",
        description: "Disable all ?HEAL[Healing] for ?TURN[3 Turns]", quip: "*obnoxious train horn sound*"},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().currentHealth < accessCurrentTurnChar().maxHealth), // If they are at full health then healing dont matter
        preventDoubling: false, // Stacks effect
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "antiheal", {}, {}, 3)
        ],
        weightModifier: 1.1
    },

    backtrack: {
        ref: "backtrack", category: "curse", info: {name: "Backtracked",
        description: "Swap positions with the character directly behind you.",},
        pullCondition: () => preconditionEval(
            chList_inDimension(getTileDimension(accessCurrentTurnChar().onTile)).length > 1 && // More than one player in current dimension
            !isCharInDimension(accessCurrentTurnChar(), MapDimension.end) // Not in end (can't tp)
        ), 
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_charList(
                    chListSort_reverseOrder(                                // ^ Swap to ascending order so that furthest back is at element 0
                        chListSort_furthest(                                    // ^ Sort by distance
                            chListJoin_addChar(accessCurrentTurnChar(),             // ^ Re-add currentTurnChar
                                chList_onTile(accessCurrentTurnChar().onTile, false,    // ^ Remove all characters on currentTurnChar's tile
                                    chListSort_randomise(                                   // ^ Randomise order
                                        chList_inDimension(getTileDimension(accessCurrentTurnChar().onTile), true))))))),  // Get list of players in same dimension as currentTurnChar
            () => runAction_ifElse_currentTurnCharIs(accessCharListReg()[0], 1, 4), // Note: made this before isCharInLast() was implemented
            // TRUE v
                () => runAction_message("You're in last. Loser."),
            // FALSE v
                () => runAction_transitionIn(0.25),
                () => runAction_shuffleCharacters([accessCurrentTurnChar(), accessCharListReg()[accessCharListReg().indexOf(accessCurrentTurnChar()) - 1]]),
                () => runAction_transitionOut(0.25),
                () => runAction_waitSeconds(0.5),
        ],
        weightModifier: 0.8
    },

    chud: {
        ref: "chud", category: "curse", info: {name: "chud chud chud chud chud chud",
        description: "Lose your ?TURN[next Turn].",},
        pullCondition: NO_COND,
        preventDoubling: true, // Would be hard to rework to allow it to skip more than 1 turn
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_turn_loss_hidden", {}, {}, 2, false)
        ],
        weightModifier: 1
    },

    collision_course: {
        ref: "collision_course", category: "curse", info: {name: "Collision Course",
        description: "Nothing yet...", quip: "Does he know?"},
        pullCondition: () => preconditionEval(isCharInDimension(accessCurrentTurnChar(), MapDimension.end)),
        preventDoubling: true, // Collision Course is a unique effect
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "collision_course", {}, undefined, -1)
        ],
        weightModifier: 0.8
    },
    
    darkness_hex: {
        ref: "darkness_hex", category: "curse", info: {name: "Hex of Darkness",
        description: "Become Blind for ?TURN[3 Turns].", quip: "?WHITE[\"Fall.\"]"},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().player), // Bots shouldn't be blinded
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "blindness", {}, {}, 3),
            () => runAction_overlay("blindness", "#000000", 1, 250, 0, 0, true),
        ],
        weightModifier: 0.8
    },

    darkness_hex_supreme: {
        ref: "darkness_hex_supreme", category: "curse", info: {name: "?VIOLET[Supreme Hex of Darkness]",
        description: "Become Blind and Wobbly for ?TURN[5 Turns], removing your vision and giving a ?CHANCE[40% Chance] for each movement to be reversed.", 
        quip: "An incredibly rare and unfortunate pull."},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().player), // Bots shouldn't be blinded
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "blindness", {}, {}, 5),
            () => runAction_effect(accessCurrentTurnChar(), "wobbly", {name: "Supreme Darkness Hex", colourOverride: "#80165c"}, {numRegs: {chance: 0.4}}, 5),
            () => runAction_overlay("blindness", "#000000", 1, 250, 0, 0, true),
        ],
        weightModifier: 0.05
    },

    death_mark: {
        ref: "death_mark", category: "curse", info: {name: "The Whistle of ?DEEPRED[Death]",
        description: "?TURN[5 Turns] from now, you will ?DEEPRED[die] at the end of your Turn.", 
        quip: "Better reach that Spawn Point soon."},
        pullCondition: NO_COND,
        preventDoubling: true, // Would do nothing
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_death_mark", {}, {}, 5)
        ],
        weightModifier: 1
    },

    discord_mod: {
        ref: "discord_mod", category: "curse", info: {name: "A fate worse than ?DEEPRED[death].",
        description: "Become a ?BLUE[Discord Mod].",},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().player),
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_sound("lobotomy", 0.1, 1.8),
            () => runAction_job(accessCurrentTurnChar(), "discord_mod"),
        ],
        weightModifier: 1
    },

    exercise: {
        ref: "exercise", category: "curse", info: {name: "Physical Education",
        description: "The player who pulled this Card must do 5 Jumping Jacks. The game will only resume after.",},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [], // Nothing, controlled IRL
        weightModifier: 0.6
    },

    forgot_something: {
        ref: "forgot_something", category: "curse", info: {name: "Forgot Something?",
        description: "Move back ?NRANGE[(3 -> 5)] Tiles.",},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 3, 5, 1, null),
            () => runAction_loadReg_movementsRemainingUpdate(0 - accessRngRangeRegisterVal(), true, true),
        ],
        weightModifier: 1
    },

    fuck_you: {
        ref: "fuck_you", category: "curse", info: {name: "fuck you in particular",
        description: "Lose all your ?MONEY[Money] and take ?DMG[100000000000 Damage].",},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().money > 0, 1, 0),
            // TRUE v
                () => runAction_money(accessCurrentTurnChar(), 0, true),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 100000000000, "It was $name's time.")
        ],
        weightModifier: 0.005
    },

    /*genetic_fragility: { // OLD GENETIC FRAGILITY
        ref: "genetic_fragility", category: "curse", info: {name: "Genetic Fragility",
        description: "For the rest of the game, you ?SPAWN[Respawn] with ?HEALTH[1 less Health].",},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().player), // Bots can't respawn
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_ifElse_charHasEffect(accessCurrentTurnChar(), "genetic_fragility", false, 4, 1),
            // TRUE v
                () => runAction_ifElse_condition((findEffectByRef(accessCurrentTurnChar(), "genetic_fragility", false)?.type.regs.numRegs?.healthModifier ?? 0) > 5, 1, 2), // only inc value if its <=5
                // TRUE v
                    () => runAction_effectUpdateRegValue(findEffectByRef(accessCurrentTurnChar(), "genetic_fragility", false), {numRegs: {healthModifier: 1 + (findEffectByRef(accessCurrentTurnChar(), "genetic_fragility", false)?.type.regs.numRegs?.healthModifier ?? 0)}}),
                // FALSE v
                    () => runAction_message("I genuinely do not know how you've managed to pull this card so many times. It's weighted to be rarer than most other cards, and yet somehow you've reached the limit of its effect. It's honestly impressive being this unlucky. \n\nTake ?MONEY[$5]."),
                    () => runAction_money(accessCurrentTurnChar(), 5),
            // FALSE v
                () => runAction_effect(accessCurrentTurnChar(), "genetic_fragility", {}, {}, -1),
        ],
        weightModifier: 0.5
    },*/

    genetic_fragility: {
        ref: "genetic_fragility", category: "curse", info: {name: "?SUPERHELL[Genetic Fragility]",
        description: "For the rest of the game, you ?SPAWN[Respawn] with only half of your ?HEALTH[Max Health].",
        quip: "?GLASS[Eclipse 1]"},
        pullCondition: () => preconditionEval(
            accessCurrentTurnChar().player && // Bots can't respawn
            !charHasEffect(accessCurrentTurnChar(), "genetic_fragility") // Non stacking
        ), 
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "genetic_fragility", {}, {numRegs: {healthModifier: 0.5}}, -1),
        ],
        weightModifier: 0.2
    },

    glass_hex: {
        ref: "glass_hex", category: "curse", info: {name: "Hex of Glass",
        description: "You take ?DMG[5 Extra Damage] from ?DEEPRED[all sources] for ?TURN[2 Turns].", 
        quip: "It's not exactly Shaped."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_damage_increase_flat", {name: "Glass Hex"}, {numRegs: {damageIncrease: 5}}, 2),
        ],
        weightModifier: 1
    },

    glass_hex_supreme: {
        ref: "glass_hex_supreme", category: "curse", info: {name: "?VIOLET[Supreme Hex of Glass]",
        description: "You take ?DMG[99 Extra Damage] from ?DEEPRED[all sources] for ?TURN[2 Turns].", 
        quip: "\"Shatter.\""},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_damage_increase_flat", {name: "Supreme Glass Hex", colourOverride: "#a51575"}, {numRegs: {damageIncrease: 99}}, 2),
        ],
        weightModifier: 0.05
    },

    haunting_of_past: {
        ref: "haunting_of_past", category: "curse", info: {name: "The Weight of Past Lives",
        description: "Take ?DMG[1 Damage] and lose ?MONEY[$5] for every time you've ?DEEPRED[died].",
        quip: "?SUPERHELL[\"Each. Frivolous. End.\"]"},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().stats.deaths > 0),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_money(accessCurrentTurnChar(), -5 * accessCurrentTurnChar().stats.deaths),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessCurrentTurnChar().stats.deaths, "$name ?DEEPRED[laughed in the face of Death]."),
        ],
        weightModifier: 0.6
    },

    heart_attack: {
        ref: "heart_attack", category: "curse", info: {name: "Heart Attack",
        description: "Take ?DMG[25 Damage].",},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 25, "$name passed away from a ?DEEPRED[heart attack]."),
        ],
        weightModifier: 0.7
    },

    income_tax: {
        ref: "income_tax", category: "curse", info: {name: "Income Tax",
        description: "Lose ?MONEY[$]?NRANGE[(20 -> 40)]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 20, 40, 1, null),
            () => runAction_sound("money", 1, 0.8),
            () => runAction_money(accessCurrentTurnChar(), 0 - accessRngRangeRegisterVal()),
            () => runAction_waitSeconds(0.4),
        ],
        weightModifier: 1.2
    },

    instability_hex: {
        ref: "instability_hex", category: "curse", info: {name: "Hex of Instability",
        description: "Permanently increase your ?NRANGE[Variance Factor] by 2.\n\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
        quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)"},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_varianceFactor(accessCurrentTurnChar(), 2)
        ],
        weightModifier: 1.2
    },

    instability_hex_supreme: {
        ref: "instability_hex_supreme", category: "curse", info: {name: "?VIOLET[Supreme Hex of Instability]",
        description: "Permanently increase your ?NRANGE[Variance Factor] by ?NRANGE[(3 -> 6)].\n\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
        quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)"},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 3, 6, 1, null),
            () => runAction_varianceFactor(accessCurrentTurnChar(), accessRngRangeRegisterVal())
        ],
        weightModifier: 0.08
    },

    lobotomy: {
        ref: "lobotomy", category: "curse", info: {name: "?GLASS[Lobotomy]",
        description: "Become severely directionally challenged for ?TURN[3 Turns], multipling your total ?MOVE[Turn Movement] by -1 if it is even.\n\nAlso become Stupid until your next ?DEEPRED[death], causing all Event, Item and Tile Choices to be made ?LUCK[randomly]."},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().player), // Idk if stupidity works for bots
        preventDoubling: true, // Would actually remove the movement effect
        actionsOnPull: [
            () => runAction_overlay("lobotomy1", '#000000', 0.4, 1500, 2000, 2000),
            () => runAction_overlay("lobotomy2", '#a2a2a2', 1, 200, 100, 8000),
            () => runAction_sound("lobotomy", 0.3, 1.2),
            () => runAction_effect(accessCurrentTurnChar(), "directionally_challenged", {
                    name: "?GLASS[Lobotomized]", 
                    description: "?MOVE[Turn Movement] is negated if even.", 
                    quip: "...???? ??? ?????",
                    imgOverride: "lobotomy",
                },{
                    numRegs: {divisor: 2}
                }, 3),
            () => runAction_effect(accessCurrentTurnChar(), "stupidity", {}, {}, -1),
            () => runAction_waitSeconds(3)
        ],
        weightModifier: 0.3
    },

    london: {
        ref: "london", category: "curse", info: {name: "?HELL[London]",
        description: "?METAL[Summon] 4 Pigeons with ?CSGO[Knifes] that will likely start violently swinging them."},
        pullCondition: () => preconditionEval(botSpawnConditions(accessCurrentTurnChar()) && tlList_withinDist(accessCurrentTurnChar().onTile, 500).length > 4), // Not >= because it includes turnchar tile
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loopGen_tileList(
                // Choose up to four nearby tiles to spawn the pigeons
                randomMultipleElementsFromBalancedList(tlList_notTile(accessCurrentTurnChar().onTile, true, tlList_withinDist(accessCurrentTurnChar().onTile, 500)), 4), 8
            ),
            // LOOP v
                () => runAction_sound("flap", 1, randomNumberRange(0.9, 1.1)),
                () => runAction_bot("pigeon", accessCurrentLoopTile()),
                () => runAction_loadReg_newItem("karambit", {
                    numRegs: {startDurability: 1, damage: 6, distance: 5} // Some altercations to make the knifing faster
                }),
                () => runAction_editCharItems(accessBotCharReg(), accessItemReg(), false, true),
                () => runAction_loadReg_newDice("coin", "random", 5),
                () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
                () => runAction_effect(accessBotCharReg(), "bot_perishable", {}, {strRegs: {damageMessage: "$name flew away."}}, 2, false, true),
                () => runAction_waitSeconds(0.2),
        ],
        weightModifier: 0.4
    },

    nether_portal: {
        ref: "nether_portal", category: "curse", info: {name: "?VIOLET[Nether Portal]",
        description: "Go to ?HELL[Hell]."},
        pullCondition: () => preconditionEval(isCharInDimension(accessCurrentTurnChar(), MapDimension.overworld)),
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_dimension(accessCurrentTurnChar(), MapDimension.hell),
        ],
        weightModifier: 0.2
    },

    no_gain: {
        ref: "no_gain", category: "curse", info: {name: "No pain, no gain",
        description: "Equip a random ?DEVIL[Contract] Dice that lasts ?TURN[3 Turns]."},
        pullCondition: () => preconditionEval(charCanEquipDice(accessCurrentTurnChar())),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList(getListOfDiceWithBlacklistedModifier("contract"))), ["contract"], 3),
            () => runAction_editCharDice(accessCurrentTurnChar(), accessDiceReg()),
        ],
        weightModifier: 0.7
    },

    out_of_stock: {
        ref: "out_of_stock", category: "curse", info: {name: "Out of stock",
        description: "Your ?SHOP[Turn Shop] has 1 less ?RARE[Item] (min. 1) for ?TURN[3 Turns].",},
        pullCondition: () => preconditionEval(charCanOpenTurnStore()),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_turn_shop_less_items", {}, {}, 3, true),
        ],
        weightModifier: 1
    },

    prepare_for_trouble: {
        ref: "prepare_for_trouble", category: "curse", info: {name: "Prepare for Trouble...",
        description: "Pull two more ?DEEPRED[Curse Cards]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("whoosh_small", 1, 1),
            () => runAction_alert("Prepare for Trouble...", {cols: ['#c23434', '#921515'], dir: 20}),
            () => runAction_card("curse"),
            () => runAction_sound("whoosh_small", 1, 1.3),
            () => runAction_alert("...and make it Double!", {cols: ['#c23434', '#921515'], dir: 120}),
            () => runAction_card("curse"),
        ],
        weightModifier: 0.8
    },

    pockets_inversion: {
        ref: "pockets_inversion", category: "curse", info: {name: "Pockets Inversion",
        description: "Multiply your ?MONEY[Money] by -1.",
        quip: "Debt collectors love and hate this simple trick."},
        pullCondition: NO_COND,
        preventDoubling: false, // Realistically this is kinda funny, plus if theres an even number of retrigger stacks then...
        actionsOnPull: [
            () => runAction_sound("money", 1, 0.6),
            () => runAction_money(accessCurrentTurnChar(), -1, true),
            () => runAction_waitSeconds(0.4),
        ],
        weightModifier: 1
    },

    possession: {
        ref: "possession", category: "curse", info: {name: "Possession",
        description: "Pull a random ?VOICE[Voice Rule].",},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().player), // Bots can't have voice rules
        preventDoubling: true, // First one would be overriden
        actionsOnPull: [
            () => runAction_card("voice"),
        ],
        weightModifier: 0.9
    },

    repent: {
        ref: "repent", category: "curse", info: {name: "Repent",
        description: "Take ?DMG[Damage] equal to the amount of ?HELL[Direct Damage] that you have dealt."},
        pullCondition: () => preconditionEval(accessCurrentTurnChar().stats.directDamageDealt > 0),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessCurrentTurnChar().stats.directDamageDealt, "$name ?DEEPRED[found out how it feels]."),
        ],
        weightModifier: 0.4
    },

    rock_in_shoe: {
        ref: "rock_in_shoe", category: "curse", info: {name: "Rock in Shoe",
        description: "?CHANCE[30% Chance] to take ?DMG[1 Damage] on every movement for ?TURN[3 Turns].",},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_damage_on_movement", {imgOverride: "sad", name: "Rock in your shoe"}, {numRegs: {chance: 0.3}}, 3)
        ],
        weightModifier: 1.0
    },

    root_of_all_evil: {
        ref: "root_of_all_evil", category: "curse", info: {name: "Root of all Evil",
        description: "Square root your ?MONEY[Money].\n\nIf your ?MONEY[Money] is negative, take ?DMG[25 Damage] instead."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().money >= 0, 2, 1),
            // TRUE v
                () => runAction_sound("money", 1, 0.8),
                () => runAction_money(accessCurrentTurnChar(), Math.sqrt(accessCurrentTurnChar().money == 0 ? 0 : 1 / Math.sqrt(accessCurrentTurnChar().money)), true),
            // FALSE v
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 25, "$name tried to create imaginary money and ?DEEPRED[spontaneously combusted]."),
        ],
        weightModifier: 0.7
    },

    scavenger: {
        ref: "scavenger", category: "curse", info: {name: "Combat Shrine",
        description: "?METAL[Summon] a Scavenger which gains random Items ?TURN[every Turn] and wonders around aimlessly.\n\nIt will use the Items with ?DEEPRED[zero thought behind its actions] and will only perish for good after ?TURN[10 Turns]."},
        pullCondition: () => preconditionEval(botSpawnConditions(accessCurrentTurnChar())),
        preventDoubling: true, // Prevent multiple bots being spawned
        actionsOnPull: [
            () => runAction_sound("beetle", 0.5, 2),
            () => runAction_bot("scavenger", randomSingleElementFromBalancedList(tlList_adjacent(accessCurrentTurnChar().onTile))),
            () => runAction_loopGen_number(2, 2), // Some extra items to start with
            // LOOP v
                () => runAction_loadReg_newItem(randomSingleItemRefFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings())),
                () => runAction_editCharItems(accessBotCharReg(), accessItemReg(), false, true),
            () => runAction_loadReg_newDice("d10_roam", ["eternal"], 1),
            () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
            () => runAction_effect(accessBotCharReg(), "t_item_streamlinedrandom_on_turn_start", {name: "Scav's Bag", colourOverride: "#8e8649"}, {numRegs: {items: 3}}, -1, true, true),
            () => runAction_effect(accessBotCharReg(), "bot_perishable", {}, {}, 10, false, true),
        ],
        weightModifier: 0.4
    },

    sinister_gift: {
        ref: "sinister_gift", category: "curse", info: {name: "?EVIL[Sinister Gift]",
        description: "Equip a random ?EVIL[Evil] Dice that lasts ?TURN[3 Turns]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList(getListOfDiceWithBlacklistedModifier("evil"))), ["evil"], 3),
            () => runAction_editCharDice(accessCurrentTurnChar(), accessDiceReg()),
        ],
        weightModifier: 0.8
    },

    slowness_hex: {
        ref: "slowness_hex", category: "curse", info: {name: "Hex of Slowness",
        description: "Reduce your total ?MOVE[Turn Movement] by 25% for ?TURN[3 Turns]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_reduction_modifier", {name: "Hex of Slowness"}, {numRegs: {percentDecrease: 0.25}}, 3)
        ],
        weightModifier: 1
    },

    slowness_hex_supreme: {
        ref: "slowness_hex_supreme", category: "curse", info: {name: "?VIOLET[Supreme Hex of Slowness]",
        description: "Total ?MOVE[Turn Movement] is capped at 2 for ?TURN[3 Turns].", 
        quip: "Slow and steady might not win this race."},
        pullCondition: NO_COND,
        preventDoubling: true, // Would do nothing (non-unique effect)
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_cap", {name: "?VIOLET[Supreme Hex of Slowness]", colourOverride: "#a51575"}, {numRegs: {cap: 2}}, 3)
        ],
        weightModifier: 0.09
    },

    something_tomorrow: {
        ref: "something_tomorrow", category: "curse", info: {name: "Something is Going to Happen Tomorrow",
        description: "Pull a ?FIRE[Cataclysm Card] at the ?TURN[start of your next Turn]."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_pull_card_at_start_of_turn", {}, {strRegs: {cardType: "cataclysm"}}, 2, false)
        ],
        weightModifier: 0.7
    },

    the_game: {
        ref: "the_game", category: "curse", info: {name: "The Game",
        description: "You just lost the Game :)\n\nAlso take ?DMG[5 Damage].",
        quip: "Also you're now blinking manually."},
        pullCondition: NO_COND,
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 5, "$name just ?DEEPRED[couldn't take it anymore].")
        ],
        weightModifier: 0.05
    },

    watch_your_step: {
        ref: "watch_your_step", category: "curse", info: {name: "Watch your Step",
        description: "Landmine ?TRAP[Traps] have been placed on 3 random Tiles within 60 Tiles in front of you."},
        pullCondition: () => preconditionEval(
            !isCharInDimension(accessCurrentTurnChar(), MapDimension.end) &&
            tlList_xPosGreaterThan(accessCurrentTurnChar().onTile, true, 
                tlList_withinDist(accessCurrentTurnChar().onTile, tileUnitsToDist(60), true, 
                    tlList_inDimension(getTileDimension(accessCurrentTurnChar().onTile)))).length > 10
        ),
        preventDoubling: false,
        actionsOnPull: [
            () => runAction_sound("arm_trap", 0.7, 1),
            () => runAction_loopGen_tileList(
                randomMultipleElementsFromBalancedList(                                                // 3 random tiles from the list
                    tlList_xPosGreaterThan(accessCurrentTurnChar().onTile, true,                    // Tiles in front of player
                        tlList_withinDist(accessCurrentTurnChar().onTile, tileUnitsToDist(60), true,    // Tiles not too far from player
                            tlList_inDimension(getTileDimension(accessCurrentTurnChar().onTile)))), 3), 1), // Tiles in current dimension
            // LOOP v
                () => runAction_trap("landmine_natural", accessCurrentLoopTile()),
        ],
        weightModifier: 1
    },

    // - HAVOC MODIFIERS -
    // Major gamerule changes that don't overlap.

    cavemen: {
        ref: "pistol_round", category: "havoc", info: {name: "?BROWN[Fight Like Caveman]",
        description: "Give all characters 3 random ?BROWN[Pebbles]."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loopGen_charList(accessFullCharList(), 3),
            // LOOP v
                () => runAction_loopGen_number(3, 2),
                // LOOP v
                    () => runAction_loadReg_newItem(randomSingleItemRefFromWeightedPool(itemPool_pebbles)),
                    () => runAction_editCharItems(accessCurrentLoopChar(), accessItemReg()),
        ],
        weightModifier: 1
    },

    circus: {
        ref: "circus", category: "havoc", info: {name: "?GAUNTLET[Circus Noise]",
        description: "All players will pull a new ?VOICE[Voice Rule] at the ?TURN[start of their next Turn]."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loopGen_charList(chList_players(true, chList_notThisTurn()), 1),
            // LOOP v
                () => runAction_effect(accessCurrentLoopChar(), "t_pull_card_at_start_of_turn", {}, {strRegs: {cardType: "voice"}}, 1, false),
            () => runAction_effect(accessCurrentTurnChar(), "t_pull_card_at_start_of_turn", {}, {strRegs: {cardType: "voice"}}, 2, false), // Cause current turn player to have it for 2 instead
        ],
        weightModifier: 1
    },

    colourblind: {
        ref: "colourblind", category: "havoc", info: {name: "?DANCE[Colourblind]",
        description: "All Tiles are ?BATHBOMB[Hidden].\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_colourblind", {}, {}, -1)
        ],
        weightModifier: 0.7
    },

    deckbuilding: {
        ref: "deckbuilding", category: "havoc", info: {name: "?DECK[Deckbuilding]",
        description: "Give all characters a ?TAROT[Judgement] and a ?TAROT[Hanged Man]."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loopGen_charList(accessFullCharList(), 4),
            // LOOP v
                () => runAction_loadReg_newItem("judgement"),
                () => runAction_editCharItems(accessCurrentLoopChar(), accessItemReg(), false, true),
                () => runAction_loadReg_newItem("hanged_man"),
                () => runAction_editCharItems(accessCurrentLoopChar(), accessItemReg(), false, true),
        ],
        weightModifier: 1
    },

    eclipse: {
        ref: "eclipse", category: "havoc", info: {name: "?LUNAR[Eclipse 8]",
        description: "Taking ?DMG[Damage] whilst below ?HEALTH[100% Max Health] applies a stack of ?GRAY[Curse], giving ?HEALTH[-1 Max Health] until your next ?DEEPRED[death].\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_eclipse", {}, {}, -1)
        ],
        weightModifier: 1
    },

    electrostasis: {
        ref: "electrostasis", category: "havoc", info: {name: "?GLASS[Electrostasis]",
        description: "?CHANCE[1% Chance] to take ?DMG[20 Damage] on each ?MOVE[Movement].\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_electrostasis", {}, {}, -1)
        ],
        weightModifier: 1
    },

    equilibrium: {
        ref: "equilibrium", category: "havoc", info: {name: "?YOGG[Deck of Equilibrium]",
        description: "?SHOP[Shops] contain ?YOGG[TRUE random] Item selections, ignoring all Rarity weightings.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_equilibrium", {}, {}, -1)
        ],
        weightModifier: 0.7
    },

    halcyon_shrine: {
        ref: "halcyon_shrine", category: "havoc", info: {name: "?GOLDEN[Halcyon Shrine]",
        description: "All characters lose ?MONEY[$100] and gain an ?GOLDEN[Aurelionite Fragment]."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_sound("money", 0.5, -0.7),
            () => runAction_loopGen_charList(accessFullCharList(), 3),
            // LOOP v
                () => runAction_money(accessCurrentLoopChar(), -100),
                () => runAction_loadReg_newItem("aurelionite"),
                () => runAction_editCharItems(accessCurrentLoopChar(), accessItemReg()),
        ],
        weightModifier: 1
    },

    hidden_fees: {
        ref: "hidden_fees", category: "havoc", info: {name: "?MONEY[Hidden Fees]",
        description: "All expeditures charge\n?NRANGE[(10 -> 20)]% extra ?MONEY[money], bringing you into debt if necessary.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_hidden_fees", {}, {}, -1)
        ],
        weightModifier: 1
    },

    glitch: {
        ref: "glitch", category: "havoc", info: {name: "?CORRUPT[G???????litch]",
        description: "All generated ?RARE[Items] will be ?CORRUPT[Corrupted], randomising their number values if possible.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_glitch", {}, {}, -1)
        ],
        weightModifier: 1
    },

    incantation: {
        ref: "incantation", category: "havoc", info: {name: "?LEGENDARY[Incantation]",
        description: "Give all characters a ?LEGENDARY[Mythic] ?VIOLET[Void Potential]."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loopGen_charList(accessFullCharList(), 2),
            // LOOP v
                () => runAction_loadReg_newItem("havoc_void_potential"),
                () => runAction_editCharItems(accessCurrentLoopChar(), accessItemReg()),
        ],
        weightModifier: 1
    },

    incomprehension: {
        ref: "incomprehension", category: "havoc", info: {name: "?GRAY[Incomprehension]",
        description: "Disables the Description Box.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled.",
        quip: "Experience being a true JJK fan."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_incomprehension", {}, {}, -1)
        ],
        weightModifier: 1
    },

    let_it_ride: {
        ref: "let_it_ride", category: "havoc", info: {name: "?GOLDEN[Let It Ride]",
        description: "Calculated number ranges ?NRANGE[(x -> y)] will always update to either 7 if rolled positive or -7 if rolled negative, no matter the range's limits.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_let_it_ride", {}, {}, -1)
        ],
        weightModifier: 1
    },

    mannequin: {
        ref: "mannequin", category: "havoc", info: {name: "?GLASS[Mannequin Challenge]",
        description: "Freeze all characters for ?TURN[2 Turns] each, preventing any ?MOVE[movement]."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loopGen_charList(accessFullCharList()),
            // LOOP v
                () => runAction_effect(accessCurrentLoopChar(), "t_immobile", {
                    name: "Statue",
                    quip: "Black Beatles in the city.",
                    colourOverride: "#d9d93a",
                    imgOverride: "frozen",
                }, {}, 2),
        ],
        weightModifier: 1
    },

    marvel_rivals: {
        ref: "marvel_rivals", category: "havoc", info: {name: "?EPIC[Most understandable Marvel Rivals game]",
        description: "Give all characters Stupidity and 2 stacks of the ?BOTTLE[Bottled Chaos] Effect for ?TURN[6 Turns]."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_loopGen_charList(accessFullCharList(), 3),
            // LOOP v
                () => runAction_effect(accessCurrentLoopChar(), "bottled_chaos", {}, {}, 6, false, true),
                () => runAction_effect(accessCurrentLoopChar(), "bottled_chaos", {}, {}, 6, false, true),
                () => runAction_effect(accessCurrentLoopChar(), "stupidity", {}, {}, 6, false, true),
        ],
        weightModifier: 0.8
    },

    misfortune: {
        ref: "misfortune", category: "havoc", info: {name: "?BLUE[Misfortune]",
        description: "Using an ?RARE[Item] has a ?CHANCE[50% Chance] to apply a ?DEEPRED[random debuff] for ?TURN[2 Turns].\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_misfortune", {}, {}, -1),
        ],
        weightModifier: 1
    },

    murphys_law: {
        ref: "murphys_law", category: "havoc", info: {name: "?CHANCE[Murphy's Law]",
        description: "All ?CHANCE[% Chance]-based events are guaranteed to hit.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_murphys_law", {}, {}, -1),
        ],
        weightModifier: 1
    },

    obesity: {
        ref: "obesity", category: "havoc", info: {name: "?DEW[Obesity Endemic]",
        description: "All characters are too wide to be overtaken. Movement onto an already occupied Tile is blocked.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_obesity_endemic", {}, {}, -1)
        ],
        weightModifier: 1
    },

    off_the_scales: {
        ref: "off_the_scales", category: "havoc", info: {name: "?NRANGE[Off the Scales]",
        description: "Calculated number ranges ?NRANGE[(x -> y)] will have their picked value increased by\n?CHAOS[(5 * your Variance Factor)%] before being used.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_off_the_scales", {}, {}, -1)
        ],
        weightModifier: 1
    },

    pistol_round: {
        ref: "pistol_round", category: "havoc", info: {name: "?CSGO[Pistol Round]",
        description: "Give all characters ?MONEY[$80] and an ?UNCOMMON[USP-S].", quip: "\"Bingo, bango, bongo. Bish, bash, bosh.\""},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_sound("money", 0.5, 1.8),
            () => runAction_loopGen_charList(accessFullCharList(), 3),
            // LOOP v
                () => runAction_money(accessCurrentLoopChar(), 80),
                () => runAction_loadReg_newItem("usps"),
                () => runAction_editCharItems(accessCurrentLoopChar(), accessItemReg(), false, true),
        ],
        weightModifier: 1
    },

    silence: {
        ref: "silence", category: "havoc", info: {name: "?WHITE[Silence]",
        description: "?RARE[Items] can't be used.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_silence", {}, {}, -1)
        ],
        weightModifier: 1
    },

    thai: {
        ref: "thai", category: "havoc", info: {name: "?REDBLUE[ช่วงเวลาแห่งความเป็นไทยอย่างแท้จริงในชีวิตของคุณ]",
        description: "Translate the entire game to Thai.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_thai", {}, {}, -1)
        ],
        weightModifier: 0.6
    },

    toak: {
        ref: "toak", category: "havoc", info: {name: "?BLUE[Three of a Kind]",
        description: "All ?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Card pull events will give two extra random Cards of that type.\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_toak", {}, {}, -1)
        ],
        weightModifier: 1
    },

    whole_house_mad: {
        ref: "whole_house_mad", category: "havoc", info: {name: "?FIRE[Whole House Mad]",
        description: "Turns are guaranteed to start with a random ?WHITE[! Event].\n\nLasts until the ?HAVOC[Havoc Modifier] is rerolled."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_effect("global", "havoc_whole_house_mad", {}, {}, -1)
        ],
        weightModifier: 0.8
    },

    // - VOICE RULES -
    // Updates a player's Voice Rule (implementation TBC)
    // Note that despite having NO_COND, there is the seperate requirement for a card to not be within a character's voiceRuleHistory

    v_arithmophobia: {
        ref: "v_arithmophobia", category: "voice", info: {name: "Arithmophobia",
        description: "You are not allowed to say any numbers (in any language)." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_arithmophobia"),
        ],
        weightModifier: 1
    },

    v_beat: {
        ref: "v_beat", category: "voice", info: {name: "Gimme a Beat",
        description: "You must speak with rythm as if you are rapping, with some occasional adlibs too." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_beat"),
        ],
        weightModifier: 1
    },

    v_binary: {
        ref: "v_binary", category: "voice", info: {name: "True or False",
        description: "You can only say \"True\" or \"False\"." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_binary"),
        ],
        weightModifier: 1
    },

    v_dracula: {
        ref: "v_dracula", category: "voice", info: {name: "?DEVIL[Count Dracula]",
        description: "You must speak with an over-exaggerated Dracula impression." + 
        VOICE_RULE_EXPLANATION,
        quip: "Blehhh bleh bleh."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_dracula"),
        ],
        weightModifier: 1
    },

    v_english: {
        ref: "v_english", category: "voice", info: {name: "Subbed",
        description: "You cannot speak pure English. You must either speak another language, or stay silent." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_english"),
        ],
        weightModifier: 1
    },

    v_french: {
        ref: "v_french", category: "voice", info: {name: "French",
        description: "You must speak with an over-exaggerated French accent." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_french"),
        ],
        weightModifier: 1
    },

    v_groot: {
        ref: "v_groot", category: "voice", info: {name: "\"I am Groot\"",
        description: "You can only say the phrases \"Groot\", \"I am Groot\" or \"We are Groot\"." + 
        VOICE_RULE_EXPLANATION,
        quip: "\"Groot\"."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_groot"),
        ],
        weightModifier: 1
    },

    v_inumaki: {
        ref: "v_inumaki", category: "voice", info: {name: "Cursed Speech",
        description: "You can only say the phrases \"Salmon\", \"Salmon Roe\", \"Fish Flakes\", \"Kelp\", \"Tuna\", \"Tuna Mayo\", or \"Mustard Leaf\"." + 
        VOICE_RULE_EXPLANATION,
        quip: "You can't say them in Japanese. We're watching dubbed right now."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_inumaki"),
        ],
        weightModifier: 0.8
    },

    v_mute: {
        ref: "v_mute", category: "voice", info: {name: "?LEGENDARY[Server Muted]",
        description: "You will be ?LEGENDARY[Server Muted] in Discord. You can only communicate through actions in your video. Messages (besides to the Game Bot) will result in a ?DEEPRED[strike]." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_mute"),
        ],
        weightModifier: 1
    },

    v_old: {
        ref: "v_old", category: "voice", info: {name: "Senior Citizen",
        description: "You must speak like a really old man, with exaggeration on how old you are." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_old"),
        ],
        weightModifier: 1
    },

    v_opera: {
        ref: "v_opera", category: "voice", info: {name: "Opera",
        description: "You must speak with as high of a pitch as you can maintain." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_opera"),
        ],
        weightModifier: 1
    },

    v_over: {
        ref: "v_over", category: "voice", info: {name: "Walkie Talkie",
        description: "You must say \"Over\" after every statement." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_over"),
        ],
        weightModifier: 1
    },

    v_pilot: {
        ref: "v_pilot", category: "voice", info: {name: "Pilot Announcement",
        description: "You must thread incredibly long 'Uhhhhhh's into your sentences." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_pilot"),
        ],
        weightModifier: 1
    },

    v_stand: {
        ref: "v_stand", category: "voice", info: {name: "Stand-Up Comedy",
        description: "You must get out of your seat and remain standing up." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_stand"),
        ],
        weightModifier: 1
    },

    v_villager: {
        ref: "v_villager", category: "voice", info: {name: "?UNCOMMON[Minecraft Villager]",
        description: "You can only make Minecraft Villager sounds." + 
        VOICE_RULE_EXPLANATION,
        quip: "Hrm."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_villager"),
        ],
        weightModifier: 1
    },

    v_vowels: {
        ref: "v_vowels", category: "voice", info: {name: "O'e o'au.",
        description: "You can only pronounce the vowels in every word you say." + 
        VOICE_RULE_EXPLANATION,
        quip: "This one just sounds really stupid."},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_vowels"),
        ],
        weightModifier: 0.5
    },

    v_whisper: {
        ref: "v_whisper", category: "voice", info: {name: "Sleeping Parents",
        description: "You can only whisper (as loud as you need for your mic to pick it up)." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_whisper"),
        ],
        weightModifier: 1
    },

    v_yoda: {
        ref: "v_yoda", category: "voice", info: {name: "?PLAGUE[Yoda], you are...",
        description: "Speak like ?PLAGUE[Yoda], you must. Reverse the order of your sentences, you will." + 
        VOICE_RULE_EXPLANATION},
        pullCondition: NO_COND,
        preventDoubling: true,
        actionsOnPull: [
            () => runAction_voiceRule(accessCurrentTurnChar(), "v_yoda"),
        ],
        weightModifier: 1
    },

} satisfies Record<string, EventCard>

export type EventCardRef = keyof typeof ALL_CARDS