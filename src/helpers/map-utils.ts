import { get } from "svelte/store"
import { MAP_SECTIONS, type MapSectionRef } from "../constants/map"
import type { GameAction, GameCharacter, Information, MapDimension, MapSectionLayout, RegisterValues, Tile } from "../types/types"
import { characterList, descriptionBoxContents, descriptionBoxExtraLines, descriptionBoxRegisterContext, dimensionalMapSectionList, modifiedTiles, showDescriptionBox } from "../store/store"
import { runAction_trapDurabilityDecrement, runDynamicAction_loadReg_tileInfo, runDynamicAction_loadReg_trapInfo } from "./actions"
import { MAP_STRUCTURE } from "../constants/game-config"

// Map section width
export function getWidthOfMapSection(section: MapSectionLayout, finalSectionPadding: boolean = false) {
    return Math.max(...section.tileList.map(tl => tl.pos.x)) + 110 + (finalSectionPadding ? 500 : 0)
}

export function getWidthOfMapSectionByRef(r: MapSectionRef) {
    const section = MAP_SECTIONS[r]
    return section.tileList[section.tileList.length - 1].pos.x + 110
}

// Tile global position
export function getTileGlobalXPos(tile: Tile) : number {
    // Tile positions are saved relative to the Map Section they are in. 
    // We can get the global position by just adding the widths of all previous sections to the x coordinate.
    let totalWidth = 0
    const mapLayout = get(dimensionalMapSectionList)[getTileDimension(tile)]
    for(let i = 0; i < mapLayout.length; i++) {
        if(mapLayout[i].ref === tile.mapSection) {
            return tile.pos.x + totalWidth
        } else {
            totalWidth += getWidthOfMapSection(mapLayout[i], i == mapLayout.length - 1)
        }
    }
    return 0 // Fallback, should not happen unless a tile that isn't on the current map is being checked.
}

export function tileEuclideanDistance(t1: Tile, t2: Tile) : number {
    if(getTileDimension(t1) != getTileDimension(t2)) {
        //console.log("Tried to compare tiles in different dimensions (" + getTileDimension(t1) + " vs " + getTileDimension(t2) + "), returning 9999999.")
        return 9999999
    }
    const x1 = getTileGlobalXPos(t1)
    const y1 = t1.pos.y
    const x2 = getTileGlobalXPos(t2)
    const y2 = t2.pos.y
    return Math.round(Math.sqrt(((x1 - x2) * (x1 - x2)) + ((y1 - y2) * (y1 - y2))))
}

// Full list of tiles
export function getAllTiles() : Tile[] {
    // Just flattens the dimensional list
    return get(dimensionalMapSectionList).flatMap(sections => sections.flatMap(section => section.tileList))
}

export function getStartingSpawnTile() : Tile {
    return get(dimensionalMapSectionList)[0][0].tileList[0]
}

export function getAllTilesInDimension(d: MapDimension) : Tile[] {
    // Extracts list of tiles from the mapSectionList
    return get(dimensionalMapSectionList)[d].flatMap(section => section.tileList)
}

export function getTileDimension(tile: Tile) : MapDimension {
    return MAP_SECTIONS[tile.mapSection].inDimension
}

export function getTileFromId(id: number) : Tile {
    const tile = get(dimensionalMapSectionList).flat().flatMap(section => section.tileList).find(tile => tile.tileId === id)
    if(tile) return tile
    console.log("getTileFromId received ID " + id + " as input which did not match any existing tiles. Returning Spawn Tile as failsafe.")
    return get(dimensionalMapSectionList)[0][0].tileList[0]
}

// Id of tile within mapsection - helpful when building new sections
export function getTileLocalId(tile: Tile) : number {
    const tileZero = getAllTiles().filter(t => t.mapSection === tile.mapSection)[0]
    return tile.tileId - tileZero.tileId
}

// Get all tile actions
export function getTilePassingActions(tile: Tile) : GameAction[] {
    const trapActionList: GameAction[] = [];
    tile.traps.forEach(trap => {
        if(trap.type.actionsOnPassing && trap.type.actionsOnPassing.length > 0) {
            trapActionList.push(() => runDynamicAction_loadReg_trapInfo(trap))
            trapActionList.push(() => runAction_trapDurabilityDecrement(trap))
            trapActionList.push(...(trap.type.actionsOnPassing ?? []))
        }
    })

    const tileActionList = [
        () => runDynamicAction_loadReg_tileInfo(tile),
        ...(tile.type.actionsOnPassing ?? [])
    ]

    return [...trapActionList, ...tileActionList] 
}

export function getTileLandActions(tile: Tile) : GameAction[] {
    const trapActionList: GameAction[] = [];
    tile.traps.forEach(trap => {
        if(trap.type.actionsOnLand && trap.type.actionsOnLand.length > 0) {
            trapActionList.push(() => runDynamicAction_loadReg_trapInfo(trap))
            trapActionList.push(() => runAction_trapDurabilityDecrement(trap))
            trapActionList.push(...(trap.type.actionsOnLand ?? []))
        }
    })

    const tileActionList = [
        () => runDynamicAction_loadReg_tileInfo(tile),
        ...tile.type.actionsOnLand
    ]

    return [...trapActionList, ...tileActionList] 
}

// Return a list of chars on a Tile
export function getCharsOnTile(tile: Tile) : GameCharacter[] {
    return get(characterList).filter(c => c.onTile == tile)
}

// Description Box
export function showDescription(info: Information, regs?: RegisterValues) {
    descriptionBoxContents.set(info)
    if(regs) descriptionBoxRegisterContext.set(regs)
    descriptionBoxExtraLines.set([
        ...(info.description.includes("Corrupt") ? ["?CORRUPT[Corrupted] Items -> Numeric values are randomised where possible."] : []),
        ...(info.description.includes("ETu") ? ["?DIST[ETu] -> Euclidean Tile units."] : []),
        ...(info.description.includes("TRUE random") ? ["?YOGG[TRUE random] -> The randomised selection process ignores any rarity or weighting, giving an equal chance for any outcome."] : []),
    ])
    showDescriptionBox.set(true)
}

export function hideDescription() {
    showDescriptionBox.set(false)
}

// For saves
export function markTileAsModified(tile: Tile) {
    // Prevents this from running on tiles not actually in the map
    if(![...MAP_STRUCTURE, "field", "stronghold", "hell", "super_hell", "end"].includes(tile.mapSection)) return
    if(!get(modifiedTiles).includes(tile)) modifiedTiles.update(l => [...l, tile])
}