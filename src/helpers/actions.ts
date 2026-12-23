// Runs game actions
import { get, type Readable, type Writable } from "svelte/store";
import { actionQueue, alertDisplayDetails, alertItemDisplay, awaitingChoice, botCharReg, cardDisplayReference, characterInItemPhase, characterList, characterMoveAnimation, charListLoopReg, charListReg, charReg, choiceIgnoreStupidity, choiceList, choicePrompt, currentShopConfig, damageDealtReg, destroyedTileIds, dialogueCharacterToDisplay, dialogueInstantClose, dialogueText, diceReg, diceRolledNumberOverride, diceRollValueReg, dimensionalMapSectionList, droppedItemTraps, effectOwnerReg, effectReg, endTurnEarly, feedMessages, fireTileUpdate, globalStatusEffects, itemChoice, itemListReg, itemPrecondCheckReg, itemReg, itemsToChoose, itemUserReg, lastCardPulledReg, lastChoiceSelectionIndex, mapScrollPosition, messageCharacterToDisplay, messageItemToDisplay, messageToDisplay, minigameChoices, minigameCurrentTurnChar, minigameGameChooser, minigamePlayers, minigameRoundCountOverride, minigameTotalResults, movementMultiplier, movementsRemaining, numValueReg, playerTurnQueueCycleTemplate, playingCardChoice, playingCardDeck, playingCardListLoopReg, playingCardListReg, playingCardsToChoose, proceedFromDialogue, rngRangeValueReg1, rngRangeValueReg2, runningMinigame, runTransitionOverlay, screenOverlays, shopRerolls, showCardDisplay, showingAlert, showingDialogue, showingMessage, showingShop, tileChoiceId, tileIdsToChoose, tileListLoopReg, tileListReg, tileReg, transitionOverlayDuration, trapReg, turnNum, turnQueue, turnStartEventHistory, voiceRuleExtraDuration } from "../store/store";
import { MapDimension, type ColourGradient, type Dice, type GameAction, type GameCharacter, type GameCharDisplay, type Item, type Job, type MinigameTypes, type PlayingCard, type RegisterValues, type ShopConfig, type StatusEffect, type StatusEffectTypeOverrides, type Tile, type Trap, type WeightedItem } from "../types/types";
import { generateDiceItemFrame, getFormattedDeathMessage, ifElseActionBlockRemoval, startsWithVowel, waitForStoreValue, waitSeconds } from "./action-utils/action-utils";
import { playSoundEffect, playSoundEffectAndWait, transitionGlobalVolume } from "./sfx-audio";
import { charHasEffect, cleanseAllLocalEffectsOnRespawn, findEffectByRef, generateNewDice, generateNewItem, getCharAllEffects, getCharFromId, getCurrentTurnCharObj, getFullDiceName, getPersonalWeightedListOfCards, isCharAlive, isCharInDimension, isCharsCurrentTurn, isItemCorruptable, queueCharNotifications } from "./char-utils";
import { getAllTilesInDimension, getCharsOnTile, getTileDimension, getTileGlobalXPos, getTileLandActions, getTilePassingActions, hideDescription, markTileAsModified } from "./map-utils";
import { generateCorruptedNumReg, hitChance, randomMultipleElementsFromBalancedList, nrangeRngValue, randomDerangementShuffleList, randomNumberRange, randomShuffleList, randomWholeNumberRange, randomSingleElementFromBalancedList, randomSingleElementFromWeightedList } from "./rng";
import { dequeueMultiple, emptyQueue, putListAtFrontOfQueue, queue } from "./store-queue-utils";
import { computeEffectiveBoolean_damageBlock, computeEffectiveValue_card, computeEffectiveValue_chance, computeEffectiveValue_damage, computeEffectiveValue_diceEquippedLimit, computeEffectiveValue_heal, computeEffectiveValue_income, computeEffectiveValue_itemHeldLimit, computeEffectiveValue_money, computeEffectiveValue_movementIndividual, computeEffectiveValue_respawnHealth, computeEffectiveValue_shopRerolls } from "./action-utils/action-value-effects";
import { STATUS_EFFECT_TYPES, type StatusEffectRef } from "../constants/status-effects";
import { ALL_CARDS, type EventCardRef } from "../constants/cards";
import { accessCurrentLoopChar, accessCurrentTurnChar, accessFullCharList, accessFullDimensionalMapList, accessItemReg, accessTileChoiceRegisterTile } from "./action-utils/action-register-access";
import { chList_alive, chList_notChar, chList_notThisTurn, chListJoin_addChar, tlList_next, tlList_prev } from "./action-utils/list-filters";
import { DICE_MODIFIERS, type DiceModifierRef, type DiceTypeRef } from "../constants/dice";
import { TRAP_TYPES, type TrapTypeRef } from "../constants/traps";
import { ALL_DIAGNOSES, type DiagnosisRef } from "../constants/diagnosis";
import { ALL_ITEMS, type ItemTypeRef } from "../constants/items";
import type { CharacterMoveAnims } from "./char-animations";
import { ALL_MINIGAMES, type MinigameRef } from "../constants/minigames";
import { getStreamlinedFullItemPoolWithRarityWeightings } from "../constants/weighted-pools";
import { ALL_JOBS, type JobRef } from "../constants/jobs";
import { createBot, type BotCharsRef } from "../constants/characters";
import { TILE_TYPES, type TileTypeRef } from "../constants/tiles";
import { CARD_HISTORY_LIMIT, MAX_DICE_EQUIPPED, MAX_ITEMS_HELD, NON_GLOBAL_EVENT_WEIGHT_MODIFIER, VOICE_RULE_DEFAULT_DURATION } from "../constants/game-config";
import { ALL_EVENTS, type EventRef } from "../constants/events";
import { addMusic, removeMusic } from "./music";
import { getPlayingCardName, playingCardsEqual } from "./play-card-utils";
import { DISCORD_SECTION_LINE_BREAK, sendChannelMessage, sendUserMessage } from "./discord/discord-utils";
import { stripMessageColours } from "./msg-html-formatter";
import { updateTurnCycleQueue } from "./gameloop";

// Displays a non-formatted message with a colour as a popup alert
export async function runAction_alert(
    message: string = "!",
    colour: ColourGradient = {cols: ["#FFFFFF"], dir: 0},
    showOverlay: boolean = true,
    showItem?: Item
) {
    // Put contents in store, rest is handled by AlertDisplay.svelte
    alertDisplayDetails.set({message, colour})
    alertItemDisplay.set(showItem)
    showingAlert.set(true)
    if(showOverlay) runAction_overlay("alert_" + message, colour.cols[0], 0.3, 25, 0, 1000)
    await waitForStoreValue(showingAlert, false) // Waits until the message is dismissed before execution can resume
}

// Wrapper for store value await
export async function runAction_awaitStoreValue<T>(
    store: Readable<T>, 
    targetValue: T, 
    applyNot: boolean = false
) {
    await waitForStoreValue(store, targetValue, applyNot)
}

// Create a bot and load them into the botCharReg. Note that bots have no initial dice and must have them created right after.
export async function runAction_bot(
    botRef: BotCharsRef,
    tile: Tile,
) {
    const newBot = createBot(botRef, tile)
    runAction_showTile(tile)
    botCharReg.set(newBot)
    characterList.update(cl => [...cl, newBot])
    // No need to insert a turn here, gameloop will handle that
}

// Pull an event card. Cards can only be pulled on a player's turn, so no 'target' parameter is needed
export async function runAction_card(
    category: string = "curse",
    showAnimation: boolean = true,
    triggerEffectActions: boolean = true,
    blacklistRefs: string[] = [],
    setCardRef?: string, // Overrides the RNG factor and forces a specific card to be pulled
    // Params below are used for recursive repeat card effects, DO NOT MANUALLY MODIFY THEM
    extraCardId: number = 0, 
    extraCardCount: number | undefined = undefined,
) {
    const thisChar = getCurrentTurnCharObj()
    const repeats = extraCardCount ?? getCharAllEffects(thisChar)
        .filter(e => e.type.ref === "t_extra_cards" || e.type.ref === "t_extra_cards_for_single_pull" || e.type.ref === "havoc_toak")
        .reduce((sum, e) => sum + (e.type.regs?.numRegs?.extraCards ?? 0), 0)

    const effectiveCategory = computeEffectiveValue_card(category, getCurrentTurnCharObj())
    const allowRepeating = ["curse", "cataclysm", "blessing"].includes(category) // Prevents Voice and Havoc cards from retriggering and repeating

    playSoundEffect(effectiveCategory, 0.7, randomNumberRange(0.8, 1.2) * (1 + (extraCardId / 5))) // Each card type has a specific sfx

    let chosenCardRef: EventCardRef
    if(setCardRef) {
        chosenCardRef = setCardRef as EventCardRef ?? "empty" // Bypasses card pull conditions and category
    } else {
        do { chosenCardRef = randomSingleElementFromWeightedList(getPersonalWeightedListOfCards(effectiveCategory, getCurrentTurnCharObj())) }
        while (!await ALL_CARDS[chosenCardRef].pullCondition()) // Ensure pullCondition holds
    }
    
    // Special events
    if(isCharInDimension(thisChar, MapDimension.super_hell) && effectiveCategory === "blessing") {
        chosenCardRef = "special_super_hell_card_event"
    }

    const eventCard = ALL_CARDS[chosenCardRef]
    thisChar.cardHistory.unshift(eventCard)
    if (thisChar.cardHistory.length > CARD_HISTORY_LIMIT) thisChar.cardHistory.pop()
    lastCardPulledReg.set(eventCard)

    // Extra card effects (handle before card actions so that the card actions run first)
    if(allowRepeating && extraCardId < repeats) {
        putListAtFrontOfQueue(actionQueue, [
            () => runAction_sound("mult", 1, 1.25 + (extraCardId / 4)),
            () => runAction_alert("Again!", {cols: ['#db63cb', '#d5a3f1'], dir: 50}),
            () => runAction_card(category, showAnimation, triggerEffectActions, blacklistRefs, setCardRef, extraCardId + 1, repeats)
        ]) // Note that above uses category and not effectiveCategory. This is so that extra cards each have their own computation of effectiveCategory.
    }

    // Effect triggers for actionsOnCardPull if present
    if(triggerEffectActions) getCharAllEffects(thisChar).forEach(effect => {
        if(effect.type.actionsOnCardPull) {
            putListAtFrontOfQueue(actionQueue, [() => runDynamicAction_loadReg_effectInfo(effect, thisChar), ...effect.type.actionsOnCardPull])
        }
    })

    // Queue card actions
    const retriggers = getCharAllEffects(thisChar)
        .filter(e => e.type.ref === "t_retrigger_cards")
        .reduce((sum, e) => sum + (e.type.regs?.numRegs?.extraTimes ?? 0), 0)
    if(retriggers > 0 && allowRepeating) {
        if(eventCard.preventDoubling) {
            putListAtFrontOfQueue(actionQueue, [() => runAction_message("This Card effect cannot be retriggered.")])
        } else {
            for(let i = 0; i < retriggers; i++) {
                putListAtFrontOfQueue(actionQueue, [...[
                    () => runAction_sound("retrigger", 1, 1),
                    () => runAction_alert("Retriggered!", {cols: ['#db6363', '#f1a3a3'], dir: 50}),
                ], ...eventCard.actionsOnPull])
            }
        }
    }
    putListAtFrontOfQueue(actionQueue, eventCard.actionsOnPull) // Initial card actions

    // Stats
    if (eventCard.category === "blessing") thisChar.stats.blessingCards += 1
    else if (eventCard.category === "cataclysm") thisChar.stats.cataCards += 1
    else if (eventCard.category === "curse") thisChar.stats.curseCards += 1
    
    // Display card
    if(showAnimation) { // Should only hide animation for guaranteed cards
        cardDisplayReference.set(eventCard)
        showCardDisplay.set(true) // Triggers the component
        await waitForStoreValue(showCardDisplay, false) // Waits for component animation to finish
    }
}

// Choose a string-based option for the next action to use
export async function runAction_choice(
    txt: string = "Make your choice.",
    ops: string[] = ["Yes", "No"],
    ignoreStupidity: boolean = false,
) {
    choiceList.set(ops.length == 0 ? ["Yes", "No"] : ops)
    choicePrompt.set(txt)
    choiceIgnoreStupidity.set(ignoreStupidity)
    if(!ignoreStupidity && charHasEffect(accessCurrentTurnChar(), "stupidity_instant_other_choice_hidden")) {
        // In the case of this special effect, instantly pick a random option without any animation
        // This is used for random items
        lastChoiceSelectionIndex.set(randomWholeNumberRange(1, ops.length))
        return
    }

    // Put contents in store, rest is handled by ChoicePopup.svelte
    awaitingChoice.set(true)
    await waitForStoreValue(awaitingChoice, false) // Waits until the choice is made before execution can resume
}

// Choose an item for various purposes
export async function runAction_choiceItem(
    txt: string = "Make your choice.",
    items: Item[],
) {
    if(items.length == 0) console.error("runAction_choiceItem was given an empty item list. Returning d_stick item as failsafe.")
    choicePrompt.set(txt)
    const itemList = items.length == 0 ? [{type: ALL_ITEMS["d_stick"],durability: 1,sellValue: 0}] : items
    
    if(charHasEffect(accessCurrentTurnChar(), "stupidity_instant_other_choice_hidden")) {
        // In the case of this special effect, instantly pick a random option without any animation
        // This is used for random items
        itemChoice.set(randomSingleElementFromBalancedList(itemList))
    } else if(charHasEffect(accessCurrentTurnChar(), "blindness") || charHasEffect(accessCurrentTurnChar(), "stupidity")) {
        const chosenItem = randomSingleElementFromBalancedList(itemList)
        await runAction_message("You are " + (charHasEffect(accessCurrentTurnChar(), "stupidity") ? "?LUCK[Stupid]" : "?WHITE[Blind]") + ". An Item has been chosen at random.", undefined, chosenItem)
        itemChoice.set(chosenItem)
    } else if(!accessCurrentTurnChar().player) {
        const chosenItem = randomSingleElementFromBalancedList(itemList)
        await runAction_message(accessCurrentTurnChar().display.displayName + " has chosen an Item.", undefined, chosenItem)
        itemChoice.set(chosenItem)
    } else {
        // Put contents in store, rest is handled by ItemChoice.svelte
        itemsToChoose.set(itemList)
        itemChoice.set(null)
        await waitForStoreValue(itemChoice, null, true) // Waits until tileChoiceId is not null before execution can resume
        itemsToChoose.set([]) // Remove popup
    }
}

