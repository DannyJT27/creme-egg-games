import { accessBotCharReg, accessChoiceRegisterIndex, accessCurrentLoopPlayingCard, accessCurrentTurnChar, accessDiceReg, accessItemChoiceRegisterItem, accessItemReg, accessMinigameResults, accessNumValueReg, accessPlayingCardListReg } from "../helpers/action-utils/action-register-access"
import { preconditionEval } from "../helpers/action-utils/action-utils"
import { tlList_notTile, tlList_withinDist } from "../helpers/action-utils/list-filters"
import { runAction_bot, runAction_card, runAction_choice, runAction_choiceItem, runAction_choicePlayingCard, runAction_damage, runAction_diagnosis, runAction_dialogueClose, runAction_dialogueLine, runAction_dialogueMultipleLines, runAction_editCharDice, runAction_editCharItems, runAction_effect, runAction_effectFromWeightedPoolItem_ACYCLIC, runAction_ifElse_chance, runAction_ifElse_condition, runAction_itemCorrupt, runAction_job, runAction_loadReg_movementsRemainingUpdate, runAction_loadReg_newDice, runAction_loadReg_newItem_ACYCLIC, runAction_loadReg_numValueReg, runAction_loadReg_playingCardList, runAction_loadReg_rollRangeRng, runAction_loopGen_number, runAction_loopGen_playingCardList, runAction_message, runAction_minigame, runAction_money, runAction_move, runAction_music, runAction_overlay, runAction_playingCardAdd, runAction_shop, runAction_sound, runAction_teleport, runAction_waitSeconds } from "../helpers/actions"
import { botSpawnConditions, charCanGetItems, charCanOpenTurnShop, charCorruptableItems, charHasEffect, charRemainingItemSlots, getDiceTypeStreamlinedWeightedList, isItemCorruptable, totalTurnCycleMinigamesPlayed } from "../helpers/char-utils"
import { minigamePoolGenFromHistory } from "../helpers/minigame-utils"
import { generateNewPlayingCard, getDeckSize } from "../helpers/play-card-utils"
import { randomItemSelectionFromWeightedPool, randomNumberRange, randomWholeNumberRange, randomSingleElementFromBalancedList, randomSingleElementFromWeightedList } from "../helpers/rng"
import type { Precondition, TurnStartEvent } from "../types/types"
import { ALL_BOT_CHARS, ALL_DIALOGUE_CHARS } from "./characters"
import { effectPool_negative, effectPool_positive, getStreamlinedFullItemPoolWithRarityWeightings } from "./weighted-pools"

// Guaranteed true precondition
const NO_COND : Precondition = () => preconditionEval(true)

