// BLESSINGS, CURSES, AND CATACLYSMS

import { accessCharListReg, accessChoiceRegisterIndex, accessCurrentLoopChar, accessCurrentTurnChar, accessItemReg, accessNumValueReg, accessRngRangeRegisterVal } from "../helpers/action-utils/action-register-access"
import { computeEffectiveValue_income } from "../helpers/action-utils/action-value-effects"
import { chList_alive, chList_notThisTurn } from "../helpers/action-utils/list-filters"
import { runAction_alert, runAction_choice, runAction_damage, runAction_editCharItems, runAction_ifElse_chance, runAction_ifElse_condition, runAction_job_ACYCLIC, runAction_loadReg_charList, runAction_loadReg_jobNumReg, runAction_loadReg_newItem, runAction_loadReg_newItem_ACYCLIC, runAction_loadReg_numValueReg, runAction_loadReg_rollRangeRng, runAction_loopGen_charList, runAction_loopGen_number, runAction_money, runAction_moneyIncome, runAction_overlay, runAction_sound, runAction_waitSeconds } from "../helpers/actions"
import { randomSingleElementFromBalancedList, randomSingleItemRefFromWeightedPool, randomSingleItemRefFromWeightedPool_ACYCLIC } from "../helpers/rng"
import type { Job } from "../types/types"
import { getFullItemPoolWithRarityWeightings } from "./weighted-pools"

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
        ref: "unemployed", info: {name: "?GRAY[Unemployed]",
        description: "You do not have a Job."},
        weightModifier: 0,
        startJobNumReg: 0,
        canRoll: false,
        actionsOnTurnEnd: [],
    },

    // Other Jobs

    art_commissioner: {
        ref: "art_commissioner", info: {name: "?JOB[Art Commissioner]",
        description: "?CHANCE[20% Chance] for ?MONEY[$30] at the ?TURN[end of your Turn].", quip: "Think about the money."},
        weightModifier: 1,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.2, 1),
            // TRUE v
                () => runAction_moneyIncome(30),
        ],
        startJobNumReg: 0,
    },

    cave_diver: {
        ref: "cave_diver", info: {name: "?HELL[Cave Diver]",
        description: "?MONEY[$15] at the ?TURN[end of your Turn], as well as a ?CHANCE[25% Chance] to take ?DMG[7 Damage].",
        quip: "COMPLETELY optional btw."},
        weightModifier: 0.3,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(15),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.25, 1),
            // TRUE
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 7, 
                "$name abandoned their loving family to dive into ?DEEPRED[\"" +
                    randomSingleElementFromBalancedList([
                        "Hole of Instant Demise",
                        "One Nanometre Crevice",
                        accessCurrentTurnChar().display.displayName + "-killing Hole",
                        "Anti-" + accessCurrentTurnChar().display.displayName + " Cave",
                        "Evil Ass Cave",
                        "Tunnel of Doom and Despair",
                        "The " + accessCurrentTurnChar().display.displayName + " Annihilator"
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
            () => runAction_moneyIncome(20),
        ],
        startJobNumReg: 0,
    },

    charity_runner: {
        ref: "charity_runner", info: {name: "?MOVE[Charity Runner]",
        description: "?MONEY[$0.20] on every ?MOVE[Movement]."},
        weightModifier: 1,
        canRoll: true,
        actionsOnTurnEnd: [],
        startJobNumReg: 0,
        linkedEffect: "j_charity_runner"
    },

    day_trader: {
        ref: "day_trader", info: {name: "?NRANGE[Day Trader]",
        description: "?MONEY[$]?NRANGE[(-4 -> 8)] at the ?TURN[end of your Turn]."},
        weightModifier: 0.8,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), -4, 8),
            () => runAction_moneyIncome(accessRngRangeRegisterVal()),
        ],
        startJobNumReg: 0,
    },

    discord_mod: {
        ref: "discord_mod", info: {name: "?BLUE[Discord Mod]",
        description: "?MOVE[-10% Turn Movement].\n?CHANCE[20% Chance] for ?MONEY[$-5] on a ?BLUE[Discord Nitro] gift at the ?TURN[end of your Turn].",
        quip: "Your kittens need you."},
        weightModifier: 0.2,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.2, 1),
            // TRUE v
                () => runAction_moneyIncome(-5),
        ],
        startJobNumReg: 0,
    },

    dropshipper: {
        ref: "saver", info: {name: "?RARE[Dropshipper]",
        description: "Your ?SHOP[Turn Shops] offer ?MONEY[+120% Item sell value].", 
        quip: "Base ?MONEY[sell values] are 50% of the ?MONEY[Cost], so this brings it up to 110% of the ?MONEY[Cost]."},
        weightModifier: 0.7,
        canRoll: true,
        actionsOnTurnEnd: [], // No turn income
        startJobNumReg: 0,
    },

    employment_seeker: {
        ref: "employment_seeker", info: {name: "?MOVE[Employment Seeker]",
        description: "?MONEY[$-2] at the ?TURN[end of your Turn], as well as a ?CHANCE[10% Chance] to roll a new random ?JOB[Job].",
        quip: "10%? In this economy?"},
        weightModifier: 0.6,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(-2),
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
            () => runAction_moneyIncome(1.8),
        ],
        startJobNumReg: 0,
    },

    game_dev: {
        ref: "game_dev", info: {name: "?LIME[Game Dev]",
        description: "?MONEY[$0.50] at the ?TURN[end of your Turn], as well as a ?CHANCE[4% Chance] to become a ?CREME[Viral Game Dev]."},
        weightModifier: 0.8,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(0.5),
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
            () => runAction_moneyIncome(2.5),
        ],
        startJobNumReg: 0,
    },

    game_dev_viral: {
        ref: "game_dev_viral", info: {name: "?CREME[Viral Game Dev]",
        description: "?MONEY[$18] at the ?TURN[end of your Turn], as well as a ?CHANCE[8% Chance] to become a ?GRAY[Washed Game Dev]."},
        weightModifier: 0,
        canRoll: false,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(18),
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

    hitman: {
        ref: "hitman", info: {name: "?DMG[Renowned Hitman]",
        description: "?MONEY[$3] at the ?TURN[end of your Turn] for every ?DEVIL[Player Kill] that you have."},
        weightModifier: 0.3,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(3 * accessCurrentTurnChar().stats.directPlayerKills),
        ],
        startJobNumReg: 0,
    },

    item_tester: {
        ref: "item_tester", info: {name: "?RARE[Item Tester]",
        description: "?MONEY[$7.50] whenever you use an ?RARE[Item]."}, // Value is based roughly on average cost per common item durability
        weightModifier: 1,
        canRoll: true,
        actionsOnTurnEnd: [],
        startJobNumReg: 0,
        linkedEffect: "j_item_tester"
    },

    office_worker: {
        ref: "office_worker", info: {name: "?WHITE[Office Worker]",
        description: "?MONEY[$4.50] at the ?TURN[end of your Turn]."},
        weightModifier: 0.9,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(4.5),
        ],
        startJobNumReg: 0,
    },

    pickpocket: {
        ref: "pickpocket", info: {name: "?BROWN[Pickpocket]",
        description: "At the ?TURN[end of your Turn]:\n" + 
        "?CHANCE[50% Chance] for ?MONEY[+$1].\n" +
        "?CHANCE[25% Chance] for ?MONEY[+$10].\n" +
        "?CHANCE[15% Chance] to gain a random ?RARE[Item].",
        quip: "All three chances run individually and can stack."},
        weightModifier: 0.4,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_loadReg_numValueReg(0), // To prevent 2 income alerts, numValueReg counts how much to give
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.5, 1),
            // TRUE v
                () => runAction_loadReg_numValueReg(accessNumValueReg() + 1),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.25, 1),
            // TRUE v
                () => runAction_loadReg_numValueReg(accessNumValueReg() + 10),
            () => runAction_ifElse_condition(accessNumValueReg() > 0, 1),
            // TRUE v
                () => runAction_moneyIncome(accessNumValueReg()),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.15, 2),
            // TRUE v
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings())),
                () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg()),
                // Doesn't check Item limit so that the notification can remind the user if their inventory is full.
        ],
        startJobNumReg: 0,
    },

    red_bull: {
        ref: "red_bull", info: {name: "?REDBLUE[Red Bull Stuntman]",
        description: "At the ?TURN[end of your Turn], make a choice to gain ?MONEY[$]?NRANGE[(25 -> 45)] and take ?NRANGE[(5 -> 15)] ?DMG[Damage].\n" + 
        "Denying has a ?CHANCE[30% Chance] for you to get ?DEEPRED[fired]."},
        weightModifier: 0.3,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_choice("Run a ?REDBLUE[Red Bull] stunt?", [
                // YES
                "Yes.\n" + 
            
                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "?MONEY[+$]?NRANGE[(25 -> 45)]\n" + 
                "Take ?NRANGE[(5 -> 15)] ?DMG[Damage].",
                
                // NO
                "No.\n" + 

                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "?CHANCE[20% Chance] to become ?GRAY[Unemployed].",
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 4, 2), // Check if character said yes.
            // TRUE v
                () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 25, 45, 1),
                () => runAction_moneyIncome(accessRngRangeRegisterVal()),
                () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 5, 15, 1),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessRngRangeRegisterVal(), "$name was ?DEEPRED[given wings]."),
            // FALSE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.3, 2),
                // TRUE v
                    () => runAction_job_ACYCLIC(accessCurrentTurnChar(), "unemployed"),
        ],
        startJobNumReg: 0,
    },

    roulette: {
        ref: "roulette", info: {name: "?SUPERHELL[Roulette Player]",
        description: "?MONEY[$-2.50] at the ?TURN[end of your Turn], but with a ?CHANCE[2.7% Chance] for ?MONEY[+$90] instead.", quip: "?UNCOMMON[Green 0 every time.]"},
        weightModifier: 0.7,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.027, 2, 1),
            // TRUE v
                () => runAction_sound("money", 0.6, 1.5),
                () => runAction_moneyIncome(87.5),
            // FALSE v
                () => runAction_moneyIncome(-2.5),
        ],
        startJobNumReg: 0,
    },

    saver: {
        ref: "saver", info: {name: "?GOLDEN[Savings Investor]",
        description: "+8% of your total ?MONEY[Money] at the ?TURN[end of your Turn]. Single-?TURN[Turn] earnings are capped at ?MONEY[$25]. ?DEEPRED[Does nothing when in debt]."},
        weightModifier: 0.8,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().money > 0, 7, 0), // Check if player isn't in debt
            // TRUE v
                () => runAction_ifElse_condition(accessCurrentTurnChar().money >= 312.5, 1, 1), // Check if 8% is greater than $25
                // TRUE v
                    () => runAction_moneyIncome(25),
                // FALSE v
                    () => runAction_moneyIncome(Math.round(accessCurrentTurnChar().money * 8) / 100),
        ],
        startJobNumReg: 0,
    },

    software_eng: {
        ref: "software_eng", info: {name: "?JOB[Software Engineer]",
        description: "?MONEY[$16] at the ?TURN[end of your Turn], as well as a ?CHANCE[30% Chance] to become ?COMMON[Unemployed] afterwards."},
        weightModifier: 1,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(16),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.3, 1),
            // TRUE v
                () => runAction_job_ACYCLIC(accessCurrentTurnChar(), "unemployed"),
        ],
        startJobNumReg: 0,
    },

    startup: {
        ref: "startup", info: {name: "?CHANGE[Startup Founder]",
        description: "?MONEY[$]?CHANGE[{$nreg_job}] at the ?TURN[end of your Turn].\n?MONEY[Income] earned ?CHANGE[increases by {2}] at the ?TURN[end of your Turn].",
        quip: "You may also receive some ?MONEY[deals] later on..."},
        weightModifier: 0.8,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(accessCurrentTurnChar().jobNumReg),
            () => runAction_loadReg_jobNumReg(2), 
        ],
        startJobNumReg: -5, // -x start means x turns to break even before making large profit
    },

    tax_collector: {
        ref: "tax_collector", info: {name: "?MONEY[Tax Collector]",
        description: "Take ?MONEY[$1.50] from each alive Character at the ?TURN[end of your Turn].",
        quip: "Don't say it."},
        weightModifier: 0.7,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_loadReg_charList(chList_notThisTurn(true, chList_alive())),
            () => runAction_loopGen_charList(accessCharListReg(), 1),
            // LOOP v
                () => runAction_money(accessCurrentLoopChar(), -1.5),
            () => runAction_moneyIncome(1.5 * accessCharListReg().length),
        ],
        startJobNumReg: 0,
    },

    volunteer: {
        ref: "volunteer", info: {name: "?UNCOMMON[Volunteer Worker]",
        description: "Nothing.", quip: "What did you expect?"},
        weightModifier: 0.6,
        canRoll: true,
        actionsOnTurnEnd: [
            () => runAction_moneyIncome(0), // Shows animation either way
        ],
        startJobNumReg: 0,
    },

} satisfies Record<string, Job>

export type JobRef = keyof typeof ALL_JOBS