// Choose a playing card for various purposes
export async function runAction_choicePlayingCard(
    txt: string = "Make your choice.",
    cards: PlayingCard[],
) {
    if(cards.length == 0) console.error("runAction_choicePlayingCard was given an empty card list. Returning 10 of Spades as failsafe.")
    choicePrompt.set(txt)
    const cardList = cards.length == 0 ? [{suit: "spades", values: [10], pokerValues: [10], charOverride: '', largeLetter: false},] : cards
    
    if(charHasEffect(accessCurrentTurnChar(), "stupidity_instant_other_choice_hidden")) {
        // In the case of this special effect, instantly pick a random option without any animation
        playingCardChoice.set(randomSingleElementFromBalancedList(cardList))
    } else if(charHasEffect(accessCurrentTurnChar(), "blindness") || charHasEffect(accessCurrentTurnChar(), "stupidity")) {
        const chosenCard = randomSingleElementFromBalancedList(cardList)
        await runAction_message("You are " + (charHasEffect(accessCurrentTurnChar(), "stupidity") ? "?LUCK[Stupid]" : "?WHITE[Blind]") + ". A playing card has been chosen at random:" + 
        "\n\nYou chose the " + getPlayingCardName(chosenCard, true) + ".")
        playingCardChoice.set(chosenCard)
    } else if(!accessCurrentTurnChar().player) {
        const chosenCard = randomSingleElementFromBalancedList(cardList)
        await runAction_message(accessCurrentTurnChar().display.displayName + " has chosen the " + getPlayingCardName(chosenCard, true) + ".")
        playingCardChoice.set(chosenCard)
    } else {
        // Put contents in store, rest is handled by ItemChoice.svelte
        playingCardsToChoose.set(cardList)
        playingCardChoice.set(null)
        await waitForStoreValue(playingCardChoice, null, true) // Waits until tileChoiceId is not null before execution can resume
        playingCardsToChoose.set([]) // Remove popup
    }
}

// Choose a tile for various purposes
export async function runAction_choiceTile(
    txt: string = "Make your choice.",
    tiles: Tile[] = [accessCurrentTurnChar().onTile],
) {
    if(tiles.length == 0) console.error("runAction_choiceTile was given an empty tile list. Returning currentTurnChar's tile as failsafe.")

    choicePrompt.set(txt)
    if(charHasEffect(accessCurrentTurnChar(), "stupidity_instant_tile_choice_hidden") || !accessCurrentTurnChar().player) {
        // In the case of this special effect or the char is a bot, instantly pick a random tile without any animation
        tileChoiceId.set(randomSingleElementFromBalancedList(tiles.length == 0 ? [accessCurrentTurnChar().onTile.tileId] : tiles.map(t => t.tileId)))
        return
    }
    
    // Put contents in store, rest is handled by MapTile.svelte
    tileIdsToChoose.set(tiles.length == 0 ? [accessCurrentTurnChar().onTile.tileId] : tiles.map(t => t.tileId))
    tileChoiceId.set(null)

    // Player is blind or stupid
    if(charHasEffect(accessCurrentTurnChar(), "blindness") || charHasEffect(accessCurrentTurnChar(), "stupidity")) {
        await waitSeconds(0.2)
        await runAction_message("You are " + (charHasEffect(accessCurrentTurnChar(), "stupidity") ? "?LUCK[Stupid]" : "?WHITE[Blind]") + ". A Tile will be chosen at random.")
        tileChoiceId.set(randomSingleElementFromBalancedList(get(tileIdsToChoose)))
    } else {
        // Await user choice
        await waitForStoreValue(tileChoiceId, null, true) // Waits until tileChoiceId is not null before execution can resume
    }
    tileIdsToChoose.set([]) // Unhighlight tiles
}

// Cleanse an effect for a player by reference. Silent cleanse means that no actions are triggered. This should be reserved for effects that delete themselves after triggering or unique effects
export async function runAction_cleanseEffect(
    target: "global" | GameCharacter,
    effectRef: string,
    singleInstance: boolean = false,
    silenceActions: boolean = false, // If true, actionsOnEffectEnd will not trigger
) {
    let removedEffects: StatusEffect[] = [] // Tracks the cleansed effects to potentially trigger their actions

    if(target === "global") {
        globalStatusEffects.update(effects => {
            if (singleInstance) {
                const index = effects.findIndex(e => e.type.ref === effectRef)
                if (index !== -1) {
                    removedEffects = effects.splice(index, 1)
                }
            } else {
                removedEffects = effects.filter(e => e.type.ref === effectRef)
                effects = effects.filter(e => e.type.ref !== effectRef)
            }
            return [...effects]
        })
    } else {
        characterList.update(chars => {
            const char = chars.find(c => c.charId === target.charId)
            if (char) {
                if (singleInstance) {
                    const index = char.statusEffects.findIndex(e => e.type.ref === effectRef)
                    if (index !== -1) {
                        removedEffects = char.statusEffects.splice(index, 1)
                    }
                } else {
                    removedEffects = char.statusEffects.filter(e => e.type.ref === effectRef)
                    char.statusEffects = char.statusEffects.filter(e => e.type.ref !== effectRef)
                }
            }
            return [...chars]
        })
    }

    for (const effect of removedEffects) {
        if (!silenceActions && effect.type.actionsOnEffectEnd) putListAtFrontOfQueue(actionQueue, [
            ...(target !== "global" ? [() => runDynamicAction_loadReg_effectInfo(effect, target)] : []),
            ...effect.type.actionsOnEffectEnd
        ])
    }
}

// Cleanse all effects of a certain category
export async function runAction_cleanseCategoryEffects(
    target: GameCharacter,
    effectCategory:  "positive" | "negative" | "other",
    silent: boolean = false, // If true, actionsOnEffectEnd will not trigger
) {
    target.statusEffects.filter(e => e.type.category === effectCategory && !e.type.uncurable).forEach(e => {
        runAction_cleanseEffect(target, e.type.ref, true, silent)
    })
}

// Cleanse the current Havoc Modifier in preparation for the next one.
export async function runAction_cleanseHavocEffects() {
    const havocRefs = get(globalStatusEffects)
        .map(e => e.type.ref)
        .filter(ref => ref.startsWith("havoc_"))

    for (const ref of havocRefs) {
        await runAction_cleanseEffect("global", ref)
    }
}

// Damage a number of characters
export async function runAction_damage(
    culprit: GameCharacter,
    target: GameCharacter,
    val: number = 1,
    src: string = "$name died to something so niche it doesn't even have a coded description.",
    dmgSound: {sfx: string, vol: number} | undefined = {sfx: "damage_taken", vol: 0.5}, // Prevented by block, delayed by parry, not repeated by soulbond.
    nonLethalSource: boolean = false,
    canParry: boolean = true, // Remember that only attackes where culprit != target are parried
    soulbondCollateral: boolean = false, // Sets to true for damage taken by soulbond. Should never be set to true outside of calls within this function.
) {
    if (val <= 0 || !isCharAlive(target)) return
    console.log("runAction_damage is attempting to deal " + val + " damage to " + target.display.displayName)

    // Handles soulbond
    const soulbondActive = charHasEffect("global", "soulbond")
    const soulbondCharList = soulbondActive ? chList_alive(true, chListJoin_addChar(accessCurrentTurnChar(), chList_notThisTurn())) : [target] 

    const finalVal = computeEffectiveValue_damage(soulbondCollateral ? val : Math.ceil(val / soulbondCharList.length), target, culprit ?? target)
    const nonLethal = nonLethalSource || charHasEffect(target, "dimension_effects_super_hell")
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char && isCharAlive(char) && !(nonLethal && char.currentHealth == 1)) {
            // Damage block
            if(computeEffectiveBoolean_damageBlock(char)) {
                playSoundEffect("block", 0.8, Math.max(0.8, 1.5 / (Math.sqrt(finalVal))))
                if(char.currentHealth - finalVal <= 0 ) putListAtFrontOfQueue(actionQueue, [() => runAction_feed(char.display.displayName + " ?MONEY[blocked fatal] ?DMG[Damage].")])
                if(!soulbondCollateral) runDynamicAction_loadReg_damageDealt(0, 0, culprit, target, "blocked")
                return [...chars] // Early return to prevent damage
            }

            // Parry
            if(culprit && culprit != target && charHasEffect(char, "parry") && canParry && !soulbondActive) {
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_sound("parry", 0.5, randomNumberRange(0.9, 1.1)),
                    () => runAction_overlay("parry", "#ffffff", 0.3, 0, 300, 0),
                    () => runAction_waitSeconds(0.3),
                    () => runAction_damage(char, culprit, val, "$name had their attack ?HELL[parried] by $culprit and ?DEEPRED[got ultra-killed].", dmgSound, nonLethal, false)
                ])
                // No reg load as it would be overrided instantly by next damage call
                return [...chars] // Early return to prevent damage
            }

            // Loki Tile
            if(char.onTile.type.ref == "loki") {
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_sound("heal", 0.2, 2),
                    () => runAction_heal(char, finalVal),
                ])
                if(!soulbondCollateral) runDynamicAction_loadReg_damageDealt(0, 0, culprit, target, "loki")
                return [...chars] // Early return to prevent damage
            }

            const beforeHealth = char.currentHealth
            const shouldDie = (beforeHealth - finalVal) <= 0
            console.log(target.display.displayName + " has taken " + finalVal + " Damage." + (target !== culprit ? " (culprit: " + culprit?.display.displayName + ")" : ""))
            char.deathMsg = getFormattedDeathMessage(src, char, culprit) + "\n(Received ?DMG[" + finalVal + " Damage])"
            if (dmgSound && !soulbondCollateral) playSoundEffect(dmgSound.sfx, dmgSound.vol, randomNumberRange(0.8, 1.2))
            if (isCharsCurrentTurn(char)) {
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_overlay("damaged", "#FF0000", 0.5, 0, 0, 800),
                ])
            } else {
                if(!soulbondCollateral) { // Prevents message spam from soulbond inflicted damage
                    queueCharNotifications(char, [{
                        text: (culprit?.display.displayName ?? "Someone") + " caused you to take ?DMG[" + finalVal + " Damage].",
                        persistThroughDeath: false,
                        charDisplay: culprit.display,
                    }])
                }
            }

            if (shouldDie) {
                if(nonLethal) {
                    // Sets health to 1 at its lowest
                    char.currentHealth = 1
                } else {
                    if (char.items.some(i => i.type.ref === "power_elixir") && !charHasEffect(char, "antiheal")) {
                        char.currentHealth = 1 // Can't set to 0 otherwise they will die
                        // NOTE: Originally, this code just 'used' the item. However, there was a bug with currentItemOwner that caused it
                        // to heal the wrong person when death is triggered by an Item. Say A killed B with a Pebble. If B had a
                        // Power Elixir, it would actually heal A because he used the Pebble and is labelled as the Item's Owner in regs.

                        // The workaround is to implement the raw actions into the code below, simulating its usage whilst actually just
                        // deleting the item and outputting the same healing.
                        putListAtFrontOfQueue(actionQueue, [
                            () => runAction_sound("drink", 0.8, randomNumberRange(1, 1.2)),
                            () => runAction_sound("heal", 0.5, randomNumberRange(1, 1.2)),
                            () => runAction_heal(char, Math.ceil(char.maxHealth * (char.items.find(i => i.type.ref === "power_elixir")?.type.regs.numRegs?.percentHeal ?? 0.5))),
                            () => runAction_editCharItems(char, char.items.find(i => i.type.ref === "power_elixir"), true),
                            () => runAction_feed(char.display.displayName + " ?HEAL[was saved from death by their] ?HEALTH[Power Elixir]."),
                            () => runAction_healthSet(char, Math.max(char.currentHealth - 1, 1), true), // Silently remove the 1HP from above
                        ])
                    } else {
                        char.currentHealth = 0 // No saving them >:)
                    }
                }
            } else {
                char.currentHealth = (beforeHealth - finalVal) 
            }

            // Load reg if not soulbond collateral
            if(!soulbondCollateral) runDynamicAction_loadReg_damageDealt(finalVal, (beforeHealth - Math.max(0, char.currentHealth)), culprit, target, "none")

            // On Damage Taken effects
            // Whilst I did want to put this in effect definitions, they need to be cast instantly to run before the player is killed
            if (charHasEffect(char, "blood_money")) {
                char.statusEffects.forEach(e => {if(e.type.ref === "blood_money") {
                    // Casts instantly to prevent issues with dying not giving money
                    runAction_money(char, (beforeHealth - Math.max(0, char.currentHealth)) * (e.type.regs.numRegs?.mult ?? 0))
                }})
                runAction_sound("money", 0.3, randomNumberRange(1.6, 2))
            }

            if (charHasEffect("global", "havoc_eclipse") && char.maxHealth > char.currentHealth && char.maxHealth > 1) {
                runAction_effect(char, "t_max_health_decrease", {name: "Curse", quip: "?LUNAR[The moon shines brightly.]", imgOverride: "shield", colourOverride: "#9c9c9c"}, {}, -1)
            }

            // Stats
            char.stats.damageTaken += (beforeHealth - Math.max(0, char.currentHealth))
            if(culprit && char !== culprit) {
                char.stats.directDamageTaken += (beforeHealth - Math.max(0, char.currentHealth))
                culprit.stats.directDamageDealt += (beforeHealth - Math.max(0, char.currentHealth))
            }
        }
        return [...chars]
    })

    if(target.currentHealth <= 0 && isCharsCurrentTurn(target)) putListAtFrontOfQueue(actionQueue, [() => runAction_killPlayer(culprit, target, src + "\n(Received ?DMG[" + finalVal + " Damage])")])

    // If soulbond is active, prio-queue the damage for other players so that it runs before the current turn player is killed (preventing further actions)
    if(soulbondCharList.length > 1 && !soulbondCollateral && !computeEffectiveBoolean_damageBlock(target)) putListAtFrontOfQueue(actionQueue, [
        () => runAction_loopGen_charList(chList_notThisTurn(true, chList_notChar(target, true, soulbondCharList)), 1),
        // LOOP v
            () => runAction_damage(target, accessCurrentLoopChar(), Math.ceil(val / soulbondCharList.length), "$name's soul was ?DEEPRED[shattered] by $culprit.", dmgSound, nonLethal, false, true),
        () => runAction_ifElse_condition(!isCharsCurrentTurn(target), 1, 0), // If 'target' is not the current turn char, then current turn char has not been damaged yet
        // TRUE v
            () => runAction_damage(target, accessCurrentTurnChar(), Math.ceil(val / soulbondCharList.length), "$name's soul was ?DEEPRED[shattered] by $culprit.", dmgSound, nonLethal, false, true),
        // The system above ensures that the current turn char is damaged last, even when a different character is the one starting the soulbond chain
        // This prevents the turnChar from dying before the soulbond source can be killed
    ])

    // Code is repeated twice to ensure correct ordering of actions regarding soulbond handling. Remember that putListAtFrontOfQueue ordering is reversed, so this one below will run first
    if(target.currentHealth <= 0 && !isCharsCurrentTurn(target)) putListAtFrontOfQueue(actionQueue, [() => runAction_killPlayer(culprit, target, src + "\n(Received ?DMG[" + finalVal + " Damage])")])
}

