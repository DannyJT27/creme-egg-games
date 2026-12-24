import { generateDiceItemFrame, preconditionEval, waitSeconds } from "../helpers/action-utils/action-utils"
import { accessBotCharReg, accessCharListReg, accessChoiceRegisterIndex, accessCurrentItemOwner, accessCurrentLoopChar, accessCurrentLoopPlayingCard, accessCurrentLoopTile, accessCurrentTurnChar, accessDamageDealtReg, accessDialogueCurrentLine, accessDiceReg, accessDroppedItemsTrapList, accessFullCharList, accessFullDimensionalMapList, accessItemChoiceRegisterItem, accessItemListReg, accessItemNumVals, accessItemReg, accessItemStrVals, accessLastCardPulledReg, accessMinigameResults, accessNumValueReg, accessPlayingCardChoiceReg, accessPlayingCardDeck, accessPlayingCardListReg, accessPrecondItemNumVals, accessPrecondItemReg, accessPrecondItemStrVals, accessRngRangeRegisterVal, accessTileChoiceRegisterTile, accessTileListReg, accessTurnNum } from "../helpers/action-utils/action-register-access"
import { chList_alive, chList_hasInventorySpace, chList_inDimension, chList_notChar, chList_notThisTurn, chList_players, chList_withinDist, chList_xPosGreaterThan, chListSort_furthest, chListSort_randomise, chListTemplate_aliveNearToChar, tlList_adjacent, tlList_inDimension, tlList_notTile, tlList_unlocked, tlList_withinDist, tlList_xPosGreaterThanValue, tlListJoin_addTile, tlListJoin_twoLists } from "../helpers/action-utils/list-filters"
import { runAction_alert, runAction_card, runAction_choice, runAction_choiceItem, runAction_choiceTile, runAction_cleanseCategoryEffects, runAction_cleanseEffect, runAction_overlay, runAction_damage, runAction_editCharDice, runAction_editCharItems, runAction_editDiceModifiers, runAction_editDiceValues, runAction_effect, runAction_endTurn, runAction_heal, runAction_ifElse_chance, runAction_ifElse_charHasEffect, runAction_ifElse_condition, runAction_itemCorrupt, runAction_loadReg_charList, runAction_loadReg_itemList, runAction_loadReg_newDice, runAction_loadReg_numValueReg, runAction_loadReg_rollRangeRng, runAction_loopGen_charList, runAction_loopGen_number, runAction_loopGen_tileList, runAction_maxHealth, runAction_message, runAction_money, runAction_randomItemUse_ACYCLIC, runAction_sound, runAction_teleport, runAction_trap, runAction_varianceFactor, runAction_volumeGlobal, runAction_waitSeconds, runAction_overlayRemoval, runAction_updateSpawn, runAction_job, runAction_loadReg_newItem_ACYCLIC, runAction_shop, runAction_dialogueLine, runAction_dialogueClose, runAction_bot, runAction_editDiceTurns, runAction_minigame, runAction_itemEditRegs, runAction_healthSet, runAction_trapDurabilityDecrement, runAction_event, runAction_tileTypeUpdate, runAction_tileReactivityUpdate, runAction_tileHide, runAction_loadActionsToRunInstantly, runAction_music, runAction_loadReg_tileList, runAction_playingCardReplace, runAction_loadReg_playingCardList, runAction_loopGen_playingCardList, runAction_choicePlayingCard, runAction_playingCardAdd, runAction_discordMessagePlayer, runAction_effectFromWeightedPoolItem_ACYCLIC, runAction_voiceRule, runAction_updateStoreValueNumeric, runAction_insertCharacterToNextTurn, runAction_dimension, runAction_printToConsole } from "../helpers/actions"
import { botSpawnConditions, canDiceHaveModifier, charCanEquipDice, charCanGetItems, charCanOpenTurnShop, charCorruptableItems, charHasEffect, charMaxHP, charRemainingItemSlots, cloneDice, cloneItem, filterUsableItems, getDiceRarity, getDiceTypeStreamlinedWeightedList, getDiceTypeWeightedList, getFullDiceName, isCharAlive, isCharInDimension, isCharInFirst, isCharsCurrentTurn, isItemCorruptable, isUniqueItemPresent_ACYCLIC, randomDiceSelection } from "../helpers/char-utils"
import { getTileDimension, getTileGlobalXPos, tileEuclideanDistance } from "../helpers/map-utils"
import { hitChance, randomMultipleElementsFromBalancedList, randomItemSelectionFromWeightedPool, randomNumberRange, randomShuffleList, randomSingleItemRefFromWeightedPool_ACYCLIC, randomWholeNumberRange, randomSingleElementFromBalancedList, randomSingleElementFromWeightedList, randomModifiersOfFixedCount } from "../helpers/rng"
import { MapDimension, type ItemRarity, type ItemType, type Precondition } from "../types/types"
import { DICE, type DiceModifierRef, type DiceTypeRef } from "./dice"
import { DECK_CARD_MINIMUM, DECK_RANK_TOTAL_MINIMUM, IMMORTAL_MOVEMENT_CAP } from "./game-config"
import { distToTileUnits, tileUnitsToDist } from "./map-tile-layouts"
import { effectPool_negative, effectPool_positive, getFullItemPoolWithBalancedWeightings, getFullItemPoolWithRarityWeightings, getStreamlinedFullItemPoolWithRarityWeightings, itemPool_ror2, itemPool_spectralCards, itemPool_tarotCards, itemPool_terrariaPotions, itemPool_voucher, modifierPool_randomEquippedStreamlined, tilePool_generalRandom } from "./weighted-pools"
import { computeEffectiveValue_chance, computeEffectiveValue_income } from "../helpers/action-utils/action-value-effects"
import { ALL_BOT_CHARS, ALL_DIALOGUE_CHARS } from "./characters"
import { generateNewPlayingCard, getDeckSize, getLowestTotalCardRanks, getNumberOfSuitInDeck } from "../helpers/play-card-utils"
import { minigamePoolGenFromHistory } from "../helpers/minigame-utils"
import { playerTurnsUntilNextMinigame } from "../store/store"

export const ITEM_RARITY_COLOURS: Record<string, string> = {
    common: '#888888',
    uncommon: '#44aa44',
    rare: '#4488ff',
    epic: '#9944cc',
    legendary: '#cc2222',
}
// Guaranteed preconditions
const NO_COND : Precondition = () => preconditionEval(true)
const CANNOT_USE : Precondition = () => preconditionEval(false)

