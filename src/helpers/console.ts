// Defines console commands that allow actions to be run during gameplay

import { get } from "svelte/store"
import { actionQueue, awaitingDiceButton, characterInputOnTurn, characterList, choiceList, choicePrompt, currentlyExecutingActions, debugModeActionQueue, debugModeNextAction, globalStatusEffects, lastChoiceSelectionIndex, minigameTotalResults, musicVolumeModifier, runningMinigame, runTransitionOverlay, showingInventory, tileChoiceId, tileIdsToChoose } from "../store/store"
import { runAction_card, runAction_choiceTile, runAction_damage, runAction_editCharItems, runAction_event, runAction_ifElse_condition, runAction_job, runAction_loadReg_newDice, runAction_loadReg_newItem, runAction_message, runAction_money, runAction_printToConsole, runAction_sound, runAction_teleport, runAction_tileReactivityUpdate } from "./actions"
import { charMaxHP, getCharAllEffects, getCharFromId, getCharFromRef, getCurrentTurnCharObj, isUniqueItemPresent } from "./char-utils"
import { queue } from "./store-queue-utils"
import { clearAllOverlays } from "./action-utils/action-utils"
import { ALL_JOBS, type JobRef } from "../constants/jobs"
import { getAllTiles, getTileDimension, getTileFromId, getTileGlobalXPos, tileEuclideanDistance } from "./map-utils"
import type { GameCharacter } from "../types/types"
import { distToTileUnits } from "../constants/map-tile-layouts"
import { ALL_TAG_COLOURS_STRING } from "./msg-html-formatter"
import { randomSingleElementFromBalancedList } from "./rng"
import { sendChannelMessage, sendUserMessage } from "./discord/discord-utils"
import { isDictionaryWord } from "./minigame-packages"
import { saveGame } from "./autosave"
import { ALL_ITEMS, type ItemTypeRef } from "../constants/items"
import { accessCurrentItemOwner, accessCurrentTurnChar, accessDiceReg, accessItemReg, accessTileChoiceRegisterTile } from "./action-utils/action-register-access"
import { ALL_CARDS, type EventCardRef } from "../constants/cards"
import { tlList_inDimension } from "./action-utils/list-filters"
import { DICE, type DiceTypeRef } from "../constants/dice"
import { ALL_EVENTS, type EventRef } from "../constants/events"
import { playSoundEffect } from "./sfx-audio"
import { MAP_SECTIONS, type MapSectionRef } from "../constants/map"

// Ensures that most commands can only be run during the 'awaiting input' period of a turn. Makes things easier.
function allowCommandToRun() : boolean {
    if(get(awaitingDiceButton) && !get(showingInventory) && !get(currentlyExecutingActions)) return true
    console.error("Please run this command during the item phase of a turn with the inventory closed.")
    return false
}

function getChar(targetRef?: string | number) : GameCharacter {
    return targetRef ? ((typeof targetRef === "number" ? getCharFromId(targetRef) : getCharFromRef(targetRef)) ?? getCurrentTurnCharObj()) : getCurrentTurnCharObj()
}