// Removes all dice on 0 durability.
export async function runAction_deleteCharacterDiceOnZero(
    target: GameCharacter,
) {
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            char.dice = char.dice.filter(d => d.turnsLeft != 0)
        }
        return [...chars]
    })
}

// Removes a tile from the map. It will still exist if needed, but will not be rendered or able to be chosen randomly.
export async function runAction_deleteTile(
    tile: Tile,
) {
    // This action needs to be used carefully, as it should only delete tiles that won't softlock the game.
    // The glass bridge, for example, keeps a single path even when all possible tiles are deleted

    // Sever connections to other tiles
    tile.nextTiles.forEach(nextTile => nextTile.prevTiles = nextTile.prevTiles.filter(t => t !== tile))
    tile.nextTiles = []
    tile.prevTiles.forEach(nextTile => nextTile.nextTiles = nextTile.nextTiles.filter(t => t !== tile))
    tile.prevTiles = []
    // TBC: If you want to make this feature usable with an item, make a way of linking prevTiles and nextTiles upon deletion

    // Erase all traps on the tile through safe deletion (handles items on floor etc.)
    tile.traps.forEach(tr => runAction_trapDurabilityDecrement(tr, true))

    // Kill all OTHER players on the tile.
    // In the case that a tile is deleted by the currentTurnChar and they are standing on it, they will need to be killed after
    // This is to prevent this action from cancelling further actions
    accessFullCharList().forEach(c => {
        if(c.onTile === tile && !isCharsCurrentTurn(c)) {
            putListAtFrontOfQueue(actionQueue, [() => runAction_killPlayer(accessCurrentTurnChar(), c, "$name was standing on a Tile as it got ?DEEPRED[erased from existence].")])
        }
    })

    // Finally, remove from map list
    const dimensionIndex = getTileDimension(tile)
    dimensionalMapSectionList.update(dimension =>
        dimension.map((d, i) => {
            if (i !== dimensionIndex) return d
            return d.map(section => {
                if (!section.tileList.includes(tile)) return section
                return {
                    ...section,
                    tileList: section.tileList.filter(t => t !== tile),
                }
            })
        })
    )

    // Mark the tileID as destroyed for the save system
    if(!get(destroyedTileIds).includes(tile.tileId)) destroyedTileIds.update(l => [...l, tile.tileId])
}

// A random event specific to respawning
export async function runAction_diagnosis(
    category: "RNG" | "good" | "bad" | "extreme",
    setRef?: DiagnosisRef,
) {
    const chosenCategory = setRef ? ALL_DIAGNOSES[setRef].category : (category != "RNG" ? category : ( // Note that this is after the 25% chance of hitting a diagnosis when respawning.
        hitChance(0.24) ? "extreme" :
        (hitChance(0.6) ? "bad" : "good"))
    )
    const chosenDiagnosis = ALL_DIAGNOSES[setRef ? setRef : randomSingleElementFromBalancedList(Object.entries(ALL_DIAGNOSES).filter(([ref, d]) => d.category === chosenCategory).map(([ref]) => ref)) as DiagnosisRef]
    const messageTitle = 
        chosenCategory == "extreme" ? "?DEVIL[EXTREME CONDITION DIAGNOSIS:]\n" :
        (chosenCategory == "bad" ? "?HEALTH[Negative Condition Diagnosis:]\n" : "?HEAL[Positive Condition Diagnosis:]\n")

    putListAtFrontOfQueue(actionQueue, [...[
        () => runAction_sound("diagnosis", 0.7, randomNumberRange(0.9, 1.1)),
        () => runAction_alert("! + !", {cols: ['#e63434', '#a01e1e',], dir: 77}, true),
        () => runAction_message(messageTitle + chosenDiagnosis.msgText)
        ], ...chosenDiagnosis.actionsOnPull
    ])
}

// Close the dialogue box
export async function runAction_dialogueClose() {
    showingDialogue.set(false)
    await waitSeconds(0.5)
}

// Display a line of dialogue
export async function runAction_dialogueLine(
    text: string,
    char?: GameCharDisplay | "narration", // If not given at all, keep the same as the previous line
    instantClose: boolean = false,
) {
    if(char) {
        if(char === "narration") dialogueCharacterToDisplay.set(undefined)
        else dialogueCharacterToDisplay.set(char)
    }
    if(!get(showingDialogue)) {
        // Show dialogue box and apply a delay to let the animation play
        dialogueText.set("") // Empty box on entrance
        showingDialogue.set(true)
        await waitSeconds(0.5)
    }
    dialogueInstantClose.set(instantClose)
    dialogueText.set(text)

    // Wait for dialogue to be read and proceeded
    proceedFromDialogue.set(false)
    await waitForStoreValue(proceedFromDialogue, true)
}

// Wrapper function for multi-line dialogue by the same character
export async function runAction_dialogueMultipleLines(
    texts: string[],
    char?: GameCharDisplay | "narration", // If not given at all, keep the same as the previous line
) {
    putListAtFrontOfQueue(actionQueue, texts.map(t => () => runAction_dialogueLine(t, char)))
}

// Wrapper function to queue actions for dimension change. This is ONLY VISUALS, the actual logic is within runAction_teleport
export async function runAction_dimension(
    target: GameCharacter,
    newDimension: MapDimension,
) {
    const actionsToQueue = [] as GameAction[]
    if(isCharsCurrentTurn(target)) actionsToQueue.push(...[ // Queue the visual effects for swapping dimension (if its their current turn)
        () => runAction_overlay("dimensionchange", "#2e0000", 1, 0, 500, 5000),
        () => runAction_sound("dimension", 1, 0.9),
        () => runAction_waitSeconds(0.1),
    ])

    // Check the new dimension, determining where to teleport and what effects to give
    if(newDimension === MapDimension.overworld) {
        // Check that overworldReturnTile is valid (e.g. could be broken glass)
        if(target.overworldReturnTile && getAllTilesInDimension(MapDimension.overworld).some(t => t === target.overworldReturnTile)) {
            actionsToQueue.push(...[ // Return to original tile
                () => runAction_teleport(target, 0, false, "teleport", target.overworldReturnTile),
                ...(isCharsCurrentTurn(target) ? [() => runAction_waitSeconds(2)] : []),
            ])
        } else {
            actionsToQueue.push(...[ // Return to spawn tile in failed cases
                () => runAction_teleport(target, 0, false, "teleport", target.spawnTile),
                ...(isCharsCurrentTurn(target) ? [
                    () => runAction_waitSeconds(2),
                    () => runAction_message("Something was off with the Tile you were on before, so you've been sent back to your ?SPAWN[Spawn Point].")
                ] : []),
            ])
        }
    } else {
        actionsToQueue.push(...[ // Spawn at start of dimension. Teleport action saves the tile accordingly
            () => runAction_teleport(target, 0, false, "teleport", accessFullDimensionalMapList()[newDimension][0].tileList[0]),
            ...(isCharsCurrentTurn(target) ? [() => runAction_waitSeconds(2)] : []),
        ])
    }

    putListAtFrontOfQueue(actionQueue, actionsToQueue)
}

// Send a discord message to a player
export async function runAction_discordMessagePlayer(
    target: GameCharacter,
    content: string,
    wait: boolean = false,
    fileUrl?: string,
) {
    if(!target.playerDiscordUID) return // In case this action is called on a Bot
    if(wait) await sendUserMessage(target.playerDiscordUID, content, fileUrl ? [{name: "image.png", filePath: fileUrl}] : undefined)
    else sendUserMessage(target.playerDiscordUID, content, fileUrl ? [{name: "image.png", filePath: fileUrl}] : undefined)
}

// Send a discord message to gamer chat
export async function runAction_discordMessageServer(
    content: string,
    wait: boolean = false,
    fileUrl?: string,
) {
    if(wait) await sendChannelMessage("gamer-chat", content, fileUrl ? [{name: "image.png", filePath: fileUrl}] : undefined)
    else sendChannelMessage("gamer-chat", content, fileUrl ? [{name: "image.png", filePath: fileUrl}] : undefined)
}

// Give a dice to a character or take it from them. Takes a completed dice as input
export async function runAction_editCharDice(
    target: GameCharacter,
    diceObj: Dice,
    remove: boolean = false, // adds it by default
    preventValueChanges: boolean = false, // for cases where dices need to be precisely copied
    silent: boolean = false,
) {
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            if(remove && !diceObj.modifiers.some(m => m === "eternal")) {
                char.dice = char.dice.filter(d => d != diceObj)
            } else {
                // Check dice limit
                if(char.dice.length >= computeEffectiveValue_diceEquippedLimit(MAX_DICE_EQUIPPED, char) && !diceObj.modifiers.includes("negative")) {
                    if(isCharsCurrentTurn(char)) putListAtFrontOfQueue(actionQueue, [
                        () => runAction_message("You were ?ORANGE[unable to equip this Dice] due to having too many already equipped.", undefined, generateDiceItemFrame(diceObj))
                    ])
                    return [...chars] // Early return to not equip the dice
                }

                char.dice.push(diceObj)

                // Prio-queue on-equip effects BEFORE the messages below so that the message appears first
                diceObj.modifiers.forEach(m => {
                    if(DICE_MODIFIERS[m].actionsOnEquip.length > 0) putListAtFrontOfQueue(actionQueue, DICE_MODIFIERS[m].actionsOnEquip)
                })

                // Notify equipping of dice
                if(!silent) {
                    if(isCharsCurrentTurn(char)) {
                        putListAtFrontOfQueue(actionQueue, [
                            () => runAction_message("You've equipped " + (startsWithVowel(getFullDiceName(diceObj)) ? "an " : "a ") + getFullDiceName(diceObj) + ".", undefined, generateDiceItemFrame(diceObj))
                        ])
                    } else {
                        queueCharNotifications(char, [{
                            text: "You have gained " + (startsWithVowel(getFullDiceName(diceObj)) ? "an " : "a ") + getFullDiceName(diceObj) + ".", 
                            persistThroughDeath: true,
                            itemDisplay: generateDiceItemFrame(diceObj)
                        }])
                    }
                }

                if(!preventValueChanges) { // Special cases where dice values update upon being equipped:
                    // Magic 8 Ball - update values range to apply variance of new owner
                    if(diceObj.type.ref === "magic8ball") runAction_editDiceValues(diceObj, Array.from({length: (target.varianceFactor * 2) + 8}, (_, i) => (1 - target.varianceFactor) + i))

                    // MS Paint D6 - selection of values from greater set
                    if(diceObj.type.ref === "d6_paint") runAction_editDiceValues(diceObj, randomMultipleElementsFromBalancedList([-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7,8,9,10], 6))

                    // Fragmented Material Modifier - remove values
                    if(diceObj.modifiers.some(m => m === "fragmented")) runAction_editDiceValues(diceObj, randomMultipleElementsFromBalancedList(diceObj.values, Math.round(diceObj.values.length * randomNumberRange(0.55, 0.65))))
                
                    const effectList = getCharAllEffects(char)
                    effectList.forEach(effect => {
                        if(effect.type.ref === "reborn") diceObj.turnsLeft += 5
                        if(effect.type.ref === "t_bonus_dice_durability") diceObj.turnsLeft += effect.type.regs.numRegs?.increase ?? 0
                    })
                }

                // Stats
                char.stats.diceUsed += 1
            }
        }
        return [...chars]
    })
}

// Give an item to a character or take it from them. Takes a completed item as input.
export async function runAction_editCharItems(
    target: GameCharacter,
    itemObj: Item | undefined,
    remove: boolean = false, // adds it by default
    silent: boolean = false, // no message if true
    ignoreLimit: boolean = false, // use with caution
) {
    if(!itemObj) {console.error("runAction_editCharItems was fed an undefined item. Returning early."); return}

    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            if(remove) {
                char.items = char.items.filter(i => i !== itemObj)
                itemObj.owner = undefined
                // Clear Passive Effect if required
                if(itemObj.type.passiveEffectRef) runAction_cleanseEffect(target, itemObj.type.passiveEffectRef, true)
            } else {
                if(char.items.length >= computeEffectiveValue_itemHeldLimit(MAX_ITEMS_HELD, char) && !ignoreLimit) {
                    if(isCharsCurrentTurn(char)) putListAtFrontOfQueue(actionQueue, [
                        () => runAction_message("You were ?ORANGE[unable to pickup this Item] due to your Inventory being full.", undefined, itemObj)
                    ])
                    return [...chars] // Early return to not gain the item
                }

                char.items.push(itemObj)
                itemObj.owner = char
                if(!silent) {
                    if(isCharsCurrentTurn(char)) {
                        putListAtFrontOfQueue(actionQueue, [
                            () => runAction_message(
                                "You've obtained " + (startsWithVowel(itemObj.type.info.name) ? "an " : "a ") + itemObj.type.info.name + ".", 
                                undefined, 
                                itemObj
                            ),
                        ])
                    } else {
                        queueCharNotifications(char, [{
                            text: "You have gained " + (startsWithVowel(itemObj.type.info.name) ? "an " : "a ") + itemObj.type.info.name + ".", 
                            persistThroughDeath: true, 
                            itemDisplay: itemObj
                        }])
                    }
                }

                // Add Passive Effect if required
                if(itemObj.type.passiveEffectRef) runAction_effect(target, itemObj.type.passiveEffectRef, {}, {}, -1)
            }
        }
        return [...chars]
    })
}

