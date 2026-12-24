import { accessBotCharReg, accessCharListReg, accessChoiceRegisterIndex, accessCurrentLoopChar, accessCurrentLoopTile, accessCurrentTurnChar, accessDamageDealtReg, accessDiceReg, accessFullCharList, accessGameWinnerId, accessItemReg, accessMinigameResults, accessMovementsRemainingReg, accessNumValueReg, accessPlayingCardChoiceReg, accessPlayingCardDeck, accessPlayingCardListReg, accessRngRangeRegisterVal, accessTileListReg, accessTileNumVals, accessTileReg, accessTurnNum } from "../helpers/action-utils/action-register-access"
import { generateDiceItemFrame } from "../helpers/action-utils/action-utils"
import { computeEffectiveValue_chance } from "../helpers/action-utils/action-value-effects"
import { chList_notThisTurn, chList_players, tlList_dance, tlList_inDimension, tlList_notTile, tlList_unlocked, tlList_withinDist, tlList_xPosGreaterThan, tlList_xPosGreaterThanValue } from "../helpers/action-utils/list-filters"
import { runAction_card, runAction_choice, runAction_overlay, runAction_damage, runAction_editCharItems, runAction_effect, runAction_ifElse_chance, runAction_ifElse_condition, runAction_loadActionsToRunInstantly, runAction_loadReg_movementsRemainingUpdate, runAction_loadReg_newDice, runAction_loadReg_newItem, runAction_loadReg_rollRangeRng, runAction_loopGen_number, runAction_message, runAction_minigame, runAction_money, runAction_sound, runAction_tileRegValueUpdate, runAction_updateSpawn, runAction_waitSeconds, runAction_teleport, runAction_job, runAction_shop, runAction_heal, runAction_loopGen_tileList, runAction_loadReg_tileList, runAction_varianceFactor, runAction_randomItemUse_ACYCLIC, runAction_cleanseEffect, runAction_editCharDice, runAction_tileTypeUpdate, runAction_tileReactivityUpdate, runAction_killPlayer, runAction_deleteTile, runAction_loadReg_numValueReg, runAction_dimension, runAction_loadReg_charList, runAction_loopGen_charList, runAction_bot, runAction_music, runAction_loadReg_playingCardList, runAction_choicePlayingCard, runAction_cleanseCategoryEffects, runAction_updateStoreValue, runAction_awaitStoreValue, runAction_transitionIn, runAction_transitionOut, runAction_overlayRemoval, runAction_discordMessageServer, runAction_effectUpdateRegValue, runAction_maxHealth } from "../helpers/actions"
import { charCanGetItems, charHasEffect, charMaxHP, getDiceTypeStreamlinedWeightedList, getFullDiceName, isItemCorruptable } from "../helpers/char-utils"
import { getStartingSpawnTile, getTileDimension, getTileGlobalXPos, markTileAsModified } from "../helpers/map-utils"
import { minigamePoolGenFromHistory } from "../helpers/minigame-utils"
import { balatroJokerlessScore, computeAllHands, getBestHand, nameOfHand } from "../helpers/play-card-utils"
import { hitChance, randomMultipleElementsFromBalancedList, randomNumberRange, randomSingleItemRefFromWeightedPool, randomWholeNumberRange, randomSingleElementFromBalancedList, randomSingleElementFromWeightedList } from "../helpers/rng"
import { gameWinnerId, playEndingCutsceneForCharacter, turnCharReachedEnding } from "../store/store"
import {MapDimension, type Tile, type TileType} from "../types/types"
import { MAX_CHARACTERS, MS_TWILIGHT_TILE_EMPTY_CHANCE } from "./game-config"
import { ALL_ITEMS, type ItemTypeRef } from "./items"
import { tileUnitsToDist } from "./map-tile-layouts"
import { TRAP_TYPES } from "./traps"
import { getFullItemPoolWithBalancedWeightings, getStreamlinedFullItemPoolWithRarityWeightings, tilePool_danceFloor, tilePool_generalRandom, tilePool_healing, tilePool_money } from "./weighted-pools"

