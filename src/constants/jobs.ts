// BLESSINGS, CURSES, AND CATACLYSMS

import { accessCharListReg, accessCurrentLoopChar, accessCurrentTurnChar, accessRngRangeRegisterVal } from "../helpers/action-utils/action-register-access"
import { chList_alive, chList_notThisTurn } from "../helpers/action-utils/list-filters"
import { runAction_alert, runAction_damage, runAction_effect, runAction_ifElse_chance, runAction_ifElse_condition, runAction_job, runAction_job_ACYCLIC, runAction_loadReg_charList, runAction_loadReg_rollRangeRng, runAction_loopGen_charList, runAction_money, runAction_sound, runAction_waitSeconds } from "../helpers/actions"
import { singleElementFromBalancedList } from "../helpers/rng"
import type { Job } from "../types/types"

// Note that bots cannot get jobs
export const ALL_JOBS = {

    bot: {
        ref: "bot", info: {name: "Bot",
        description: "Bots cannot be employed."},
        weightModifier: 0,
        startJobNumReg: 0,
        canRoll: false,
        actionsOnTurnEnd: [],
    },

    unemployed: {
        ref: "unemployed", info: {name: "Unemployed",
        description: "You do not have a Job."},
        weightModifier: 0,
        startJobNumReg: 0,
        canRoll: false,
        actionsOnTurnEnd: [],
    },

    // Other Jobs

    art_commissioner: {
        ref: "art_commissioner", info: {name: "?JOB[Art Commissioner]",
        description: "?CHANCE[25% Chance] for ?MONEY[$40] at the ?TURN[end of your Turn].", quip: "Think about the money."},
        weightModifier: 1,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.25, 3),
            // TRUE v
                () => runAction_money(accessCurrentTurnChar(), 40),
                () => runAction_sound("ding", 0.8, 1),
                () => runAction_alert("💼 $40", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

    cave_diver: {
        ref: "cave_diver", info: {name: "?HELL[Cave Diver]",
        description: "?MONEY[$8] at the ?TURN[end of your Turn], as well as a ?CHANCE[15% Chance] to take ?DMG[8 Damage].",
        quip: "COMPLETELY optional btw."},
        weightModifier: 0.1,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), 8),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $8", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.15, 1),
            // TRUE
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 8, 
                "$name abandoned their loving family to dive into ?DEEPRED[\"" +
                    singleElementFromBalancedList([
                        "Hole of Instant Death",
                        "One Millimetre Crevice",
                        accessCurrentTurnChar().display.displayName + "-killing Hole",
                        "Anti-" + accessCurrentTurnChar().display.displayName + " Cave",
                        "Evil Ass Cave",
                    ])
                + "\"]"
            )
        ],
        startJobNumReg: 0,
    },

    ceo: {
        ref: "ceo", info: {name: "?DEVIL[Unethical CEO]",
        description: "?MONEY[$20] at the ?TURN[end of your Turn].\nNo one likes you."},
        weightModifier: 0.2,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), 20),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $20", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

    day_trader: {
        ref: "day_trader", info: {name: "?NRANGE[Day Trader]",
        description: "?MONEY[$]?NRANGE[(-4 -> 8)] at the ?TURN[end of your Turn]."},
        weightModifier: 0.8,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), -4, 8),
            () => runAction_money(accessCurrentTurnChar(), accessRngRangeRegisterVal()),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $" + accessRngRangeRegisterVal(), {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

    employment_seeker: {
        ref: "employment_seeker", info: {name: "?MOVE[Employment Seeker]",
        description: "?MONEY[$-2] at the ?TURN[end of your Turn], as well as a ?CHANCE[10% Chance] to roll a new random ?JOB[Job].",
        quip: "10%? In this economy?"},
        weightModifier: 0.6,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), -2),
            () => runAction_sound("ding", 0.8, 0.6),
            () => runAction_alert("💼 $-2", {cols: ['#886407', '#c4b97b', '#9e7716'], dir: 10}, false),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.1, 1),
            // TRUE v
                () => runAction_job_ACYCLIC(accessCurrentTurnChar()),
        ],
        startJobNumReg: 0,
    },

    fries_bagger: {
        ref: "fries_bagger", info: {name: "?JOB[Fries Bagger]",
        description: "?MONEY[$1.80] at the ?TURN[end of your Turn]."},
        weightModifier: 0.9,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), 1.8),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $1.80", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

    game_dev: {
        ref: "game_dev", info: {name: "?LIME[Game Dev]",
        description: "?MONEY[$0.50] at the ?TURN[end of your Turn], as well as a ?CHANCE[4% Chance] to become a ?CREME[Viral Game Dev]."},
        weightModifier: 0.8,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), 0.5),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $0.50", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.04, 1),
            // TRUE v
                () => runAction_job_ACYCLIC(accessCurrentTurnChar(), "game_dev_viral"),
        ],
        startJobNumReg: 0,
    },

    game_dev_dead: {
        ref: "game_dev_dead", info: {name: "?GRAY[Washed Game Dev]",
        description: "?MONEY[$2.50] at the ?TURN[end of your Turn].",
        quip: "Dead game."},
        weightModifier: 0,
        canRoll: false,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), 2.5),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $2.50", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

    game_dev_viral: {
        ref: "game_dev_viral", info: {name: "?CREME[Viral Game Dev]",
        description: "?MONEY[$18] at the ?TURN[end of your Turn], as well as a ?CHANCE[8% Chance] to become a ?GRAY[Washed Game Dev]."},
        weightModifier: 0,
        canRoll: false,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), 18),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $18", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.08, 1),
            // TRUE v
                () => runAction_job_ACYCLIC(accessCurrentTurnChar(), "game_dev_dead"),
        ],
        startJobNumReg: 0,
    },

    /*grim_reaper: {
        ref: "grim_reaper", info: {name: "?WHITE[The Grim Fucking Reaper.]",
        description: "Gain ?MONEY[$50] whenever another character ?DEEPRED[dies]."},
        weightModifier: 0.2,
        canRoll: true,
        actionsOnTurnEnd: [], // Actions handled inside effect
        startJobNumReg: 0,
    },*/

    saver: {
        ref: "saver", info: {name: "?GOLDEN[Savings Investor]",
        description: "+8% of your total ?MONEY[Money] at the ?TURN[end of your Turn]. Single-?TURN[Turn] earnings are capped at ?MONEY[$25]. Does nothing when in debt."},
        weightModifier: 0.8,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().money > 0, 7, 0), // Check if player isn't in debt
            // TRUE v
                () => runAction_ifElse_condition(accessCurrentTurnChar().money >= 312.5, 3, 3), // Check if 8% is greater than $25
                // TRUE v
                    () => runAction_money(accessCurrentTurnChar(), 25),
                    () => runAction_sound("ding", 0.8, 1),
                    () => runAction_alert("💼 $25", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
                // FALSE v
                    () => runAction_money(accessCurrentTurnChar(), 1.08, true),
                    () => runAction_sound("ding", 0.8, 1),
                    () => runAction_alert("💼 $" + (Math.round(accessCurrentTurnChar().money * 8) / 100), {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

    software_eng: {
        ref: "software_eng", info: {name: "?JOB[Software Engineer]",
        description: "?MONEY[$12] at the ?TURN[end of your Turn], as well as a ?CHANCE[30% Chance] to become ?COMMON[Unemployed] afterwards."},
        weightModifier: 1,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_money(accessCurrentTurnChar(), 12),
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $12", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.3, 1),
            // TRUE v
                () => runAction_job_ACYCLIC(accessCurrentTurnChar(), "unemployed"),
        ],
        startJobNumReg: 0,
    },

    tax_collector: {
        ref: "tax_collector", info: {name: "?MONEY[Tax Collector]",
        description: "Take ?MONEY[$1.50] from each alive Character at the ?TURN[end of your Turn].",
        quip: "Don't say it."},
        weightModifier: 0.7,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_loadReg_charList(chList_notThisTurn(true, chList_alive())),
            () => runAction_loopGen_charList(accessCharListReg(), 2),
            // LOOP v
                () => runAction_money(accessCurrentTurnChar(), 1.5),
                () => runAction_money(accessCurrentLoopChar(), -1.5),
            () => runAction_sound("ding", 0.8, 0.7),
            () => runAction_alert("💼 $" + (1.5 * accessCharListReg().length), {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

    volunteer: {
        ref: "volunteer", info: {name: "?UNCOMMON[Volunteer Worker]",
        description: "Nothing.", quip: "What did you expect?"},
        weightModifier: 0.6,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_sound("ding", 0.8, 1),
            () => runAction_alert("💼 $0", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}, false),
        ],
        startJobNumReg: 0,
    },

} satisfies Record<string, Job>

export type JobRef = keyof typeof ALL_JOBS