// Edit dice modifiers
export async function runAction_editDiceModifiers(
    diceObj: Dice,
    newMods: DiceModifierRef[],
    overrideList: boolean = false, //true means it sets rather than adds
) {
    diceObj.modifiers = overrideList ? newMods : [...diceObj.modifiers, ...newMods]
    console.log("A " + getFullDiceName(diceObj) + " has had its modifiers updated to (" + diceObj.modifiers.join(", ") + ").")

    // Code below triggers reactivity assuming the dice belongs to the current character
    const currentChar = accessCurrentTurnChar()
    if (currentChar.dice.includes(diceObj)) {
        characterList.update(chars => [...chars])
    }
}

// Edit dice turns
export async function runAction_editDiceTurns(
    diceObj: Dice,
    value: number,
    add: boolean = false, //false means it sets rather than adds
) {
    diceObj.turnsLeft = add ? diceObj.turnsLeft + value : value
    console.log("A " + getFullDiceName(diceObj) + " has had its turnsLeft updated to (" + diceObj.turnsLeft + ").")

    // Code below triggers reactivity assuming the dice belongs to the current character
    const currentChar = accessCurrentTurnChar()
    if (currentChar.dice.includes(diceObj)) {
        characterList.update(chars => [...chars])
    }
}

// Edit dice values
export async function runAction_editDiceValues(
    diceObj: Dice,
    newValuesList: number[]
) {
    diceObj.values = newValuesList
    if(newValuesList.length == 0) diceObj.values = [1]
    console.log("A " + getFullDiceName(diceObj) + " has had its values updated to (" + diceObj.values.join(", ") + ").")
}

// Gives a character an effect
export async function runAction_effect(
    target: "global" | GameCharacter,
    effectType: StatusEffectRef,
    typeOverrides: StatusEffectTypeOverrides = {},
    regOverrides: RegisterValues = {},
    duration: number = 1,
    extraTurnIfAlreadyMoved: boolean = true, // Effect gains an extra turn of usage if the character gets it during/after turn movement phase
    silent: boolean = false,
) {
    const baseRegs = STATUS_EFFECT_TYPES[effectType].regs as RegisterValues | undefined
    const effect: StatusEffect = {
        type: {
            ...STATUS_EFFECT_TYPES[effectType],
            ...typeOverrides,
            info: {
                ...STATUS_EFFECT_TYPES[effectType].info,
                ...(typeOverrides.name && { name: typeOverrides.name }),
                ...(typeOverrides.description && { description: typeOverrides.description }),
                ...(typeOverrides.quip && { quip: typeOverrides.quip }),
            },
            regs: { // Overrides per-attribute so that default values can be maintained
                boolRegs: { ...baseRegs?.boolRegs, ...regOverrides.boolRegs },
                numRegs: { ...baseRegs?.numRegs, ...regOverrides.numRegs },
                strRegs: { ...baseRegs?.strRegs, ...regOverrides.strRegs },
            }
        },
        turnsLeft: duration == -1 
            ? -1 
            : (duration + (
                (extraTurnIfAlreadyMoved && !get(characterInItemPhase) && (target === "global" ||isCharsCurrentTurn(target))) ? 1 : 0)
            ),
    }

    if(effect.type.unique) {
        if(effect.type.uniqueStacking) {
            // If uniqueStacking is true, check for the presence of the effect and add to its duration instead
            const existingEffect = findEffectByRef(target, effectType)
            if(existingEffect) {
                existingEffect.turnsLeft += duration
                if(!silent && !effect.type.hidden && (target === "global" || isCharsCurrentTurn(target))) putListAtFrontOfQueue(actionQueue, [
                    () => runAction_message(effect.type.info.name + " is a unique Effect which cannot be stacked. It's duration has been extended instead.")
                ])
                return // No further action needed in this case
            }
        } else {
            // Cleanse the effect and add it as normal
            runAction_cleanseEffect(target, effect.type.ref) // Silent cleanse any previous instance of this effect if it is unique
        }
    }
        
    if(target === "global") {
        globalStatusEffects.update(effects => {
            effects.push(effect)
            return [...effects]
        })
        // Initial actions run instantly for whoever's turn it is when the effect is gained, likely being the one who caused the effect
        putListAtFrontOfQueue(actionQueue, effect.type.actionsOnEffectGain ?? []) 
        putListAtFrontOfQueue(actionQueue, [() => runDynamicAction_loadReg_effectInfo(effect)]) 
    } else { 
        characterList.update(chars => {
            const char = chars.find(c => c.charId === target.charId)
            if (char && (isCharAlive(char) || effect.type.persistThroughDeath)) {
                char.statusEffects.push(effect)
                if (!isCharsCurrentTurn(char) && !(effect.type.hidden || silent)) {
                    queueCharNotifications(char, [{
                        text: "You've received the " + effect.type.info.name + " Status Effect.", 
                        persistThroughDeath: effect.type.persistThroughDeath ?? false
                    }])
                }
                putListAtFrontOfQueue(actionQueue, effect.type.actionsOnEffectGain ?? [])
                putListAtFrontOfQueue(actionQueue, [() => runDynamicAction_loadReg_effectInfo(effect, char)]) 
            }
            return [...chars]
        })
    }
}

// For use when applying a random status effect from the weighted pool
export async function runAction_effectFromWeightedPoolItem_ACYCLIC(
    target: "global" | GameCharacter,
    details: {ref: string, typeOv: StatusEffectTypeOverrides, regOv: RegisterValues},
    duration: number = 1,
    extraTurnIfAlreadyMoved: boolean = true, // Effect gains an extra turn of usage if the character gets it during/after turn movement phase
    silent: boolean = false,
) {
    await runAction_effect (target, details.ref as StatusEffectRef, details.typeOv, details.regOv, duration, extraTurnIfAlreadyMoved, silent)
}

// Acyclic wrapper for use in status-effects.ts
export async function runAction_effect_ACYCLIC(
    target: "global" | GameCharacter,
    effectType: string, // Difference - No StatusEffectRef
    typeOverrides: StatusEffectTypeOverrides = {},
    regOverrides: RegisterValues = {},
    duration: number = 1,
    extraTurnIfAlreadyMoved: boolean = true, // Effect gains an extra turn of usage if the character gets it during/after turn movement phase
) {
    await runAction_effect(target, effectType as StatusEffectRef, typeOverrides, regOverrides, duration, extraTurnIfAlreadyMoved)
}

// Sends an update to a specific existing effect to change register values. Only recommended to be used for unique effects with dynamic values.
export async function runAction_effectUpdateRegValue(
    effect: StatusEffect | undefined, // Handles edgecases where the action is fed an effect that doesn't exist
    newRegs: RegisterValues,
) {
    if(!effect) {
        console.error("runAction_effectUpdateRegValue attempted to update the register of a non-existent effect with regValues: " + JSON.stringify(newRegs))
        return
    }
    effect.type.regs = {
        ...effect.type.regs,
        ...(newRegs.boolRegs && { boolRegs: { ...effect.type.regs?.boolRegs, ...newRegs.boolRegs } }),
        ...(newRegs.numRegs && { numRegs: { ...effect.type.regs?.numRegs, ...newRegs.numRegs } }),
        ...(newRegs.strRegs && { strRegs: { ...effect.type.regs?.strRegs, ...newRegs.strRegs } }),
    }
}

// Ends the current turn early
export async function runAction_endTurn() {
    endTurnEarly.set(true)
}

// A random event on turn start
export async function runAction_event(
    setRef?: EventRef, // Note that this bypasses pull conditions of any kind
) {
    let optionsWithoutPrecond = (Object.keys(ALL_EVENTS) as EventRef[])
        .filter(e => !get(turnStartEventHistory).includes(e) || ALL_EVENTS[e].repeatable) // Remove used one-uses
        .filter(e => getCurrentTurnCharObj().player || ALL_EVENTS[e].allowBots) // Remove non-bot events when current turn is bot
        .filter(e => ALL_EVENTS[e].mapSection == "global" || ALL_EVENTS[e].mapSection == getCurrentTurnCharObj().onTile.mapSection)

    // Roll until pullcond is fulfilled
    let chosenEvent: EventRef | undefined = setRef
    while (chosenEvent === undefined && optionsWithoutPrecond.length > 0) {
        const rolled = randomSingleElementFromWeightedList(
            optionsWithoutPrecond.map((e): WeightedItem<EventRef> => ({
                item: e, 
                w: 100 * ALL_EVENTS[e].weightModifier * (ALL_EVENTS[e].mapSection == "global" ? 1 : NON_GLOBAL_EVENT_WEIGHT_MODIFIER)
                // IMPORTANT: Non-global events are weighted to be more common due to being limited by location
            }))
        )

        if (await ALL_EVENTS[rolled].pullCondition()) {
            chosenEvent = rolled
        } else {
            optionsWithoutPrecond = optionsWithoutPrecond.filter(e => e !== rolled)
        }
    }

    if(!chosenEvent) {
        console.error("ERROR: runAction_event was unable to find an event to run.")
        return
    }

    putListAtFrontOfQueue(actionQueue, [
        () => runAction_sound("event", 0.6, 1),
        () => runAction_alert("!", {cols: ['#ffffff'], dir: 0}, false),
        ...ALL_EVENTS[chosenEvent].actionsOnPull
    ])

    // Store in history if not repeatable
    if(!ALL_EVENTS[chosenEvent].repeatable) turnStartEventHistory.update(h => [...h, chosenEvent])
}

// Print a message to the killfeed
export async function runAction_feed(
    msg: string,
) {
    feedMessages.update(l => [...l, {msg, turn: get(turnNum)}])
    if(get(feedMessages).length > 20) feedMessages.update(a => a.slice(1))
}

// Heal a character
export async function runAction_heal(
    target: GameCharacter,
    val: number = 1,
    allowOverheal: boolean = false,
) {
    if (val <= 0) return
    if (!allowOverheal && target.currentHealth > target.maxHealth) return // No healing will be done

    characterList.update(chars => {
        const finalVal = computeEffectiveValue_heal(val, target)
        const char = chars.find(c => c.charId === target.charId)
        if (char && isCharAlive(char)) {
            const beforeHealth = char.currentHealth
            char.currentHealth += finalVal
            if (!allowOverheal && char.currentHealth > char.maxHealth) char.currentHealth = char.maxHealth
            console.log(char.display.displayName + " has been healed " + finalVal + "HP, bringing them to " + char.currentHealth + "HP.")
            if (isCharsCurrentTurn(char)) {
                putListAtFrontOfQueue(actionQueue, [() => runAction_overlay("healed", "#2bff00", 0.7, 0, 0, 500)])
            } else {
                queueCharNotifications(char, [{
                    text: "You healed ?HEAL[" + finalVal + " HP].",
                    persistThroughDeath: false,
                }])
            }

            // Stats
            char.stats.healed += Math.max(0, char.currentHealth - beforeHealth)
        }
        return [...chars]
    })
}

// Set a character's health to a specific value without it counting as healing or damage
export async function runAction_healthSet(
    target: GameCharacter,
    val: number = 1,
    silent: boolean = false,
    allowOverheal: boolean = false,
) {
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char && isCharAlive(char)) {
            char.currentHealth = val
            console.log(char.display.displayName + " had their Health updated to " + char.currentHealth + "HP.")
            if (char.currentHealth < 0) char.currentHealth = 1 // Prevent deaths being caused by this action
            if (!allowOverheal && char.currentHealth > char.maxHealth) char.currentHealth = char.maxHealth

            if (!isCharsCurrentTurn(char) && !silent) {
                queueCharNotifications(char, [{
                    text: "Your ?HEALTH[Health] was set to " + val + ".",
                    persistThroughDeath: false,
                }])
            }
        }
        return [...chars]
    })
}

// If-Else that runs based on a fixed chance. Must remain consistent with what the text its associated with it says will happen if true.
export async function runAction_ifElse_chance(
    target: GameCharacter, // Used for effectiveChance calc
    chance: number = 0.5,
    trueBlockLength: number = 1, // Amount of actions to remove when condition is false
    falseBlockLength: number = 0, // Amount of actions to remove when condition is true, starting after trueBlockLength actions
) {
    const finalChance = computeEffectiveValue_chance(chance, target)
    const cond = hitChance(finalChance)
    ifElseActionBlockRemoval(cond, trueBlockLength, falseBlockLength)
}

// If-Else that runs based on whether the target char has a specific effect
export async function runAction_ifElse_charHasEffect(
    target: GameCharacter,
    search: string,
    searchByName: boolean = false,
    trueBlockLength: number = 1, // Amount of actions to remove when condition is false
    falseBlockLength: number = 0, // Amount of actions to remove when condition is true, starting after trueBlockLength actions
) {
    const cond = target.statusEffects.some(e => e.type.ref === search || (searchByName && e.type.info.name === search))
    ifElseActionBlockRemoval(cond, trueBlockLength, falseBlockLength)
}

// If-Else that uses an external condition result through a boolean input
export async function runAction_ifElse_condition(
    cond: boolean,
    trueBlockLength: number = 1, // Amount of actions to remove when condition is false
    falseBlockLength: number = 0, // Amount of actions to remove when condition is true, starting after trueBlockLength actions
) {
    ifElseActionBlockRemoval(cond, trueBlockLength, falseBlockLength)
}