export function registerConsoleCommands() {
    window.cardEvent = (card: string) => {
        if(!allowCommandToRun()) return "Command aborted."
        const cardType = ALL_CARDS[card as EventCardRef]
        if(!cardType) return "Invalid Card."
        queue(actionQueue, [() => 
            runAction_card(cardType.category, true, true, [], card)
        ])
        characterInputOnTurn.set(true)
        return ("Triggered Card")
    }

    window.checkEnglishWord = (word: string) => {
        if(isDictionaryWord(word)) return word +  " is a valid word."
        else return word + " is NOT a valid word."
    }

    window.damage = (amount: number, targetRef?: string | number) => {
        if(!allowCommandToRun()) return "Command aborted."
        if(amount < 0) return "Use 'heal()' to heal."
        const char = getChar(targetRef)
        queue(actionQueue, [() => 
            runAction_damage(char, char, amount, "$name got ?DEEPRED[/kill'd].")
        ])
        characterInputOnTurn.set(true)
        return ("Dealt " + amount + " damage to " + char.display.displayName)
    }

    window.debugMode = (toggle: boolean) => { // Actions run step by step
        debugModeActionQueue.set(toggle)
        return (toggle ? "Enabled " : "Disabled ") + "debug mode."
    }
    
    window.discordDirectMessage = (str: string, targetRef?: string | number) => {
        const char = getChar(targetRef)
        if(!char.playerDiscordUID) return "This character does not have a discord UID."
        sendUserMessage(char.playerDiscordUID, str)
        return "Message sent"
    }

    window.discordGamerChatMessage = (str: string) => {
        sendChannelMessage("gamer-chat", str)
        return "Message sent"
    }

    window.dStep = () => {
        debugModeNextAction.set(true)
        return "Running action: " + (get(actionQueue).length == 0 ? "None." : get(actionQueue)[0].toString())
    }

    window.giveAllDice = (targetRef?: string | number) => {
        if(!allowCommandToRun()) return "Command aborted."
        const dicePool = Object.values(DICE)
        console.log("Creating " + dicePool.length + " Dice.")
        const char = getChar(targetRef)
        // Give every dice
        dicePool.forEach((d) => {
            queue(actionQueue, [
                () => runAction_loadReg_newDice(d.ref as DiceTypeRef, "random"),
                () => runAction_loadReg_newItem("dice_random", {}, false, accessDiceReg()),
                () => runAction_editCharItems(char, accessItemReg(), false, true, true),
            ])
        })
        characterInputOnTurn.set(true)
        return ("Dice generated")
    }

    window.giveAllItems = (targetRef?: string | number, includeLunar: boolean = false) => {
        if(!allowCommandToRun()) return "Command aborted."
        const itemPool = Object.values(ALL_ITEMS).filter(i => !i.info.name.startsWith("?LUNAR[") || includeLunar)
        console.log("Creating " + itemPool.length + " Items. Present Uniques will be skipped.")
        const char = getChar(targetRef)
        // Give every item EXCEPT Lunar Items
        itemPool.forEach((i) => {
            queue(actionQueue, [
                () => runAction_ifElse_condition(isUniqueItemPresent(i.ref as ItemTypeRef), 1, 2),
                // TRUE v
                    () => runAction_printToConsole("Unique Item '" + i.ref + "' is already present."),
                // FALSE v
                    () => runAction_loadReg_newItem(i.ref as ItemTypeRef, {}),
                    () => runAction_editCharItems(char, accessItemReg(), false, true, true),
            ])
        })
        characterInputOnTurn.set(true)
        return ("Items generated")
    }

    window.giveItem = (item: ItemTypeRef, targetRef?: string | number) => {
        if(!allowCommandToRun()) return "Command aborted."
        const char = getChar(targetRef)
        if(!ALL_ITEMS[item]) return "Could not find specified itemRef."
        if(isUniqueItemPresent(item)) return "Specified item is unique and already present on the map."
        queue(actionQueue, [
            () => runAction_loadReg_newItem(item, {}),
            () => runAction_editCharItems(char, accessItemReg(), false, true),
        ])
        characterInputOnTurn.set(true)
        return ("Item generated")
    }

    window.giveMoney = (amount: number, targetRef?: string | number) => {
        if(!allowCommandToRun()) return "Command aborted."
        const char = getChar(targetRef)
        queue(actionQueue, [() => 
            runAction_money(char, amount)
        ])
        characterInputOnTurn.set(true)
        return ("Gave $" + amount + " to " + char.display.displayName)
    }

    window.job = (jobRef: JobRef, targetRef?: string | number) => {
        if(!allowCommandToRun()) return "Command aborted."
        const char = getChar(targetRef)
        queue(actionQueue, [() => 
            runAction_job(char, jobRef)
        ])
        characterInputOnTurn.set(true)
        return ("Set " + char.display.displayName + "'s Job to " + ALL_JOBS[jobRef].ref)
    }

    window.hideOverlays = () => {
        runTransitionOverlay.set(false)
        clearAllOverlays()
        return "Cleared all overlays."
    }

    window.htmlColours = () => {
        if(!allowCommandToRun()) return "Command aborted."
        queue(actionQueue, [() => 
            runAction_message(ALL_TAG_COLOURS_STRING)
        ])
        characterInputOnTurn.set(true)
        return ("Showing HTML tag colours message.")
    }

    window.minigameScoreUpdate = (amount: number, targetRef?: string | number) => {
        if(!get(runningMinigame)) return "Not running minigame."
        const char = getChar(targetRef)
        minigameTotalResults.update(total => {
            const updated = total.map(t => ({ ...t })) // Copies, so the old store value isn't mutated
            const existing = updated.find(t => t.char.charId === char.charId)
            if (existing) {
                existing.score = amount
            } else {
                updated.push({ char, score: amount, moneyChange: 0 }) // A player who isn't in the total yet
            }
            return updated
        })
        return `Set ${char.display.displayName}'s minigame score to ${amount}.`
    }

    window.msTileCount = (ms: MapSectionRef = "field") => {
        if(!MAP_SECTIONS[ms]) return "Invalid Map Section"
        return getAllTiles().filter(t => t.mapSection === ms).length + " Tiles in this Map Section"
    }

    window.saveGame = (fileName: string = "autosave") => {
        saveGame(fileName) // Full game save, handled in autosave.ts
        return "Successfully saved as " + fileName + ".json"
    }

    window.sound = (sfx: string, vol: number = 1, rate: number = 1) => {
        playSoundEffect(sfx, vol, rate)
        return ("Sound played.")
    }

    window.tileChoiceRNG = () => {
        if(get(tileIdsToChoose).length == 0) return "Tile Choice is not currently active."
        const tileId = randomSingleElementFromBalancedList(get(tileIdsToChoose))
        tileChoiceId.set(tileId)
        return "Chose Tile " + tileId
    }

    window.tp = () => {
        if(!allowCommandToRun()) return "Command aborted."
        queue(actionQueue, [
            () => runAction_choiceTile("?CHAOS[Choose a tile to teleport to]", tlList_inDimension(getTileDimension(accessCurrentTurnChar().onTile))),
            () => runAction_teleport(accessCurrentItemOwner(), 0, true, "teleport", accessTileChoiceRegisterTile(), true),
        ])
        characterInputOnTurn.set(true)
        return ("Queuing Teleport.")
    }

    window.turnEvent = (ref: string) => {
        if(!allowCommandToRun()) return "Command aborted."
        const event = ALL_EVENTS[ref as EventRef]
        if(!event) return "Invalid Event Ref."
        queue(actionQueue, [() => 
            runAction_event(ref as EventRef)
        ])
        characterInputOnTurn.set(true)
        return ("Triggered Event")
    }

    window.unhideAllTiles = () => {
        getAllTiles().forEach(t => t.hidden = false)
        runAction_tileReactivityUpdate()
        return ("Revealed all Hidden Tiles")
    }

    window.viewActionQueue = () => {
        const actions = get(actionQueue)
        actions.forEach(a => console.log(a.toString()))
        return ("Printed " + actions.length + " queued actions.")
    }

    window.viewCharacterList = () => {
        return get(characterList).map(c => c.display.refName + " (ID: " + c.charId + ")")
    }

    window.viewChoice = () => {
        // Shows the previous choice details
        console.log(
            "Choice Prompt" + get(choicePrompt) + "\n" +
            "Choice List" + get(choiceList).join(", ") + "\n" +
            "Chosen Index: " + get(lastChoiceSelectionIndex) + "\n" +
            "Chosen Index String: " + get(choiceList)[get(lastChoiceSelectionIndex)] + "\n" +
            ""
        )
        return "Stats printed."
    }

    window.viewEffects = (targetRef?: string | number) => {
        const char = getChar(targetRef)
        const effects = targetRef ? getCharAllEffects(char) : get(globalStatusEffects)
        return (targetRef ? char.display.displayName + "'s" : "Global") + " Effects: (" 
            + effects.length + "): " + effects.map(e => e.type.ref).join(", ") + "."
    }

    window.viewStats = (targetRef?: string | number) => {
        const char = getChar(targetRef)
        const statTrackFormatting = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())
        console.log(
            "--- General ---" + "\n" +
            "ID: " + char.charId + "\n" +
            "Name: " + char.display.displayName + "\n" +
            "Colour: " + char.display.iconColour + "\n" +
            "This Char is a " + (char.player ? "Player." : "Bot.") + "\n" +
            "Variance Factor: " + char.varianceFactor + "\n" +
            "\n--- Position ---" + "\n" +
            "Dimension: " + getTileDimension(char.onTile) + "\n" +
            "ID of current Tile: " + char.onTile.tileId + "\n" +
            "Type of current Tile: " + char.onTile.type.info.name + "\n" +
            "Map Section of current Tile: " + char.onTile.mapSection + "\n" +
            "ID of spawnpoint Tile: " + char.spawnTile.tileId + "\n" +
            "ID of overworld return Tile: " + (char.overworldReturnTile?.tileId ?? 0) + "\n" +
            "\n--- Health ---" + "\n" +
            "Current HP: " + char.currentHealth + "\n" +
            "Base Max HP: " + char.maxHealth + "\n" +
            "Effective Max HP: " + charMaxHP(char) + "\n" +
            "Last DMG source msg: \"" + char.deathMsg + "\"" + "\n" +
            "Total Status Effects: " + char.statusEffects.length + ", including " + char.statusEffects.filter(e => e.type.hidden).length + " Hidden effects" + "\n" +
            "\n--- Money ---" + "\n" +
            "Current Money: $" + char.money + "\n" +
            "Current Job: " + char.job.ref + "\n" +
            "\n--- Inventory ---" + "\n" +
            "Total Items: " + char.items.length + "\n" +
            "Total Equipped Dice: " + char.dice.length + "\n" +
            "\n--- Stat Trackers ---" + "\n" +
            Object.entries(char.stats).map(([key, value]) => `${statTrackFormatting(key)}: ${value}`).join("\n") + "\n" +
            ""
        )
        return "Stats printed."
    }

    window.viewTile = (targetTileId?: number) => {
        const tile = targetTileId ? getTileFromId(targetTileId) : getCurrentTurnCharObj().onTile
        console.log(
            "--- General ---" + "\n" +
            "ID: " + tile.tileId + "\n" +
            "Tile Type: " + tile.type.info.name + "\n" +
            "\n--- Position ---" + "\n" +
            "Local xPos: " + tile.pos.x + "\n" +
            "Global xPos: " + getTileGlobalXPos(tile) + "\n" +
            "yPos: " + tile.pos.y + "\n" +
            "Map Section: " + tile.mapSection + "\n" +
            "Dimension: " + getTileDimension(tile) + "\n" +
            "Distance to currentTurnChar: " + tileEuclideanDistance(tile, getCurrentTurnCharObj().onTile) + " (" + distToTileUnits(tileEuclideanDistance(tile, getCurrentTurnCharObj().onTile)) + " ETu)" + "\n" +
            "\n--- Connections ---" + "\n" +
            "Next Tile ID(s): [" + tile.nextTiles.map(t => t.tileId).join(", ") + "]\n" +
            "Prev Tile ID(s): [" + tile.prevTiles.map(t => t.tileId).join(", ") + "]\n" +
            "\n--- Contents ---" + "\n" +
            "Characters: [" + get(characterList).filter(c => c.onTile == tile).map(c => c.display.refName).join(", ") + "]\n" +
            "Traps: [" + tile.traps.map(tr => tr.type.ref).join(", ") + "]\n" +
            "Run viewTileTraps(" + tile.tileId + ") for more details on the Traps."
        )
        return "Stats printed."
    }

    window.viewTileTraps = (targetTileId?: number) => {
        const tile = targetTileId ? getTileFromId(targetTileId) : getCurrentTurnCharObj().onTile
        if(tile.traps.length === 0) return "Tile has no Traps."
        console.log(
            tile.traps.map(t => 
                "Ref: " + t.type.ref + "\n" +
                "Name: " + t.type.displayName + "\n" +
                "Durability: " + t.durability + "/" + t.type.startingDurability + "\n" +
                //"NumRegs: [" + t.type.regs.numRegs + "]\n" +
                //"StrRegs: [" + t.type.regs.strRegs + "]\n" +
                "Source Char: " + (t.sourcePlayer?.display.refName ?? "N/A") + "\n" +
                "Item Ref: " + (t.itemRef?.type.ref ?? "N/A") + "\n" +
                "---\n" as string
            ).join("")
        )
        return "Stats printed."
    }

    window.viewTileTrapsAll = () => {
        let count = 0
        getAllTiles().forEach(tile => {
            if(tile.traps.length > 0) console.log(
                tile.traps.map(t => 
                    "Trap #" + (++count) + "\n" +
                    "Ref: " + t.type.ref + "\n" +
                    "TileID: " + tile.tileId + "\n" +
                    "Name: " + t.type.displayName + "\n" +
                    "Durability: " + t.durability + "/" + t.type.startingDurability + "\n" +
                    //"NumRegs: [" + t.type.regs.numRegs + "]\n" +
                    //"StrRegs: [" + t.type.regs.strRegs + "]\n" +
                    "Source Char: " + (t.sourcePlayer?.display.refName ?? "N/A") + "\n" +
                    "Item Ref: " + (t.itemRef?.type.ref ?? "N/A") + "\n" +
                    "---\n" as string
                ).join("")
            )
        })
        return "Stats printed for " + count + " Traps."
    }

    window.volume = (vol: number) => { // ONLY AFFECTS MUSIC
        if(vol > 100 || vol < 0) return "0-100% only."
        musicVolumeModifier.set(vol) 
        return "Volume changed to " + vol + "."
    }
}