// Definition of all Tile Types available
export const TILE_TYPES = {
    empty: {
        ref: "empty",
        colour: { cols: ['#c0c0c0', '#acacac'], dir: 0},
        info: {
            name: "Blank Tile",
            description: "No default effects."
        },
        baseRegs: {},
        actionsOnLand: [],
    },

    // End Sequence
    booster_end: {
        ref: "booster_end",
        colour: {cols: ['#ff8686', '#ffbe86', '#a1ffa1', '#b4b4fe', '#ffc3ff', '#ffc5c5'], dir: 70},
        info: {
            name: "?RAINBOW[Final] Tile",
            description: "?CREME[Finish the Games.]",
        },
        actionsOnLand: [],
        actionsOnPassing: [
        () => runAction_ifElse_condition(!accessCurrentTurnChar().player, 1, 16),
        // TRUE v
            () => runAction_killPlayer(accessCurrentTurnChar(), accessCurrentTurnChar(), "$name ?DANCE[was somewhere they didn't belong]."),
        // FALSE
            () => runAction_cleanseCategoryEffects(accessCurrentTurnChar(), "negative"), // Just in case
            () => runAction_overlayRemoval(""),
            () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg()), // Halts player
            () => runAction_sound("dimension", 0.5, 2),
            () => runAction_ifElse_condition(accessGameWinnerId() === 0, 1, 10), // Check if player is first
            // TRUE v
                () => runAction_loadActionsToRunInstantly([
                    () => runAction_music("end", 10, true),
                    () => runAction_updateStoreValue(turnCharReachedEnding, true), // Makes char walk off screen
                    () => runAction_transitionIn(3),
                    () => runAction_waitSeconds(2),
                    () => runAction_updateStoreValue(playEndingCutsceneForCharacter, accessCurrentTurnChar()), // Triggers ending cutscene
                    () => runAction_waitSeconds(0.5),
                    () => runAction_transitionOut(1),
                        
                    // Between here is a large gap of content for the end cutscene.
                        
                    () => runAction_awaitStoreValue(turnCharReachedEnding, false), // Waits for cutscene to finish before continuing gameloop
                    () => runAction_music("end", 10),
                    () => runAction_waitSeconds(0.3),
                    () => runAction_message(
                        accessCurrentTurnChar().display.displayName + " ?GOLDEN[has won the] ?CREME[Creme Egg Games]?GOLDEN[!!!]" + "\n\n" +
                        "They will now be ?BLESS[prestiged], sending them back to the beginning of the board with the ?DANCE[Reborn] Status Effect." + "\n\n" +
                        "You can decide as a group now whether to stop here or continue playing for ?METAL[2nd Place]."
                    ),
                    () => runAction_transitionIn(1),
                    () => runAction_sound("dimension", 0.5, 2.2),
                    () => runAction_cleanseEffect(accessCurrentTurnChar(), "dimension_effects_end"),
                    () => runAction_teleport(accessCurrentTurnChar(), 0, false, "teleport", getStartingSpawnTile(), true),
                    () => runAction_effect(accessCurrentTurnChar(), "reborn", {}, {}, -1, false, true),
                    () => runAction_updateStoreValue(gameWinnerId, accessCurrentTurnChar().charId),
                    () => runAction_transitionOut(1),
                    () => runAction_waitSeconds(0.5),
                    () => runAction_updateSpawn(getStartingSpawnTile(), accessCurrentTurnChar(), true),
                    () => runAction_choice("Announce " + accessCurrentTurnChar().display.displayName + "'s victory on Discord?", [
                        // 1
                        "Yes\n",
                        
                        // 2
                        "No.\n",
                    ], true),
                    () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 1, 0), // Check if character chose Yes
                    // TRUE v
                        () => runAction_discordMessageServer(
                            "After " + accessTurnNum() + " Turns, " + 
                            accessCurrentTurnChar().display.displayName + " was the first player to reach the end in the Creme Egg Games!" + "\n\n" +
                            "All players: " + accessFullCharList().filter(c => c.player).map(p => p.display.displayName).join(", ") + "."
                        ),
                ]),
            // FALSE v
                () => runAction_message(
                    accessCurrentTurnChar().display.displayName + " ?METAL[has finished the] ?CREME[Creme Egg Games]?METAL[!]" + "\n\n" +
                    "They will now be ?BLESS[prestiged], sending them back to the beginning of the board with the ?DANCE[Reborn] Status Effect." + "\n\n" +
                    "You can decide as a group now whether to stop here or continue playing."
                ),
                () => runAction_transitionIn(1),
                () => runAction_sound("dimension", 0.5, 2.2),
                () => runAction_cleanseEffect(accessCurrentTurnChar(), "dimension_effects_end"),
                () => runAction_teleport(accessCurrentTurnChar(), 0, false, "teleport", getStartingSpawnTile(), true),
                () => runAction_effect(accessCurrentTurnChar(), "reborn", {}, {}, -1, false, true),
                () => runAction_updateStoreValue(gameWinnerId, accessCurrentTurnChar().charId),
                () => runAction_transitionOut(1),
                () => runAction_waitSeconds(0.5),
                () => runAction_updateSpawn(getStartingSpawnTile(), accessCurrentTurnChar(), true),
        ],
        baseRegs: {},
        imageUrl: 'boost',
    },

    // Actual Tile Types vvv

    acupuncture: {
        ref: "acupuncture",
        colour: { cols: ['#f3d36b', '#98af47'], dir: -45},
        info: {
            name: "?LUCK[Acupuncture] Tile",
            description: "?HEAL[Heal] ?NRANGE[(-1 -> 4)] ?HEAL[Health]. If the rolled number is negative, you take ?DMG[Non-Lethal Damage] instead."
        },
        actionsOnLand: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), -1, 4),
            () => runAction_ifElse_condition(accessRngRangeRegisterVal() < 0, 2, 2), // Check if number is negative
            // TRUE v
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 0 - accessRngRangeRegisterVal(), "$name suffered the consequences of ?DEEPRED[faulty medical practice].", {sfx: "damage_taken", vol: 0.5}, true),
                () => runAction_message("You took ?DMG[" + (0 - accessRngRangeRegisterVal()) + " Damage]."),
            // FALSE v
                () => runAction_sound("heal", 0.8, randomNumberRange(1.2, 1.5)),
                () => runAction_heal(accessCurrentTurnChar(), Math.max(accessRngRangeRegisterVal(), 1)),
        ],
        baseRegs: {},
        imageUrl: 'needle',
    },

    backroomEmpty: {
        ref: "backroomEmpty",
        colour: { cols: ['#797757', '#807e62'], dir: 0},
        info: {
            name: "Office Carpet?",
            description: "?CHANCE[Very small chance] to find some ?CORRUPT[unusual] ?RARE[Items]..."
        },
        baseRegs: {},
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(charCanGetItems(accessCurrentTurnChar()), 4, 0),
            // TRUE 
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.99, 0, 3),
                // FALSE v
                    () => runAction_loadReg_newItem(
                        randomSingleItemRefFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings().filter(i => isItemCorruptable(i.item))), 
                        {}, true
                    ),
                    () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true), // uses custom message
                    () => runAction_message("You found a " + accessItemReg().type.info.name + " lying on the floor. Something's off with it...", undefined, accessItemReg()),
        ],
    },

    balatro: {
        ref: "balatro",
        colour: { cols: ['#d65e5e', '#de77b6', '#a077c6', '#7981ca'], dir: 130},
        info: {
            name: "?REDBLUE[Balatro] Tile",
            description: "Lose ?MONEY[$100]. Draw 10 Playing Cards from the ?DECK[Custom Deck].\n" + 
            "One by one, choose a Card to ?LEGENDARY[Discard] until you only have 5 remaining. " + 
            "Those five cards will be scored as a jokerless ?REDBLUE[Balatro] hand, and you will gain ?MONEY[Money] equal to the score."
        },
        baseRegs: {},
        actionsOnLand: [
            () => runAction_music("balatro_theme", 15),
            () => runAction_sound("money", 0.6, 0.6),
            () => runAction_money(accessCurrentTurnChar(), -100),
            () => runAction_message(
                "You've landed on the ?REDBLUE[Balatro] Tile and lost ?MONEY[$75]." + 
                "\n\nYou will draw 10 Playing Cards from the ?DECK[Custom Deck] and be prompted to ?LEGENDARY[Discard] 5 of them." + 
                "\nThe remaining 5 cards will be scored as a jokerless ?REDBLUE[Balatro] hand, and you will gain ?MONEY[Money] equal to the score."
            ),
            () => runAction_loadReg_playingCardList(randomMultipleElementsFromBalancedList(accessPlayingCardDeck(), 10)),
            () => runAction_loopGen_number(5, 3),
            // LOOP v
                () => runAction_choicePlayingCard("Choose a Card to ?LEGENDARY[Discard].", accessPlayingCardListReg()),
                () => runAction_loadReg_playingCardList(accessPlayingCardListReg().filter(c => c !== accessPlayingCardChoiceReg())),
                () => runAction_waitSeconds(0.1),

            // Score the balatro hand
            () => runAction_loadReg_numValueReg(Math.round(100 * balatroJokerlessScore(accessPlayingCardListReg())) / 100),
            () => runAction_sound("money", 0.7, 1.4),
            () => runAction_money(accessCurrentTurnChar(), accessNumValueReg()),
            () => runAction_message("Your hand was a " + nameOfHand(getBestHand(computeAllHands(accessPlayingCardListReg())) ?? "high_card") + 
                "\n that scored " + accessNumValueReg() + " points!" +
                "\n\nYou gained ?MONEY[$" + accessNumValueReg() + " ($" + (accessNumValueReg() - 100) + " Profit)]."
            ),
            () => runAction_music("balatro_theme", 15, true),
        ],
        imageUrl: "balatro",
    },

    blessingCard: {
        ref: "blessingCard",
        colour: { cols: ['#ebf298', '#fbfbfb', '#ebf298'], dir: 55},
        info: {
            name: "?BLESS[Blessing] Tile",
            description: "Draw a ?BLESS[Blessing Card]."
        },
        actionsOnLand: [
            () => runAction_overlay("blessingcard", "#f9ffa1", 0.4, 0, 0, 2000),
            () => runAction_card("blessing"),
        ],
        baseRegs: {},
        imageUrl: 'single_card',
    },

    bloodShrine: {
        ref: "bloodShrine",
        colour: { cols: ['#874949', '#dd4846', '#4f2e2b', '#3b1717', '#4f302b', '#833123', '#4f3a2b', '#4d3333'], dir: -66},
        info: {
            name: "?BSHRINE[Shrine of Blood] Tile",
            description: "?MOVE[(On Pass)] Provides a repeating offer to take ?DMG[Damage] and in return gain ?MONEY[Money], with the ?DMG[Damage] and ?MONEY[Money] rising after each offering.\n?DEEPRED[Current offer:] ?DMG[$nreg_damage Damage] for ?MONEY[$$nreg_money].",
        },
        actionsOnPassing: [
            () => runAction_ifElse_condition(!accessCurrentTurnChar().player, 0, 10), // Check for bot
            // TRUE v
                // Do nothing
            // FALSE v
                () => runAction_ifElse_condition(accessCurrentTurnChar().currentHealth <= accessTileNumVals().damage, 1, 8), // Check if character can't afford.
                // TRUE v
                    () => runAction_message("You do not have enough ?HEALTH[Health] to offer to the ?BSHRINE[Shrine]."),
                // FALSE v
                    () => runAction_choice("Offer to the ?BSHRINE[Shrine of Blood]?", [
                        // YES
                        "Yes.\n" + 

                        "\n<i>?RESULT[- Results: -]</i>\n" + 
                        "Take ?DMG[" + accessTileNumVals().damage + " Damage].\n" + 
                        "+?MONEY[$" + accessTileNumVals().money + "].\n" +
                        "The ?DMG[Damage] of the next offering will will be 50% higher (rounded up).\n" +
                        "The reward ?MONEY[Money] of the next offering will be 50% higher (rounded up).",

                        // NO
                        "No."
                    ]),
                    () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 6, 0), // Check if character said yes.
                    // TRUE v
                        () => runAction_sound("cshrine", 1, 1),
                        () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessTileNumVals().damage, "$name ?DEEPRED[overestimated their vitality].", undefined, true),
                        () => runAction_money(accessCurrentTurnChar(), accessTileNumVals().money),
                        () => runAction_tileRegValueUpdate(accessTileReg(), {numRegs: {
                            damage: Math.ceil(accessTileNumVals().damage * 1.5),
                            money: Math.ceil(accessTileNumVals().money * 1.5),
                        }}),
                        () => runAction_waitSeconds(0.1),
                        () => runAction_loadActionsToRunInstantly(accessTileReg().type.actionsOnPassing ?? []), // While loop simulation
                    // FALSE - do nothing, just leave tile
        ],
        actionsOnLand: [],
        baseRegs: {numRegs: {damage: 2, money: 15}},
        imageUrl: 'blood_shrine',
    },

    booster: {
        ref: "booster",
        colour: { cols: ['#cef8ff', '#6ddcd3', '#cef8ff', '#6ddcd3', '#cef8ff'], dir: 0},
        info: {
            name: "?MOVE[Booster] Tile",
            description: "?MOVE[(On Pass)] ?MOVE[+3 Movement]. If already moving backwards, ?MOVE[-3 Movement] instead."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound("whoosh", 1.5, 1.2),
            () => runAction_loadReg_movementsRemainingUpdate(accessMovementsRemainingReg() < 0 ? -3 : 3, true)
        ],
        baseRegs: {},
        imageUrl: 'boost',
    },

    booster_large: {
        ref: "booster_large",
        colour: { cols: ['#fdffce', '#dcda6d', '#fdffce', '#dcda6d', '#fdffce'], dir: 0},
        info: {
            name: "?BRIGHT[Big] ?MOVE[Booster] Tile",
            description: "?MOVE[(On Pass)] ?MOVE[+6 Movement]. If already moving backwards, ?MOVE[-6 Movement] instead."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound("whoosh", 1.5, 1.3),
            () => runAction_loadReg_movementsRemainingUpdate(accessMovementsRemainingReg() < 0 ? -6 : 6, true)
        ],
        baseRegs: {},
        imageUrl: 'boost',
    },

    booster_massive: {
        ref: "booster_massive",
        colour: { cols: ['#ffecce', '#dc786d', '#ffefce', '#dc786d', '#ffecce'], dir: 0},
        info: {
            name: "?DEVIL[Giga] ?MOVE[Booster] Tile",
            description: "?MOVE[(On Pass)] ?MOVE[+10 Movement]. If already moving backwards, ?MOVE[-10 Movement] instead."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound("whoosh", 1.5, 1.4),
            () => runAction_loadReg_movementsRemainingUpdate(accessMovementsRemainingReg() < 0 ? -10 : 10, true)
        ],
        baseRegs: {},
        imageUrl: 'boost',
    },

    booster_slow: {
        ref: "booster_slow",
        colour: { cols: ['#77637c', '#552f66', '#77637c', '#552f66', '#77637c'], dir: 0},
        info: {
            name: "?VIOLET[Slowing] Tile",
            description: "?MOVE[(On Pass)] Reduce your remaining ?MOVE[Movement] by ?VIOLET[45%]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound("whoosh", 1.5, 0.5),
            () => runAction_loadReg_movementsRemainingUpdate(Math.round(accessMovementsRemainingReg() * -0.45))
        ],
        baseRegs: {},
        imageUrl: 'slowness',
    },

    casino_floor: {
        ref: "casino_floor",
        colour: { cols: ['#62465c','#624646', '#4a4538'], dir: 0},
        info: {
            name: "Casino Floor Tile",
            description: "?CHANCE[Very small chance] to find some ?MONEY[Money] here and there..."
        },
        baseRegs: {},
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.96, 0, 6),
            // FALSE v
                () => runAction_sound("money", 1, 1.2),
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.1, 2, 2),
                // TRUE v
                    () => runAction_money(accessCurrentTurnChar(), 50),
                    () => runAction_message("You found a ?MONEY[$50 bill] on the floor!"),
                // FALSE v
                    () => runAction_money(accessCurrentTurnChar(), 1),
                    () => runAction_message("You found a ?MONEY[single dollar] on the floor."),
        ],
        imageUrl: "grid",
    },

    cataclysmCard: {
        ref: "cataclysmCard",
        colour: { cols: ['#ddaf2f', '#e64949'], dir: 66},
        info: {
            name: "?FIRE[Cataclysm] Tile",
            description: "Draw a ?FIRE[Cataclysm Card]."
        },
        actionsOnLand: [
            () => runAction_overlay("catacard", "#cc711c", 0.4, 0, 0, 2000),
            () => runAction_card("cataclysm"),
        ],
        baseRegs: {},
        imageUrl: 'single_card',
    },

    cataclysmCard_many: {
        ref: "cataclysmCard_many",
        colour: { cols: ['#b16b2e', '#ff733f', '#ddaf2f', '#e64949'], dir: 100},
        info: {
            name: "?FIRE[Multi-Cataclysm] Tile",
            description: "Activate ?REDBLUE[Seeing Double] for ?GTURN[3 Global Turns], then draw a ?FIRE[Cataclysm Card].",
            quip: "?REDBLUE[Seeing Double] causes all ?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Card pull events to pull one extra Card of that type."
        },
        actionsOnLand: [
            () => runAction_effect("global", "t_extra_cards", {name: "?REDBLUE[Seeing Double]", colourOverride: "#cf64d9", persistThroughDeath: true}, {}, 3),
            () => runAction_overlay("catacard", "#cc711c", 0.4, 0, 0, 2000),
            () => runAction_card("cataclysm"),
        ],
        baseRegs: {},
        imageUrl: 'mystery_card',
    },

    chanceShrine: {
        ref: "chanceShrine",
        colour: { cols: ['#4f3a2b', '#3b2617', '#4f3a2b', '#3b2617', '#4f3a2b', '#96801b', '#4f3a2b', '#4d3d33'], dir: 77},
        info: {
            name: "?CSHRINE[Shrine of Chance] Tile",
            description: "?MOVE[(On Pass)] Provides a repeating ?CHANCE[55% Chance] to get cheap, random Items, with the cost rising after each offering.\n?CSHRINE[Current Price:] ?MONEY[$$nreg_price]."
        },
        actionsOnPassing: [
            () => runAction_ifElse_condition(
                accessCurrentTurnChar().money < accessTileNumVals().price ||  // Check if character can't afford.
                !charCanGetItems(accessCurrentTurnChar()), // Check if character can pick up Items
            1, 25), 
            // TRUE v
                () => runAction_message(
                    charCanGetItems(accessCurrentTurnChar())
                    ? "You do not have enough ?MONEY[Money] to offer to the ?CSHRINE[Shrine]."
                    : "Your Inventory is full."
                ),
            // FALSE v
                () => runAction_choice("Offer to the ?CSHRINE[Shrine of Chance]?", [
                    // YES
                    "Yes.\n" + 

                    "\n<i>?RESULT[- Results: -]</i>\n" + 
                    "?CHANCE[55% Chance] to gain a random Item.\n" + 
                    "-?MONEY[$" + accessTileNumVals().price + "].\n" +
                    "The ?MONEY[Price] of the next offering will be 50% higher (rounded up).",

                    // NO
                    "No."
                ]),
                () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 23, 0), // Check if character said yes.
                // TRUE v
                    () => runAction_money(accessCurrentTurnChar(), 0 - accessTileNumVals().price),
                    () => runAction_ifElse_condition(accessCurrentTurnChar().items.filter(i => i.type.ref == "chance_doll").length == 1, 11, 7), // Check if character has chance doll.
                    // TRUE v
                        () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.55, 4, 2), // Check chance hits.
                        // TRUE v
                            () => runAction_sound("cshrine", 1, 1.05),
                            () => runAction_loadReg_newItem(randomSingleItemRefFromWeightedPool( // Only rare or higher
                                getStreamlinedFullItemPoolWithRarityWeightings().filter(i => ["rare", "epic", "legendary"].includes(ALL_ITEMS[i.item as ItemTypeRef].rarity))
                            )),
                            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
                            () => runAction_message("?HEAL[You offer to the shrine and are greatly rewarded!]", undefined, accessItemReg()),
                        // FALSE v
                            () => runAction_sound("cshrine", 1, 0.9),
                            () => runAction_message("You offer to the shrine, but gain nothing."),
                        () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.15, 3, 0), // Check if the chance doll should be destroyed
                        // TRUE v
                            () => runAction_sound("plague", 0.2, 0.5),
                            () => runAction_message("Your ?CSHRINE[Chance Doll] withered away...", undefined, accessCurrentTurnChar().items.filter(i => i.type.ref == "chance_doll")[0]),
                            () => runAction_editCharItems(accessCurrentTurnChar(), accessCurrentTurnChar().items.filter(i => i.type.ref == "chance_doll")[0], true),
                    // FALSE v
                        () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.55, 4, 2), // Check chance hits.
                        // TRUE v
                            () => runAction_sound("cshrine", 1, 1),
                            () => runAction_loadReg_newItem(randomSingleItemRefFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings())),
                            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
                            () => runAction_message("You offer to the shrine and are rewarded!", undefined, accessItemReg()),
                        // FALSE v
                            () => runAction_sound("cshrine", 1, 0.9),
                            () => runAction_message("You offer to the shrine, but gain nothing."),
                    () => runAction_tileRegValueUpdate(accessTileReg(), {numRegs: {price: Math.ceil(accessTileNumVals().price * 1.5)}}),
                    () => runAction_waitSeconds(0.1),
                    () => runAction_loadActionsToRunInstantly(accessTileReg().type.actionsOnPassing ?? []), // While loop simulation
                // FALSE - do nothing, just leave tile
        ],
        actionsOnLand: [],
        baseRegs: {numRegs: {price: 5}},
        imageUrl: 'chance_shrine',
    },

    chaos_small: {
        ref: "chaos_small",
        colour: { cols: ['#5e027a', '#e775fb', '#b144a2', '#5e027a'], dir: 10},
        info: {
            name: "?CHAOS[Chaos] Tile",
            description: "Permanently increase your ?NRANGE[Variance Factor] by 2.\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
            quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)",
        },
        actionsOnLand: [
            () => runAction_varianceFactor(accessCurrentTurnChar(), 2),
            () => runAction_sound("mult", 0.5, 2),
            () => runAction_message("Your ?NRANGE[Variance Factor] has been increased to " + accessCurrentTurnChar().varianceFactor + "."),
        ],
        baseRegs: {},
        imageUrl: 'chaos',
    },

    chaos_large: {
        ref: "chaos_large",
        colour: { cols: ['#64197b', '#e775fb', '#f54dde', '#aa67b6', '#4b185a'], dir: -77},
        info: {
            name: "?CHAOS[Extreme Chaos] Tile",
            description: "Permanently increase your ?NRANGE[Variance Factor] by 6.\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
            quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)",
        },
        actionsOnLand: [
            () => runAction_varianceFactor(accessCurrentTurnChar(), 6),
            () => runAction_sound("mult", 0.5, 2),
            () => runAction_message("Your ?NRANGE[Variance Factor] has been increased to " + accessCurrentTurnChar().varianceFactor + "."),
        ],
        baseRegs: {},
        imageUrl: 'chaos_large',
    },

    charredEmpty: {
        ref: "charredEmpty",
        colour: { cols: ['#4d3d33', '#7a3a1e', '#4d3d33', '#4d3d33', '#4f3a2b', '#4d3d33', '#4f3a2b', '#7a3a1e', '#7a3a1e', '#4d3d33', '#4d3d33'], dir: -66},
        info: {
            name: "Charred Surface Tile",
            description: "?SUPERHELL[Doesn't burn enough.]"
        },
        actionsOnLand: [],
        baseRegs: {},
    },

    compulsionShrine: {
        ref: "compulsionShrine",
        colour: { cols: ['#6c2727', '#2b221e', '#65513e', '#2b221e', '#3d2727', '#34241c', '#3d3430', '#643c3b', '#785453', '#453636'], dir: 4},
        info: {
            name: "?COMPULS[Shrine of Compulsion] Tile",
            description: "?MOVE[(On Pass)] Provides an offer to gain the ?COMPULS[Accursed Compulsion] Effect which lasts until your next ?DEEPRED[death].\n" + 
            "This Effect forces you to pull a ?DEEPRED[Curse Card] at the ?TURN[end of your Turn], but gives you scaling ?MOVEMULT[+]?CHANGE[{0.15}] " + 
            "?MOVEMULT[Movement Multiplier] that ?CHANGE[increases by {0.15}] at the ?TURN[end of each Turn].",
        },
        actionsOnPassing: [
        () => runAction_ifElse_condition(charHasEffect(accessCurrentTurnChar(), "compulsion"), 0, 7), // Check if character has effect already
        // TRUE v
            // Do nothing - char already has the effect
        // FALSE v
            () => runAction_choice("Offer to the ?COMPULS[Shrine of Compulsion]?", [
                // YES
                "Yes.\n" + 

                "\n<i>?RESULT[- Results: -]</i>\n" + 
                "Gain ?COMPULS[Accursed Compulsion] Effect until next ?DEEPRED[death]:\n" + 
                "- Pull a ?DEEPRED[Curse Card] at the ?TURN[end of your Turn].\n" + 
                "- ?MOVEMULT[+]?CHANGE[{0.15}] ?MOVEMULT[Movement Multiplier] that ?CHANGE[increases by {0.15}] at the ?TURN[end of each Turn].",

                // NO
                "No."
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 5, 0), // Check if character said yes.
            // TRUE v
                () => runAction_overlay("compulsion", "#ff5050", 0.4, 10, 200, 300),
                () => runAction_sound("cshrine", 1, 0.7),
                () => runAction_sound("timeshift", 0.4, 0.7),
                () => runAction_effect(accessCurrentTurnChar(), "compulsion", {}, {}, -1),
                () => runAction_waitSeconds(0.1),
            // FALSE - do nothing, just leave tile
        ],
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'compulsion_shrine',
    },

    curseCard: {
        ref: "curseCard",
        colour: { cols: ['#cf5151', '#852525'], dir: 120},
        info: {
            name: "?DEEPRED[Curse] Tile",
            description: "Draw a ?DEEPRED[Curse Card]."
        },
        actionsOnLand: [
            () => runAction_overlay("cursecard", "#f30808", 0.4, 0, 0, 2000),
            () => runAction_card("curse"),
        ],
        baseRegs: {},
        imageUrl: 'single_card',
    },

    curseCard_many: {
        ref: "curseCard_many",
        colour: { cols: ['#c72020', '#900d0d', '#cf5151', '#852525'], dir: 110},
        info: {
            name: "?DEEPRED[Multi-Curse] Tile",
            description: "Activate ?REDBLUE[Seeing Double] for ?GTURN[3 Global Turns], then draw a ?DEEPRED[Curse Card].",
            quip: "?REDBLUE[Seeing Double] causes all ?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Card pull events to pull one extra Card of that type."
        },
        actionsOnLand: [
            () => runAction_effect("global", "t_extra_cards", {name: "?REDBLUE[Seeing Double]", colourOverride: "#cf64d9", persistThroughDeath: true}, {}, 3),
            () => runAction_overlay("cursecard", "#f30808", 0.4, 0, 0, 2000),
            () => runAction_card("curse"),
        ],
        baseRegs: {},
        imageUrl: 'mystery_card',
    },

    damage_small: {
        ref: "damage_small",
        colour: { cols: ['#983333', '#f03535', '#dc6d6d'], dir: 13},
        info: {
            name: "?DMG[Damage] Tile",
            description: "Take ?DMG[3 Damage]."
        },
        actionsOnLand: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 3, "$name stepped on something ?DEEPRED[sharp].")
        ],
        baseRegs: {},
        imageUrl: 'sword',
    },

    damage_large: {
        ref: "damage_large",
        colour: { cols: ['#6a2424', '#f03535', '#ad6a6a'], dir: 26},
        info: {
            name: "?DMG[Heavy Damage] Tile",
            description: "Take ?DMG[7 Damage]."
        },
        actionsOnLand: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 7, "$name stepped on something ?DEEPRED[very sharp].")
        ],
        baseRegs: {},
        imageUrl: 'sword_many',
    },

    dance_black: {
        ref: "dance_black",
        colour: { cols: ['#222222'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?GRAY[Black])",
            description: "Become Blind until the ?TURN[end of your next Turn].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_effect(accessCurrentTurnChar(), "blindness", {}, {}, 2, false),
            () => runAction_overlay("blindness", "#000000", 1, 250, 0, 0, true),
        ], 
        baseRegs: {},
    },

    dance_blue: {
        ref: "dance_blue",
        colour: { cols: ['#7479ff'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?RARE[Blue])",
            description: "Gain a random ?RARE[Rare] Item.\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_sound("pack_open", 0.6, 1.5),
            () => runAction_loadReg_newItem(randomSingleItemRefFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings(false, false, ["common", "uncommon", "epic", "legendary"]))),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg()),
        ], 
        baseRegs: {},
    },

    dance_crimson: {
        ref: "dance_crimson",
        colour: { cols: ['#824343'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?DEEPRED[Crimson])",
            description: "Draw 2 ?DEEPRED[Curse Cards].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_overlay("cursecard", "#f30808", 0.4, 0, 0, 2000),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.3),
            () => runAction_overlay("cursecard", "#f30808", 0.4, 0, 0, 2000),
            () => runAction_card("curse"),
        ], 
        baseRegs: {},
    },

    dance_cyan: {
        ref: "dance_cyan",
        colour: { cols: ['#74ffdc'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?MOVE[Cyan])",
            description: "Gain ?MOVE[+3 Turn Movement] for your ?TURN[next turn].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_sound("whoosh", 0.4, 1.5),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_increase_flat", 
                {name: "Groovy", colourOverride: '#74ffdc'},
                {numRegs: {increase: 3}},
                1,
            ),
        ], 
        baseRegs: {},
    },

    dance_floorRandom: {
        ref: "dance_floorRandom",
        colour: { cols: ['#999999'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile",
            description: "Reroll to random ?DANCE[Dance Floor] Tile.",
        },
        actionsOnLand: [], 
        baseRegs: {},
    },

    dance_green: {
        ref: "dance_green",
        colour: { cols: ['#7aff74'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?HEAL[Green])",
            description: "?HEAL[Heal 4 Health].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_sound("heal", 0.6, randomNumberRange(1.2, 1.5)),
            () => runAction_heal(accessCurrentTurnChar(), 4),
        ], 
        baseRegs: {},
    },

    dance_orange: {
        ref: "dance_orange",
        colour: { cols: ['#f6c090'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?ORANGE[Orange])",
            description: "Draw a ?FIRE[Cataclysm Card].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_overlay("catacard", "#cc711c", 0.4, 0, 0, 2000),
            () => runAction_card("cataclysm"),
        ], 
        baseRegs: {},
    },

    dance_pink: {
        ref: "dance_pink",
        colour: { cols: ['#f690ea'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?PINK[Pink])",
            description: "Gain a random ?EPIC[Epic] Item.\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_sound("pack_open", 0.6, 1.5),
            () => runAction_loadReg_newItem(randomSingleItemRefFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings(false, false, ["common", "uncommon", "rare", "legendary"]))),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg()),
        ], 
        baseRegs: {},
    },

    dance_purple: {
        ref: "dance_purple",
        colour: { cols: ['#a762cf'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?NRANGE[Purple])",
            description: "Permanently increase your ?NRANGE[Variance Factor] by 3.\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_varianceFactor(accessCurrentTurnChar(), 3),
            () => runAction_sound("mult", 0.5, 2),
            () => runAction_message("Your ?NRANGE[Variance Factor] has been increased to " + accessCurrentTurnChar().varianceFactor + "."),
        ], 
        baseRegs: {},
    },

    dance_rainbow: {
        ref: "dance_rainbow",
        colour: {cols: ['#ff8686', '#ffbe86', '#a1ffa1', '#b4b4fe', '#ffc3ff', '#ffc5c5'], dir: -10},
        info: {
            name: "?DANCE[Dance Floor] Tile (?RAINBOW[Reroll])",
            description: "?MOVE[(On Pass)] Reroll all ?DANCE[Dance Floor] Tiles.\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        imageUrl: "grid",
        actionsOnPassing: [
            () => runAction_overlay("dance-reroll", "#ffffff", 0.5, 10, 50, 300),
            () => runAction_sound("whoosh", 0.4, 2.5),
            () => runAction_loopGen_tileList(tlList_dance(true, tlList_inDimension(MapDimension.overworld)), 1),
            // LOOP v
                () => runAction_tileTypeUpdate(accessCurrentLoopTile(), randomSingleElementFromWeightedList(tilePool_danceFloor)),
            () => runAction_tileReactivityUpdate(),
        ], 
        actionsOnLand: [
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
        ],
        baseRegs: {},
    },

    dance_red: {
        ref: "dance_red",
        colour: { cols: ['#ff7474'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?DMG[Red])",
            description: "Take ?DMG[5 Damage].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 5, "$name had a ?DEEPRED[fatal injury] whilst ?DANCE[dancing].")
        ], 
        baseRegs: {},
    },

    dance_sangria: {
        ref: "dance_sangria",
        colour: { cols: ['#87425b'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?COLLAPSE[Sangria])",
            description: "Take ?NRANGE[(1 -> 5)] ?DMG[Damage].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 1, 5, 1),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessRngRangeRegisterVal(), "$name had a ?DEEPRED[fatal injury] whilst ?DANCE[dancing].")
        ], 
        baseRegs: {},
    },

    dance_turquoise: {
        ref: "dance_turquoise",
        colour: { cols: ['#6dffb4'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?CHANGE[Turquoise])",
            description: "?MOVE[Jump] to a random Tile within ?DIST[1.5 ETu]. ?MOVE[Triggers the Tile's effects upon landing].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled]."
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_sound("whoosh", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_loadReg_tileList(tlList_notTile(accessTileReg(), true, tlList_withinDist(accessTileReg(), tileUnitsToDist(1.5)))),
            () => runAction_teleport(accessCurrentTurnChar(), 0, true, "jump", randomSingleElementFromBalancedList(accessTileListReg())),
        ],
        // NOTE: This Tile doesn't apply tile_reroll_dance since it relocates the player.
        // The player will either jump to another dance tile and get the effect there, or jump off the dance floor.
        baseRegs: {},
    },

    dance_verdant: {
        ref: "dance_verdant",
        colour: { cols: ['#4b9447'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?OHEAL[Verdant])",
            description: "?OHEAL[Overheal 5 Health].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_sound("heal", 0.6, randomNumberRange(1.2, 1.5)),
            () => runAction_heal(accessCurrentTurnChar(), 5, true),
        ], 
        baseRegs: {},
    },

    dance_yellow: {
        ref: "dance_yellow",
        colour: { cols: ['#ffec74'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?MONEY[Yellow])",
            description: "Gain ?MONEY[$20].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_sound('money', 0.8, randomNumberRange(1.2, 1.4)), 
            () => runAction_money(accessCurrentTurnChar(), 20),
        ], 
        baseRegs: {},
    },

    dance_white: {
        ref: "dance_white",
        colour: { cols: ['#eeeeee'], dir: 0},
        info: {
            name: "?DANCE[Dance Floor] Tile (?WHITE[White])",
            description: "Equip a random Dice that lasts ?TURN[4 Turns].\n?TURN[(End of Turn)] If you are on the ?DANCE[Dance Floor], all ?DANCE[Dance Floor] Tiles will be ?CHANCE[rerolled].",
        },
        actionsOnLand: [         
            () => runAction_effect(accessCurrentTurnChar(), "tile_reroll_dance", {}, {}, 1, false), // Indicate Dance Floor
            () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList()), "random", 4),
            () => runAction_editCharDice(accessCurrentTurnChar(), accessDiceReg()),
        ], 
        baseRegs: {},
    },

    death: {
        ref: "death",
        colour: { cols: ['#420000', '#301d1d'], dir: 180},
        info: {
            name: "Instant ?DEEPRED[Death] Tile",
            description: "Take ?DMG[999 Damage]."
        },
        actionsOnLand: [
            () => runAction_sound('death_bell'), // Play this even if blocked
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 999, '$name died to ?DEEPRED[unknown causes].', undefined),
            () => runAction_message("You managed to cheat ?DEEPRED[death]. Just be careful now..."), // Only if they live
        ],
        baseRegs: {},
        imageUrl: 'skull',
    },

    desert_minefield: {
        ref: "desert_minefield",
        colour: { cols: ['#87640b', '#957950', '#544631', '#796d2a'], dir: -11},
        info: {
            name: "Minefield Tile",
            description: "At the start of the game, this Tile had a ?CHANCE[30% Chance] to have a ?TRAP[Landmine Trap] spawned on it.\nThe Landmine ?TRAP[Trap] deals ?DMG[50 Damage] when walked over (single-use)."
        },
        baseRegs: {},
        actionsOnLand: [],
        // Trap laying handled in tileGenerationActions down below
    },

    dropOfChaos: {
        ref: "dropOfChaos",
        colour: {cols: ['#000000', '#302f2f', '#5d2929', '#652929', '#512430', '#552551', '#5e2458', '#0c0707', '#2a1313'], dir: 22},
        info: {
            name: "?BOTTLE[Drop of Chaos] Tile",
            description: "Cast a ?YOGG[TRUE random], non-?UNIQUE[Unique], ?CORRUPT[Corrupted] Item with ?CHAOS[random targeting]."
        },
        actionsOnLand: [
            // Note: the below structure is to account for the super rare case that this tile is teleported onto
            // during the usage of a Yogg Sarons Puzzle Box, avoiding the cleansing of the effects early.
            () => runAction_ifElse_condition(charHasEffect(accessCurrentTurnChar(), "stupidity_instant_other_choice_hidden") && charHasEffect(accessCurrentTurnChar(), "stupidity_instant_tile_choice_hidden"), 2, 6),
            // TRUE v
                () => runAction_randomItemUse_ACYCLIC(accessCurrentTurnChar(), true, getFullItemPoolWithBalancedWeightings(true, true)),
                () => runAction_waitSeconds(0.5),
            // FALSE v
                () => runAction_effect(accessCurrentTurnChar(), "stupidity_instant_other_choice_hidden", {persistThroughDeath: false}, {}, 1),
                () => runAction_effect(accessCurrentTurnChar(), "stupidity_instant_tile_choice_hidden", {persistThroughDeath: false}, {}, 1),
                () => runAction_randomItemUse_ACYCLIC(accessCurrentTurnChar(), true, getFullItemPoolWithBalancedWeightings(true, true)),
                () => runAction_waitSeconds(0.5),
                () => runAction_cleanseEffect(accessCurrentTurnChar(), "stupidity_instant_other_choice_hidden"),
                () => runAction_cleanseEffect(accessCurrentTurnChar(), "stupidity_instant_tile_choice_hidden"),
        ],
        baseRegs: {},
        imageUrl: 'bottlechaos',
    },

    endFrame_empty: {
        ref: "endFrame_empty",
        colour: { cols: ['#dbdbc8', '#c8cfb3', '#cacab2', '#b2b099'], dir: 40},
        info: {
            name: "?SPAWN[End Portal Frame Tile] (Empty)",
            description: "?MOVE[(On Pass)] Place an eye on this Tile. All 12 Tiles must be filled in order to enable the ?END[End Portal]."
        },
        actionsOnPassing: [
            () => runAction_sound("end_eye", 0.7, randomNumberRange(0.8, 1.2)),
            () => runAction_tileTypeUpdate(accessTileReg(), "endFrame_full"),
            () => runAction_tileReactivityUpdate(),
        ],
        baseRegs: {},
        actionsOnLand: [],
        imageUrl: 'end_frame',
    },

    endFrame_full: {
        ref: "endFrame_full",
        colour: { cols: ['#9cb588', '#b7c38e', '#b5b488', '#78a372'], dir: 42},
        info: {
            name: "?SPAWN[End Portal Frame Tile] (Filled)",
            description: "All 12 Tiles must be filled in order to enable the ?END[End Portal]."
        },
        baseRegs: {},
        actionsOnLand: [], // No actions
        imageUrl: 'end_frame_filled',
    },

    evolution: {
        ref: "evolution",
        colour: { cols: ['#ffcd45', '#fff757', '#eeff6b', '#d1ff91', '#7fff8e', '#6effaf'], dir: 50},
        info: {
            name: "?DEW[Evolution] Tile",
            description: "?MOVE[(On Pass)] Gain ?OHEAL[permanent] ?HEALTH[+1 Max Health] and ?MOVE[+5% Turn Movement]. Each ?DEW[Evolution] Tile can only be used once per person.",
            quip: "Effect stacks with other ?DEW[Evolution] Tiles."
        },
        actionsOnPassing: [
            () => runAction_ifElse_condition(charHasEffect(accessCurrentTurnChar(), "evolution"), 5, 4),
            // TRUE v
                () => runAction_ifElse_condition(
                    accessCurrentTurnChar().statusEffects.some(e => e.type.ref === "evolution" && e.type.regs.strRegs?.allTiles.includes("." + accessTileReg().tileId + ".")),
                    0, 4
                ),
                // TRUE v
                    // Do nothing, this Tile is already collected.
                // FALSE v
                    () => runAction_maxHealth(accessCurrentTurnChar(), 1, true),
                    () => runAction_sound("sparkle", 0.8, 1.5),
                    () => runAction_overlay("evolution", "#a8ca74", 0.5, 10, 200, 500),
                    () => runAction_effectUpdateRegValue( // Update Regs
                        accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0], 
                        {numRegs: {
                            increase: (accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0].type.regs.numRegs?.increase ?? 0.05) + 0.05,
                            health: (accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0].type.regs.numRegs?.health ?? 1) + 1
                        }, strRegs: {
                            allTiles: (accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0].type.regs.strRegs?.allTiles ?? ".") + accessTileReg().tileId + "."
                        }}
                    ),
            // FALSE v
                // Give effect and health
                () => runAction_maxHealth(accessCurrentTurnChar(), 1, true),
                () => runAction_sound("sparkle", 0.8, 1.5),
                () => runAction_overlay("evolution", "#a8ca74", 0.5, 10, 200, 500),
                () => runAction_effect(accessCurrentTurnChar(), "evolution", {}, {strRegs: {allTiles: "." + accessTileReg().tileId + "."}}, -1)
        ], 
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'plant',
    },

    glassBridge: {
        ref: "glassBridge",
        colour: {cols: ['#b2f5f4', '#fffad8', '#b8ffed', '#b8f7ff'], dir: 80},
        info: {
            name: "?GLASS[Glass Bridge] Tile",
            description: "Either this Tile or the other Tile on this axis could be ?GLASS[brittle], ?DEEPRED[breaking] if stepped on or ?TRAP[Trapped]." + 
            "\n?MOVE[(On Pass)] If this Tile ?DEEPRED[breaks], you will ?DMG[fall and instantly die]. The Tile will also be deleted.",
        },
        actionsOnLand: [], // Same as glassBridge_brittle but with no actions
        baseRegs: {},
    },

    glassBridge_brittle: {
        ref: "glassBridge_brittle",
        colour: {cols: ['#b2f5f4', '#fffad8', '#b8ffed', '#b8f7ff'], dir: 80},
        info: {
            name: "?GLASS[Glass Bridge] Tile",
            description: "Either this Tile or the other Tile on this axis could be ?GLASS[brittle], ?DEEPRED[breaking] if stepped on or ?TRAP[Trapped]." + 
            "\n?MOVE[(On Pass)] If this Tile ?DEEPRED[breaks], you will ?DMG[fall and instantly die]. The Tile will also be deleted.",
        },
        actionsOnLand: [], 
        actionsOnPassing: [
            () => runAction_sound("glasstile", 1, randomNumberRange(0.8, 1.2)),
            () => runAction_overlay("glasstilebreak", "#000000", 1, 1000, 0, 0, true),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("whoosh", 1, 0.7),
            () => runAction_waitSeconds(1),
            () => runAction_deleteTile(accessTileReg()),
            () => runAction_killPlayer(accessCurrentTurnChar(), accessCurrentTurnChar(), randomSingleElementFromBalancedList([
                "$name ?DEEPRED[fell] through the ?GLASS[Glass Bridge].",
                "$name made the ?DEEPRED[wrong choice] on the ?GLASS[Glass Bridge].",
                "$name ?DEEPRED[misstepped] on the ?GLASS[Glass Bridge].",
                "$name suffered a ?DEEPRED[terrible fall] from the ?GLASS[Glass Bridge].",
                "$name ?DEEPRED[tried skydiving] from the ?GLASS[Glass Bridge].",
            ])),
        ],
        baseRegs: {},
    },

    halcyon_seed: {
        ref: "halcyon_seed",
        colour: {cols: ['#4f4836', '#90895a', '#494331'], dir: 35},
        info: {
            name: "?GOLDEN[Halcyon Seed] Tile",
            description: "?RAINBOW[Reroll] every Tile within a ?DIST[4 ETu] radius to a ?MONEY[Money-based] Tile."
        },
        actionsOnLand: [
            () => runAction_sound("shrine", 0.6, 1.6),
            () => runAction_sound("bathbomb", 0.7, 1.3),
            () => runAction_overlay("halcyon_seed", "#dbdd3c", 0.8, 10, 10, 2000),
            () => runAction_loopGen_tileList(tlList_unlocked(true, tlList_withinDist(accessTileReg(), tileUnitsToDist(4))), 1),
            // LOOP v
                () => runAction_tileTypeUpdate(accessCurrentLoopTile(), randomSingleElementFromWeightedList(tilePool_money)),
            () => runAction_tileReactivityUpdate(),
            () => runAction_waitSeconds(0.5),
        ],
        baseRegs: {},
        imageUrl: 'halcyonseed',
    },

    halt: {
        ref: "halt",
        colour: { cols: ['#5a1616'], dir: 0},
        info: {
            name: "?LEGENDARY[Halting] Tile",
            description: "?MOVE[(On Pass)] Sets your remaining ?MOVE[Movement] to ?LEGENDARY[0]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessMovementsRemainingReg() !== 0, 3, 0),
            // TRUE v
                () => runAction_sound("damage_taken", 0.4, 0.3),
                () => runAction_sound("whoosh", 0.4, 0.3),
                () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg())
        ],
        baseRegs: {},
        imageUrl: 'red_x',
    },

    halt_end: {
        ref: "halt",
        colour: {cols: ['#ba8ec3', '#bc8dc9', '#a976c5'], dir: 90},
        info: {
            name: "?END[Pause.]",
            description: "?MOVE[(On Pass)] Offers the option to ?HEAL[Heal HP] equal to your remaining ?MOVE[Movement] and then set it to ?LEGENDARY[0].",
            quip: "A break between ?END[Trials]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessMovementsRemainingReg() !== 0, 4, 0),
            // TRUE v
                () => runAction_choice("?END[You've reached a Pause.]", [
                    // YES
                    "Wait.\n" + 
            
                    "\n<i>?RESULT[- Results: -]</i>\n" + 
                    "?HEAL[Heal " + accessMovementsRemainingReg() + " HP].\n" +
                    "Set your remaining ?MOVE[Movement] to ?LEGENDARY[0].",
                    
                    // NO
                    "Proceed."
                ]),
                () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 3, 0), // Check if character said yes.
                // TRUE v
                    () => runAction_sound("whoosh", 0.4, 0.3),
                    () => runAction_heal(accessCurrentTurnChar(), accessMovementsRemainingReg()),
                    () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg())
        ],
        baseRegs: {},
        imageUrl: 'black_x',
    },

    heal_small: {
        ref: "heal_small",
        colour: { cols: ['#65c360', '#47c349'], dir: 88},
        info: {
            name: "?HEAL[Healing] Tile",
            description: "?HEAL[Heal 5 Health].",
        },
        actionsOnLand: [         
            () => runAction_sound("heal", 0.6, randomNumberRange(1.2, 1.5)),
            () => runAction_heal(accessCurrentTurnChar(), 5),
        ], 
        baseRegs: {},
        imageUrl: 'heal_small',
    },

    heal_large: {
        ref: "heal_large",
        colour: { cols: ['#01fd05', '#9fdc9c', '#00ff04'], dir: -88},
        info: {
            name: "?OHEAL[Big Healing] Tile",
            description: "?HEAL[Heal 8 Health], then ?OHEAL[Overheal 4 Health].",
        },
        actionsOnLand: [         
            () => runAction_sound("heal", 0.6, randomNumberRange(1.2, 1.5)),
            () => runAction_heal(accessCurrentTurnChar(), 8),
            () => runAction_heal(accessCurrentTurnChar(), 4, true),
        ], 
        baseRegs: {},
        imageUrl: 'heal_large',
    },

    hydrate_small: {
        ref: "hydrate_small",
        colour: { cols: ['#afdae9', '#7aebd6', '#89e98b'], dir: 95},
        info: {
            name: "?HEAL[Hydration] Tile",
            description: "?MOVE[(On Pass)] ?HEAL[Heal 2 Health].",
        },
        actionsOnLand: [],
        actionsOnPassing: [         
            () => runAction_sound("heal", 0.4, randomNumberRange(1.2, 1.5)),
            () => runAction_heal(accessCurrentTurnChar(), 2),
        ], 
        baseRegs: {},
        imageUrl: 'bubbles',
    },

    hydrate_large: {
        ref: "hydrate_large",
        colour: { cols: ['#6ac66b', '#cbe0e8', '#1ef8d0', '#16e519'], dir: 115},
        info: {
            name: "?HEAL[Big Hydration] Tile",
            description: "?MOVE[(On Pass)] ?HEAL[Heal 60%] of your ?HEALTH[Max Health] (rounded up).",
            quip: "Frutiger Aero Tile."
        },
        actionsOnLand: [],
        actionsOnPassing: [         
            () => runAction_sound("heal", 0.4, randomNumberRange(1.2, 1.5)),
            () => runAction_heal(accessCurrentTurnChar(), Math.ceil(charMaxHP() * 0.6)),
        ], 
        baseRegs: {},
        imageUrl: 'bubbles_large',
    },

    hydrate_massive: {
        ref: "hydrate_massive",
        colour: { cols: ['#d396ee', '#809fd4', '#57e85e'], dir: 58},
        info: {
            name: "?BLESS[Miracle Healing] Tile",
            description: "?MOVE[(On Pass)] ?OHEAL[Overheal 100%] of your ?HEALTH[Max Health].",
        },
        actionsOnLand: [],
        actionsOnPassing: [         
            () => runAction_sound("heal", 0.6, randomNumberRange(1.2, 1.5)),
            () => runAction_heal(accessCurrentTurnChar(), charMaxHP(), true),
        ], 
        baseRegs: {},
        imageUrl: 'bubbles_large',
    },

    investment: {
        ref: "investment",
        colour: { cols: ['#0044ff', '#00ffb7', '#ff4a4a'], dir: 45},
        info: {
            name: "?REDBLUE[Risky Investment] Tile",
            description: "Multiply your ?MONEY[Money] by ?NRANGE[(60 -> 160)]%."
        },
        actionsOnLand: [
            () => runAction_sound('money', 1, randomNumberRange(0.5, 1.5)), 
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 50, 150, 10),
            () => runAction_money(accessCurrentTurnChar(), accessRngRangeRegisterVal() / 100, true),
        ],
        baseRegs: {},
        imageUrl: 'invest',
    },

    item_box: {
        ref: "item_box",
        colour: { cols: ['#c259b7', '#5f91dd', '#5fddab', '#a8dc6d'], dir: 103},
        info: {
            name: "?UNIQUE[Item Box] Tile",
            description: "?MOVE[(On Pass)] Gain a random ?RARE[Item].\nIt has a ?CHANCE[2% Chance] to be ?CORRUPT[Corrupted]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound("pack_open", 0.6, 1.5),
            () => runAction_loadReg_newItem(randomSingleItemRefFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings()), {}, hitChance(computeEffectiveValue_chance(0.02, accessCurrentTurnChar()))),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg()),
        ],
        baseRegs: {},
        imageUrl: 'item_box',
    },

    item_box_corrupt: {
        ref: "item_box_corrupt",
        colour: { cols: ['#000000', '#c259b7', '#000000', '#5f91dd', '#000000', '#5fddab', '#000000', '#a8dc6d', '#000000'], dir: 103},
        info: {
            name: "?CORRUPT[Corrupted] ?UNIQUE[Item Box] Tile",
            description: "?MOVE[(On Pass)] Gain a random ?RARE[Item].\nIt has a ?CHANCE[100% Chance] to be ?CORRUPT[Corrupted]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound("pack_open", 0.5, 0.8),
            () => runAction_loadReg_newItem(
                randomSingleItemRefFromWeightedPool(getStreamlinedFullItemPoolWithRarityWeightings().filter(i => isItemCorruptable(i.item))), 
                {}, true
            ),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg()),
        ],
        baseRegs: {},
        imageUrl: 'item_box_corrupt',
    },

    job: {
        ref: "job",
        colour: { cols: ['#94f454', '#bad544', '#94f454'], dir: 30},
        info: {
            name: "?JOB[Employment] Tile",
            description: "?MOVE[(On Pass)] Roll a new random ?JOB[Job]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 0), // Bots can't get jobs
            // TRUE v
                () => runAction_sound("ding", 0.8, 0.8),
                () => runAction_job(accessCurrentTurnChar()),
        ],
        baseRegs: {},
        imageUrl: 'job',
    },

    jumppad_forward: {
        ref: "jumppad_forward",
        colour: { cols: ['#758990', '#57596c', '#373b4e'], dir: 111},
        info: {
            name: "?CHANGE[Faulty Jump-Pad] Tile ?MOVE[(Forward)]",
            description: "?MOVE[(On Pass)] ?MOVE[Jump forward] to a random Tile that's up to ?DIST[7 ETu] horizontally from this Tile. ?MOVE[Triggers the Tile's effects upon landing]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound("jumppad", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_sound("whoosh", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_loadReg_tileList(
                tlList_xPosGreaterThanValue((getTileGlobalXPos(accessTileReg()) + tileUnitsToDist(7)), false,   // Tiles not too far away
                    tlList_xPosGreaterThan(accessTileReg(), true,                                               // Tiles further than Jump Pad
                        tlList_inDimension(getTileDimension(accessTileReg()))))),                               // Tiles in dimension
            () => runAction_teleport(accessCurrentTurnChar(), 0, true, "jump", randomSingleElementFromBalancedList(accessTileListReg())),
        ],
        baseRegs: {},
        imageUrl: 'jumppad',
    },

    loki: {
        ref: "loki",
        colour: {cols: ['#1a4911', '#30941c', '#41d623', '#36be1b', '#30941c', '#1a4911'], dir: -88},
        info: {
            name: "?LOKI[Immortality Field] Tile",
            description: "Any ?DMG[Damage] taken whilst standing on this Tile is instead converted to ?HEAL[Healing], making you effectively ?LOKI[immortal].",
            quip: "?OHEAL[\"You have my blessing.\"]"
        },
        actionsOnLand: [], // No actions, presence is used in runAction_damage()
        baseRegs: {},
        imageUrl: 'loki',
    },

    lose_money_small: {
        ref: "lose_money_small",
        colour: { cols: ['#4f4b17', '#815817', '#781616'], dir: 2},
        info: {
            name: "?MONEY[Taxation] Tile",
            description: "Lose ?MONEY[$]?NRANGE[(10 -> 20)]."
        },
        actionsOnLand: [
            () => runAction_sound('money', 1, randomNumberRange(0.4, 0.7)), 
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 10, 20, 1),
            () => runAction_money(accessCurrentTurnChar(), 0 - accessRngRangeRegisterVal()),
            () => runAction_message("You lost ?MONEY[$" + accessRngRangeRegisterVal() + "] from the ?MONEY[Taxation] Tile."),
        ],
        baseRegs: {},
        imageUrl: 'dollar_small',
    },

    lose_money_large: {
        ref: "lose_money_large",
        colour: { cols: ['#4f2617', '#815817', '#781616', '#3a0707'], dir: 22},
        info: {
            name: "?MONEY[Heavy Taxation] Tile",
            description: "Lose ?MONEY[$10]*?NRANGE[(2 -> 5)]."
        },
        actionsOnLand: [
            () => runAction_sound('money', 1, randomNumberRange(0.4, 0.7)), 
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 2, 5, 1),
            () => runAction_money(accessCurrentTurnChar(), 10 * (0 - accessRngRangeRegisterVal())),
            () => runAction_message("You lost ?MONEY[$" + (10 * accessRngRangeRegisterVal()) + "] from the ?MONEY[Taxation] Tile."),
        ],
        baseRegs: {},
        imageUrl: 'dollar_large',
    },

    minigame_gamble: {
        ref: "minigame_gamble",
        colour: {cols: ['#cca422', '#ecd43c', '#cc7d22'], dir: -40},
        info: {
            name: "?MONEY[Gambling] ?SOLO[Minigame] Tile",
            description: "Lose ?MONEY[half of your Money] and play a ?SOLO[Solo Minigame].\nIf you win, gain back ?GOLDEN[twice the amount of Money lost]. ?DEEPRED[You can't play if you're in debt]."
        },
        actionsOnLand: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 15, 0),
            // TRUE v
                () => runAction_ifElse_condition(accessCurrentTurnChar().money > 0, 13, 1),
                // TRUE v
                    () => runAction_loadReg_numValueReg(accessCurrentTurnChar().money),
                    () => runAction_money(accessCurrentTurnChar(), accessNumValueReg() / -2),
                    () => runAction_sound("money", 0.5, 0.8),
                    () => runAction_message("You've been charged ?MONEY[half of your money] to play a ?SOLO[Solo Minigame]. You can choose between three options.\n\nIf you win, you will gain back ?MONEY[$" + accessNumValueReg() + "]."),
                    () => runAction_minigame([accessCurrentTurnChar()], accessCurrentTurnChar(), "solo", undefined, minigamePoolGenFromHistory("solo")),
                    () => runAction_waitSeconds(0.2),
                    () => runAction_ifElse_condition((accessMinigameResults()[0].score ?? 0) > 0, 4, 2),
                    // TRUE v
                        () => runAction_sound("win", 0.5, 1.1),
                        () => runAction_message("You won the ?SOLO[Minigame]. You gained ?MONEY[$" + accessNumValueReg() + "]."),
                        () => runAction_money(accessCurrentTurnChar(), accessNumValueReg()),
                        () => runAction_sound("money", 0.5, 1),
                    // FALSE v
                        () => runAction_sound("fail", 0.8, 0.8),
                        () => runAction_message("You lost the ?SOLO[Minigame]. You're not seeing that money again... unless you have a Pogo Stick?"),
                // FALSE
                () => runAction_message("You can't afford to play this Minigame. Broke ass."),
        ], 
        baseRegs: {},
        imageUrl: "minigame"
    },

    minigame_solo: {
        ref: "minigame_solo",
        colour: {cols: ['#22cc2d', '#22ccc4', '#2241cc'], dir: 40},
        info: {
            name: "?SOLO[Solo Minigame] Tile",
            description: "Play a ?SOLO[Solo Minigame].\nIf you win, ?MOVE[jump forward] 8 Tiles and gain ?MONEY[$40].\nIf you lose, take ?DMG[2 Damage] and ?MOVE[jump backward] 6 Tiles.",
            quip: "Triggers the Tile's effects upon landing."
        },
        actionsOnLand: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 13, 0),
            // TRUE v
                () => runAction_message("You are about to play a ?SOLO[Solo Minigame]. You can choose between three options.\n\nIf you win, ?MOVE[jump forward 8 Tiles] and gain ?MONEY[$50].\nIf you lose, take ?DMG[2 Damage] and ?MOVE[jump backward] 8 Tiles."),
                () => runAction_minigame([accessCurrentTurnChar()], accessCurrentTurnChar(), "solo", undefined, minigamePoolGenFromHistory("solo")),
                () => runAction_waitSeconds(0.2),
                () => runAction_ifElse_condition((accessMinigameResults()[0].score ?? 0) > 0, 5, 4),
                // TRUE v
                    () => runAction_sound("win", 0.5, 1.1),
                    () => runAction_message("You won the ?SOLO[Minigame]. You gained ?MONEY[$40] and ?MOVE[jump forward] 8 Tiles."),
                    () => runAction_money(accessCurrentTurnChar(), 40),
                    () => runAction_sound("money", 0.5, 1),
                    () => runAction_teleport(accessCurrentTurnChar(), 8, true, "jump"),
                // FALSE v
                    () => runAction_sound("fail", 0.8, 0.8),
                    () => runAction_message("You lost the ?SOLO[Minigame]. You will take ?DMG[2] and ?MOVE[jump backward] 6 Tiles."),
                    () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 2, "$name played a ?SOLO[Minigame] with ?DEEPRED[their life on the line]."),
                    () => runAction_teleport(accessCurrentTurnChar(), -6, true, "jump"),
        ], 
        baseRegs: {},
        imageUrl: "minigame"
    },

    minus_3: {
        ref: "minus_3",
        colour: { cols: ['#9d7bc0', '#5f2b2b'], dir: 130},
        info: {
            name: "Minus Tile (3)",
            description: "?MOVE[Jump backwards] 3 Tiles. ?MOVE[Triggers the Tile's effects upon landing].",
            quip: "Pushing 30 btw talking bout some 'it kinda looks like cock'."
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.6, 0.9)),
            () => runAction_teleport(accessCurrentTurnChar(), -3, true, "jump"),
        ],
        baseRegs: {},
        imageUrl: 'minus3',
    },

    minus_5: {
        ref: "minus_5",
        colour: { cols: ['#aa83d1', '#703434'], dir: 135},
        info: {
            name: "Minus Tile (5)",
            description: "?MOVE[Jump backwards] 5 Tiles. ?MOVE[Triggers the Tile's effects upon landing].",
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.6, 0.9)),
            () => runAction_teleport(accessCurrentTurnChar(), -5, true, "jump"),
        ],
        baseRegs: {},
        imageUrl: 'minus5',
    },

    minus_7: {
        ref: "minus_7",
        colour: { cols: ['#6d5486', '#722626'], dir: 140},
        info: {
            name: "Minus Tile (7)",
            description: "?MOVE[Jump backwards] 7 Tiles. ?MOVE[Triggers the Tile's effects upon landing].",
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.6, 0.9)),
            () => runAction_teleport(accessCurrentTurnChar(), -3, true, "jump"),
        ],
        baseRegs: {},
        imageUrl: 'minus7',
    },

    money_small: {
        ref: "money_small",
        colour: { cols: ['#988f33', '#f0d435', '#dccb6d'], dir: 40},
        info: {
            name: "?MONEY[Money] Tile",
            description: "Gain ?MONEY[$]?NRANGE[(5 -> 10)]."
        },
        actionsOnLand: [
            () => runAction_sound('money', 1, randomNumberRange(0.8, 1.1)), 
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 5, 10, 1),
            () => runAction_money(accessCurrentTurnChar(), accessRngRangeRegisterVal()),
            () => runAction_message("You gained ?MONEY[$" + accessRngRangeRegisterVal() + "] from the ?MONEY[Money] Tile."),
        ],
        baseRegs: {},
        imageUrl: 'dollar_small',
    },

    money_large: {
        ref: "money_large",
        colour: { cols: ['#988f33', '#f0d435', '#dccb6d', '#f0d435', '#dccb6d'], dir: 20},
        info: {
            name: "?MONEY[Big Money] Tile",
            description: "Gain ?MONEY[$5]*?NRANGE[(3 -> 6)]."
        },
        actionsOnLand: [
            () => runAction_sound('money', 1, randomNumberRange(0.6, 0.9)), 
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 3, 6, 1),
            () => runAction_money(accessCurrentTurnChar(), accessRngRangeRegisterVal() * 5),
            () => runAction_message("You gained ?MONEY[$" + (accessRngRangeRegisterVal() * 5) + "] from the ?MONEY[Big Money] Tile."),
        ],
        baseRegs: {},
        imageUrl: 'dollar_large',
    },

    money_massive: {
        ref: "money_massive",
        colour: { cols: ['#988f33', '#f0d435', '#fff8d2', '#f0d435', '#dccb6d'], dir: 10},
        info: {
            name: "?MONEY[Giga Money] Tile",
            description: "Gain ?MONEY[$25]*?NRANGE[(2 -> 4)]."
        },
        actionsOnLand: [
            () => runAction_sound('money', 1, 1.2), 
            () => runAction_waitSeconds(0.2),
            () => runAction_sound('money', 1, 1.2), 
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 2, 4, 1),
            () => runAction_money(accessCurrentTurnChar(), accessRngRangeRegisterVal() * 25),
            () => runAction_message("You gained ?MONEY[$" + (accessRngRangeRegisterVal() * 25) + "] from the ?MONEY[Giga Money] Tile."),
        ],
        baseRegs: {},
        imageUrl: 'money_massive',
    },

    mysteryCard: {
        ref: "mysteryCard",
        colour: { cols: ['#ff0808', '#ebf298', '#ff4d00'], dir: -10},
        info: {
            name: "?BOTTLE[Mystery] Card Tile",
            description: "?CHANCE[20% Chance] to draw a ?FIRE[Cataclysm Card].\nIf that does not hit, ?CHANCE[25% Chance] to draw a ?BLESS[Blessing Card].\nIf that does not hit either, draw a ?DEEPRED[Curse Card].",
            quip: "Note that the ?BLESS[Blessing Card] odds is 25% of the remaining 80%, so effectively a ?CHANCE[20% Chance]."
        },
        actionsOnLand: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.2, 2, 5),
            // TRUE v
                () => runAction_overlay("catacard", "#cc711c", 0.4, 0, 0, 2000),
                () => runAction_card("cataclysm"),
            // FALSE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.2, 2, 2),
                // TRUE v
                    () => runAction_overlay("blessingcard", "#f9ffa1", 0.4, 0, 0, 2000),
                    () => runAction_card("blessing"),
                // FALSE v
                    () => runAction_overlay("cursecard", "#f30808", 0.4, 0, 0, 2000),
                    () => runAction_card("curse"),
        ],
        baseRegs: {},
        imageUrl: 'mystery_card',
    },

    payout_small: {
        ref: "payout_small",
        colour: { cols: ['#dceaa8', '#eadb83', '#e3e4a1'], dir: 22},
        info: {
            name: "?MONEY[Payout] Tile",
            description: "?MOVE[(On Pass)] Gain ?MONEY[$5]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound('money', 1, randomNumberRange(1.2, 1.4)), 
            () => runAction_money(accessCurrentTurnChar(), 5),
        ],
        baseRegs: {},
        imageUrl: 'donation',
    },

    payout_large: {
        ref: "payout_large",
        colour: { cols: ['#97ac48', '#efeacd', '#c2c366'], dir: 33},
        info: {
            name: "?GOLDEN[Big Payout] Tile",
            description: "?MOVE[(On Pass)] Gain ?MONEY[$25]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound('money', 1, randomNumberRange(1.2, 1.4)), 
            () => runAction_money(accessCurrentTurnChar(), 25),
        ],
        baseRegs: {},
        imageUrl: 'donation',
    },

    payout_massive: {
        ref: "payout_massive",
        colour: { cols: ['#9a72a4', '#e3a7f1', '#ad7ada'], dir: -33},
        info: {
            name: "?BLESS[Miracle Payout] Tile",
            description: "?MOVE[(On Pass)] Gain ?MONEY[$4]*?NRANGE[(10 -> 20)]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_sound('money', 1, randomNumberRange(1.3, 1.5)), 
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 10, 20, 1),
            () => runAction_money(accessCurrentTurnChar(), accessRngRangeRegisterVal() * 4),
        ],
        baseRegs: {},
        imageUrl: 'donation',
    },

    plusMinus_2: {
        ref: "plusMinus_2",
        colour: { cols: ['#82c3db', '#996ab0'], dir: 180},
        info: {
            name: "Plus-Minus Tile (2)",
            description: "?MOVE[Jump forward] 2 Tiles. ?CHANCE[45% Chance] to ?MOVE[jump backwards] instead. ?MOVE[Triggers the Tile's effects upon landing]."
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.45, 1, 1),
            // TRUE v
                () => runAction_teleport(accessCurrentTurnChar(), -2, true, "jump"),
            // FALSE v
                () => runAction_teleport(accessCurrentTurnChar(), 2, true, "jump"),
        ],
        baseRegs: {},
        imageUrl: 'plusminus2',
    },

    plusMinus_4: {
        ref: "plusMinus_4",
        colour: { cols: ['#70bfdc', '#8b4cab'], dir: 180},
        info: {
            name: "Plus-Minus Tile (4)",
            description: "?MOVE[Jump forward] 4 Tiles. ?CHANCE[45% Chance] to ?MOVE[jump backwards] instead. ?MOVE[Triggers the Tile's effects upon landing]."
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.45, 1, 1),
            // TRUE v
                () => runAction_teleport(accessCurrentTurnChar(), -4, true, "jump"),
            // FALSE v
                () => runAction_teleport(accessCurrentTurnChar(), 4, true, "jump"),
        ],
        baseRegs: {},
        imageUrl: 'plusminus4',
    },

    plusMinus_6: {
        ref: "plusMinus_6",
        colour: { cols: ['#0ebfff', '#313e9c', '#cd45d9'], dir: 180},
        info: {
            name: "Plus-Minus Tile (6)",
            description: "?MOVE[Jump forward] 6 Tiles. ?CHANCE[45% Chance] to ?MOVE[jump backwards] instead. ?MOVE[Triggers the Tile's effects upon landing]."
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.45, 1, 1),
            // TRUE v
                () => runAction_teleport(accessCurrentTurnChar(), -6, true, "jump"),
            // FALSE v
                () => runAction_teleport(accessCurrentTurnChar(), 6, true, "jump"),
        ],
        baseRegs: {},
        imageUrl: 'plusminus6',
    },

    portal_blue: { // Effect currently disabled due to being buggy
        ref: "portal_blue",
        colour: { cols: ['#1d4b5f', '#194f5c', '#1e5548'], dir: -66},
        info: {
            name: "?RARE[Blue Portal] Tile",
            description: "Links to a nearby ?ORANGE[Orange Portal] Tile.",
            //description: "?MOVE[(On Pass)] Teleports you to the nearest ?ORANGE[Orange Portal] Tile.",
            quip: "Now you're thinking with portals."
        },
        /*actionsOnPassing: [ // The movespeed condition is a last resort for an unknown bug
            () => runAction_ifElse_condition(!charHasEffect(accessCurrentTurnChar(), "tile_block_portal") && accessCurrentTurnChar().moveSpeed > 50, 3, 1),
            // TRUE v
                () => runAction_sound("teleport", 1, 1.2),
                () => runAction_effect(accessCurrentTurnChar(), "tile_block_portal", {}, {}, 1),
                // Locate the nearest Orange Portal, which will ALWAYS be within the Map Section
                () => runAction_teleport(accessCurrentTurnChar(), 0, true, "teleport", 
                    tlListSort_furthest(tlList_mapSection(accessTileReg().mapSection, true, tlList_type("portal_orange")))[0]
                ),
            // FALSE v
                () => runAction_cleanseEffect(accessCurrentTurnChar(), "tile_block_portal", true, true),
        ],*/
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'portalblue',
    },

    portal_end: {
        ref: "portal_end",
        colour: { cols: ['#d6d6d6', '#ae99af', '#d8d5d8'], dir: 6},
        info: {
            name: "?END[End Portal] Tile",
            description: "?MOVE[(On Pass)] If all 12 Frame Tiles are filled, you are ?LEGENDARY[stopped] and transported to ?END[The End]."
        },
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 5, 0),
            // TRUE v
                () => runAction_ifElse_condition(tlList_withinDist(accessTileReg(), 400, true).filter(t => t.type.ref === "endFrame_full").length === 12, 3, 1),
                // TRUE v
                    () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg()),
                    () => runAction_message("?END[You're in the endgame now.]"),
                    () => runAction_dimension(accessCurrentTurnChar(), MapDimension.end),
                // FALSE v
                    () => runAction_message("You have not activated the ?END[End Portal] yet."),
        ],
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'portal',
    },

    portal_hell: {
        ref: "portal_hell",
        colour: { cols: ['#904a12', '#ae1212', '#560b0b'], dir: -66},
        info: {
            name: "Portal to ?HELL[Hell].",
            description: "Transports you to ?HELL[Hell].",
            quip: "?DEVIL[\"Have a good trip, Tolka.\"]"
        },
        actionsOnLand: [
            () => runAction_message("?HELL[The ground cracks open beneath you...]"),
            () => runAction_dimension(accessCurrentTurnChar(), MapDimension.hell),
        ],
        baseRegs: {},
        imageUrl: 'portal',
    },

    portal_hellExit: {
        ref: "portal_hellExit",
        colour: { cols: ['#a67043', '#bb5c5c', '#ae6464'], dir: 66},
        info: {
            name: "?DEVIL[Escape Portal].",
            description: "?MOVE[(On Pass)] Transports you to the ?OHEAL[Overworld]. You will spawn on the Tile you were standing on upon being sent here."
        },
        actionsOnPassing: [
            () => runAction_dimension(accessCurrentTurnChar(), MapDimension.overworld),
        ],
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'portal',
    },

    portal_orange: { // Effect currently disabled due to being buggy
        ref: "portal_orange",
        colour: { cols: ['#5f3b1d', '#5c3e19', '#55481e'], dir: 66},
        info: {
            name: "?ORANGE[Orange Portal] Tile",
            description: "Links to a nearby ?RARE[Blue Portal] Tile.",
            //description: "?MOVE[(On Pass)] Teleports you to the nearest ?RARE[Blue Portal] Tile.",
            quip: "Now you're thinking with portals."
        },
        /*actionsOnPassing: [ // The movespeed condition is a last resort for an unknown bug
            () => runAction_ifElse_condition(!charHasEffect(accessCurrentTurnChar(), "tile_block_portal") && accessCurrentTurnChar().moveSpeed > 50, 3, 1),
            // TRUE v
                () => runAction_sound("teleport", 1, 1.2),
                () => runAction_effect(accessCurrentTurnChar(), "tile_block_portal", {}, {}, 1),
                // Locate the nearest Blue Portal, which will ALWAYS be within the Map Section
                () => runAction_teleport(accessCurrentTurnChar(), 0, true, "teleport", 
                    tlListSort_furthest(tlList_mapSection(accessTileReg().mapSection, true, tlList_type("portal_blue")))[0]
                ),
            // FALSE v
                () => runAction_cleanseEffect(accessCurrentTurnChar(), "tile_block_portal", true, true),
        ],*/
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'portalorange',
    },

    portal_superHell: {
        ref: "portal_superHell",
        colour: { cols: ['#000000'], dir: 1},
        info: {
            name: "?????",
            description: "It's of best interest to avoid landing on this Tile.",
            quip: "?WHITE[\"The names of the primal fears...\"]"
        },
        actionsOnLand: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 2),
            // TRUE v
                () => runAction_message("?WHITE[What have you done?]"),
                () => runAction_dimension(accessCurrentTurnChar(), MapDimension.super_hell),
            // FALSE v
                () => runAction_sound("benthic", 0.4, 0.4),
                () => runAction_killPlayer(accessCurrentTurnChar(), accessCurrentTurnChar(), "$name went ?DEEPRED[missing].")
        ],
        baseRegs: {},
    },

    pyramid: {
        ref: "pyramid",
        colour: { cols: ['#d0bd42', '#b5a538'], dir: 70},
        info: {
            name: "Pyramid Bricks",
            description: "No default effects.",
            quip: "You might need to walk like an Egyptian to get past."
        },
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'bricks',
    },

    pyramidTop: {
        ref: "pyramidTop",
        colour: { cols: ['#ddd189', '#b48b33', '#ddd189', '#b5af8b'], dir: 33},
        info: {
            name: "Pyramid Peak",
            description: "?MOVE[(On Pass)] ?HEAL[Heal 20 Health] and gain ?MOVEMULT[+0.4 Movement Multiplier] for ?TURN[next Turn].",
        },
        actionsOnLand: [],
        actionsOnPassing: [        
            () => runAction_sound("blessing", 0.4, 0.5),   
            () => runAction_sound("heal", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentTurnChar(), 20),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_multiplier_increase_flat", {
                name: "?YELLOW[Blessing of the Sun]",
                colourOverride: "#f7d370",
                imgOverride: "sun",
            }, {
                numRegs: {increase: 0.4}
            }, 1, true)
        ], 
        baseRegs: {},
        imageUrl: 'bricks',
    },

    // Fully Random Tile that is picked upon generation. 
    // This uses the global pool of random tiles, so more specific random tiles should have different logic
    rollRandom: {
        ref: "rollRandom",
        colour: { cols: ['#df8fcd', '#8d3199'], dir: 100},
        info: {
            name: "? Tile",
            description: "???",
            quip: "how are you seeing this..."
        },
        baseRegs: {},
        actionsOnLand: [], // Does nothing yet since this is mapped to a different tile upon generation
    },

    rollRandom_noEmpty: {
        ref: "rollRandom_noEmpty",
        colour: { cols: ['#df8fcd', '#8d3199'], dir: 100},
        info: {
            name: "? Tile",
            description: "???",
            quip: "how are you seeing this..."
        },
        baseRegs: {},
        actionsOnLand: [], // Does nothing yet since this is mapped to a different tile upon generation
    },

    sand: {
        ref: "sand",
        colour: { cols: ['#e8d4a0', '#c9a876', '#a88554'], dir: -33},
        info: {
            name: "Sandy Tile",
            description: "It's coarse and rough and irritating and ?CHANCE[it gets everywhere]."
        },
        baseRegs: {},
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player && charCanGetItems(accessCurrentTurnChar()), 3, 0), // No sand for bots because they can't consistently remove it
            // TRUE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.8, 0, 2), // Avoids Murphy's Law creating a LOT of sand
                // FALSE v
                    () => runAction_loadReg_newItem("sand"),
                    () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
        ]
    },

    shop_basic: {
        ref: "shop_basic",
        colour: { cols: ['#c0935c', '#c0b15c', '#a57530', '#c0935c'], dir: 60},
        info: {
            name: "?SHOP[Shop] Tile",
            description: "?MOVE[(On Pass)] Enter a normal ?SHOP[Item Shop], with a ?CHANCE[25% Chance] for a ?MONEY[20%-off Sale]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 6, 0), // Bots can't enter shops
            // TRUE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.25, 3, 2),
                // TRUE v
                    () => runAction_message("There's a ?MONEY[sale] happening!"),
                    () => runAction_sound("bell", 0.7, 1),
                    () => runAction_shop({
                        // Default shop settings with sale
                        whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                        whitelistItems: [],
                        diceFrequency: 0.25,
                        corruptFrequency: 0.02, 
                        priceMult: 0.8,
                        sellMult: 1,
                        totalItems: 8,
                        streamlineFactor: 1,
                        rerollCost: 20,
                    }),
                // FALSE v
                    () => runAction_sound("bell", 0.7, 1),
                    () => runAction_shop({
                        // Default shop settings
                        whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                        whitelistItems: [],
                        diceFrequency: 0.25,
                        corruptFrequency: 0.02, 
                        priceMult: 1,
                        sellMult: 1,
                        totalItems: 8,
                        streamlineFactor: 1,
                        rerollCost: 20,
                    }),
        ],
        baseRegs: {},
        imageUrl: 'shop',
    },

    shop_corrupt: {
        ref: "shop_corrupt",
        colour: {cols: ['#000000', '#9d5dd8', '#ffffff', '#ff1414', '#d6d85d', '#ffffff', '#14f7ff', '#9d5dd8', '#000000'], dir: -66},
        info: {
            name: "?CORRUPT[Glitched] ?SHOP[Shop] Tile",
            description: "?MOVE[(On Pass)] Enter an ?SHOP[Item Shop] that contains only ?CORRUPT[Corrupted] Items.",
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 0), // Bots can't enter shops
            // TRUE v
                () => runAction_sound("bell", 0.7, 1),
                () => runAction_shop({
                    whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                    whitelistItems: [],
                    diceFrequency: 0,
                    corruptFrequency: 1, 
                    priceMult: 0.95,
                    sellMult: 1,
                    totalItems: 8,
                    streamlineFactor: 0.8,
                    rerollCost: randomWholeNumberRange(2, 19),
                }),
        ],
        baseRegs: {},
        imageUrl: 'shop',
    },

    shop_dice: {
        ref: "shop_corrupt",
        colour: {cols: ['#000000', '#ffffff', '#ffffff', '#ffffff', '#000000'], dir: 80},
        info: {
            name: "Dice ?SHOP[Shop] Tile",
            description: "?MOVE[(On Pass)] Enter an ?SHOP[Item Shop] that contains only Dice.",
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 0), // Bots can't enter shops
            // TRUE v
                () => runAction_sound("bell", 0.7, 1),
                () => runAction_shop({
                    whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                    whitelistItems: [],
                    diceFrequency: 1,
                    corruptFrequency: 0, 
                    priceMult: 1,
                    sellMult: 1,
                    totalItems: 4,
                    streamlineFactor: 1.2,
                    rerollCost: 20,
                }),
        ],
        baseRegs: {},
        imageUrl: 'shop',
    },

    shop_divine: {
        ref: "shop_divine",
        colour: {cols: ['#ba8ec3', '#bc8dc9', '#a976c5'], dir: -10},
        info: {
            name: "?END[Divine] ?SHOP[Shop] Tile",
            description: "?MOVE[(On Pass)] Enter an ?SHOP[Item Shop] that has a higher chance for ?LEGENDARY[Rarer Items], ?MONEY[30% cheaper prices], and ?MONEY[$10] Rerolls.",
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 0), // Bots can't enter shops
            // TRUE v
                () => runAction_sound("bell", 0.7, 1),
                () => runAction_shop({
                    whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                    whitelistItems: [],
                    diceFrequency: 0.05,
                    corruptFrequency: 0.05,
                    priceMult: 0.7,
                    sellMult: 1,
                    totalItems: 15,
                    streamlineFactor: 2, // More rarer items
                    rerollCost: 10,
                }),
        ],
        baseRegs: {},
        imageUrl: 'shop',
    },

    shop_highEnd: {
        ref: "shop_highEnd",
        colour: {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10},
        info: {
            name: "?GOLDEN[High-End] ?SHOP[Shop] Tile",
            description: "?MOVE[(On Pass)] Enter an ?SHOP[Item Shop] that only sells ?RARE[Rare], ?EPIC[Epic], and ?LEGENDARY[Legendary] Items, but with ?MONEY[50% higher prices].",
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 0), // Bots can't enter shops
            // TRUE v
                () => runAction_sound("bell", 0.7, 1),
                () => runAction_shop({
                    whitelistRarities: ["rare", "epic", "legendary"],
                    whitelistItems: [],
                    diceFrequency: 0,
                    corruptFrequency: 0.01,
                    priceMult: 1.5,
                    sellMult: 1,
                    totalItems: 6,
                    streamlineFactor: 1.5, // More rarer items
                    rerollCost: 50,
                }),
        ],
        baseRegs: {},
        imageUrl: 'shop',
    },

    shop_pawn: {
        ref: "shop_pawn",
        colour: {cols: ['#9d7937', '#899d37', '#63a460', '#b9b473'], dir: 95},
        info: {
            name: "?MONEY[Pawn] ?SHOP[Shop] Tile",
            description: "?MOVE[(On Pass)] Enter an ?SHOP[Item Shop] that offers 80% more ?MONEY[Money] for buying Items from you.",
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 0), // Bots can't enter shops
            // TRUE v
                () => runAction_sound("bell", 0.7, 1),
                () => runAction_shop({
                    whitelistRarities: ["common", "uncommon", "rare"],
                    whitelistItems: [],
                    diceFrequency: 0.1,
                    corruptFrequency: 0.1, 
                    priceMult: 1.25,
                    sellMult: 1.8,
                    totalItems: 5,
                    streamlineFactor: 1,
                    rerollCost: 20,
                }),
        ],
        baseRegs: {},
        imageUrl: 'shop',
    },

    spawnPoint: {
        ref: "spawnPoint",
        colour: { cols: ['#5ce0c3', '#45b654'], dir: 50},
        info: {
            name: "?SPAWN[Spawn Point Tile]",
            description: "?MOVE[(On Pass)] Activate this ?SPAWN[Spawn Point].\nYou will respawn at your furthest passed ?SPAWN[Spawn Point] upon ?DEEPRED[death]."
        },
        actionsOnPassing: [
            () => runAction_updateSpawn()
        ],
        baseRegs: {},
        actionsOnLand: [],
        imageUrl: 'spawn',
    },

    spawnPoint_end: {
        ref: "spawnPoint_end",
        colour: { cols: ['#967b9a', '#715579'], dir: -50},
        info: {
            name: "?END[End] ?SPAWN[Spawn Point Tile]",
            description: "You will respawn here upon ?DEEPRED[death]."
        },
        baseRegs: {},
        actionsOnLand: [], // Does nothing
        imageUrl: 'spawn',
    },

    spawnPoint_hell: {
        ref: "spawnPoint_hell",
        colour: { cols: ['#6f382b', '#955238'], dir: -50},
        info: {
            name: "?HELL[Hell Landing Tile]",
            description: "Where you land upon being sent to ?HELL[Hell].",
            quip: "?DEVIL[\"This is Hell's scent.\"]"
        },
        baseRegs: {},
        actionsOnLand: [], // Does nothing
        imageUrl: 'spawn',
    },

    spring: {
        ref: "spring",
        colour: { cols: ['#ceb084', '#b4b06d'], dir: 0},
        info: {
            name: "Spring Tile",
            description: "?MOVE[(On Pass)] ?MOVE[Jumps] to the next Tile, or a random Tile of a specified set of options. ?MOVE[Triggers the Tile's effects upon landing]."
        },
        actionsOnLand: [], // In theory you can't land on this tile
        actionsOnPassing: [
            () => runAction_sound("boing", 1, randomNumberRange(0.6, 0.9)),
            () => runAction_sound("whoosh", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_teleport(accessCurrentTurnChar(), 0, true, "jump", randomSingleElementFromBalancedList(accessTileReg().nextTiles)),
        ],
        baseRegs: {},
        imageUrl: 'spring',
    },

    // Special spawn point tile solely for the start
    startSpawnPoint: {
        ref: "startSpawnPoint",
        colour: { cols: ['#5ce063', '#379644'], dir: 50},
        info: {
            name: "?SPAWN[Beginner Spawn Point Tile]",
            description: "You will respawn at your furthest passed ?SPAWN[Spawn Point] upon ?DEEPRED[death]."
        },
        baseRegs: {},
        actionsOnLand: [], // Does nothing since it is spawned on - players have it as their spawn already
        imageUrl: 'spawn',
    },

    superHell_animaVenans: {
        ref: "superHell_animaVenans",
        colour: { cols: ['#000000', '#5e2626'], dir: -20},
        info: {
            name: "?LATIN[anima venans]",
            description: "Spawn Somϵthing in the ?OHEAL[Overworld]. It has ?HEALTH[600000 Health] and will ?DEEPRED[perish] after ?TURN[20 Turns]. " + 
            "It has ?MOVE[+20% Movement] for every ?DEEPRED[direct kill] that you've gotten, and will deal ?DMG[100 AoE Damage] to any character it passes whilst ?MOVE[moving].\n" + 
            "If you are in the ?OHEAL[Overworld], it will ?DEEPRED[always move towards you], changing direction if necessary. Upon colliding with you, it will deal ?DMG[1000000 AoE Damage] to both you and it."
        },
        baseRegs: {},
        actionsOnLand: [
            () => runAction_sound("benthic", 0.4, 0.4),
            () => runAction_ifElse_condition(accessFullCharList().length < MAX_CHARACTERS && accessFullCharList().filter(c => c.display.refName === "something").length < 3, 9, 1),
            // TRUE v
                () => runAction_bot("something", accessCurrentTurnChar().overworldReturnTile ?? accessCurrentTurnChar().spawnTile),
                () => runAction_loadReg_newDice("void_orb", ["eternal", "contract"], 1),
                () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
                () => runAction_effect(accessBotCharReg(), "bot_perishable", {}, {}, 20, false, true),
                () => runAction_effect(accessBotCharReg(), "t_silence", {
                    name: "?LATIN[aetherius]",
                    colourOverride: "#ffffff",
                    uncurable: true,
                    persistThroughDeath: true,
                    imgOverride: "collapse",
                }, {}, -1, false, true),
                () => runAction_effect(accessBotCharReg(), "b_something", {}, {strRegs: {target: accessCurrentTurnChar().display.refName, targetDisplay: accessCurrentTurnChar().display.displayName}}, -1, false, true),
                () => runAction_message("Somϵthing was unleashed..."),
            // FALSE v
                () => runAction_message("...nothing happened?"),
        ],
        imageUrl: 'sh_animavenans',
    },

    superHell_calamitas: {
        ref: "superHell_calamitas",
        colour: { cols: ['#000000', '#5e2626'], dir: 20},
        info: {
            name: "?LATIN[calamitas]",
            description: "Apply 3 stacks of Card Effect Retriggering for ?TURN[this Turn], then draw a ?DEEPRED[Curse Card] and a ?FIRE[Cataclysm Card].",
        },
        actionsOnLand: [
            () => runAction_effect(accessCurrentTurnChar(), "t_retrigger_cards", {
                name: "?LATIN[calamitas]",
                colourOverride: '#ff0000',
            }, {
                numRegs: {extraTimes: 2}
            }, 1, false),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2),
            () => runAction_card("cataclysm"),
        ],
        baseRegs: {},
        imageUrl: 'sh_calamitas',
    },

    superHell_circulusIgnaviae: {
        ref: "superHell_circulusIgnaviae",
        colour: { cols: ['#000000', '#5e2626'], dir: 140},
        info: {
            name: "?LATIN[circulus ignaviae]",
            description: "Total ?MOVE[Turn Movement] is capped at 3 for the next ?TURN[3 Turns].",
        },
        actionsOnLand: [
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_cap", {
                name: "?LATIN[ignavia]", 
                colourOverride: "#380606",
            }, {
                numRegs: {cap: 3}
            }, 3)
        ],
        baseRegs: {},
        imageUrl: 'sh_ignavia',
    },

    superHell_hirudoCordis: {
        ref: "superHell_hirudoCordis",
        colour: { cols: ['#000000', '#5e2626'], dir: 60},
        info: {
            name: "?LATIN[hirudo cordis]",
            description: "?MOVE[(On Pass)] Gain a ?SUPERHELL[Fragment of You] which ?LEGENDARY[cannot be dropped] and can only be used in the ?OHEAL[Overworld].",
        },
        actionsOnPassing: [
            () => runAction_loadReg_newItem("heart_fragment"),
            () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true, true), // Gives even if inv is full
            () => runAction_sound("glass", 0.7, randomNumberRange(1.3, 1.6)),
        ],
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'sh_hirudo',
    },

    superHell_iraFerox: {
        ref: "superHell_circulusIgnaviae",
        colour: { cols: ['#000000', '#5e2626'], dir: -140},
        info: {
            name: "?LATIN[ira ferox]",
            description: "Take ?NRANGE[(9999 -> 99999)] ?DMG[Non-Lethal Damage]. Lose ?MONEY[$66] for every point of ?HEALTH[Health] lost.",
        },
        actionsOnLand: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 9999, 99999, 5000),
            () => runAction_sound("thammer_smash", 0.1, 2),
            () => runAction_sound("iraferox", 0.4, 0.6),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessRngRangeRegisterVal(), "$name ?LATIN[shouldn't have done that].", undefined, true),
            () => runAction_money(accessCurrentTurnChar(), accessDamageDealtReg().healthLost * -66),
            () => runAction_message("You took ?DMG[" + accessDamageDealtReg().value + " Damage] and lost ?MONEY[$" + accessDamageDealtReg().healthLost * 66 + "]"),
        ],
        baseRegs: {},
        imageUrl: 'sh_ira',
    },

    superHell_munificentia: {
        ref: "superHell_munificentia",
        colour: { cols: ['#000000', '#5e2626'], dir: -60},
        info: {
            name: "?LATIN[munificentia]",
            description: "?MOVE[(On Pass)] Lose ?MONEY[10% of your Money]. If you are in debt, increase it by 10% instead. In both cases, the ?MONEY[lost Money] is equally shared amongst all other Players.",
        },
        actionsOnPassing: [
            () => runAction_sound("money", 0.4, randomNumberRange(0.5, 0.6)),
            () => runAction_loadReg_numValueReg(Math.abs(accessCurrentTurnChar().money * 0.1)),
            () => runAction_money(accessCurrentTurnChar(), 0 - accessNumValueReg()),
            () => runAction_loadReg_charList(chList_players(true, chList_notThisTurn())),
            () => runAction_loopGen_charList(accessCharListReg(), 1),
            // LOOP v
                () => runAction_money(accessCurrentLoopChar(), accessNumValueReg() / accessCharListReg().length),
        ],
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'sh_munificentia',
    },

    superHell_renascentia: {
        ref: "superHell_renascentia",
        colour: { cols: ['#000000', '#5e2626'], dir: 180},
        info: {
            name: "?LATIN[renascentia]",
            description: "?OHEAL[Return home]."
        },
        baseRegs: {},
        actionsOnLand: [
            () => runAction_dimension(accessCurrentTurnChar(), MapDimension.overworld)
        ],
        imageUrl: 'sh_renascentia',
    },

    superHell_speculumObstans: {
        ref: "superHell_speculumObstans",
        colour: { cols: ['#000000', '#5e2626'], dir: -100},
        info: {
            name: "?LATIN[speculum obstans]",
            description: "?MOVE[(On Pass)] ?CHANCE[60% Chance] to force you to ?MOVE[jump backwards] 1 Tile.",
        },
        actionsOnLand: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.6, 1, 0),
            // TRUE
                () => runAction_teleport(accessCurrentTurnChar(), -1, true, "jump"),
        ],
        baseRegs: {},
        imageUrl: 'sh_speculum',
    },

    superHell_talisEstVita: {
        ref: "superHell_talisEstVita",
        colour: { cols: ['#000000', '#5e2626'], dir: 100},
        info: {
            name: "?LATIN[talis est vita]",
            description: "Permanently increase your ?NRANGE[Variance Factor] by 10. Reduce your ?HEALTH[Max Health] by 1 for ?NRANGE[(3 -> 7)] ?TURN[Turns] (unless it is already 3 or lower).",
        },
        actionsOnPassing: [
            () => runAction_varianceFactor(accessCurrentTurnChar(), 10),
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 3, 7, 2, 30),
            () => runAction_ifElse_condition(charMaxHP() > 4, 1, 0),
            // TRUE v
                () => runAction_effect(accessCurrentTurnChar(), "t_max_health_decrease", {name: "?LATIN[talis est vita]", colourOverride: "#430000"}, {}, accessRngRangeRegisterVal(), false, true),
            () => runAction_sound("mult", 0.3, 2),
            () => runAction_message("Your ?NRANGE[Variance Factor] has been increased to " + accessCurrentTurnChar().varianceFactor + "."),
        ],
        actionsOnLand: [],
        baseRegs: {},
        imageUrl: 'sh_vita',
    },

    trial_famine: {
        ref: "trial_famine",
        colour: {cols: ['#597853', '#3e663c', '#314831'], dir: 0},
        info: {
            name: "?END[Trial of] ?PLAGUE[Famine]",
            description: "Gain a stack of ?MOVE[-30% Movement] which lasts until ?DEEPRED[death], and take ?DMG[Damage] equal to the amount of stacks that you have." + 
            "\n?MOVE[(On Pass)] ?CHANCE[30% Chance] to reduce your remaining ?MOVE[Movement] by ?PLAGUE[40%]."
        },
        actionsOnLand: [
            () => runAction_sound("plague", 0.3, 0.8),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_reduction_modifier", {
                name: "?PLAGUE[Trial of Famine]",
                imgOverride: "skull",
                colourOverride: '#3e663c',
            }, {
                numRegs: {percentDecrease: 0.3}
            }, -1),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 
                accessCurrentTurnChar().statusEffects.filter(t => t.type.info.name === "?PLAGUE[Trial of Famine]").length,
                "$name ?VIOLET[failed the] ?PLAGUE[Trial of Famine].", 
            ),
            () => runAction_message("?PLAGUE[You're getting weaker...]"),
        ],
        actionsOnPassing: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.4, 2, 0),
            // TRUE v
                () => runAction_sound("bone_crack", 0.5, 0.8),
                () => runAction_loadReg_movementsRemainingUpdate(Math.round(accessMovementsRemainingReg() * -0.4))
        ],
        baseRegs: {},
        imageUrl: 'trial_famine',
    },

    trial_fate: {
        ref: "trial_fate",
        colour: {cols: ['#e3ffaf', '#a3bd73', '#60895f'], dir: 180},
        info: {
            name: "?END[Trial of] ?LUCK[Fate]",
            description: "?MOVE[(On Pass)] ?CHANCE[7.77% Chance] to take ?DMG[20 Damage]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.0777, 2, 0),
            // TRUE v
                () => runAction_sound('lightning', randomNumberRange(0.8, 1), randomNumberRange(0.6, 0.8)),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 13, "$name ?VIOLET[failed the] ?LUCK[Trial of Fate]."),
        ],
        baseRegs: {},
        imageUrl: 'trial_fate',
    },

    trial_flame_lower_start: { 
        ref: "trial_flame_lower_start",
        colour: {cols: ['#ffd0af', '#bd9773', '#89775f'], dir: 150},
        info: {
            name: "?END[Trial of] ?FIRE[Flame]",
            description: "?MOVE[(On Pass)] ?FIRE[Destroy] either a random ?RARE[Item] in your inventory or a random Dice that you have equipped. If there is nothing to destroy, take ?DMG[50 Damage]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().items.length + accessCurrentTurnChar().dice.length > 1, 7, 3),
            // TRUE v
                () => runAction_sound("plague", 0.2, randomNumberRange(2.2, 2.6)),
                () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessCurrentTurnChar().items.length + accessCurrentTurnChar().dice.length - 2)),
                () => runAction_ifElse_condition(accessNumValueReg() >= accessCurrentTurnChar().items.length, 2, 2), // Decide whether to destroy dice
                // TRUE v
                    () => runAction_message("A Dice was ?FIRE[destroyed].", undefined, generateDiceItemFrame(accessCurrentTurnChar().dice[accessNumValueReg() - accessCurrentTurnChar().items.length + 1])),
                    () => runAction_editCharDice(accessCurrentTurnChar(), accessCurrentTurnChar().dice[accessNumValueReg() - accessCurrentTurnChar().items.length + 1], true, true, true),
                // FALSE v
                    () => runAction_message("An ?RARE[Item] was ?FIRE[destroyed].", undefined, accessCurrentTurnChar().items[accessNumValueReg()]),
                    () => runAction_editCharItems(accessCurrentTurnChar(), accessCurrentTurnChar().items[accessNumValueReg()], true, true),
            // FALSE v
                () => runAction_message("You've got ?DEEPRED[nothing left]."),
                () => runAction_sound('lightning', randomNumberRange(0.8, 1), randomNumberRange(0.6, 0.8)),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 13, "$name ?VIOLET[failed the] ?FIRE[Trial of Flame]."),
        ],
        baseRegs: {},
        imageUrl: 'trial_flame',
    },

    trial_flame_upper_start: {
        ref: "trial_flame_upper_start", // Same as upper start
        colour: {cols: ['#ffd0af', '#bd9773', '#89775f'], dir: 30},
        info: {
            name: "?END[Trial of] ?FIRE[Flame]",
            description: "?MOVE[(On Pass)] ?FIRE[Destroy] either a random ?RARE[Item] in your inventory or a random Dice that you have equipped. If there is nothing to destroy, take ?DMG[50 Damage]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().items.length + accessCurrentTurnChar().dice.length > 1, 7, 3),
            // TRUE v
                () => runAction_sound("plague", 0.2, randomNumberRange(2.2, 2.6)),
                () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessCurrentTurnChar().items.length + accessCurrentTurnChar().dice.length - 2)),
                () => runAction_ifElse_condition(accessNumValueReg() >= accessCurrentTurnChar().items.length, 2, 2), // Decide whether to destroy dice
                // TRUE v
                    () => runAction_message("A Dice was ?FIRE[destroyed].", undefined, generateDiceItemFrame(accessCurrentTurnChar().dice[accessNumValueReg() - accessCurrentTurnChar().items.length + 1])),
                    () => runAction_editCharDice(accessCurrentTurnChar(), accessCurrentTurnChar().dice[accessNumValueReg() - accessCurrentTurnChar().items.length + 1], true, true, true),
                // FALSE v
                    () => runAction_message("An ?RARE[Item] was ?FIRE[destroyed].", undefined, accessCurrentTurnChar().items[accessNumValueReg()]),
                    () => runAction_editCharItems(accessCurrentTurnChar(), accessCurrentTurnChar().items[accessNumValueReg()], true, true),
            // FALSE v
                () => runAction_message("You've got ?DEEPRED[nothing left]."),
                () => runAction_sound('lightning', randomNumberRange(0.8, 1), randomNumberRange(0.6, 0.8)),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 13, "$name ?VIOLET[failed the] ?FIRE[Trial of Flame]."),
        ],
        baseRegs: {},
        imageUrl: 'trial_flame',
    },

    trial_force: {
        ref: "trial_force",
        colour: {cols: ['#ffafce', '#bd738f', '#895f6f'], dir: 0},
        info: {
            name: "?END[Trial of] ?DEVIL[Force]",
            description: "?MOVE[(On Pass)] Take ?DMG[3 Damage]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 3, "$name ?VIOLET[failed the] ?DEVIL[Trial of Force].", {sfx: "damage_taken", vol: 0.2}),
        ],
        baseRegs: {},
        imageUrl: 'trial_force',
    },

    trial_fortune_lower: {
        ref: "trial_fortune_lower",
        colour: {cols: ['#ffecaf', '#bdae73', '#89845f'], dir: 180},
        info: {
            name: "?END[Trial of] ?GOLDEN[Fortune]",
            description: "?MOVE[(On Pass)] Lose ?MONEY[$15]. If you go into ?DEEPRED[debt], take ?DMG[20 Damage]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_money(accessCurrentTurnChar(), -15),
            () => runAction_sound("retrigger", 0.8, randomNumberRange(1.5, 1.6)),
            () => runAction_ifElse_condition(accessCurrentTurnChar().money < 0, 2, 0),
            // TRUE v
                () => runAction_sound('lightning', randomNumberRange(0.8, 1), randomNumberRange(1.2, 1.8)),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 20, "$name ?VIOLET[failed the] ?GOLDEN[Trial of Fortune]."),
        ],
        baseRegs: {},
        imageUrl: 'trial_fortune',
    },

    trial_fortune_upper: { // same as lower just with different colour scheme angle
        ref: "trial_fortune_upper",
        colour: {cols: ['#ffecaf', '#bdae73', '#89845f'], dir: 0},
        info: {
            name: "?END[Trial of] ?GOLDEN[Fortune]",
            description: "?MOVE[(On Pass)] Lose ?MONEY[$15]. If you go into ?DEEPRED[debt], take ?DMG[20 Damage]."
        },
        actionsOnLand: [],
        actionsOnPassing: [
            () => runAction_money(accessCurrentTurnChar(), -15),
            () => runAction_sound("retrigger", 0.8, randomNumberRange(1.5, 1.6)),
            () => runAction_ifElse_condition(accessCurrentTurnChar().money < 0, 2, 0),
            // TRUE v
                () => runAction_sound('lightning', randomNumberRange(0.8, 1), randomNumberRange(1.2, 1.8)),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 20, "$name ?VIOLET[failed the] ?GOLDEN[Trial of Fortune]."),
        ],
        baseRegs: {},
        imageUrl: 'trial_fortune',
    },

    trial_frost: {
        ref: "trial_frost",
        colour: {cols: ['#aff2ff', '#73a7bd', '#5f6e89'], dir: 180},
        info: {
            name: "?END[Trial of] ?ICE[Frost]",
            description: "Gain a stack of ?MOVE[-30% Movement] which lasts until ?DEEPRED[death], and take ?DMG[Damage] equal to the amount of stacks that you have." + 
            "\n?MOVE[(On Pass)] Lose ?MOVE[2 remaining Movement]. If already below 2, set it to ?LEGENDARY[0]."
        },
        actionsOnLand: [
            () => runAction_sound("freeze", 0.5, 1.3),
            () => runAction_effect(accessCurrentTurnChar(), "t_movement_reduction_modifier", {
                name: "?FROST[Trial of Frost]",
                imgOverride: "frozen",
                colourOverride: '#aff2ff',
            }, {
                numRegs: {percentDecrease: 0.3}
            }, -1),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 
                accessCurrentTurnChar().statusEffects.filter(t => t.type.info.name === "?FROST[Trial of Frost]").length,
                "$name ?VIOLET[failed the] ?ICE[Trial of Frost].", 
            ),
            () => runAction_message("?ICE[You're getting colder...]"),
        ],
        actionsOnPassing: [
            () => runAction_ifElse_condition(accessMovementsRemainingReg() <= 2, 1, 1),
            // TRUE
                () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg()),
            // FALSE
                () => runAction_loadReg_movementsRemainingUpdate(-2),
        ],
        baseRegs: {},
        imageUrl: 'trial_frost',
    },

    twilight_lotus: {
        ref: "twilight_lotus",
        colour: {cols: ['#4f0099', '#9d5dd8', '#2e65cc', '#423ab6', '#884d98', '#6c2c4a'], dir: 0},
        info: {
            name: "?BATHBOMB[Twilight Lotus] Tile",
            description: "?RAINBOW[Reroll] every Tile within a ?DIST[5 ETu] radius ?GRAY[(excluding this Tile)]."
        },
        actionsOnLand: [
            () => runAction_sound("shrine", 0.6, 1.4),
            () => runAction_sound("bathbomb", 0.6, 1),
            () => runAction_overlay("twilightlotus", "#e591ff", 0.8, 10, 10, 1000),
            () => runAction_loopGen_tileList(tlList_notTile(accessTileReg(), true, tlList_unlocked(true, tlList_withinDist(accessTileReg(), tileUnitsToDist(5)))), 1),
            // LOOP v
                () => runAction_tileTypeUpdate(accessCurrentLoopTile(), randomSingleElementFromWeightedList(tilePool_generalRandom)),
            () => runAction_tileReactivityUpdate(),
            () => runAction_waitSeconds(0.5),
        ],
        baseRegs: {},
        imageUrl: 'lotus',
    },

    voice: {
        ref: "voice",
        colour: {cols: ['#1af7f7', '#105be6', '#2915dc', '#5e15dc'], dir: -40},
        info: {
            name: "?VOICE[Voice Rule] Tile",
            description: "Roll a new random ?VOICE[Voice Rule]."
        },
        actionsOnLand: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().player, 2, 1),
            // TRUE v
                () => runAction_overlay("voicecard", "#a9a1ff", 0.4, 0, 0, 2000),
                () => runAction_card("voice"),
            // FALSE v
                () => runAction_message("?METAL[Bots] cannot have ?VOICE[Voice Rules]."),
        ],
        baseRegs: {},
        imageUrl: 'mic',
    },

    whirlpool: {
        ref: "whirlpool",
        colour: { cols: ['#70bfdc', '#7378d1', '#3c52cd'], dir: 111},
        info: {
            name: "?MOVE[Whirlpool] Tile",
            description: "?MOVE[Jump] to a random Tile within ?DIST[5 ETu]. ?MOVE[Triggers the Tile's effects upon landing]."
        },
        actionsOnLand: [
            () => runAction_sound("boing", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_sound("whoosh", 1, randomNumberRange(0.8, 1.1)),
            () => runAction_loadReg_tileList(tlList_withinDist(accessTileReg(), tileUnitsToDist(5))),
            () => runAction_teleport(accessCurrentTurnChar(), 0, true, "jump", randomSingleElementFromBalancedList(accessTileListReg())),
        ],
        baseRegs: {},
        imageUrl: 'whirlpool',
    },

    yggdrasil: {
        ref: "yggdrasil",
        colour: {cols: ['#95b638', '#69b63f', '#0fdb5a', '#35df0f', '#469930', '#aac524'], dir: 90},
        info: {
            name: "?DEW[Yggdrasil] Tile",
            description: "?RAINBOW[Reroll] every Tile within a ?DIST[6 ETu] radius to a ?OHEAL[Healing-based] Tile."
        },
        actionsOnLand: [
            () => runAction_sound("shrine", 0.6, 1.5),
            () => runAction_sound("bathbomb", 0.7, 0.7),
            () => runAction_overlay("yggdrasil", "#91ff95", 0.8, 10, 10, 2000),
            () => runAction_loopGen_tileList(tlList_unlocked(true, tlList_withinDist(accessTileReg(), tileUnitsToDist(6))), 1),
            // LOOP v
                () => runAction_tileTypeUpdate(accessCurrentLoopTile(), randomSingleElementFromWeightedList(tilePool_healing)),
            () => runAction_tileReactivityUpdate(),
            () => runAction_waitSeconds(0.5),
        ],
        baseRegs: {},
        imageUrl: 'tree',
    },

} satisfies Record<string, TileType>

