// Primary handler of the main game queues

import { FORCE_EVENT_EVERY_VALID_TURN, PLAYER_LIST, PLAYER_TURN_CYCLES_PER_MINIGAME, TURNS_BETWEEN_SAVES } from "../constants/game-config";
import { actionQueue, currentlyExecutingActions, characterInputOnTurn, currentCharIdTurn, rollingDiceDisplay, turnNum, turnQueue, playerTurnQueueCycleTemplate, awaitingDiceButton, globalStatusEffects, endTurnEarly, characterInItemPhase, characterList, movementsRemaining, botHasItemsToUse, showingInventory, botCloseInventoryRequest, debugModeActionQueue, debugModeNextAction, playerTurnsUntilNextMinigame, turnCycleMinigamePlayerRankings, autosavingIcon } from "../store/store";
import { MapDimension, type GameAction, type GameCharacter } from "../types/types";
import { clearAllOverlays, waitForStoreValue, waitSeconds } from "./action-utils/action-utils";
import { charCanOpenTurnShop, charHasEffect, charHasUsableItem, decrementTurnsOnAllEffects, filterUsableItems, fullCharListByPlacement, getCharAllEffects, getCharFromId, getCurrentTurnCharObj, isCharAlive, isCharInDimension, totalTurnCycleMinigamesPlayed } from "./char-utils";
import { dequeue, putListAtFrontOfQueue, queue } from "./store-queue-utils";
import { get } from "svelte/store";
import { runAction_alert, runAction_card, runAction_choice, runAction_cleanseHavocEffects, runAction_deleteCharacterDiceOnZero, runAction_event, runAction_ifElse_condition, runAction_itemUse, runAction_killPlayer, runAction_loopGen_charList, runAction_message, runAction_messageNotificationSpecialActions, runAction_minigame, runAction_move, runAction_overlay, runAction_respawn, runAction_scrollToCharacter, runAction_shop, runAction_sound, runAction_transitionIn, runAction_transitionOut, runAction_turnCycleMinigameResultHandling, runAction_updateStoreValue, runAction_voiceRule, runAction_voiceRuleStrike, runAction_waitSeconds, runDynamicAction_loadReg_effectInfo, runDynamicAction_loadReg_itemInfo, runDynamicAction_loadReg_itemInfoForPrecond, runDynamicAction_loadReg_itemUserInfo } from "./actions";
import { hitChance, randomNumberRange, randomSingleElementFromBalancedList } from "./rng";
import { addMusic, removeMusic } from "./music";
import { accessChoiceRegisterIndex, accessMinigamePlayerRankings } from "./action-utils/action-register-access";
import { charRankingsFromMinigameResults, minigamePoolGenFromHistory } from "./minigame-utils";
import { saveGame } from "./autosave";
import { computeEffectiveValue_shopTurnStartConfig } from "./action-utils/action-value-effects";

export async function runQueuedActions() {
    if(get(actionQueue).length == 0) return
    currentlyExecutingActions.set(true)
    while(get(actionQueue).length > 0) {
        const action = dequeue(actionQueue) as GameAction
        try {
            await action()
        } catch (e) {
            console.error("AN ACTION FAILED AND HAS BEEN SKIPPED.\nAction: " +  action.toString() + "\nError [e]: ", e)
        }

        // Debug mode runs one step at a time
        if(get(debugModeActionQueue)) {
            await waitForStoreValue(debugModeNextAction, true)
            debugModeNextAction.set(false)
        } 
    }
    currentlyExecutingActions.set(false)
}

export async function updateTurnCycleQueue() {
    // Locked behind minimum length to maximise bots being able to be included
    if(get(turnQueue).length < 2) {
        turnQueue.update(q => [...q, ...get(characterList).filter(c => !c.player).map(bot => bot.charId), ...get(playerTurnQueueCycleTemplate)])
    }
}