// Items to add:
// hermes boots -> extra movement if pre-effect movement is above a threshold
// banana -> heals a lot, then places a banana trap in front of you
// Plus other commented ideas in the list below
export const ALL_ITEMS = {

    // DEBUG

    test_item: {
        // Used to trigger actions to test them
        ref: "test_item", rarity: "common", info: {name: "Test",
        description: "Launch multi minigame."},
        imgOverride: "pebble",
        cost: 1,
        weightModifier: 0,
        unique: false,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        startDurability: 1,
        actionsOnUse: [
            () => runAction_minigame(
                //[getCharFromId(1), getCharFromId(2), getCharFromId(3), getCharFromRef("mete")], 
                accessFullCharList(),
                accessCurrentItemOwner(), 
                "all_players",
                undefined,
                ["russian_royale_rng", "poker_five", "poker"]
            ),
        ],
    },

    test_item2: {
        // Used to trigger actions to test them
        ref: "test_item2", rarity: "common", info: {name: "?SUPERHELL[Test 2]",
        description: "Triggers specified actions to test them."},
        imgOverride: "pebble_red",
        cost: 1,
        weightModifier: 0,
        unique: false,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        startDurability: 1,
        actionsOnUse: [
            //() => runAction_bot("something", getTileFromId(5)),

            //() => runAction_diagnosis("RNG", "unfit"),

            //() => runAction_card("curse", true, true, [], "scavenger"),

            () => runAction_dimension(accessCurrentItemOwner(), MapDimension.end),

            //() => runAction_event("amazon"),

            //() => runAction_teleport(accessCurrentItemOwner(), 0, false, "teleport", getTileFromId(742))

            //() => runAction_updateStoreValue(playEndingCutsceneForCharacter, accessCurrentTurnChar()), // Triggers ending sequence

            //() => runAction_minigame([accessCurrentItemOwner()], accessCurrentItemOwner(), "solo", undefined, minigamePoolGenFromHistory("solo")),

            //() => runAction_effect(accessCurrentItemOwner(), "directionally_challenged", {}, {numRegs: {divisor: 1}}, -1),
        ],
    },

    test_item3: {
        // Used to trigger actions to test them
        ref: "test_item3", rarity: "uncommon", info: {name: "?ICE[Test 3]",
        description: "10 events."},
        imgOverride: "pebble_ice",
        cost: 1,
        weightModifier: 0,
        unique: false,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        startDurability: 1,
        actionsOnUse: [
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
            () => runAction_event(),
        ],
    },

    tp_everyone: {
        ref: "tp_everyone", rarity: "epic", info: {name: "?CHAOS[TP EVERYONE]",
        description: "Sends everyone to completely random tiles."},
        imgOverride: "chorus_fruit",
        cost: 1,
        weightModifier: 0,
        unique: false,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        startDurability: 1,
        actionsOnUse: [
            () => runAction_sound("teleport", 1, 1),
            () => runAction_loopGen_charList(accessFullCharList(), 1),
            // LOOP v
                () => runAction_teleport(
                    accessCurrentLoopChar(), 0, false, "teleport", 
                    //randomSingleElementFromBalancedList(tlList_notTile(accessCurrentLoopChar().onTile))
                    accessFullDimensionalMapList()[3][0].tileList[0]
                )
        ],
    },

    d_stick: {
        // Placeholder item for debugging
        ref: "d_stick", rarity: "legendary", info: {name: "?RAINBOW[Stick]",
        description: "Does absolutely nothing. Only appears if a bug has occured.", quip: "It's not a ?CREME[Creme Egg Event] without something going wrong..."},
        imgOverride: "stick",
        cost: 1,
        weightModifier: 0,
        unique: false,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        startDurability: 1,
        actionsOnUse: [],
    },

    // DICE

    dice_random: {
        // Missing data is overrided by rolled dice type. This item acts as a wrapper for the dice
        ref: "dice_random", rarity: "dice", info: {name: "",
        description: "",},
        cost: 0,
        weightModifier: 0,
        unique: false,
        regs: {},
        numRegRngs: {}, // This prevents dice from being corrupted, which is ok. Don't really want to bother with that.
        useCondition: () => preconditionEval(
            charCanEquipDice(accessCurrentItemOwner()) ||
            (accessPrecondItemReg().diceRef ?? accessCurrentItemOwner().dice[0]).modifiers.includes("negative") // Negative dice can be used no matter what
        ),
        startDurability: 1, // Item is consumed upon equipping the dice
        actionsOnUse: [
            () => runAction_sound("movementfx", 0.5, 1.5),
            () => runAction_alert(
                "Dice equipped!",
                {cols: [ITEM_RARITY_COLOURS[getDiceRarity((accessItemReg().diceRef ?? {type: DICE["d6"],values: [1,2,3,4,5,6],turnsLeft:1,modifiers:[]}).type.ref as DiceTypeRef)]], dir: 0},
                true,
                generateDiceItemFrame((accessItemReg().diceRef ?? {type: DICE["d6"],values: [1,2,3,4,5,6],turnsLeft:1,modifiers:[]}))
            ),
            () => runAction_editCharDice(
                accessCurrentItemOwner(), 
                // Will always have a .diceRef, but TS can't detect that, hence the default D6 'just in case'
                accessItemReg().diceRef ?? {type: DICE["d6"],values: [1,2,3,4,5,6],turnsLeft:1,modifiers:[]}, 
                false, 
                false, 
                true // Prevents message from being displayed since the player knows what Dice they equipped already
            ),
        ]
    },

    // STARTER BAG

    starter_bag: {
        // Appearance:
        ref: "starter_bag", rarity: "common", info: {name: "?SPAWN[Starter Bag]",
        description: "Gain $nreg_items random ?COMMON[Common] Items and a random Dice."},

        // Shop Details:
        cost: 12, weightModifier: 0, // Given on start only
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {items: 2}},
        numRegRngs: {
            items: {min: 1, max: 5},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loopGen_number(accessItemNumVals().items, 3),
            // LOOP v
                () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["epic", "legendary", "rare", 'uncommon'])), {}, false),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
            () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
            () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeWeightedList()), "random"),
            () => runAction_loadReg_newItem_ACYCLIC("dice_random", {}, hitChance(computeEffectiveValue_chance(accessNumValueReg(), accessCurrentItemOwner())), accessDiceReg()),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    // COMMON

    apple: {
        // Appearance:
        ref: "apple", rarity: "common", info: {name: "Apple",
        description: "?HEAL[Heal $nreg_heal HP]. ?CHANCE[$nreg_chance% Chance] to take ?DMG[30 Damage] due to cyanide poisoning."},

        // Shop Details:
        cost: 2, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 6,
        regs: {numRegs: {heal: 1, chance: 0.03}},
        numRegRngs: {
            startDurability: {min: 2, max: 10},
            heal: {min: 1, max: 2},
            chance: {min: 0.1, max: 0.3, luck: 1, dec: 2},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth < charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("eat", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal ?? 1),
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance, 1),
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), 30, "$name ?DEEPRED[suffered a doctor's fate]."),
        ],
    },

    bandages: {
        // Appearance:
        ref: "bandages", rarity: "common", info: {name: "Bandages",
        description: "?HEAL[Heal $nreg_heal HP]. Can only be used below ?HEALTH[75% Max Health]."},

        // Shop Details:
        cost: 8, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {numRegs: {heal: 2}},
        numRegRngs: {
            startDurability: {min: 1, max: 12, luck: -1},
            heal: {min: 1, max: 20, luck: -1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth / charMaxHP(accessCurrentItemOwner()) <= 0.75),
        actionsOnUse: [
            () => runAction_sound("heal", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal ?? 1)
        ],
    },

    bison_steak: {
        // Appearance:
        ref: "bison_steak", rarity: "common", info: {name: "Bison Steak",
        description: "Increase your ?HEALTH[Max Health] by $nreg_increase. Lasts until your next ?DEEPRED[death]."},

        // Shop Details:
        cost: 8, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 2}},
        numRegRngs: {
            increase: {min: 1, max: 20, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("eat", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "t_max_health_increase", {
                name: "Bison Steak Buff",
                quip: "Not very juicy or buttery."
            }, {
                numRegs: {increase: accessItemNumVals().increase}
            }, -1, false)
        ],
    },

    blindfold: {
        // Appearance:
        ref: "blindfold", rarity: "common", info: {name: "Blindfold",
        description: "Blind yourself for ?TURN[$nreg_turns Turns].",
        quip: "Not sure why you would do this."},

        // Shop Details:
        cost: 3, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {numRegs: {turns: 3}},
        numRegRngs: {
            startDurability: {min: 1, max: 12, luck: -1},
            turns: {min: 1, max: 10},
        },
        useCondition: () => preconditionEval(accessCurrentTurnChar().player), // Bots shouldn't be blinded
        actionsOnUse: [
            () => runAction_sound("whoosh_small", 1, 2.5),
            () => runAction_effect(accessCurrentItemOwner(), "blindness", {}, {}, accessItemNumVals().turns),
            () => runAction_overlay("blindness", "#000000", 1, 250, 0, 0, true),
        ],
    },

    bungus: {
        // Appearance:
        ref: "bungus", rarity: "common", info: {name: "Bungus",
        description: "?HEAL[Heal $nreg_heal Health], then ?TURN[end this Turn early]."},

        // Shop Details:
        cost: 19, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {
            numRegs: {heal: 8},
            boolRegs: {turnEnding: true} // Filtered out in RNG picks
        },
        numRegRngs: {
            startDurability: {min: 1, max: 10, luck: -1},
            heal: {min: 1, max: 20, luck: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("heal", 0.8, 0.8),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal),
            () => runAction_endTurn(),
        ],
    },

    cubic: {
        // Appearance:
        ref: "cubic", rarity: "common", info: {name: "Cubic Silhouette",
        description: "Equip a random Dice which lasts ?TURN[$nreg_turns Turns].",       
        quip: "The Dice can potentially have random modifiers."},

        // Shop Details:
        cost: 16, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 5}},
        numRegRngs: {
            turns: {min: 2, max: 20, luck: -1},
        },
        useCondition: () => preconditionEval(charCanEquipDice(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("movementfx", 0.5, 1.5),
            () => runAction_alert("Dice equipped!", {cols: ['#ffffff', '#ac9ab4'], dir: 77}),
            () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList()), "random", accessItemNumVals().turns),
            () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg()),
        ],
    },

    dangersense_potion: {
        // Appearance:
        ref: "dangersense_potion", rarity: "common", info: {name: "Dangersense Potion",
        description: "Gain the ?TRAP[Dangersense] Effect for ?TURN[$nreg_turns Turns]. Whilst active, Tiles with dangerous ?TRAP[Traps] are highlighted in red." + 
        "\nAlso highlights brittle ?GLASS[Glass Bridge] Tiles if the relevant Map Section is present."},

        // Shop Details:
        cost: 15, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 5}},
        numRegRngs: {
            turns: {min: 2, max: 12},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "dangersense", {}, {}, accessItemNumVals().turns),
        ],
    },

    evil_blindfold: {
        // Appearance:
        ref: "evil_blindfold", rarity: "common", info: {name: "?EVIL[Anti]-Blindfold",
        description: "Cure yourself of Blindness.",
        quip: "... so who's gonna tell 'em?"},

        // Shop Details:
        cost: 9, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().statusEffects.some(e => e.type.ref === "blindness")),
        actionsOnUse: [
            () => runAction_cleanseEffect(accessCurrentItemOwner(), "blindness"),
            () => runAction_overlayRemoval("blindness")
        ],
    },

    heart_fragment: {
        // Appearance:
        ref: "heart_fragment", rarity: "common", info: {name: "?SUPERHELL[Fragment of You]",
        description: "?LEGENDARY[Cannot be Dropped or] ?MONEY[Sold]. Whilst held, you get ?MOVE[-10% Turn Movement] and take ?DMG[2 Non-Lethal Damage] at the ?TURN[end of your Turn].\nOn use, take ?DMG[99 Damage]."},

        // Shop Details:
        cost: 1, weightModifier: 0, // Non shop item
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {boolRegs: {cannotDrop: true, cannotSell: true}},
        numRegRngs: {},
        useCondition: () => preconditionEval(isCharInDimension(accessCurrentItemOwner(), MapDimension.overworld) || isCharInDimension(accessCurrentItemOwner(), MapDimension.end)),
        actionsOnUse: [
            () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), 99, "$name's heart was truly ?DEEPRED[broken].", {sfx: "glass", vol: 0.6}),
        ],
        actionsOnTurnEnd: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 2, "$name's heart was broken early?", undefined, true),
        ]
    },

    high_octane_stimulants: {
        // Appearance:
        ref: "high_octane_stimulants", rarity: "common", info: {name: "High-Octane Stimulants",
        description: "Take ?DMG[$nreg_damage Damage]. Gain ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] for ?TURN[$nreg_turns Turn]. Effect cannot be stacked.",
        quip: "\"By the time you see me coming...\""},
        imgOverride: "stim",

        // Shop Details:
        cost: 8, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {numRegs: {damage: 2, movementIncrease: 0.3, turns: 1}},
        numRegRngs: {
            startDurability: {min: 1, max: 10, luck: -1},
            damage: {min: 1, max: 10},
            movementIncrease: {min: 0.01, max: 1.49, dec: 2, luck: -2},
            turn: {min: 1, max: 4, luck: -2},
        },
        useCondition: () => preconditionEval(
            // Checks for the user not already having an effect with the name "Octane Stim"
            accessCurrentItemOwner().statusEffects.filter(e => e.type.info.name === "Octane Stim").length === 0
        ),
        actionsOnUse: [
            () => runAction_overlay("octane", "#69a32e", 0.8, 10, 10, 2000),
            () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), accessItemNumVals().damage ?? 2, "$name ?DEEPRED[didn't see it coming]."),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", 
                {name: "Octane Stim", quip: "\"Run fast. Hit fast. Win fast.\"", colourOverride: '#6ee06e'},
                {numRegs: {increase: accessItemNumVals().movementIncrease ?? 0.3}},
                accessItemNumVals().turns ?? 1,
            ),
        ],
    },

    job_application: {
        // Appearance:
        ref: "job_application", rarity: "common", info: {name: "?JOB[Job] Application",
        description: "Roll a new random ?JOB[Job].",
        quip: "Trigger warning."},

        // Shop Details:
        cost: 10, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentTurnChar().player), // Bots can't get jobs
        actionsOnUse: [
            () => runAction_sound("ding", 0.8, 0.8),
            () => runAction_job(accessCurrentTurnChar()),
        ],
    },

    legos: {
        // Appearance:
        ref: "legos", rarity: "common", info: {name: "Legos",
        description: "Place a Legos ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe Legos ?TRAP[Trap] deals ?NRANGE[(0 -> 2)] ?DMG[Damage] when walked over, and lasts ?TURN[$nreg_durability Uses]."},

        // Shop Details:
        cost: 17, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 5, durability: 3}},
        numRegRngs: {
            distance: {min: 1, max: 20, dec: 1, luck: 1},
            durability: {min: 2, max: 7, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Legos Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("legos", accessTileChoiceRegisterTile(), accessCurrentItemOwner(), {}, accessItemNumVals().durability)
        ],
    },

    lesser_healing_potion: {
        // Appearance:
        ref: "lesser_healing_potion", rarity: "common", info: {name: "?HEALTH[Lesser Healing Potion]",
        description: "?HEAL[Heal $nreg_heal HP]. After that, gain the ?SUPERHELL[Potion Sickness] Effect for ?TURN[$nreg_turns Turns], reducing all ?HEAL[Healing] by $nreg_sicknessReduction%."},

        // Shop Details:
        cost: 4, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 10, turns: 3, sicknessReduction: 0.9}},
        numRegRngs: {
            heal: {min: 8, max: 16},
            turns: {min: 2, max: 5, luck: -1},
            sicknessReduction: {min: 0.7, max: 0.99, luck: -1, dec: 2},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth < charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_sound("heal", 0.5, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal),
            () => runAction_effect(accessCurrentItemOwner(), "t_healing_decrease_modifier", {
                name: "?SUPERHELL[Potion Sickness]",
                imgOverride: "potion_sickness",
            }, {
                numRegs: {percentDecrease: accessItemNumVals().sicknessReduction}
            }, accessItemNumVals().turns)
        ],
    },

    meal_deal: {
        // Appearance:
        ref: "meal_deal", rarity: "common", info: {name: "Meal Deal Sandwich",
        description: "?HEAL[Heal $nreg_heal HP]."},

        // Shop Details:
        cost: 3.4, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 2,
        regs: {numRegs: {heal: 5}},
        numRegRngs: {
            startDurability: {min: 1, max: 10, luck: -1},
            heal: {min: 1, max: 15},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth < charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("eat", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal ?? 1)
        ],
    },

    medkit: {
        // Appearance:
        ref: "medkit", rarity: "common", info: {name: "Medkit",
        description: "?HEAL[Heal] to ?HEALTH[full Health] on the ?TURN[start of your next turn]."},

        // Shop Details:
        cost: 10, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("whoosh", 0.6, 1.8),
            () => runAction_effect(accessCurrentItemOwner(), "t_heal_fixed_on_turn_start", {
                name: "Medkit",
                description: "?HEAL[Heal] to ?HEALTH[full Health] on the ?TURN[start of your next turn].",
                colourOverride: "#a5ada1",
                hidden: true,
            }, {numRegs: {heal: charMaxHP(accessCurrentItemOwner())}}, 2, false),
        ],
    },

    pager: {
        // Appearance:
        ref: "pager", rarity: "common", info: {name: "Pager",
        description: "Choose another Player to send a ?GRAY[distracting image to].",
        quip: "All about the mental game."},

        // Shop Details:
        cost: 3.1, weightModifier: 0.05, // Joke item that shouldn't be too common
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chList_players(true, chList_notChar(accessCurrentItemOwner()))),
            () => runAction_choice("Choose a character to deliver your message to.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("ding", 0.5, 1.8),
            () => runAction_discordMessagePlayer(
                accessCharListReg()[accessChoiceRegisterIndex()], 
                "***Receiving incoming message . . .***", 
                false,
                "./src/assets/other/pagers/" + randomWholeNumberRange(1, 4) + ".png"
            )
        ],
    },

    pebble: {
        // Appearance:
        ref: "pebble", rarity: "common", info: {name: "Pebble",
        description: "Deal ?DMG[$nreg_damage Damage] to a chosen character within ?DIST[$nreg_distance ETu]."},

        // Shop Details:
        cost: 2, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 1, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            damage: {min: 1, max: 20, luck: -1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[hit by a pebble] thrown by $culprit."),
        ],
    },

    pebble_blue: {
        // Appearance:
        ref: "pebble_blue", rarity: "common", info: {name: "Blue Pebble",
        description: "?OHEAL[Overheal $nreg_heal HP] for a chosen character within ?DIST[$nreg_distance ETu]."},

        // Shop Details:
        cost: 7, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 1, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            heal: {min: 1, max: 20, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)),
            () => runAction_choice("Choose a character to throw your Green Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("heal", 0.5, 1.8),
            () => runAction_heal(accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().heal ?? 1, true)
        ],
    },

    pebble_gold: {
        // Appearance:
        ref: "pebble_gold", rarity: "common", info: {name: "Gold Pebble",
        description: "Give ?MONEY[$$nreg_money] to a chosen character within ?DIST[$nreg_distance ETu]."},

        // Shop Details:
        cost: 6, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {money: 10, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            money: {min: 1, max: 200, luck: -3},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)),
            () => runAction_choice("Choose a character to throw your Gold Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("money", 0.7, 1),
            () => runAction_money(accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().money),
        ],
    },
    
    pebble_green: {
        // Appearance:
        ref: "pebble_green", rarity: "common", info: {name: "Green Pebble",
        description: "?HEAL[Heal $nreg_heal HP] for a chosen character within ?DIST[$nreg_distance ETu]."},

        // Shop Details:
        cost: 3, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 1, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            heal: {min: 1, max: 20, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)),
            () => runAction_choice("Choose a character to throw your Green Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("heal", 0.7, 1),
            () => runAction_heal(accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().heal),
        ],
    },

    riff_raff: {
        // Appearance:
        ref: "riff_raff", rarity: "common", info: {name: "Riff-Raff",
        description: "Gain $nreg_items random ?COMMON[Common] Items."},

        // Shop Details:
        cost: 6, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {items: 2}},
        numRegRngs: {
            items: {min: 2, max: 6, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loopGen_number(accessItemNumVals().items ?? 2, 3),
            // LOOP v
                () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["epic", "legendary", "rare", 'uncommon'])), {}, hitChance(computeEffectiveValue_chance(accessNumValueReg(), accessCurrentItemOwner()))),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    roll_of_pennies: {
        // Appearance:
        ref: "roll_of_pennies", rarity: "common", info: {name: "Roll of Pennies",
        description: "Gain the ?DEEPRED[Blood Money] Effect for ?TURN[$nreg_turns Turns].\nWhenever you take ?DMG[Damage], you will gain ?MONEY[Money] equal to $nreg_mult times the amount of ?HEALTH[Health lost]*.",
        quip: "*For example, if you take ?DMG[999 Damage] but you were only on ?HEALTH[10 Health], it will only count the ?DMG[10 Damage]."},

        // Shop Details:
        cost: 9, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 3, mult: 3}},
        numRegRngs: {
            turns: {min: 2, max: 20, luck: -2},
            mult: {min: 1, max: 10, dec: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("money", 0.6, 1.8),
            () => runAction_effect(accessCurrentItemOwner(), "blood_money", {}, {numRegs: {mult: accessItemNumVals().mult}}, accessItemNumVals().turns ?? 3)
        ],
    },

    ruler: {
        // Appearance:
        ref: "ruler", rarity: "common", info: {name: "Ruler",
        description: "Choose a Tile within ?DIST[$nreg_distance ETu] to get its precise distance from you."},

        // Shop Details:
        cost: 4, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {numRegs: {distance: 100}},
        numRegRngs: {
            distance: {min: 50, max: 150},
            startDurability: {min: 2, max: 20, luck: -1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().player),
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to see how far it is", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance))),
            () => runAction_message("That Tile is ?DIST[" + (Math.round(100 * distToTileUnits(tileEuclideanDistance(accessTileChoiceRegisterTile(), accessCurrentItemOwner().onTile))) / 100) + " ETu] away.\n\nMake sure you remember that because it's not noted down anywhere.")
        ],
    },

    sand: {
        // Appearance:
        ref: "sand", rarity: "common", info: {name: "Pile of Sand",
        description: "?MOVE[-$nreg_movementDecrease% Turn Movement] whilst held."},

        // Shop Details:
        cost: 0.2, weightModifier: 0, // Not a shop item
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementDecrease: 0.15}},
        numRegRngs: {
            movementDecrease: {min: 0.35, max: 0.95, luck: 1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            // Does nothing beyond being consumed
        ],
        // Presence is used in computeEffectiveValue_movement
    },

    shield_cell: {
        // Appearance:
        ref: "shield_cell", rarity: "common", info: {name: "Shield Cell",
        description: "?OHEAL[Overheal $nreg_heal HP]."},

        // Shop Details:
        cost: 10, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 3}},
        numRegRngs: {
            heal: {min: 1, max: 30, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("heal", 0.5, 1.8),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal ?? 1, true)
        ],
    },

    smoke_grenade: {
        // Appearance:
        ref: "smoke_grenade", rarity: "common", info: {name: "?GRAY[Smoke] Grenade",
        description: "Choose a Tile within ?DIST[$nreg_distance ETu]. Every Tile within a ?DIST[$nreg_radius ETu] radius of it becomes ?BATHBOMB[Hidden] until stepped on."},

        // Shop Details:
        cost: 30, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 20, radius: 4}},
        numRegRngs: {
            distance: {min: 5, max: 40, dec: 1},
            radius: {min: 2, max: 9},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to throw your ?GRAY[Smoke] Grenade at.", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("smoke", 0.5, randomNumberRange(0.8, 1.2)),
            () => runAction_loopGen_tileList(tlList_unlocked(true, tlList_withinDist(accessTileChoiceRegisterTile(), tileUnitsToDist(accessItemNumVals().radius ?? 3) + 10)), 1),
            // LOOP v
                () => runAction_tileHide(accessCurrentLoopTile()),
            () => runAction_tileReactivityUpdate(),
        ],
    },

    terraria_chest: {
        // Appearance:
        ref: "terraria_chest", rarity: "common", info: {name: "Chest",
        description: "Gain a random ?OHEAL[Terraria] Potion Item and ?MONEY[$(]?NRANGE[(100 -> 200)] / 100?MONEY[)].",
        quip: "...with a ?CHANCE[small chance] of a ?DMG[slightly different outcome]."},

        // Shop Details:
        cost: 1.5, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_ifElse_chance(accessCurrentItemOwner(), 0.1, 3, 5),
            // TRUE v
                () => runAction_sound("explosion", 0.6, 0.8),
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), 30, "$name opened a ?DEEPRED[Dead Man's Chest]."),
                () => runAction_message("Upon opening the Chest, the ground beneath you exploded. You took ?DMG[30 Damage]."),
            // FALSE v
                () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
                () => runAction_loadReg_rollRangeRng(accessCurrentItemOwner(), 100, 200, 1),
                () => runAction_money(accessCurrentItemOwner(), accessRngRangeRegisterVal() / 100),
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(itemPool_terrariaPotions)),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    the_emperor: {
        // Appearance:
        ref: "the_emperor", rarity: "common", info: {name: "The Emperor",
        description: "Gain $nreg_items random ?TAROT[Tarot Card] Items."},

        // Shop Details:
        cost: 20, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {items: 2}
        },
        numRegRngs: {
            items: {min: 3, max: 5},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loopGen_number(accessItemNumVals().items, 3),
            // LOOP v
                () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(itemPool_tarotCards)),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    the_solo: {
        // Appearance:
        ref: "the_solo", rarity: "common", info: {name: "The ?VOICE[Solo]",
        description: "Pull a new ?VOICE[Voice Rule]. The ?TURN[duration] will be reset like usual.",
        quip: "Maybe you absolutely despise the one you currently have?"},
        imgOverride: "microphone_single",

        // Shop Details:
        cost: 6, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().player),
        actionsOnUse: [
            () => runAction_card("voice"),
        ],
    },

    tri_tip_dagger: {
        // Appearance:
        ref: "tri_tip_dagger", rarity: "common", info: {name: "Tri-Tip Dagger",
        description: "Inflict ?DEEPRED[Bleeding] on a chosen character within ?DIST[$nreg_distance ETu] for ?TURN[$nreg_duration Turns], dealing ?DMG[$nreg_damage Damage] to them at the ?TURN[end of their Turn]."},

        // Shop Details:
        cost: 14, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 1, duration: 5, distance: 15}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            damage: {min: 1, max: 3},
            duration: {min: 1, max: 8, luck: -1}, // Counteracts guaranteed not-lower damage
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can use on yourself
            () => runAction_choice("Choose a character to prick with your Tri-Tip Dagger.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("knife_stab", 0.3, 2.5),
            () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "t_damage_fixed_on_turn_end", {
                name: "?DEEPRED[Bleeding]",
            }, {
                numRegs: {damage: accessItemNumVals().damage},
            }, accessItemNumVals().duration),
        ],
    },

    queens_gland: {
        // Appearance:
        ref: "queens_gland", rarity: "common", info: {name: "Queen's Gland",
        description: "?METAL[Summon] a Beetle Guard with $nreg_diceCount D$nreg_diceRange's that does ?DEEPRED[nothing of use] and perishes after ?TURN[$nreg_turns Turns].",
        quip: "It's just like the actual game."},

        // Shop Details:
        cost: 17, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {diceCount: 2, diceRange: 4, turns: 5}},
        numRegRngs: {
            diceCount: {min: 2, max: 6, luck: -1},
            diceRange: {min: 2, max: 10, luck: 2}, // Fine to be higher since its on the bot
            turns: {min: 3, max: 10, luck: -1},
        },
        useCondition: () => preconditionEval(
            accessCurrentItemOwner().onTile.prevTiles[0] && 
            tileEuclideanDistance(accessCurrentItemOwner().onTile.prevTiles[0], accessCurrentItemOwner().onTile) < 400 &&
            botSpawnConditions(accessCurrentItemOwner())
        ),
        actionsOnUse: [
            () => runAction_sound("beetle", 0.5, 1),
            () => runAction_bot("beetle_guard", accessCurrentItemOwner().onTile.prevTiles[0]),
            () => runAction_loopGen_number(accessItemNumVals().diceCount ?? 2, 2),
            // LOOP v
                () => runAction_loadReg_newDice(("d" + accessItemNumVals().diceRange) as DiceTypeRef, ["eternal"], 1),
                () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
            () => runAction_loadReg_newItem_ACYCLIC("pebble"), // Secret funny
            () => runAction_editCharItems(accessBotCharReg(), accessItemReg(), false, true),
            () => runAction_effect(accessBotCharReg(), "bot_perishable", {}, {}, accessItemNumVals().turns ?? 5, false, true),
        ],
    },

    unlabelled_potion: {
        // Appearance:
        ref: "unlabelled_potion", rarity: "common", info: {name: "Unlabelled Concoction",
        description: "Gain a random Status Effect that last ?TURN[$nreg_turns Turns]. It has a ?CHANCE[$nreg_chance% Chance] of being negative, otherwise being positive."},

        // Shop Details:
        cost: 10, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 3, chance: 0.5}},
        numRegRngs: {
            turns: {min: 2, max: 6},
            chance: {min: 0.2, max: 0.8, luck: 1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance, 1, 1),
            // TRUE v
                () => runAction_effectFromWeightedPoolItem_ACYCLIC(
                    accessCurrentItemOwner(),
                    randomSingleElementFromWeightedList(effectPool_negative),
                    accessItemNumVals().turns
                ),
            // FALSE v
                () => runAction_effectFromWeightedPoolItem_ACYCLIC(
                    accessCurrentItemOwner(),
                    randomSingleElementFromWeightedList(effectPool_positive),
                    accessItemNumVals().turns
                ),
            
        ],
    },

    water_bottle: {
        // Appearance:
        ref: "water_bottle", rarity: "common", info: {name: "Water Bottle",
        description: "Stay hydrated."},

        // Shop Details:
        cost: 1, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
        ],
    },

    yin_yang_coin: {
        // Appearance:
        ref: "yin_yang_coin", rarity: "common", info: {name: "Yin and Yang Coin",
        description: "Permanently increase your ?NRANGE[Variance Factor] by $nreg_variance.\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
        quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)"},
        imgOverride: "yinyang",

        // Shop Details:
        cost: 3, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {variance: 1}},
        numRegRngs: {
            variance: {min: 2, max: 15, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_varianceFactor(accessCurrentItemOwner(), accessItemNumVals().variance),
            () => runAction_sound("mult", 0.5, 2),
        ],
    },

    // UNCOMMON

    aura: {
        // Appearance:
        ref: "aura", rarity: "uncommon", info: {name: "Aura",
        description: "Apply a random Modifier (from a subset of possible options) to a random custom Dice that you currently have equipped.",
        quip: "(Default D6 doesn't count)"},

        // Shop Details:
        cost: 23, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(
            // This code ensures that the user has a custom dice which is missing at least one modifier that this item can give
            accessCurrentItemOwner().dice.filter(d => modifierPool_randomEquippedStreamlined.some(m => canDiceHaveModifier(d, m.item as DiceModifierRef))).length > 1
        ),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 1.3),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(1, accessCurrentItemOwner().dice.filter(d => modifierPool_randomEquippedStreamlined.some(m => canDiceHaveModifier(d, m.item as DiceModifierRef))).length - 1)),
            () => runAction_editDiceModifiers(
                accessCurrentItemOwner().dice.filter(d => modifierPool_randomEquippedStreamlined.some(m => canDiceHaveModifier(d, m.item as DiceModifierRef)))[accessNumValueReg()], 
                [randomSingleElementFromWeightedList(modifierPool_randomEquippedStreamlined.filter(i => canDiceHaveModifier(accessCurrentItemOwner().dice.filter(d => modifierPool_randomEquippedStreamlined.some(m => canDiceHaveModifier(d, m.item as DiceModifierRef)))[accessNumValueReg()], i.item as DiceModifierRef))) as DiceModifierRef]),
            // The abhorrent code above ensures that there is always a modifier added by filtering out modifiers that are invalid
        ],
    },

    blue_shell: {
        // Appearance:
        ref: "blue_shell", rarity: "uncommon", info: {name: "Blue Shell",
        description: "Deal ?DMG[$nreg_damage Damage] to the character in ?GOLDEN[first place] (within your Dimension)."},

        // Shop Details:
        cost: 25, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 4}},
        numRegRngs: {
            damage: {min: 1, max: 9},
        },
        useCondition: () => preconditionEval(!isCharInFirst(accessCurrentTurnChar())),
        actionsOnUse: [
            () => runAction_loadReg_charList(
                    chListSort_furthest(                                    // ^ Sort by distance
                        chListSort_randomise(                                   // ^ Randomise order
                            chList_inDimension(getTileDimension(accessCurrentTurnChar().onTile), true)))),  // Get list of players in same dimension as currentTurnChar
            () => runAction_sound("whoosh", 0.5, 2.5),
            () => runAction_waitSeconds(0.1),
            () => runAction_damage(accessCurrentTurnChar(), accessCharListReg()[0], accessItemNumVals().damage, "$name's was ?DEEPRED[crushed] by $culprit's Blue Shell."),
        ],
    },

    bootstraps: {
        // Appearance:
        ref: "bootstraps", rarity: "uncommon", info: {name: "Bootstraps",
        description: "Gain ?MOVE[+$nreg_movement Movement] for ?TURN[this Turn] per digit in your ?MONEY[Money] (excluding decimals).",
        quip: "No, the minus sign doesn't count either."},

        // Shop Details:
        cost: 18, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movement: 2}},
        numRegRngs: {
            movement: {min: 1, max: 4},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("mult", 0.6, 1.2),
            () => runAction_loopGen_number(String(Math.round(Math.abs(accessCurrentItemOwner().money))).length, 1),
            // LOOP v
                () => runAction_effect(accessCurrentItemOwner(), "t_movement_increase_flat", {
                    name: "Bootstraps",
                    colourOverride: "#c3915e",
                }, {
                    numRegs: {increase: accessItemNumVals().movement}
                }),
        ],
    },

    butterfly_effect: {
        // Appearance:
        ref: "butterfly_effect", rarity: "uncommon", info: {name: "Butterfly Effect",
        description: "Place a Butterfly Effect ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe Butterfly Effect ?TRAP[Trap] deals ?DMG[$nreg_damage Damage] to a random other character when walked over, and lasts ?TURN[$nreg_durability Uses]."},
        imgOverride: "butterfly",

        // Shop Details:
        cost: 21, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 5, damage: 7, durability: 7}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            damage: {min: 1, max: 30, luck: -2},
            durability: {min: 1, max: 15},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Butterfly Effect Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("butterfly_effect", accessTileChoiceRegisterTile(), accessCurrentItemOwner(), {numRegs: {damage: accessItemNumVals().damage}}, accessItemNumVals().durability)
        ],
    },

    crow: {
        // Appearance:
        ref: "crow", rarity: "uncommon", info: {name: "Friendly Crow",
        description: "Collect a random ?RARE[Item] currently ?TRAP[dropped on the floor]."},

        // Shop Details:
        cost: 10, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessDroppedItemsTrapList().length > 0 && charCanGetItems(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_printToConsole(accessDroppedItemsTrapList().map(t => t.type.ref + " on tile " + t.onTile.tileId).join(", ")),
            () => runAction_sound("crow", 0.5, randomNumberRange(0.8, 0.9)),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessDroppedItemsTrapList().length - 1)), // Choose random Trap
            () => runAction_message("The Crow returned with a present.", undefined, accessDroppedItemsTrapList()[accessNumValueReg()].itemRef),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessDroppedItemsTrapList()[accessNumValueReg()].itemRef, false, true),
            () => runAction_trapDurabilityDecrement(accessDroppedItemsTrapList()[accessNumValueReg()]), // Destroys trap and cleans up
        ],
    },

    ds_lite: {
        // Appearance:
        ref: "ds_lite", rarity: "uncommon", info: {name: "DS Lite",
        description: "Play a ?SOLO[Solo Minigame] (choose from 3 options).\nIf you win, gain ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] for ?TURN[$nreg_turns Turns]."},

        // Shop Details:
        cost: 39.99, weightModifier: 0.5,
        unique: true, // Annoying random item + annoying to spam

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementIncrease: 0.7, turns: 2}},
        numRegRngs: {
            movementIncrease: {min: 0.3, max: 1.4, luck: 1, dec: 2},
            turns: {min: 2, max: 5, luck: -2},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().player),
        actionsOnUse: [
            () => runAction_minigame([accessCurrentTurnChar()], accessCurrentTurnChar(), "solo", undefined, minigamePoolGenFromHistory("solo")),
                () => runAction_waitSeconds(0.2),
                () => runAction_ifElse_condition((accessMinigameResults()[0].score ?? 0) > 0, 3, 2),
                // TRUE v
                    () => runAction_sound("win", 0.5, 1.1),
                    () => runAction_message("You won the ?SOLO[Minigame]!"),
                    () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", {
                        name: "?SOLO[Solo Minigame Victor]",
                        colourOverride: "#1fe69a",
                    }, {
                        numRegs: {increase: accessItemNumVals().movementIncrease}
                    }, accessItemNumVals().turns),
                // FALSE v
                    () => runAction_sound("fail", 0.8, 0.8),
                    () => runAction_message("You lost the ?SOLO[Minigame]. No boost for you :("),
        ],
    },

    flipped_card: {
        // Appearance:
        ref: "flipped_card", rarity: "uncommon", info: {name: "Flipped Card",
        description: "Draw a random Playing Card from the ?DECK[Custom Deck], then for each possible rank = ?ORANGE[X]:" + 
        "\n?HEARTS[Hearts] - ?HEAL[Heal] ?ORANGE[X] ?HEAL[HP] (?DMG[Damage if negative])." + 
        "\n?SPADES[Spades] - Take ?ORANGE[X] ?DMG[Damage] (?HEAL[Heal if negative])." + 
        "\n?DIAMONDS[Diamonds] - +?MONEY[$(]?ORANGE[X] ?MONEY[* 5)]." + 
        "\n?CLUBS[Clubs] - Increase your ?NRANGE[Variance Factor] by ?CHAOS[(|]?ORANGE[X]?CHAOS[| / 2)]." + 
        "\n?CSHRINE[Other Suits] - Gain a random positive Status Effect that lasts ?TURN[(|]?ORANGE[X]?TURN[| / 2) Turns (min. 1)]."},

        // Shop Details:
        cost: 13.13, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("card_flip", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_loadReg_playingCardList([randomSingleElementFromBalancedList(accessPlayingCardDeck())]),
            () => runAction_choicePlayingCard("You've drawn this card.", accessPlayingCardListReg()),
            () => runAction_loadReg_numValueReg(0),
            () => runAction_loopGen_number(accessPlayingCardChoiceReg().values.length, 19),
            // LOOP v
                // Long if-else chain for each suit because try-catch isn't an action
                () => runAction_ifElse_condition(accessPlayingCardChoiceReg().suit === "hearts", 4, 12),
                // TRUE v
                    // HEARTS - Heal, with Damage for negative
                    () => runAction_ifElse_condition(accessPlayingCardChoiceReg().values[accessNumValueReg()] < 0, 1, 2),
                    // TRUE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.ceil(-1 * accessPlayingCardChoiceReg().values[accessNumValueReg()]), "$name ?DEEPRED[folded like a cheap suit]."),
                    // FALSE v
                        () => runAction_sound("heal", 0.6, 1.1),
                        () => runAction_heal(accessCurrentItemOwner(), Math.round(accessPlayingCardChoiceReg().values[accessNumValueReg()])),
                // FALSE v
                    () => runAction_ifElse_condition(accessPlayingCardChoiceReg().suit === "spades", 4, 7),
                    // TRUE v
                        // SPADES - Damage, with Heal for negative
                        () => runAction_ifElse_condition(accessPlayingCardChoiceReg().values[accessNumValueReg()] < 0, 2, 1),
                        // TRUE v
                            () => runAction_sound("heal", 0.6, 1.1),
                            () => runAction_heal(accessCurrentItemOwner(), Math.round(-1 * accessPlayingCardChoiceReg().values[accessNumValueReg()])),
                        // FALSE v
                            () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.ceil(accessPlayingCardChoiceReg().values[accessNumValueReg()]), "$name ?DEEPRED[folded like a cheap suit]."),
                    // FALSE v
                        () => runAction_ifElse_condition(accessPlayingCardChoiceReg().suit === "diamonds", 2, 4),
                        // TRUE v
                            // DIAMONDS - Money * 5
                            () => runAction_sound("money", 0.6, 0.8),
                            () => runAction_money(accessCurrentItemOwner(), accessPlayingCardChoiceReg().values[accessNumValueReg()] * 5),
                        // FALSE v
                            () => runAction_ifElse_condition(accessPlayingCardChoiceReg().suit === "clubs", 2, 1),
                            // TRUE v
                                // DIAMONDS - Variance
                                () => runAction_sound("mult", 0.5, 1.1),
                                () => runAction_varianceFactor(accessCurrentItemOwner(), Math.round(Math.abs(accessPlayingCardChoiceReg().values[accessNumValueReg()] / 2))),
                            // FALSE v
                                // Any other suit - movement modifier (positive or negative)
                                () => runAction_effectFromWeightedPoolItem_ACYCLIC(
                                    accessCurrentItemOwner(), 
                                    randomSingleElementFromWeightedList(effectPool_positive),
                                    Math.max(1, Math.round(Math.abs(accessPlayingCardChoiceReg().values[accessNumValueReg()] / 2))), true, true
                                ),
            () => runAction_loadReg_numValueReg(accessNumValueReg() + 1),
            () => runAction_waitSeconds(0.5),
        ],
    },

    footprint: {
        // Appearance:
        ref: "footprint", rarity: "uncommon", info: {name: "Digital Footprint",
        description: "Deal ?DMG[$nreg_damage Non-Lethal Damage] to a chosen character within ?DIST[$nreg_distance ETu] and make them become ?GRAY[Unemployed].",
        quip: "fooot...."},

        // Shop Details:
        cost: 20, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 2, distance: 4}},
        numRegRngs: {
            distance: {min: 1, max: 15, dec: 1, luck: -1},
            damage: {min: 1, max: 5, luck: -1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to use Digital Footprint on.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name... what?", {sfx: "damage_taken", vol: 0.6}, true, true),
            () => runAction_sound("death_bell", 0.5, 2.3),
            () => runAction_job(accessDamageDealtReg().target, "unemployed"),
        ],
    },

    fortune_cookie: {
        // Appearance:
        ref: "fortune_cookie", rarity: "uncommon", info: {name: "Fortune Cookie",
        description: "?HEAL[Heal $nreg_heal HP].\n?CHANCE[$nreg_chanceBless% Chance] to pull a ?BLESS[Blessing Card].\n?CHANCE[$nreg_chanceCata% Chance] to pull a ?FIRE[Cataclysm Card]."},

        // Shop Details:
        cost: 17, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 2, chanceBless: 0.44, chanceCata: 0.33}},
        numRegRngs: {
            chanceBless: {min: 0.01, max: 0.99, dec: 2, luck: -2},
            chanceCata: {min: 0.01, max: 0.99, dec: 2, luck: -1},
            heal: {min: 1, max: 15, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("eat", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal ?? 1),
            () => runAction_waitSeconds(0.3), 
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chanceBless ?? 1, 1, 0),
            // TRUE v
                () => runAction_card("blessing"),
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chanceCata ?? 1, 1, 0),
            // TRUE v
                () => runAction_card("cataclysm"),
        ],
    },

    genesisterminal: {
        // Appearance:
        ref: "genesisterminal", rarity: "uncommon", info: {name: "Sealed Genesis Terminal",
        description: "$nreg_items ?RARE[Items] will be offered ?TURN[one at a time] to buy at ?MONEY[Half Price] plus a ?NRANGE[(90 -> 110)]?MONEY[% price modifier]." + 
            "\nYou can only buy one Item. If you deny all of them, you will take ?DMG[8 Damage]."},

        // Shop Details:
        cost: 0.7, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {items: 5}},
        numRegRngs: {
            items: {min: 6, max: 15, luck: -1},
            //priceMult: {min: 0.5, max: 0.9, dec: 2}, <- I was originally going to have this, but Item generation overrides the ItemReg and removes its existence
        },
        useCondition: () => preconditionEval( 
            // This somewhat makes sense but also prevents random item cast during puzzle box since its a lot of actions.
            // It's also anti-bot.
            !charHasEffect(accessCurrentItemOwner(), "stupidity") && 
            !charHasEffect(accessCurrentItemOwner(), "stupidity_instant_other_choice_hidden") && 
            !charHasEffect(accessCurrentItemOwner(), "stupidity_instant_tile_choice_hidden") &&
            accessCurrentItemOwner().money > 1 // Ensure they can potentially afford something
        ),
        actionsOnUse: [
            () => runAction_sound("ding", 0.5, 1.5),
            () => runAction_dialogueLine("Got some offers for ya'. I've got other buyers though, so one final deal's the most you'll get. Take a look.", ALL_DIALOGUE_CHARS["number_k"]),
            // To simulate a numbered loop that can break early, an ifElse is used to conditionally queue the loop's contents.
            () => runAction_loadReg_numValueReg(accessItemNumVals().items), // Tracks number of deals remaining
            () => runAction_loopGen_number(accessItemNumVals().items, 3),
            // LOOP v
                // First, decrement Items remaining no matter what.
                () => runAction_loadReg_numValueReg(accessNumValueReg() - 1),
                // Now check if it's negative. In the case that a deal is made early, it will be set to -1 (-2 after above decrement).
                () => runAction_ifElse_condition(accessNumValueReg() >= 0, 1, 0),
                // TRUE v
                    // Here, we use the wrapper runAction_loadActionsToRunInstantly to store the hefty contents of each loop.
                    // Makes things easier to debug + reduces the amount of actions being removed after taking a deal early.
                    // The full contents of this one action is the entire process for a single item being offered.
                    () => runAction_loadActionsToRunInstantly([
                        // Choose random dialogue line
                        () => runAction_dialogueLine(randomSingleElementFromBalancedList([
                            "This one's yours if you want it. If not, your loss.",
                            "I think you'll like this.",
                            "This one's got your name all over it.",
                            "There's high demand for stuff like this so I'd consider taking this chance.",
                            "This is the lowest I'll go for one of these... at least for now.",
                            "I'd consider myself lucky for being offered something like this.",
                            "How about this?",
                            "Let's see what I have in stock...",
                            "I'll throw out a random one real quick.",
                            "I'm interested to hear your thoughts on this one.",
                            "This one's a good deal if you ask me.",
                        ].filter(s => s !== accessDialogueCurrentLine())), ALL_DIALOGUE_CHARS["number_k"]),
                        () => runAction_dialogueClose(),
                        // Generate the Item and the price tag. Item gen uses non-streamlined for balancing (and to be similar to actual CS terminal)
                        () => runAction_sound("pack_open", 0.5, randomNumberRange(0.8, 1.2)),
                        () => runAction_loadReg_newItem_ACYCLIC(
                            randomSingleItemRefFromWeightedPool_ACYCLIC(getStreamlinedFullItemPoolWithRarityWeightings().filter(i => i.item !== "genesisterminal")), 
                            {}, 
                            hitChance(computeEffectiveValue_chance(0.05, accessCurrentItemOwner()) // 5% chance to corrupt
                        )),
                        () => runAction_loadReg_rollRangeRng(accessCurrentItemOwner(), 90, 110, 10), // For RNG price multiplier
                        // Show Item offer in a message before giving choice to buy
                        () => runAction_message(
                            "Number K is offering this '" + accessItemReg().type.info.name + "' for ?MONEY[$" + 
                            // Price calc (note that the *100 pre round isn't needed due to accessRngRangeRegisterVal):
                            (Math.round(accessItemReg().type.cost * 0.5 /* half price */ * accessRngRangeRegisterVal()) / 100) + "].",
                            undefined, 
                            accessItemReg()
                        ),
                        () => runAction_choice(
                            "Purchase the " + accessItemReg().type.info.name + " for ?MONEY[$" + (Math.round(accessItemReg().type.cost * 0.5 * accessRngRangeRegisterVal()) / 100) + "]?",
                            [
                                // YES - Changes depending on whether the player can afford it
                                "Yes.\n" + 
                            
                                "\n<i>?RESULT[- Results: -]</i>\n" + (
                                    accessCurrentItemOwner().money >= (Math.round(accessItemReg().type.cost * 0.5 * accessRngRangeRegisterVal()) / 100)
                                    ? (
                                        "-?MONEY[$" + (Math.round(accessItemReg().type.cost * 0.5 * accessRngRangeRegisterVal()) / 100) + "].\n" + 
                                        "Gain " + accessItemReg().type.info.name + "."
                                    )
                                    : (
                                        "?DEEPRED[You do not have enough] ?MONEY[Money] ?DEEPRED[to afford this] ?RARE[Item]?DEEPRED[.] 'No' will be selected instead."
                                    )
                                ),
                            
                                // NO - Changes depending on how many offers are left
                                "No.\n" + 
                                
                                "\n<i>?RESULT[- Results: -]</i>\n" + (
                                    accessNumValueReg() == 0
                                    ? (
                                        "?DEEPRED[This tablet will explode.] Take ?DMG[8 Damage]."
                                    )
                                    : (
                                        "Move onto the next offer.\n" + 
                                        "?TURN[" + accessNumValueReg() + " offer" + (accessNumValueReg() == 1 ? "" : "s") + " remaining]."
                                    )
                                ),
                            ]
                        ),
                        // Finally, analyse the choice made and act based off it.
                        () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 6, 0), // Check if player chose yes
                        // TRUE v
                            // If player selected yes, it then checks whether they can actually afford the Item.
                            () => runAction_ifElse_condition(accessCurrentItemOwner().money >= (Math.round(accessItemReg().type.cost * 0.5 * accessRngRangeRegisterVal()) / 100), 4, 1),
                            // TRUE v
                                // This is where the purchase is actually made. Take the money and give the item, then indicate the offer has been taken.
                                () => runAction_sound("money", 0.8, 1.2),
                                () => runAction_money(accessCurrentItemOwner(), 0 - (Math.round(accessItemReg().type.cost * 0.5 * accessRngRangeRegisterVal()) / 100)),
                                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), false, true),
                                () => runAction_loadReg_numValueReg(-1), // Indicates offer has been taken
                                // The rest of the 'offer made' logic is outside of this loop
                            // FALSE v
                                // Displays some custom dialogue, then also just does nothing
                                () => runAction_dialogueLine(accessNumValueReg() === 0
                                    ? "My final offer... and you can't even afford it." // Just for consistency
                                    : randomSingleElementFromBalancedList([
                                        "Nice try. I'll offer something cheaper.",
                                        "On second thought, let me find something more in your tax bracket.",
                                        "Maybe I was a bit overconfident there. Let's look at something else.",
                                    ]
                                ), ALL_DIALOGUE_CHARS["number_k"]), // No need to close after since it goes straight to another dialogue line.
                        // FALSE v
                            // If the player selected no, just do nothing and skip to the next Item
                    ]),
                // FALSE v
                // Do nothing when false, meaning the loop just skips and does nothing until its done
            // LOOP ends here.
            // Now we just check the outcome through numValueReg. If it's 0, no offer was taken
            () => runAction_ifElse_condition(accessNumValueReg() === 0, 7, 5),
            // TRUE v
                () => runAction_dialogueLine("What a waste of time for both of us, eh?"),
                () => runAction_dialogueLine("I'll see you around. Or not."),
                () => runAction_dialogueLine("Oh right, about the compute-", ALL_DIALOGUE_CHARS["number_k"], true), // Instant close, no need for dialogueClose
                () => runAction_overlay("terminalselfdestruct", "#e8a03b", 0.7, 10, 10, 500),
                () => runAction_sound("explosion", 0.5, 1.8),
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), 8, "$name had a computer ?DEEPRED[self destruct] in their face."),
                () => runAction_message("The terminal self-destructed and dealt ?DMG[8 Damage] to you."),
            // FALSE v
                // An Item was bought
                () => runAction_dialogueLine("A pleasure doing business with you. Make sure you throw this computer away. Fast."),
                () => runAction_dialogueLine("Seriously. It's about to expl-", ALL_DIALOGUE_CHARS["number_k"], true),
                () => runAction_overlay("terminalselfdestruct", "#e8a03b", 0.4, 10, 10, 500),
                () => runAction_sound("explosion", 0.3, 1.7),
                () => runAction_waitSeconds(0.2),
        ],
        // All that for a single item bro...
    },

    gnarled_woodsprite: {
        // Appearance:
        ref: "gnarled_woodsprite", rarity: "uncommon", info: {name: "Gnarled Woodsprite",
        description: "Whilst held, ?HEAL[heal $nreg_heal HP] at the ?TURN[end of your Turn]."},

        // Shop Details:
        cost: 22, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 1}},
        numRegRngs: {
            heal: {min: 1, max: 3, luck: -2},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        actionsOnTurnEnd: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().currentHealth < charMaxHP(accessCurrentTurnChar()), 2, 0),
            // TRUE v
                () => runAction_sound("heal", 0.2, randomNumberRange(2, 2.3)),
                () => runAction_heal(accessCurrentTurnChar(), accessItemNumVals().heal),
        ]
    },

    he_grenade: {
        // Appearance:
        ref: "he_grenade", rarity: "uncommon", info: {name: "?FIRE[High Explosive] Grenade",
        description: "Choose a Tile within ?DIST[$nreg_distance ETu]. Deal a maximum of ?DMG[$nreg_maxDamage AoE Damage] to all nearby characters, with the ?DMG[Damage dealt] decaying to 0 over a radius of ?DIST[$nreg_radius ETu].",
        quip: "Does not come with the ability to teleport."},

        // Shop Details:
        cost: 30, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 20, radius: 3, maxDamage: 6}},
        numRegRngs: {
            distance: {min: 5, max: 40, dec: 1},
            radius: {min: 1, max: 7, luck: 1},
            maxDamage: {min: 2, max: 12, luck: -1}
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to throw your ?FIRE[High Explosive] Grenade at.", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("he_grenade", 1, 1),
            () => runAction_loopGen_charList(chList_alive(true, chList_notThisTurn(true, chList_withinDist(accessTileChoiceRegisterTile(), tileUnitsToDist(accessItemNumVals().radius)))), 1),
            // LOOP v
                () => runAction_damage(
                    accessCurrentItemOwner(), accessCurrentLoopChar(), 
                    // Damage falloff calc:
                    accessItemNumVals().maxDamage * (1 - (tileEuclideanDistance(accessCurrentLoopChar().onTile, accessTileChoiceRegisterTile()) / tileUnitsToDist(accessItemNumVals().radius))),
                    "$name was ?DEEPRED[blown up] by $culprit's ?FIRE[HE Grenade].",
                    {sfx: "damage_taken", vol: 0.3}, false, false
                ),
            // Also damage item user if they are close enough
            () => runAction_ifElse_condition(tileEuclideanDistance(accessCurrentTurnChar().onTile, accessTileChoiceRegisterTile()) <= tileUnitsToDist(accessItemNumVals().radius), 1, 0),
            // TRUE v
                () => runAction_damage(
                    accessCurrentItemOwner(), accessCurrentTurnChar(), 
                    // Damage falloff calc:
                    accessItemNumVals().maxDamage * (1 - (tileEuclideanDistance(accessCurrentTurnChar().onTile, accessTileChoiceRegisterTile()) / tileUnitsToDist(accessItemNumVals().radius))),
                    "$name was ?DEEPRED[blown up] by $culprit's ?FIRE[HE Grenade].",
                    {sfx: "damage_taken", vol: 0.3}, false, false
                ),
        ],
    },

    immolate: {
        // Appearance:
        ref: "immolate", rarity: "uncommon", info: {name: "Immolate",
        description: "Destroy every custom Dice that you currently have equipped. Receive ?MONEY[$$nreg_money] per Dice destroyed.",
        quip: "(Default D6 doesn't count)"},

        // Shop Details:
        cost: 10, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {money: 25}},
        numRegRngs: {
            money: {min: 20, max: 60, luck: -1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().dice.length > 1),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.7),
            () => runAction_sound("money", 1, 1.2),
            () => runAction_loadReg_numValueReg(accessCurrentItemOwner().dice.length - 1), // Save number of dice
            () => runAction_money(accessCurrentItemOwner(), accessItemNumVals().money * accessNumValueReg()),
            () => runAction_loopGen_number(accessNumValueReg(), 1),
            // LOOP v
                () => runAction_editCharDice(accessCurrentItemOwner(), accessCurrentItemOwner().dice[1], true),
            () => runAction_message("You destroyed " + accessNumValueReg() + " Dice and gained ?MONEY[$" + (accessItemNumVals().money * accessNumValueReg()) + "]."),
        ],
    },

    inferno_potion: {
        // Appearance:
        ref: "inferno_potion", rarity: "uncommon", info: {name: "?FIRE[Inferno] Potion",
        description: "Gain the ?FIRE[Inferno] Effect for ?TURN[$nreg_turns Turns].\nWhilst active, deal ?DMG[$nreg_damage AoE Damage] to all other characters within ?DIST[$nreg_radius ETu] of you at the ?TURN[end of your Turn]."},

        // Shop Details:
        cost: 20, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 3, damage: 2, radius: 8}},
        numRegRngs: {
            turns: {min: 2, max: 6},
            damage: {min: 1, max: 4},
            radius: {min: 5, max: 15},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "t_damage_fixed_to_others_on_turn_end", {}, {
                numRegs: {damage: accessItemNumVals().damage, radius: accessItemNumVals().radius}
            }, accessItemNumVals().turns),
        ],
    },

    investment_tag: {
        // Appearance:
        ref: "investment_tag", rarity: "uncommon", info: {name: "?MONEY[Investment] Tag",
        description: "Gain the ?MONEY[Investment] effect for ?TURN[$nreg_turns Turns]. Once it expires, you gain ?MONEY[$$nreg_money].",
        quip: "If you ?DEEPRED[die] before it expires, the money will ?DEEPRED[not] be delivered."},

        // Shop Details:
        cost: 5, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 2, money: 50}},
        numRegRngs: {
            turns: {min: 3, max: 6},
            money: {min: 40, max: 100},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("balatrohit", 0.7, randomNumberRange(1.3, 1.5)),
            () => runAction_effect(accessCurrentItemOwner(), "t_money_on_effect_end", 
                {name: "?MONEY[Investment] Tag"},
                {numRegs: {money: accessItemNumVals().money ?? 50}},
                accessItemNumVals().turns ?? 2,
            ),
        ],
    },

    judgement: {
        // Appearance:
        ref: "judgement", rarity: "uncommon", info: {name: "Judgement",
        description: "Shows $nreg_choices new playing cards. Choose a card to discard, with the others being added to the ?DECK[Custom Deck].",
        quip: "Can't be used if the deck is too large."},

        // Shop Details:
        cost: 11, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {choices: 5}, 
        },
        numRegRngs: {
            choices: {min: 3, max: 10},
        },
        useCondition: () => preconditionEval(
            getDeckSize() < 100
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_loadReg_playingCardList(Array.from({ length: accessItemNumVals().choices ?? 5 }, () => generateNewPlayingCard(0.75, 0.1))),
            () => runAction_choicePlayingCard("Choose a card to ?DEEPRED[deny], ?BLESS[keeping the rest].", accessPlayingCardListReg()),
            // To avoid card equality issues, add all cards to the deck then destroy the chosen one
            () => runAction_loopGen_playingCardList(accessPlayingCardListReg(), 1),
            // LOOP v
                () => runAction_playingCardAdd(accessCurrentLoopPlayingCard()),
            () => runAction_playingCardReplace(accessPlayingCardChoiceReg(), "delete"),
            () => runAction_sound("mult", 0.7, 1.1),
        ],
    },

    jump_pad: {
        // Appearance:
        ref: "jump_pad", rarity: "uncommon", info: {name: "High-Octane Jump Pad",
        description: "Place a Jump Pad ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe Jump Pad ?TRAP[Trap] makes a character ?MOVE[jump $nreg_tiles Tiles] in the direction they are moving when walked over, and lasts ?TURN[$nreg_durability Uses].",
        quip: "Jumps forward if the character is stationary."},

        // Shop Details:
        cost: 30, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 8, tiles: 8, durability: 3}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            damage: {min: 6, max: 18, luck: -1},
            durability: {min: 2, max: 7},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Jump Pad Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("jump_pad", accessTileChoiceRegisterTile(), accessCurrentItemOwner(), {numRegs: {tiles: accessItemNumVals().tiles}}, accessItemNumVals().durability)
        ],
    },

    justice: {
        // Appearance:
        ref: "justice", rarity: "uncommon", info: {name: "?GLASS[Justice]",
        description: "Pick a random numbered ?GRAY[(no symbol)] playing card inside the ?DECK[Custom Deck] and ?CHAOS[double its rank]."},

        // Shop Details:
        cost: 21, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(
            accessPlayingCardDeck().filter(c => c.charOverride === "").length > 0 // At least 1 numbered card (no letter)
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_sound("mult", 0.7, 1.4),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessPlayingCardDeck().filter(c => c.charOverride === "").length - 1)),
            () => runAction_playingCardReplace(
                accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()], 
                {
                    ...accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()], 
                    // For non-symbol cards, the values are limited to 1 so the code works around this assumption
                    values: [2 * accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()].values[0]],
                    pokerValues: [2 * accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()].pokerValues[0]]
                }
            ),
        ],
    },

    landmine: {
        // Appearance:
        ref: "landmine", rarity: "uncommon", info: {name: "Landmine",
        description: "Place a Landmine ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe Landmine ?TRAP[Trap] deals ?DMG[$nreg_damage Damage] when walked over (single-use).",
        quip: "\"Landmine?\""},

        // Shop Details:
        cost: 35, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 4, damage: 50}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            damage: {min: 1, max: 200, luck: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Landmine Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("landmine", accessTileChoiceRegisterTile(), accessCurrentItemOwner(), {numRegs: {damage: accessItemNumVals().damage}})
        ],
    },

    lepton_daisy: {
        // Appearance:
        ref: "lepton_daisy", rarity: "uncommon", info: {name: "Lepton Daisy",
        description: "All alive characters ?HEAL[Heal $nreg_heal HP]."},

        // Shop Details:
        cost: 11, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 10}},
        numRegRngs: {
            heal: {min: 1, max: 25, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("heal", 0.5, 0.5),
            () => runAction_loopGen_charList(chList_alive(), 1),
            // LOOP v
                () => runAction_heal(accessCurrentLoopChar(), accessItemNumVals().heal),
        ],
    },

    lottery_ticket: {
        // Appearance:
        ref: "lottery_ticket", rarity: "uncommon", info: {name: "Lottery Ticket",
        description: "?CHANCE[$nreg_chance% Chance] to gain ?MONEY[$$nreg_money] on use."},

        // Shop Details:
        cost: 5, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {chance: 0.01, money: 400}},
        numRegRngs: {
            chance: {min: 0.01, max: 0.99, dec: 2, luck: -3},
            money: {min: 20, max: 4000, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance, 6, 2),
            // TRUE v
                () => runAction_sound("yay", 0.6, 1),
                () => runAction_loopGen_number(20, 4),
                // LOOP v
                    () => runAction_sound("money", 0.8, 1.3),
                    () => runAction_overlay("lottery", '#a5c568', 0.1, 10, 0, 100),
                    () => runAction_money(accessCurrentItemOwner(), accessItemNumVals().money / 20),
                    () => runAction_waitSeconds(0.10),
            // FALSE v
                () => runAction_sound("fail", 0.4, 1),
                () => runAction_alert("Nope!", {cols: ["#843636"], dir: 0}, false),
        ],
    },

    mats: {
        // Appearance:
        ref: "mats", rarity: "uncommon", info: {name: "Fortnite Mats",
        description: "?METAL[Summon] a Wooden Wall on a chosen Tile within ?DIST[$nreg_distance ETu] that cannot move and ?DEW[cannot be overtaken]. It has ?HEALTH[$nreg_health Health] and perishes after ?TURN[$nreg_turns Turns].",
        quip: "It's time to crank 90s."},

        // Shop Details:
        cost: 25, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 5, health: 3, turns: 3}},
        numRegRngs: {
            distance: {min: 3, max: 15, luck: -1},
            health: {min: 2, max: 8, luck: -1},
            turns: {min: 2, max: 8, luck: -1},
        },
        useCondition: () => preconditionEval(
            botSpawnConditions(accessCurrentItemOwner())
        ),
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your Wooden Wall.", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("beetle", 0.5, 2),
            () => runAction_bot("wood_wall", accessTileChoiceRegisterTile()),
            () => runAction_loadReg_newDice("d0", ["eternal"], 1),
            () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
            () => runAction_healthSet(accessBotCharReg(), accessItemNumVals().health ?? 3, true, true),
            () => runAction_maxHealth(accessBotCharReg(), accessItemNumVals().health ?? 3, true, true),
            () => runAction_effect(accessBotCharReg(), "t_immobile", {name: "Inanimate", imgOverride: "inanimate", colourOverride: "#b19878"}, {}, -1, false, true),
            () => runAction_effect(accessBotCharReg(), "t_cant_overtake", {name: "Wall", imgOverride: "wall", colourOverride: "#b19878"}, {}, -1, false, true),
            () => runAction_effect(accessBotCharReg(), "bot_perishable", {}, {}, accessItemNumVals().turns ?? 3, false, true),
        ],
    },

    needletick: {
        // Appearance:
        ref: "needletick", rarity: "uncommon", info: {name: "Needletick",
        description: "Inflict ?COLLAPSE[Collapse] on a chosen character within ?DIST[$nreg_distance ETu], dealing ?DMG[$nreg_damage Damage] to them at the ?TURN[end of their next Turn]."},

        // Shop Details:
        cost: 14, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 4, distance: 15}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            damage: {min: 3, max: 12, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can use on yourself
            () => runAction_choice("Choose a character to prick with your Needletick.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("knife_stab", 0.3, 3),
            () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "collapse", {}, {
                numRegs: {damage: accessItemNumVals().damage},
            }, 1, false),
        ],
    },

    paracetamol: {
        // Appearance:
        ref: "paracetamol", rarity: "uncommon", info: {name: "Paracetamol",
        description: "Cure a random Negative Effect.",
        quip: "Some effects cannot be removed."},

        // Shop Details:
        cost: 4.49, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().statusEffects.some(e => !e.type.uncurable && e.type.category == "negative")),
        actionsOnUse: [
            () => runAction_sound("heal", 0.4, randomNumberRange(2, 2.2)),
            () => runAction_cleanseEffect(accessCurrentItemOwner(), randomSingleElementFromBalancedList(accessCurrentItemOwner().statusEffects.filter(e => !e.type.uncurable && e.type.category == "negative")).type.ref, true)
        ],
    },

    pebble_fire: {
        // Appearance:
        ref: "pebble_fire", rarity: "uncommon", info: {name: "Hot Pebble",
        description: "Ignite a chosen character within ?DIST[$nreg_distance ETu] for ?TURN[$nreg_duration Turns], dealing ?DMG[$nreg_damage Damage] to them at the ?TURN[end of their Turn]."},

        // Shop Details:
        cost: 5, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 2, duration: 2, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            damage: {min: 1, max: 25, luck: -2},
            duration: {min: 1, max: 8},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Hot Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("damage_taken", 0.5, 1.5),
            () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "t_damage_fixed_on_turn_end", {
                name: "Ignited",
                quip: "It was a really hot pebble.",
                colourOverride: "#fa9d1a",
                imgOverride: "flame",
            }, {
                numRegs: {damage: accessItemNumVals().damage},
                strRegs: {damageMessage: "$name ?DEEPRED[burned to death]. From a ?DEEPRED[pebble]."}
            }, accessItemNumVals().duration),
        ],
    },

    pebble_light: {
        // Appearance:
        ref: "pebble_light", rarity: "uncommon", info: {name: "Light Pebble",
        description: "?CHANCE[$nreg_chance% Chance] to deal ?DMG[$nreg_damage Damage] to a chosen character within ?DIST[$nreg_distance ETu]."},

        // Shop Details:
        cost: 2, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 4, chance: 0.5, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            damage: {min: 1, max: 25, luck: -1},
            chance: {min: 0.1, max: 0.99, dec: 2},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Light Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance, 2, 0),
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[hit by a pebble] thrown by $culprit."),
                () => runAction_alert("Hit!", {cols: ["#78e1e1"], dir: 0}, false),
        ],
    },

    pebble_red: {
        // Appearance:
        ref: "pebble_red", rarity: "uncommon", info: {name: "Angry Pebble",
        description: "Deal ?DMG[$nreg_damage Damage] to a chosen character within ?DIST[$nreg_distance ETu]."},

        // Shop Details:
        cost: 5, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 3, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            damage: {min: 1, max: 30, luck: -1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Angry Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[hit by a pebble] thrown by $culprit."),
        ],
    },

    prayer_beads: {
        // Appearance:
        ref: "prayer_beads", rarity: "uncommon", info: {name: "Prayer Beads",
        description: "Whilst held, you have?MOVE[-1 Turn Movement].\nOn use, gain ?MOVE[+]?CHANGE[{$nreg_storedMovement}] ?MOVE[Turn Movement] for ?TURN[1 Turn]. " + 
        "The gained movement ?CHANGE[increases by {1}] at the ?TURN[end of each Turn] whilst holding this Item, capping at $nreg_cap."},

        // Shop Details:
        cost: 16, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {storedMovement: 0, cap: 8}},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessPrecondItemNumVals().storedMovement != 0),
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.8, 2),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_increase_flat", {
                name: "Stored Movement",
                colourOverride: "#aecf76",
            }, {numRegs: {increase: accessItemNumVals().storedMovement}}, 1, true),
        ],
        actionsOnTurnEnd: [
            () => runAction_ifElse_condition(accessItemNumVals().storedMovement < accessItemNumVals().cap, 3),
            //  TRUE v
                () => runAction_sound("sparkle", 0.5, 1.5),
                () => runAction_itemEditRegs(
                    accessItemReg(), 
                    {numRegs: {storedMovement: Math.min(accessItemNumVals().cap, (accessItemNumVals().storedMovement ?? 0) + 1)}}
                ),
                () => runAction_alert("Stored!", {cols: ['#d2f642', '#97d16d', '#34aa77', '#61acee'], dir: 45}, true, accessItemReg()),
        ]
        // Movement decrease handled in computeEffectiveValue_movement
    },

    red_whip: {
        // Appearance:
        ref: "red_whip", rarity: "uncommon", info: {name: "Red Whip",
        description: "Gain ?MOVE[+$nreg_movementIncrease Turn Movement] for ?TURN[$nreg_turns Turn]. This Item can only be used at ?HEALTH[full Health].",
        quip: "You don't lose the effect if you take ?DMG[Damage], I couldn't be bothered to code allat."},

        // Shop Details:
        cost: 16, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementIncrease: 3, turns: 1}},
        numRegRngs: {
            movementIncrease: {min: 1, max: 7},
            turns: {min: 1, max: 4, luck: -2},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth >= charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("whoosh", 0.4, 1.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_increase_flat", {
                name: "Red Whip",
                colourOverride: "#e1684c",
            }, {numRegs: {increase: accessItemNumVals().movementIncrease}}, accessItemNumVals().turns)
        ],
    },

    repulsion_armor_plate: {
        // Appearance:
        ref: "repulsion_armor_plate", rarity: "uncommon", info: {name: "Repulsion Armor Plate",
        description: "Gain the ?GRAY[Plated] Effect for ?TURN[$nreg_turns Turns], reducing all incoming ?DMG[Damage] by $nreg_damageReduction. You will still take a minimum of ?DMG[1 Damage]."},
        imgOverride: "armor_plate",

        // Shop Details:
        cost: 13, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damageReduction: 2, turns: 5}},
        numRegRngs: {
            damageReduction: {min: 1, max: 5},
            turns: {min: 1, max: 10, luck: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("tungsten", 0.4, 2.2),
            () => runAction_effect(accessCurrentItemOwner(), "t_damage_reduction_flat", {
                name: "?GRAY[Plated]",
                colourOverride: "#978b81",
            }, {numRegs: {damageReduction: accessItemNumVals().damageReduction}}, accessItemNumVals().turns)
        ],
    },

    roller_skates: {
        // Appearance:
        ref: "roller_skates", rarity: "uncommon", info: {name: "Roller Skates",
        description: "Gain ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] for ?TURN[$nreg_turns Turn]. Effect cannot be stacked. " + 
        "Whilst this boost is active, you also have a ?CHANCE[$nreg_crashChance% chance] on each ?MOVE[Movement] to slip over, ending your Turn early."},

        // Shop Details:
        cost: 25, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {numRegs: {turns: 1, movementIncrease: 0.4, crashChance: 0.15}},
        numRegRngs: {
            turns: {min: 1, max: 4, luck: -1},
            movementIncrease: {min: 0.3, max: 0.7, luck: -1, dec: 1},
            crashChance: {min: 0.01, max: 0.09, dec: 1},
        },
        useCondition: () => preconditionEval(
            // Checks for the user not already having an effect with the name "Roller Skates"
            accessCurrentItemOwner().statusEffects.filter(e => e.type.info.name === "Roller Skates").length === 0
        ),
        actionsOnUse: [
            () => runAction_sound("whoosh", 0.4, 1.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", 
                {name: "Roller Skates"},
                {numRegs: {increase: accessItemNumVals().increase ?? 0.4}},
                accessItemNumVals().turns ?? 1,
            ),
            () => runAction_effect(accessCurrentItemOwner(), "t_slip_chance", 
                {}, 
                {numRegs: {chance: accessItemNumVals().crashChance ?? 0.15}},
                accessItemNumVals().turns ?? 1,
            ),
        ],
    },

    rusted_key: {
        // Appearance:
        ref: "rusted_key", rarity: "uncommon", info: {name: "Rusted Key",
        description: "Gain a random Item that's ?RARE[Rare] or better."},

        // Shop Details:
        cost: 25, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("pack_open", 0.6, 0.9),
            () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["common", "uncommon"])), {}, false),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    sharpness_2: {
        // Appearance:
        ref: "sharpness_2", rarity: "uncommon", info: {name: "?ENCHANT[Sharpness II]",
        description: "Increase all ?DMG[Damage] dealt to other characters during ?TURN[your Turn] by ?DMG[$nreg_increase] for ?TURN[this Turn]."},
        imgOverride: "ench_book",

        // Shop Details:
        cost: 15, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 2}},
        numRegRngs: {
            increase: {min: 1, max: 4, luck: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("enchant", 1, 1),
            () => runAction_effect(accessCurrentItemOwner(), "t_damage_inflicted_increase_flat", {
                name: "?ENCHANT[Sharpness II]",
                colourOverride: "#976698",
            }, {
                numRegs: {damageIncrease: accessItemNumVals().increase}
            }, 1),
        ],
    },

    snake_eyes: {
        // Appearance:
        ref: "snake_eyes", rarity: "uncommon", info: {name: "Snake Eyes",
        description: "Equip $nreg_totalDice D$nreg_diceRange's which last ?TURN[$nreg_turns Turns].",
        quip: "The Dice can potentially have random modifiers."},
        imgOverride: "snake",

        // Shop Details:
        cost: 7, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {totalDice: 2, turns: 7, diceRange: 1}},
        numRegRngs: {
            totalDice: {min: 2, max: 5, luck: -1},
            turns: {min: 1, max: 20, luck: -1},
            diceRange: {min: 2, max: 5, luck: -2},
        },
        useCondition: () => preconditionEval(charCanEquipDice(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_loopGen_number(accessItemNumVals().totalDice, 2),
            () => runAction_sound("plague", 0.5, 1.5),
            () => runAction_alert("Dice equipped!", {cols: ['#13de80', '#1aab28'], dir: 7}),
            // LOOP v
                () => runAction_loadReg_newDice("d" + accessItemNumVals().diceRange as DiceTypeRef, "random", 7),
                () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg(), false, false, true),
        ],
    },

    spike_trap: {
        // Appearance:
        ref: "spike_trap", rarity: "uncommon", info: {name: "Spike Trap",
        description: "Place a Spike ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe Spike ?TRAP[Trap] deals ?DMG[$nreg_damage Damage] to all characters on its Tile when walked over, and lasts ?TURN[$nreg_durability Uses]."},

        // Shop Details:
        cost: 24, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 6, damage: 4, durability: 4}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            damage: {min: 1, max: 20, luck: -1},
            durability: {min: 1, max: 10, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Spike Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("spike_trap", accessTileChoiceRegisterTile(), accessCurrentItemOwner(), {numRegs: {damage: accessItemNumVals().damage}})
        ],
    },

    swiftness_potion: {
        // Appearance:
        ref: "swiftness_potion", rarity: "uncommon", info: {name: "?MOVE[Swiftness] Potion",
        description: "Gain ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] for ?TURN[$nreg_turns Turns]."},

        // Shop Details:
        cost: 20, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 3, movementIncrease: 0.2}},
        numRegRngs: {
            turns: {min: 2, max: 5, luck: -1},
            movementIncrease: {min: 0.1, max: 0.35, luck: -1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", 
                {name: "?MOVE[Swiftness] Potion"},
                {numRegs: {increase: accessItemNumVals().movementIncrease ?? 0.2}},
                accessItemNumVals().turns ?? 3,
            ),
        ],
    },

    talisman: {
        // Appearance:
        ref: "talisman", rarity: "uncommon", info: {name: "Talisman",
        description: "Apply ?GOLDEN[Gilded] to a random custom Dice that you currently have equipped. ?GOLDEN[Gilded] Dice give money equal to twice the rolled value.",
        quip: "(Default D6 and already ?GOLDEN[Gilded] Dice don't count)"},

        // Shop Details:
        cost: 16, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "gilded")).length > 1),
        actionsOnUse: [
            () => runAction_sound("money", 1, 0.8),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(1, accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "gilded")).length - 1)),
            () => runAction_editDiceModifiers(accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "gilded"))[accessNumValueReg()], ["gilded"]),
        ],
    },

    the_duet: {
        // Appearance:
        ref: "the_duet", rarity: "uncommon", info: {name: "The ?VOICE[Duet]",
        description: "Choose another player, then pull a new ?VOICE[Voice Rule] and apply it to both yourself and the chosen player."},
        imgOverride: "microphone",

        // Shop Details:
        cost: 12, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().player),
        actionsOnUse: [
            () => runAction_loadReg_charList(chList_players(true, chList_notChar(accessCurrentItemOwner()))), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a player to start your ?VOICE[Duet] with!", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_message("A ?VOICE[Voice Rule] will now be rolled. Both " + accessCharListReg()[accessChoiceRegisterIndex()].display.displayName + " and you will get it."),
            () => runAction_card("voice"),
            () => runAction_voiceRule(accessCharListReg()[accessChoiceRegisterIndex()], accessLastCardPulledReg().ref)
        ],
    },

    the_moon: {
        // Appearance:
        ref: "the_moon", rarity: "uncommon", info: {name: "?CLUBS[The Moon]",
        description: "Convert $nreg_cards random non-?CLUBS[Clubs] playing cards inside the ?DECK[Custom Deck] into ?CLUBS[Clubs]."},

        // Shop Details:
        cost: 13, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {cards: 6}, 
            strRegs: {suit: "clubs"} // Easier copy-paste >:)
        },
        numRegRngs: {
            cards: {min: 4, max: 12, luck: -1},
        },
        useCondition: () => preconditionEval(
            getDeckSize() - getNumberOfSuitInDeck(accessPrecondItemStrVals().suit) > 0 // At least 1 non-suit card
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_loopGen_number(Math.min(getDeckSize() - getNumberOfSuitInDeck(accessItemStrVals().suit), accessItemNumVals().cards), 2),
            // LOOP v
                () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit).length - 1)),
                () => runAction_playingCardReplace(
                    accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], 
                    {...accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], suit: accessItemStrVals().suit}
                ),
        ],
    },

    the_star: {
        // Appearance:
        ref: "the_star", rarity: "uncommon", info: {name: "?DIAMONDS[The Star]",
        description: "Convert $nreg_cards random non-?DIAMONDS[Diamonds] playing cards inside the ?DECK[Custom Deck] into ?DIAMONDS[Diamonds]."},

        // Shop Details:
        cost: 13, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {cards: 6}, 
            strRegs: {suit: "diamonds"} // Easier copy-paste >:)
        },
        numRegRngs: {
            cards: {min: 4, max: 12, luck: -1},
        },
        useCondition: () => preconditionEval(
            getDeckSize() - getNumberOfSuitInDeck(accessPrecondItemStrVals().suit) > 0 // At least 1 non-suit card
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_loopGen_number(Math.min(getDeckSize() - getNumberOfSuitInDeck(accessItemStrVals().suit), accessItemNumVals().cards), 2),
            // LOOP v
                () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit).length - 1)),
                () => runAction_playingCardReplace(
                    accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], 
                    {...accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], suit: accessItemStrVals().suit}
                ),
        ],
    },

    the_sun: {
        // Appearance:
        ref: "the_sun", rarity: "uncommon", info: {name: "?HEARTS[The Sun]",
        description: "Convert $nreg_cards random non-?HEARTS[Hearts] playing cards inside the ?DECK[Custom Deck] into ?HEARTS[Hearts]."},

        // Shop Details:
        cost: 13, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {cards: 6}, 
            strRegs: {suit: "hearts"} // Easier copy-paste >:)
        },
        numRegRngs: {
            cards: {min: 4, max: 12, luck: -1},
        },
        useCondition: () => preconditionEval(
            getDeckSize() - getNumberOfSuitInDeck(accessPrecondItemStrVals().suit) > 0 // At least 1 non-suit card
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_loopGen_number(Math.min(getDeckSize() - getNumberOfSuitInDeck(accessItemStrVals().suit), accessItemNumVals().cards), 2),
            // LOOP v
                () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit).length - 1)),
                () => runAction_playingCardReplace(
                    accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], 
                    {...accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], suit: accessItemStrVals().suit}
                ),
        ],
    },

    the_tower: {
        // Appearance:
        ref: "the_tower", rarity: "uncommon", info: {name: "?METAL[The Tower]",
        description: "Pick a random numbered ?GRAY[(no symbol)] playing card inside the ?DECK[Custom Deck] and ?CHAOS[multiply its rank by -1]."},

        // Shop Details:
        cost: 20, weightModifier: 0.5,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(
            accessPlayingCardDeck().filter(c => c.charOverride === "").length > 0 // At least 1 numbered card (no letter)
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_sound("mult", 0.7, 1.4),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessPlayingCardDeck().filter(c => c.charOverride === "").length - 1)),
            () => runAction_playingCardReplace(
                accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()], 
                {
                    ...accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()], 
                    // For non-symbol cards, the values are limited to 1 so the code works around this assumption
                    values: [0 - accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()].values[0]],
                    pokerValues: [0 - accessPlayingCardDeck().filter(c => c.charOverride === "")[accessNumValueReg()].pokerValues[0]]
                }
            ),
        ],
    },

    the_world: {
        // Appearance:
        ref: "the_world", rarity: "uncommon", info: {name: "?SPADES[The World]",
        description: "Convert $nreg_cards random non-?SPADES[Spades] playing cards inside the ?DECK[Custom Deck] into ?SPADES[Spades].",
        quip: "Not to be confused with another type of 'The World' that may or may not be in the game..."},

        // Shop Details:
        cost: 13, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {cards: 6}, 
            strRegs: {suit: "spades"} // Easier copy-paste >:)
        },
        numRegRngs: {
            cards: {min: 4, max: 12, luck: -1},
        },
        useCondition: () => preconditionEval(
            getDeckSize() - getNumberOfSuitInDeck(accessPrecondItemStrVals().suit) > 0 // At least 1 non-suit card
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_loopGen_number(Math.min(getDeckSize() - getNumberOfSuitInDeck(accessItemStrVals().suit), accessItemNumVals().cards), 2),
            // LOOP v
                () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit).length - 1)),
                () => runAction_playingCardReplace(
                    accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], 
                    {...accessPlayingCardDeck().filter(c => c.suit !== accessItemStrVals().suit)[accessNumValueReg()], suit: accessItemStrVals().suit}
                ),
        ],
    },

    underdog: {
        // Appearance:
        ref: "underdog", rarity: "uncommon", info: {name: "Under Dog",
        description: "Gain ?MOVEMULT[+0.01 Movement Multiplier] for ?TURN[this Turn] per ?DIST[ETu] to the character in ?GOLDEN[first place] (within your Dimension)."},

        // Shop Details:
        cost: 15, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(!isCharInFirst(accessCurrentTurnChar())),
        actionsOnUse: [
            () => runAction_loadReg_charList(
                    chListSort_furthest(                                    // ^ Sort by distance
                        chListSort_randomise(                                   // ^ Randomise order
                            chList_inDimension(getTileDimension(accessCurrentTurnChar().onTile), true)))),  // Get list of players in same dimension as currentTurnChar
            () => runAction_sound("dog", 0.8, randomNumberRange(1, 1.1)),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", {
                name: "Underdog Boost",
                colourOverride: "#b29f73"
            }, {
                numRegs: {increase: Math.round(distToTileUnits(tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[0].onTile))) / 100}
            }, 1, true, true),
        ],
    },

    usps: {
        // Appearance:
        ref: "usps", rarity: "uncommon", info: {name: "?CSGO[USP-S]",
        description: "Deal ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_maxRange ETu], with a ?CHANCE[$nreg_hsChance% Chance] to ?DEEPRED[headshot] and deal $nreg_hsMult times the ?DMG[Damage]." + 
            "\nThe ?CHANCE[chance to hit] decays linearly from ?CHANCE[100% to 0%] over ?DIST[$nreg_maxRange ETu]."
        },

        // Shop Details:
        cost: 30, weightModifier: 0.5,
        unique: false,

        // Behaviour:
        startDurability: 6,
        regs: {numRegs: {damage: 2, hsChance: 0.08, hsMult: 6, maxRange: 20}},
        numRegRngs: {
            startDurability: {min: 2, max: 10, luck: 1},
            damage: {min: 1, max: 4},
            hsChance: {min: 0.02, max: 0.3, dec: 2},
            hsMult: {min: 2.5, max: 9.5, dec: 1, luck: 1},
            maxRange: {min: 15, max: 35},
        },
        useCondition: NO_COND, // You can always choose yourself...
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().maxRange), false))
            ),
            () => runAction_choice("Choose a character to shoot with your ?CSGO[USP-S].",
                [   
                    // Item one is yourself with indication of guaranteed headshot
                    accessCurrentItemOwner().display.displayName + ": ?DEEPRED[Guaranteed headshot].",
                    // Rest is mapping of the chList
                    ...accessCharListReg().map(
                        c => c.display.displayName + ": ?CHANCE[" + 
                        // Computing hit chance:
                        (100 - Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))
                        + "% Chance] to hit."
                    )
                ]
            ),
            () => runAction_waitSeconds(0.1),
            () => runAction_sound("usps", 1, randomNumberRange(0.9, 1.1)),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 2, 6), // Check if player chose themself
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took the ?DEEPRED[easy way out].", {sfx: "headshot", vol: 0.6}),
                () => runAction_message("You put a bullet in your mouth... ?DEEPRED[but some other guy spat it out]?"),
            // FALSE v
                () => runAction_ifElse_chance( // Chance to hit shot
                    accessCurrentItemOwner(), 
                    (1 - (0.01 * Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))),
                    3, 1
                ),
                // TRUE v
                    () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().hsChance, 1, 1), // Chance to hit headshot
                    // TRUE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took $culprit's ?CSGO[USP-S] ?DEEPRED[to the head].", {sfx: "headshot", vol: 0.6}),
                    // FALSE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], accessItemNumVals().damage, "$name took $culprit's ?CSGO[USP-S] ?DEEPRED[to the chest]."),
                // FALSE v
                    () => runAction_alert("Whiffed!", {cols: ["#dc4e4e"], dir: 0}),
        ],
    },

    wungus: {
        // Appearance:
        ref: "wungus", rarity: "uncommon", info: {name: "Wungus",
        description: "Gain the Wungus Effect for ?TURN[$nreg_turns Turns], giving a ?CHANCE[$nreg_chance% Chance] to ?HEAL[Heal $nreg_heal Health] on each ?MOVE[Movement]."},

        // Shop Details:
        cost: 12, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {chance: 0.4, heal: 2, turns: 2}},
        numRegRngs: {
            chance: {min: 0.1, max: 0.99, dec: 2},
            heal: {min: 1, max: 10, luck: -3},
            turns: {min: 2, max: 6},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("eat", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "t_heal_on_movement", {
                name: "Wungus",
                colourOverride: "#b451af",
            }, {numRegs: {heal: accessItemNumVals().heal, chance: accessItemNumVals().chance}}, accessItemNumVals().turns)
        ],
    },

    // RARE
    
    ankh: {
        // Appearance:
        ref: "ankh", rarity: "rare", info: {name: "Ankh",
        description: "Duplicate a random custom Dice that you currently have equipped.",
        quip: "(Default D6 doesn't count)"},

        // Shop Details:
        cost: 22, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().dice.length > 1 && charCanEquipDice(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 1.2),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(1, accessCurrentItemOwner().dice.length - 1)),
            () => runAction_alert("Dice copied!", {cols: ['#1e30aa', '#88acf3', '#dfe4f9', '#223194'], dir: -55}),
            () => runAction_message("You received a copy of your " + getFullDiceName(accessCurrentItemOwner().dice[accessNumValueReg()]), undefined, generateDiceItemFrame(accessCurrentItemOwner().dice[accessNumValueReg()])),
            () => runAction_editCharDice(accessCurrentItemOwner(), cloneDice(accessCurrentItemOwner().dice[accessNumValueReg()]), false, true, true /* silent because it has custom message*/),
        ],
    },

    box_of_legos: {
        // Appearance:
        ref: "box_of_legos", rarity: "rare", info: {name: "Box of Legos",
        description: "Place a Legos ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu], as well as on all of its Adjacent Tiles.\nThe Legos ?TRAP[Trap] deals ?NRANGE[(0 -> 2)] ?DMG[Damage] when walked over, and lasts ?TURN[$nreg_durability Uses]."},
        imgOverride: "legos_box",

        // Shop Details:
        cost: 43, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 8, durability: 3}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            durability: {min: 2, max: 8, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Legos Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_loopGen_tileList(tlListJoin_addTile(accessTileChoiceRegisterTile(), tlList_adjacent(accessTileChoiceRegisterTile())), 1),
            // LOOP v
                () => runAction_trap("legos", accessCurrentLoopTile(), accessCurrentItemOwner(), {}, accessItemNumVals().durability),
        ],
    },

    brainstorm: {
        // Appearance:
        ref: "brainstorm", rarity: "rare", info: {name: "Flipped Brainstorm",
        description: "Create an ?SPECTRAL[exact copy] of the last ?RARE[Item] or Dice inside your Inventory (furthest right on lowest row).",
        quip: "Cannot copy ?UNIQUE[Unique] ?RARE[Items] or itself."},

        // Shop Details:
        cost: 50, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(
            !accessCurrentItemOwner().items[accessCurrentItemOwner().items.length - 1].type.unique &&
            accessCurrentItemOwner().items[accessCurrentItemOwner().items.length - 1].type.ref !== "brainstorm"
        ),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.7),
            () => runAction_editCharItems(accessCurrentItemOwner(), cloneItem(accessCurrentItemOwner().items[accessCurrentItemOwner().items.length - 1]), false, true), 
            () => runAction_sound("heal", 0.4, 2),
        ],
    },

    /*c4: { tbc later - need to figure out the interaction between the effect and the trap, e.g. if the trap is destroyed beforehand. Easiest solve would be to just remove the trap altogether and make it just an effect
        // Appearance:
        ref: "c4", rarity: "rare", info: {name: "C4",
        description: "Place a C4 ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe C4 ?TRAP[Trap] counts down ?GTURN[$nreg_timer Turns]. Once the countdown ends, it explodes to deal ?DMG[$nreg_damage Maximum Damage] to all characters, with the damage dealt scaling logarithmically over a radius of ?DIST[$nreg_radius ETu]."},

        // Shop Details:
        cost: 40, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 10, damage: 400, radius: 25, timer: 10} // distance is placement distance of the trap, whereas radius is the explosion distance
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[C4 Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("c4", accessTileChoiceRegisterTile(), accessCurrentItemOwner(), {numRegs: {damage: accessItemNumVals().damage, radius: accessItemNumVals().radius}}),
            () => runAction_effect("global", "c4_timer", {}, {numRegs: {tileId: accessTileChoiceRegisterTile().tileId}}, accessItemNumVals().timer),
        ],
    },*/

    cake: {
        // Appearance:
        ref: "cake", rarity: "rare", info: {name: "Cake",
        description: "?HEAL[Heal $nreg_heal HP].", 
        quip: "Contains 1 whole egg and a lot of milk."},

        // Shop Details:
        cost: 22, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 7,
        regs: {numRegs: {heal: 3}},
        numRegRngs: {
            startDurability: {min: 1, max: 12},
            heal: {min: 1, max: 12, luck: -1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth < charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("eat", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal ?? 1)
        ],
    },

    chug_jug: {
        // Appearance:
        ref: "chug_jug", rarity: "rare", info: {name: "Chug Jug",
        description: "?HEAL[Heal $nreg_healPercent%] of your ?HEALTH[Max Health], then ?OHEAL[Overheal $nreg_overhealPercent%] of your ?HEALTH[Max Health]. After that, ?TURN[end this Turn early]."},

        // Shop Details:
        cost: 40, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {healPercent: 1, overhealPercent: 1},
            boolRegs: {turnEnding: true} // Filtered out in RNG picks
        },
        numRegRngs: {
            healPercent: {min: 0.6, max: 1, luck: 1, dec: 2},
            overhealPercent: {min: 0.8, max: 1.6, luck: -1, dec: 2}
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("heal", 0.8, 0.5),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().healPercent * charMaxHP(accessCurrentItemOwner())),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().overhealPercent * charMaxHP(accessCurrentItemOwner()), true),
            () => runAction_waitSeconds(0.4),
            () => runAction_endTurn(),
        ],
    },

    dark_alchemy: {
        // Appearance:
        ref: "dark_alchemy", rarity: "rare", info: {name: "?BLUE[Dark Alchemy]",
        description: "Select a non-Dice, non-?COMMON[Common] Item in your inventory to be ?DEEPRED[destroyed], giving you $nreg_items random Items of one ?LEGENDARY[Rarity] lower.\n?CORRUPT[Corrupted] Items will stay ?CORRUPT[Corrupted], but only if they are downgraded to a compatible Item."},

        // Shop Details:
        cost: 27, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {items: 2}},
        numRegRngs: {
            items: {min: 3, max: 7, luck: -1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().items.filter(i => i.type.ref !== "dice_random" && i.type.rarity !== "common").length > 1),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.7),
            () => runAction_choiceItem("Choose an Item to ?LUNAR[deconstruct].", accessCurrentItemOwner().items.filter(i => i.type.ref !== "dice_random" && i.type.rarity !== "common")),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), true, true), 
            () => runAction_loopGen_number(accessItemNumVals().items ?? 2, 3),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC(
                    randomSingleItemRefFromWeightedPool_ACYCLIC(
                        getFullItemPoolWithBalancedWeightings(false, false, 
                            (["dice", "common", "uncommon", "rare", "epic", "legendary"] as ItemRarity[]).filter(r => {
                                // Keeps every rarity in the blacklist except the one rarity below the chosen item rarity
                                const rarity = accessItemChoiceRegisterItem().type.rarity
                                const oneBelow: Partial<Record<ItemRarity, ItemRarity>> = {
                                    legendary: "epic",
                                    epic: "rare",
                                    rare: "uncommon",
                                    uncommon: "common",
                                }
                                return r !== oneBelow[rarity]
                            })
                        )
                    ),
                    {}, // No reg overrides
                    accessItemChoiceRegisterItem().type.info.name.includes("CORRUPTED") // Corrupt only if previously corrupted
                ),
                () => runAction_sound("recycle", 1, randomNumberRange(0.5, 0.8)),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    deagle: {
        // Appearance:
        ref: "deagle", rarity: "rare", info: {name: "?CSGO[Desert Eagle]",
        description: "Deal ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_maxRange ETu], with a ?CHANCE[$nreg_hsChance% Chance] to ?DEEPRED[headshot] and deal $nreg_hsMult times the ?DMG[Damage]." + 
            "\nThe ?CHANCE[chance to hit] decays linearly from ?CHANCE[100% to 0%] over ?DIST[$nreg_maxRange ETu]."
        },

        // Shop Details:
        cost: 70, weightModifier: 0.5,
        unique: false,

        // Behaviour:
        startDurability: 7,
        regs: {numRegs: {damage: 4, hsChance: 0.1, hsMult: 4, maxRange: 30}},
        numRegRngs: {
            startDurability: {min: 3, max: 9, luck: 1},
            damage: {min: 2, max: 8},
            hsChance: {min: 0.02, max: 0.3, dec: 2},
            hsMult: {min: 1.5, max: 7.5, dec: 1, luck: 1},
            maxRange: {min: 12, max: 48},
        },
        useCondition: NO_COND, // You can always choose yourself...
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().maxRange), false))
            ),
            () => runAction_choice("Choose a character to shoot with your ?CSGO[Desert Eagle].",
                [   
                    // Item one is yourself with indication of guaranteed headshot
                    accessCurrentItemOwner().display.displayName + ": ?DEEPRED[Guaranteed headshot].",
                    // Rest is mapping of the chList
                    ...accessCharListReg().map(
                        c => c.display.displayName + ": ?CHANCE[" + 
                        // Computing hit chance:
                        (100 - Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))
                        + "% Chance] to hit."
                    )
                ]
            ),
            () => runAction_sound("deagle", 0.8, randomNumberRange(0.9, 1.1)),
            () => runAction_waitSeconds(0.1),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 2, 6), // Check if player chose themself
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took the ?DEEPRED[easy way out].", {sfx: "headshot", vol: 0.6}),
                () => runAction_message("You put a bullet in your mouth... ?DEEPRED[but some other guy spat it out]?"),
            // FALSE v
                () => runAction_ifElse_chance( // Chance to hit shot
                    accessCurrentItemOwner(), 
                    (1 - (0.01 * Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))),
                    3, 1
                ),
                // TRUE v
                    () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().hsChance, 1, 1), // Chance to hit headshot
                    // TRUE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took $culprit's ?CSGO[Desert Eagle] ?DEEPRED[to the head].", {sfx: "headshot", vol: 0.6}),
                    // FALSE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], accessItemNumVals().damage, "$name took $culprit's ?CSGO[Desert Eagle] ?DEEPRED[to the chest]."),
                // FALSE v
                    () => runAction_alert("Whiffed!", {cols: ["#dc4e4e"], dir: 0}),
        ],
    },

    dice_cutout: {
        // Appearance:
        ref: "dice_cutout", rarity: "rare", info: {name: "Dice Cut-out",
        description: "Gain the Dice Cut-out Effect for ?TURN[this Turn], giving ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] per unused Dice Slot.",
        quip: "\"Dice Stencil\""},

        // Shop Details:
        cost: 22, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementIncrease: 0.1}},
        numRegRngs: {
            movementIncrease: {min: 0.05, max: 0.2, luck: -1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("select", 0.5, randomNumberRange(1.5, 1.7)),
            () => runAction_effect(accessCurrentItemOwner(), "dice_cutout", {}, {numRegs: {
                increase: accessItemNumVals().movementIncrease
            }}, 1, true),
        ],
    },

    digging_claw: {
        // Appearance:
        ref: "digging_claw", rarity: "rare", info: {name: "Shroomite Digging Claw",
        description: "Place a ?FIRE[Hellevator] ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe ?FIRE[Hellevator] ?TRAP[Trap] sends a character to ?HELL[Hell] when landed on (single-use).",
        quip: "Fall damage not included."},

        // Shop Details:
        cost: 40, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 4}},
        numRegRngs: {
            distance: {min: 1, max: 20, dec: 1, luck: -1},
        },
        useCondition: () => preconditionEval(isCharInDimension(accessCurrentItemOwner(), MapDimension.overworld)),
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?FIRE[Hellevator] ?TRAP[Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("hellevator", accessTileChoiceRegisterTile(), accessCurrentItemOwner())
        ],
    },

    dnd: {
        // Appearance:
        ref: "dnd", rarity: "rare", info: {name: "Dungeons & Dragons Box",
        description: "Choose a Dice to add to your inventory from a list of $nreg_choices options."},

        // Shop Details:
        cost: 25, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {choices: 4}},
        numRegRngs: {
            choices: {min: 3, max: 10, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("pack_open", 1, 1.3),
            () => runAction_choiceItem("Choose a Dice to keep.", randomDiceSelection(accessItemNumVals().choices ?? 3)),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), false, true),
            () => runAction_sound("balatrohit", 0.8, 1.5),
        ],
    },

    dsix_tag: {
        // Appearance:
        ref: "dsix_tag", rarity: "rare", info: {name: "D6 Tag",
        description: "Your next ?SHOP[Turn Shop] will have triple the frequency of Dice. Effect cannot be stacked (if you try, it will carry over to the Turn after)."},
        imgOverride: "d6_tag",

        // Shop Details:
        cost: 35, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(charCanOpenTurnShop(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 0.7, randomNumberRange(1.3, 1.5)),
            () => runAction_effect(accessCurrentItemOwner(), "shop_d6_tag", {}, {}, charHasEffect(accessCurrentItemOwner(), "shop_d6_tag") ? 1 : 2, false),
        ],
    },

    ectoplasm: {
        // Appearance:
        ref: "ectoplasm", rarity: "rare", info: {name: "Ectoplasm",
        description: "Apply ?WHITE[Negative] to a random custom Dice that you currently have equipped. ?WHITE[Negative] Dice do not take up an Equipped Dice slot, allowing you to equip another Dice.",
        quip: "(Default D6 and already ?WHITE[Negative] Dice don't count)"},

        // Shop Details:
        cost: 12, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "negative")).length > 1),
        actionsOnUse: [
            () => runAction_sound("dicehitneg", 0.7, 1.3),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(1, accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "negative")).length - 1)),
            () => runAction_editDiceModifiers(accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "negative"))[accessNumValueReg()], ["negative"]),
        ],
    },

    effigy_of_grief: {
        // Appearance:
        ref: "effigy_of_grief", rarity: "rare", info: {name: "?LUNAR[Effigy Of Grief]",
        description: "?LUNAR[Whilst held], all characters within a ?DIST[$nreg_radius ETu] radius of you have ?MOVE[-$nreg_movementDecrease% Turn Movement] (applied only when rolling Dice).",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.6,
        unique: true, // only to prevent its effect being stacked too much

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {radius: 13, movementDecrease: 0.4}},
        numRegRngs: {
            radius: {min: 0.01, max: 0.3, dec: 12, luck: -1},
            movementDecrease: {min: 0.8, max: 0.99, dec: 2}, // Insane debuff applied to basically only you due to the radius
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        // No actions - presence is used in computeEffectiveValue_movement
    },

    egocentrism: {
        // Appearance:
        ref: "egocentrism", rarity: "rare", info: {name: "?LUNAR[Egocentrism]",
        description: "?LEGENDARY[Cannot be Dropped or] ?MONEY[Sold]. On use, deal ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_distance ETu], then ?LUNAR[convert] another random ?RARE[Item] in your Inventory into ?LUNAR[Egocentrism].",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.8,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {damage: 3, distance: 11},
            boolRegs: {cannotDrop: true, cannotSell: true},
        },
        numRegRngs: {
            damage: {min: 1, max: 1},
            distance: {min: 0.2, max: 2, dec: 0.1, luck: -1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance), true).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // You can throw it at yourself
            () => runAction_choice("Choose a character to throw ?LUNAR[Egocentrism] at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("sonar_ping", 0.2, 0.6),
            () => runAction_waitSeconds(0.3),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[punctured by] $culprit's ?LUNAR[Egocentrism].", {sfx: "warden_shot", vol: 0.2}),
            () => runAction_ifElse_condition(accessCurrentItemOwner().items.filter(i => i.type.ref !== "egocentrism").length > 0, 5),
            // TRUE v
                () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessCurrentItemOwner().items.length - 1)),
                () => runAction_message("?LUNAR[An Item has been assimilated into Egocentrism.]", undefined, accessCurrentItemOwner().items[accessNumValueReg()]),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessCurrentItemOwner().items[accessNumValueReg()], true),
                () => runAction_loadReg_newItem_ACYCLIC("egocentrism", {numRegs: {damage: accessItemNumVals().damage, distance: accessItemNumVals().distance}}, accessItemReg().type.info.name.endsWith("?CORRUPT[(CORRUPTED)]")),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), false, true),
        ],
    },

    ender_pearl: {
        // Appearance:
        ref: "ender_pearl", rarity: "rare", info: {name: "Ender Pearl",
        description: "Take ?DMG[$nreg_damage Damage]. Select a tile within ?DIST[$nreg_distance ETu] to teleport to. Triggers the Tile's effects upon landing."},

        // Shop Details:
        cost: 30, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 1, distance: 6}},
        numRegRngs: {
            damage: {min: 1, max: 10, luck: -2},
            distance: {min: 2, max: 25, dec: 1, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), accessItemNumVals().damage, "$name thought about using an ?DEEPRED[Ender Pearl] without taking necessary precautions."),
            () => runAction_choiceTile("?CHAOS[Choose a tile to teleport to]", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("teleport", 0.8, 1),
            () => runAction_overlay("tp", "#b964d3", 0.5, 10, 0, 400),
            () => runAction_teleport(accessCurrentItemOwner(), 0, true, "teleport", accessTileChoiceRegisterTile()),
        ],
    },

    eraser: {
        // Appearance:
        ref: "eraser", rarity: "rare", info: {name: "Comically Large Eraser",
        description: "Select a non-?DEEPRED[Locked] tile within ?DIST[$nreg_distance ETu] and convert it to an ?GRAY[Empty Tile]."},

        // Shop Details:
        cost: 45, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {numRegs: {distance: 5}},
        numRegRngs: {
            startDurability: {min: 2, max: 6},
            distance: {min: 1, max: 12, dec: 1},
        },
        useCondition: () => preconditionEval(tlList_unlocked(true, tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)).length > 0),
        actionsOnUse: [
            () => runAction_choiceTile("?GRAY[Choose a tile to convert]", tlList_unlocked(true, tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10))),
            () => runAction_sound("bathbomb", 0.3, 2),
            () => runAction_tileTypeUpdate(accessTileChoiceRegisterTile(), "empty"),
            () => runAction_tileReactivityUpdate(),
        ],
    },

    eulogy_zero: {
        // Appearance:
        ref: "eulogy_zero", rarity: "rare", info: {name: "?LUNAR[Eulogy Zero]",
        description: "?LUNAR[Whilst held], ALL pulled ?BLESS[Blessing Cards] have a ?CHANCE[$nreg_chance% Chance] of pulling a ?DEEPRED[Curse Card] instead. This ?CHANCE[Chance] is $nreg_bonus% higher for the holder of this Item.",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.5,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {chance: 0.2, bonus: 1}},
        numRegRngs: {
            chance: {min: 0.01, max: 0.05, dec: 2},
            bonus: {min: 25, max: 50, dec: 2, luck: 1},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        // No actions - presence is used in runAction_card
    },

    flashbang: {
        // Appearance:
        ref: "flashbang", rarity: "rare", info: {name: "?WHITE[Flashbang]",
        description: "Choose a Tile within ?DIST[$nreg_distance ETu]. Every character within a ?DIST[$nreg_radius ETu] radius of it becomes ?WHITE[Blinded] until the ?TURN[end of their Turn].",
        quip: "The screen actually turns black to avoid actually blinding you in real life."},

        // Shop Details:
        cost: 20, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 20, radius: 8}},
        numRegRngs: {
            distance: {min: 5, max: 40, dec: 1},
            radius: {min: 4, max: 16},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to throw your ?WHITE[Flashbang] at.", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_volumeGlobal(0, 0.05),
            () => runAction_sound("he_grenade", 0.5, 1.5),
            () => runAction_sound("ear_ringing", 1, 0.8),
            () => runAction_volumeGlobal(1, 4),
            () => runAction_loopGen_charList(chList_alive(true, chList_notThisTurn(true, chList_withinDist(accessTileChoiceRegisterTile(), tileUnitsToDist(accessItemNumVals().radius)))), 1),
            // LOOP v
                () => runAction_effect(accessCurrentLoopChar(), "blindness", {}, {}, 1, false),
            // Also blind item user if they are close enough
            () => runAction_ifElse_condition(tileEuclideanDistance(accessCurrentTurnChar().onTile, accessTileChoiceRegisterTile()) <= tileUnitsToDist(accessItemNumVals().radius), 2, 0),
            // TRUE v
                () => runAction_effect(accessCurrentTurnChar(), "blindness", {}, {}, 1, false),
                () => runAction_overlay("blindness", "#000000", 1, 250, 0, 0, true),
            () => runAction_overlay("flashbang", "#ffffff", 0.5, 100, 200, 5000),
        ],
    },

    hanged_man: {
        // Appearance:
        ref: "hanged_man", rarity: "rare", info: {name: "Hanged Man",
        description: "Shows $nreg_choices playing cards from the ?DECK[Custom Deck]. Choose a card to keep, with the others being ?DEEPRED[permanently removed from the deck and destroyed].",
        quip: "Can't be used if the deck is too small."},

        // Shop Details:
        cost: 10, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {choices: 5}, 
        },
        numRegRngs: {
            choices: {min: 2, max: 9},
        },
        useCondition: () => preconditionEval(
            getDeckSize() - accessPrecondItemNumVals().choices > DECK_CARD_MINIMUM &&
            getLowestTotalCardRanks() > DECK_RANK_TOTAL_MINIMUM * 1.5
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_loadReg_playingCardList(randomMultipleElementsFromBalancedList(accessPlayingCardDeck(), accessItemNumVals().choices)),
            () => runAction_choicePlayingCard("Choose a card to keep, ?DEEPRED[destroying] the rest.", accessPlayingCardListReg()),
            // To avoid card equality issues, add a copy of the chosen card to the deck and then destory all cards in the list
            () => runAction_playingCardAdd({...accessPlayingCardChoiceReg()}),
            () => runAction_loopGen_playingCardList(accessPlayingCardListReg(), 1),
            // LOOP v
                () => runAction_playingCardReplace(accessCurrentLoopPlayingCard(), "delete"),
            () => runAction_sound("plague", 0.4, 0.5),
        ],
    },
    
    hex: {
        // Appearance:
        ref: "hex", rarity: "rare", info: {name: "Hex",
        description: "Apply ?RAINBOW[Polychrome] to a random custom Dice that you currently have equipped. ?RAINBOW[Polychrome] Dice have 1.5x roll values.",
        quip: "(Default D6 and already ?RAINBOW[Polychrome] Dice don't count)"},

        // Shop Details:
        cost: 20, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "polychrome")).length > 1),
        actionsOnUse: [
            () => runAction_sound("polychrome", 0.7, 1.5),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(1, accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "polychrome")).length - 1)),
            () => runAction_editDiceModifiers(accessCurrentItemOwner().dice.filter(d => !d.modifiers.some(m => m === "polychrome"))[accessNumValueReg()], ["polychrome"]),
        ],
    },

    gesture: {
        // Appearance:
        ref: "gesture", rarity: "rare", info: {name: "?LUNAR[Gesture of the Drowned]",
        description: "?LUNAR[Whilst held], you have a ?CHANCE[50% Chance] to gain a random ?RARE[Item] at the ?TURN[start of your Turn]. At the ?TURN[end of your Turn], take ?DMG[1 Damage] for every ?RARE[Item] and Dice that you are holding (excluding ?LUNAR[this Item]).",
        quip: "?LUNAR[\"Fossils. Remnants. How cruel.\"]"},

        // Shop Details:
        cost: 33, weightModifier: 0.5,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        actionsOnTurnStart: [
            () => runAction_ifElse_condition(charCanGetItems(), 5, 0),
            // TRUE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.5, 4, 0),
                // TRUE v
                    () => runAction_sound("benthic", 0.3, 0.7),
                    () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getStreamlinedFullItemPoolWithRarityWeightings())),
                    () => runAction_message("?LUNAR[A gift from an older time.]", undefined, accessItemReg()),
                    () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
        ],
        actionsOnTurnEnd: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().items.length > 1, 3, 0), // Assumes player has gesture item
            // TRUE v
                () => runAction_sound("havoc", 0.5, randomNumberRange(1.5, 1.8)),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessCurrentTurnChar().items.length - 1, "$name was ?DEEPRED[fossilized].", undefined),
                () => runAction_message("You took ?DMG[" + (accessCurrentTurnChar().items.length - 1) + " Damage] from your ?LUNAR[Gesture of the Drowned]."),
        ],
    },

    karambit: {
        // Appearance:
        ref: "karambit", rarity: "rare", info: {name: "?CSGO[Karambit]",
        description: "Deal ?DMG[$nreg_damage Damage] to another chosen character within ?DIST[$nreg_distance ETu]. " + 
        "If the character is on your Tile, ?DEEPRED[backstab] them for ?DMG[$nreg_backstabDamage Damage] instead."},

        // Shop Details:
        cost: 90, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 4,
        regs: {numRegs: {damage: 3, distance: 2.5, backstabDamage: 40}},
        numRegRngs: {
            startDurability: {min: 2, max: 8},
            damage: {min: 1, max: 8, luck: -1},
            distance: {min: 1.5, max: 6, dec: 2},
            backstabDamage: {min: 30, max: 60, luck: 1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance))),
            () => runAction_choice("Choose a character to ?METAL[shank].", accessCharListReg().map(c => c.display.displayName + (c.onTile === accessCurrentItemOwner().onTile ? " ?DEEPRED[(Backstab)]" : ""))),
            () => runAction_sound("knife", 1, 1),
            () => runAction_waitSeconds(0.2),
            () => runAction_ifElse_condition(accessCharListReg()[accessChoiceRegisterIndex()].onTile ===  accessCurrentItemOwner().onTile, 1, 1),
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().backstabDamage, "$name got ?DEEPRED[backstabbed] by $culprit's ?CSGO[Karambit].", {sfx: "knife_stab", vol: 0.7}),
            // FALSE v
                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[diced] by $culprit's ?CSGO[Karambit].", {sfx: "knife_stab", vol: 0.7}),
        ],
    },

    ladybug: {
        // Appearance:
        ref: "ladybug", rarity: "rare", info: {name: "?HELL[Ladybug]",
        description: "Gain the ?LUCK[Slightly Lucky] Effect for ?TURN[$nreg_turns Turns], boosting the odds of hitting ?CHANCE[% Chance]-based events by ?LUCK[x$nreg_chanceMult]."},

        // Shop Details:
        cost: 7.65, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 3, chanceMult: 1.25}},
        numRegRngs: {
            turns: {min: 2, max: 5},
            chanceMult: {min: 1.1, max: 1.9, luck: -1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.8, 2.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_luck_modifier", {
                name: "Charm of the Ladybug",
                colourOverride: "#bc5858",
            }, {
                numRegs: {mult: accessItemNumVals().chanceMult}
            }, accessItemNumVals().turns),
        ],
    },

    luck_potion: {
        // Appearance:
        ref: "luck_potion", rarity: "rare", info: {name: "?LUCK[Luck] Potion",
        description: "All of your Dice have ?LUCK[+$nreg_luck Luck] for ?TURN[$nreg_turns Turns]."},

        // Shop Details:
        cost: 17.7, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {luck: 1, turns: 3}},
        numRegRngs: {
            luck: {min: 1, max: 3, luck: -1},
            turns: {min: 2, max: 5},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_sound("sparkle", 0.8, 1.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_luck_increase", {
                name: "?LUCK[Luck] Potion",
                colourOverride: "#88b18f",
                imgOverride: "lines"
            }, {numRegs: {luck: accessItemNumVals().luck}}, accessItemNumVals().turns ?? 3)
        ],
    },

    mag7: {
        // Appearance:
        ref: "mag7", rarity: "rare", info: {name: "?CSGO[MAG-7]",
        description: "Deal ?NRANGE[(1 -> 6)] ?DMG[Damage] to a character within ?DIST[$nreg_maxRange ETu], with a ?CHANCE[$nreg_hsChance% Chance] to ?DEEPRED[headshot] and deal $nreg_hsMult times the ?DMG[Damage]." + 
            "\nThe ?CHANCE[chance to hit] decays linearly from ?CHANCE[$nreg_maxChance% to 0%] over ?DIST[$nreg_maxRange ETu]."
        },

        // Shop Details:
        cost: 130, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {numRegs: {hsChance: 0.2, hsMult: 3, maxRange: 12, maxChance: 0.75}},
        numRegRngs: {
            startDurability: {min: 2, max: 8, luck: 1},
            hsChance: {min: 0.1, max: 0.4, dec: 2},
            hsMult: {min: 1.5, max: 4.5, dec: 1, luck: 1},
            maxRange: {min: 1, max: 20},
            maxChance: {min: 0.4, max: 0.9, dec: 2, luck: -1},
        },
        useCondition: NO_COND, // You can always choose yourself...
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().maxRange), false))
            ),
            () => runAction_choice("Choose a character to shoot with your ?CSGO[Desert Eagle].",
                [   
                    // Item one is yourself with indication of guaranteed headshot
                    accessCurrentItemOwner().display.displayName + ": ?DEEPRED[Guaranteed headshot].",
                    // Rest is mapping of the chList
                    ...accessCharListReg().map(
                        c => c.display.displayName + ": ?CHANCE[" + 
                        // Computing hit chance:
                        Math.round(accessItemNumVals().maxChance * (100 - Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) / tileUnitsToDist(accessItemNumVals().maxRange))))
                        + "% Chance] to hit."
                    )
                ]
            ),
            () => runAction_loadReg_rollRangeRng(accessCurrentItemOwner(), 1, 6, 1),
            () => runAction_waitSeconds(0.1),
            () => runAction_sound("mag7", 0.8, randomNumberRange(0.9, 1.1)),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 2, 6), // Check if player chose themself
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.round(accessRngRangeRegisterVal() * accessItemNumVals().hsMult), "$name took the ?DEEPRED[easy way out].", {sfx: "headshot", vol: 0.6}),
                () => runAction_message("You put a bullet in your mouth... ?DEEPRED[but some other guy spat it out]?"),
            // FALSE v
                () => runAction_ifElse_chance( // Chance to hit shot
                    accessCurrentItemOwner(), 
                    accessItemNumVals().maxChance * (1 - (0.01 * Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))),
                    3, 1
                ),
                // TRUE v
                    () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().hsChance, 1, 1), // Chance to hit headshot
                    // TRUE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], Math.round(accessRngRangeRegisterVal() * accessItemNumVals().hsMult), "$name took $culprit's ?CSGO[Desert Eagle] ?DEEPRED[to the head].", {sfx: "headshot", vol: 0.6}),
                    // FALSE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], accessRngRangeRegisterVal(), "$name took $culprit's ?CSGO[Desert Eagle] ?DEEPRED[to the chest]."),
                // FALSE v
                    () => runAction_alert("Whiffed!", {cols: ["#dc4e4e"], dir: 0}),
        ],
    },

    mending: {
        // Appearance:
        ref: "mending", rarity: "rare", info: {name: "?ENCHANT[Mending]",
        description: "Give all of your currently equipped custom Dice ?TURN[+$nreg_durability Durability]."},
        imgOverride: "ench_book",

        // Shop Details:
        cost: 32, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {durability: 2}},
        numRegRngs: {
            durability: {min: 1, max: 5, luck: -1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().dice.length > 1),
        actionsOnUse: [
            () => runAction_sound("enchant", 1, 1),
            () => runAction_loadReg_numValueReg(0),
            () => runAction_loopGen_number(accessCurrentItemOwner().dice.length - 1, 2),
            // LOOP v
                () => runAction_loadReg_numValueReg(accessNumValueReg() + 1),
                () => runAction_editDiceTurns(accessCurrentItemOwner().dice[accessNumValueReg()], accessItemNumVals().durability ?? 2, true),
        ],
    },

    mercurial_rachis: {
        // Appearance:
        ref: "mercurial_rachis", rarity: "rare", info: {name: "?LUNAR[Mercurial Rachis]",
        description: "?LUNAR[Whilst held], EVERYTHING deals ?DMG[+$nreg_damageIncrease% Damage] (rounded up). The holder of this Item takes an extra ?DMG[+$nreg_bonus% Damage].",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.6,
        unique: true, // Too many in play at once can softlock

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damageIncrease: 0.5, bonus: 0.30}},
        numRegRngs: {
            damageIncrease: {min: 0.3, max: 0.6, dec: 2},
            bonus: {min: 4, max: 10, dec: 2, luck: 1},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        // No actions - presence is used in computeEffectiveValue_damage
    },

    mocha: {
        // Appearance:
        ref: "mocha", rarity: "rare", info: {name: "Mocha",
        description: "Gain ?MOVEMULT[+0.01 Movement Multiplier] for ?TURN[1 Turn] for every ?GTURN[Turn] thats been played during this game.",
        quip: "Do not ask me how to pronounce this."},

        // Shop Details:
        cost: 14, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", {
                name: "Mocha Boost",
                colourOverride: "#8b743e"
            }, {
                numRegs: {increase: accessTurnNum() / 100}
            }, 1, true, true),
        ],
    },

    modulus: {
        // Appearance:
        ref: "modulus", rarity: "rare", info: {name: "Modulus Function",
        description: "Gain the Modulus Effect for ?TURN[$nreg_turns Turns]. Whilst active, your ?MOVE[Turn Movement] is guaranteed to be positive through use of its absolute value.",
        quip: "?FIRE[\"Tatakae.\"]"},

        // Shop Details:
        cost: 20, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 5}},
        numRegRngs: {
            turns: {min: 3, max: 10},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().player),
        actionsOnUse: [
            () => runAction_sound("whoosh", 0.2, 0.5),
            () => runAction_effect(accessCurrentItemOwner(), "modulus", {}, {}, accessItemNumVals().turns)
        ],
    },

    mystery_dice_pouch: {
        // Appearance:
        ref: "mystery_dice_pouch", rarity: "rare", info: {name: "Mystery Dice Pouch",
        description: "Equip $nreg_totalDice random Dice which last ?TURN[$nreg_turns Turns].",       
        quip: "The Dice can potentially have random modifiers."},
        imgOverride: "pouch",

        // Shop Details:
        cost: 20, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {totalDice: 2, turns: 2}},
        numRegRngs: {
            totalDice: {min: 1, max: 4},
            turns: {min: 2, max: 4},
        },
        useCondition: () => preconditionEval(charCanEquipDice(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("movementfx", 0.5, 1.5),
            () => runAction_alert("Dice equipped!", {cols: ['#8613de', '#1a1cab'], dir: 77}),
            () => runAction_loopGen_number(accessItemNumVals().totalDice, 3),
            // LOOP v
                () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList()), "random", accessItemNumVals().turns),
                () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg()),
        ],
    },

    neutronium_weight: {
        // Appearance:
        ref: "neutronium_weight", rarity: "rare", info: {name: "?LUNAR[Neutronium Weight]",
        description: "?LEGENDARY[Cannot be Dropped or] ?MONEY[Sold]. " + 
        "?LUNAR[Whilst held], your ?OHEAL[Healing] and ?MOVE[Turn Movement] are ?DEEPRED[halved].\n" + 
        "On use, give this Item to another chosen character within ?DIST[3.5 Etu] who has space in their inventory.",
        quip: "?LUNAR[\"Simple, featureless, and bland. But required.\"]"},

        // Shop Details:
        cost: 33, weightModifier: 0.4,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {
            boolRegs: {cannotDrop: true, cannotSell: true},
        },
        numRegRngs: {}, // Don't like the idea of this lunar being corruptable since it can be given to others unwillingly.
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(3.5), false, chList_hasInventorySpace()).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(3.5), false, chList_hasInventorySpace())), 
            () => runAction_choice("Choose a character to give the ?LUNAR[Neutronium Weight] to.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("spark", 0.3, 0.2),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), true),
            () => runAction_editCharItems(accessCharListReg()[accessChoiceRegisterIndex()], accessItemReg(), false),
        ],
    },
    
    pebble_cold: {
        // Appearance:
        ref: "pebble_cold", rarity: "rare", info: {name: "Cold Pebble",
        description: "Apply Slowness to a chosen character within ?DIST[$nreg_distance ETu] for ?TURN[$nreg_duration Turns], giving them ?MOVE[-$nreg_movementDecrease% Turn Movement]."},

        // Shop Details:
        cost: 10, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementDecrease: 0.3, duration: 2, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            movementDecrease: {min: 0.1, max: 0.4, luck: 2, dec: 2},
            duration: {min: 1, max: 8},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Cold Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("freeze", 0.5, 1.1),
            () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "t_movement_reduction_modifier", {
                name: "Slowed",
                quip: "It was a really cold pebble.",
                colourOverride: "#79b6eb",
                imgOverride: "frozen",
            }, {
                numRegs: {percentDecrease: accessItemNumVals().movementDecrease},
            }, accessItemNumVals().duration),
        ],
    },

    pebble_glitch: {
        // Appearance:
        ref: "pebble_glitch", rarity: "rare", info: {name: "Glitched Pebble",
        description: "Throw at a chosen character within ?DIST[12 ETu] to ?CORRUPT[corrupt] a random ?RARE[Item] in their inventory.",
        quip: "Pibby."},

        // Shop Details:
        cost: 10.01, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {}, // NOTE: In order to avoid bugs from this item trying to corrupt itself, it is simply not corruptable
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(12), true).filter(c => charCorruptableItems(c) > 0)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Glitched Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("whoosh", 1.5, 0.16),
            () => runAction_loadReg_numValueReg(randomWholeNumberRange(0, accessCharListReg()[accessChoiceRegisterIndex()].items.filter(i => isItemCorruptable(i.type.ref)).length - 1)),
            () => runAction_itemCorrupt(accessCharListReg()[accessChoiceRegisterIndex()].items.filter(i => isItemCorruptable(i.type.ref))[accessNumValueReg()]),
        ],
    },

    pebble_heavy: {
        // Appearance:
        ref: "pebble_heavy", rarity: "rare", info: {name: "Heavy Pebble",
        description: "Force a chosen character within ?DIST[$nreg_distance ETu] to ?MOVE[move backward $nreg_move Tiles]. If the character is in front of you, they ?MOVE[move forwards] instead.",
        quip: "You will move backwards if you throw it at yourself."},

        // Shop Details:
        cost: 12, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {move: 2, distance: 10}},
        numRegRngs: {
            move: {min: 2, max: 10, luck: -1},
            distance: {min: 1, max: 30, dec: 1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Heavy Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("damage_taken", 0.3, 0.6),
            () => runAction_ifElse_condition(getTileGlobalXPos(accessCharListReg()[accessChoiceRegisterIndex()].onTile) > getTileGlobalXPos(accessCurrentItemOwner().onTile), 1, 1),
            // TRUE v
                () => runAction_teleport(accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().move, false, "walk"),
            // FALSE v
                () => runAction_teleport(accessCharListReg()[accessChoiceRegisterIndex()], 0 - accessItemNumVals().move, false, "walk"),
        ],
    },

    pebble_purple: {
        // Appearance:
        ref: "pebble_purple", rarity: "rare", info: {name: "Purple Pebble",
        description: "Choose a character within ?DIST[$nreg_distance ETu] and increase their ?NRANGE[Variance Factor] by $nreg_increase.\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
        quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)"},

        // Shop Details:
        cost: 6, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 3, distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            increase: {min: 1, max: 20, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Purple Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_varianceFactor(accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().increase),
            () => runAction_sound("mult", 0.5, 2),
        ],
    },

    potato: {
        // Appearance:
        ref: "potato", rarity: "rare", info: {name: "Potato",
        description: "Activate ?FIRE[Hot Potato] for ?GTURN[$nreg_turns Global Turns].\nThe ?TURN[Turn] order will be completely randomised, with each ?TURN[Turn] have equal, independent odds of being any character.", 
        quip: "But it looks like a normal Potato?"},

        // Shop Details:
        cost: 46, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 6}},
        numRegRngs: {
            turns: {min: 3, max: 10},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("whoosh_up", 1, 2),
            () => runAction_effect("global", "hot_potato", {}, {}, accessItemNumVals().turns),
        ],
    },

    purity: {
        // Appearance:
        ref: "purity", rarity: "rare", info: {name: "?LUNAR[Purity]",
        description: "?LUNAR[Whilst held], your Dice have ?LUCK[-$nreg_luckDecrease Luck], and you gain ?MOVE[+$nreg_movementIncrease% Turn Movement].",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.5,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {luckDecrease: 2, movementIncrease: 0.5}},
        numRegRngs: {
            luckDecrease: {min: 5, max: 20, luck: 1},
            movementIncrease: {min: 0.01, max: 0.20, dec: 2, luck: -2},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        // No actions - presence is used in computeEffectiveValue_movement and luck
    },

    recall_potion: {
        // Appearance:
        ref: "recall_potion", rarity: "rare", info: {name: "Recall Potion",
        description: "Teleport to your ?SPAWN[Spawn Point]."},

        // Shop Details:
        cost: 15, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().player),
        actionsOnUse: [
            () => runAction_sound("drink", 0.5, randomNumberRange(0.9, 1.1)),
            () => runAction_waitSeconds(0.1),
            () => runAction_ifElse_condition(isCharInDimension(accessCurrentItemOwner(), MapDimension.super_hell), 1, 3),
            // TRUE v
                () => runAction_message("Nothing happened...?"),
            // FALSE v
                () => runAction_sound("tp_terraria", 0.8, 1),
                () => runAction_overlay("tp", "#64d3cd", 0.5, 10, 0, 400),
                () => runAction_teleport(accessCurrentItemOwner(), 0, true, "teleport", accessCurrentItemOwner().spawnTile),
        ],
    },

    regeneration_potion: {
        // Appearance:
        ref: "regeneration_potion", rarity: "rare", info: {name: "?HEALTH[Regeneration] Potion",
        description: "Gain the ?HEALTH[Regeneration] Effect for ?TURN[$nreg_turns Turns], ?HEAL[Healing $nreg_heal HP] at the ?TURN[start AND end of your Turn]."},

        // Shop Details:
        cost: 20, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 2, turns: 4}},
        numRegRngs: {
            heal: {min: 1, max: 4, luck: -1},
            turns: {min: 3, max: 7},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "t_heal_fixed_on_turn_start_and_end", {
                name: "?HEALTH[Regeneration] Potion",
            }, {numRegs: {heal: accessItemNumVals().heal}}, accessItemNumVals().turns ?? 3)
        ],
    },

    safer_spaces: {
        // Appearance:
        ref: "safer_spaces", rarity: "rare", info: {name: "Safer Spaces",
        description: "Block the next source of incoming ?DMG[Damage] once. Effect cannot be stacked."},

        // Shop Details:
        cost: 35, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {},
        numRegRngs: {
            startDurability: {min: 2, max: 7},
        },
        useCondition: () => preconditionEval(
            // Checks for the user not already having an effect with the right name
            accessCurrentItemOwner().statusEffects.filter(e => e.type.info.name === "Safer Spaces").length === 0
        ),
        actionsOnUse: [
            () => runAction_sound("whoosh", 0.8, 1.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_block_next_damage", 
                {name: "Safer Spaces", colourOverride: "#a843b1"}, 
                {}, -1
            ),
        ],
    },

    sandbag: {
        // Appearance:
        ref: "sandbag", rarity: "rare", info: {name: "?CSHRINE[Indiana Jones' Sandbag]",
        description: "Choose a character within ?DIST[5 ETu] of you, the choose an ?RARE[Item] in their Inventory to ?GOLDEN[steal]." + 
        "\nYou will take their ?RARE[Item], and in return they will get an ?CSHRINE[Indiana Jones' Sandbag]."},

        // Shop Details:
        cost: 45, weightModifier: 0.7,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {}, // No corruption since it recreates itself so maybe confusing
        numRegRngs: {},
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(5.1), false).filter(c => c.items.length > 0).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(5.1), false).filter(c => c.items.length > 0)),
            () => runAction_choice("Choose a character to ?GOLDEN[steal] an ?RARE[Item] from.", accessCharListReg().map(c => c.display.displayName + " ?RARE[(" + c.items.length + ")]")),
            () => runAction_choiceItem("Choose an ?RARE[Item] to ?GOLDEN[steal].", accessCharListReg()[accessChoiceRegisterIndex()].items),
            () => runAction_waitSeconds(0.1),
            () => runAction_sound("whoosh", 0.5, 1.8),
            () => runAction_editCharItems(accessCharListReg()[accessChoiceRegisterIndex()], accessItemChoiceRegisterItem(), true),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), false, true),
            () => runAction_loadReg_newItem_ACYCLIC("sandbag"),
            () => runAction_editCharItems(accessCharListReg()[accessChoiceRegisterIndex()], accessItemReg()),
        ],
    },

    shaped_glass: {
        // Appearance:
        ref: "shaped_glass", rarity: "rare", info: {name: "?LUNAR[Shaped Glass]",
        description: "?LUNAR[Whilst held], all other characters take ?DMG[+$nreg_otherBonus% Damage] during ?TURN[your Turn]. However, the holder of this Item takes ?DMG[+$nreg_bonus% Damage] during ?TURN[anyone else's Turn].",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.5,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {otherBonus: 1, bonus: 1}},
        numRegRngs: {
            otherBonus: {min: 0.1, max: 0.35, dec: 2},
            bonus: {min: 3, max: 8, dec: 1},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        // No actions - presence is used in computeEffectiveValue_damage
    },

    shield_bat: {
        // Appearance:
        ref: "shield_bat", rarity: "rare", info: {name: "Shield Battery",
        description: "?OHEAL[Overheal HP] equal to your ?HEALTH[Max Health]."},

        // Shop Details:
        cost: 15, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("heal", 0.5, 1.8),
            () => runAction_heal(accessCurrentItemOwner(), charMaxHP(accessCurrentItemOwner()), true)
        ],
    },

    sleeping_bag: {
        // Appearance:
        ref: "sleeping_bag", rarity: "rare", info: {name: "Sleeping Bag",
        description: "Place a Sleeping Bag ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe Sleeping Bag ?TRAP[Trap] causes a character to lose their ?TURN[next Turn] when landed on (single use)."},

        // Shop Details:
        cost: 20, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 5}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Sleeping Bag Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("sleeping_bag", accessTileChoiceRegisterTile(), accessCurrentItemOwner())
        ],
    },

    spectral_pack: {
        // Appearance:
        ref: "spectral_pack", rarity: "rare", info: {name: "Spectral Pack",
        description: "Choose an Item to add to your inventory from a list of $nreg_choices ?SPECTRAL[Spectral Card Items]."},

        // Shop Details:
        cost: 30, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {choices: 3}},
        numRegRngs: {
            choices: {min: 2, max: 9, luck: -1}, // Needs to max at item pool size minus unique item count
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("pack_open", 1, 1),
            () => runAction_choiceItem("Choose an Item to keep.", randomShuffleList(randomItemSelectionFromWeightedPool(itemPool_spectralCards, accessItemNumVals().choices ?? 3))),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), false, true),
            () => runAction_sound("balatrohit", 0.8, 1.5),
        ],
    },

    spinel_tonic: {
        // Appearance:
        ref: "spinel_tonic", rarity: "rare", info: {name: "?LUNAR[Spinel Tonic]",
        description: "?LUNAR[Whilst held], you gain ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] and take ?DMG[$nreg_damageReduction% less Damage].\n" + 
        "At the end of your ?TURN[Turn], you have a ?CHANCE[$nreg_chance% Chance] of gaining a stack of ?DEEPRED[permanent] ?GRAY[Tonic Affliction], applying ?MOVE[-15% Turn Movement].",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementIncrease: 0.8, damageReduction: 0.25, chance: 0.35}},
        numRegRngs: {
            movementIncrease: {min: 0.01, max: 0.05, dec: 2},
            damageReduction: {min: 0.01, max: 0.1, dec: 2},
            chance: {min: 0.6, max: 0.9, dec: 2},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        actionsOnTurnEnd: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), accessItemNumVals().chance ?? 0.35, 3, 0),
            // LOOP v
                () => runAction_sound("plague", 0.3, 0.5),
                () => runAction_effect(accessCurrentTurnChar(), "t_movement_reduction_modifier", {
                    name: "?GRAY[Tonic Affliction]",
                    quip: "?LUNAR[Although permanent, it can be cured.]",
                    imgOverride: "tonic",
                    colourOverride: "#2b347d",
                    persistThroughDeath: true,
                }, {
                    numRegs: {percentDecrease: 0.15}
                }, -1),
                () => runAction_message("?LUNAR[The Tonic burns away at your insides...]", undefined, accessCurrentTurnChar().items.filter(i => i.type.ref === "spinel_tonic")[0]),
        ]
        // Presence used for stat gains
    },

    stone_flux: {
        // Appearance:
        ref: "stone_flux", rarity: "rare", info: {name: "?LUNAR[Stone Flux Pauldron]",
        description: "?LUNAR[Whilst held], you have ?HEALTH[+$nreg_health Max Health], but also ?MOVE[-$nreg_movementDecrease% Turn Movement].",
        quip: "?LUNAR[The Newt isn't a fan of its designs being] ?CORRUPT[tampered with]."},

        // Shop Details:
        cost: 33, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {health: 15, movementDecrease: 0.5}},
        numRegRngs: {
            health: {min: 1, max: 4, luck: -1},
            movementDecrease: {min: 0.8, max: 0.99, dec: 2},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        // No actions - presence is used in computeEffectiveValue_movement
    },

    strength: {
        // Appearance:
        ref: "strength", rarity: "rare", info: {name: "Strength",
        description: "Pick $nreg_cards random numbered ?GRAY[(no symbol)] playing cards inside the ?DECK[Custom Deck] and ?CHAOS[add $nreg_increase to their ranks]."},

        // Shop Details:
        cost: 22, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {cards: 3, increase: 2}, 
        },
        numRegRngs: {
            cards: {min: 4, max: 8, luck: -1},
            increase: {min: 1, max: 5},
        },
        useCondition: () => preconditionEval(
            accessPlayingCardDeck().filter(c => c.charOverride === "").length > 0 // At least 1 numbered card (no letter)
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_sound("mult", 0.7, 1.4),
            () => runAction_loopGen_playingCardList(randomMultipleElementsFromBalancedList(accessPlayingCardDeck().filter(c => c.charOverride === ""), accessItemNumVals().cards), 1),
            // LOOP v
                () => runAction_playingCardReplace(
                    accessCurrentLoopPlayingCard(), 
                    {
                        ...accessCurrentLoopPlayingCard(), 
                        // For non-symbol cards, the values are limited to 1 so the code works around this assumption
                        values: [accessCurrentLoopPlayingCard().values[0] + accessItemNumVals().increase],
                        pokerValues: [accessCurrentLoopPlayingCard().pokerValues[0] + accessItemNumVals().increase]
                    }
                ),
        ],
    },

    super_healing_potion: {
        // Appearance:
        ref: "super_healing_potion", rarity: "rare", info: {name: "?HEALTH[Super Healing Potion]",
        description: "?HEAL[Heal $nreg_heal HP]. After that, gain the ?SUPERHELL[Potion Sickness] Effect for ?TURN[$nreg_turns Turns], reducing all ?HEAL[Healing] by $nreg_sicknessReduction%."},

        // Shop Details:
        cost: 16, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 20, turns: 2, sicknessReduction: 0.9}},
        numRegRngs: {
            heal: {min: 10, max: 30},
            turns: {min: 2, max: 5, luck: -1},
            sicknessReduction: {min: 0.7, max: 0.99, luck: -1, dec: 2},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth < charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_sound("heal", 0.5, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal),
            () => runAction_effect(accessCurrentItemOwner(), "t_healing_decrease_modifier", {
                name: "?SUPERHELL[Potion Sickness]",
                imgOverride: "potion_sickness",
            }, {
                numRegs: {percentDecrease: accessItemNumVals().sicknessReduction}
            }, accessItemNumVals().turns)
        ],
    },

    temperance: {
        // Appearance:
        ref: "temperance", rarity: "rare", info: {name: "Temperance",
        description: "Gain ?MONEY[Money] equal to the total ?GOLDEN[Sell Value] of all ?RARE[Items] in your inventory ?GRAY[(excluding this one)].",
        quip: "The default sell value for an Item is half of its cost."},

        // Shop Details:
        cost: 3, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().items.length > 1),
        actionsOnUse: [
            () => runAction_sound("money", 1, 1.2),
            () => runAction_money(accessCurrentItemOwner(), accessCurrentItemOwner().items.map(i => i.sellValue).reduce((a,b)=>a+b)),
        ],
    },

    tougher_times: {
        // Appearance:
        ref: "tougher_times", rarity: "rare", info: {name: "Tougher Times",
        description: "Gain the Tougher Times Effect for ?TURN[$nreg_turns Turns], giving a ?CHANCE[$nreg_chance% Chance] of blocking incoming ?DMG[Damage]. Whilst active, total ?MOVE[Turn Movement] is capped at " + IMMORTAL_MOVEMENT_CAP + "."},

        // Shop Details:
        cost: 25, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {chance: 0.25, turns: 2}},
        numRegRngs: {
            chance: {min: 0.1, max: 0.6},
            turns: {min: 2, max: 5, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("whoosh", 0.8, 1.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_chance_to_block_damage", 
                {name: "Tougher Times", colourOverride: "#96652a"}, 
                {numRegs: {chance: accessItemNumVals().chance}}, 
                accessItemNumVals().turns
            ),
        ],
    },

    white_monster: {
        // Appearance:
        ref: "white_monster", rarity: "rare", info: {name: "White Monster 6-Pack",
        description: "?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] for ?TURN[1 Turn]. ?DEEPRED[Drinking multiple at once is] ?DMG[not recommended]."},

        // Shop Details:
        cost: 34, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 6,
        regs: {numRegs: {movementIncrease: 0.2}},
        numRegRngs: {
            startDurability: {min: 1, max: 20, luck: -1},
            movementIncrease: {min: 0.01, max: 0.59, dec: 2, luck: -1},
        },
        useCondition: () => preconditionEval(
            accessCurrentItemOwner().player || // Stops only bots from repeating this item (otherwise they just kill themselves)
            accessCurrentItemOwner().statusEffects.filter(e => e.type.info.name === "White Monster Boost").length === 0
        ),
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_ifElse_charHasEffect(accessCurrentItemOwner(), "White Monster Boost", true, 2, 0),
            // TRUE v
                () => runAction_waitSeconds(0.2),
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), 35, "$name ?DEEPRED[overdosed on White Monster]."),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", { // Triggers as long as the player survives.
                name: "White Monster Boost",
                colourOverride: "#b6b6b6",
            }, {numRegs: {
                increase: accessItemNumVals().movementIncrease
            }}, 1, false),
        ],
    },

    void_potential: {
        // Appearance:
        ref: "void_potential", rarity: "rare", info: {name: "?VIOLET[Void Potential]",
        description: "Choose an Item to add to your inventory from a list of $nreg_choices ?BLUE[Risk of Rain 2] Items."},

        // Shop Details:
        cost: 35, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {choices: 3}},
        numRegRngs: {
            choices: {min: 2, max: 9, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("pack_open", 1, 1),
            () => runAction_choiceItem("Choose an Item to keep.", randomShuffleList(randomItemSelectionFromWeightedPool(itemPool_ror2, accessItemNumVals().choices ?? 3))),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), false, true),
            () => runAction_sound("balatrohit", 0.8, 1.5),
        ],
    },

    // EPIC

    aegis: {
        // Appearance:
        ref: "aegis", rarity: "epic", info: {name: "?TRIACTIS[Aegis]",
        description: "Your effective ?HEALTH[Max Health] is doubled until your next ?DEEPRED[death].",
        quip: "The doubling is computed after all +/- effects, and updates with changes to your ?HEALTH[Max Health]."},

        // Shop Details:
        cost: 30, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("tungsten", 0.4, randomNumberRange(1.5, 1.7)),
            () => runAction_effect(accessCurrentItemOwner(), "aegis", {}, {}, -1, false),
        ],
    },

    arc_star: {
        // Appearance:
        ref: "arc_star", rarity: "epic", info: {name: "?ICESTEEL[Arc Star].",
        description: "Choose a character within ?DIST[$nreg_distance ETu]. Deal ?DMG[$nreg_stickDamage Damage] to them and apply ?MOVE[-$nreg_slowness% Turn Movement] to them for ?TURN[a single Turn]." + 
        "\nAfter their ?TURN[turn] ends, they will ?ICESTEEL[explode] and deal ?DMG[$nreg_explosionDamage AoE Damage] to all characters within a ?DIST[$nreg_explosionRadius ETu] radius of them."},

        // Shop Details:
        cost: 27, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 15, stickDamage: 1, slowness: 0.2, explosionDamage: 5, explosionRadius: 3}},
        numRegRngs: {
            distance: {min: 5, max: 35, dec: 1},
            stickDamage: {min: 2, max: 4, luck: -1},
            slowness: {min: 0.05, max: 0.3, dec: 1, luck: 1},
            explosionDamage: {min: 2, max: 10, luck: -1},
            explosionRadius: {min: 1.5, max: 5.5, dec: 1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your ?ICESTEEL[Arc Star] at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().stickDamage ?? 1, "$name was ?DEEPRED[impaled] by $culprit's ?ICESTEEL[Arc Star].", {sfx: "arc_hit", vol: 0.7}),
            // Effects use accessDamageDealtReg().target so that parried attacks also inflict effects onto the user
            () => runAction_effect(accessDamageDealtReg().target, "t_movement_reduction_modifier", {
                name: "Stuck",
                colourOverride: "#3470a5",
                imgOverride: "down_arrow",
            }, {
                numRegs: {percentDecrease: accessItemNumVals().slowness}
            }, 1),
            () => runAction_effect(accessDamageDealtReg().target, "t_explode_on_effect_end", {
                name: "Primed ?ICESTEEL[Arc Star]",
                quip: "I think now is a great time to run towards Milan.",
                colourOverride: "#07939f",
            }, {
                numRegs: {damage: accessItemNumVals().explosionDamage, radius: accessItemNumVals().explosionRadius},
                strRegs: {sfx: "arc_expl", selfMessage: "$name was ?DEEPRED[blown to bits] by " + accessCurrentItemOwner().display.displayName + "'s ?ICESTEEL[Arc Star]."}
            }, 1),
        ],
    },

    aurelionite: {
        // Appearance:
        ref: "aurelionite", rarity: "epic", info: {name: "?GOLDEN[Aurelionite Fragment]",
        description: "Choose $nreg_items Items to add to your inventory from a list of $nreg_choices ?BLUE[Risk of Rain 2 Items]."},
        imgOverride: "halcyon",

        // Shop Details:
        cost: 88, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {items: 3, choices: 5}},
        numRegRngs: {
            items: {min: 2, max: 6, luck: -2},
            choices: {min: 3, max: 9, luck: -1}, // Needs to max at item pool size minus unique item count
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("pack_open", 1, 1),
            () => runAction_loadReg_numValueReg(Math.min(accessItemNumVals().items, accessItemNumVals().choices)), // Incase items > choices
            () => runAction_loadReg_itemList(randomShuffleList(randomItemSelectionFromWeightedPool(itemPool_ror2, accessItemNumVals().choices ?? 5))),
            () => runAction_loopGen_number(accessNumValueReg(), 5),
            // LOOP v
                () => runAction_choiceItem("Choose an Item to keep\n?RARE[(" + accessNumValueReg() + " remaining)]", accessItemListReg()),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), false, true),
                () => runAction_loadReg_itemList(accessItemListReg().filter(i => i !== accessItemChoiceRegisterItem())), // Remove chosen item
                () => runAction_loadReg_numValueReg(accessNumValueReg() - 1), // Decrement items remaining counter
                () => runAction_sound("balatrohit", 0.8, 1.5),
        ],
    },

    banana_farm: {
        // Appearance:
        ref: "banana_farm", rarity: "epic", info: {name: "?YELLOW[Banana Farm]",
        description: "Whilst held, gain ?MONEY[$$nreg_money] at the ?TURN[end of your Turn]. Payouts are affected by ?MONEY[Income bonuses]."},

        // Shop Details:
        cost: 70, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {money: 5}},
        numRegRngs: {
            money: {min: 3, max: 8},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        actionsOnTurnEnd: [
            () => runAction_sound("money", 0.4, randomNumberRange(1.2, 1.4)),
            () => runAction_money(accessCurrentTurnChar(), computeEffectiveValue_income(accessItemNumVals().money, accessCurrentTurnChar())),
            () => runAction_alert("Bananas!", {cols: ['#ffd700', '#ffe75c', '#ffd700'], dir: 44}, true, accessItemReg()),
        ]
    },

    banana_peel: {
        // Appearance:
        ref: "banana_peel", rarity: "epic", info: {name: "?BLESS[Banana Peel]",
        description: "Place a ?BLESS[Banana Peel] ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe ?BLESS[Banana Peel] ?TRAP[Trap] causes a character to slip over when walked into, dealing ?DMG[1 Damage] and ending their Turn early (single-use)."},

        // Shop Details:
        cost: 7, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 5}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?BLESS[Banana Peel] ?TRAP[Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("banana_peel", accessTileChoiceRegisterTile(), accessCurrentItemOwner())
        ],
    },

    band_fire: {
        // Appearance:
        ref: "band_fire", rarity: "epic", info: {name: "?FIRE[Kjaro's] Band",
        description: "Deal ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_distance ETu]" + 
        "\nIf they receive at least ?DMG[$nreg_upperDamage Damage], ignite them with ?FIRE[Runic Flames] for ?TURN[$nreg_duration Turns] which deal ?DMG[$nreg_fireDamage Damage] at the ?TURN[end of their Turn]."},
        imgOverride: "kjaros_band",

        // Shop Details:
        cost: 40, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 2, distance: 20, upperDamage: 4, duration: 3, fireDamage: 3}},
        numRegRngs: {
            damage: {min: 1, max: 4},
            distance: {min: 10, max: 40, dec: 1},
            upperDamage: {min: 4, max: 6, luck: 1},
            duration: {min: 2, max: 6},
            fireDamage: {min: 2, max: 5},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your ?FIRE[Kjaro's] Band at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_sound("band", 0.5, 1.3),
            () => runAction_waitSeconds(0.35),
            () => runAction_loadReg_numValueReg(accessCharListReg()[accessChoiceRegisterIndex()].currentHealth), // Store current health for future comparison
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[bludgeoned] by $culprit's runic band."),
            () => runAction_ifElse_condition(accessDamageDealtReg().healthLost >= accessItemNumVals().upperDamage, 3, 0),
            // TRUE v
                // If this holds, the band did enough damage for the extra effect to trigger.
                () => runAction_effect(accessDamageDealtReg().target, "t_damage_fixed_on_turn_end", {
                    name: "?FIRE[Runic Flame Tornado]",
                    colourOverride: "#ff680a",
                    imgOverride: "flame",
                }, {
                    numRegs: {damage: accessItemNumVals().fireDamage},
                    strRegs: {damageMessage: "$name ?DEEPRED[was engulfed] in a ?FIRE[Runic Flame Tornado]."}
                }, accessItemNumVals().duration),
                () => runAction_sound("voice", 1, 2.5),
                () => runAction_alert("?FIRE[Critical Hit!]", undefined, true),
        ],
    },

    band_ice: {
        // Appearance:
        ref: "band_ice", rarity: "epic", info: {name: "?ICE[Runald's] Band",
        description: "Deal ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_distance ETu]" + 
        "\nIf they receive at least ?DMG[$nreg_upperDamage Damage], blast them with ?ICE[Runic Ice] for ?TURN[$nreg_duration Turns] which applies ?MOVE[-$nreg_movementDecrease% Turn Movement]."},
        imgOverride: "runalds_band",

        // Shop Details:
        cost: 40, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 2, distance: 20, upperDamage: 4, duration: 3, movementDecrease: 0.6}},
        numRegRngs: {
            damage: {min: 1, max: 4},
            distance: {min: 10, max: 40, dec: 1},
            upperDamage: {min: 4, max: 6, luck: 1},
            duration: {min: 2, max: 6},
            movementDecrease: {min: 0.5, max: 0.8, dec: 2},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your ?GLASS[Runald's] Band at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_sound("band", 0.5, 1.3),
            () => runAction_waitSeconds(0.35),
            () => runAction_loadReg_numValueReg(accessCharListReg()[accessChoiceRegisterIndex()].currentHealth), // Store current health for future comparison
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[bludgeoned] by $culprit's runic band."),
            () => runAction_ifElse_condition(accessDamageDealtReg().healthLost >= accessItemNumVals().upperDamage, 4, 0),
            // TRUE v
                // If this holds, the band did enough damage for the extra effect to trigger.
                () => runAction_effect(accessDamageDealtReg().target, "t_movement_reduction_modifier", {
                    name: "?ICE[Runic Ice]",
                    colourOverride: "#0ab1ff",
                    imgOverride: "frozen",
                }, {
                    numRegs: {percentDecrease: accessItemNumVals().movementDecrease},
                }, accessItemNumVals().duration),
                () => runAction_sound("voice", 1, 2.5),
                () => runAction_sound("freeze", 1, 0.8),
                () => runAction_alert("?GLASS[Critical Hit!]", undefined, true),
        ],
    },

    bathbomb: {
        // Appearance:
        ref: "bathbomb", rarity: "epic", info: {name: "?BATHBOMB[Interdimensional Bath Bomb]",
        description: "Choose a Tile within ?DIST[$nreg_distance ETu]. ?RAINBOW[Reroll] every Tile within a ?DIST[$nreg_radius ETu] radius of it.",
        quip: "Some Tile are ?DEEPRED[Locked] and cannot be rerolled. Any present ?TRAP[Traps] on rerolled Tiles will remain unaffected."},

        // Shop Details:
        cost: 30, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 10, radius: 3}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            radius: {min: 2, max: 9},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to throw your ?BATHBOMB[Interdimensional Bath Bomb] at.", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("bathbomb", 0.5, randomNumberRange(0.8, 1.2)),
            () => runAction_overlay("bathbomb", "#c891ff", 0.8, 10, 10, 1000),
            () => runAction_loopGen_tileList(tlList_unlocked(true, tlList_withinDist(accessTileChoiceRegisterTile(), tileUnitsToDist(accessItemNumVals().radius ?? 3) + 10)), 1),
            // LOOP v
                () => runAction_tileTypeUpdate(accessCurrentLoopTile(), randomSingleElementFromWeightedList(tilePool_generalRandom)),
            () => runAction_tileReactivityUpdate(),
        ],
    },

    bed: {
        // Appearance:
        ref: "bed", rarity: "epic", info: {name: "Bed",
        description: "Set your ?SPAWN[Spawn Point] to the Tile you are currently standing on. It will remain as that Tile until a ?SPAWN[Spawn Point Tile] further than it is reached.", 
        quip: "I sure can't wait to use this in a different Dimension."},

        // Shop Details:
        cost: 32, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(
            accessCurrentItemOwner().onTile !== accessCurrentItemOwner().spawnTile
        ),
        actionsOnUse: [
            () => runAction_ifElse_condition(!isCharInDimension(accessCurrentItemOwner(), MapDimension.overworld), 3, 1),
            // TRUE v
                () => runAction_sound("explosion", 1, 2),
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), 5000, "$name died to ?DEEPRED[intentional game design]."),
                () => runAction_message("Upon using the Bed, it exploded for some reason. You took ?DMG[5000 Damage]."),
            // FALSE v
                () => runAction_updateSpawn(),
        ],
    },

    blast_shower: {
        // Appearance:
        ref: "blast_shower", rarity: "epic", info: {name: "Blast Shower",
        description: "Cure all (curable) Negative Status Effects."},

        // Shop Details:
        cost: 40, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {},
        numRegRngs: {
            startDurability: {min: 1, max: 6, luck: 1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().statusEffects.some(e => !e.type.uncurable && e.type.category == "negative")),
        actionsOnUse: [
            () => runAction_sound("whoosh", 0.8, 1.6),
            () => runAction_cleanseCategoryEffects(accessCurrentItemOwner(), "negative"),
        ],
    },

    chance_doll: {
        // Appearance:
        ref: "chance_doll", rarity: "epic", info: {name: "?CSHRINE[Chance Doll]",
        description: "Whilst held, ?CSHRINE[Shrine of Chance Tiles] are guaranteed to give ?RARE[Rare] or better Items.\nOffering to a ?CSHRINE[Shrine of Chance] has a ?CHANCE[15% Chance] of destroying this Item, even if no random Item is received."},

        // Shop Details:
        cost: 77, weightModifier: 0.8,
        unique: true, // Powerful + Can't really stack passive effect

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: CANNOT_USE, // Cannot be used normally
        actionsOnUse: [], // Cannot be used normally
        // Presence is used in the Shrine of Chance Tile
    },

    chorus_fruit: {
        // Appearance:
        ref: "chorus_fruit", rarity: "epic", info: {name: "?CHAOS[Chorus Fruit]",
        description: "Randomly teleport ?NRANGE[(-7 -> 7)] tiles. Triggers the Tile's effects upon landing."},

        // Shop Details:
        cost: 8, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("teleport", 0.8, 1),
            () => runAction_overlay("tp", "#b964d3", 0.5, 10, 0, 400),
            () => runAction_loadReg_rollRangeRng(accessCurrentItemOwner(), -7, 7, -70, 70),
            () => runAction_teleport(accessCurrentItemOwner(), accessRngRangeRegisterVal(), true),
        ],
    },

    cloverwing: {
        // Appearance:
        ref: "cloverwing", rarity: "epic", info: {name: "?LUCK[Cloverwing]",
        description: "Slightly increase the odds of rarer ?RARE[Items] appearing in your ?SHOP[Turn Shops]. Effect stacks with other ?LUCK[Cloverwings].",
        quip: "If you know where this is from you have my upmost respect."},

        // Shop Details:
        cost: 44, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.7, 1.8),
            () => runAction_effect(
                accessCurrentItemOwner(), 
                "t_turn_shop_streamline_factor_increase", 
                {}, 
                {numRegs: {increase: 0.25}}, 
                -1
            )
        ],
    },

    cryptid: {
        // Appearance:
        ref: "cryptid", rarity: "epic", info: {name: "?SPECTRAL[Cryptid]",
        description: "Select a non-?UNIQUE[Unique] ?RARE[Item] or Dice in your inventory and gain ?SPECTRAL[$nreg_copies extra Exact Copies] of it."},

        // Shop Details:
        cost: 90, weightModifier: 0.7,
        unique: true, // Mainly to prevent Cryptid copying itself

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {copies: 2}},
        numRegRngs: {
            copies: {min: 3, max: 8, luck: -1},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().items.filter(i => !i.type.unique).length > 0),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.7),
            () => runAction_choiceItem("Choose an Item to ?SPECTRAL[copy].", accessCurrentItemOwner().items.filter(i => !i.type.unique)),
            () => runAction_loopGen_number(accessItemNumVals().copies, 1),
            // LOOP v
                () => runAction_editCharItems(accessCurrentItemOwner(), cloneItem(accessItemChoiceRegisterItem()), false, true), 
            () => runAction_sound("heal", 0.4, 2),
        ],
    },

    death: {
        // Appearance:
        ref: "death", rarity: "epic", info: {name: "?DEEPRED[Death]",
        description: "Shows $nreg_choices playing cards from the ?DECK[Custom Deck]. Whichever card you choose, the rest will become ?SPECTRAL[exact copies] of that card."},

        // Shop Details:
        cost: 40, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {choices: 5}, 
        },
        numRegRngs: {
            choices: {min: 6, max: 10, luck: -2},
        },
        useCondition: () => preconditionEval(
            accessPlayingCardDeck().length >= accessPrecondItemNumVals().choices
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_loadReg_playingCardList(randomMultipleElementsFromBalancedList(accessPlayingCardDeck(), accessItemNumVals().choices)),
            () => runAction_choicePlayingCard("Choose a card to make the others ?SPECTRAL[copy].", accessPlayingCardListReg()),
            () => runAction_loopGen_playingCardList(accessPlayingCardListReg(), 1), // Just go through all the cards since its fine to overrite the template with itself
            // LOOP v
                () => runAction_playingCardReplace(
                    accessCurrentLoopPlayingCard(), 
                    {...accessPlayingCardChoiceReg()}
                ),
            () => runAction_sound("balatrohit", 1, 0.7),
        ],
    },

    deja_vu: {
        // Appearance:
        ref: "deja_vu", rarity: "epic", info: {name: "Deja Vu",
        description: "For ?TURN[$nreg_duration Turns], retrigger all pulled ?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Cards $nreg_extraTimes extra times during ?TURN[your Turn]."},

        // Shop Details:
        cost: 35, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {extraTimes: 1, duration: 3}},
        numRegRngs: {
            extraTimes: {min: 1, max: 7, luck: -2},
            duration: {min: 1, max: 10, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.7),
            () => runAction_effect(accessCurrentItemOwner(), "t_retrigger_cards", {
                name: "Red Seal",
                colourOverride: '#ff6b6b',
            }, {
                numRegs: {extraTimes: accessItemNumVals().extraTimes}
            }, accessItemNumVals().duration),
        ],
    },

    ebay: {
        // Appearance:
        ref: "ebay", rarity: "epic", info: {name: "?LEGENDARY[e]?RARE[b]?MONEY[a]?UNCOMMON[y]",
        description: "Enter an ?SHOP[Item Shop] with 8 slots."},

        // Shop Details:
        cost: 39.99, weightModifier: 0.7,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.7, 1),
            () => runAction_shop({
                // Default shop settings
                whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                whitelistItems: [],
                diceFrequency: 0.3,
                corruptFrequency: 0.02, 
                priceMult: 1,
                sellMult: 1,
                totalItems: 8,
                streamlineFactor: 1,
                rerollCost: 20,
            }),
        ],
    },

    enchanting_table: {
        // Appearance:
        ref: "enchanting_table", rarity: "epic", info: {name: "?ENCHANT[Enchanting Table]",
        description: "Equip a D$nreg_diceRange with exactly $nreg_modifiers random Modifiers.",
        quip: "I definitely recommend ?CORRUPT[corrupting] this one."},

        // Shop Details:
        cost: 32, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {diceRange: 6, modifiers: 3}},
        numRegRngs: {
            diceRange: {min: 1, max: 10, luck: 1},
            modifiers: {min: 4, max: 12, luck: -2},
        },
        useCondition: () => preconditionEval(charCanEquipDice(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("enchant", 1, 1),
            () => runAction_loadReg_newDice(
                "d" + (accessItemNumVals().diceRange ?? 6) as DiceTypeRef, 
                randomModifiersOfFixedCount(accessItemNumVals().modifiers, 1.5, DICE["d" + (accessItemNumVals().diceRange ?? 6) as DiceTypeRef].incompatibleModifiers)
            ),
            () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg()),
        ],
    },

    error_corruptor: {
        // Appearance:
        ref: "error_corruptor", rarity: "epic", info: {name: "?CORRUPT[❒❒❒❒❒❒❒❒❒❒❒❒❒]",
        description: "Select a non-Dice Item in your inventory and ?CORRUPT[Corrupt] it (if possible).\n?CORRUPT[Corrupted] Items have their numeric values randomised. An Item which is already ?CORRUPT[Corrupted] can be selected to re-roll its values.",
        quip: "The remaining uses of the chosen Item, if any, will not be changed."},
        imgOverride: "error_joker",

        // Shop Details:
        cost: 0.13, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().items.filter(i => isItemCorruptable(i.type.ref, true)).length > 0),
        actionsOnUse: [
            () => runAction_choiceItem("Choose an Item to ?CORRUPT[Corrupt].", accessCurrentItemOwner().items.filter(i => isItemCorruptable(i.type.ref, true))),
            () => runAction_sound("whoosh", 1.5, 0.2),
            () => runAction_itemCorrupt(accessItemChoiceRegisterItem()),
            () => runAction_message("Your Item was successfully ?CORRUPT[Corrupted].", undefined, accessItemChoiceRegisterItem())
        ],
    },

    /*evil_crow: {
        // Appearance:
        ref: "evil_crow", rarity: "epic", info: {name: "?HELL[Evil Ass Crow]",
        description: "Gain a random ?RARE[Item] from another character's Inventory."},

        // Shop Details:
        cost: 20, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessDroppedItemsTrapList().length > 0),
        actionsOnUse: [
            () => runAction_sound("crow", 0.5, randomNumberRange(0.8, 0.9)),

        ],
    },*/

    feedbacker: {
        // Appearance:
        ref: "feedbacker", rarity: "epic", info: {name: "?HELL[Feedbacker]",
        description: "Gain the ?HELL[Parry] Effect for ?TURN[$nreg_turns Turns]." +
        "\nUpon taking ?DMG[Damage] from an ?RARE[Item] or ?TRAP[Trap] cast by another character, you will perfectly ?HELL[Parry] it and cause them to take the ?DMG[Damage] instead.",
        quip: "Note that ?HELL[Parry] will not do anything whilst ?GOLDEN[Soulbond] is active. There are also other exceptions, including ?DMG[AoE Damage] and already ?HELL[Parried] attacks."},

        // Shop Details:
        cost: 44, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 6}},
        numRegRngs: {
            turns: {min: 3, max: 12},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("parry", 0.5, 2),
            () => runAction_effect(accessCurrentItemOwner(), "parry", {}, {}, accessItemNumVals().turns ?? 6),
        ],
    },

    glowing_paper: {
        // Appearance:
        ref: "glowing_paper", rarity: "epic", info: {name: "?BLESS[Guy Looking at Glowing Paper]",
        description: "Draw a ?BLESS[Blessing Card]."},

        // Shop Details:
        cost: 48, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_overlay("blessingcard", "#f9ffa1", 0.4, 0, 0, 2000),
            () => runAction_card("blessing"),
        ],
    },

    gold_bar: {
        // Appearance:
        ref: "gold_bar", rarity: "epic", info: {name: "?GOLDEN[Gold Bar]",
        description: "Does nothing. Sells for a lot of ?MONEY[Money].",
        quip: "Generational random Item pull."},

        // Shop Details:
        cost: 1998, weightModifier: 0.7,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: CANNOT_USE,
        actionsOnUse: [], // Doesn't do anything
    },

    growth_nectar: {
        // Appearance:
        ref: "growth_nectar", rarity: "epic", info: {name: "?DEW[Growth Nectar]",
        description: "Gain the ?DEW[Growth Nectar] Effect for ?TURN[$nreg_turns Turns], giving ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] per Positive Effect that you have.",
        quip: "Does not count ?GTURN[Global Effects]. The ?DEW[Growth Nectar] Effect DOES count."},

        // Shop Details:
        cost: 40, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 4, movementIncrease: 0.15}},
        numRegRngs: {
            turns: {min: 2, max: 10, luck: -1},
            movementIncrease: {min: 0.08, max: 0.4, luck: -1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.8, 1.8),
            () => runAction_effect(accessCurrentItemOwner(), "growth_nectar", {}, {numRegs: {percentIncrease: accessItemNumVals().movementIncrease}}, accessItemNumVals().turns ?? 4)
        ],
    },

    hallowed_shrine: {
        // Appearance:
        ref: "hallowed_shrine", rarity: "epic", info: {name: "?HSHRINE[Hallowed Shrine]",
        description: "?RARE[If NOT used this Turn]: Pull a ?DEEPRED[Curse Card] and ?HSHRINE[upgrade the stored rewards]. " + 
            "Each upgrade will always increase the Items' ?LEGENDARY[Rarity] by one level, and has a ?CHANCE[33% Chance] to also increase the number of Items given by 1." + 
            "\n?RARE[If used once this Turn]: Destroy this Item and ?HSHRINE[gain the stored rewards]. The rewards will be ?DEEPRED[lost] if the last usage is left for a new ?TURN[Turn]." + 
            "\n?HSHRINE[Current reward]: $sreg_rewardString."},

        // Shop Details:
        cost: 0.33, weightModifier: 0.7,
        unique: true,

        // Behaviour:
        startDurability: 7,
        regs: {numRegs: {items: 0, itemRarity: -1 /* starts with no items */}, strRegs: {rewardString: "Nothing"}},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            // Actions depends on the presence of hallowed_shrine effect
            () => runAction_ifElse_condition(accessCurrentItemOwner().statusEffects.filter(e => e.type.ref === "hallowed_shrine").length === 0, 6, 9),
            // TRUE v
                // The item has NOT been used this turn. Pull a curse card, execute the upgrades, give the indicator effect.
                () => runAction_sound("cshrine", 0.6, 0.6),
                () => runAction_effect(accessCurrentItemOwner(), "hallowed_shrine", {}, {}, 1, false),
                () => runAction_itemEditRegs(accessItemReg(), {
                    numRegs: {
                        // Items has a 30% chance to increase with no limit. Guaranteed to go from 0 to 1 on first use.
                        items: accessItemNumVals().items + (accessItemNumVals().items === 0 || hitChance(computeEffectiveValue_chance(0.33, accessCurrentItemOwner())) ? 1 : 0),
                        // ItemRarity always increases unless already at the max of 4 (legendary since common is 0)
                        itemRarity: Math.min(accessItemNumVals().itemRarity + 1, 4),
                    },
                }),
                () => runAction_itemEditRegs(accessItemReg(), { // In a new action to use the updated itemRarity value
                    strRegs: {
                        rewardString: "$nreg_items " + [
                            "?COMMON[Common]", 
                            "?UNCOMMON[Uncommon]", 
                            "?RARE[Rare]",
                            "?EPIC[Epic]",
                            "?LEGENDARY[Legendary]"
                        ][accessItemNumVals().itemRarity] + " Item" + (accessItemNumVals().items === 1 ? "" : "s")
                    },
                }),
                () => runAction_message("Upgrade successful... at a ?DEEPRED[cost].", undefined, accessItemReg()),
                () => runAction_card("curse"),
            // FALSE v
                () => runAction_sound("pack_open", 0.6, 0.6),
                () => runAction_cleanseEffect(accessCurrentItemOwner(), "hallowed_shrine", false, true),
                () => runAction_ifElse_condition(accessItemReg().durability !== 0, 1), // Only destroy item if not already destroyed
                // TRUE v
                    () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), true, true),
                () => runAction_loadReg_numValueReg(accessItemNumVals().itemRarity),
                () => runAction_loopGen_number(accessItemNumVals().items ?? 1, 2),
                // LOOP v
                    () => runAction_loadReg_newItem_ACYCLIC(
                        randomSingleItemRefFromWeightedPool_ACYCLIC(
                            getFullItemPoolWithBalancedWeightings(false, false, 
                                // This removes the only right rarity from the blacklist
                                ["common", "uncommon", "rare", "epic", "legendary"].filter((_, i) => i !== accessNumValueReg()) as ItemRarity[]
                            )
                        )
                    ),
                    () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    hermit: {
        // Appearance:
        ref: "hermit", rarity: "epic", info: {name: "?TAROT[Hermit]",
        description: "Double your ?MONEY[Money].",
        quip: "The Item... called Hermit... is... purple..."},

        // Shop Details:
        cost: 20, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("money", 1, 1.5),
            () => runAction_money(accessCurrentItemOwner(), accessCurrentItemOwner().money),
        ],
    },

    hesitant: {
        // Appearance:
        ref: "hesitant", rarity: "epic", info: {name: "Hesitant Front Runners",
        description: "Apply Slowness to all characters in front of you for their ?TURN[next Turn], giving them ?MOVE[-$nreg_movementDecrease% Turn Movement]."},
        imgOverride: "red_skill",

        // Shop Details:
        cost: 39, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementDecrease: 0.25}},
        numRegRngs: {
            movementDecrease: {min: 0.2, max: 0.5, luck: -1, dec: 2},
        },
        useCondition: () => preconditionEval(
            chList_xPosGreaterThan(getTileGlobalXPos(accessCurrentItemOwner().onTile), true, 
                chList_inDimension(getTileDimension(accessCurrentItemOwner().onTile))).length > 0
        ),
        actionsOnUse: [
            () => runAction_loadReg_charList(
                chList_xPosGreaterThan(getTileGlobalXPos(accessCurrentItemOwner().onTile), true, 
                    chList_inDimension(getTileDimension(accessCurrentItemOwner().onTile)))
            ), 
            () => runAction_sound("whoosh", 0.4, 0.5),
            () => runAction_loopGen_charList(accessCharListReg(), 1),
            // LOOP v
                () => runAction_effect(accessCurrentLoopChar(), "t_movement_reduction_modifier", {
                    name: "Decreased Velocity",
                    colourOverride: "#bb5a5a",
                }, {
                    numRegs: {percentDecrease: accessItemNumVals().movementDecrease},
                }, 1),
        ],
    },

    hypno_shroom: {
        // Appearance:
        ref: "hypno_shroom", rarity: "epic", info: {name: "?UNIQUE[Hypno-shroom]",
        description: "Place a ?UNIQUE[Hypno-shroom] ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu].\nThe ?UNIQUE[Hypno-shroom] ?TRAP[Trap] causes a character's remaining ?MOVE[Movement] to be multiplied by ?MOVE[-$nreg_mult] when walked into (single-use)."},

        // Shop Details:
        cost: 40, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 8, mult: 2}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            mult: {min: 0.1, max: 4.0, dec: 1, luck: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?UNIQUE[Hypno-shroom] ?TRAP[Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_trap("hypno_shroom", accessTileChoiceRegisterTile(), accessCurrentItemOwner(), {numRegs: {mult: accessItemNumVals().mult}})
        ],
    },

    infinity_gauntlet: {
        // Appearance:
        ref: "infinity_gauntlet", rarity: "epic", info: {name: "The ?GAUNTLET[Infinity Gauntlet]",
        description: "Each alive character has a ?CHANCE[$nreg_chance% Chance] of taking ?DMG[$nreg_damage AoE Damage].",
        quip: "?CHAOS[\"The hardest choices require the strongest wills.\"]"},

        // Shop Details:
        cost: 50, weightModifier: 0.3,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {chance: 0.5, damage: 999999}},
        numRegRngs: {
            chance: {min: 0.1, max: 0.9, dec: 2},
            damage: {min: 500000, max: 1500000},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("gauntlet", 0.8, 1),
            () => runAction_overlay("gauntlet", "#ffffff", 1, 200, 300, 5000),
            () => runAction_waitSeconds(0.2),
            () => runAction_loopGen_charList(chList_alive(true, chList_notThisTurn()), 2), // Ensures current turn player dies last to prevent early action removal
            // LOOP v
                () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance ?? 0.5, 1), // Uses accessCurrentItemOwner for chance effective val
                // TRUE v
                    () => runAction_damage(accessCurrentItemOwner(), accessCurrentLoopChar(), accessItemNumVals().damage ?? 999999, "$name ?DEEPRED[faded to dust] after $culprit's snap.", undefined, false, false),
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance ?? 0.5, 1),
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentTurnChar(), accessItemNumVals().damage ?? 999999, "$name ?DEEPRED[faded to dust] after $culprit's snap.", undefined, false, false),
        ],
    },

    ironskin_potion: {
        // Appearance:
        ref: "ironskin_potion", rarity: "epic", info: {name: "?METAL[Ironskin] Potion",
        description: "Gain the ?METAL[Ironskin] Effect for ?TURN[$nreg_turns Turns], reducing all incoming ?DMG[Damage] by $nreg_damageReduction. You will still take a minimum of ?DMG[1 Damage])."},

        // Shop Details:
        cost: 26, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damageReduction: 8, turns: 4}},
        numRegRngs: {
            damageReduction: {min: 5, max: 12},
            turns: {min: 2, max: 8},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_effect(accessCurrentItemOwner(), "t_damage_reduction_flat", {
                name: "?METAL[Ironskin]",
                colourOverride: "#b1a689",
            }, {numRegs: {damageReduction: accessItemNumVals().damageReduction}}, accessItemNumVals().turns)
        ],
    },

    juggernaut: {
        // Appearance:
        ref: "juggernaut", rarity: "epic", info: {name: "?METAL[Juggernaut Helmet]",
        description: "Gain the ?METAL[Juggernaut] Effect for ?TURN[$nreg_turns Turns]. Whilst active, you deal ?DMG[$nreg_damage AoE Damage] to any character on Tiles that you pass whilst ?MOVE[moving]. It also allows you to bypass \"can't overtake\" Effects.",
        quip: "?METAL[\"Don't you know who I am?\"]"},

        // Shop Details:
        cost: 46, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 2, damage: 10}},
        numRegRngs: {
            turns: {min: 1, max: 6},
            damage: {min: 5, max: 25},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("tungsten", 0.4, 0.8),
            () => runAction_effect(accessCurrentItemOwner(), "juggernaut", {}, {numRegs: {damage: accessItemNumVals().damage}}, accessItemNumVals().turns)
        ],
    },

    mantis_sleep: {
        // Appearance:
        ref: "mantis_sleep", rarity: "epic", info: {name: "?VIOLET[Spore Slumber]",
        description: "Apply ?VIOLET[Slumber] a character within ?DIST[$nreg_distance ETu], causing them to lose their ?TURN[next Turn].",
        quip: "?OHEAL[\"You look tired...\"]"},

        // Shop Details:
        cost: 29, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 8}},
        numRegRngs: {
            distance: {min: 1, max: 40, dec: 1, luck: -1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to put to ?VIOLET[sleep]...", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("plague", 0.3, 0.5),
            () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "t_turn_loss_hidden", {}, {strRegs: {message: "<i>?OHEAL[\"Take a nap...\"]</i>\nYou've lost this Turn."}}, 1, false, true),
        ],
    },

    monopoly: {
        // Appearance:
        ref: "monopoly", rarity: "epic", info: {name: "?MONEY[The Monopoly]",
        description: "Place a ?MONEY[Monopoly Hotel] ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu], as well as on all of its Adjacent Tiles." + 
        "\nThe ?MONEY[Monopoly Hotel] ?TRAP[Trap] charges characters who land on it ?MONEY[$$nreg_money], and ?DEEPRED[punishes] those who cannot pay. " + 
        "The owner of the trap will receive all of the money spent.",
        quip: "?MONEY[\"Now, I could pay you the rent... or we could make a deal...\"]"},

        // Shop Details:
        cost: 75, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 10, money: 20}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            money: {min: 5, max: 50},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?MONEY[Monopoly].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_loopGen_tileList(tlListJoin_addTile(accessTileChoiceRegisterTile(), tlList_adjacent(accessTileChoiceRegisterTile())), 1),
            // LOOP v
                () => runAction_trap("monopoly_hotel", accessCurrentLoopTile(), accessCurrentItemOwner(), {numRegs: {money: accessItemNumVals().money}}),
        ],
    },

    p90: {
        // Appearance:
        ref: "p90", rarity: "epic", info: {name: "?CSGO[P90]",
        description: "Shoots $nreg_shots times per use, each dealing ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_maxRange ETu], with a ?CHANCE[$nreg_hsChance% Chance] to ?DEEPRED[headshot] and deal $nreg_hsMult times the ?DMG[Damage]." + 
            "\nThe ?CHANCE[chance to hit] for each individual shot decays linearly from ?CHANCE[$nreg_maxChance% to 0%] over ?DIST[$nreg_maxRange ETu]."
        },

        // Shop Details:
        cost: 235, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {numRegs: {shots: 5, damage: 1, hsChance: 0.1, hsMult: 4, maxRange: 15, maxChance: 0.8}},
        numRegRngs: {
            startDurability: {min: 6, max: 12, luck: 1},
            shots: {min: 2, max: 9},
            damage: {min: 1, max: 3, luck: -1},
            hsChance: {min: 0.02, max: 0.3, dec: 2},
            hsMult: {min: 1.5, max: 7.5, dec: 1, luck: 1},
            maxRange: {min: 8, max: 30},
            maxChance: {min: 0.55, max: 0.99, dec: 2, luck: 2},
        },
        useCondition: NO_COND, // You can always choose yourself...
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().maxRange), false))
            ),
            () => runAction_choice("Choose a character to shoot with your ?CSGO[P90].",
                [   
                    // Item one is yourself with indication of guaranteed headshot
                    accessCurrentItemOwner().display.displayName + ": ?DEEPRED[Guaranteed headshot].",
                    // Rest is mapping of the chList
                    ...accessCharListReg().map(
                        c => c.display.displayName + ": ?CHANCE[" + 
                        // Computing hit chance:
                        Math.round(accessItemNumVals().maxChance * (100 - Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) / tileUnitsToDist(accessItemNumVals().maxRange))))
                        + "% Chance] to hit per shot."
                    )
                ]
            ),
            () => runAction_sound("p90", 0.8, randomNumberRange(0.9, 1.1)),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 4, 14), // Check if player chose themself
            // TRUE v
                () => runAction_loopGen_number(accessItemNumVals().shots, 2),
                // LOOP v
                    () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took the ?DEEPRED[easy way out].", {sfx: "headshot", vol: 0.6}),
                    () => runAction_waitSeconds(0.05),
                () => runAction_message("Somehow you survived multiple P90 bullets to the head."),
            // FALSE v
                () => runAction_loadReg_numValueReg(0), // Counts shots hit
                () => runAction_loopGen_number(accessItemNumVals().shots, 8),
                // LOOP v
                    () => runAction_ifElse_condition(isCharAlive(accessCharListReg()[accessChoiceRegisterIndex() - 1]), 7, 0), // Check if char is still alive
                    // TRUE v
                        () => runAction_ifElse_chance( // Chance to hit each shot
                            accessCurrentItemOwner(), 
                            accessItemNumVals().maxChance * (1 - (0.01 * Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))),
                            5, 0
                        ),
                        // TRUE v
                            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().hsChance, 2, 2), // Chance to hit headshot
                            // TRUE v
                                () => runAction_loadReg_numValueReg(accessNumValueReg() + accessItemNumVals().shots + 1), // Count headshot hit (base '.shots')
                                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took $culprit's ?CSGO[P90] ?DEEPRED[to the head].", {sfx: "headshot", vol: 0.6}),
                            // FALSE v
                                () => runAction_loadReg_numValueReg(accessNumValueReg() + 1),
                                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], accessItemNumVals().damage, "$name took $culprit's ?CSGO[P90] ?DEEPRED[to the chest]."),
                        // FALSE v
                            // Do nothing
                        () => runAction_waitSeconds(0.05),
                    // FALSE v
                        // Do nothing, 'breaking' loop early
                // Return result message
                () => runAction_ifElse_condition(accessNumValueReg() === 0, 2, 1),
                // TRUE v
                    () => runAction_sound("fail", 0.5, 1),
                    () => runAction_message("You whiffed all " + accessItemNumVals().shots + " shots..."),
                // FALSE v
                    () => runAction_message("You shot " + accessItemNumVals().shots + 
                    " times, hitting your target " + (accessNumValueReg() % accessItemNumVals().shots) + " times with " +
                    Math.floor(accessNumValueReg() / accessItemNumVals().shots) + " headshots.")
        ],
    },

    pebble_cursed: {
        // Appearance:
        ref: "pebble_cursed", rarity: "epic", info: {name: "?DEEPRED[Cursed Pebble]",
        description: "Choose a character within ?DIST[$nreg_distance ETu]. On their ?TURN[next Turn], they will pull a ?DEEPRED[Curse Card].",
        quip: "You will pull the ?DEEPRED[Curse Card] instantly if you throw it at yourself."},
        imgOverride: "pebble_red",

        // Shop Details:
        cost: 16.66, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your ?DEEPRED[Cursed Pebble] at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("curse", 0.4, 1.3),
            () => runAction_ifElse_condition(isCharsCurrentTurn(accessCharListReg()[accessChoiceRegisterIndex()]), 1, 1),
            // TRUE v
                () => runAction_card("curse"),
            // FALSE v
                () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "t_card_on_turn_start_negative", {}, {}, 1, false, true),
        ],
    },

    pebble_ice: {
        // Appearance:
        ref: "pebble_ice", rarity: "epic", info: {name: "?ICE[Ice] Pebble",
        description: "?ICE[Freeze] a chosen character within ?DIST[$nreg_distance ETu] for ?TURN[1 Turn], preventing them from ?MOVE[moving]."},

        // Shop Details:
        cost: 22, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 12}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your ?GLASS[Ice] Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("freeze", 0.5, 1.4),
            () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "t_immobile", {
                name: "Frozen",
                quip: "It was a really really cold pebble.",
                colourOverride: "#32a0ff",
                imgOverride: "frozen",
            }, {}, accessItemNumVals().duration),
        ],
    },

    pebble_osmium: {
        // Appearance:
        ref: "pebble_osmium", rarity: "epic", info: {name: "?METAL[Osmium] Pebble",
        description: "Deal ?DMG[$nreg_damage Damage] to a chosen character within ?DIST[$nreg_distance ETu] and force them to ?MOVE[move backward $nreg_move Tiles]. If the character is in front of you, they ?MOVE[move forwards] instead.",
        quip: "You will move backwards if you throw it at yourself."},

        // Shop Details:
        cost: 30, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {move: 5, damage: 4, distance: 6}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1},
            damage: {min: 1, max: 25, luck: -1},
            move: {min: 2, max: 12},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance)).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Osmium Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[hit by a pebble] thrown by $culprit."),
            () => runAction_ifElse_condition(getTileGlobalXPos(accessDamageDealtReg().target.onTile) > getTileGlobalXPos(accessCurrentItemOwner().onTile), 1, 1),
            // TRUE v
                () => runAction_teleport(accessDamageDealtReg().target, accessItemNumVals().move, false, "jump"),
            // FALSE v
                () => runAction_teleport(accessDamageDealtReg().target, 0 - accessItemNumVals().move, false, "jump"),
        ],
    },

    pogo_stick: {
        // Appearance:
        ref: "pogo_stick", rarity: "epic", info: {name: "?MOVE[Pogo Stick]",
        description: "Retrigger the Tile effects of the Tile that you are currently standing on."},

        // Shop Details:
        cost: 15, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {},
        numRegRngs: {
            startDurability: {min: 1, max: 10},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("boing", 0.7, 1.2),
            () => runAction_waitSeconds(0.4),
            () => runAction_teleport(accessCurrentItemOwner(), 0, true, "jump", accessCurrentItemOwner().onTile, true) // Allowed in end because it doesn't move you
        ],
    },

    red_potion: {
        // Appearance:
        ref: "red_potion", rarity: "epic", info: {name: "?LEGENDARY[Red Potion]",
        description: "Gain $nreg_effects random Status Effect that last ?NRANGE[(2 -> 6)] ?TURN[Turns]. Each effect has a ?CHANCE[$nreg_chance% Chance] of being positive, otherwise being negative.",
        quip: "?LEGENDARY[\"Only for those who are] ?CHANCE[worthy]?LEGENDARY[.\"]"},

        // Shop Details:
        cost: 10, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {chance: 0.55, effects: 6}},
        numRegRngs: {
            chance: {min: 0.2, max: 0.8, luck: 1, dec: 2},
            effects: {min: 5, max: 18, luck: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(0.7, 0.9)),
            () => runAction_sound("dimension", 0.4, 0.4),
            () => runAction_overlay("redpotion", "#ff0000", 0.3, 10, 1000, 4000),
            () => runAction_loopGen_number(accessItemNumVals().effects, 4),
            // LOOP v
                () => runAction_loadReg_rollRangeRng(accessCurrentItemOwner(), 2, 4, 2, 20),
                () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance, 1, 1),
                // TRUE v
                    () => runAction_effectFromWeightedPoolItem_ACYCLIC(
                        accessCurrentItemOwner(),
                        randomSingleElementFromWeightedList(effectPool_positive),
                        accessRngRangeRegisterVal()
                    ),
                // FALSE v
                    () => runAction_effectFromWeightedPoolItem_ACYCLIC(
                        accessCurrentItemOwner(),
                        randomSingleElementFromWeightedList(effectPool_negative),
                        accessRngRangeRegisterVal()
                    ),
        ],
    },

    reju_rack: {
        // Appearance:
        ref: "reju_rack", rarity: "epic", info: {name: "?OHEAL[Rejuvenation Rack]",
        description: "Double all ?HEAL[Healing] and ?OHEAL[Overhealing] until your next ?DEEPRED[death]."},

        // Shop Details:
        cost: 30, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.6, 1),
            () => runAction_effect(accessCurrentItemOwner(), "t_healing_increase_modifier", {
                name: "?OHEAL[Rejuvenation Rack]",
                colourOverride: "#256530",
            }, {numRegs: {percentIncrease: 1}}, -1),
        ],
    },

    rocket_driver: {
        // Appearance:
        ref: "rocket_driver", rarity: "epic", info: {name: "?FIRE[Rocket Driver]",
        description: "Force a character within ?DIST[$nreg_distance ETu] to ?MOVE[move backward $nreg_move Tiles]. If you select yourself, you ?MOVE[move forwards] instead and trigger the Tile's effects upon landing."},

        // Shop Details:
        cost: 27, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {move: 7, distance: 2.5}},
        numRegRngs: {
            move: {min: 4, max: 16, luck: -1},
            distance: {min: 1, max: 6, dec: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), true)), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to hit with your ?FIRE[Rocket Driver].", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("tungsten", 0.3, 3),
            () => runAction_ifElse_condition(accessCharListReg()[accessChoiceRegisterIndex()] === accessCurrentItemOwner(), 1, 1),
            // TRUE v
                () => runAction_teleport(accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().move, true, "jump"),
            // FALSE v
                () => runAction_teleport(accessCharListReg()[accessChoiceRegisterIndex()], 0 - accessItemNumVals().move, false, "jump"),
        ],
    },

    safe: {
        // Appearance:
        ref: "safe", rarity: "epic", info: {name: "Locked Safe",
        description: "?CHANCE[$nreg_chance% Chance] to gain a random ?LEGENDARY[Legendary Item]."},

        // Shop Details:
        cost: 89, weightModifier: 0.9,
        unique: true,

        // Behaviour:
        startDurability: 5,
        regs: {
            numRegs: {chance: 0.05}
        },
        numRegRngs: {
            startDurability: {min: 3, max: 12},
            chance: {min: 0.02, max: 0.2, dec: 2, luck: -1}
        },
        useCondition: () => preconditionEval(charCanGetItems(accessCurrentTurnChar())),
        actionsOnUse: [
            () => runAction_loopGen_number(4, 2),
            // LOOP v
                () => runAction_sound("parry", 0.2, randomNumberRange(2.9, 3.1)),
                () => runAction_waitSeconds(0.11),
            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().chance, 3, 2),
            // TRUE v
                () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["common", "uncommon", "rare", "epic"]))),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
            // FALSE v
                () => runAction_sound("fail", 0.4, 1),
                () => runAction_alert("Nope!", {cols: ["#843636"], dir: 0}, false),
        ],
    },

    scout: {
        // Appearance:
        ref: "scout", rarity: "epic", info: {name: "?CSGO[SSG 08]",
        description: "Deal ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_maxRange ETu], with a ?CHANCE[$nreg_hsChance% Chance] to ?DEEPRED[headshot] and deal $nreg_hsMult times the ?DMG[Damage]." + 
            "\nThe ?CHANCE[chance to hit] increases linearly from ?CHANCE[10% to 100%] until ?DIST[$nreg_peakRange ETu], then decays linearly from ?CHANCE[100% to 0%] until ?DIST[$nreg_maxRange ETu]."
        },

        // Shop Details:
        cost: 170, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {numRegs: {damage: 7, hsChance: 0.15, hsMult: 8, maxRange: 150, peakRange: 10}},
        numRegRngs: {
            startDurability: {min: 2, max: 10, luck: 1},
            damage: {min: 5, max: 10},
            hsChance: {min: 0.05, max: 0.35, dec: 2},
            hsMult: {min: 6, max: 12, dec: 1, luck: 1},
            maxRange: {min: 50, max: 250},
            peakRange: {min: 2, max: 20},
        },
        useCondition: NO_COND, // You can always choose yourself...
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player. Even with the short-distance miss this still applies
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().maxRange), false))
            ),
            () => runAction_choice("Choose a character to shoot with your ?CSGO[SSG 08].",
                [   
                    // Item one is yourself with indication of guaranteed headshot
                    accessCurrentItemOwner().display.displayName + ": ?DEEPRED[Guaranteed headshot].",
                    // Rest is mapping of the chList
                    ...accessCharListReg().map(
                        c => c.display.displayName + ": ?CHANCE[" + 
                        // Computing hit chance:
                        (
                            tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) >= tileUnitsToDist(accessItemNumVals().peakRange) ? 
                            // If true, target is between peakRange and maxRange
                            (100 - Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) - tileUnitsToDist(accessItemNumVals().peakRange)) / tileUnitsToDist(accessItemNumVals().maxRange - accessItemNumVals().peakRange))) :
                            // If false, target is between 0 and peakRange
                            Math.max(10, Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile)) / tileUnitsToDist(accessItemNumVals().peakRange)))
                        )
                        + "% Chance] to hit."
                    )
                ]
            ),
            () => runAction_sound("scope", 1, randomNumberRange(0.9, 1.1)),
            () => runAction_waitSeconds(0.3),
            () => runAction_sound("scout", 1, randomNumberRange(0.9, 1.1)),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 2, 5), // Check if player chose themself
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took the ?DEEPRED[easy way out].", {sfx: "headshot", vol: 0.6}),
                () => runAction_message("You put a bullet in your mouth... ?DEEPRED[but some other guy spat it out]?"),
            // FALSE v
                () => runAction_ifElse_chance( // Chance to hit shot
                    accessCurrentItemOwner(), 
                    (
                        tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) >= tileUnitsToDist(accessItemNumVals().peakRange) ? 
                        // If true, target is between peakRange and maxRange
                        0.01 * (100 - Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) - tileUnitsToDist(accessItemNumVals().peakRange)) / tileUnitsToDist(accessItemNumVals().maxRange - accessItemNumVals().peakRange))) :
                        // If false, target is between 0 and peakRange
                        0.01 * Math.max(10, Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile)) / tileUnitsToDist(accessItemNumVals().peakRange)))
                    ),
                    3, 1
                ),
                // TRUE v
                    () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().hsChance, 1, 1), // Chance to hit headshot
                    // TRUE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took $culprit's ?CSGO[SSG 08] ?DEEPRED[to the head].", {sfx: "headshot", vol: 0.6}),
                    // FALSE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], accessItemNumVals().damage, "$name took $culprit's ?CSGO[SSG 08] ?DEEPRED[to the chest]."),
                // FALSE v
                    () => runAction_alert("Whiffed!", {cols: ["#dc4e4e"], dir: 0}),
        ],
    },

    sharpness_5: {
        // Appearance:
        ref: "sharpness_5", rarity: "epic", info: {name: "?ENCHANT[Sharpness V]",
        description: "Increase all ?DMG[Damage] dealt to other characters during ?TURN[your Turn] by ?DMG[$nreg_increase] for ?TURN[$nreg_turns Turns]."},
        imgOverride: "ench_book",

        // Shop Details:
        cost: 30, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 5, turns: 3}},
        numRegRngs: {
            increase: {min: 4, max: 8},
            turns: {min: 2, max: 5},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("enchant", 1, 1),
            () => runAction_effect(accessCurrentItemOwner(), "t_damage_inflicted_increase_flat", {
                name: "?ENCHANT[Sharpness V]",
                colourOverride: "#8a528b",
            }, {
                numRegs: {damageIncrease: accessItemNumVals().increase}
            }, accessItemNumVals().turns),
        ],
    },

    sigil: {
        // Appearance:
        ref: "sigil", rarity: "epic", info: {name: "Sigil",
        description: "Destroy every custom Dice that you currently have equipped. Receive a regular D$nreg_diceRange per Dice destroyed that lasts ?TURN[$nreg_turns Turns].",
        quip: "(Default D6 doesn't count)"},

        // Shop Details:
        cost: 23, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 2, diceRange: 6}},
        numRegRngs: {
            turns: {min: 3, max: 6, luck: -1},
            diceRange: {min: 3, max: 10, luck: -2},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().dice.length > 1),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.4),
            () => runAction_loopGen_number(accessCurrentItemOwner().dice.length - 1, 3),
            // LOOP v
                () => runAction_editCharDice(accessCurrentItemOwner(), accessCurrentItemOwner().dice[1], true),
                () => runAction_loadReg_newDice(("d" + accessItemNumVals().diceRange) as DiceTypeRef, [], accessItemNumVals().turns),
                () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg(), false, false, true),
        ],
    },

    slider_phone: {
        // Appearance:
        ref: "slider_phone", rarity: "epic", info: {name: "?LEGENDARY[Slider Phone]",
        description: "Spend ?MONEY[$50] and choose another player to place a ?HELL[Kill Contract] on." + 
        "\n?METAL[Summon] John Wick to hunt that player down. He has a reloadable ?LEGENDARY[pistol] which is unable to shoot the character who summoned him." + 
        "\nHe has high damage reduction and high movement, and will always move towards his target, ?GRAY[potentially killing others on his way there]. " + 
        "He will ?DEEPRED[not expire until he kills his target], unless he himself is ?DEEPRED[killed]."},

        // Shop Details:
        cost: 2, weightModifier: 0.9,
        unique: true, // Usage doesn't allow more than one wick, so no point having multiple

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(
            accessCurrentItemOwner().money >= 50 && // Can afford bounty
            botSpawnConditions(accessCurrentItemOwner()) && // Can spawn bot
            isCharInDimension(accessCurrentItemOwner(), MapDimension.overworld) && // In Overworld
            !chList_alive().some(c => c.display.refName === "john_wick") && // John isn't already present
            chList_alive(true, chList_notChar(accessCurrentItemOwner(), true, chList_inDimension(MapDimension.overworld, true, chList_players()))).length > 0 // Character to pick
        ),
        actionsOnUse: [
            // Aesthetics
            () => runAction_music("john_wick_theme", 15),
            () => runAction_loadReg_charList(chList_notChar(accessCurrentItemOwner(), true, chList_inDimension(MapDimension.overworld, true, chList_players()))),
            () => runAction_choice("Choose a player to place a ?HELL[Kill Contract] on.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("phone_ring", 0.4, 0.9),
            () => runAction_dialogueLine("The phone rings...", "narration"),
            () => runAction_sound("ding", 0.5, 1.8),
            () => runAction_dialogueLine("I need someone dead. I got the money.", accessCurrentItemOwner().display),
            () => runAction_dialogueLine(accessCharListReg()[accessChoiceRegisterIndex()].display.displayName + ". Name your price."),
            () => runAction_dialogueLine("50.", ALL_BOT_CHARS["john_wick"].display),
            () => runAction_sound("money", 0.5, 0.8),
            () => runAction_money(accessCurrentItemOwner(), -50),
            () => runAction_dialogueLine("Done.", accessCurrentItemOwner().display),
            () => runAction_dialogueLine("I trust that you'll get the job done?"),
            () => runAction_dialogueLine("Yeah.", ALL_BOT_CHARS["john_wick"].display),
            () => runAction_sound("ding", 0.4, 2.5),
            // Actual bot logic
            () => runAction_loadReg_tileList(
                // Spawn on a random Tile near the target which isn't too close to them
                tlList_withinDist(accessCharListReg()[accessChoiceRegisterIndex()].onTile, 5000, true, tlList_withinDist(accessCharListReg()[accessChoiceRegisterIndex()].onTile, 1500, false))
            ),
            () => runAction_bot("john_wick", accessTileListReg().length == 0 ? accessCurrentItemOwner().onTile : randomSingleElementFromBalancedList(accessTileListReg())),
            () => runAction_loadReg_newDice("d20", ["eternal", "gilded", "loaded"], 1),
            () => runAction_editCharDice(accessBotCharReg(), accessDiceReg(), false, false, true),
            // Most of his behaviour is denoted by the slider_phone_wick_pistol item (below) and his special effects
            () => runAction_loadReg_newItem_ACYCLIC("slider_phone_wick_pistol", {strRegs: {target: accessCharListReg()[accessChoiceRegisterIndex()].display.refName}}),
            () => runAction_editCharItems(accessBotCharReg(), accessItemReg(), false, true),
            () => runAction_effect(accessBotCharReg(), "b_john_wick", {}, {
                strRegs: {
                    hirer: accessCurrentItemOwner().display.refName,
                    hirerDisplay: accessCurrentItemOwner().display.displayName,
                    target: accessCharListReg()[accessChoiceRegisterIndex()].display.refName, 
                    targetDisplay: accessCharListReg()[accessChoiceRegisterIndex()].display.displayName
                }
            }, -1, false, true),
            () => runAction_effect(accessBotCharReg(), "t_damage_reduction_flat", {
                name: "?GRAY[Bulletproof Vest]",
            }, {
                numRegs: {damageReduction: 10}
            }, -1, false, true),
            () => runAction_dialogueClose(),
            () => runAction_music("john_wick_theme", 15, true),
        ],
    },

    slider_phone_wick_pistol: { // Special Item linked to the one above
        // Appearance:
        ref: "slider_phone_wick_pistol", rarity: "legendary", info: {name: "?HELL[Wick's Pistol]",
        description: "<i>?DEEPRED[Can only be used by] John Wick.</i>" + 
        "\nDeal ?DMG[$nreg_damage Damage] to another character within ?DIST[$nreg_range ETu]."},
        imgOverride: "usps",

        // Shop Details:
        cost: 60, weightModifier: 0, // Non shop item
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {numRegs: {damage: 10, range: 8}, strRegs: {hirer: "", target: ""}},
        numRegRngs: { // There is always the corrupting havoc so nice to be consistent
            startDurability: {min: 2, max: 5},
            damage: {min: 8, max: 18},
            maxRange: {min: 6, max: 10},
        },
        useCondition: () => preconditionEval(
            accessCurrentItemOwner().display.refName === "john_wick" &&
            chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().range)).filter(c => c.display.refName !== accessPrecondItemStrVals().hirer).length > 0 &&
            !charHasEffect(accessCurrentItemOwner(), "bot_perishable")
        ),
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().range), false)).filter(c => c.display.refName !== accessItemStrVals().hirer)
            ),
            // If John Wick's Target is within sight, he will guarantee shooting them.
            () => runAction_ifElse_condition(accessCharListReg().some(c => c.display.refName === accessItemStrVals().target), 2, 4),
            // TRUE v
                () => runAction_sound("usps", 1, randomNumberRange(0.9, 1.1)),
                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg().filter(c => c.display.refName === accessItemStrVals().target)[0], accessItemNumVals().damage, "$name was ?DEEPRED[neutralized] by $culprit.", {sfx: "headshot", vol: 0.6}),
            // FALSE v
                () => runAction_choice("Choose who to shoot.", accessCharListReg().map(c => c.display.displayName)),
                () => runAction_waitSeconds(0.1),
                () => runAction_sound("usps", 1, randomNumberRange(0.9, 1.1)),
                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[neutralized] by $culprit.", {sfx: "headshot", vol: 0.6}),
        ],
    },

    /*sonorous_whispers: {
        // Appearance:
        ref: "sonorous_whispers", rarity: "epic", info: {name: "?YOGG[Sonorous Whispers]",
        description: "Activate ?YOGG[Sonorous Whispers] for ?GTURN[$nreg_turns Global Turns] with you as the target. Whenever another character dies, you will receive a random Item."},

        // Shop Details:
        cost: 56, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 25}},
        numRegRngs: {
            turns: {min: 10, max: 60},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.8, 1.5),
            () => runAction_effect(accessCurrentItemOwner(), "sonorous_whispers", {}, {
                numRegs: {targetId: accessCurrentItemOwner().charId},
                strRegs: {displayName: accessCurrentItemOwner().display.displayName}
            }, accessItemNumVals().turns ?? 3)
        ],
    },*/

    spectral_pack_mega: {
        // Appearance:
        ref: "spectral_pack_mega", rarity: "epic", info: {name: "?SPECTRAL[MEGA] Spectral Pack",
        description: "Choose $nreg_items Items to add to your inventory from a list of $nreg_choices ?SPECTRAL[Spectral Card Items]."},

        // Shop Details:
        cost: 65, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {items: 2, choices: 5}},
        numRegRngs: {
            items: {min: 2, max: 6, luck: -2},
            choices: {min: 3, max: 9, luck: -1}, // Needs to max at item pool size minus unique item count
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("pack_open", 1, 1),
            () => runAction_loadReg_numValueReg(Math.min(accessItemNumVals().items, accessItemNumVals().choices)), // Incase items > choices
            () => runAction_loadReg_itemList(randomShuffleList(randomItemSelectionFromWeightedPool(itemPool_spectralCards, accessItemNumVals().choices ?? 5))),
            () => runAction_loopGen_number(accessNumValueReg(), 5),
            // LOOP v
                () => runAction_choiceItem("Choose an Item to keep\n?RARE[(" + accessNumValueReg() + " remaining)]", accessItemListReg()),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), false, true),
                () => runAction_loadReg_itemList(accessItemListReg().filter(i => i !== accessItemChoiceRegisterItem())), // Remove chosen item
                () => runAction_loadReg_numValueReg(accessNumValueReg() - 1), // Decrement items remaining counter
                () => runAction_sound("balatrohit", 0.8, 1.5),
        ],
    },

    staff_of_warlock: {
        // Appearance:
        ref: "staff_of_warlock", rarity: "epic", info: {name: "Staff of ?GOLDEN[Warlock]",
        description: "Activate ?GOLDEN[Soulbond] for ?GTURN[$nreg_turns Global Turns]. Inflicted ?DMG[Damage] will be shared equally across all alive characters.\nThe divided value is rounded up, guaranteeing all characters take at least ?DMG[1 Damage].", 
        quip: "?GOLDEN[\"Don't be rash.\"]"},

        // Shop Details:
        cost: 45, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 3}},
        numRegRngs: {
            turns: {min: 2, max: 16},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("soulbond", 1, 1.1),
            () => runAction_effect("global", "soulbond", {}, {}, accessItemNumVals().turns),
        ],
    },

    voucher_tag: {
        // Appearance:
        ref: "voucher_tag", rarity: "epic", info: {name: "?LEGENDARY[Voucher] Tag",
        description: "Gain a random ?LEGENDARY[Voucher].",
        quip: "?LEGENDARY[Vouchers] are ?LEGENDARY[Legendary Items] that permanently boost various stats."},

        // Shop Details:
        cost: 40, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("balatrohit", 0.7, randomNumberRange(1.3, 1.5)),
            () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(itemPool_voucher)),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    wormhole_potion: {
        // Appearance:
        ref: "wormhole_potion", rarity: "epic", info: {name: "?BLUE[Wormhole] Potion",
        description: "Teleport to the nearest other character in your Dimension ?DEEPRED[in either direction]. Triggers the Tile's effects upon landing.",
        quip: "Measures by ?DIST[Euclidian Distance], not by exact Tile count."},

        // Shop Details:
        cost: 25, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(chList_inDimension(getTileDimension(accessCurrentItemOwner().onTile)).length > 1),
        actionsOnUse: [
            () => runAction_sound("drink", 0.5, randomNumberRange(0.9, 1.1)),
            () => runAction_waitSeconds(0.1),
            () => runAction_sound("tp_terraria", 0.8, 1),
            () => runAction_overlay("tp", "#6494d3", 0.5, 10, 0, 400),
            () => runAction_teleport(accessCurrentItemOwner(), 0, true, "teleport", 
                // Tile of closest player
                chListSort_furthest(
                    chList_notChar(accessCurrentItemOwner(), true, 
                        chList_inDimension(getTileDimension(accessCurrentItemOwner().onTile))))[0].onTile
            ),
        ],
    },

    yazoo: {
        // Appearance:
        ref: "yazoo", rarity: "epic", info: {name: "Yazoo",
        description: "?HEAL[Heal $nreg_percentHeal%] of your ?HEALTH[Max Health] (rounded up)."},

        // Shop Details:
        cost: 2.3, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {numRegs: {percentHeal: 0.5}},
        numRegRngs: {
            percentHeal: {min: 0.3, max: 0.8, dec: 2},
            startDurability: {min: 3, max: 9},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth < charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_sound("heal", 0.5, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), Math.ceil(charMaxHP(accessCurrentItemOwner()) * (accessItemNumVals().percentHeal ?? 0.5))),
        ],
    },

    // LEGENDARY

    agamotto: {
        // Appearance:
        ref: "agamotto", rarity: "legendary", info: {name: "?OHEAL[The Eye of Agamotto]",
        description: "After this ?TURN[Turn] ends, gain another ?TURN[Turn]. Works even if you ?DEEPRED[die].",
        quip: "?HSHRINE[\"I've come to bargain.\"]"},

        // Shop Details:
        cost: 142, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(!charHasEffect(accessCurrentItemOwner(), "agamotto")),
        actionsOnUse: [
            () => runAction_sound("dimension", 0.3, 2),
            () => runAction_overlay("agamotto", "#456a32", 1, 0, 300, 3000),
            () => runAction_overlay("agamotto", "#a0db83", 0.7, 10, 100, 1000),
            () => runAction_effect(accessCurrentItemOwner(), "agamotto", {}, {}, 1, false),
            () => runAction_updateStoreValueNumeric(playerTurnsUntilNextMinigame, 1, true), // Counteracts current turn change
            () => runAction_insertCharacterToNextTurn(accessCurrentItemOwner()),
            () => runAction_sound("timeshift", 0.9, 1.2),
        ],
    },

    altar_of_the_accursed: {
        // Appearance:
        ref: "altar_of_the_accursed", rarity: "legendary", info: {name: "?FIRE[Altar of the Accursed]",
        description: "All other characters will pull a ?FIRE[Cataclysm Card] at the ?TURN[start of their next turn].",
        quip: "?DEEPRED[\"Do you enjoy going through hell?\"]"},

        // Shop Details:
        cost: 6.66, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("cataclysm", 1, 0.6),
            () => runAction_overlay("altar_accursed", "#350606", 1, 0, 100, 5500),
            () => runAction_loopGen_charList(chList_notThisTurn(), 1),
            // LOOP v
                () => runAction_effect(accessCurrentLoopChar(), "t_pull_card_at_start_of_turn", {persistThroughDeath: true}, {strRegs: {cardType: "cataclysm"}}, 1),
            () => runAction_waitSeconds(0.5),
        ],
    },

    antimatter: {
        // Appearance:
        ref: "antimatter", rarity: "legendary", info: {name: "?GLASS[Antimatter]",
        description: "Permanently increase the limit on the amount of Dice you can have equipped at once by $nreg_increase. Effect can be stacked."},

        // Shop Details:
        cost: 100, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 1}},
        numRegRngs: {
            increase: {min: 2, max: 3, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_antimatter", {}, {numRegs: {increase: accessItemNumVals().increase ?? 1}}, -1),
        ],
    },

    atomic_bomb: {
        // Appearance:
        ref: "atomic_bomb", rarity: "legendary", info: {name: "?REDSTEEL[Atomic Bomb]",
        description: "Deal ?DMG[$nreg_damage AoE Damage] to all characters. Inflict ?PLAGUE[Radiation Poisoning] to all characters for ?GTURN[$nreg_turns Global Turns], dealing ?DMG[$nreg_effectDamage Damage] at the ?TURN[end of each Turn].",
        quip: "?HELL[\"Parry this you filthy casual.\"]"},

        // Shop Details:
        cost: 220, weightModifier: 0.4,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 20000, turns: 10, effectDamage: 3}},
        numRegRngs: {
            damage: {min: 1000, max: 100000, luck: 1},
            turns: {min: 3, max: 25, luck: -1},
            effectDamage: {min: 1, max: 10, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_overlay("atomicbombfade", "#000000", 0.8, 10000, 0, 0),
            () => runAction_volumeGlobal(0, 8.5),
            () => runAction_loopGen_number(6, 3),
            // LOOP v
                () => runAction_sound("bomb_beep", 1, 0.8),
                () => runAction_overlay("atomicbombred", "#ff0000", 0.4, 400, 0, 400),
                () => runAction_waitSeconds(1.5),
            () => runAction_overlay("atomicbombwhite", "#ffffff", 1, 100, 2500, 8000),
            () => runAction_sound("ear_ringing", 1, 0.7),
            () => runAction_volumeGlobal(1, 4),
            () => runAction_waitSeconds(0.2),
            () => runAction_sound("explosion", 0.8, 0.2),
            () => runAction_sound("explosion", 1.5, 0.5),
            () => runAction_overlay("atomicbomborange", "#fe9218", 0.4, 3000, 0, 5000),
            () => runAction_effect("global", "t_damage_fixed_on_turn_end", {
                name: "?PLAGUE[Radiation Poisoning]",
                imgOverride: "skull",
                colourOverride: "#12550c",
                uncurable: true,
                persistThroughDeath: true,
            }, {
                numRegs: {damage: accessItemNumVals().effectDamage},
                strRegs: {damageMessage: "$name was ?DEEPRED[irradiated].", sfx: "plague"}
            }, 10),
            () => runAction_effect("global", "t_overlay_colour", {}, {
                numRegs: {opacity: 0.4},
                strRegs: {colour: '#195b19'}
            }, 10),
            () => runAction_overlay("atomicbombgreen", "#195b19", 0.4, 5000, 0, 0, true),
            () => runAction_loopGen_charList(chList_notThisTurn(), 1),
            // LOOP v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentLoopChar(), accessItemNumVals().damage ?? 20000, "$name couldn't escape $culprit's ?DEEPRED[inescapable nuke].", undefined, false, false),
            () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), accessItemNumVals().damage ?? 20000, "$name was ?DEEPRED[atomized].", undefined, false, false)
        ],
    },

    awp: {
        // Appearance:
        ref: "awp", rarity: "legendary", info: {name: "?CSGO[AWP]",
        description: "Deal ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_maxRange ETu], with a ?CHANCE[$nreg_hsChance% Chance] to ?DEEPRED[headshot] and deal $nreg_hsMult times the ?DMG[Damage]." + 
            "\nThe ?CHANCE[chance to hit] increases linearly from ?CHANCE[10% to 100%] until ?DIST[$nreg_peakRange ETu], then decays linearly from ?CHANCE[100% to 0%] until ?DIST[$nreg_maxRange ETu]."
        },

        // Shop Details:
        cost: 475, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {numRegs: {damage: 11, hsChance: 0.05, hsMult: 10, maxRange: 200, peakRange: 10}},
        numRegRngs: {
            startDurability: {min: 2, max: 10, luck: 1},
            damage: {min: 7, max: 18},
            hsChance: {min: 0.02, max: 0.3, dec: 2},
            hsMult: {min: 5, max: 15, dec: 1, luck: 1},
            maxRange: {min: 100, max: 300},
            peakRange: {min: 2, max: 20},
        },
        useCondition: NO_COND, // You can always choose yourself...
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player. Even with the short-distance miss this still applies
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().maxRange), false))
            ),
            () => runAction_choice("Choose a character to shoot with your ?CSGO[AWP].",
                [   
                    // Item one is yourself with indication of guaranteed headshot
                    accessCurrentItemOwner().display.displayName + ": ?DEEPRED[Guaranteed headshot].",
                    // Rest is mapping of the chList
                    ...accessCharListReg().map(
                        c => c.display.displayName + ": ?CHANCE[" + 
                        // Computing hit chance:
                        (
                            tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) >= tileUnitsToDist(accessItemNumVals().peakRange) ? 
                            // If true, target is between peakRange and maxRange
                            (100 - Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) - tileUnitsToDist(accessItemNumVals().peakRange)) / tileUnitsToDist(accessItemNumVals().maxRange - accessItemNumVals().peakRange))) :
                            // If false, target is between 0 and peakRange
                            Math.max(10, Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile)) / tileUnitsToDist(accessItemNumVals().peakRange)))
                        )
                        + "% Chance] to hit."
                    )
                ]
            ),
            () => runAction_sound("scope", 1, randomNumberRange(0.9, 1.1)),
            () => runAction_waitSeconds(0.3),
            () => runAction_sound("awp", 1, randomNumberRange(0.9, 1.1)),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 2, 5), // Check if player chose themself
            // TRUE v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took the ?DEEPRED[easy way out].", {sfx: "headshot", vol: 0.6}),
                () => runAction_message("You put a bullet in your mouth... ?DEEPRED[but some other guy spat it out]?"),
            // FALSE v
                () => runAction_ifElse_chance( // Chance to hit shot
                    accessCurrentItemOwner(), 
                    (
                        tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) >= tileUnitsToDist(accessItemNumVals().peakRange) ? 
                        // If true, target is between peakRange and maxRange
                        0.01 * (100 - Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) - tileUnitsToDist(accessItemNumVals().peakRange)) / tileUnitsToDist(accessItemNumVals().maxRange - accessItemNumVals().peakRange))) :
                        // If false, target is between 0 and peakRange
                        0.01 * Math.max(10, Math.floor(100 * (tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile)) / tileUnitsToDist(accessItemNumVals().peakRange)))
                    ),
                    3, 1
                ),
                // TRUE v
                    () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().hsChance, 1, 1), // Chance to hit headshot
                    // TRUE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took $culprit's ?CSGO[AWP] ?DEEPRED[to the head].", {sfx: "headshot", vol: 0.6}),
                    // FALSE v
                        () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], accessItemNumVals().damage, "$name took $culprit's ?CSGO[AWP] ?DEEPRED[to the chest]."),
                // FALSE v
                    () => runAction_alert("Whiffed!", {cols: ["#dc4e4e"], dir: 0}),
        ],
    },

    benthic_bloom: {
        // Appearance:
        ref: "benthic_bloom", rarity: "legendary", info: {name: "?CHAOS[Benthic Bloom]",
        description: "Destroy all of your non-?LEGENDARY[Legendary], non-Dice Items. For each Item destroyed, gain a random Item of one ?LEGENDARY[Rarity] higher.\n?CORRUPT[Corrupted] Items will stay ?CORRUPT[Corrupted], but only if they are upgraded to a compatible Item.",
        quip: "?VIOLET[\"Luck? Who needs luck, in a place like this.\"]"},

        // Shop Details:
        cost: 75, weightModifier: 0.9,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("benthic", 0.5, 1),
            // To avoid double upgrades, it runs through rarities in reverse. Each loop follows the same action pattern:
            // - Generate a numbered loop equal to the total items of a specific rarity.
            // - In each iteration, check the first item of that rarity found. 
            // - Give a new random item of a rarity higher, corrupting it if the corresponding item is corrupted.
            // - Delete the original item and repeat, making the 'first item found' now be the next one.
            // - With the new Item limit, it is important to delete the item first

            // Epic -> Legendary
            () => runAction_loopGen_number(accessCurrentItemOwner().items.filter(i => i.type.rarity === "epic").length, 3),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC(
                    randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["common", "uncommon", "rare", "epic"]).filter(i => i.item !== "benthic_bloom")), // Blacklist to avoid other rarities
                    {}, accessCurrentItemOwner().items.filter(i => i.type.rarity === "epic")[0].type.info.name.includes("CORRUPTED") // Corrupt it only if corresponding item is corrupted
                ),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessCurrentItemOwner().items.filter(i => i.type.rarity === "epic")[0], true, true), // Original item removal
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), false, true), // Silent addition
                
            // Rare -> Epic
            () => runAction_loopGen_number(accessCurrentItemOwner().items.filter(i => i.type.rarity === "rare").length, 3),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC(
                    randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["common", "uncommon", "rare", "legendary"])), // Blacklist to avoid other rarities
                    {}, accessCurrentItemOwner().items.filter(i => i.type.rarity === "rare")[0].type.info.name.includes("CORRUPTED") // Corrupt it only if corresponding item is corrupted
                ),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessCurrentItemOwner().items.filter(i => i.type.rarity === "rare")[0], true, true), // Original item removal
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), false, true), // Silent addition

            // Uncommon -> Rare
            () => runAction_loopGen_number(accessCurrentItemOwner().items.filter(i => i.type.rarity === "uncommon").length, 3),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC(
                    randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["common", "uncommon", "epic", "legendary"])), // Blacklist to avoid other rarities
                    {}, accessCurrentItemOwner().items.filter(i => i.type.rarity === "uncommon")[0].type.info.name.includes("CORRUPTED") // Corrupt it only if corresponding item is corrupted
                ),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessCurrentItemOwner().items.filter(i => i.type.rarity === "uncommon")[0], true, true), // Original item removal
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), false, true), // Silent addition
                
            // Common -> Uncommon
            () => runAction_loopGen_number(accessCurrentItemOwner().items.filter(i => i.type.rarity === "common").length, 3),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC(
                    randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings(false, false, ["common", "rare", "epic", "legendary"])), // Blacklist to avoid other rarities
                    {}, accessCurrentItemOwner().items.filter(i => i.type.rarity === "common")[0].type.info.name.includes("CORRUPTED") // Corrupt it only if corresponding item is corrupted
                ),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessCurrentItemOwner().items.filter(i => i.type.rarity === "common")[0], true, true), // Original item removal
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg(), false, true), // Silent addition
        ],
    },

    black_hole: {
        // Appearance:
        ref: "black_hole", rarity: "legendary", info: {name: "?SPECTRAL[Black Hole]",
        description: "Permanently increase all values on your default D6 by ?SPECTRAL[$nreg_increase]."},

        // Shop Details:
        cost: 99, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 2}},
        numRegRngs: {
            increase: {min: 3, max: 5},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("heal", 0.6, 0.15),
            () => runAction_editDiceValues(accessCurrentItemOwner().dice[0], accessCurrentItemOwner().dice[0].values.map(n => n + accessItemNumVals().increase))
        ],
    },

    bottled_chaos: {
        // Appearance:
        ref: "bottled_chaos", rarity: "legendary", info: {name: "?BOTTLE[Bottled Chaos]",
        description: "Gain the ?BOTTLE[Bottled Chaos] Effect for ?TURN[$nreg_turns Turns].\nWhenever you use an Item, cast an extra ?YOGG[TRUE random], non-?UNIQUE[Unique], ?CORRUPT[Corrupted] Item.", 
        quip: "Random bullshit go!"},

        // Shop Details:
        cost: 145, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {numRegs: {turns: 6}},
        numRegRngs: {
            turns: {min: 2, max: 12, luck: 2},
            startDurability: {min: 2, max: 8},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("drink", 0.7, 0.7),
            () => runAction_effect(accessCurrentItemOwner(), "bottled_chaos", {}, {}, accessItemNumVals().turns ?? 4),
            () => runAction_waitSeconds(0.5),
        ],
    },

    box_of_landmines: {
        // Appearance:
        ref: "box_of_landmines", rarity: "legendary", info: {name: "?TRAP[Box of Landmines]",
        description: "Place a Landmine ?TRAP[Trap] on a chosen Tile within ?DIST[$nreg_distance ETu], as well as on all of its Adjacent Tiles.\nThe Landmine ?TRAP[Trap] deals ?DMG[$nreg_damage Damage] when walked over (single-use)."},
        imgOverride: "landmine_box",

        // Shop Details:
        cost: 85, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {distance: 7, damage: 50}},
        numRegRngs: {
            distance: {min: 1, max: 30, dec: 1, luck: -1},
            damage: {min: 1, max: 200, luck: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_choiceTile("Choose a tile to place your ?TRAP[Landmine Trap].", tlList_withinDist(accessCurrentItemOwner().onTile, tileUnitsToDist(accessItemNumVals().distance) + 10)),
            () => runAction_sound("arm_trap", 0.7, randomNumberRange(1, 1.2)),
            () => runAction_loopGen_tileList(tlListJoin_addTile(accessTileChoiceRegisterTile(), tlList_adjacent(accessTileChoiceRegisterTile())), 1),
            // LOOP v
                () => runAction_trap("landmine", accessCurrentLoopTile(), accessCurrentItemOwner(), {numRegs: {damage: accessItemNumVals().damage}}),
        ],
    },

    calamity: {
        // Appearance:
        ref: "calamity", rarity: "legendary", info: {name: "?HELL[Calamity]",
        description: "If your ?NRANGE[Variance Factor] is greater than $nreg_minimum, ?CHAOS[multiply it by $nreg_multiply]. Otherwise, increase it by $nreg_increase.\nThis value is applied to number ranges ?NRANGE[(x -> y)], calculated as:\n?NRANGE[({x-VF} -> {y+VF})].", 
        quip: "(Some cases have hard minimums and/or maximums which cannot be exceeded)"},
        
        // Shop Details:
        cost: 6, weightModifier: 0.6,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {minimum: 5, multiply: 3, increase: 10}},
        numRegRngs: {
            minimum: {min: 0, max: 15, luck: -1},
            multiply: {min: 1.5, max: 5, luck: -1, dec: 1},
            increase: {min: 5, max: 25},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_varianceFactor(accessCurrentItemOwner(), accessCurrentItemOwner().varianceFactor <= accessItemNumVals().minimum ? accessItemNumVals().increase : Math.round((accessItemNumVals().multiply - 1)*accessCurrentItemOwner().varianceFactor)),
            () => runAction_sound("yoggsaron", 0.2, 3.5),
            () => runAction_overlay("calamity", '#690000', 0.2, 300, 10, 2500),
            () => runAction_message("Your ?NRANGE[Variance Factor] has been increased to " + accessCurrentItemOwner().varianceFactor + "."),
        ],
    },

    clover_57: {
        // Appearance:
        ref: "clover_57", rarity: "legendary", info: {name: "?LUCK[57 Leaf Clover]",
        description: "All of your Dice have ?LUCK[+$nreg_luck Luck] for ?TURN[$nreg_turns Turns].",
        quip: "?CHANCE[\"Luck is on your side.\"]"},
        imgOverride: "57_leaf_clover",

        // Shop Details:
        cost: 57, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 7, luck: 3}},
        numRegRngs: {
            turns: {min: 4, max: 10, luck: 1},
            luck: {min: 2, max: 6},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.8, 1.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_luck_increase", {
                name: "57 Leaf Clover",
                colourOverride: "#48d562",
            }, {numRegs: {luck: accessItemNumVals().luck}}, accessItemNumVals().turns ?? 3)
        ],
    },

    creme_egg: {
        // Appearance:
        ref: "creme_egg", rarity: "legendary", info: {name: "?CREME[The Creme Egg]",
        description: "?OHEAL[Overheal $nreg_heal HP] and cure all negative Status Effects. Gain ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] for ?TURN[$nreg_turns Turns].",
        quip: "?CREME[Thank you all :)]"},

        // Shop Details:
        cost: 1, weightModifier: 0.2,
        unique: true, // Mainly to prevent cryptid combo

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {heal: 50, movementIncrease: 1, turns: 3}},
        numRegRngs: {
            heal: {min: 10, max: 150, luck: -1},
            movementIncrease: {min: 0.1, max: 2.5, dec: 1},
            turns: {min: 2, max: 5},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("heal", 0.8, 0.6),
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().heal ?? 1, true),
            () => runAction_cleanseCategoryEffects(accessCurrentItemOwner(), "negative"),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", {name: "?CREME[Creme Egg Buff]", colourOverride: "#d698ff"}, {numRegs: {increase: accessItemNumVals().movementIncrease}}, accessItemNumVals().turns)
        ],
    },

    death_note: {
        // Appearance:
        ref: "death_note", rarity: "legendary", info: {name: "?DEEPRED[Death Note]",
        description: "Take half your current ?HEALTH[Health] as ?DMG[Damage] (rounded up). Choose a character to mark for ?DEEPRED[death], causing them to take ?DMG[999 Damage] at the ?TURN[end of their next turn].\n?DEEPRED[You cannot mark the same character more than once].",
        quip: "?DEEPRED[\"The sound of the bells has been unusually loud today...\"]"},

        // Shop Details:
        cost: 37, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {
            strRegs: {used: ""} // Tracks marked characters
        },
        numRegRngs: {},
        useCondition: () => preconditionEval(chList_alive().filter(c => !(accessPrecondItemStrVals().used ?? "").split("/").includes(c.display.refName)).length > 0), // Ensure there is at least one option
        actionsOnUse: [
            () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.ceil(accessCurrentItemOwner().currentHealth / 2), "$name's lifespan was ?DEEPRED[taken by a Shikigami]."),
            () => runAction_loadReg_charList(chList_alive().filter(c => !(accessPrecondItemStrVals().used ?? "").split("/").includes(c.display.refName))),
            () => runAction_choice("Choose a character to mark for death.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("death_bell", 0.3, 0.7),
            () => runAction_effect(accessCharListReg()[accessChoiceRegisterIndex()], "t_death_mark", {name: "Death Note", quip: "?DEVIL[\"It's my perfect victory.\"]", imgOverride: "clock"}, {}, 1, false),
            () => runAction_itemEditRegs(accessItemReg(), {strRegs: {used: accessItemStrVals().used + "/" + accessCharListReg()[accessChoiceRegisterIndex()].display.refName}})
        ],
    },

    duplicator: {
        // Appearance:
        ref: "duplicator", rarity: "legendary", info: {name: "?LEGENDARY[Substandard Duplicator]",
        description: "Choose a non-?UNIQUE[Unique] Item in your inventory. Cast an ?SPECTRAL[Exact Copy] of it with ?CHAOS[random targeting] without actually using the Item.",
        quip: "?LEGENDARY[\"...yet all its dupes are... Terrible!\"]"},
        
        // Shop Details:
        cost: 80, weightModifier: 1.1,
        unique: true, // Prevents self-casting and random casting

        // Behaviour:
        startDurability: 4,
        regs: {},
        numRegRngs: {},
        useCondition: async () => {
            const nonDiceUnique = accessCurrentItemOwner().items.filter(i => i.type.ref !== "dice_random" && !i.type.unique)
            const usable = await filterUsableItems(nonDiceUnique)
            return usable.length > 0 // As duplicator is unique, it is already removed despite being usable
        },
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.9),
            async () => runAction_loadReg_itemList( // Needs to be async to run precond checks
                await filterUsableItems(accessCurrentItemOwner().items.filter(i => i.type.ref !== "dice_random" && !i.type.unique))
            ),
            () => runAction_choiceItem("Choose an Item to ?LEGENDARY[duplicate and cast].", accessItemListReg()),
            () => runAction_effect(accessCurrentItemOwner(), "stupidity_instant_other_choice_hidden", {persistThroughDeath: false}, {}, 1),
            () => runAction_effect(accessCurrentItemOwner(), "stupidity_instant_tile_choice_hidden", {persistThroughDeath: false}, {}, 1),
            () => runAction_randomItemUse_ACYCLIC(accessCurrentItemOwner(), false /* <- doesn't matter */, [], true, {...accessItemChoiceRegisterItem(), type: accessItemChoiceRegisterItem().type}),
            () => runAction_waitSeconds(0.5),
            () => runAction_ifElse_condition(accessCurrentItemOwner().player, 2),
            // TRUE v
                () => runAction_cleanseEffect(accessCurrentItemOwner(), "stupidity_instant_other_choice_hidden"),
                () => runAction_cleanseEffect(accessCurrentItemOwner(), "stupidity_instant_tile_choice_hidden"),
        ],
    },

    four: {
        // Appearance:
        ref: "four", rarity: "legendary", info: {name: "?DANCE[Four]",
        description: "Deal ?DMG[$nreg_val AoE Damage] to all other characters within ?DIST[$nreg_val ETu]. ?OHEAL[Overheal $nreg_val HP]. " + 
        "Gain ?MONEY[$$nreg_val$nreg_val]. Gain a random positive Status Effect that lasts ?TURN[$nreg_val Turns]. " + 
        "Increase your ?NRANGE[Variance Factor] by ?CHAOS[$nreg_val]. Equip a D$nreg_val that lasts ?TURN[$nreg_val Turns]. " + 
        "?MOVE[Jump forward] $nreg_val Tiles and trigger the Tile's effects upon landing.",
        quip: "Ain't that fantastic..."},

        // Shop Details:
        cost: 444.44, weightModifier: 0.4,
        unique: true,

        // Behaviour:
        startDurability: 4,
        regs: {numRegs: {val: 4}},
        numRegRngs: {
            val: {min: 2, max: 7, luck: -1}, // One reg effects everything
        },
        useCondition: NO_COND,
        actionsOnUse: [
            // All effects are triggered in the order they are written in the Item desc
            () => runAction_sound("spark", 0.8, 1.1),
            () => runAction_overlay("four", "#ffffff", 0.3, 10, 10, 500),

            // Damage
            () => runAction_loopGen_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().val), true, chList_notChar(accessCurrentItemOwner())), 1),
            // LOOP v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentLoopChar(), accessItemNumVals().val, "$name ?DEEPRED[wasn't ba-ball-ballin'].", undefined, false, false),

            // Heal
            () => runAction_heal(accessCurrentItemOwner(), accessItemNumVals().val, true),

            // Money
            () => runAction_money(accessCurrentItemOwner(), accessItemNumVals().val * 11),

            // Status Effect
            () => runAction_effectFromWeightedPoolItem_ACYCLIC(accessCurrentItemOwner(), randomSingleElementFromWeightedList(effectPool_positive), accessItemNumVals().val),

            // Variance
            () => runAction_varianceFactor(accessCurrentItemOwner(), accessItemNumVals().val),

            // Dice
            () => runAction_loadReg_newDice("d" + accessItemNumVals().val as DiceTypeRef, "random", accessItemNumVals().val),
            () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg()),

            // Move
            () => runAction_teleport(accessCurrentItemOwner(), accessItemNumVals().val, true, "jump"),
        ],
    },

    golden_cloverwing: {
        // Appearance:
        ref: "golden_cloverwing", rarity: "legendary", info: {name: "?GOLDEN[Golden] ?LUCK[Cloverwing]",
        description: "Greatly increase the odds of rarer ?RARE[Items] appearing in your ?SHOP[Turn Shops]. Effect stacks with other ?LUCK[Cloverwings].",
        quip: "If you know where this is from you have my upmost respect."},

        // Shop Details:
        cost: 444, weightModifier: 0.9,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.7, 1.9),
            () => runAction_effect(
                accessCurrentItemOwner(), 
                "t_turn_shop_streamline_factor_increase", 
                {}, 
                {numRegs: {increase: 0.75}}, 
                -1
            )
        ],
    },

    havoc_void_potential: {
        // Appearance:
        ref: "havoc_void_potential", rarity: "legendary", info: {name: "?LEGENDARY[Mythic] ?VIOLET[Void Potential]",
        description: "Choose an Item to add to your inventory from a list of 3 ?EPIC[Epic] or ?LEGENDARY[Legendary] Items."},
        imgOverride: "void_potential",

        // Shop Details:
        cost: 10, weightModifier: 0, // Not a shop Item
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("pack_open", 1, 1),
            () => runAction_choiceItem("Choose an Item to keep.", randomShuffleList(randomItemSelectionFromWeightedPool(getFullItemPoolWithBalancedWeightings(false, false, ["common", "uncommon", "rare"]), accessItemNumVals().choices ?? 3))),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), false, true),
            () => runAction_sound("balatrohit", 0.8, 1.5),
        ],
    },

    heirloom_shards: {
        // Appearance:
        ref: "heirloom_shards", rarity: "legendary", info: {name: "?HEIRLOOM[Heirloom] ?LEGENDARY[Shards]",
        description: "Obtain $nreg_dice random ?HEIRLOOM[Heirloom] Dice which last for ?ORANGE[$nreg_turns Lives].",
        quip: "I sure can't wait for that Mad Maggie Heirloom."},

        // Shop Details:
        cost: 500, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {turns: 2, dice: 3}
        },
        numRegRngs: {
            turns: {min: 1, max: 3, luck: 1},
            dice: {min: 2, max: 4},
        },
        useCondition: () => preconditionEval(charCanEquipDice(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("movementfx", 0.5, 1.5),
            () => runAction_alert("Dice equipped!", {cols: ['#aa821e', '#f3f388', '#f9f2df', '#946c22'], dir: 55}),
            () => runAction_loopGen_number(accessItemNumVals().dice, 3),
            // LOOP v
                () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList()), ["heirloom"], accessItemNumVals().turns + 1 /* counteract heirloom -1 */),
                () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg()),
        ],
    },

    hone: {
        // Appearance:
        ref: "hone", rarity: "legendary", info: {name: "?DUEL[Hone]",
        description: "Permanently double the odds of each Dice Modifier appearing on random Dice during your Turn. Effect can be stacked.",
        quip: "Stacks exponentially. Note that some Dice types have some incompatible Modifiers that will never appear."},

        // Shop Details:
        cost: 50, weightModifier: 1.2,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_hone", {}, {}, -1),
        ],
    },

    iron_fist: {
        // Appearance:
        ref: "iron_fist", rarity: "legendary", info: {name: "Fist of ?LIME[Iron]",
        description: "Block ALL incoming ?DMG[Damage] until the ?TURN[end of this Turn]. Whilst active, total ?MOVE[Turn Movement] is capped at " + IMMORTAL_MOVEMENT_CAP + ".",
        quip: "?LIME[\"Immortality has its perks.\"]"},

        // Shop Details:
        cost: 60, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("block", 1, 0.9),
            () => runAction_effect(accessCurrentItemOwner(), "immortality", {name: "?LIME[Shou-Lao's Protection]"}, {}, 1, false),
        ],
    },

    liquidation: {
        // Appearance:
        ref: "liquidation", rarity: "legendary", info: {name: "?CHANGE[Liquidation]",
        description: "Permanently reduce the ?MONEY[prices] of your ?SHOP[Shop] Items by $nreg_percentDecrease%. Effect can be stacked.",
        quip: "Stacks logarithmically, not linearly.\nE.g. three instances of -15% is (P * 0.85 * 0.85 * 0.85), and not (P * 0.55)."},

        // Shop Details:
        cost: 50, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {percentDecrease: 0.15}},
        numRegRngs: {
            percentDecrease: {min: 0.1, max: 0.2, luck: 1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_liquidation", {}, {numRegs: {percentDecrease: accessItemNumVals().percentDecrease ?? 0.1}}, -1),
        ],
    },

    loki_staff: {
        // Appearance:
        ref: "loki_staff", rarity: "legendary", info: {name: "Staff of ?LOKI[Loki]",
        description: "Permanently convert the (non-?DEEPRED[Locked]) Tile you are standing on to an ?LOKI[Immortality Field] Tile.\nAny ?DMG[Damage] taken whilst standing on this Tile is instead converted to ?HEAL[Healing], making you effectively ?LOKI[immortal].", 
        quip: "?OHEAL[\"Get in there.\"]"},

        // Shop Details:
        cost: 77, weightModifier: 1,
        unique: true, // OP + random cast is kinda annoying/busted since its effects are permanent.

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(!accessCurrentItemOwner().onTile.locked),
        actionsOnUse: [
            () => runAction_sound("smoke", 0.6, 0.4),
            () => runAction_overlay("lokibeacon", "#247a33", 0.6, 10, 10, 1000),
            () => runAction_tileTypeUpdate(accessCurrentItemOwner().onTile, "loki"),
            () => runAction_tileReactivityUpdate(),
        ],
    },

    m4a4: {
        // Appearance:
        ref: "m4a4", rarity: "legendary", info: {name: "?CSGO[M4A4]",
        description: "Shoots $nreg_shots times per use, each dealing ?DMG[$nreg_damage Damage] to a character within ?DIST[$nreg_maxRange ETu], with a ?CHANCE[$nreg_hsChance% Chance] to ?DEEPRED[headshot] and deal $nreg_hsMult times the ?DMG[Damage]." + 
            "\nThe ?CHANCE[chance to hit] for each individual shot decays linearly from ?CHANCE[100% to 0%] over ?DIST[$nreg_maxRange ETu]."
        },

        // Shop Details:
        cost: 290, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {numRegs: {shots: 4, damage: 3, hsChance: 0.15, hsMult: 3, maxRange: 25}},
        numRegRngs: {
            startDurability: {min: 3, max: 9, luck: 1},
            shots: {min: 2, max: 8},
            damage: {min: 2, max: 6, luck: -1},
            hsChance: {min: 0.02, max: 0.3, dec: 2},
            hsMult: {min: 1.5, max: 7.5, dec: 1, luck: 1},
            maxRange: {min: 15, max: 40},
        },
        useCondition: NO_COND, // You can always choose yourself...
        actionsOnUse: [
            () => runAction_loadReg_charList(
                // Generates a list of valid chars, ordered by their distance from the player
                chListSort_furthest(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().maxRange), false))
            ),
            () => runAction_choice("Choose a character to shoot with your ?CSGO[M4A4].",
                [   
                    // Item one is yourself with indication of guaranteed headshot
                    accessCurrentItemOwner().display.displayName + ": ?DEEPRED[Guaranteed headshot].",
                    // Rest is mapping of the chList
                    ...accessCharListReg().map(
                        c => c.display.displayName + ": ?CHANCE[" + 
                        // Computing hit chance:
                        (100 - Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, c.onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))
                        + "% Chance] to hit per shot."
                    )
                ]
            ),
            () => runAction_sound("m4a4", 0.8, randomNumberRange(0.9, 1.1)),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 4, 14), // Check if player chose themself
            // TRUE v
                () => runAction_loopGen_number(accessItemNumVals().shots, 2),
                // LOOP v
                    () => runAction_damage(accessCurrentItemOwner(), accessCurrentItemOwner(), Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took the ?DEEPRED[easy way out].", {sfx: "headshot", vol: 0.6}),
                    () => runAction_waitSeconds(0.05),
                () => runAction_message("Somehow you survived multiple M4A4 bullets to the head."),
            // FALSE v
                () => runAction_loadReg_numValueReg(0), // Counts shots hit
                () => runAction_loopGen_number(accessItemNumVals().shots, 8),
                // LOOP v
                    () => runAction_ifElse_condition(isCharAlive(accessCharListReg()[accessChoiceRegisterIndex() - 1]), 7, 0), // Check if char is still alive
                    // TRUE v
                        () => runAction_ifElse_chance( // Chance to hit each shot
                            accessCurrentItemOwner(), 
                            (1 - (0.01 * Math.floor(100 * tileEuclideanDistance(accessCurrentItemOwner().onTile, accessCharListReg()[accessChoiceRegisterIndex() - 1].onTile) / tileUnitsToDist(accessItemNumVals().maxRange)))),
                            5, 0
                        ),
                        // TRUE v
                            () => runAction_ifElse_chance(accessCurrentItemOwner(), accessItemNumVals().hsChance, 2, 2), // Chance to hit headshot
                            // TRUE v
                                () => runAction_loadReg_numValueReg(accessNumValueReg() + accessItemNumVals().shots + 1), // Count headshot hit (base '.shots')
                                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], Math.round(accessItemNumVals().damage * accessItemNumVals().hsMult), "$name took $culprit's ?CSGO[M4A4] ?DEEPRED[to the head].", {sfx: "headshot", vol: 0.6}),
                            // FALSE v
                                () => runAction_loadReg_numValueReg(accessNumValueReg() + 1),
                                () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex() - 1], accessItemNumVals().damage, "$name took $culprit's ?CSGO[M4A4] ?DEEPRED[to the chest]."),
                        // FALSE v
                            // Do nothing
                        () => runAction_waitSeconds(0.05),
                    // FALSE v
                        // Do nothing, 'breaking' loop early
                // Return result message
                () => runAction_ifElse_condition(accessNumValueReg() === 0, 2, 1),
                // TRUE v
                    () => runAction_sound("fail", 0.5, 1),
                    () => runAction_message("You whiffed all " + accessItemNumVals().shots + " shots..."),
                // FALSE v
                    () => runAction_message("You shot " + accessItemNumVals().shots + 
                    " times, hitting your target " + (accessNumValueReg() % accessItemNumVals().shots) + " times with " +
                    Math.floor(accessNumValueReg() / accessItemNumVals().shots) + " headshots.")
        ],
    },

    machina: {
        // Appearance:
        ref: "machina", rarity: "legendary", info: {name: "?CHANCE[Deus Ex Machina]",
        description: "Block the next source of incoming ?DMG[Damage] for ?TURN[this Turn] only, and activate ?CHANCE[Murphy's Law] for ?TURN[this Turn] to make all ?CHANCE[% Chance]-based events guaranteed to hit.", 
        quip: "?ORANGE[\"And allow me to bask in your radiance once more.\"]"},

        // Shop Details:
        cost: 99.99, weightModifier: 0.8,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("block", 0.5, 1.5),
            () => runAction_sound("gauntlet", 0.2, 2.5),
            () => runAction_effect(accessCurrentTurnChar(), "t_block_next_damage", {
                name: "?LIME[Deus Ex Machina]",
                colourOverride: "#f5b152",
                quip: "?ORANGE[\"Protect me from my enemies,\"]"
            }, {}, 1, false),
            () => runAction_effect(accessCurrentTurnChar(), "havoc_murphys_law", {
                quip: "?ORANGE[\"Deliver me from misfortune,\"]"
            }, {}, 1, false),
        ],
    },

    many_ladybugs: {
        // Appearance:
        ref: "many_ladybugs", rarity: "legendary", info: {name: "A lot of ?HELL[Ladybugs]",
        description: "Gain the ?LUCK[Very Lucky] Effect for ?TURN[$nreg_turns Turns], boosting the odds of hitting ?CHANCE[% Chance]-based events by ?LUCK[x$nreg_chanceMult]."},

        // Shop Details:
        cost: 17.65, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 4, chanceMult: 3.5}},
        numRegRngs: {
            turns: {min: 3, max: 8},
            chanceMult: {min: 1.5, max: 8.5, luck: -1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 0.9, 3.5),
            () => runAction_effect(accessCurrentItemOwner(), "t_luck_modifier", {
                name: "Charm of the Ladybugs",
                colourOverride: "#ff2828",
            }, {
                numRegs: {mult: accessItemNumVals().chanceMult}
            }, accessItemNumVals().turns),
        ],
    },

    money_tree: {
        // Appearance:
        ref: "money_tree", rarity: "legendary", info: {name: "?GOLDEN[Money Tree]",
        description: "Permanently increase ?MONEY[Income Money] earned from ?JOB[Jobs] by ?GOLDEN[$nreg_increase%]. Effect can be stacked.",
        quip: "Stacks exponentially.\nE.g. three instances of +50% is equivalent to ~+338%."},

        // Shop Details:
        cost: 50, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 0.5}},
        numRegRngs: {
            increase: {min: 0.4, max: 0.75, luck: 1}, // need to be careful here due to exponential growth on non-unique
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_money_tree", {}, {numRegs: {increase: accessItemNumVals().increase ?? 1}}, -1),
        ],
    },

    observatory: {
        // Appearance:
        ref: "observatory", rarity: "legendary", info: {name: "?COSMIC[Observatory]",
        description: "Permanently gain a stack of the ?COSMIC[Observatory] effect, " + 
        "which gives ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] per held, non-equipped Dice. Effect can be stacked."},

        // Shop Details:
        cost: 100, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementIncrease: 0.2}},
        numRegRngs: {
            increase: {min: 0.1, max: 0.35, luck: 1, dec: 2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_observatory", {}, {numRegs: {increase: accessItemNumVals().movementIncrease ?? 0.2}}, -1),
        ],
    },

    overstock: {
        // Appearance:
        ref: "overstock", rarity: "legendary", info: {name: "?REDSTEEL[Overstock]",
        description: "Permanently increase the number of Items in your ?SHOP[Shops] by $nreg_increase. Effect can be stacked."},

        // Shop Details:
        cost: 50, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 2}},
        numRegRngs: {
            increase: {min: 3, max: 5, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_overstock", {}, {numRegs: {increase: accessItemNumVals().increase ?? 1}}, -1),
        ],
    },
    
    palette: {
        // Appearance:
        ref: "palette", rarity: "legendary", info: {name: "?RARE[Palette]",
        description: "Permanently increase the limit on the amount of ?RARE[Items] you can hold at once by $nreg_increase. Effect can be stacked."},

        // Shop Details:
        cost: 50, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 1}},
        numRegRngs: {
            increase: {min: 2, max: 3, luck: -2},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_palette", {}, {numRegs: {increase: accessItemNumVals().increase ?? 1}}, -1),
        ],
    },

    pearl: {
        // Appearance:
        ref: "pearl", rarity: "legendary", info: {name: "?OHEAL[Irradiant Pearl]",
        description: "Permanently gain ?HEALTH[$nreg_health Max Health] and ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier].",
        quip: "?CHANGE[\"It is not from a place of kindness - it cannot be.\"]"},

        // Shop Details:
        cost: 241, weightModifier: 0.5,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {health: 2, movementIncrease: 0.2}},
        numRegRngs: {
            health: {min: 1, max: 5},
            movementIncrease: {min: 0.06, max: 0.40, dec: 2, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("sparkle", 1, 2),
            () => runAction_maxHealth(accessCurrentItemOwner(), accessItemNumVals().health),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", {
                name: "?OHEAL[Radiance]",
                description: "?HEALTH[+" + accessItemNumVals().health + " Max Health] and ?MOVEMULT[+$nreg_increase Movement Multiplier].",
                imgOverride: "lines",
                colourOverride: "#c7e580",
                persistThroughDeath: true,
            }, {
                numRegs: {increase: accessItemNumVals().movementIncrease}
            }, -1),
            () => runAction_waitSeconds(0.5),
        ],
    },

    pebble_anti: {
        // Appearance:
        ref: "pebble_anti", rarity: "legendary", info: {name: "?WHITE[Negative Mass] Pebble",
        description: "?MOVE[+$nreg_movementIncrease% Turn Movement] whilst held.",
        quip: "\"That's really not how it works.\" - Romain"},

        // Shop Details:
        cost: 42, weightModifier: 0.3,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementIncrease: 0.12}},
        numRegRngs: {
            movementIncrease: {min: 0.05, max: 0.20, dec: 2},
        },
        useCondition: CANNOT_USE,
        actionsOnUse: [],
        // Presence is used in computeEffectiveValue_movement
    },

    pebble_interdimensional: {
        // Appearance:
        ref: "pebble_interdimensional", rarity: "legendary", info: {name: "?CHAOS[Interdimensional] ?REDSTEEL[Heat-Seaking] Pebble",
        description: "Deal ?DMG[$nreg_damage Damage] to any chosen alive character."},

        // Shop Details:
        cost: 4.2, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {damage: 5}},
        numRegRngs: {
            damage: {min: 1, max: 30, luck: -1},
        },
        useCondition: () => preconditionEval(chList_alive(true, chList_notChar(accessCurrentItemOwner())).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chList_alive()), // Despite precond, you can throw it at yourself
            () => runAction_choice("Choose a character to throw your Interdimensional Heat-Seaking Pebble at.", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("whoosh", 0.5, 1.5),
            () => runAction_waitSeconds(0.2),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().damage, "$name was ?DEEPRED[hit by a pebble] thrown by $culprit."),
        ],
    },

    porsche: {
        // Appearance:
        ref: "porsche", rarity: "legendary", info: {name: "?REDSTEEL[2023 Porsche 911 GT3 RS]",
        description: "Gain ?MOVEMULT[+$nreg_movementIncrease Movement Multiplier] for ?TURN[$nreg_turns Turn]." + 
        "\nWhilst this boost is active, you also have a ?CHANCE[$nreg_crashChance% chance] on each ?MOVE[Movement] to ?DEEPRED[crash and explode], taking ?DMG[900 Damage].",
        quip: "It's second hand."},

        // Shop Details:
        cost: 300, weightModifier: 0.7,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {turns: 1, movementIncrease: 2, crashChance: 0.04}},
        numRegRngs: {
            turns: {min: 1, max: 4, luck: -1},
            movementIncrease: {min: 3, max: 8, luck: -1, dec: 1},
            crashChance: {min: 0.01, max: 0.09, dec: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("porsche", 0.3, 1.1),
            () => runAction_effect(accessCurrentItemOwner(), "t_movement_multiplier_increase_flat", 
                {name: "?REDSTEEL[Horsepower]", quip: "Don't worry, the engineers knew exactly what they were doing.", colourOverride: '#b19b2c'},
                {numRegs: {increase: accessItemNumVals().movementIncrease ?? 2}},
                accessItemNumVals().turns ?? 1,
            ),
            () => runAction_effect(accessCurrentItemOwner(), "car_crash_chance", 
                {colourOverride: '#b12c2c'}, 
                {numRegs: {chance: accessItemNumVals().crashChance ?? 0.02}},
                accessItemNumVals().turns ?? 1,
            ),
        ],
    },

    power_elixir: {
        // Appearance:
        ref: "power_elixir", rarity: "legendary", info: {name: "?HEALTH[Power Elixir]",
        description: "?HEAL[Heal $nreg_percentHeal%] of your ?HEALTH[Max Health] (rounded up). This Item will automatically trigger upon taking ?DEEPRED[fatal Damage], saving you from ?DEEPRED[death] (unless you have ?PLAGUE[Antiheal]).",
        quip: "\"Why is Power Elixir a red Item?\""},

        // Shop Details:
        cost: 35, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {percentHeal: 0.4}},
        numRegRngs: {
            percentHeal: {min: 0.1, max: 1.0, dec: 2},
        },
        useCondition: () => preconditionEval(accessCurrentItemOwner().currentHealth < charMaxHP(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
            () => runAction_sound("heal", 0.5, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentItemOwner(), Math.ceil(charMaxHP(accessCurrentItemOwner()) * (accessItemNumVals().percentHeal ?? 0.5))),
        ],
        // Auto-Trigger logic is handled within runAction_damage()
        // Note: Due to a bug, the actions of this item are duplicated in the runAction_damage() action and hence must be kept consistent if changed
    },

    puzzle_box: {
        // Appearance:
        ref: "puzzle_box", rarity: "legendary", info: {name: "?YOGG[The Puzzle Box of Yogg-Saron]",
        description: "Cast ?YOGG[$nreg_items TRUE random], non-?UNIQUE[Unique] Items on ?CHAOS[random targets].",
        quip: "?YOGG[\"Hope's End\"]."},

        // Shop Details:
        cost: 123.45, weightModifier: 0.8,
        unique: true, // Prevents it from casting itself or any other potentially OP items.

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {items: 13}},
        numRegRngs: {
            items: {min: 9, max: 25},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("yoggsaron", 0.6, 0.9),
            () => runAction_overlay("yoggsaron", "#9a3266", 0.3, 1500, accessItemNumVals().items * 1100, accessItemNumVals().items * 1000),
            () => runAction_effect(accessCurrentItemOwner(), "stupidity_instant_other_choice_hidden", {persistThroughDeath: false}, {}, 1),
            () => runAction_effect(accessCurrentItemOwner(), "stupidity_instant_tile_choice_hidden", {persistThroughDeath: false}, {}, 1),
            () => runAction_waitSeconds(1),
            () => runAction_loopGen_number(accessItemNumVals().items, 2),
            // LOOP v
                () => runAction_randomItemUse_ACYCLIC(accessCurrentItemOwner(), false, getFullItemPoolWithBalancedWeightings(true, true)),
                () => runAction_waitSeconds(0.5),
            () => runAction_ifElse_condition(accessCurrentItemOwner().player, 2),
            // TRUE v
                () => runAction_cleanseEffect(accessCurrentItemOwner(), "stupidity_instant_other_choice_hidden"),
                () => runAction_cleanseEffect(accessCurrentItemOwner(), "stupidity_instant_tile_choice_hidden"),
        ],
    },

    recycler: {
        // Appearance:
        ref: "recycler", rarity: "legendary", info: {name: "?ORANGE[Recycler]",
        description: "Select a non-Dice Item in your inventory to be ?DEEPRED[destroyed], giving you a different random Item of the same ?LEGENDARY[Rarity].\n?CORRUPT[Corrupted] Items will stay ?CORRUPT[Corrupted], but only if they are recycled to a compatible Item.",
        quip: "(You cannot recycle this Item)"},

        // Shop Details:
        cost: 85, weightModifier: 1,
        unique: false,

        // Behaviour:
        startDurability: 5,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().items.filter(i => i.type.ref !== "dice_random" && i.type.ref !== "recycler").length > 1),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.7),
            () => runAction_choiceItem("Choose an Item to ?ORANGE[recycle].", accessCurrentItemOwner().items.filter(i => i.type.ref !== "dice_random" && i.type.ref !== "recycler")),
            () => runAction_loadReg_newItem_ACYCLIC(
                randomSingleItemRefFromWeightedPool_ACYCLIC(
                    getFullItemPoolWithBalancedWeightings(false, false, 
                        // Filter removes all rarities from the pool except the one we want
                        (["dice", "common", "uncommon", "rare", "epic", "legendary"] as ItemRarity[]).filter(r => r != accessItemChoiceRegisterItem().type.rarity)
                    // Filter below removes "recycler" and the current item
                    ).filter(i => i.item != "recycler" && i.item != accessItemChoiceRegisterItem().type.ref)
                ),
                {}, // No reg overrides
                accessItemChoiceRegisterItem().type.info.name.includes("CORRUPTED") // Corrupt only if previously corrupted
            ),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemChoiceRegisterItem(), true, true), 
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
            () => runAction_sound("recycle", 1, randomNumberRange(1.1, 1.5)),
            () => runAction_message("Your Item was successfully ?ORANGE[recycled] into a " + accessItemReg().type.info.name + "!", undefined, accessItemReg())
        ],
    },

    reroll_glut: {
        // Appearance:
        ref: "reroll_glut", rarity: "legendary", info: {name: "?TRIVIA[Reroll Glut]",
        description: "Permanently increase the number of available Rerolls in your ?SHOP[Shops] by $nreg_increase. Effect can be stacked."},

        // Shop Details:
        cost: 50, weightModifier: 1.1,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {increase: 1}},
        numRegRngs: {
            increase: {min: 2, max: 4, luck: -1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("bell", 0.8, 1.2),
            () => runAction_effect(accessCurrentItemOwner(), "voucher_reroll", {}, {numRegs: {increase: accessItemNumVals().increase ?? 2}}, -1),
        ],
    },

    /*sandevistan: {
        // Appearance:
        ref: "sandevistan", rarity: "legendary", info: {name: "?SANDE[Sandevistan]",
        description: "Gain ?MOVE[+$nreg_movementIncrease% Turn Movement] until your next ?DEEPRED[death], but also take ?DMG[$nreg_damage Damage] at the ?TURN[end of your Turn] until ?DEEPRED[death].",
        quip: "?SANDE[\"Arasaka, all the way to the top.\"]"},

        // Shop Details:
        cost: 80, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {movementIncrease: 2, damage: 9}},
        numRegRngs: {
            movementIncrease: {min: 1, max: 4, luck: -2, dec: 2},
            damage: {min: 6, max: 15},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            
        ],
    },*/

    scav_bag: {
        // Appearance:
        ref: "scav_bag", rarity: "legendary", info: {name: "?BROWN[Scavenger Bag]",
        description: "Fill your Inventory with ?CHAOS[random Items]. The ?RARE[Items] each have a ?CHANCE[$nreg_corruptChance% Chance] to be ?CORRUPT[Corrupted] (if possible).",
        quip: "Keep away from the glutton."},

        // Shop Details:
        cost: 30, weightModifier: 0.7,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {corruptChance: 0.05}
        },
        numRegRngs: {
            corruptChance: {min: 1, max: 1} // Corrupt scav bag now guarantees corrupt Items
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_loadReg_numValueReg(accessItemNumVals().corruptChance ?? 0.05), // accessItemReg() gets overrided each time a new item is generated, removing access to accessItemNumVals().corruptChance
            () => runAction_loopGen_number(charRemainingItemSlots(accessCurrentItemOwner()), 3),
            // LOOP v
                () => runAction_sound("pack_open", 0.3, randomNumberRange(1.2, 1.5)),
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getFullItemPoolWithRarityWeightings()), {}, hitChance(computeEffectiveValue_chance(accessNumValueReg(), accessCurrentItemOwner()))),
                () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()),
        ],
    },

    shrine_of_order: {
        // Appearance:
        ref: "shrine_of_order", rarity: "legendary", info: {name: "?END[Shrine of Order]",
        description: "Select a non-?UNIQUE[Unique] ?RARE[Item] or Dice in your inventory. " + 
        "Convert all other ?RARE[Items] and Dice into ?SPECTRAL[exact copies] of that choice. " + 
        "A copy will ?DEEPRED[not be given] for the ?END[Shrine of Order].",
        quip: "?BRIGHT[\"You have been... sequenced.\"]"},

        // Shop Details:
        cost: 222.22, weightModifier: 1,
        unique: true, // Pretty obvious

        // Behaviour:
        startDurability: 1,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(accessCurrentItemOwner().items.filter(i => !i.type.unique).length > 1),
        actionsOnUse: [
            () => runAction_sound("balatrohit", 1, 0.7),
            () => runAction_choiceItem("Choose an Item to ?BRIGHT[sequence].", accessCurrentItemOwner().items.filter(i => !i.type.unique)),
            () => runAction_loopGen_number(accessCurrentItemOwner().items.length, 2),
            // LOOP v
                () => runAction_editCharItems(accessCurrentItemOwner(), accessCurrentItemOwner().items[0], true), 
                () => runAction_editCharItems(accessCurrentItemOwner(), cloneItem(accessItemChoiceRegisterItem()), false, true), 
            () => runAction_sound("cshrine", 0.7, 0.7),
        ],
    },


    /*skeleton_knife: {
        // Appearance:
        ref: "skeleton_knife", rarity: "legendary", info: {name: "?SKELE[Skeleton Knife]",
        description: "Whilst held, you have a ?CHANCE[50% Chance] to ?HELL[Parry] incoming ?DMG[Damage] from ?RARE[Items] or ?TRAP[Traps] cast by other characters." + 
        "\nOn use, throw the ?SKELE[Skeleton Knife] at another character within ?DIST[$nreg_radius ETu] and deal ?DMG[$nreg_damageThrow Damage]. " + 
        "If the target is ?DIST[on your Tile or an adjacent Tile to you], ?DEVIL[backstab] them instead for ?DMG[$nreg_damageBackstab Damage]." +
        "\nIn either scenario, if the target is ?DEEPRED[killed], you ?TURN[regain this Item with an extra Use charge].",
        quip: "?SKELE[\"keep on moving.\"]"},

        // Shop Details:
        cost: 712.68, weightModifier: 0.15,
        unique: true,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {radius: 10, damageThrow: 6, damageBackstab: 40}},
        numRegRngs: {
            radius: {min: 5, max: 15},
            damageThrow: {min: 4, max: 9},
            damageBackstab: {min: 30, max: 99},
        },
        useCondition: NO_COND,
        actionsOnUse: [

        ],
        use item effect for the chance parry - also get the triangle sound effect
    },*/

    teleportation_potion: {
        // Appearance:
        ref: "teleportation_potion", rarity: "legendary", info: {name: "?PINK[Teleportation] Potion",
        description: "Teleport to ?PINK[ANY Tile] chosen at ?YOGG[random], with the only exceptions being Tiles ahead of the character in ?GOLDEN[first]. Triggers the Tile's effects upon landing.\nCannot be used in the ?END[End].",
        quip: "Here's a clue: Terrarians sometimes end up in the ?HELL[underworld] after drinking this."},

        // Shop Details:
        cost: 31, weightModifier: 1,
        unique: true, // Avoid random item proc

        // Behaviour:
        startDurability: 5,
        regs: {},
        numRegRngs: {},
        useCondition: () => preconditionEval(!isCharInDimension(accessCurrentItemOwner(), MapDimension.end)),
        actionsOnUse: [
            () => runAction_sound("drink", 0.5, randomNumberRange(0.9, 1.1)),
            () => runAction_waitSeconds(0.1),
            () => runAction_sound("tp_terraria", 0.8, 1),
            () => runAction_overlay("tp", "#6494d3", 0.5, 10, 0, 400),
            () => runAction_teleport(accessCurrentItemOwner(), 0, true, "teleport", randomSingleElementFromBalancedList(
                tlListJoin_twoLists(
                    // Overworld tiles behind player in first
                    tlList_inDimension(MapDimension.overworld, true, 
                        tlList_xPosGreaterThanValue(Math.max(...chList_inDimension(MapDimension.overworld).map(c => getTileGlobalXPos(c.onTile))), false)),
                    // Hell and Super Hell
                    tlListJoin_twoLists(
                        tlList_inDimension(MapDimension.hell), tlList_inDimension(MapDimension.super_hell)
                    )
            ))),
        ],
    },

    the_fool: {
        // Appearance:
        ref: "the_fool", rarity: "legendary", info: {name: "?TAROT[The Fool]",
        description: "Gain a ?TAROT[fresh copy] of the last Item or Dice used ?GRAY[(by any character)].\n?RESULT[Use now to gain:] $sreg_itemDisplay",
        quip: "Cannot be used to generate a ?UNIQUE[Unique] Item if it's already re-appeared."},

        // Shop Details:
        cost: 35, weightModifier: 1.1,
        unique: true, // Non-random pull + can't be used to generate itself

        // Behaviour:
        startDurability: 1,
        regs: {strRegs: {itemRef: "", diceRef: "", itemDisplay: "Nothing yet"}},
        numRegRngs: {}, // Can't randomise to allow multiple copies since it doesn't always prevent unique items from being generated
        useCondition: () => preconditionEval(
            accessPrecondItemStrVals().itemRef !== "" && // An Item has been used since gaining the fool
            !isUniqueItemPresent_ACYCLIC(accessPrecondItemStrVals().itemRef) // Ensure not duplicating a unique item
        ),
        actionsOnUse: [
            () => runAction_sound("card_flip", 1, 0.7),
            () => runAction_ifElse_condition(accessItemStrVals().itemRef === "dice_random" && accessItemStrVals().diceRef !== "", 2, 1),
            // TRUE v
                // Generate a dice item
                () => runAction_loadReg_newDice(accessItemStrVals().diceRef as DiceTypeRef, "random"),
                () => runAction_loadReg_newItem_ACYCLIC("dice_random", {}, false, accessDiceReg()),
            // FALSE v
                () => runAction_loadReg_newItem_ACYCLIC(accessItemStrVals().itemRef),
            () => runAction_editCharItems(accessCurrentItemOwner(), accessItemReg()), 
        ],
    },

    the_soul: {
        // Appearance:
        ref: "the_soul", rarity: "legendary", info: {name: "?SPECTRAL[The Soul]",
        description: "Obtain $nreg_dice random ?LUCK[Lucky] ?LEGENDARY[Legendary Dice] which lasts ?TURN[$nreg_turns Turns].",
        quip: "Canio."},

        // Shop Details:
        cost: 63, weightModifier: 0.7,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {
            numRegs: {turns: 4, dice: 1}
        },
        numRegRngs: {
            turns: {min: 3, max: 7},
            dice: {min: 2, max: 5, luck: -3},
        },
        useCondition: () => preconditionEval(charCanEquipDice(accessCurrentItemOwner())),
        actionsOnUse: [
            () => runAction_sound("movementfx", 0.5, 1.5),
            () => runAction_alert("Dice equipped!", {cols: ['#1e30aa', '#88acf3', '#dfe4f9', '#223194'], dir: -55}),
            () => runAction_loopGen_number(accessItemNumVals().dice, 3),
            // LOOP v
                () => runAction_loadReg_newDice(randomSingleElementFromWeightedList(getDiceTypeStreamlinedWeightedList().filter(d => DICE[d.item].weight < 18)), ["lucky"], accessItemNumVals().turns),
                () => runAction_editCharDice(accessCurrentItemOwner(), accessDiceReg()),
        ],
    },

    triactis: {
        // Appearance:
        ref: "triactis", rarity: "legendary", info: {name: "?TRIACTIS[Triactis'] ?RAINBOW[True] ?HEIRLOOM[Paladinian] ?VIOLET[Mage-Hammer] ?BLUE[of] ?REDSTEEL[Might]",
        description: "Choose another character within ?DIST[$nreg_distance ETu]. Remove all of their ?OHEAL[positive Status Effects], then deal ?DMG[$nreg_firstDamage Damage] directly to them." + 
        "\nAfter this, trigger an explosion that deals ?DMG[$nreg_explosionDamage AoE Damage] to all characters ?GRAY[(excluding you)] within a ?DIST[$nreg_explosionRadius ETu] radius around the target.",
        quip: "?DANCE[\"An unknown factor - a catalyst is what you are.\"]"},

        // Shop Details:
        cost: 399.98, weightModifier: 0.4,
        unique: false,

        // Behaviour:
        startDurability: 3,
        regs: {
            numRegs: {distance: 6, firstDamage: 4000, explosionDamage: 7500, explosionRadius: 4}
        },
        numRegRngs: {
            startDurability: {min: 2, max: 5},
            distance: {min: 4, max: 16},
            firstDamage: {min: 3000, max: 9000},
            explosionDamage: {min: 5000, max: 15000},
            explosionRadius: {min: 1, max: 12},
        },
        useCondition: () => preconditionEval(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessPrecondItemNumVals().distance), false).length > 0),
        actionsOnUse: [
            () => runAction_loadReg_charList(chListTemplate_aliveNearToChar(accessCurrentItemOwner(), tileUnitsToDist(accessItemNumVals().distance), false)),
            () => runAction_choice("Choose a character to ?TRIACTIS[annhialate].", accessCharListReg().map(c => c.display.displayName)),
            () => runAction_sound("thammer_charge", 0.8, 1.4),
            () => runAction_waitSeconds(0.5),
            () => runAction_overlay("triactischarge", "#E3E2B4", 0.5, 1100, 0, 0),
            () => runAction_waitSeconds(1.05),
            () => runAction_cleanseCategoryEffects(accessCharListReg()[accessChoiceRegisterIndex()], "positive"), // Cleanse all positive effects that can be removed
            () => runAction_overlay("triactisimpact", "#ffffff", 1, 50, 300, 2000),
            () => runAction_sound("thammer_smash", 0.7, 0.9),
            () => runAction_damage(accessCurrentItemOwner(), accessCharListReg()[accessChoiceRegisterIndex()], accessItemNumVals().firstDamage, "$name was reduced to an ?DEEPRED[atomic level] by $culprit.", {sfx: "damage_taken", vol: 0.7}),
            () => waitSeconds(0.4),
            () => runAction_overlay("triactischarge2", "#d9975e", 0.4, 1000, 0, 0),
            () => runAction_sound("band", 0.8, 0.7),
            () => waitSeconds(0.7),
            () => runAction_sound("spark", 0.5, 2.8),
            () => runAction_overlay("triactisspark", "#ffffff", 0.3, 0, 50, 300),
            () => waitSeconds(0.2),
            () => runAction_overlay("triactisexplosion", "#00ffee", 0.7, 10, 100, 8000),
            () => runAction_overlay("triactisexplosion", "#001aff", 0.7, 10, 100, 7000),
            () => runAction_overlay("triactisexplosion", "#b300ff", 0.7, 10, 100, 6000),
            () => runAction_overlay("triactisexplosion", "#ff0095", 0.7, 10, 100, 5000),
            () => runAction_overlay("triactisexplosion", "#ff0d00", 0.7, 10, 100, 4000),
            () => runAction_overlay("triactisexplosion", "#ff5100", 0.7, 10, 100, 3000),
            () => runAction_overlay("triactisexplosion", "#ffd900", 1, 10, 100, 2000),
            () => runAction_sound("explosion", 0.8, 0.4),
            () => runAction_sound("shrine", 1.5, 1.5),
            () => runAction_sound("thammer_smash", 0.5, 0.2),
            () => runAction_loopGen_charList(chListTemplate_aliveNearToChar(accessCharListReg()[accessChoiceRegisterIndex()], tileUnitsToDist(accessItemNumVals().explosionRadius), true, chList_notChar(accessCurrentItemOwner())), 1),
            // LOOP v
                () => runAction_damage(accessCurrentItemOwner(), accessCurrentLoopChar(), accessItemNumVals().explosionDamage, "$name was ?DEEPRED[disintegrated] by ?TRIACTIS[hardlight flares].", undefined, false, false),
            () => runAction_waitSeconds(1), // Delay in case this is triggered with random items queued after
        ],
    },

    unbreaking: {
        // Appearance:
        ref: "unbreaking", rarity: "legendary", info: {name: "?ENCHANT[Unbreaking III]",
        description: "Any custom Dice equipped during ?TURN[this Turn] will gain ?TURN[+$nreg_durability extra Durability]."},
        imgOverride: "ench_book",

        // Shop Details:
        cost: 48, weightModifier: 0.9,
        unique: false,

        // Behaviour:
        startDurability: 1,
        regs: {numRegs: {durability: 3}},
        numRegRngs: {
            durability: {min: 2, max: 5, luck: 1},
        },
        useCondition: NO_COND,
        actionsOnUse: [
            () => runAction_sound("enchant", 1, 1),
            () => runAction_effect(accessCurrentItemOwner(), "t_bonus_dice_durability", {
                name: "?ENCHANT[Unbreaking III]",
            }, {
                numRegs: {increase: accessItemNumVals().durability}
            }, 1, true),
        ],
    },

    // TBC: ZA WARUDO - ALL OTHER CHARACTERS LOSE THEIR TURNS UNTIL IT IS YOURS AGAIN (accounts for hot potato)

} satisfies Record<string, ItemType>

export type ItemTypeRef = keyof typeof ALL_ITEMS