export type TileTypeRef = keyof typeof TILE_TYPES

// This function handles special case on-generation actions for certain tile types
export function tileGenerationActions(tile: Tile) : Tile {

    // Roll Random gains a random type
    if(tile.type.ref === "rollRandom") {
        tile.type = hitChance(MS_TWILIGHT_TILE_EMPTY_CHANCE) ? TILE_TYPES["empty"] : TILE_TYPES[randomSingleElementFromWeightedList(tilePool_generalRandom) as TileTypeRef]
        tile.regs = tile.type.baseRegs,
        tile.hidden = true // Hides the tile after randomly rolling it.
        markTileAsModified(tile)
    }

    // Roll Random again but without the chance of being empty
    if(tile.type.ref === "rollRandom_noEmpty") {
        tile.type = TILE_TYPES[randomSingleElementFromWeightedList(tilePool_generalRandom) as TileTypeRef]
        tile.regs = tile.type.baseRegs,
        tile.hidden = true // Hides the tile after randomly rolling it.
        markTileAsModified(tile)
    }

    // Dance Floor tiles roll a random starting tile
    if(tile.type.ref === "dance_floorRandom") {
        tile.type = TILE_TYPES[randomSingleElementFromWeightedList(tilePool_danceFloor) as TileTypeRef]
        markTileAsModified(tile)
    }

    // Desert Minefield has a chance to spawn with a natural landmine
    if(tile.type.ref === "desert_minefield") {
        if (hitChance(0.3)) {
            tile.traps.push({
                type: TRAP_TYPES["landmine_natural"],
                onTile: tile,
                durability: 1,
            })
            markTileAsModified(tile)
        }
    }

    return tile
}