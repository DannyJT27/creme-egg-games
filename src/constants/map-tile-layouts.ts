import { markTileAsModified } from "../helpers/map-utils"
import { coinFlipBoolean, hitChance } from "../helpers/rng"
import { type Position, type Tile } from "../types/types"
import type { MapSectionRef } from "./map"
import { TILE_TYPES, tileGenerationActions, type TileTypeRef } from "./tiles"

const DEFAULT_TILE_DIST = 125 // Maybe don't change this...

// 1 Tile Unit is equal to DEFAULT_TILE_DIST
export function tileUnitsToDist(tu: number) : number {return tu * DEFAULT_TILE_DIST}
export function distToTileUnits(d: number) : number {return d / DEFAULT_TILE_DIST}

function getRelativePosition(prevTile: Tile, dir: number, dist?: number): Position {
    const rad = (dir ?? 0) * (Math.PI / 180)
    const diagonalMult = 0.414
    const bonus = diagonalMult * Math.abs(Math.sin(2 * rad)) * diagonalMult * Math.abs(Math.sin(2 * rad)) // Extra distance on diagonal gaps
    return {
        x: Math.round(prevTile.pos.x + Math.cos(rad) * ((dist ?? DEFAULT_TILE_DIST) * (1 + bonus))),
        y: Math.round(prevTile.pos.y + Math.sin(rad) * ((dist ?? DEFAULT_TILE_DIST) * (1 + bonus))),
    }
}

// Helper functions for map section construction
// Wrapper tile creation
let id = 0
function newTile(tileType: TileTypeRef, position: Position, ms: string, lock: boolean = false, prelabelModified: boolean = false): Tile {
    const tile = {
        tileId: ++id,
        type: TILE_TYPES[tileType],
        mapSection: ms as MapSectionRef,
        pos: position,
        regs: TILE_TYPES[tileType].baseRegs,
        locked: lock,
        traps: [],
        nextTiles: [],
        prevTiles: [],
    } as Tile

    if(prelabelModified) markTileAsModified(tile)

    // Some tiles have special case actions that need to be run when generated, but these shouldn't be handled here.
    // The tile is fed through the tileGenerationActions method found within tiles.ts
    return tileGenerationActions(tile)
}

// Getter for most recently created tile
function mostRecentTile(ls: Tile[]) : Tile {
    return ls[ls.length - 1]
}

function linkTiles(prev: Tile, next: Tile) {
    if(!prev.nextTiles.includes(next)) prev.nextTiles.push(next)
    if(!next.prevTiles.includes(prev)) next.prevTiles.push(prev)
}

// First tile in map section
function startingTile(tile: Tile, ls: Tile[]) {
    // No prev assignment - this is done once the sections are joined
    // Assumes fixed distance input
    ls.push(tile)
}

// Single tile
function addTile(tile: Tile, ls: Tile[], prevTile: Tile = mostRecentTile(ls)) {
    linkTiles(prevTile, tile) // Link with previous tile
    if(tile.pos.dir != null) {tile.pos = getRelativePosition(prevTile, tile.pos.dir, tile.pos.dist)}
    ls.push(tile) // Add to list
}

// Single path - loop of joining tiles normally
function addLineOfTiles(initTile: Tile, newTiles: Tile[], finalTile: Tile | null, ls: Tile[]) {
    addTile(newTiles[0], ls, initTile) // Join the first tile of the path to initTile
    newTiles.slice(1).forEach(tile => { // Build path of tiles
        addTile(tile, ls)
    })
    if(finalTile) linkTiles(newTiles[newTiles.length - 1], finalTile) // Join end of path to specified finalTile if needed
}


const funcs: Record<string, Tile[]> = {
    // Core points of overworld
    "field":        buildMapSection_field(),
    "stronghold":   buildMapSection_stronghold(),

    // Potential MapSections in overworld
    "backrooms":    buildMapSection_backrooms(),
    "casino":       buildMapSection_casino(),
    "dance":        buildMapSection_dance(),
    "desert":       buildMapSection_desert(),
    "glass":        buildMapSection_glass(),
    "twilight":     buildMapSection_twilight(),

    // Other Dimensions
    "hell":         buildMapSection_hell(),
    "super_hell":   buildMapSection_superHell(),
    "end":          buildMapSection_end(),

    // Debug
    "all_tiles":    buildMapSection_allTiles(),
}

export function buildMapSection(arg: string): Tile[] { // Export function for map.ts
    if (!funcs[arg]) console.error("MapSection argument " + arg + " did not return a Tile List. Needs fixing now.")
    return funcs[arg] ?? []
}

// Each of these functions construct a specific map section template using the helper functions above
// A tile with x:0,y:0, uses RELATIVE positioning, making use of dir and a distance to move from the previous tile

