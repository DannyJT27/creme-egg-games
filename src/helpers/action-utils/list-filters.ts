// Filtered Character List Generators - Act as building blocks for hyperspecific conditions

import { get } from "svelte/store"
import { characterList } from "../../store/store"
import type { GameCharacter, MapDimension, Tile } from "../../types/types"
import { getAllTiles, getTileDimension, getTileGlobalXPos, tileEuclideanDistance } from "../map-utils"
import { charCanGetItems, isCharsCurrentTurn } from "../char-utils"
import { randomShuffleList } from "../rng"
import type { MapSectionRef } from "../../constants/map"

// CHLIST - LIST OF CHARACTERS

// Filters

// All characters on a tile
export function chList_onTile(tile: Tile, condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (ch.onTile == tile)
    )
}

// All characters on a tile featured within a list of tiles
export function chList_inTileList(tiles: Tile[], condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (tiles.includes(ch.onTile))
    )
}

// All characters within a euclidean distance of a tile
export function chList_withinDist(tile: Tile, dist: number, condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (tileEuclideanDistance(ch.onTile, tile) <= dist)
    )
}

// All characters with a global xPos greater than a value (NOT >=)
export function chList_xPosGreaterThan(val: number, condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (getTileGlobalXPos(ch.onTile) > val)
    )
}

// All players
export function chList_players(condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (ch.player)
    )
}

// Remove current turn player
export function chList_notThisTurn(condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (!isCharsCurrentTurn(ch))
    )
}

// All alive characters
export function chList_alive(condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (ch.currentHealth > 0)
    )
}

// Remove specific character
export function chList_notChar(char: GameCharacter, condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (ch != char)
    )
}

// In specific dimension
export function chList_inDimension(dimension: MapDimension, condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (getTileDimension(ch.onTile) == dimension)
    )
}

// Remove specific character
export function chList_hasInventorySpace(condCheck: boolean = true, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.filter(ch => condCheck == // Condition below
        (charCanGetItems(ch))
    )
}

// Sorts

// Furthest x position
export function chListSort_furthest(prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
return prevList.sort((a, b) => 
        getTileGlobalXPos(b.onTile) - getTileGlobalXPos(a.onTile)
    )
}

// Most money
export function chListSort_money(prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.sort((a, b) => 
        b.money - a.money
    )
}

// Switch to ascending order instead (least first)
export function chListSort_reverseOrder(prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return prevList.reverse()
}

// Randomised order function to make it more fair for duplicate results
export function chListSort_randomise(prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return randomShuffleList(prevList)
}

// Joins

// Adds a character to the end of the list
export function chListJoin_addChar(char: GameCharacter, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    return [...prevList, ...[char]]
}

// Joins two lists
export function chListJoin_twoLists(list1: GameCharacter[] = get(characterList), list2: GameCharacter[] = []) : GameCharacter[] {
    return [...list1, ...list2]
}

// Wrapper Templates
export function chListTemplate_aliveNearToChar(char: GameCharacter, dist: number, includeChar: boolean = false, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    const withChar = chList_withinDist(char.onTile, dist, true, 
                chList_inDimension(getTileDimension(char.onTile), true, 
                    chList_alive(true, prevList)))
    return includeChar ? withChar : chList_notChar(char, true, withChar)

}

export function chListTemplate_aliveOnCharsTile(char: GameCharacter, includeChar: boolean = false, prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    const withChar = chList_onTile(char.onTile, true, 
                    chList_alive(true, prevList))
    return includeChar ? withChar : chList_notChar(char, true, withChar)

}

// Extra

// Debug
export function chListPrintDebug(prevList: GameCharacter[] = get(characterList)) : GameCharacter[] {
    console.log("chList of " + prevList.length + " items: " + prevList.map(c => c.display.displayName).join(", "))
    return prevList
}


// TLLIST - LIST OF TILES

// Filters

// All tiles of a specific type (Acyclic)
export function tlList_type(type: string, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (tl.type.ref === type)
    )
}

// Remove individual tile
export function tlList_notTile(tile: Tile, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (tl !== tile)
    )
}

// All tiles in a dimension
export function tlList_inDimension(dimension: MapDimension, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (getTileDimension(tl) === dimension)
    )
}

// All tiles within a euclidean distance of a tile
export function tlList_withinDist(tile: Tile, dist: number, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (tileEuclideanDistance(tl, tile) <= dist)
    )
}

// All tiles with an xPos greater than a tile
export function tlList_xPosGreaterThan(tile: Tile, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (getTileGlobalXPos(tl) > getTileGlobalXPos(tile))
    )
}

// All tiles with an xPos greater than a value
export function tlList_xPosGreaterThanValue(val: number, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (getTileGlobalXPos(tl) > val)
    )
}

// All tiles that are next from a Tile
export function tlList_next(tile: Tile, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (tile.nextTiles.includes(tl))
    )
}

// All tiles that are previous from a Tile
export function tlList_prev(tile: Tile, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (tile.prevTiles.includes(tl))
    )
}

// All tiles that are next or previous from a Tile
export function tlList_adjacent(tile: Tile, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (tile.nextTiles.includes(tl) || tile.prevTiles.includes(tl))
    )
}

// All tiles within a mapSection
export function tlList_mapSection(mapSection: MapSectionRef, condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (tl.mapSection === mapSection)
    )
}

// All tiles with a character on it
export function tlList_hasChar(condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        (get(characterList).some((ch: GameCharacter) => ch.onTile === tl))
    )
}

// All tiles that are unlocked
export function tlList_unlocked(condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        !tl.locked
    )
}

// All dance tiles
export function tlList_dance(condCheck: boolean = true, prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.filter(tl => condCheck == // Condition below
        tl.type.ref.includes("dance_")
    )
}


// Sorts

// Furthest x position
export function tlListSort_furthest(prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.sort((a, b) => 
        getTileGlobalXPos(b) - getTileGlobalXPos(a)
    )
}

// Switch to ascending order instead (least first)
export function tlListSort_reverseOrder(prevList: Tile[] = getAllTiles()) : Tile[] {
    return prevList.reverse()
}

// Randomised order function
export function tlListSort_randomise(prevList: Tile[] = getAllTiles()) : Tile[] {
    return randomShuffleList(prevList)
}


// Joins

// Adds a tile to the end of the list
export function tlListJoin_addTile(tile: Tile, prevList: Tile[] = getAllTiles()) : Tile[] {
    return [...prevList, ...[tile]]
}

// Joins two lists
export function tlListJoin_twoLists(list1: Tile[] = getAllTiles(), list2: Tile[] = []) : Tile[] {
    return [...list1, ...list2]
}

// Extra

// Debug
export function tlListPrintDebug(prevList: Tile[] = getAllTiles()) : Tile[] {
    console.log("tlList of " + prevList.length + " items: " + prevList.map(c => c.tileId).join(", "))
    return prevList
}