export const ALL_EVENTS = { // butter fingers drops an item in front of you

    // ---- GLOBAL --------------------------------------------------------------------------

    amazon: {
        ref: "amazon", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.2, 
        pullCondition: () => preconditionEval(charCanGetItems(accessCurrentTurnChar())),
        allowBots: true,

        actionsOnPull: [
            () => runAction_sound("explosion", 0.3, 1.6),
            () => runAction_dialogueLine("As you're walking, you see a delivery drone crash to the ground beside you!", "narration"),
            () => runAction_dialogueLine("No one else is around, so you decide to pick up the package it was carrying.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.4, 3, 2),
            // TRUE v
                () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList()), "random"),
                () => runAction_loadReg_newItem_ACYCLIC("dice_random", {}, false, accessDiceReg()),
                () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg()),
            // FALSE v
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleElementFromWeightedList(getStreamlinedFullItemPoolWithRarityWeightings())),
                () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg()),
        ]
    },

    bank_loan: {
        ref: "bank_loan", mapSection: "global",
        repeatable: false,
        
        weightModifier: 1.5, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().money < -200), // Aims to help a player in debt
        allowBots: false,

        actionsOnPull: [
            () => runAction_sound("phone_ring", 0.4, 0.9),
            () => runAction_dialogueLine("As you're walking, you receive a call from the Bank.", "narration"),
            () => runAction_dialogueMultipleLines([
                "yo wsg.",
                "ngl u broke ash.",
                "dw tho I gotchu.",
                "$" + (Math.ceil(accessCurrentTurnChar().money / -250) * 250) + ", 10% interest. I'll take it back in 10 turns.",
                "thoughts? I'm not goin lower."
            ], ALL_DIALOGUE_CHARS["bank"]),
            () => runAction_dialogueClose(),
            () => runAction_choice("Take the Bank's offer?", [
                // YES
                "Yes.\n" + 
        
                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "+?MONEY[$" + (Math.ceil(accessCurrentTurnChar().money / -250) * 250) + "].\n" +
                "?TURN[(In 10 Turns)] -?MONEY[$" + (Math.ceil(accessCurrentTurnChar().money / -250) * 275) + "].",
                
                // NO
                "No."
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 4, 1), // Check if character said yes.
            // TRUE v
                () => runAction_sound("money", 1, 0.9),
                () => runAction_effect(
                    accessCurrentTurnChar(), 
                    "t_money_loss_on_effect_end", 
                    {name: "?DMG[Bank Loan Repayment]"}, 
                    {numRegs: {money: (Math.ceil(accessCurrentTurnChar().money / -250) * 250)}}, 
                    10),
                () => runAction_money(accessCurrentTurnChar(), (Math.ceil(accessCurrentTurnChar().money / -250) * 275)),
                () => runAction_dialogueMultipleLines([
                    "coolio.",
                    "btw don't try to like kill yourself or smthn to escape it.",
                    "I will find you.",
                ], ALL_DIALOGUE_CHARS["bank"]),
            // FALSE v
                () => runAction_dialogueMultipleLines([
                    "whatever. stay broke.",
                    "don't expect me to come back with another offer.",
                ], ALL_DIALOGUE_CHARS["bank"]),
            () => runAction_sound("ding", 0.4, 2.5),
            () => runAction_dialogueClose(),
        ]
    },

    bee: {
        ref: "bee", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.7, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you get stung by a bee.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), charHasEffect(accessCurrentTurnChar(), "bee_allergy") ? 100 : 1, "$name was ?DEEPRED[lethally stung] by a bee."),
            () => runAction_message("You took ?DMG[" + (charHasEffect(accessCurrentTurnChar(), "bee_allergy") ? 100 : 1) + " Damage]."),
        ]
    },

    bee_10000: {
        ref: "bee_10000", mapSection: "global",
        repeatable: false,
        
        weightModifier: 0.05, 
        pullCondition: NO_COND,
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueLine("Come outside.", ALL_DIALOGUE_CHARS["ten_thousand_bees"]),
            () => runAction_dialogueLine("But I'm already outsi", accessCurrentTurnChar().display, true),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), charHasEffect(accessCurrentTurnChar(), "bee_allergy") ? 20000 : 200, "$name was ?DEEPRED[lethally stung] by a lot of bees."),
            () => runAction_waitSeconds(randomNumberRange(0.15, 0.35)),
            () => runAction_loopGen_number(12, 2),
            // LOOP v
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), charHasEffect(accessCurrentTurnChar(), "bee_allergy") ? 1000 : 10, "$name was ?DEEPRED[lethally stung] by a lot of bees."),
                () => runAction_waitSeconds(randomNumberRange(0.15, 0.35)),
            () => runAction_waitSeconds(1),
            () => runAction_dialogueLine("The bees ceased their futile efforts and flew away.", "narration"),
        ]
    },

    bonus_income: {
        ref: "bonus_income", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.1, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().job.ref !== "unemployed"),
        allowBots: false, // bots don't have jobs

        actionsOnPull: [
            () => runAction_sound("phone_ring", 0.4, 0.9),
            () => runAction_dialogueLine("As you're walking, you receive a call from your work.", "narration"),
            () => runAction_dialogueLine("They mention an expected bonus in your upcoming paycheck!", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_sound("ding", 0.7, 1.2),
            () => runAction_effect(accessCurrentTurnChar(), "t_income_increase_modifier", {}, {numRegs: {percentIncrease: 2}}, 1),
            () => runAction_message("?MONEY[Income] received during ?TURN[this Turn] will be ?CHAOS[tripled]."),
        ]
    },

    card_blessing: {
        ref: "card_blessing", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.03, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you have a feeling something great is going to happen!", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_card("blessing"),
        ]
    },

    card_cataclysm: {
        ref: "card_cataclysm", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.05, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you have a feeling something absolutely terrible is going to happen...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_card("cataclysm"),
        ]
    },

    card_curse: {
        ref: "card_curse", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.3, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you have a feeling something bad is going to happen...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_card("curse"),
        ]
    },

    cosmic_ray: {
        ref: "cosmic_ray", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.15, 
        pullCondition: () => preconditionEval(charCorruptableItems(accessCurrentTurnChar()) > 0),
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, a stray cosmic ray causes a single-event upset in your Inventory.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_sound("whoosh", 1.5, 0.2),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessCurrentTurnChar().items.filter(i => isItemCorruptable(i.type.ref)).length - 1)),
            () => runAction_itemCorrupt(accessCurrentTurnChar().items.filter(i => isItemCorruptable(i.type.ref))[accessNumValueReg()]),
            () => runAction_message("Your Item was ?CORRUPT[Corrupted].", undefined, accessCurrentTurnChar().items.filter(i => isItemCorruptable(i.type.ref))[accessNumValueReg()])
        ]
    },

    diagnosis_event: {
        ref: "diagnosis_event", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.2, 
        pullCondition: NO_COND,
        allowBots: false,

        actionsOnPull: [
            () => runAction_sound("phone_ring", 0.4, 0.9),
            () => runAction_dialogueLine("As you're walking, you receive a call from the hospital.", "narration"),
            () => runAction_dialogueLine("They describe a new discovery in your test results from when you were last there...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_diagnosis("RNG"),
        ]
    },

    hulk: {
        ref: "hulk", mapSection: "global",
        repeatable: false,
        
        weightModifier: 0.08, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_music("suspense", 5),
            () => runAction_dialogueLine("Uhg-", ALL_DIALOGUE_CHARS["hulk"]),
            () => runAction_dialogueLine("Urgg!?", ALL_DIALOGUE_CHARS["hulk"]),
            () => runAction_dialogueLine("He looks rather angry.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_choice("What do you do?", [
                // 1
                "<i>\"Hey big guy... the sun's getting real low...\"</i>\n",
                
                // 2
                "Joseph Joestar method.\n",
            ]),
            () => runAction_music("suspense", 5, true),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 15, 1), // Check if character chose 1
            // TRUE v
                () => runAction_sound("whoosh", 0.5, 1.2),
                () => runAction_waitSeconds(0.1),
                () => runAction_sound("headshot", 0.5, 0.4),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 8, "$name was ?DEEPRED[squashed] by the Hulk."),
                () => runAction_waitSeconds(0.1),
                () => runAction_sound("whoosh", 0.5, 0.6),
                () => runAction_waitSeconds(0.1),
                () => runAction_sound("explosion", 0.3, 2),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 30, "$name was ?DEEPRED[smeared across the wall] by the Hulk."),
                () => runAction_waitSeconds(0.2),
                () => runAction_sound("whoosh", 0.6, 2),
                () => runAction_teleport(accessCurrentTurnChar(), 23, true, "jump"),
                () => runAction_waitSeconds(0.5),
                () => runAction_dialogueLine("The Hulk picked you up and tossed you far away.", "narration"),
                () => runAction_dialogueClose(),
            // FALSE v
                () => runAction_loadReg_movementsRemainingUpdate(-10, true, true)
        ]
    },

    hundred_dollar_bill: {
        ref: "hundred_dollar_bill", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.02, 
        pullCondition: NO_COND, // Aims to help players in debt
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you come across a $100 bill on the floor!", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_money(accessCurrentTurnChar(), 100),
            () => runAction_sound("money", 1, 1.3),
        ]
    },

    hundred_dollar_bill_debt_helper: {
        ref: "hundred_dollar_bill_debt_helper", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.2, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().money < -50), // Aims to help players in debt
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you come across a $100 bill on the floor!", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_money(accessCurrentTurnChar(), 100),
            () => runAction_sound("money", 1, 1.3),
        ]
    },

    newt_shop: {
        ref: "newt_shop", mapSection: "global",
        repeatable: false,
        
        weightModifier: 0.1, 
        pullCondition: () => preconditionEval(charCanOpenTurnShop(accessCurrentTurnChar())),
        allowBots: false, // no shops

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueMultipleLines([
                "grrwahll?",
                "rgghwll...",
                "rhghh!",
            ], ALL_DIALOGUE_CHARS["newt"]),
            () => runAction_dialogueLine("You've been offered some Items.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_effect(accessCurrentTurnChar(), "shop_override_newt", {}, {}, 1)
        ]
    },

    nightcrawler: {
        ref: "nightcrawler", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.1, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueLine(randomSingleElementFromBalancedList([
                "Smoke or brimstone!",
                "Away we go!",
                "I'm coming for you!",
                "No need to fear.",
            ]), ALL_DIALOGUE_CHARS["nightcrawler"]),
            () => runAction_dialogueClose(),
            () => runAction_overlay("nightcrawler", "#373b63", 0.5, 10, 10, 400),
            () => runAction_sound("teleport", 0.6, 1.2),
            () => runAction_teleport(accessCurrentTurnChar(), 0, true, "teleport", 
                randomSingleElementFromBalancedList(tlList_withinDist(accessCurrentTurnChar().onTile, 700, true, tlList_notTile(accessCurrentTurnChar().onTile)))
            ),
            () => runAction_waitSeconds(0.3),
            () => runAction_message("You've been relocated by Nightcrawler."),
        ]
    },

    pigeon: {
        ref: "pigeon", mapSection: "global",
        repeatable: false,
        
        weightModifier: 0.2, 
        pullCondition: () => preconditionEval(
            accessCurrentTurnChar().items.length > 0 &&
            botSpawnConditions(accessCurrentTurnChar())
        ),
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),

            // Spawn and set up bot
            () => runAction_bot("pigeon", accessCurrentTurnChar().onTile),
            () => runAction_loadReg_newDice("coin", "random", 5),
            () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
            () => runAction_effect(accessBotCharReg(), "bot_perishable", {}, {strRegs: {damageMessage: "$name flew away."}}, 2, false, true),

            // Dialogue
            () => runAction_dialogueLine("Caw.", ALL_BOT_CHARS["pigeon"].display),
            () => runAction_dialogueLine("It's a little Pigeon looking for food.", "narration"),
            () => runAction_dialogueLine("You're feeling very generous today. You decide to give it an Item."),
            () => runAction_dialogueClose(),

            // Item transfer
            () => runAction_choiceItem("Which ?RARE[Item] will you give to the Pigeon?", accessCurrentTurnChar().items),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemChoiceRegisterItem(), true, true),
            () => runAction_editCharItems(accessBotCharReg(), accessItemChoiceRegisterItem()), // Not silent to remind the player of what was lost

            // More dialogue
            () => runAction_dialogueLine("Peck.", ALL_BOT_CHARS["pigeon"].display),
            () => runAction_dialogueLine("Peck peck.", ALL_BOT_CHARS["pigeon"].display),
            () => runAction_dialogueLine("It looks happy. You feel a bit better about yourself.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_increase_flat", {name: "Glee"}, {}, 1),
        ]
    },

    punisher: {
        ref: "punisher", mapSection: "global",
        repeatable: false,
        
        weightModifier: 0.1, 
        pullCondition: NO_COND,
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueMultipleLines([
                "Watch it, douchebag.",
                "...",
                "What's that look for? You know me?",
                "You're scared. I can see it on your face.",
                "Well lemme tell you somethin'...",
                "You ain't got a reason to be scared of me unless I've got a reason to be huntin' you.",
                "Look me dead in the eyes and tell me you're just some random.",
            ], ALL_DIALOGUE_CHARS["punisher"]),
            () => runAction_dialogueClose(),
            () => runAction_choice("How do you respond?", [
                // 1
                "Tell him you've killed before and you'll do it again.\n",
                
                // 2
                "Tell him you've got nothing to hide.\n",
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 5, 11), // Check if character chose 1
            // TRUE v
                () => runAction_sound("deagle", 0.7, 0.7),
                () => runAction_sound("headshot", 0.6, 0.8),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 30, "$name was ?DEEPRED[punished]."),
                // Only if they survive
                () => runAction_dialogueLine("The Punisher instantly shot you in the head and walked off. Somehow, you survived.", "narration"),
                () => runAction_dialogueClose(),
            // FALSE v
                () => runAction_ifElse_condition(accessCurrentTurnChar().stats.directKills > 0, 7, 3), // Check if character has a kill
                // TRUE v
                    () => runAction_dialogueMultipleLines([
                        "Bullshit.",
                        "You think I'm stupid?",
                        "You're sick. Merciless. You act like it's just a game.",
                        accessCurrentTurnChar().stats.directKills + " confirmed kills...",
                        "You'll get what you fucking deserve.",
                    ], ALL_DIALOGUE_CHARS["punisher"]),
                    () => runAction_dialogueClose(),
                    () => runAction_sound("deagle", 0.7, 0.7),
                    () => runAction_sound("headshot", 0.6, 0.8),
                    () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 30, "$name was ?DEEPRED[punished]."),
                    // Only if they survive
                    () => runAction_dialogueLine("The Punisher shot you in the head and walked off. Somehow, you survived.", "narration"),
                    () => runAction_dialogueClose(),
                // FALSE v
                    () => runAction_dialogueLine("Yeah? Well you better keep it that way.", ALL_DIALOGUE_CHARS["punisher"]),
                    () => runAction_dialogueLine("The Punisher walks off...", "narration"),
                    () => runAction_dialogueClose(),
        ]
    },

    startup_purchase: {
        ref: "startup_purchase", mapSection: "global",
        repeatable: true,
        
        weightModifier: 3, // Common because the pullCondition is insanely specific
        pullCondition: () => preconditionEval(
            accessCurrentTurnChar().job.ref === "startup" &&
            accessCurrentTurnChar().jobNumReg > 3
        ),
        allowBots: false, // doesnt matter since bots cant get jobs anyway

        actionsOnPull: [
            () => runAction_loadReg_numValueReg(accessCurrentTurnChar().jobNumReg * randomWholeNumberRange(10, 30)), // Choose random value based on current startup income
            () => runAction_sound("phone_ring", 0.4, 0.9),
            () => runAction_dialogueLine("As you're walking, you receive a call from someone.", "narration"),
            () => runAction_dialogueLine("They are offering to purchase your Startup for $" + accessNumValueReg() + ".", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_sound("ding", 0.7, 1.2),
            () => runAction_choice("Sell your ?CHANGE[Startup] for ?MONEY[$" + accessNumValueReg() + "]?", [
                // YES
                "Yes.\n" + 
        
                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "+?MONEY[$" + accessNumValueReg() + "].\n" +
                "Become ?GRAY[Unemployed].",
                
                // NO
                "No."
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 3, 2), // Check if character said yes.
            // TRUE v
                () => runAction_sound("money", 1, 1.3),
                () => runAction_money(accessCurrentTurnChar(), accessNumValueReg()),
                () => runAction_job(accessCurrentTurnChar(), "unemployed"),
            // FALSE v
                () => runAction_dialogueLine("You turned down the offer with respect.", "narration"),
                () => runAction_dialogueClose(),
        ]
    },

    sukuna: {
        ref: "sukuna", mapSection: "global",
        repeatable: false,
        
        weightModifier: 0.05, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_music("sukuna_theme", 5),
            () => runAction_dialogueLine("...", ALL_DIALOGUE_CHARS["sukuna"]),
            () => runAction_dialogueLine("Huh?", ALL_DIALOGUE_CHARS["sukuna"]),
            () => runAction_dialogueClose(),
            () => runAction_music("sukuna_theme", 5, true),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("slash", 0.8, 1),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 90, "$name was ?DEEPRED[sliced in half] by Sukuna.", undefined),
            // The rest continues only if the player survives.
            // Note that due to the rarity of invicibility at the start of turn, power elixir is the only likely use here.
            () => runAction_message("You tanked a point-blank ?FIRE[Cleave] for ?DMG[90 Damage]."),
            () => runAction_waitSeconds(0.2),
            () => runAction_dialogueLine("Oh? How interesting.", ALL_DIALOGUE_CHARS["sukuna"]),
            () => runAction_dialogueLine("Time for a tasting, then.", ALL_DIALOGUE_CHARS["sukuna"]),
            () => runAction_dialogueClose(),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("cataclysm", true, true, [], "malevolent_shrine"),
            // Once again, only continues if the player survives somehow, at this point has to be invincibility.
            () => runAction_waitSeconds(0.5),
            () => runAction_dialogueLine("...", ALL_DIALOGUE_CHARS["sukuna"]),
            () => runAction_dialogueLine("Not worth my time.", ALL_DIALOGUE_CHARS["sukuna"]),
            () => runAction_dialogueLine("You watch him walk off as if nothing had even happened.", "narration"),
            () => runAction_dialogueClose(),
        ]
    },

    ten_dollar_bill: {
        ref: "ten_dollar_bill", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.6, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you come across a $10 bill on the floor.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_money(accessCurrentTurnChar(), 10),
            () => runAction_sound("money", 1, 1),
        ]
    },

    ten_dollar_bill_negative: {
        ref: "ten_dollar_bill_negative", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.06, 
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you come across a $-10 bill on the floor?", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_money(accessCurrentTurnChar(), -10),
            () => runAction_sound("money", 1, 0.7),
        ]
    },

    thragg: {
        ref: "thragg", mapSection: "global",
        repeatable: false,
        
        weightModifier: 0.4, 
        pullCondition: NO_COND,
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_music("thragg_theme", 5),
            () => runAction_dialogueMultipleLines([
                "...",
                "Watch where you step, human.",
                "I will not repeat myself.",
            ], ALL_DIALOGUE_CHARS["thragg"]),
            () => runAction_dialogueClose(),
            () => runAction_music("thragg_theme", 5, true),
            () => runAction_choice("How do you respond?", [
                // 1
                "Pledge your allegiance to the Viltrum Empire.\n",
                
                // 2
                "Tell him to watch where he's going instead.\n",

                // 3
                "Apologise and walk away.\n",
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 11, 9), // Check if character chose 1
            // TRUE v
                () => runAction_dialogueMultipleLines([
                    "... Hm.",
                    "You're aware of the Viltrum Empire?",
                    "Identify yourself."
                ], ALL_DIALOGUE_CHARS["thragg"]),
                () => runAction_choice("How do you respond?", [
                    // 1
                    "Claim that you are a Viltrumite.\n",
                    
                    // 2
                    "Claim that you are willing to aid the Viltrum Empire.\n",
                ]),
                () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 2, 2), // Check if character chose 1
                // TRUE v
                    () => runAction_dialogueLine("I do not believe you.", ALL_DIALOGUE_CHARS["thragg"]),
                    () => runAction_dialogueClose(),
                // FALSE v
                    () => runAction_dialogueMultipleLines([
                        "You?",
                        "You're of no use to me.",
                        "But... your awareness is a threat to our co-existence.",
                        "A liability like you cannot be left running around."
                    ], ALL_DIALOGUE_CHARS["thragg"]),
                    () => runAction_dialogueClose(),
                () => runAction_sound("thammer_smash", 0.3, 0.6),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 5000, "$name was ?DEEPRED[donut'd] by Grand Regent Thragg."),
                () => runAction_teleport(accessCurrentTurnChar(), randomWholeNumberRange(-15, -20), true, "jump"),
                () => runAction_message("Grand Regent Thragg's punch launched you far backwards and dealt ?DMG[5000 Damage]."),
            // FALSE v
                () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 1, 6, 2), // Check if character chose 2
                // TRUE v
                    () => runAction_dialogueLine("Pointless.", ALL_DIALOGUE_CHARS["thragg"]),
                    () => runAction_dialogueClose(),
                    () => runAction_sound("thammer_smash", 0.3, 0.6),
                    () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 5000, "$name was ?DEEPRED[donut'd] by Grand Regent Thragg."),
                    () => runAction_teleport(accessCurrentTurnChar(), randomWholeNumberRange(-15, -20), true, "jump"),
                    () => runAction_message("Grand Regent Thragg's punch launched you far backwards and dealt ?DMG[5000 Damage]."),
                // FALSE v
                    () => runAction_dialogueLine("You apologise and let him walk away.", "narration"),
                    () => runAction_dialogueClose(),
        ]
    },

    /*travelling_merchant: {
        ref: "travelling_merchant", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.1, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().money > 5),
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueMultipleLines([
                "Oh? A customer?",
                "You look like you could use an Angel Statue...",
                "Come, take a look! I sell wares from places that might not even exist!",
            ], ALL_DIALOGUE_CHARS["travel_merchant"]),
            () => runAction_dialogueClose(),
            () => runAction_sound("bell", 0.7, 1),
            () => runAction_shop({
                whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                diceFrequency: 0.4,
                corruptFrequency: 0.08, 
                priceMult: 1.1,
                sellMult: 1.1,
                totalItems: 8,
                streamlineFactor: 1.1,
                rerollCost: 5,
            }),
            () => runAction_waitSeconds(0.1),
            () => runAction_dialogueMultipleLines([
                "Well, I better get going! More customers await me.",
                "Remember, no refunds!",
            ], ALL_DIALOGUE_CHARS["travel_merchant"]),
            () => runAction_dialogueLine("You watch him walk away.", "narration"),
            () => runAction_dialogueClose(),
        ]
    },*/

    trip_backwards: {
        ref: "trip_backwards", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.5, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().onTile.prevTiles.length > 0),
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you trip over and fall backwards.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_sound("slip", 0.2, 1.5),
            () => runAction_teleport(accessCurrentTurnChar(), -1, true, "jump"),
        ]
    },

    trip_forwards: {
        ref: "trip_forwards", mapSection: "global",
        repeatable: true,
        
        weightModifier: 0.2, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().onTile.nextTiles.length > 0),
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you trip over and fall forwards.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_sound("slip", 0.2, 1.5),
            () => runAction_teleport(accessCurrentTurnChar(), 1, true, "jump"),
        ]
    },

    // ---- FIELD -----------------------------------------------------------------------------

    creeper: {
        ref: "creeper", mapSection: "field",
        repeatable: true,
        
        weightModifier: 0.02, // Very low due to mapsection specific + early turn ending
        pullCondition: NO_COND,
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueLine("Sssssssssssssssssssssssssssss", ALL_DIALOGUE_CHARS["creeper"], true), // Instant close
            () => runAction_sound("explosion", 0.5, 1.6),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 10, "$name was blown up by a Creeper."),
            () => runAction_message("A Creeper blew up next to you. You took ?DMG[10 Damage].")
        ]
    },

    // ---- BACKROOMS -----------------------------------------------------------------------

    corrupt_shop: {
        ref: "corrupt_shop", mapSection: "backrooms",
        repeatable: true,
        
        weightModifier: 0.15, 
        pullCondition: () => preconditionEval(charCanOpenTurnShop(accessCurrentTurnChar())),
        allowBots: false, // no shops

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you feel something unusual happening to your shop...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_effect(accessCurrentTurnChar(), "shop_override_corrupt", {}, {}, 1)
        ]
    },

    items_on_floor: {
        ref: "items_on_floor", mapSection: "backrooms",
        repeatable: true,
        
        weightModifier: 0.1,
        pullCondition: () => preconditionEval(charCanGetItems(accessCurrentTurnChar())),
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you see some interesting Items on the ground...", "narration"),
            () => runAction_dialogueLine("You decide to pick one up in case it's of use in the future.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_choiceItem("Which ?CORRUPT[unusual] ?RARE[Item] will you pick up?",
                randomItemSelectionFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings().filter(i => isItemCorruptable(i.item)), randomNumberRange(2, 5), 1),
            ),
            () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemChoiceRegisterItem(), false, true),
        ]
    },

    voice: {
        ref: "voice", mapSection: "backrooms",
        repeatable: true,
        
        weightModifier: 0.1, 
        pullCondition: NO_COND,
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, the environment is having an unusual effect on your mind...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_card("voice"),
        ]
    },

    // ---- CASINO --------------------------------------------------------------------------

    beast: {
        ref: "beast", mapSection: "casino",
        repeatable: false,
        
        weightModifier: 0.3, 
        pullCondition: NO_COND,
        allowBots: false, 

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_sound("win", 0.4, 1.5),
            () => runAction_dialogueMultipleLines([
                "CONGRATULATIONS!",
                "Since you just bumped into me, you're the winner of our 'first person to hit me' giveaway!",
                "Your prize? Nothing short of $50... BUT!",
                "Tell me, " + accessCurrentTurnChar().display.displayName + "... would you walk away now with $50...",
                "... or would you play a game for a chance to win $500!?",
                "That kind of money could change someone's life, you know.",
            ], ALL_DIALOGUE_CHARS["mr_beast"]),
            () => runAction_dialogueClose(),
            () => runAction_choice("Accept Mr. Beast's challenge?", [
                // YES
                "Yes.\n" + 
        
                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "Play a ?SOLO[Solo Minigame], gaining ?MONEY[$500] on a win.",
                
                // NO
                "No.\n" + 
                
                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "+?MONEY[$50]",
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 11, 3), // Check if character said yes.
            // TRUE v
                () => runAction_sound("win", 0.4, 1.5),
                () => runAction_dialogueMultipleLines([
                    "ASTOUNDING!",
                    "That's what we like to hear!",
                    "The stage is yours. Win this game, and the money will be yours as well.",
                ], ALL_DIALOGUE_CHARS["mr_beast"]),
                () => runAction_dialogueClose(),
                () => runAction_minigame([accessCurrentTurnChar()], accessCurrentTurnChar(), "solo", undefined, minigamePoolGenFromHistory("solo")),
                () => runAction_waitSeconds(0.2),
                () => runAction_ifElse_condition((accessMinigameResults()[0].score ?? 0) > 0, 4, 1),
                // TRUE v
                    () => runAction_sound("win", 0.4, 1.5),
                    () => runAction_dialogueMultipleLines([
                        "INCREDIBLE!",
                        "A well deserved victory for sure!",
                        "The money's all yours! Enjoy it.",
                        "Oh, and make sure to promote my content as a thank you.",
                    ], ALL_DIALOGUE_CHARS["mr_beast"]),
                    () => runAction_money(accessCurrentTurnChar(), 500),
                    () => runAction_sound("money", 0.5, 1.5),
                // FALSE v
                    () => runAction_dialogueMultipleLines([
                        "Ohhhhh!",
                        "Such a shame... I really was rooting for you, too!",
                        "Unfortunately, I'm a man of my word.",
                        "Better luck next time!",
                    ], ALL_DIALOGUE_CHARS["mr_beast"]),
            // FALSE v
                () => runAction_dialogueMultipleLines([
                    "Really? You sure?",
                    "That's a lot of money you're missing out on, but I'll respect your choice.",
                    "You can walk home with the $50.",
                    "The $500 will be waiting for another contender, so don't go anywhere yet, viewers!",
                ], ALL_DIALOGUE_CHARS["mr_beast"]),
                () => runAction_money(accessCurrentTurnChar(), 50),
                () => runAction_sound("money", 0.5, 0.9),
            () => runAction_dialogueClose(),
        ]
    },

    gambling_addict: {
        ref: "gambling_addict", mapSection: "casino",
        repeatable: false,
        
        weightModifier: 0.7, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().money >= 20),
        allowBots: true, // although true, most bots dont have the money to trigger it anyway

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueMultipleLines([
                "Okay dude, watch where you're going man...",
                "Can't you see I'm...",
                "Scheiße- I mean, drats! I'm out of money again.",
                "Okay, how about this, buddy? You lend me a twenty and I'll go make it back for us both.",
                "Cuz' you owe me for bumping into me, yeah?",
                "I'll give you back double... no, triple!",
            ], ALL_DIALOGUE_CHARS["ohnepixel_disguised"]),
            () => runAction_dialogueClose(),
            () => runAction_choice("Give the Unfamiliar(?) Gambler ?MONEY[$20]?", [
                // YES
                "Yes.\n" + 
        
                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "-?MONEY[$20].\n" +
                "?CHANCE[20% Chance] to gain ?MONEY[$60].",
                
                // NO
                "No."
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 14, 5), // Check if character said yes.
            // TRUE v
                () => runAction_money(accessCurrentTurnChar(), -20),
                () => runAction_sound("money", 1, 0.7),
                () => runAction_dialogueLine("That's ma drill- I mean, thanks dude.", ALL_DIALOGUE_CHARS["ohnepixel_disguised"]),
                () => runAction_dialogueLine("I'll hit gold for sure.", ALL_DIALOGUE_CHARS["ohnepixel_disguised"]),
                () => runAction_dialogueLine("You watch him sprint off with the money...", "narration"),
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.2, 6, 2),
                // TRUE v
                    () => runAction_dialogueLine("To your surprise, he manages to win it all back and more.", "narration"),
                    () => runAction_dialogueLine("BOOM!!!!!!!!!", ALL_DIALOGUE_CHARS["ohnepixel_disguised"]),
                    () => runAction_dialogueLine("Told ya' I could do it. Here's your cut."),
                    () => runAction_dialogueLine("He leaves you $60 and scurries off.", "narration"),
                    () => runAction_money(accessCurrentTurnChar(), 60),
                    () => runAction_sound("money", 1, 1.2),
                // FALSE v
                    () => runAction_dialogueLine("As you expected, he loses the $20 within a few minutes.", "narration"),
                    () => runAction_dialogueLine("Before you can take any further action, you see him sprint off in a panic, quickly disappearing into the crowd...", "narration"),
            // FALSE v
                () => runAction_dialogueLine("Okay dude.", ALL_DIALOGUE_CHARS["ohnepixel_disguised"]),
                () => runAction_dialogueLine("You just don't trust me to win it all back, huh?"),
                () => runAction_dialogueLine("It's like you don't even know who I am."),
                () => runAction_dialogueLine("It's your loss. I'm going to find someone else who isn't as selfish and we're BOTH gonna win big."),
                () => runAction_dialogueLine("You watch him scurry off in anger.", "narration"),
            () => runAction_dialogueClose(),
            // Note: I hadn't implemented runAction_dialogueMultipleLines here hence why it isn't used as much :p
        ]
    },

    pencil_guy: {
        ref: "pencil_guy", mapSection: "casino",
        repeatable: false,
        
        weightModifier: 0.3, 
        pullCondition: () => preconditionEval(getDeckSize() < 100),
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_dialogueMultipleLines([
                "What's up, man?",
                "You looking for something special?",
            ], ALL_DIALOGUE_CHARS["pencil_guy"]),
            () => runAction_dialogueLine("...why are you looking at me like that?", accessCurrentTurnChar().display),
            () => runAction_dialogueMultipleLines([
                "Long story... you wouldn't believe what happened in class earlier...",
                "But that's for another time. I've been working on some stuff behind the scenes...",
                "It's big, dude... maybe the next big thing. And you look like you'd be interested.",
                "Get this: so the playing card deck has hearts, diamonds, spades, and clubs, right?",
                "But it's missing something. Something to tie it all together, like the cherry on a cake.",
                "Me. My own suit. It's the perfect addition. See for yourself...",
            ], ALL_DIALOGUE_CHARS["pencil_guy"]),
            () => runAction_dialogueClose(),
            () => runAction_loadReg_playingCardList(Array.from({ length: 5 }, () => generateNewPlayingCard(0.5, 1, "pencils"))),
            () => runAction_choicePlayingCard("Take a look at these.", accessPlayingCardListReg()),
            () => runAction_choice("Add the 5 cards to the ?DECK[Custom Playing Card Deck]?", [
                // YES
                "Yes.\n" + 
        
                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "5 new cards added to the ?DECK[Custom Playing Card Deck] for everyone.",
                
                // NO
                "No."
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 4, 1), // Check if character said yes.
            // TRUE v
                () => runAction_sound("mult", 0.7, 1.1),
                () => runAction_dialogueMultipleLines([
                    "You have a keen eye. They're on the house.",
                    "I'm sure you agree that one day these cards will change the world.",
                ], ALL_DIALOGUE_CHARS["pencil_guy"]),
                () => runAction_loopGen_playingCardList(accessPlayingCardListReg(), 1),
                // LOOP v
                    () => runAction_playingCardAdd(accessCurrentLoopPlayingCard()),
            // FALSE v
                () => runAction_dialogueMultipleLines([
                    "I guess I was mistaken... it's fine, not everyone is smart enough to get it.",
                    "Good talk.",
                ], ALL_DIALOGUE_CHARS["pencil_guy"]),
            () => runAction_dialogueLine("You watch him walk off with the exact same look on his face.", "narration"),
            () => runAction_dialogueClose(),
        ]
    },

    // ---- DESERT --------------------------------------------------------------------------

    desert_stupidity: {
        ref: "desert_stupidity", mapSection: "desert",
        repeatable: true,
        
        weightModifier: 0.1, 
        pullCondition: () => preconditionEval(!charHasEffect(accessCurrentTurnChar(), "stupidity")),
        allowBots: false, // no change

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, the heat is affecting your ability to think straight...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_effect(accessCurrentTurnChar(), "stupidity", {}, {}, 5),
        ]
    },

    oasis: {
        ref: "oasis", mapSection: "desert",
        repeatable: false,
        
        weightModifier: 0.3, 
        pullCondition: () => preconditionEval(accessCurrentTurnChar().onTile.pos.x > 1500), // At least 12ish tiles in
        allowBots: false, // no change

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you spot a beautiful oasis behind you!", "narration"),
            () => runAction_dialogueLine("It looks incredible... you have to go check it out this instant.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_choice("?OHEAL[Run to the beautiful oasis?]", [
                // YES
                "Yes.",
                
                // NO?
                "Yes."
            ]),
            // Answer doesn't matter
            () => runAction_loadReg_movementsRemainingUpdate(randomWholeNumberRange(-30, -20), true, true),
            () => runAction_dialogueLine("As you kept running, the oasis seemed to just fade out of existance...", "narration"),
            () => runAction_dialogueLine("Perhaps... you were hallucinating?", "narration"),
            () => runAction_dialogueClose(),
        ]
    },

    sand: {
        ref: "sand", mapSection: "desert",
        repeatable: true,
        
        weightModifier: 0.1, 
        pullCondition: () => preconditionEval(charCanGetItems(accessCurrentTurnChar())),
        allowBots: false, // no change

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, some sand blows into your face.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_loopGen_number(charRemainingItemSlots(accessCurrentTurnChar()), 2),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC("sand"),
                () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
        ]
    },

    // ---- GLASS --------------------------------------------------------------------------

    gihun: {
        ref: "gihun", mapSection: "glass",
        repeatable: false,
        
        weightModifier: 1.5, // Condition is rare to set-up
        pullCondition: () => preconditionEval(
            accessCurrentTurnChar().onTile.type.ref.startsWith("glassBridge") &&
            botSpawnConditions(accessCurrentTurnChar())
        ),
        allowBots: false,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),

            // Spawn and set up bot
            () => runAction_bot("gihun", accessCurrentTurnChar().onTile),
            () => runAction_loadReg_newDice("d6", ["eternal"]),
            () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
            () => runAction_loadReg_newDice("d6", ["eternal"]),
            () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
            () => runAction_effect(accessBotCharReg(), "bot_perishable", {}, {strRegs: {damageMessage: "$name was ?DEEPRED[finally eliminated]."}}, 10, false, true),
            // ^ gives them 10 turns but realistically they'll die on turn 1.

            // Dialogue
            () => runAction_dialogueMultipleLines([
                "Wait!",
                "Don't move.",
                "Let me go first, I'll get us both across.",
                "Don't worry... I've played these games before."
            ], ALL_BOT_CHARS["gihun"].display),
            () => runAction_dialogueLine("You put your trust into him, standing still for this Turn.", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_effect(accessCurrentTurnChar(), "t_immobile", {
                name: "Waiting",
                quip: "Let Gi-hun cook.",
                imgOverride: "octagon",
                uncurable: true,
            }, {}, 1),
        ]
    },

    glass_nerves_stupidity: {
        ref: "glass_nerves_stupidity", mapSection: "glass",
        repeatable: true, 
        
        weightModifier: 0.3, 
        pullCondition: () => preconditionEval(!charHasEffect(accessCurrentTurnChar(), "stupidity")),
        allowBots: false, // no change

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, the stress of the Glass Bridge is getting to you...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_effect(accessCurrentTurnChar(), "stupidity", {}, {}, 2),
        ]
    },

    glass_nerves_wobbly: {
        ref: "glass_nerves_wobbly", mapSection: "glass",
        repeatable: true,
        
        weightModifier: 0.3, 
        pullCondition: () => preconditionEval(!charHasEffect(accessCurrentTurnChar(), "wobbly")),
        allowBots: true,

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, the stress of the Glass Bridge is getting to you...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_effect(accessCurrentTurnChar(), "wobbly", {}, {}, 2),
        ]
    },

    // give special item that breaks glass when thrown

    // ---- TWILIGHT --------------------------------------------------------------------------

    twilight_flower: {
        ref: "twilight_flower", mapSection: "twilight",
        repeatable: true,
        
        weightModifier: 0.2, 
        pullCondition: NO_COND,
        allowBots: false, // Bots shouldnt be blinded

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you notice a strange, vibrant flower on the ground...", "narration"),
            () => runAction_dialogueLine("Just its scent alone is making you feel... weird...", "narration"),
            () => runAction_dialogueClose(),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.65, 1, 1),
            // TRUE v
                () => runAction_effectFromWeightedPoolItem_ACYCLIC(
                    accessCurrentTurnChar(),
                    randomSingleElementFromWeightedList(effectPool_negative),
                    randomWholeNumberRange(2, 6),
                ),
            // FALSE v
                () => runAction_effectFromWeightedPoolItem_ACYCLIC(
                    accessCurrentTurnChar(),
                    randomSingleElementFromWeightedList(effectPool_positive),
                    randomWholeNumberRange(2, 6),
                ),
        ]
    },

    warden: {
        ref: "warden", mapSection: "twilight",
        repeatable: false,
        
        weightModifier: 0.05, 
        pullCondition: NO_COND,
        allowBots: false, // Bots shouldnt be blinded

        actionsOnPull: [
            () => runAction_dialogueLine("As you're walking, you bump into someone...", "narration"),
            () => runAction_music("suspense", 5),
            () => runAction_dialogueLine("rrrrrrrrrrgghh...", ALL_DIALOGUE_CHARS["warden"]),
            () => runAction_sound("warden_shot", 0.2, 0.5),
            () => runAction_effect(accessCurrentTurnChar(), "blindness", {}, {}, 2),
            () => runAction_effect(accessCurrentTurnChar(), "b_warden", {}, {}, 2),
            () => runAction_overlay("blindness", "#000000", 1, 1000, 0, 0, true),
            () => runAction_dialogueLine("Your vision suddenly goes dark.", "narration"),
            () => runAction_dialogueLine("You stumble about in the darkness to escape.", "narration"),
            () => runAction_dialogueClose(),
            // Rest of this event is in the effect b_warden
        ]
    },

} satisfies Record<string, TurnStartEvent>

export type EventRef = keyof typeof ALL_EVENTS