function buildMapSection_field(): Tile[] {
    const ms = "field"
    const tl = [] as Tile[] // Full Tile List

    // Theme: Starting area, should be "lightweight" to introduce people to the game
    startingTile(newTile('startSpawnPoint', {x: 500, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('empty', {x:0,y:0, dir: 2}, ms),
        newTile('empty', {x:0,y:0, dir: 5}, ms),
        newTile('empty', {x:0,y:0, dir: 2}, ms),
        newTile('empty', {x:0,y:0, dir: 0}, ms),
        newTile('empty', {x:0,y:0, dir: -3}, ms),
        newTile('empty', {x:0,y:0, dir: -8}, ms),
        newTile('job', {x:0,y:0, dir: -15}, ms),
        newTile('money_small', {x:0,y:0, dir: -8}, ms),
        newTile('empty', {x:0,y:0, dir: -3}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: 1}, ms),
        newTile('money_small', {x:0,y:0, dir: 6}, ms),
        newTile('curseCard', {x:0,y:0, dir: 18}, ms),
        newTile('money_small', {x:0,y:0, dir: 36}, ms),
        newTile('empty', {x:0,y:0, dir: 45}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: 36}, ms),
        newTile('plusMinus_4', {x:0,y:0, dir: 18}, ms),
        newTile('empty', {x:0,y:0, dir: 6}, ms),
        newTile('damage_small', {x:0,y:0, dir: -20}, ms),
        newTile('empty', {x:0,y:0, dir: -70}, ms),
        newTile('minigame_solo', {x:0,y:0, dir: -110}, ms),
        newTile('item_box', {x:0,y:0, dir: -95}, ms),
        newTile('empty', {x:0,y:0, dir: -65}, ms),
    ], null, tl)

    addLineOfTiles(tl[13], [
        newTile('death', {x:0,y:0, dir: -30, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('damage_small', {x:0,y:0, dir: -15, dist: DEFAULT_TILE_DIST * 1.2}, ms),
        newTile('death', {x:0,y:0, dir: -14, dist: DEFAULT_TILE_DIST * 1.2}, ms),
    ], tl[21], tl)

    addLineOfTiles(tl[22], [
        newTile('money_large', {x:0,y:0, dir: -30}, ms),
        newTile('money_small', {x:0,y:0, dir: -5}, ms),
        newTile('blessingCard', {x:0,y:0, dir: 25}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: 35}, ms),
        newTile('heal_small', {x:0,y:0, dir: 30}, ms),
        newTile('empty', {x:0,y:0, dir: 28}, ms),
    ], null, tl)

    addLineOfTiles(tl[18], [
        newTile('death', {x:0,y:0, dir: -10, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('voice', {x:0,y:0, dir: -10, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('curseCard', {x:0,y:0, dir: -15, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('death', {x:0,y:0, dir: -20, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('booster', {x:0,y:0, dir: -35}, ms),
    ], tl[31], tl)

    addLineOfTiles(tl[31], [
        newTile('empty', {x:0,y:0, dir: -15}, ms),
        newTile('empty', {x:0,y:0, dir: -2}, ms),
        newTile('heal_large', {x:0,y:0, dir: 10}, ms),
    ], null, tl)

    addTile(newTile('empty', {x: 4000, y: 380}, ms), tl) // Final tile

    return tl
}

function buildMapSection_stronghold(): Tile[] {
    const ms = "stronghold"
    const tl = [] as Tile[] // Full Tile List

    const FILLED_CHANCE = 0.2

    startingTile(newTile('spawnPoint', {x: 20, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('empty', {x:0,y:0, dir: 0}, ms),
        newTile('empty', {x:0,y:0, dir: 0}, ms),
        newTile('empty', {x:0,y:0, dir: 0}, ms),
        newTile('empty', {x:0,y:0, dir: 0}, ms),
        newTile('empty', {x:0,y:0, dir: 0}, ms),
        newTile('empty', {x:0,y:0, dir: 0}, ms),

        // Portal frame
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 90, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 45, dist: DEFAULT_TILE_DIST * 1.2}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: -45, dist: DEFAULT_TILE_DIST * 1.2}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: -90, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: -90, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: -135, dist: DEFAULT_TILE_DIST * 1.2}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 180, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 180, dist: DEFAULT_TILE_DIST * 1.1}, ms, true, true),
        newTile(hitChance(FILLED_CHANCE) ? 'endFrame_full' : 'endFrame_empty', {x:0,y:0, dir: 135, dist: DEFAULT_TILE_DIST * 1.2}, ms, true, true),
    ], null, tl)

    linkTiles(mostRecentTile(tl), tl[7])

    addTile(newTile('portal_end', {x: 1170, y: 400}, ms, true), tl, tl[7]) // Final tile

    linkTiles(mostRecentTile(tl), tl[13])

    return tl
}

// Random map sections

function buildMapSection_backrooms(): Tile[] {
    const ms = "backrooms"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint', {x: 20, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('evolution', {x:0,y:0, dir: 0}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 0}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 0}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 0}, ms),
        newTile('curseCard', {x:0,y:0, dir: 0}, ms),
        newTile('damage_small', {x:0,y:0, dir: 0}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 0}, ms),
        newTile('chaos_small', {x:0,y:0, dir: 0}, ms),
    ], null, tl)

    // Upwards path
    addLineOfTiles(tl[4], [
        newTile('backroomEmpty', {x:0,y:0, dir: 90}, ms),
        newTile('money_large', {x:0,y:0, dir: 90}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 90}, ms),
        newTile('booster', {x:0,y:0, dir: 90}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 90}, ms),
        newTile('empty', {x:0,y:0, dir: 90}, ms, true), // Offscreen
        newTile('backroomEmpty', {x: 1273, y: 1009}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: -90}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: -90}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: -90}, ms),
        newTile('acupuncture', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.07}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.07}, ms),
    ], null, tl)

    // partial X path
    addLineOfTiles(tl[8], [
        newTile('item_box_corrupt', {x:0,y:0, dir: -45}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: -45}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: -45}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: -45}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: -45}, ms),
        newTile('empty', {x:0,y:0, dir: -45}, ms, true), // Offscreen
        newTile('empty', {x:916,y:-120}, ms, true), // Offscreen
        newTile('backroomEmpty', {x:0,y:0, dir:45}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir:45}, ms),
    ], null, tl)

    linkTiles(tl[29], tl[22])

    // continue X path
    addLineOfTiles(tl[22], [
        newTile('rollRandom_noEmpty', {x:0,y:0, dir:45}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir:45}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir:45}, ms),
        newTile('spawnPoint', {x: 1670, y: 634}, ms, true),
        newTile('payout_large', {x:0,y:0, dir:45, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('booster', {x:0,y:0, dir:45, dist: DEFAULT_TILE_DIST * 1.2}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir:45, dist: DEFAULT_TILE_DIST * 1.2}, ms),
        newTile('empty', {x:0,y:0, dir:45, dist: DEFAULT_TILE_DIST * 1.2}, ms, true), // Offscreen
    ], null, tl)

    linkTiles(tl[20], tl[33])
    linkTiles(mostRecentTile(tl), tl[14]) // Weird backwards offscreen movement

    // This line below is for an edgecase with off-screen tiles, preventing a choice from being prompted for unclickable options
    tl[14].prevTiles = [tl[14].prevTiles[0]] // Deletes the second option

    // Pyramid "Memory"
    addLineOfTiles(tl[33], [
        newTile('sand', {x:0,y:0, dir:-15}, ms),
        newTile('sand', {x:0,y:0, dir:-17}, ms),
        newTile('sand', {x:0,y:0, dir:-19}, ms),
        newTile('sand', {x:0,y:0, dir:-22}, ms),
        newTile('minus_3', {x:0,y:0, dir:-26}, ms),
        newTile('sand', {x:0,y:0, dir:-31}, ms),
        newTile('minus_3', {x:0,y:0, dir:-37}, ms),
        newTile('sand', {x:0,y:0, dir:-44, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('booster', {x:0,y:0, dir:-52, dist: DEFAULT_TILE_DIST * 1.2}, ms),
        newTile('empty', {x:0,y:0, dir:-61, dist: DEFAULT_TILE_DIST * 1.3}, ms),
    ], null, tl)

    addLineOfTiles(tl[39], [
        newTile('pyramid', {x:0,y:0, dir: -80, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: -70, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: -70, dist: 110}, ms),
        newTile('pyramidTop', {x:0,y:0, dir: -55, dist: 125}, ms),
        newTile('pyramid', {x:0,y:0, dir: 20, dist: 130}, ms),
        newTile('pyramid', {x:0,y:0, dir: 37, dist: 110}, ms),
    ], tl[43], tl)

    // Vertical Walkway
    addLineOfTiles(tl[46], [
        newTile('backroomEmpty', {x:0,y:0, dir: -68, dist: DEFAULT_TILE_DIST * 1.2}, ms, true), // Offscreen
        newTile('backroomEmpty', {x:2480,y:-130}, ms, true), // Offscreen
        newTile('backroomEmpty', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('chaos_large', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('cataclysmCard', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('spawnPoint', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms, true),
        newTile('backroomEmpty', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('booster', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.15}, ms),
        newTile('empty', {x:0,y:0, dir:90, dist: DEFAULT_TILE_DIST * 1.1}, ms, true), // Offscreen
    ], null, tl)

    // Field "Memory"
    addLineOfTiles(mostRecentTile(tl), [
        newTile('empty', {x:2800,y:1153}, ms, true), // Offscreen
        newTile('empty', {x:0,y:0, dir: -68}, ms),
        newTile('job', {x:0,y:0, dir: -75}, ms),
        newTile('money_small', {x:0,y:0, dir: -68}, ms),
        newTile('empty', {x:0,y:0, dir: -63}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: -59}, ms),
        newTile('money_small', {x:0,y:0, dir: -54}, ms),
        newTile('curseCard', {x:0,y:0, dir: -42}, ms),
        newTile('money_small', {x:0,y:0, dir: -24}, ms),
        // Back to backrooms style
        newTile('backroomEmpty', {x:0,y:0, dir: -23, dist: DEFAULT_TILE_DIST * 1.2}, ms),
        newTile('item_box_corrupt', {x:0,y:0, dir: 90, dist: DEFAULT_TILE_DIST * 1.05}, ms),
        newTile('booster_large', {x:0,y:0, dir: 90, dist: DEFAULT_TILE_DIST * 1.05}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 90, dist: DEFAULT_TILE_DIST * 1.05}, ms),
    ], null, tl)

    addLineOfTiles(tl[60], [
        newTile('backroomEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.06}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.06}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.06}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.06}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.06}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.06}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.06}, ms),
    ], tl[77], tl)

    addLineOfTiles(tl[77], [
        newTile('backroomEmpty', {x:0,y:0, dir: -20, dist: DEFAULT_TILE_DIST * 1.2}, ms),
        newTile('backroomEmpty', {x:0,y:0, dir: -20, dist: DEFAULT_TILE_DIST * 1.2}, ms),
    ], null, tl)

    addTile(newTile('backroomEmpty', {x: 3994, y: 425}, ms), tl) // Final tile

    return tl
}

function buildMapSection_casino(): Tile[] {
    const ms = "casino"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint', {x: 20, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('evolution', {x:0,y:0, dir: 2}, ms),
        newTile('chaos_small', {x:0,y:0, dir: 2}, ms),
        newTile('lose_money_large', {x:0,y:0, dir: -3}, ms),
        newTile('lose_money_small', {x:0,y:0, dir: -8}, ms),
        newTile('payout_small', {x:0,y:0, dir: 2}, ms),
        newTile('casino_floor', {x:0,y:0, dir: 5}, ms),
    ], null, tl)

    // Split paths
    addLineOfTiles(tl[6], [
        newTile('item_box', {x:0,y:0, dir: 60}, ms),
        newTile('compulsionShrine', {x:0,y:0, dir: 32}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: 12}, ms),
        newTile('casino_floor', {x:0,y:0, dir: 1}, ms),
        newTile('money_small', {x:0,y:0, dir: 0}, ms),
        newTile('investment', {x:0,y:0, dir: 0}, ms),
        newTile('money_small', {x:0,y:0, dir: 0}, ms),
        newTile('casino_floor', {x:0,y:0, dir: 0}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: -1}, ms),
        newTile('chaos_large', {x:0,y:0, dir: -12}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: -32}, ms, false, true),
        newTile('minigame_gamble', {x:0,y:0, dir: -60}, ms),
    ], null, tl)

    addLineOfTiles(tl[6], [
        newTile('item_box', {x:0,y:0, dir: -60}, ms),
        newTile('chanceShrine', {x:0,y:0, dir: -32}, ms),
        newTile('money_large', {x:0,y:0, dir: -12}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: -1}, ms),
        newTile('casino_floor', {x:0,y:0, dir: 0}, ms),
        newTile('mysteryCard', {x:0,y:0, dir: 0}, ms),
        newTile('casino_floor', {x:0,y:0, dir: 0}, ms),
        newTile('plusMinus_2', {x:0,y:0, dir: 0}, ms),
        newTile('money_large', {x:0,y:0, dir: 1}, ms),
        newTile('chaos_large', {x:0,y:0, dir: 12}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: 32}, ms, false, true),
    ], tl[18], tl)

    addLineOfTiles(tl[6], [
        newTile('item_box', {x:0,y:0, dir: 0}, ms),
        newTile('bloodShrine', {x:0,y:0, dir: 0}, ms),
        newTile('whirlpool', {x:0,y:0, dir: 0}, ms),
        newTile('casino_floor', {x:0,y:0, dir: 0}, ms),
        newTile('acupuncture', {x:0,y:0, dir: 0}, ms),
        newTile('balatro', {x:0,y:0, dir: 0}, ms),
        newTile('casino_floor', {x:0,y:0, dir: 0}, ms),
        newTile('whirlpool', {x:0,y:0, dir: 0}, ms),
        newTile('chaos_small', {x:0,y:0, dir: 0}, ms),
        newTile('rollRandom_noEmpty', {x:0,y:0, dir: 0}, ms, false, true),
    ], tl[18], tl)

    addLineOfTiles(tl[18], [
        newTile('casino_floor', {x:0,y:0, dir: 3}, ms),
        newTile('hydrate_large', {x:0,y:0, dir: 11}, ms),
        newTile('spawnPoint', {x:0,y:0, dir: 2}, ms, true),
        newTile('jumppad_forward', {x:0,y:0, dir: -6}, ms),
        newTile('mysteryCard', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.25}, ms),
    ], null, tl)

    // Need a line break here in order to connect circle
    addLineOfTiles(mostRecentTile(tl), [
        newTile('payout_small', {x:0,y:0, dir: 75, dist: 110}, ms),
        newTile('booster', {x:0,y:0, dir: 60, dist: 110}, ms),
        newTile('item_box', {x:0,y:0, dir: 45, dist: 110}, ms),
        newTile('payout_small', {x:0,y:0, dir: 30, dist: 110}, ms),
        newTile('hydrate_small', {x:0,y:0, dir: 10, dist: 110}, ms),
        newTile('payout_small', {x:0,y:0, dir: -10, dist: 110}, ms),
        newTile('dropOfChaos', {x:0,y:0, dir: -30, dist: 110}, ms),
        newTile('lose_money_large', {x:0,y:0, dir: -45, dist: 110}, ms),
        newTile('payout_small', {x:0,y:0, dir: -60, dist: 110}, ms),
        newTile('mysteryCard', {x:0,y:0, dir: -75, dist: 110}, ms),
        newTile('payout_small', {x:0,y:0, dir: -105, dist: 110}, ms),
        newTile('booster', {x:0,y:0, dir: -120, dist: 110}, ms),
        newTile('item_box', {x:0,y:0, dir: -135, dist: 110}, ms),
        newTile('payout_small', {x:0,y:0, dir: -150, dist: 110}, ms),
        newTile('hydrate_small', {x:0,y:0, dir: -170, dist: 110}, ms),
        newTile('payout_small', {x:0,y:0, dir: 170, dist: 110}, ms),
        newTile('dropOfChaos', {x:0,y:0, dir: 150, dist: 110}, ms),
        newTile('lose_money_large', {x:0,y:0, dir: 135, dist: 110}, ms),
        newTile('payout_small', {x:0,y:0, dir: 120, dist: 110}, ms),
    ], tl[44], tl)

    addLineOfTiles(tl[54], [
        newTile('casino_floor', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.18}, ms),
        newTile('voice', {x:0,y:0, dir: -3, dist: DEFAULT_TILE_DIST * 1.11}, ms),
        newTile('payout_small', {x:0,y:0, dir: -2, dist: DEFAULT_TILE_DIST * 1.05}, ms),
    ], null, tl)

    addTile(newTile('casino_floor', {x: 4170, y: 405}, ms), tl) // Final tile

    return tl
}