export async function runGameLoop(runFromLoadingSave: boolean) {
    let finishGame = false
    let runItemPhase = false
    let previousMapSection = "" // Used for checking whether to update music
    let saveLoaded = runFromLoadingSave
    
    console.log("------------\n!GAME START!\n------------")

    while(!finishGame) {
        // Start new turn
        turnNum.update(t => t + 1)
        console.log("Starting turn " + get(turnNum))

        // [[ Phase 0 - Pre-turn functions]]

        // Some backend turn setup 
        endTurnEarly.set(false)
        characterInItemPhase.set(true)
        movementsRemaining.set(0)
        clearAllOverlays()

        // Removal of dead bots, since they don't respawn
        characterList.update(l => l.filter(c => c.player || c.currentHealth > 0))

        // Soulbond had a bug with multi-hit attacks that sometimes leaves players on negative health without killing them.
        // Edit: That bug should be fixed, but might as well leave this here as safety.
        get(characterList).forEach(c => {
            if(c.currentHealth < 0) runAction_killPlayer(c, c, "$name passed away... ?DEEPRED[somehow]. (A bug happened :/)")
        })

        // Turn queue
        if(!saveLoaded) {
            updateTurnCycleQueue()
            if(get(globalStatusEffects).some(e => e.type.ref === "hot_potato")) {
                turnQueue.update(q => {
                    q[1] = randomSingleElementFromBalancedList(get(characterList)).charId
                    return [...q]
                })
            }
            currentCharIdTurn.set(dequeue(turnQueue) ?? 1) // Failsafe should not happen since updateTurnCycleQueue ensures contents
        }

        const currentChar = getCurrentTurnCharObj()
        console.log("It is " + currentChar.display.displayName + "'s turn.")

        // Music update if needed
        if(currentChar.onTile.mapSection !== previousMapSection) {
            addMusic(currentChar.onTile.mapSection, 1)
            removeMusic(previousMapSection)
        }

        if(!saveLoaded) {
            // Check if the player died last turn
            if(currentChar.diedOnLastTurn) {
                currentChar.diedOnLastTurn = false
                queue(actionQueue, [() => runAction_respawn()])
            }

            // Status Effects (Start of Turn Before Transition)
            getCharAllEffects(currentChar).forEach(effect => {
                if(effect.type.actionsOnBeforeTurnStartTransition) queue(actionQueue, [() => runDynamicAction_loadReg_effectInfo(effect, currentChar), ...effect.type.actionsOnBeforeTurnStartTransition])
            })
        }

        queue(actionQueue, [ // Scroll to the player and transition out
            () => runAction_scrollToCharacter(),
            () => runAction_transitionOut(0.5),
        ])

        await runQueuedActions()

        // [[ Phase 1 - Pre-turn actions ]]

        if(!saveLoaded) {
            // Actions in player's backlog
            if(currentChar.notificationsForNextTurn.length > 0) {
                const notis = currentChar.notificationsForNextTurn.filter(n => n.persistThroughDeath || isCharAlive(currentChar))
                notis.forEach(n => {
                    queue(actionQueue, [
                        () => runAction_message(n.text, n.charDisplay, n.itemDisplay),
                        // For special notification types with extra actions:
                        ...(n.specialEventActions ? [() => runAction_messageNotificationSpecialActions(currentChar, n.specialEventActions)] : [])
                    ])
                })
                currentChar.notificationsForNextTurn.length = 0 // Clear notifications
            }

            // Havoc card if a Turn Cycle minigame was just played
            if(
                get(playerTurnsUntilNextMinigame) === (PLAYER_LIST.length * PLAYER_TURN_CYCLES_PER_MINIGAME) && 
                get(turnNum) >= (PLAYER_LIST.length * PLAYER_TURN_CYCLES_PER_MINIGAME) && 
                currentChar.player
            ) {
                queue(actionQueue, [
                    () => runAction_cleanseHavocEffects(),
                    () => runAction_card("havoc"),
                ])
            }

            // Items (Start of Turn)
            currentChar.items.forEach(item => {
                if(item.type.actionsOnTurnStart) {
                    queue(actionQueue, [
                        () => runDynamicAction_loadReg_itemInfo(item),
                        ...item.type.actionsOnTurnStart
                    ])
                }
            })

            // Status Effects (Start of Turn)
            getCharAllEffects(currentChar).forEach(effect => {
                if(effect.type.actionsOnTurnStart) queue(actionQueue, [() => runDynamicAction_loadReg_effectInfo(effect, currentChar), ...effect.type.actionsOnTurnStart])
            })

            // Random Event if the character was not previously dead and is in the overworld.
            // Chance for event happening goes up as game goes on, capping at 30%
            // This is checked by seeing if the char is on their spawn tile, which isn't perfect but it works 99% of the time.
            if(
                (hitChance(Math.min(0.05 + (get(turnNum) / 200), 0.30)) || charHasEffect("global", "havoc_whole_house_mad") || FORCE_EVENT_EVERY_VALID_TURN) && 
                currentChar.onTile !== currentChar.spawnTile && 
                isCharAlive(currentChar) && 
                isCharInDimension(currentChar, MapDimension.overworld)) 
            {
                queue(actionQueue, [() => runAction_event()])
            }

            // If past the first Turn Cycle Minigame, open the player's shop
            // Due to events having some shop-altering outcomes, this needs to happen after effects and events
            if(charCanOpenTurnShop(currentChar))
                queue(actionQueue, [
                    () => runAction_sound("bell", 0.3, randomNumberRange(0.9, 1.2)),
                    () => runAction_shop(computeEffectiveValue_shopTurnStartConfig({
                        whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
                        whitelistItems: [],
                        diceFrequency: 0.2,
                        corruptFrequency: 0.02, 
                        priceMult: 1,
                        sellMult: 1,
                        totalItems: 4,
                        streamlineFactor: 1,
                        rerollCost: 10,
                    }, currentChar)),
                ])

            await runQueuedActions()
        }

        // BETWEEN PHASE 1 AND 2, RUN AUTOSAVE.
        // This is to avoid needing to store actions within the save file.
        if(get(turnNum) % TURNS_BETWEEN_SAVES === 0 && get(turnNum) > 1 && !saveLoaded) {
            // Warning message
            if(get(turnNum) === TURNS_BETWEEN_SAVES || (TURNS_BETWEEN_SAVES === 1 && get(turnNum) === 2)) {
                await runAction_message(
                    "?LEGENDARY[AUTOSAVE WARNING:] This game session is about to autosave for the first time.\n\n" + 
                    "If you want to keep the currently stored autosave, make a copy of it now. The autosave will begin upon closing this message."
                )
            }

            autosavingIcon.set(true)
            await saveGame() // Full game save, handled in autosave.ts
            autosavingIcon.set(false)
        }
        saveLoaded = false // permanently falsed

        // [[ Phase 2 - Item usage before rolling dice ]]
        runItemPhase = !get(endTurnEarly)
        botHasItemsToUse.set(!currentChar.player && await charHasUsableItem(currentChar) && !charHasEffect("global", "havoc_silence"))
        awaitingDiceButton.set(!get(endTurnEarly))
        console.log("--Phase 1 complete.--")
        while(runItemPhase) {
            if(get(botHasItemsToUse)) {
                // During Item phase, Bots will use any items they can with random targets.
                // To make this look better, it briefly opens the inventory and then shows an alert for the item used.
                // Once no usable Items are left, it rolls the Dice automatically.
                if(get(botHasItemsToUse)) await simulateBotUsingItem(currentChar)
            } else {
                if(!currentChar.player) await runAction_message(currentChar.display.displayName + " has no usable Items.")
                console.log("Awaiting user input.")
                await waitForStoreValue(characterInputOnTurn, true)
            }
            
            // This input tick will fire AFTER loading an Item's actions into the queue, and therefore we assume they are present here already
            await runQueuedActions()

            // Reset
            characterInputOnTurn.set(false)
            botHasItemsToUse.set(!currentChar.player && await charHasUsableItem(currentChar)) // Check again after item usage
            runItemPhase = !(get(rollingDiceDisplay) || !isCharAlive(currentChar) || get(endTurnEarly)) // Proceed if either the dice need to be rolled, or the character killed themself/ended their turn early.
        }

        botHasItemsToUse.set(false) // Just in case to prevent softlocks from turns ending early

        // [[ Phase 3 - Dice roll and movement ]]
        console.log("--Phase 2 complete.--")
        if(!get(endTurnEarly)) {
            characterInItemPhase.set(false)
            await waitForStoreValue(rollingDiceDisplay, false) // Wait for the movements to be loaded into the queue and the dice display to hide
            await runAction_scrollToCharacter()
            runAction_deleteCharacterDiceOnZero(currentChar) // Dice Cleanup
            if(get(movementsRemaining) != 0) queue(actionQueue, [() => runAction_move()])
            await waitSeconds(0.4) // Brief delay for suspense prior to moving

            // This time, we keep running actions until we run out of them only once.
            // move() actions will prio-queue any tile passing actions upon being landed on, and hence they will be executed before the next movement.
            // Once there are no movements left, the landing actions will also be queued.
            await runQueuedActions()
        }

        console.log("--Phase 3 complete.--")

        // [[ Phase 4 - End of turn actions]]

        // Job
        queue(actionQueue, currentChar.job.actionsOnTurnEnd)

        // Items (End of Turn)
        currentChar.items.forEach(item => {
            if(item.type.actionsOnTurnEnd) {
                queue(actionQueue, [
                    () => runDynamicAction_loadReg_itemInfo(item),
                    ...item.type.actionsOnTurnEnd
                ])
            }
        })

        // Status Effects (End of Turn)
        getCharAllEffects(currentChar).forEach(effect => {
            queue(actionQueue, [() => runDynamicAction_loadReg_effectInfo(effect, currentChar)])
            if(effect.type.actionsOnTurnEnd && (effect.type.runEndTurnWhilstDead || isCharAlive(currentChar))) queue(actionQueue, effect.type.actionsOnTurnEnd)
            if(effect.type.actionsOnEffectEnd && effect.turnsLeft == 1) queue(actionQueue, effect.type.actionsOnEffectEnd) // Most actions in this list
            if(effect.type.actionsOnLastTurnWithEffect && effect.turnsLeft == 1 && (effect.type.runEndTurnWhilstDead || isCharAlive(currentChar))) queue(actionQueue, effect.type.actionsOnLastTurnWithEffect) // Only interactive actions like messages
        })

        await runQueuedActions() // Run any final actions from Phase 4
        
        console.log("--Phase 4 complete.--")

        // [[ Phase 5 - Seperate end of turn stuff that needs to run even through death ]]

        // Voice Rule (if present)
        if(currentChar.currentVoiceRule !== undefined) {
            currentChar.voiceRuleTurns -= 1 // Decrement turn count
            if(currentChar.voiceRuleTurns === 0) {
                putListAtFrontOfQueue(actionQueue, [
                    () => runAction_message(
                        "The following ?VOICE[Voice Rule] has expired for " + currentChar.display.displayName + ":"
                        + "\n\n" + (currentChar.currentVoiceRule?.name ?? "Unknown") + "\n\nYou can now speak normally again."
                    ),
                    () => runAction_voiceRule(currentChar, "none"),
                    () => runAction_choice("Apply one last ?LEGENDARY[Strike]?", [
                        // YES
                        "Yes.",
                        
                        // NO
                        "No."
                    ], true), // true to avoid stupidity taking effect
                    () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 4, 0), // Check if character said yes.
                    // TRUE v
                        () => runAction_overlay("voicestrike", "#126392", 0.8, 10, 10, 800),
                        () => runAction_sound("voice", 1, 2),
                        () => runAction_sound("explosion", 0.5, 3),
                        () => runAction_voiceRuleStrike(),
                ])
            }
        }

        // Turn Cycle minigame
        if(currentChar.player) {
            if(get(playerTurnsUntilNextMinigame) === 1) {
                playerTurnsUntilNextMinigame.set((PLAYER_LIST.length * PLAYER_TURN_CYCLES_PER_MINIGAME) + 1)
                const playerInLast = fullCharListByPlacement().filter(c => c.player).at(-1) ?? getCharFromId(1)
                queue(actionQueue, [
                    () => runAction_sound("sonar_ping", 0.5, 1.8),
                    () => runAction_message(
                        "?NRANGE[It's time to play the next] ?ALLP[Turn Cycle Minigame]." + "\n\n" +
                        "The player currently in last (" + playerInLast.display.displayName + ") will choose from one of 3 options to play. " +
                        "The final rankings will be used to ?VIOLET[choose the Turn Order for players], as well as give some extra rewards to the top 3:" + "\n\n" +
                        "?GOLDEN[1st Place] - ?MOVE[+30% Turn Movement] for ?TURN[3 Turns], ?MONEY[$40], and a ?LEGENDARY[Mythic] ?VIOLET[Void Potential].\n" + 
                        "?METAL[2nd Place] - ?MOVE[+20% Turn Movement] for ?TURN[3 Turns] and ?MONEY[$25].\n" + 
                        "?CSHRINE[3rd Place] - ?MOVE[+10% Turn Movement] for ?TURN[3 Turns] and ?MONEY[$10]." + "\n" +
                        "All players will also received ?MONEY[$5] for every other player that they beat in the final ranking." + "\n\n" +
                        "<i>Note that ?METAL[Bots] will be ?DEEPRED[excluded] from the rewards rankings, and ties will be handled based on map position (favouring the further back player).</i>"
                    ),
                    () => runAction_minigame(
                        fullCharListByPlacement().reverse(),
                        playerInLast,
                        "all_players",
                        undefined,
                        minigamePoolGenFromHistory("all_players"), // Used to avoid repeating games
                    ),
                    () => runAction_waitSeconds(0.2),
                    () => runAction_sound("win", 0.5, 1.1),
                    () => runAction_updateStoreValue(turnCycleMinigamePlayerRankings, charRankingsFromMinigameResults().filter(c => c.player)),
                    () => runAction_message(
                        "?ALLP[Final Results:]" + "\n\n" +
                        accessMinigamePlayerRankings().map((c, i) => {
                            const name = c.display.displayName
                            switch(i) {
                                case 0: return "?GOLDEN[1st] - " + name
                                case 1: return "?METAL[2nd] - " + name
                                case 2: return "?CSHRINE[3rd] - " + name
                                default: return (i + 1) + "th - " + name
                            }
                        }).join("\n") +
                        "\n\nRewards have been dispersed, and the ?VIOLET[Turn Order] has been updated accordingly. " + 
                        "At the ?TURN[start of next Turn], a new ?HAVOC[Havoc Modifier] will be rolled."
                    ),
                    () => runAction_sound("money", 0.8),
                    () => runAction_turnCycleMinigameResultHandling(accessMinigamePlayerRankings()),
                ])
            }
        }

        await runQueuedActions()

        console.log("--Phase 5 complete.--")
        
        // Music update
        previousMapSection = currentChar.onTile.mapSection

        currentlyExecutingActions.set(true)
        await waitSeconds(0.2) // Delay before going next turn
        await runAction_transitionIn(0.5)

        // Decrement effect lifespans
        currentChar.statusEffects = decrementTurnsOnAllEffects(currentChar.statusEffects)
        globalStatusEffects.update(list => decrementTurnsOnAllEffects(list))

        // Player Turn Decrement
        if(currentChar.player) playerTurnsUntilNextMinigame.update(v => v -= 1)
    }
}

async function simulateBotUsingItem(bot: GameCharacter) {
    await waitSeconds(0.5) // This process has lots of slight delays to make it more understandable for watchers
    
    showingInventory.set(true) // Pretend bot is choosing an item, giving players time to view their options
    await waitSeconds(0.6)

    botCloseInventoryRequest.set(true) // Special store update that automatically closes inventory
    await waitSeconds(0.3)

    // Now we pick a random item and display that it's being used in an alert. Uses the same logic as the inventory
    const usableItems = await filterUsableItems(bot.items)
    if (usableItems.length === 0) return // or whatever the bot should do instead
    const botItemToUse = randomSingleElementFromBalancedList(usableItems)

    queue(actionQueue, [
        () => runAction_sound("shrine", 0.5, 2),
        () => runAction_alert(bot.display.displayName + " is using " + botItemToUse.type.info.name + "!", {cols: ["#aaaaaa"], dir: 0}, false, botItemToUse),
        () => runDynamicAction_loadReg_itemUserInfo(bot),
        () => runAction_itemUse(botItemToUse),
    ])

    // The rest comes after running the actions
}