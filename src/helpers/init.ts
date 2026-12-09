// SETUP GAME CONTENT

import { ALL_CARDS } from "../constants/cards";
import { createNewPlayer } from "../constants/characters";
import { DICE, DICE_MODIFIERS, type DiceTypeRef} from "../constants/dice";
import { ALL_EVENTS } from "../constants/events";
import { DYNAMIC_MAP_STRUCTURE, PLAYER_LIST, PLAYER_TURN_CYCLES_PER_MINIGAME } from "../constants/game-config";
import { ALL_ITEMS, type ItemTypeRef } from "../constants/items";
import { MAP_SECTION_WEIGHTS, MAP_SECTIONS, type MapSectionRef } from "../constants/map";
import { TILE_TYPES } from "../constants/tiles";
import { characterList, dimensionalMapSectionList, playerTurnsUntilNextMinigame, playingCardDeck, playerTurnQueueCycleTemplate } from "../store/store";
import { MapDimension } from "../types/types";
import { accessDiceReg, accessItemReg } from "./action-utils/action-register-access";
import { tlList_inDimension } from "./action-utils/list-filters";
import { runAction_editCharacterItemList, runAction_effect, runAction_loadReg_newDice, runAction_loadReg_newItem, runAction_trap } from "./actions";
import { getCharFromId } from "./char-utils";
import { registerConsoleCommands } from "./console";
import { initMusic } from "./music";
import { generateDefaultPlayingCardDeck } from "./play-card-utils";
import { multipleElementsFromBalancedList, multipleElementsFromWeightedList, randomShuffleList, randomWholeNumberRange } from "./rng";

// Runs when Start is pressed
export function initGame() {

    // MUSIC
    initMusic() // Initialize the music stack system

    // MAP CONSTRUCTION
    // Choose sections and build map
    const sectionRefs = ['field', ...DYNAMIC_MAP_STRUCTURE, 'stronghold'] as MapSectionRef[]
    const sections = sectionRefs.map(ref => MAP_SECTIONS[ref])

    // Link cross-section tiles
    // Currently this only runs for Overworld. If other dimensions are to have multiple map sections, this needs updating.
    for (let i = 1; i < sections.length; i++) { // i = 1 to start on first random section (avoids very first and last tile of map)
        const prev = sections[i - 1].tileList.at(-1)
        const next = sections[i].tileList[0]
        if (prev && next) {
            prev.nextTiles = [next]
            next.prevTiles = [prev] // Doesn't use push - shouldn't have split paths between map sections.
        }
    }

    // Set to store with other dimensions
    dimensionalMapSectionList.set([
        sections, 
        [MAP_SECTIONS["hell"]], 
        [MAP_SECTIONS["super_hell"]], 
        [MAP_SECTIONS["end"]]
    ])

    // NATURAL TRAPS
    multipleElementsFromBalancedList(tlList_inDimension(MapDimension.overworld).filter(t => !t.type.ref.startsWith("glassBridge")), randomWholeNumberRange(3, 6)).forEach(
        t => runAction_trap("landmine_natural", t)
    )

    // CHARACTERS
    const generateCharList = PLAYER_LIST.map(p => createNewPlayer(p))
    characterList.set(generateCharList) // Start with just the players
    playerTurnQueueCycleTemplate.set(randomShuffleList(generateCharList.map(c => c.charId))) // Initial loop is random

    // TURN CYCLES
    playerTurnsUntilNextMinigame.set((PLAYER_LIST.length * PLAYER_TURN_CYCLES_PER_MINIGAME))

    // STARTER BAGS
    generateCharList.forEach(p => {
        runAction_loadReg_newItem("starter_bag")
        runAction_editCharacterItemList(p, accessItemReg(), false, true)
    })

    // PLAYING CARDS
    playingCardDeck.set(generateDefaultPlayingCardDeck())

    // DEBUG
    registerConsoleCommands() // Allow console commands to be run

    // STATS
    console.log("Odds of at least 1 Dice Modifier:\n" + (Math.round(1000000 * (1 - Object.values(DICE_MODIFIERS).reduce((p, m) => p * (1 - m.chanceInTenThousand / 10000), 1))) / 10000) + "%")
    console.log("Shop Item distribution:\n" + (["common", "uncommon", "rare", "epic", "legendary"]).map(r => `${r}: ${Object.values(ALL_ITEMS).filter(i => i.weightModifier !== 0 && i.rarity === r).length}`).join(", "))
    console.log("Card distribution:\n" + (["blessing", "curse", "cataclysm", "havoc", "voice"]).map(r => `${r}: ${Object.values(ALL_CARDS).filter(i => i.weightModifier !== 0 && i.category === r).length}`).join(", "))
    console.log("Event distribution:\n" + (["global", ...MAP_SECTION_WEIGHTS.map(ms => ms.item)]).map(r => `${r}: ${Object.values(ALL_EVENTS).filter(e => e.mapSection === r).length}`).join(", "))
    console.log("Total Tiles: " + Object.values(TILE_TYPES).length)

    // temp
    /*getCharFromId(1).varianceFactor = 100
    getCharFromId(1).money = 10000
    runAction_loadReg_newItem("ender_pearl", {numRegs: {damage: 0, distance: 1000}})
    runAction_editCharacterItemList(getCharFromId(1), accessItemReg())
    // Give every item EXCEPT Lunar Items
    Object.values(ALL_ITEMS).filter(p => !p.info.name.startsWith("?LUNAR[")).forEach((p) => {
        runAction_loadReg_newItem(p.ref as ItemTypeRef, {}, )//true)
        runAction_editCharacterItemList(getCharFromId(1), accessItemReg(), false, true)
    })
    // NOTE: Stone Flux has a bug where the max health is given twice if in inventory before loading a save
    // This won't be a problem in the base game, but will appear during debug testing.

    // Give every dice
    Object.values(DICE).forEach((p) => {
        runAction_loadReg_newDice(p.ref as DiceTypeRef, "random")//true)
        runAction_loadReg_newItem("dice_random", {}, false, accessDiceReg())
        runAction_editCharacterItemList(getCharFromId(1), accessItemReg(), false, true)
    })*/
}