declare global {
    interface Window {
        cardEvent: (card: string) => void
        checkEnglishWord: (word: string) => void
        damage: (amount: number, targetRef?: string | number) => void
        debugMode: (toggle: boolean) => void
        discordGamerChatMessage: (str: string) => void
        discordDirectMessage: (str: string, targetRef?: string | number) => void
        dStep: () => void
        giveAllDice: (targetRef?: string | number) => void
        giveAllItems: (targetRef?: string | number, includeLunar?: boolean) => void
        giveItem: (item: ItemTypeRef, targetRef?: string | number) => void
        giveMoney: (amount: number, targetRef?: string | number) => void
        job: (jobRef: JobRef, targetRef?: string | number) => void
        hideOverlays: () => void
        htmlColours: () => void
        minigameScoreUpdate: (amount: number, targetRef?: string | number) => void
        msTileCount: (ms: MapSectionRef) => void
        saveGame: (fileName: string) => void
        sound: (sfx: string, vol?: number, rate?: number) => void
        tileChoiceRNG: () => void
        tp: () => void
        turnEvent: (ref: string) => void
        unhideAllTiles: () => void
        viewActionQueue: () => void
        viewCharacterList: () => void
        viewChoice: () => void
        viewEffects: (targetRef?: string | number) => void
        viewStats: (targetRef?: string | number) => void
        viewTile: (targetTileId?: number) => void
        viewTileTraps: (targetTileId?: number) => void
        viewTileTrapsAll: () => void
        volume: (vol: number) => void
    }
}