function buildMapSection_dance(): Tile[] {
    const ms = "dance"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint', {x: 20, y: 400}, ms, true), tl)

    addLineOfTiles(tl[54], [
        newTile('booster', {x:0,y:0, dir: 8}, ms),
        newTile('empty', {x:0,y:0, dir: 12}, ms),
        newTile('empty', {x:0,y:0, dir: 9}, ms),
    ], null, tl)

    // Dance Floor part 1
    // Sec1 Upper Line
    addLineOfTiles(mostRecentTile(tl), [
        newTile('dance_floorRandom', {x:0,y:0, dir: 30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], null, tl)
    // Sec2 Upper Line
    addLineOfTiles(mostRecentTile(tl), [
        newTile('dance_floorRandom', {x:0,y:0, dir: 30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], null, tl)
    // Sec3 Upper Line
    addLineOfTiles(mostRecentTile(tl), [
        newTile('dance_floorRandom', {x:0,y:0, dir: -30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], null, tl)
    // Sec1 Lower Line
    addLineOfTiles(tl[3], [
        newTile('dance_floorRandom', {x:0,y:0, dir: -30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], null, tl)
    // Sec2 Lower Line
    addLineOfTiles(mostRecentTile(tl), [
        newTile('dance_floorRandom', {x:0,y:0, dir: -30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], null, tl)
    // Sec3 Lower Line
    addLineOfTiles(mostRecentTile(tl), [
        newTile('dance_floorRandom', {x:0,y:0, dir: 30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], null, tl)
    // Sec2 Middle Line
    addLineOfTiles(tl[7], [
        newTile('dance_floorRandom', {x:0,y:0, dir: -30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], tl[12], tl)
    // Join Sec1Lower and Sec3Lower
    linkTiles(tl[19], tl[28])
    linkTiles(tl[31], tl[24])
    
    addLineOfTiles(tl[15], [
        newTile('minus_7', {x:0,y:0, dir: -30, dist: DEFAULT_TILE_DIST * 1.1}, ms),
        newTile('spawnPoint', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms, true),
        newTile('booster', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], null, tl)
    linkTiles(tl[27], tl[32])

    // Dance Floor part 2
    // /\\/ line
    addLineOfTiles(mostRecentTile(tl), [
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
    ], null, tl)

    // Larger \/
    addLineOfTiles(tl[34], [
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
    ], tl[42], tl)

    // Smaller /\
    addLineOfTiles(tl[42], [
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
    ], null, tl)

    // Larger square x: \ line
    addLineOfTiles(tl[36], [
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
    ], tl[51], tl)

    // Larger square x: / line
    addLineOfTiles(tl[47], [
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
    ], tl[57], tl)
    addLineOfTiles(tl[57], [
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
    ], tl[40], tl)

    // Upper Middle ^ Spike
    addLineOfTiles(tl[40], [
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
    ], tl[54], tl)

    // Lower Middle v Spike
    addLineOfTiles(tl[51], [
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: -45}, ms),
        newTile('dance_floorRandom', {x:0,y:0, dir: 45}, ms),
    ], tl[44], tl)

    addLineOfTiles(tl[45], [
        newTile('payout_large', {x:0,y:0, dir: 45}, ms),
        newTile('minus_7', {x:0,y:0, dir: -10}, ms),
    ], null, tl)

    linkTiles(tl[55], tl[67]) // Dance floor to final segment

    addTile(newTile('empty', {x: 3950, y: 414}, ms), tl) // Final tile

    return tl
}

function buildMapSection_desert(): Tile[] {
    const ms = "desert"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint', {x: 20, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('evolution', {x:0,y:0, dir: -2}, ms),
        newTile('sand', {x:0,y:0, dir: -7}, ms),
        newTile('chanceShrine', {x:0,y:0, dir: -15}, ms),
        newTile('sand', {x:0,y:0, dir: -19}, ms),
        newTile('minus_3', {x:0,y:0, dir: -24}, ms),
        newTile('sand', {x:0,y:0, dir: -22}, ms),
        newTile('minus_3', {x:0,y:0, dir: -17}, ms),
        newTile('booster_large', {x:0,y:0, dir: -11}, ms),
        newTile('hydrate_small', {x:0,y:0, dir: 1}, ms),
    ], null, tl)

    // Pyramid
    addLineOfTiles(mostRecentTile(tl), [
        newTile('pyramid', {x:0,y:0, dir: 9, dist: 130}, ms),
        newTile('pyramid', {x:0,y:0, dir: 45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: 45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: 45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: 45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: 45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: 45, dist: 110}, ms),
        newTile('pyramidTop', {x:0,y:0, dir: 30, dist: 130}, ms),
        newTile('pyramid', {x:0,y:0, dir: -30, dist: 130}, ms),
        newTile('pyramid', {x:0,y:0, dir: -45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: -45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: -45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: -45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: -45, dist: 110}, ms),
        newTile('pyramid', {x:0,y:0, dir: -45, dist: 110}, ms),
    ], null, tl)

    addLineOfTiles(tl[14], [
        newTile('death', {x:0,y:0, dir: -70, dist: DEFAULT_TILE_DIST * 0.9}, ms),
        newTile('cataclysmCard', {x:0,y:0, dir: -65, dist: DEFAULT_TILE_DIST * 0.9}, ms),
        newTile('death', {x:0,y:0, dir: -45, dist: DEFAULT_TILE_DIST * 0.9}, ms),
        newTile('portal_hell', {x:0,y:0, dir: -25}, ms),
        newTile('money_massive', {x:0,y:0, dir: -5, dist: DEFAULT_TILE_DIST * 0.9}, ms),
        newTile('blessingCard', {x:0,y:0, dir: 4, dist: DEFAULT_TILE_DIST * 0.92}, ms),
        newTile('money_massive', {x:0,y:0, dir: 6, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('halt', {x:0,y:0, dir: 7, dist: DEFAULT_TILE_DIST * 0.95}, ms),
    ], tl[23], tl)

    addLineOfTiles(tl[24], [
        newTile('spawnPoint', {x:0,y:0, dir: 12}, ms, true),
        newTile('chaos_small', {x:0,y:0, dir: 30}, ms),
        newTile('sand', {x:0,y:0, dir: 51}, ms),
        newTile('sand', {x:0,y:0, dir: 32}, ms),
        newTile('minus_3', {x:0,y:0, dir: 15}, ms),
        newTile('sand', {x:0,y:0, dir: -4}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -8}, ms),
    ], null, tl)

    // Minefield
    addLineOfTiles(mostRecentTile(tl), [
        newTile('desert_minefield', {x:0,y:0, dir: 8}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 15}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 12}, ms),
        newTile('sand', {x:0,y:0, dir: 6}, ms),
        newTile('whirlpool', {x:0,y:0, dir: -1}, ms),
        newTile('sand', {x:0,y:0, dir: -8}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -20}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -25}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -18}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -6}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 5}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 8}, ms),
        newTile('sand', {x:0,y:0, dir: 15}, ms),
        newTile('sand', {x:0,y:0, dir: 22}, ms),
    ], null, tl)

    addLineOfTiles(tl[39], [
        newTile('desert_minefield', {x:0,y:0, dir: -50}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -42}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -25}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -18}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -11}, ms),
        newTile('sand', {x:0,y:0, dir: -5}, ms),
        newTile('plusMinus_4', {x:0,y:0, dir: 6}, ms),
        newTile('sand', {x:0,y:0, dir: 8}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 15}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 28}, ms),
    ], tl[49], tl)

    addLineOfTiles(tl[44], [
        newTile('sand', {x:0,y:0, dir: 70}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 38}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 20}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 10}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 1}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: -11}, ms),
        newTile('sand', {x:0,y:0, dir: -25}, ms),
        newTile('sand', {x:0,y:0, dir: -32}, ms),
        newTile('minus_3', {x:0,y:0, dir: -30}, ms),
    ], tl[53], tl)

    addLineOfTiles(tl[47], [
        newTile('desert_minefield', {x:0,y:0, dir: 35}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 30, dist: DEFAULT_TILE_DIST * 1.05}, ms),
        newTile('desert_minefield', {x:0,y:0, dir: 19, dist: DEFAULT_TILE_DIST * 1.1}, ms),
    ], tl[71], tl)

    addLineOfTiles(tl[53], [
        newTile('item_box', {x:0,y:0, dir: -12}, ms),
        newTile('sand', {x:0,y:0, dir: -10}, ms),
    ], null, tl)

    addTile(newTile('sand', {x: 5590, y: 412}, ms), tl) // Final tile

    return tl
}

