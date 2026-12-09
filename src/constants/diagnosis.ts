import { accessCurrentTurnChar, accessRngRangeRegisterVal } from "../helpers/action-utils/action-register-access"
import { runAction_dimension, runAction_effect, runAction_healthSet, runAction_loadReg_rollRangeRng, runAction_loopGen_number, runAction_money, runAction_overlay, runAction_sound } from "../helpers/actions"
import { MapDimension, type Diagnosis } from "../types/types"

// Note that since bots can't respawn, they will never be affected by these.
export const ALL_DIAGNOSES = {

    // GOOD

    divine_shield: {
        ref: "divine_shield", category: "good",
        msgText: "You seem to have developed some sort of ?BLESS[Divine Shield].\n\nYou will ?LIME[Block] the next 2 sources of ?DMG[Damage].",
        actionsOnPull: [
            () => runAction_loopGen_number(2, 1),
            // LOOP v
                () => runAction_effect(accessCurrentTurnChar(), "t_block_next_damage", {
                    name: "?BLESS[Divine Shield Charge]",
                    colourOverride: "#f5f182",
                }, {}, -1)
        ]
    },

    insurance: {
        ref: "insurance", category: "good",
        msgText: "The hospital did a really bad job handling you, but that insurance payout came in clutch afterwards." + 
        "\n\nGain ?MONEY[$300], but your ?HEALTH[Health] is set to 1.",
        actionsOnPull: [
            () => runAction_money(accessCurrentTurnChar(), 300),
            () => runAction_sound("money", 1, 1.3),
            () => runAction_healthSet(accessCurrentTurnChar(), 1, true),
        ]
    },

    spring_step: {
        ref: "spring_step", category: "good",
        msgText: "You have a spring in your step.\n\nGain ?MOVE[+1 Turn Movement]. Lasts until next ?DEEPRED[death].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_increase_flat", {name: "Spring in your step", colourOverride: "#29ddb0"}, {}, -1),
        ]
    },

    toughness: {
        ref: "toughness", category: "good",
        msgText: "You feel more tough.\n\nGain ?HEALTH[+2 Max Health]. Lasts until next ?DEEPRED[death].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_max_health_increase", {name: "Tough", colourOverride: "#29ddb0"}, {numRegs: {increase: 2}}, -1),
        ]
    },

    // BAD

    bee_allergy: {
        ref: "bee_allergy", category: "bad",
        msgText: "You are allergic to bees.\n\nYou will take ?DMG[x100 Damage] from bees. Lasts until next ?DEEPRED[death].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "bee_allergy", {}, {}, -1),
        ]
    },

    breathing: {
        ref: "breathing", category: "bad",
        msgText: "You're breathing manually. Might be contagious?.",
        actionsOnPull: []
    },

    broken_leg: {
        ref: "broken_leg", category: "bad",
        msgText: "You have a broken leg.\n\nYou have a ?CHANCE[20% Chance] to take ?DMG[1 Damage] on every movement, as well as ?MOVE[-1 Turn Movement]. Lasts ?NRANGE[(2 -> 4)] ?TURN[Turns].",
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 2, 4, 2, null),
            () => runAction_effect(accessCurrentTurnChar(), "t_damage_on_movement", {colourOverride: "#467f9e"}, {numRegs: {chance: 0.2}}, accessRngRangeRegisterVal()),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_reduction_flat", {name: "Limping", colourOverride: "#467f9e"}, {}, accessRngRangeRegisterVal()),
        ]
    },

    delicate_skin: {
        ref: "delicate_skin", category: "bad",
        msgText: "You have delicate skin.\n\nYou take ?DMG[1 Extra Damage] from ?DEEPRED[all sources]. Lasts until next ?DEEPRED[death].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_damage_increase_flat", {name: "Delicate Skin", colourOverride: "#467f9e"}, {numRegs: {damageIncrease: 1}}, -1),
        ]
    },

    hospital_bills: {
        ref: "hospital_bills", category: "bad",
        msgText: "You caused extra trouble getting fixed up.\n\nLose ?MONEY[$35] to pay the hospital bills.",
        actionsOnPull: [
            () => runAction_money(accessCurrentTurnChar(), -35),
            () => runAction_sound("money", 1, 0.5),
        ]
    },

    jaundice: {
        ref: "jaundice", category: "extreme",
        msgText: "You have jaundice.\n\nYour screen is yellow. Lasts ?NRANGE[(4 -> 8)] ?TURN[Turns].",
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 4, 8, 4, null),
            () => runAction_effect(accessCurrentTurnChar(), "t_overlay_colour", {
                name: "Jaundice",
                description: "Your screen is yellow",
                colourOverride: "#ffee00",
                imgOverride: "eye",
                hidden: false,
            }, {
                numRegs: {opacity: 0.7},
                strRegs: {colour: "#ffee00"},
            }, accessRngRangeRegisterVal()),
            () => runAction_overlay("jaundice", "#ffee00", 0.7, 250, 0, 0, true),
        ]
    },

    regenerative: {
        ref: "regenerative", category: "bad",
        msgText: "Your regenerative capabilities are very limited.\n\nYou get ?HEAL[50% less healing]. Lasts until next ?DEEPRED[death].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "t_healing_decrease_modifier", {
                name: "Reduced Regeneration",
                colourOverride: "#145f87",
            }, {
                numRegs: {percentDecrease: 0.5}
            }, -1),
        ]
    },

    sleepwalker: {
        ref: "sleepwalker", category: "bad",
        msgText: "You sleepwalk frequently.\n\nYou have a ?CHANCE[50% Chance] to teleport ?NRANGE[(-2 -> 2)] tiles in-between ?TURN[Turns]. Lasts ?TURN[5 Turns].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "sleepwalker", {}, {}, 3),
        ]
    },

    stupid: {
        ref: "stupid", category: "bad",
        msgText: "You are stupid.\n\nEvent, Item and Tile Choices will have your decision be picked ?LUCK[randomly]. Lasts until next ?DEEPRED[death].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "stupidity", {}, {}, -1),
        ]
    },

    unfit: {
        ref: "unfit", category: "bad",
        msgText: "You are rather unfit.\n\nTotal ?MOVE[Turn Movement] is capped at 4. Lasts ?NRANGE[(2 -> 4)] ?TURN[Turns].",
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 2, 4, 2, 15),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_cap", {
                name: "Unfit",
                quip: "Chud.",
                colourOverride: "#145f87",
                imgOverride: "big_boned",
            }, {
                numRegs: {cap: 4},
            }, accessRngRangeRegisterVal()),
        ]
    },

    // EXTREME

    blindness: {
        ref: "blindness", category: "extreme",
        msgText: "Your eyes need some time to heal.\n\nBecome blind. Lasts ?NRANGE[(3 -> 6)] ?TURN[Turns].",
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 3, 6, 3, 15),
            () => runAction_effect(accessCurrentTurnChar(), "blindness", {}, {}, accessRngRangeRegisterVal()),
            () => runAction_overlay("blindness", "#000000", 1, 250, 0, 0, true),
        ]
    },

    directionally_challenged: {
        ref: "directionally_challenged", category: "extreme",
        msgText: "You are ?MOVE[Directionally Challenged].\n\nIf your total ?MOVE[Turn Movement] is divisible by 4, it will be multiplied by -1. Lasts until next ?DEEPRED[death].",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "directionally_challenged", {}, {}, -1)
        ]
    },

    hell: {
        ref: "hell", category: "extreme",
        msgText: "The mortal realm isn't ready for your return just yet.\n\nGo to ?HELL[Hell].",
        actionsOnPull: [
            () => runAction_dimension(accessCurrentTurnChar(), MapDimension.hell),
        ]
    },

    hospital_bills_extreme: {
        ref: "hospital_bills_extreme", category: "extreme",
        msgText: "You caused extra trouble getting fixed up.\n\nLose ?MONEY[$185] to pay the hospital bills.",
        actionsOnPull: [
            () => runAction_money(accessCurrentTurnChar(), -185),
            () => runAction_sound("money", 1, 0.5),
        ]
    },

    keep_inventory: {
        ref: "keep_inventory", category: "extreme",
        msgText: "Keep Inventory was set to false.\n\nUpon your next ?DEEPRED[death], you will drop ALL ?RARE[Items] in your Inventory.",
        actionsOnPull: [
            () => runAction_effect(accessCurrentTurnChar(), "keep_inventory_false", {}, {}, -1)
        ]
    },

    split_personality: {
        ref: "split_personality", category: "extreme",
        msgText: "You have multiple split personalities.\n\nRoll a new ?VOICE[Voice Rule] ?TURN[every Turn]. Lasts ?NRANGE[(2 -> 4)] ?TURN[Turns].",
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 2, 4, 2, 15),
            () => runAction_effect(accessCurrentTurnChar(), "split_personality", {}, {}, accessRngRangeRegisterVal())
        ]
    },

    terminal_illness: {
        ref: "terminal_illness", category: "extreme",
        msgText: "You suffer from a terminal illness.\n\nAfter ?NRANGE[(1 -> 5)] ?TURN[Turns], you will take ?DMG[999 Damage].",
        actionsOnPull: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 1, 5, 1, 10),
            () => runAction_effect(accessCurrentTurnChar(), "t_death_mark", {
                name: "Terminal Illness", 
                quip: "Such is life.", 
                colourOverride: "#145f87",
                imgOverride: "clock",
            }, {
                strRegs: {damageMessage: "$name was ?DEEPRED[terminated]."}
            }, accessRngRangeRegisterVal())
        ]
    },

} satisfies Record<string, Diagnosis>

export type DiagnosisRef = keyof typeof ALL_DIAGNOSES