// If-Else that runs based on whether it is the target char's turn
export async function runAction_ifElse_currentTurnCharIs(
    target: GameCharacter | undefined, // Default false when undefined
    trueBlockLength: number = 1, // Amount of actions to remove when condition is false
    falseBlockLength: number = 0, // Amount of actions to remove when condition is true, starting after trueBlockLength actions
) {
    const cond = target == getCurrentTurnCharObj()
    ifElseActionBlockRemoval(cond, trueBlockLength, falseBlockLength)
}

// If-Else that returns true if the action is computed after a char has started moving on their turn. Used 
export async function runAction_ifElse_hasMoved(
    trueBlockLength: number = 1, // Amount of actions to remove when condition is false
    falseBlockLength: number = 0, // Amount of actions to remove when condition is true, starting after trueBlockLength actions
) {
    const cond = !get(characterInItemPhase)
    ifElseActionBlockRemoval(cond, trueBlockLength, falseBlockLength)
}

// Insert a character into the next turn. Does not override, instead being appended to start of queue.
export async function runAction_insertCharacterToNextTurn(
    target: GameCharacter,
) {
    putListAtFrontOfQueue(turnQueue, [target.charId]) // This surprisingly works
}

// Corrupt an item
export async function runAction_itemCorrupt(
    item: Item,
) {
    if (!isItemCorruptable(item.type.ref as ItemTypeRef)) return
    const corruptedNumRegs: Record<string, number> = {}
    for (const [key, range] of Object.entries(item.type.numRegRngs)) {
        if (key === 'startDurability') continue
        corruptedNumRegs[key] = generateCorruptedNumReg(range)
    }
    item.type.regs.numRegs = {
        ...item.type.regs.numRegs,
        ...corruptedNumRegs,
    }
    if(!item.type.info.name.includes("CORRUPTED")) item.type.info.name += " ?CORRUPT[(CORRUPTED)]"
}

// Remove an item from inventory and turn it into a 'trap' for another player to pick up
export async function runAction_itemDrop(
    item: Item,
    placeTrap: boolean = true, // If false, just deletes the item instead
) {
    if(item.type.regs.boolRegs?.cannotDrop) return
    const burnItem = item.owner && [MapDimension.super_hell, MapDimension.hell].includes(getTileDimension(item.owner.onTile))
    putListAtFrontOfQueue(actionQueue, [
        ...(item.owner && placeTrap && !burnItem ? [() => runAction_trap("h_dropped_item", (item.owner ?? accessCurrentTurnChar()).onTile, item.owner, {}, 1, item)] : []),
        ...(burnItem ? [
            () => runAction_sound("plague", 0.2, 0.6),
            () => runAction_message("The Item disintegrated to ash the moment it hit the floor."),
        ] : []),
        ...(item.owner ? [() => runAction_editCharItems(item.owner ?? getCharFromId(1), item, true)] : []),
        //getCharFromId(1) is there solely to prevent TS from complaining. It is not detecting the item.owner check on the left.
    ])

    // Note: If you are looking for the storing of the dropped item trap within the store, that is handled in runAction_trap()
}

// Manual modification of an items register values for Items that have changing values
export async function runAction_itemEditRegs(
    item: Item,
    newRegs: RegisterValues,
) {
    const current = item.type.regs as RegisterValues | undefined
    item.type.regs = {
        boolRegs: { ...current?.boolRegs, ...newRegs.boolRegs },
        numRegs: { ...current?.numRegs, ...newRegs.numRegs },
        strRegs: { ...current?.strRegs, ...newRegs.strRegs },
    }
}

// Corrupt an item
export async function runAction_itemScaleNumbers(
    item: Item,
    modifier: number,
) {
    // NOTE: Although this would be cool, it is important to either limit some item values (mainly the item selection ones) 
    // or make them compatible with higher values (risky). For now, this is just here in case you find use for it
    if (!item.type.regs.numRegs) return
    item.type.regs.numRegs = Object.fromEntries(
        Object.entries(item.type.regs.numRegs).map(([key, val]) => [key, val * modifier])
    )
}

// Queue actions for using an item
export async function runAction_itemUse(
    item: Item | undefined,
    decDurability: boolean = true,
) {
    if(!item) {console.error("runAction_itemUse attempted to use a non-existent item. Returning early"); return;}
    if(!item.owner) {console.error("runAction_itemUse was used for an Item with no owner. Returning early"); return;}
    console.log(item.owner.display.displayName + " is using Item " + item.type.ref)
    if(decDurability) item.durability--
    const itemOwner = item.owner // Stops (GameCharacter | undefined) complaints

    // Status Effects (On Item Use) (prio-queued for after item use actions sinces its put at front before item stuff)
    getCharAllEffects(itemOwner).forEach(effect => {
        if(effect.type.actionsOnItemUse) putListAtFrontOfQueue(actionQueue, [() => runDynamicAction_loadReg_effectInfo(effect, itemOwner), ...effect.type.actionsOnItemUse])
    })

    // The Fool has its regs updated if present
    const theFoolHolder = accessFullCharList().filter(c => c.items.some(i => i.type.ref === "the_fool"))
    if(theFoolHolder.length === 1 && item.type.ref !== "the_fool") {
        runAction_itemEditRegs(
            theFoolHolder[0].items.filter(i => i.type.ref === "the_fool")[0], // Finds the fool item
            {strRegs: {
                itemRef: item.type.ref, 
                diceRef: item.type.ref === "dice_random" ? item.diceRef?.type.ref ?? "" : "", 
                itemDisplay: item.type.ref === "dice_random" ? item.diceRef?.type.info.name ?? "Dice" : item.type.info.name
            }}
        )
    }
        
    putListAtFrontOfQueue(actionQueue, [
        () => runDynamicAction_loadReg_itemInfo(item),
        () => runDynamicAction_loadReg_itemUserInfo(itemOwner),
        ...(item.durability <= 0 && item.owner ? [() => runAction_editCharItems(itemOwner, item, true)] : []) ,
        ...(item.type.actionsOnUse ?? []),
        () => runAction_waitSeconds(0.15), //Universal delay between item use
    ])

    // Stats
    itemOwner.stats.itemsUsed += 1
}

// Give a player a new job
export async function runAction_job(
    target: GameCharacter = accessCurrentTurnChar(),
    overrideRandomJob?: JobRef,
) {
    // Reactivity vvv
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            // Remove linked effect from previous Job if present
            if(char.job.linkedEffect) runAction_cleanseEffect(char, char.job.linkedEffect)
            
            // Roll a new job
            const allPresentJobs = accessFullCharList().map(c => c.job)
            const newJob = overrideRandomJob ?? randomSingleElementFromWeightedList((Object.entries(ALL_JOBS) as [JobRef, Job][])
                .filter(([, job]) => job.canRoll)
                .filter(([, job]) => !allPresentJobs.includes(job)) // Prevents a currently present job from rolling
                .map(([ref, job]) => ({
                    item: ref,
                    w: 10 * job.weightModifier
                })))

            // Apply new job and potentially new effect
            char.job = ALL_JOBS[newJob]
            char.jobNumReg = ALL_JOBS[newJob].startJobNumReg
            const descWithReg = char.job.info.description.replaceAll("$nreg_job", char.jobNumReg + "")
            if(isCharsCurrentTurn(char)) {
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_message("Your ?JOB[Job] has been updated to \"" + char.job.info.name + "\":\n\n" + descWithReg)
                ])
            } else {
                queueCharNotifications(char, [
                    {text: "Your ?JOB[Job] has been updated to \"" + char.job.info.name + "\":\n\n" + descWithReg, persistThroughDeath: true}
                ])
            }

            // Happens instantly either way
            putListAtFrontOfQueue(actionQueue, [
                ...(char.job.linkedEffect ? [() => runAction_effect(char, char.job.linkedEffect ?? "no_effect", {}, {}, -1, false)] : []),
            ])
        }
        return [...chars]
    })
}

// Acyclic wrapper
export async function runAction_job_ACYCLIC(
    target: GameCharacter = accessCurrentTurnChar(),
    overrideRandomJob?: string,
) {
    runAction_job(target, overrideRandomJob as JobRef)
}

// Kill player action, used for override damage blocking. Also centralises handling of player death by being called in runAction_damage when health drops below 0
export async function runAction_killPlayer(
    culprit: GameCharacter | undefined,
    target: GameCharacter,
    src: string = "$name died to something so niche it doesn't even have a coded description."
) {
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            const effectExpiryActions: GameAction[] = []
            // actionsOnEffectEnd: These effects run instantly no matter what, being used for stat changes mainly
            char.statusEffects.forEach(effect => {
                if (!effect.type.persistThroughDeath) {
                    effectExpiryActions.push(() => runDynamicAction_loadReg_effectInfo(effect, char))
                    effectExpiryActions.push(...(effect.type.actionsOnEffectEnd ?? []))
                }
            })
            char.statusEffects = cleanseAllLocalEffectsOnRespawn(char.statusEffects)

            char.deathMsg = getFormattedDeathMessage(src, char, culprit)
            char.currentHealth = 0
            console.log(char.display.displayName + " has been killed.")

            // Stat changes
            char.stats.deaths += 1
            if(culprit && char !== culprit) {
                char.stats.directDeaths += 1
                culprit.stats.directKills += 1
                if(char.player) culprit.stats.directPlayerKills += 1
            }

            if (isCharsCurrentTurn(char)) {
                movementsRemaining.set(0) // Set remaining movements to 0 if killed on the move
                emptyQueue(actionQueue) // Deletes all upcoming actions if the turn player is killed
                queue(actionQueue, [
                    ...effectExpiryActions,
                    () => runAction_sound('char_died', 1, randomNumberRange(0.8, 1.2)),
                    () => runAction_overlay("died", "#740000", 0.8, 0, 0, 3000),
                    () => runAction_feed(char.deathMsg.replace(/\s*\(Received \?DMG\[[^\]]*\]\).*$/, '')),
                    () => runAction_message("You have died.\n\n<i><b>" + char.deathMsg + "</b></i>\n\n" + 
                        (char.player ? "Your turn has been ended early. You will start the next turn at your ?SPAWN[Spawn Point]." : "This bot will ?DEEPRED[not respawn]."))
                ])
                queue(actionQueue, [
                    () => runAction_endTurn(),
                    () => runAction_removeBot(char) // Remove bot if char is a bot. Calls it anyway, as the method does nothing for non-bots
                ])
                char.diedOnLastTurn = true
            } else {
                putListAtFrontOfQueue(actionQueue, [
                    ...effectExpiryActions,
                    () => runAction_sound('char_died', 0.5, randomNumberRange(0.9, 1.1)),
                    () => runAction_feed(char.deathMsg.replace(/\s*\(Received \?DMG\[[^\]]*\]\).*$/, '')),
                ])
                if(char.player) { // Char is a player
                    queueCharNotifications(char, [{
                        text: "You died in between turns.\n\n<i><b>" + char.deathMsg + "</b></i>\n\nYou will start this turn at your ?SPAWN[Spawn Point].",
                        persistThroughDeath: true,
                        charDisplay: (culprit ?? char).display,
                        specialEventActions: "respawn", // This tells the gameloop to run respawn actions afterwards
                    }], true, true)

                } else { // Char is a bot
                    // If a bot dies outside of its turn, it is simply erased from existence
                    runAction_removeBot(char)
                }
            }
        }
        return [...chars]
    })
}

// Prio-Loads a supplied set of actions for niche use cases, mainly to be used to simulate While-loops
export async function runAction_loadActionsToRunInstantly(
    actions: GameAction[],
    queue: Writable<GameAction[]> = actionQueue,
) {
    putListAtFrontOfQueue(queue, actions)
}

// Loads a random character into the char register from a list of potential characters
export async function runAction_loadReg_charList(
    targets: GameCharacter[]
) {
    charListReg.set(targets)
}

// A very niche action used only by some dice types. Used to override the visual display of the number it rolled. For example, glass dice sets it to 0 if it shatters
export async function runAction_loadReg_diceRolledValue(
    num: number = 0,
    col: string = "",
) {
    diceRolledNumberOverride.set({num, col})
    diceRollValueReg.set(num)
}

// Loads a list of items
export async function runAction_loadReg_itemList(
    items: Item[]
) {
    itemListReg.set(items)
}

// Number register specific to player's current job
export async function runAction_loadReg_jobNumReg(
    value: number = 0,
    increment: boolean = true, // if false, override
    overrideTarget: GameCharacter = accessCurrentTurnChar(), // almost all cases would be on turn char but just incase
) {
    overrideTarget.jobNumReg = increment ? overrideTarget.jobNumReg + value : value
}

// Updates the movements remaining store value and instantly queues a movement for the current turn character
export async function runAction_loadReg_movementMultiplierUpdate(
    addValue: number = 1,
) {
    movementMultiplier.update(m => Math.round(100 * (m + addValue)) / 100)
}

// Updates the movements remaining store value and instantly queues a movement for the current turn character
export async function runAction_loadReg_movementsRemainingUpdate(
    addValue: number = 1,
    queueMovement: boolean = true,
    prioQueue: boolean = false,
) {
    const stationary = get(movementsRemaining) == 0
    movementsRemaining.update(m => m + addValue)
    if(get(movementsRemaining) == 0 || !queueMovement) return

    if(stationary) {
        if(prioQueue) { // Queue a movement to trigger all movements
            putListAtFrontOfQueue(actionQueue, [() => runAction_move()])
        } else {
            queue(actionQueue, [() => runAction_move()])
        }
    }
}

// Wrapper action for generateNewDice
export async function runAction_loadReg_newDice(
    type: DiceTypeRef,
    modifierList: "random" | DiceModifierRef[],
    durabilityOverride?: number,
) {
    diceReg.set(generateNewDice(type, modifierList, durabilityOverride))
}

// Wrapper action for generateNewItem.
export async function runAction_loadReg_newItem(
    ref: ItemTypeRef,
    regOverrides: RegisterValues = {},
    corrupt: boolean = false,
    diceOverride?: Dice,
) {
    itemReg.set(generateNewItem(ref, regOverrides, corrupt, diceOverride))
}