function buildMapSection_glass(): Tile[] {
    const ms = "glass"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint', {x: 20, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('evolution', {x:0,y:0, dir: 10}, ms),
        newTile('empty', {x:0,y:0, dir: 5}, ms),
        newTile('payout_small', {x:0,y:0, dir: -1}, ms),
        newTile('money_large', {x:0,y:0, dir: -7}, ms),
        newTile('empty', {x:0,y:0, dir: -11}, ms),
    ], null, tl)

    // Glass Bridge - uses special helper functions

    function startGlassBridge(tl: Tile[], prevTile?: Tile) {
        const coinFlip = coinFlipBoolean()
        const tile = prevTile ?? mostRecentTile(tl)
        addTile(newTile(coinFlip ? 'glassBridge' : 'glassBridge_brittle', {x:0,y:0, dir: 30}, ms, false, true), tl, tile)
        addTile(newTile(coinFlip ? 'glassBridge_brittle' : 'glassBridge', {x:0,y:0, dir: -30}, ms, false, true), tl, tile)
    }

    function makeGlassBridgeSegment(tl: Tile[], dir: number) {
        const coinFlip = coinFlipBoolean()
        // This function assumes to be run right after a previously made bridge segment
        addTile(newTile(coinFlip ? 'glassBridge' : 'glassBridge_brittle', {x:0,y:0, dir}, ms, false, true), tl, tl[tl.length - 2])
        addTile(newTile(coinFlip ? 'glassBridge_brittle' : 'glassBridge', {x:0,y:0, dir}, ms, false, true), tl, tl[tl.length - 2])
        // Link segment tiles to allow choice
        linkTiles(tl[tl.length - 3], tl[tl.length - 2])
        linkTiles(tl[tl.length - 4], tl[tl.length - 1])
    }

    function endGlassBridge(tl: Tile[], newTile: Tile) {
        addTile(newTile, tl, mostRecentTile(tl))
        linkTiles(tl[tl.length - 3], mostRecentTile(tl))
    }

    startGlassBridge(tl)
    makeGlassBridgeSegment(tl, -5)
    makeGlassBridgeSegment(tl, -3)
    makeGlassBridgeSegment(tl, 1)
    makeGlassBridgeSegment(tl, 6)
    makeGlassBridgeSegment(tl, 8)
    makeGlassBridgeSegment(tl, 10)
    makeGlassBridgeSegment(tl, 7)
    makeGlassBridgeSegment(tl, 4)
    makeGlassBridgeSegment(tl, 2)
    endGlassBridge(tl, newTile('empty', {x:0,y:0, dir: 30}, ms))

    addLineOfTiles(mostRecentTile(tl), [
        newTile('payout_large', {x:0,y:0, dir: -9}, ms),
        newTile('empty', {x:0,y:0, dir: -4}, ms),
        newTile('blessingCard', {x:0,y:0, dir: 7}, ms),
        newTile('money_massive', {x:0,y:0, dir: 5}, ms),
        newTile('empty', {x:0,y:0, dir: -1}, ms),
        newTile('booster', {x:0,y:0, dir: -4}, ms),
    ], null, tl)

    addTile(newTile('empty', {x: 2890, y: 420}, ms), tl) // Final tile

    return tl
}

function buildMapSection_twilight(): Tile[] {
    const ms = "twilight"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint', {x: 20, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('evolution', {x:0,y:0, dir: -15}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -38}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -57}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -42}, ms),
        newTile('twilight_lotus', {x:0,y:0, dir: -8}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 12, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 40, dist: DEFAULT_TILE_DIST * 0.9}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 66, dist: DEFAULT_TILE_DIST * 0.85}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 95, dist: DEFAULT_TILE_DIST * 0.85}, ms),
        newTile('halcyon_seed', {x:0,y:0, dir: 120, dist: DEFAULT_TILE_DIST * 0.85}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 131, dist: DEFAULT_TILE_DIST * 0.85}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 112, dist: DEFAULT_TILE_DIST * 0.8}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 86, dist: DEFAULT_TILE_DIST * 0.8}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 58, dist: DEFAULT_TILE_DIST * 0.85}, ms),
        newTile('twilight_lotus', {x:0,y:0, dir: 31, dist: DEFAULT_TILE_DIST * 0.9}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 5, dist: DEFAULT_TILE_DIST * 0.9}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -17, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('spawnPoint', {x:0,y:0, dir: -35, dist: DEFAULT_TILE_DIST * 0.95}, ms, true),
        newTile('rollRandom', {x:0,y:0, dir: -56, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -62, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -65, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -69, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -67, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('portal_blue', {x:0,y:0, dir: -65, dist: DEFAULT_TILE_DIST * 0.95}, ms, true),
        // Portal
        newTile('portal_orange', {x:2360, y:832}, ms, true),
        newTile('rollRandom', {x:0,y:0, dir: -68, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -59, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('booster', {x:0,y:0, dir: -47, dist: DEFAULT_TILE_DIST * 0.95}, ms),
    ], null, tl)

    addLineOfTiles(tl[19], [
        newTile('rollRandom', {x:0,y:0, dir: -8, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -14, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -22, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('yggdrasil', {x:0,y:0, dir: -26, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -27, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -22, dist: DEFAULT_TILE_DIST * 0.95}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -20}, ms),
        newTile('rollRandom', {x:0,y:0, dir: -16}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 2}, ms),
        newTile('rollRandom', {x:0,y:0, dir: 13}, ms),
    ], tl[28], tl)

    addLineOfTiles(tl[28], [
        newTile('empty', {x:0,y:0, dir: -32}, ms),
        newTile('empty', {x:0,y:0, dir: -12, dist: DEFAULT_TILE_DIST * 1.05}, ms),
    ], null, tl)

    addTile(newTile('empty', {x: 2955, y: 390}, ms), tl) // Final tile

    return tl
}

function buildMapSection_allTiles(): Tile[] {
    const tl = [] as Tile[] // Init tile list
    startingTile(newTile('spawnPoint', {x: 20, y: 400}, "all_tiles", true), tl)
    addLineOfTiles(mostRecentTile(tl), [
        newTile('empty', {x:0,y:0, dir: 0}, "all_tiles"),
        ...Object.keys(TILE_TYPES).map(ref => newTile(ref as TileTypeRef, {x:0,y:0, dir: 0, dist: 100}, "all_tiles")),
    ], null, tl)
    return tl
}

// --- OTHER DIMENSIONS ---

function buildMapSection_hell(): Tile[] {
    const ms = "hell"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint_hell', {x: 500, y: 400}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('charredEmpty', {x:0,y:0, dir: -2, dist: DEFAULT_TILE_DIST * 1.3}, ms),
        newTile('charredEmpty', {x:0,y:0, dir: 7, dist: DEFAULT_TILE_DIST * 1.3}, ms),
        newTile('booster_slow', {x:0,y:0, dir: 19, dist: DEFAULT_TILE_DIST * 1.35}, ms),
        newTile('curseCard', {x:0,y:0, dir: 24, dist: DEFAULT_TILE_DIST * 1.4}, ms),
        newTile('charredEmpty', {x:0,y:0, dir: 18, dist: DEFAULT_TILE_DIST * 1.42}, ms),
        newTile('cataclysmCard', {x:0,y:0, dir: 10, dist: DEFAULT_TILE_DIST * 1.35}, ms),
        newTile('curseCard', {x:0,y:0, dir: 1, dist: DEFAULT_TILE_DIST * 1.32}, ms),
        newTile('minus_7', {x:0,y:0, dir: -13, dist: DEFAULT_TILE_DIST * 1.39}, ms),
        newTile('minus_3', {x:0,y:0, dir: -22, dist: DEFAULT_TILE_DIST * 1.33}, ms),
        newTile('charredEmpty', {x:0,y:0, dir: -39, dist: DEFAULT_TILE_DIST * 1.35}, ms),
        newTile('curseCard', {x:0,y:0, dir: -26, dist: DEFAULT_TILE_DIST * 1.4}, ms),
        newTile('booster_slow', {x:0,y:0, dir: -19, dist: DEFAULT_TILE_DIST * 1.35}, ms),
        newTile('curseCard_many', {x:0,y:0, dir: -12, dist: DEFAULT_TILE_DIST * 1.4}, ms),
        newTile('lose_money_small', {x:0,y:0, dir: -5, dist: DEFAULT_TILE_DIST * 1.5}, ms),
        newTile('lose_money_large', {x:0,y:0, dir: 2, dist: DEFAULT_TILE_DIST * 1.4}, ms),
        newTile('minus_5', {x:0,y:0, dir: 7, dist: DEFAULT_TILE_DIST * 1.37}, ms),
        newTile('lose_money_large', {x:0,y:0, dir: 16, dist: DEFAULT_TILE_DIST * 1.43}, ms),
        newTile('curseCard_many', {x:0,y:0, dir: 26, dist: DEFAULT_TILE_DIST * 1.4}, ms),
        newTile('curseCard', {x:0,y:0, dir: 32, dist: DEFAULT_TILE_DIST * 1.32}, ms),
    ], null, tl)

    addLineOfTiles(tl[9], [
        newTile('charredEmpty', {x:0,y:0, dir: 22, dist: DEFAULT_TILE_DIST * 1.3}, ms),
        newTile('halt', {x:0,y:0, dir: 17, dist: DEFAULT_TILE_DIST * 1.5}, ms),
        newTile('portal_superHell', {x:0,y:0, dir: 14, dist: DEFAULT_TILE_DIST * 1.7}, ms),
        newTile('portal_superHell', {x:0,y:0, dir: 12, dist: DEFAULT_TILE_DIST * 1.75}, ms),
        newTile('portal_superHell', {x:0,y:0, dir: 4, dist: DEFAULT_TILE_DIST * 1.72}, ms),
        newTile('portal_superHell', {x:0,y:0, dir: 1, dist: DEFAULT_TILE_DIST * 1.71}, ms),
        newTile('booster_massive', {x:0,y:0, dir: -4, dist: DEFAULT_TILE_DIST * 1.6}, ms),
        newTile('charredEmpty', {x:0,y:0, dir: -12, dist: DEFAULT_TILE_DIST * 1.55}, ms),
        newTile('charredEmpty', {x:0,y:0, dir: -16, dist: DEFAULT_TILE_DIST * 1.52}, ms),
    ], null, tl)

    linkTiles(tl[19], mostRecentTile(tl))

    addTile(newTile('portal_hellExit', {x:0,y:0, dir: 20, dist: DEFAULT_TILE_DIST * 1.5}, ms, true), tl) // Final tile

    return tl
}