// ACYCLIC Wrapper action for generateNewItem to be used in items
export async function runAction_loadReg_newItem_ACYCLIC(
    ref: string,
    regOverrides: RegisterValues = {},
    corrupt: boolean = false,
    diceOverride?: Dice,
) {
    itemReg.set(generateNewItem(ref as ItemTypeRef, regOverrides, corrupt, diceOverride))
}

// Simple number register
export async function runAction_loadReg_numValueReg(
    value: number = 0,
) {
    numValueReg.set(value)
    console.log("NumValueReg has been updated to " + value)
}

// Loads a list of playing cards
export async function runAction_loadReg_playingCardList(
    cards: PlayingCard[]
) {
    playingCardListReg.set(cards)
}

// Loads a random character into the char register from a list of potential characters
export async function runAction_loadReg_randomChar(
    targets: GameCharacter[] = get(characterList)
) {
    charReg.set(randomSingleElementFromBalancedList(targets))
}

// Updates a store register with a new randomly selected value based on a Range with Variance
export async function runAction_loadReg_rollRangeRng(
    target: GameCharacter, // Uses their variance and effects
    baseMin: number = 0,
    baseMax: number = 1,
    hardMin: number | null = null,
    hardMax: number | null = null,
    registerId: number = 1, // If multiple values are needed in one set of actions, there are multiple registers available in the store
) {
    const finalValue = nrangeRngValue(target, baseMin, baseMax, hardMin, hardMax)
    console.log("RNG Value Register " + registerId + " has been updated using the variance of " + target.display.displayName + "(" + target.varianceFactor + "). New value: " + finalValue)

    // Choose register to store it in
    if(registerId == 2) rngRangeValueReg2.set(finalValue)
    else rngRangeValueReg1.set(finalValue)
}

// Loads a list of tiles
export async function runAction_loadReg_tileList(
    tiles: Tile[]
) {
    tileListReg.set(tiles)
}

// Takes a (filtered) character list and a number of actions to repeat, with the target character changing on each iteration
export async function runAction_loopGen_charList(
    chList: GameCharacter[],
    loopBlockLength: number = 1,
) {
    const singleIteration = dequeueMultiple(actionQueue, loopBlockLength)
    const allIterationActions: GameAction[] = []
    chList.forEach(ch => {
        allIterationActions.push(() => runDynamicAction_loadReg_charInfoForLoop(ch)) // Load specific info to be used in this iteration
        allIterationActions.push(...[...singleIteration]) // All actions to repeat
    })
    // Put list at front of queue to be run instantly
    putListAtFrontOfQueue(actionQueue, allIterationActions)
}

// Loops an action a specified number of times
export async function runAction_loopGen_number(
    loopTimes: number = 1,
    loopBlockLength: number = 1,
) {
    const singleIteration = dequeueMultiple(actionQueue, loopBlockLength)
    if(loopTimes < 1) return // Loop contents shouldn't run
    const allIterationActions = Array(loopTimes).fill(singleIteration).flat() // Repeat actions this many times

    // Put list at front of queue to be run instantly
    putListAtFrontOfQueue(actionQueue, allIterationActions)
}

// Takes a (filtered) playing card list and a number of actions to repeat, with the target playing card changing on each iteration
export async function runAction_loopGen_playingCardList(
    pcList: PlayingCard[],
    loopBlockLength: number = 1,
) {
    const singleIteration = dequeueMultiple(actionQueue, loopBlockLength)
    const allIterationActions: GameAction[] = []
    pcList.forEach(pc => {
        allIterationActions.push(() => runDynamicAction_loadReg_playingCardInfoForLoop(pc)) // Load specific info to be used in this iteration
        allIterationActions.push(...[...singleIteration]) // All actions to repeat
    })
    // Put list at front of queue to be run instantly
    putListAtFrontOfQueue(actionQueue, allIterationActions)
}

// Takes a (filtered) tile list and a number of actions to repeat, with the target tile changing on each iteration
export async function runAction_loopGen_tileList(
    tlList: Tile[],
    loopBlockLength: number = 1,
) {
    const singleIteration = dequeueMultiple(actionQueue, loopBlockLength)
    const allIterationActions: GameAction[] = []
    tlList.forEach(tl => {
        allIterationActions.push(() => runDynamicAction_loadReg_tileInfoForLoop(tl)) // Load specific info to be used in this iteration
        allIterationActions.push(...[...singleIteration]) // All actions to repeat
    })
    // Put list at front of queue to be run instantly
    putListAtFrontOfQueue(actionQueue, allIterationActions)
}

// Modify a character's max health
export async function runAction_maxHealth(
    target: GameCharacter,
    val: number = 1,
    silent: boolean = false, // Hides message
    override: boolean = false, // If false, adds value instead
) {
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            char.maxHealth = Math.max(override ? val : char.maxHealth + val, 1)
            if (!isCharsCurrentTurn(char) && !silent) {
                queueCharNotifications(char, [{
                    text: "Your ?HEALTH[Max Health] has been updated to " + char.maxHealth + ".", 
                    persistThroughDeath: false
                }])
            }
        }
        return [...chars]
    })
}

// Displays a message, waiting for it to be closed before continuing. $charname can be used to show the name of a shown character
export async function runAction_message(
    txt: string = "(Waiting for something to happen?)",
    showChar: GameCharacter | GameCharDisplay | undefined = undefined, // Only accepts GameCharacter because I can't be asked to fix 99+ errors
    showItem: Item | undefined = undefined,
) {
    const displayChar: GameCharDisplay | undefined = showChar && 'display' in showChar ? showChar.display : showChar

    // Put contents in store, rest is handled by MessagePopup.svelte
    if(get(runningMinigame)) return // Prevents messages from being run during minigames
    messageToDisplay.set(txt.replaceAll("$charname", displayChar ? displayChar.displayName : "Someone"))
    messageCharacterToDisplay.set(displayChar)
    messageItemToDisplay.set(showItem)
    showingMessage.set(true)
    await waitForStoreValue(showingMessage, false) // Waits until the message is dismissed before execution can resume
    minigameCurrentTurnChar.set(undefined)
}

// This action replaces the old actionsOnNextTurn system with set actions based on special refs stored in Notifications
export async function runAction_messageNotificationSpecialActions(
    target: GameCharacter,
    ref: string | undefined,
) {
    if(!ref) return
    switch(ref) {
        case "respawn":
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_transitionIn(0.25),
                () => runAction_respawn(),
                () => runAction_scrollToCharacter(target),
                () => runAction_transitionOut(0.25),
            ])
            return
        
        default: 
            console.error("runAction_messageNotificationSpecialActions fed unknown ref: " + ref)
            return
    }
}

// Start a Minigame and await its completion
export async function runAction_minigame(
    players: GameCharacter[],
    chooser: GameCharacter, // Character that decides which minigame to play
    category: MinigameTypes,
    roundsOverride: number | undefined = undefined,
    customWhitelist: MinigameRef[] = [], // Allows enforcing certain flags, such as gambling minigames for money
) {
    // Setup
    minigamePlayers.set(players)
    minigameGameChooser.set(chooser)
    minigameRoundCountOverride.set(roundsOverride)
    minigameChoices.set(
        customWhitelist.length == 0 
            ? Object.values(ALL_MINIGAMES).filter(m => m.category === category).map(m => m.ref as MinigameRef)
            : customWhitelist.filter(m => ALL_MINIGAMES[m].category === category)
    )

    playSoundEffect("game_start", 0.6, 0.8)
    runAction_music("minigame_menu", 10)
    runningMinigame.set(true)

    // NOTE: Minigames do not use actions. They use their own unique gameloops that track results and converts to actions after.
    await waitForStoreValue(runningMinigame, false)
    runAction_music("minigame_menu", 10, true)
}

// Modify a character's money
export async function runAction_money(
    target: GameCharacter = getCurrentTurnCharObj(),
    val: number = 1,
    mulitplicative: boolean = false,
) {
    if (val == 0) return

    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            const beforeMoney = char.money
            if(mulitplicative) char.money = char.money * val
            else char.money += computeEffectiveValue_money(val, char)
            
            // Ensure money is always two sig fig at most
            char.money = Math.round(char.money * 100) / 100

            // Stats
            if(char.money > beforeMoney) char.stats.moneyEarned += (char.money - beforeMoney)
            else char.stats.moneyLost += (beforeMoney - char.money)
        }
        return [...chars]
    })
}

// Wrapper action for income from jobs
export async function runAction_moneyIncome(
    // No target as it will always be currentTurnChar
    val: number,
) {
    const income = computeEffectiveValue_income(val, accessCurrentTurnChar())
    putListAtFrontOfQueue(actionQueue, [
        () => runAction_money(accessCurrentTurnChar(), income),
        () => runAction_sound("ding", 0.8, income > 0 ? 1 : 0.6),
        () => runAction_alert("💼 $" + income, income > 0 
            ? {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10}  // Positive income
            : {cols: ['#886407', '#c4b97b', '#9e7716'], dir: 10}, // Negative income
        false),
    ])
}

// Player movement in steps of 1. Can only be used on the currentTurnChar. For other char movements, use 'teleport'
export async function runAction_move(
    dist: number = get(movementsRemaining) < 0 ? -1 : 1,
    choiceMade: boolean = false,
    silent: boolean = false,
    triggerActions: boolean = true,
) {
    if(dist == 0) return
    if(get(movementsRemaining) == 0 && isCharsCurrentTurn(getCurrentTurnCharObj())) return // Prevent movement when count is suddenly set to 0 from an action
    
    const target = getCurrentTurnCharObj()
    let newTile = target.onTile
    characterMoveAnimation.set("walk")
    const distFinal = choiceMade ? dist : computeEffectiveValue_movementIndividual(dist, target) // For movement reversals. Result will only be 1, 0, or -1
    let playerAtDeadEnd = false

    if(((newTile.nextTiles.length > 1 && distFinal > 0) || (newTile.prevTiles.length > 1 && distFinal < 0))) {
        if(!choiceMade) {
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_choiceTile("?MOVE[Choose which path to take]", distFinal > 0 ? tlList_next(target.onTile) : tlList_prev(target.onTile)),
                () => runAction_move(distFinal, true)
            ])
            return // Return early to run the newly added actions
        } 
        else { // Alternate paths with choice made. Relies on the choice above with Top = 1 and Bottom = 2
            newTile = accessTileChoiceRegisterTile() ?? newTile
        }
    } else { // No alternate paths
        if(distFinal > 0) newTile = newTile.nextTiles[0] ?? newTile
        else newTile = newTile.prevTiles[0] ?? newTile
        // If these are still equal, the path is a dead end
        if (newTile === target.onTile) {
            playerAtDeadEnd = true
            movementsRemaining.set(0)
        }
    }

    let playerMoved = false
    let playerBlocked = false
    characterList.update(chars => {
        const char = chars.find(ch => ch.charId === target.charId)
        if (char && char.onTile != newTile) {
            // Check if the tile can't be moved to
            if(
                // This condition checks 2 things only:
                (getCharsOnTile(newTile).some(c => c.statusEffects.some(e => e.type.ref == "t_cant_overtake")) || // 1. There is a blockage
                (charHasEffect("global", "havoc_obesity_endemic") && getCharsOnTile(newTile).length > 0)) &&
                (!charHasEffect(char, "juggernaut") && !charHasEffect(char, "b_something")) // 2. They can be stopped
            ) {
                playerBlocked = true
                movementsRemaining.set(0) // Need to do now rather than in an action to prevent extra move actions being queued.
            } else {
                // Music Update
                if(char.onTile.mapSection != newTile.mapSection) {
                    addMusic(newTile.mapSection, 1)
                    removeMusic(char.onTile.mapSection)
                }

                // Movement
                playerMoved = true
                char.onTile = newTile

                // Stats
                char.stats.tilesTravelled += 1 // Positive either way (distance, not displacement)
            }
        }
        return [...chars] // Reactivity trigger
    })

    const effectMoveActions: GameAction[] = []
    const tileLandOrMoveActions = [] // Either stores tile landing actions, or the next movement
    
    // When playerBlocked is true, the passing actions have already been computed on the previous movement.
    // It only knows it's blocked after trying to move again, hence only then does it trigger the landing actions.
    if(!playerBlocked && !playerAtDeadEnd) {
        // After moving, queue any passing actions.
        if(triggerActions) getCharAllEffects(target).forEach(effect => {
            if(effect.type.actionsOnMovement) {
                effectMoveActions.push(() => runDynamicAction_loadReg_effectInfo(effect, target))
                effectMoveActions.push(...effect.type.actionsOnMovement)
            }
        })

        // Consume tile movement assuming the user either doesn't have Groundwork, or they hit the 75% chance when they do.
        if(!target.statusEffects.some(e => e.type.ref === "groundwork") || hitChance(computeEffectiveValue_chance(0.75, target))) {
            movementsRemaining.update(m => m - dist)
        } else {
            playSoundEffect("sparkle", 1.5, randomNumberRange(2.5, 3))
        }
    }

    if(get(movementsRemaining) == 0) {
        if(triggerActions) tileLandOrMoveActions.push(...getTileLandActions(target.onTile))
    } else {
        tileLandOrMoveActions.push(() => runAction_move(get(movementsRemaining) < 0 ? -1 : 1))
    }

    // The movement is the current turn character, and hence the actions are run immedietly
    putListAtFrontOfQueue(actionQueue, [
        ...(playerBlocked ? [() => runAction_message("This way seems to be blocked...")] : []),
        ...getTilePassingActions(target.onTile), 
        ...effectMoveActions, 
        ...tileLandOrMoveActions
    ])

    if(!silent && playerMoved && target.moveSound && target.moveSound !== "none") playSoundEffect(target.moveSound ?? "walk", 0.8, randomNumberRange(0.85, 1.15))
    if(!silent && playerMoved) await waitSeconds(target.moveSpeed / 500) // Animation speed + delay between movements (hence why 500 instead of 1000)
    runAction_showTile(target.onTile) // Show after animation
}

// Wrapper action to edit the music stack
export async function runAction_music(
    music: string,
    priority: number,
    remove: boolean = false,
) {
    if(remove) removeMusic(music)
    else addMusic(music, priority)
}

// No-operation (does nothing)
export async function runAction_nop() {console.log("Running NOP")}

// Create a new screen overlay for visual reactiveness
export async function runAction_overlay(
    ref: string, // Required
    colour: string = "#000000",
    restOpacity: number = 1,
    fadeInTime: number = 0,
    restTime: number = 1000,
    fadeOutTime: number = 0,
    persistUntilNextTurn: boolean = false // endless lifespan, deleted on turn transition
) {
    screenOverlays.update(overlays => [...overlays, {
        ref: ref + Date.now() + Math.round(Math.random() * 10000),
        creationTime: Date.now(),
        colour,
        restOpacity,
        fadeInTime,
        restTime,
        fadeOutTime,
        persistUntilNextTurn,
    }])
}

// Destroy all overlays under a single ref
export async function runAction_overlayRemoval(
    ref: string,
) {
    screenOverlays.update(overlays => overlays.filter(o => !o.ref.startsWith(ref)))
}

// Add a playing card to the Custom Deck
export async function runAction_playingCardAdd(
    newCard: PlayingCard
) {
    playingCardDeck.update(deck => [...deck, newCard])
}

// Modify or delete a playing card from the Custom Deck
export async function runAction_playingCardReplace(
    card: PlayingCard,
    newCard: "delete" | PlayingCard,
) {
    playingCardDeck.update(deck => {
        // Match by reference first, falling back to matching contents in case a copy was passed in
        let index = deck.indexOf(card)
        if (index === -1) index = deck.findIndex(c => playingCardsEqual(c, card))

        if (index === -1) {
            console.error("runAction_playCardReplace was run on a card that couldn't be located within the deck.", card)
            return deck
        }

        const updated = [...deck]
        if (newCard === "delete") updated.splice(index, 1) // Removed, nothing added in its place
        else {
            updated[index] = newCard // Replaced in the same position
        }
        return updated
    })
}

// Just for debug
export async function runAction_printToConsole(
    txt: string | number,
    error: boolean = false,
) {
    if(error) console.error(txt)
    else console.log(txt)
}

// Open a shop
export async function runAction_shop(
    config: ShopConfig
) {
    // If player is blind, do nothing as if they just walk past the shop
    if(!charHasEffect(accessCurrentTurnChar(), "blindness")) {
        shopRerolls.set(computeEffectiveValue_shopRerolls(1, accessCurrentTurnChar()))
        currentShopConfig.set(config)
        showingShop.set(true)
        await waitForStoreValue(showingShop, false)
        await waitSeconds(0.4)
    }
}

// Use a random item
export async function runAction_randomItemUse(
    owner: GameCharacter,
    corrupt: boolean = false,
    itemPool: WeightedItem<ItemTypeRef>[] = [],
    showAlert: boolean = true,
    overrideItem?: Item,
) {
    // Default to full non-unique item pool if not supplied
    let pool = itemPool.length > 0 
        ? itemPool
        : getStreamlinedFullItemPoolWithRarityWeightings(true).map(i => {return {item: i.item as ItemTypeRef, w: i.w} as WeightedItem<ItemTypeRef>})

    // Roll a random item until one which has a fulfilled precondition is picked
    let ref: ItemTypeRef
    do { 
        ref = randomSingleElementFromWeightedList(pool)
        pool = pool.filter(i => i.item !== ref) // Remove item in case it is invalid
    } while (!await ALL_ITEMS[ref].useCondition() && pool.length > 0)

    if(pool.length == 0) {
        console.error("runAction_randomItemUse could not find an Item to use, returning early.")
        return
    }

    const item = overrideItem ?? generateNewItem(ref, {}, corrupt)
    console.log("Generated random temp item: " + item.type.info.name)
    
    putListAtFrontOfQueue(actionQueue, [
        () => runDynamicAction_loadReg_itemInfo(item),
        () => runDynamicAction_loadReg_itemUserInfo(owner), // Pretend the caster of the random item is its owner
        () => runAction_sound("spark", 0.2, randomNumberRange(1.5, 2)),
        ...(showAlert ? [() => runAction_alert("Cast " + item.type.info.name + "!", {cols: ['#d14bd4', '#983a4a', '#fed87d', '#ed633c', '#ea3cb6'], dir: 44}, false, item)] : []),
        ...(item.type.actionsOnUse ?? []),
        () => runAction_waitSeconds(0.1),
    ])

    // Stats
    owner.stats.itemsUsed += 1
}

// Acyclic wrapper for use in items
export async function runAction_randomItemUse_ACYCLIC(
    owner: GameCharacter,
    corrupt: boolean = false,
    itemPool: WeightedItem<string>[] = [],
    showAlert: boolean = true,
    overrideItem?: Item,
) {
    runAction_randomItemUse(owner, corrupt, itemPool.map(i => {return {item: i.item as ItemTypeRef, w: i.w} as WeightedItem<ItemTypeRef>}), showAlert, overrideItem)
}

// Sets the current player's tile to their spawn point plus other stat changes
export async function runAction_respawn(
) {
    characterList.update(chars => {
        const char = chars.find(ch => ch.charId === getCurrentTurnCharObj().charId)
        if (char) {
            runAction_teleport(char, 0, false, "teleport", char.spawnTile, true)
            char.currentHealth = computeEffectiveValue_respawnHealth(char.maxHealth, char)

            // Heirloom Dice
            char.dice.forEach(d => {
                if(d.modifiers.some(m => m == "heirloom")) {
                    // Decrement turnsLeft and destroy dice if it hits 0
                    d.turnsLeft -= 1
                    if(d.turnsLeft == 0) queue(actionQueue, [
                        () => runAction_editCharDice(char, d, true),
                        () => runAction_message("Your " + getFullDiceName(d) + " was lost...", undefined, generateDiceItemFrame(d)),
                    ])
                }
            })
        }
        return [...chars] // Reactivity trigger
    })

    // Actions to run after respawning (when transition finishes)

    // Diagnosis
    if(hitChance(0.25) && isCharInDimension(accessCurrentTurnChar(), MapDimension.overworld)) queue(actionQueue, [() => runAction_diagnosis("RNG")])
}

// Remove a bot from the game. Processes the cleanup of removing a bot from the game and the turn loop
export async function runAction_removeBot(
    bot: GameCharacter,
) {
    if(bot.player) return // Shouldn't be used for non-bots
    bot.currentHealth = 0 // Should always be the case anyway

    // GameCharacter arrays cleaning
    bot.items.forEach(i => runAction_editCharItems(bot, i, true, true)) // Deletes all items in their inventory, incase they have any Uniques or Lunars
    bot.dice.forEach(d => runAction_editCharDice(bot, d, true)) // Deletes all dice
    bot.statusEffects.forEach(e => {runAction_cleanseEffect(bot, e.type.ref, true, true)}) // Cleanse effects
    bot.cardHistory = [] // Really don't think this does anything but just in case
    bot.notificationsForNextTurn = [] // Won't run either way

    // Removal of the bot from store lists
    turnQueue.update(l => l.filter(c => c !== bot.charId)) // Removes the bot from the turn queue, making sure to update it again if it becomes too shot
    updateTurnCycleQueue() // Just in case the bot was next turn and then that leaves less than 2 in the turn cycle

    // The bot is then removed from the characterList after the turn ends
}

// Scrolls the board to a player's position
export async function runAction_scrollToCharacter(
    target: GameCharacter = getCurrentTurnCharObj(),
) {
    // Assumes dimension is already selected accordingly
    mapScrollPosition.set(getTileGlobalXPos(target.onTile) - 500)
}

// Unveils a hidden tile
export async function runAction_showTile(
    tile: Tile
) {
    if(tile.hidden) {
        tile.hidden = false
        runAction_tileReactivityUpdate()
    }
}

// Shuffles all characters in a specified list. If the list is only 2 characters, it is guaranteed to swap them
export async function runAction_shuffleCharacters(
    targets: GameCharacter[],
    allCharsMustMove: boolean = false // If true, every character is guaranteed to move
) {
    const safeTargets = targets.filter(t => t !== undefined) // Failsafe - if an undefined gets in the program crashes
    if(safeTargets.length < 2) return
    const tiles = safeTargets.map(c => c.onTile)
    const newOrder = allCharsMustMove ? randomDerangementShuffleList(safeTargets) : randomShuffleList(safeTargets)
    characterMoveAnimation.set("teleport")

    characterList.update(chars => {
        newOrder.forEach((ch, i) => {
            const char = chars.find(c => c.charId === ch.charId)
            if (char) runAction_teleport(char, 0, false, "teleport", tiles[i])
        })
        return [...chars]
    })
}

// Plays a sound effect
export async function runAction_sound(
    sfx: string,
    vol: number = 1,
    rate: number = 1,
    waitForSound: boolean = false
) {
    // Wrapper function really, just for consistency
    if(waitForSound) {
        await playSoundEffectAndWait(sfx, vol, rate)
    } else {
        playSoundEffect(sfx, vol, rate)
    }
}

// A variant of move that involves instant movement with optional action triggers
export async function runAction_teleport(
    target: GameCharacter = getCurrentTurnCharObj(),
    dist: number = 1,
    triggerActions: boolean = false,
    animation: CharacterMoveAnims = "teleport",
    tile?: Tile, // Precise tile to TP to, overrides dist
    overrideEndBlocking: boolean = false,
) { 
    if(dist == 0 && !tile) return
    const oldTile = target.onTile
    let newTile = tile ?? target.onTile
    const changingDimension = getTileDimension(oldTile) !== getTileDimension(newTile) // if tile param is undefined, newTile == onTile
    characterMoveAnimation.set(animation)

    // In the case that a player is trying to be teleported out of the End, block it
    if(isCharInDimension(target, MapDimension.end) && !overrideEndBlocking) {
        if(isCharsCurrentTurn(target)) putListAtFrontOfQueue(actionQueue, [
            () => runAction_message("Something tried to " + (animation === "teleport" ? "teleport" : "move") + " you. As you are in ?END[The End], it was blocked.")
        ])
        return // Do not teleport
    }

    // Regular movement repeats calls of 1/-1 over and over (without frame update, simulating a teleportation rather than step movement).
    // If a split path is encountered, choose a random path.
    if(!tile) for(let i = 0; i < Math.abs(dist); i++) {
        if(dist > 0) newTile = newTile.nextTiles.length > 0 ? randomSingleElementFromBalancedList(newTile.nextTiles) : newTile
        else newTile = newTile.prevTiles.length > 0 ? randomSingleElementFromBalancedList(newTile.prevTiles) : newTile
    }

    characterList.update(chars => {
        const char = chars.find(ch => ch.charId === target.charId)
        if (char && char.onTile != newTile) {
            // Music Update
            if(char.onTile.mapSection != newTile.mapSection && isCharsCurrentTurn(char)) {
                addMusic(newTile.mapSection, 1)
                removeMusic(char.onTile.mapSection)
            }

            char.onTile = newTile
        }
        return [...chars] // Reactivity trigger
    })

    // After moving, queue any passing actions.
    if(isCharsCurrentTurn(target)) {
        putListAtFrontOfQueue(actionQueue, [
            () => runAction_scrollToCharacter(target),
            ...(triggerActions ? [...getTilePassingActions(newTile), ...getTileLandActions(newTile)] : []),
        ])
    }

    // Dimension change actions - only when a set tile is given since dimensions aren't linked
    if(changingDimension) { 
        if(getTileDimension(oldTile) === MapDimension.overworld) target.overworldReturnTile = oldTile // Save position for future reference

        switch (getTileDimension(newTile)) { // Dimension being entered
            case MapDimension.overworld:
                break // Nothing. Checks related to overworldReturnTile are handled in dimension action
            case MapDimension.hell:
                putListAtFrontOfQueue(actionQueue, [ // Gain dimension specific effect
                    ...(isCharsCurrentTurn(target) ? [() => runAction_overlay("hellcolour", "#e56c34", 0.3, 500, 0, 0, true)] : []),
                    () => runAction_effect(target, "dimension_effects_hell", {}, {}, -1),
                ])
                break
            case MapDimension.super_hell:
                putListAtFrontOfQueue(actionQueue, [ // Gain dimension specific effect
                    ...(isCharsCurrentTurn(target) ? [() => runAction_overlay("superhellcolour", "#4f0000", 0.2, 500, 0, 0, true)] : []),
                    () => runAction_effect(target, "dimension_effects_super_hell", {}, {}, -1),
                ])
                break
            case MapDimension.end:
                putListAtFrontOfQueue(actionQueue, [ // Gain dimension specific effect + spawn point
                    ...(isCharsCurrentTurn(target) ? [() => runAction_scrollToCharacter(target)] : []), // By default runs after message so this looks nicer
                    () => runAction_updateSpawn(accessFullDimensionalMapList()[MapDimension.end][0].tileList[0], target, true),
                    () => runAction_effect(target, "dimension_effects_end", {}, {}, -1),
                ])
                break
        }

        switch (getTileDimension(oldTile)) { // Dimension being left
            case MapDimension.overworld:
                // Do nothing, overworldReturnTile is already saved
                break
            case MapDimension.hell:
                putListAtFrontOfQueue(actionQueue, [ // Cleanse dimension specific effect
                    () => runAction_overlayRemoval("hellcolour"), // Only needed for currentTurnChar, but does nothing otherwise anyway
                    () => runAction_cleanseEffect(target, "dimension_effects_hell", true, true)
                ])
                break
            case MapDimension.super_hell:
                putListAtFrontOfQueue(actionQueue, [ // Cleanse dimension specific effect
                    () => runAction_overlayRemoval("superhellcolour"),
                    () => runAction_cleanseEffect(target, "dimension_effects_super_hell", true, true)
                ])
                break
            case MapDimension.end:
                // You can't leave this dimension
                break
        }
    }

    // The movement is for a different character, so the actions need to be stored for their next turn
    if(!isCharsCurrentTurn(target)) queueCharNotifications(target, [{
        text: "You were moved in-between turns.", 
        persistThroughDeath: false,
    }])

    if(animation !== "teleport") await waitSeconds(target.moveSpeed / 250) // Animation speed + delay between movements (hence why 250 instead of 1000)
    runAction_showTile(target.onTile) // Show after animation
}