function buildMapSection_superHell(): Tile[] {
    const ms = "super_hell"
    const tl = [] as Tile[] // Full Tile List

    const xOffset = 1000 // X of vertical symmetry line - centred based on 16:9 display

    startingTile(newTile('superHell_circulusIgnaviae', {x: xOffset - 199, y: 648}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('superHell_talisEstVita', {x: xOffset - 305, y: 464}, ms, true),
        newTile('superHell_hirudoCordis', {x: xOffset - 268, y: 256}, ms, true),
        newTile('superHell_calamitas', {x: xOffset - 106, y: 120}, ms, true),
        newTile('superHell_animaVenans', {x: xOffset + 106, y: 120}, ms, true),
        newTile('superHell_munificentia', {x: xOffset + 268, y: 256}, ms, true),
        newTile('superHell_speculumObstans', {x: xOffset + 305, y: 464}, ms, true),
        newTile('superHell_iraFerox', {x: xOffset + 199, y: 648}, ms, true),
        newTile('superHell_renascentia', {x: xOffset, y: 720}, ms, true),
    ], null, tl)

    linkTiles(mostRecentTile(tl), tl[0])

    return tl
}

function buildMapSection_end(): Tile[] {
    const ms = "end"
    const tl = [] as Tile[] // Full Tile List

    startingTile(newTile('spawnPoint_end', {x: 500, y: 430}, ms, true), tl)

    addLineOfTiles(mostRecentTile(tl), [
        newTile('empty', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.2}, ms),
        newTile('halt_end', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.2}, ms, true),
    ], null, tl)

    // Force - stage 1 upper
    const STAGE_1_ANGLE = 12
    addLineOfTiles(mostRecentTile(tl), [
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE + 10, dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_force', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('halt_end', {x:0,y:0, dir: STAGE_1_ANGLE - 6, dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
    ], null, tl)

    // Fate - stage 1 lower
    addLineOfTiles(tl[2], [
        newTile('trial_fate', {x:0,y:0, dir: 0 - (STAGE_1_ANGLE + 10), dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fate', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('halt_end', {x:0,y:0, dir: 0 - (STAGE_1_ANGLE - 6), dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
    ], null, tl)

    // Fortune - stage 2 upper -> upper
    addLineOfTiles(tl[16], [
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_upper', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('halt_end', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
    ], null, tl)

    // Fortune - stage 2 lower -> lower
    addLineOfTiles(tl[30], [
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_fortune_lower', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('halt_end', {x:0,y:0, dir: 0, dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
    ], null, tl)

    // Flame - stage 2 upper -> lower
    const STAGE_2_ANGLE = 21
    addLineOfTiles(tl[16], [
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - (STAGE_2_ANGLE + 14), dist: DEFAULT_TILE_DIST * 1.32}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - (STAGE_2_ANGLE - 2), dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:3304,y:430}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - (STAGE_2_ANGLE + 2), dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - (STAGE_2_ANGLE - 2), dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_upper_start', {x:0,y:0, dir: 0 - STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
    ], tl[58], tl)

    // Flame - stage 2 lower -> upper
    addLineOfTiles(tl[30], [
        newTile('trial_flame_lower_start', {x:0,y:0, dir: (STAGE_2_ANGLE + 14), dist: DEFAULT_TILE_DIST * 1.32}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: (STAGE_2_ANGLE - 2), dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
    ], tl[65], tl)

    addLineOfTiles(tl[65], [
        newTile('trial_flame_lower_start', {x:0,y:0, dir: (STAGE_2_ANGLE + 2), dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: (STAGE_2_ANGLE - 2), dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_flame_lower_start', {x:0,y:0, dir: STAGE_2_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
    ], tl[44], tl)

    // Famine - stage 3 upper
    addLineOfTiles(tl[44], [
        newTile('trial_famine', {x:0,y:0, dir: 0 - (STAGE_1_ANGLE -6), dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_famine', {x:0,y:0, dir: 0 - STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('booster_end', {x:0,y:0, dir: 0 - (STAGE_1_ANGLE + 10), dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
    ], null, tl)

    // Frost - stage 3 lower
    addLineOfTiles(tl[58], [
        newTile('trial_frost', {x:0,y:0, dir: (STAGE_1_ANGLE -6), dist: DEFAULT_TILE_DIST * 1.25}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
        newTile('trial_frost', {x:0,y:0, dir: STAGE_1_ANGLE, dist: DEFAULT_TILE_DIST * 0.9}, ms, true),
    ], tl[97], tl)

    return tl
}