// Just for debug
export async function runAction_throwError(
    txt: string = "Unnamed Error"
) {
    throw new Error(txt)
}

// Update a tile's type
export async function runAction_tileHide(
    tile: Tile,
) {
    tile.hidden = true
    // Doesn't call reactivity to avoid multiple recalls, do that after

    // Mark the tile as modified for the save system
    markTileAsModified(tile)
}

// Update a tile's reg value
export async function runAction_tileRegValueUpdate(
    tile: Tile,
    newRegs: RegisterValues
) {
    tile.regs = {
        ...tile.regs,
        ...newRegs,
    }

    // Mark the tile as modified for the save system
    markTileAsModified(tile)
}

// Update a tile's type
export async function runAction_tileTypeUpdate(
    tile: Tile,
    newTypeRef: string,
) {
    tile.type = TILE_TYPES[newTypeRef as TileTypeRef]

    // Mark the tile as modified for the save system
    markTileAsModified(tile)
}

// Fires a tile update for the components to react to
export async function runAction_tileReactivityUpdate() {
    fireTileUpdate.update(f => !f)
}

export async function runAction_transitionIn(
    duration: number = 1
) {
    transitionOverlayDuration.set(duration)
    runTransitionOverlay.set(true)
    await waitSeconds(duration)

    hideDescription() // Incase something was hovered over before turn change
}

export async function runAction_transitionOut(
    duration: number = 1
) {
    transitionOverlayDuration.set(duration)
    runTransitionOverlay.set(false)
    await waitSeconds(duration)
}

export async function runAction_trap(
    trapType: TrapTypeRef,
    tile: Tile,
    source?: GameCharacter | undefined,
    regOverrides: RegisterValues = {},
    overrideDurability?: number,
    assignItem?: Item, // For dropped item "traps"
) {
    const baseRegs = TRAP_TYPES[trapType].regs as RegisterValues | undefined
    const newTrap: Trap = {
        type: {
            ...TRAP_TYPES[trapType],
            regs: { // Overrides per-attribute so that default values can be maintained
                boolRegs: { ...baseRegs?.boolRegs, ...regOverrides.boolRegs },
                numRegs: { ...baseRegs?.numRegs, ...regOverrides.numRegs },
                strRegs: { ...baseRegs?.strRegs, ...regOverrides.strRegs },
            }
        },
        onTile: tile,
        sourcePlayer: source,
        durability: overrideDurability ?? TRAP_TYPES[trapType].startingDurability,
        itemRef: assignItem,
    }
    tile.traps.push(newTrap)
    // Mark the tile as modified for the save system
    markTileAsModified(tile)

    // If the Trap created is a dropped Item, note it down in the respective store list
    if(trapType === "h_dropped_item") droppedItemTraps.update(l => [...l, newTrap])

    // Trigger tile reactivity
    putListAtFrontOfQueue(actionQueue, [() => runAction_tileReactivityUpdate(),])

    // If the Trap is placed on a glassBridge_brittle tile, erase it instantly.
    if(tile.type.ref === "glassBridge_brittle") {putListAtFrontOfQueue(actionQueue, [
        () => runAction_sound("glasstile", 1, randomNumberRange(0.8, 1.2)),
        () => runAction_deleteTile(tile),
        () => runAction_message("Upon contact with the ?GLASS[Glass Bridge] Tile, it instantly ?DEEPRED[shattered]."),
        ...(accessCurrentTurnChar().onTile === tile ? [() => runAction_killPlayer(accessCurrentTurnChar(), accessCurrentTurnChar(), "$name ?DEEPRED[was on thin ice].")] : []),
    ])}
}

// Remove 1 durability from a trap upon being hit
export async function runAction_trapDurabilityDecrement(
    trap: Trap,
    deleteTrap: boolean = false, // Set to true to safely erase trap no matter what
) {
    if(trap.durability === -1 && !deleteTrap) return // Indestructable

    trap.durability -= 1
    if(trap.durability === 0 || deleteTrap) {
        // 'Destroy' this trap by removing it from the tile its on
        trap.onTile.traps = trap.onTile.traps.filter(t => t !== trap)

        // In the case it is a dropped Item, remove it from that list too
        if (trap.type.ref == "h_dropped_item") droppedItemTraps.update(l => l.filter(t => t !== trap))
    }
}

// For cases where a Trap's durability shouldn't be decremented after triggering
export async function runAction_trapDurabilityRefund(
    trap: Trap,
) {
    trap.durability += 1
}

// Queue up punishment actions for a voice rule strike
export async function runAction_turnCycleMinigameResultHandling(
    rankings: GameCharacter[]
) {
    // Update Turn Cycle and next turn if needed.
    playerTurnQueueCycleTemplate.set(rankings.map(c => c.charId))
    turnQueue.set([]) // Reset turn cycle
    updateTurnCycleQueue()

    // Distribute rewards
    rankings.forEach((p, i) => {
        // +$5 per player beaten
        putListAtFrontOfQueue(actionQueue, [() => runAction_money(p, (rankings.length - (i + 1)) * 5)])

        switch(i) {
            case 0: // First place
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_money(p, 40),
                    () => runAction_loadReg_newItem("havoc_void_potential"),
                    () => runAction_editCharItems(p, accessItemReg(), false, false, true), // Ignores limit
                    () => runAction_effect(p, "t_movement_increase_modifier", {
                        name: "?GOLDEN[Minigame Boost - 1st]",
                        colourOverride: "#bea648",
                        persistThroughDeath: true,
                    }, {
                        numRegs: {percentIncrease: 0.3}
                    }, 3, true, true)
                ])
                break
            case 1: // Second
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_money(p, 25),
                    () => runAction_effect(p, "t_movement_increase_modifier", {
                        name: "?METAL[Minigame Boost - 2nd]",
                        colourOverride: "#b1b1b1",
                        persistThroughDeath: true,
                    }, {
                        numRegs: {percentIncrease: 0.2}
                    }, 3, true, true)
                ])
                break
            case 2: // Third
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_money(p, 10),
                    () => runAction_effect(p, "t_movement_increase_modifier", {
                        name: "?CSHRINE[Minigame Boost - 3rd]",
                        colourOverride: "#987762",
                        persistThroughDeath: true,
                    }, {
                        numRegs: {percentIncrease: 0.1}
                    }, 3, true, true)
                ])
                break
        }
    })
}

// Update the character's spawn position when a further spawn tile is passed
export async function runAction_updateSpawn(
    tile?: Tile, // Optional due to dynamic default value
    target?: GameCharacter,
    force: boolean = false, // If true, ignores Xpos
) {
    // This action should only be run on pass, as it uses the current tile of the player and sets their spawn to that exact location
    const thisChar = target ?? getCurrentTurnCharObj()
    if(!thisChar.player) return // No spawn points for bots
    const checkTile = tile ?? thisChar.onTile
    if(force || getTileGlobalXPos(checkTile) > getTileGlobalXPos(thisChar.spawnTile)) { // Only set spawn if it is further (assumes higher xpos means further)
        thisChar.spawnTile = checkTile
        if (isCharsCurrentTurn(thisChar)) putListAtFrontOfQueue(actionQueue, [() => runAction_message("Your ?SPAWN[Spawn Point] has been updated.")])
        else queueCharNotifications(thisChar, [{text: "Your ?SPAWN[Spawn Point] has been updated.", persistThroughDeath: true}], true)
    }
}

// Same as below for nicher cases
export async function runAction_updateStoreValue<T>(
    store: Writable<T>,
    val: T,
) {
    store.set(val)
}

// Updates a specific store value for unique use cases
export async function runAction_updateStoreValueNumeric(
    store: Writable<number>,
    val: number,
    increment: boolean = false,
    mult: boolean = false,
) {
    if(increment) store.update(v => v + val)
    else if (mult) store.update(v => v * val)
    else store.set(val)
}

// Increase a player's Variance Factor
export async function runAction_varianceFactor(
    target: GameCharacter,
    modifier: number = 1,
) {
    characterList.update(chars => {
        const char = chars.find(ch => ch.charId === target.charId)
        if (char) {
            char.varianceFactor += modifier
            if(char.varianceFactor < 0) char.varianceFactor = 0 // just in case
            console.log(char.display.displayName + "'s Variance Factor was updated to " + char.varianceFactor)
        }
        return [...chars] // Reactivity trigger
    })
}

// Update a character's voice rule
export async function runAction_voiceRule(
    target: GameCharacter,
    cardRef: string, // Needs to be acyclic
    turns: number = VOICE_RULE_DEFAULT_DURATION,
) {
    const card = ALL_CARDS[cardRef as EventCardRef]

    // Doesn't need a message as this will usually follow after a card
    characterList.update(chars => {
        const char = chars.find(c => c.charId === target.charId)
        if (char) {
            if(cardRef === "none") {
                char.currentVoiceRule = undefined
            } else {
                char.currentVoiceRule = {
                    name: card.info.name,
                    description: card.info.description.split("\n\n")[0]
                }
                char.voiceRuleTurns = turns + get(voiceRuleExtraDuration)
                char.voiceRuleHistory = [cardRef, ...char.voiceRuleHistory].slice(0, 5)
                if(target.playerDiscordUID) sendUserMessage(target.playerDiscordUID, 
                    DISCORD_SECTION_LINE_BREAK + 
                    "Your new Voice Rule (in case you forget):" + 
                    "\n\n**[ " + stripMessageColours(card.info.name) + " ]:**\n" + 
                    stripMessageColours(card.info.description.split("\n\n")[0])
                )
            }
        }
        return [...chars]
    })
}

// Queue up punishment actions for a voice rule strike
export async function runAction_voiceRuleStrike(
    target: GameCharacter = accessCurrentTurnChar(),
) {
    // Add a strike, then invoke punishment based on count
    target.voiceRuleStrikes += 1

    // Lose money and take damage. Was originally also going to have backwards movement, but that can be abused.
    switch(target.voiceRuleStrikes) {
        case 1: 
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_money(target, -25),
                () => runAction_message(
                    "?VOICE[Voice Rule] - ?LEGENDARY[Strike #1]\n\n" + 
                    "You lost ?MONEY[$25]. You will start taking ?DMG[Damage] on your next ?LEGENDARY[Strikes]."
                )
            ])
            break
        case 2: 
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_money(target, -50),
                () => runAction_damage(target, target, 5, "$name's voice broke.", undefined, true),
                () => runAction_message(
                    "?VOICE[Voice Rule] - ?LEGENDARY[Strike #2]\n\n" + 
                    "You took ?DMG[5 Non-Lethal Damage] and lost ?MONEY[$50]."
                )
            ])
            break
        case 3: 
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_money(target, -75),
                () => runAction_damage(target, target, 10, "$name's voice broke.", undefined, true),
                () => runAction_message(
                    "?VOICE[Voice Rule] - ?LEGENDARY[Strike #3]\n\n" + 
                    "You took ?DMG[10 Non-Lethal Damage] and lost ?MONEY[$75]."
                )
            ])
            break
        case 4: 
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_money(target, -100),
                () => runAction_damage(target, target, 10, "$name's voice broke.", undefined, true),
                () => runAction_message(
                    "?VOICE[Voice Rule] - ?LEGENDARY[Strike #4]\n\n" + 
                    "You took ?DMG[10 Non-Lethal Damage] and lost ?MONEY[$100]. You will start ?DEEPRED[dying] on your next ?LEGENDARY[Strikes]."
                )
            ])
            break
        default:  
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_money(target, -25 * target.voiceRuleStrikes),
                () => runAction_damage(target, target, 20, "$name's ?VOICE[voice] broke."),
                () => runAction_message(
                    "?VOICE[Voice Rule] - ?LEGENDARY[Strike #" + target.voiceRuleStrikes + "]\n\n" + 
                    "You took ?DMG[20 Damage] and lost ?MONEY[$" + (target.voiceRuleStrikes * 25) + "]."
                )
            ])
            break
    }
}

// Change global volume of all sounds
export async function runAction_volumeGlobal(
    newValue: number = 1,
    transitionSeconds: number = 0, // Instant by default
    waitForTransition: boolean = false,
) {
    transitionGlobalVolume(newValue, transitionSeconds * 1000)
    if(waitForTransition) await waitSeconds(transitionSeconds)
}

// Time Delay Wrapper Action
export async function runAction_waitSeconds(
    s: number,
) {
    await waitSeconds(s)
}

// DYNAMIC actions should not be pre-loaded into action queues, rather joined to queues when relevant due to needing precise runtime object information 
// They update individual store registers with specific information to be used in subsequent actions
export async function runDynamicAction_loadReg_charInfo(char: GameCharacter) {charReg.set(char)}
export async function runDynamicAction_loadReg_charInfoForLoop(char: GameCharacter) {charListLoopReg.set(char)}
export async function runDynamicAction_loadReg_tileInfo(tile: Tile) {tileReg.set(tile)}
export async function runDynamicAction_loadReg_tileInfoForLoop(tile: Tile) {tileListLoopReg.set(tile)}
export async function runDynamicAction_loadReg_itemInfo(item: Item) {itemReg.set(item)}
export async function runDynamicAction_loadReg_itemInfoForPrecond(item: Item) {
    itemPrecondCheckReg.set(item)
}
export async function runDynamicAction_loadReg_itemUserInfo(char: GameCharacter) {itemUserReg.set(char)}
export async function runDynamicAction_loadReg_diceInfo(dice: Dice) {diceReg.set(dice)}
export async function runDynamicAction_loadReg_effectInfo(effect: StatusEffect, owner?: GameCharacter) {
    effectReg.set(effect)
    if(owner) effectOwnerReg.set(owner)
}
export async function runDynamicAction_loadReg_trapInfo(trap: Trap) {trapReg.set(trap)}
export async function runDynamicAction_loadReg_playingCardInfoForLoop(card: PlayingCard) {playingCardListLoopReg.set(card)}
export async function runDynamicAction_loadReg_damageDealt(
    value: number, 
    healthLost: number, 
    culprit: GameCharacter, 
    target: GameCharacter, 
    specialCase: string = "none"
) {damageDealtReg.set({value, healthLost, culprit, target, specialCase})}