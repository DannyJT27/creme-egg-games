import { MapDimension, type MapSectionLayout, type WeightedItem } from "../types/types"
import { buildMapSection } from "./map-tile-layouts"

// Definition of Map Sections
// Exact tile layouts are in map-tile-layouts.ts
export const MAP_SECTIONS = {
    // [TOP] Field - guaranteed starting point
    field: {
        name: 'Field',
        ref: 'field',
        tileList: buildMapSection('field'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ["#90EE90", "#4fbc58", "#3c9944", "#3c9944", "#90EE90"], dir: 80}
    },

    // Stronghold - guaranteed overworld end point
    stronghold: {
        name: 'Stronghold',
        ref: 'stronghold',
        tileList: buildMapSection('stronghold'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ["#797979", "#5e5e5e", "#7c7c7c"], dir: 210}
    },

    // Random Overworld Sections

    // Backrooms - Straight paths and unusual encounters
    backrooms: {
        name: 'Backrooms',
        ref: 'backrooms',
        tileList: buildMapSection('backrooms'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ["#b1ae76", "#928f50", "#f7f28c", "#d1cd8f", "#a4a276"], dir: 50}
    },

    // Casino - Lots of gambling.
    casino: {
        name: 'Casino',
        ref: 'casino',
        tileList: buildMapSection('casino'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ["#874e6e", "#a271b5", "#946fc8", "#837fb8", "#835e97"], dir: 10}
    },

    // Dance Floor - Long sequence of Dance Tiles that shuffle each Turn.
    dance: {
        name: 'Dance Floor',
        ref: 'dance',
        tileList: buildMapSection('dance'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ['#864646', '#826246', '#4a8f4a', '#626288', '#896889', '#836464'], dir: -10},
    },

    // Desert - Sand-based area with a pyramid and a minefield.
    desert: {
        name: 'Desert',
        ref: 'desert',
        tileList: buildMapSection('desert'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ["#b4a02d", "#d3d13e", "#9f922d", "#c8d539", "#e5eb69"], dir: 33}
    },

    // Glass Bridge - Squid Game
    glass: {
        name: 'Glass Bridge',
        ref: 'glass',
        tileList: buildMapSection('glass'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ["#283c2b", "#324540", "#415146", "#3d4339", "#4e5143"], dir: 60}
    },

    // Twilight - Randomised Hidden Tiles
    twilight: {
        name: 'Twilight Forest',
        ref: 'twilight',
        tileList: buildMapSection('twilight'),
        inDimension: MapDimension.overworld,
        bgColour: {cols: ["#8d37ce", "#5e26ac", "#771a86", "#9948e1", "#6534e2"], dir: -85}
    },

    // Other Dimensions

    // Hell - Punishment setback area
    hell: {
        name: 'Hell',
        ref: 'hell',
        tileList: buildMapSection('hell'),
        inDimension: MapDimension.hell,
        bgColour: {cols: ["#902828", "#ac2626", "#ba5026", "#d02d10"], dir: -6}
    },
    
    // Super Hell - Torture
    super_hell: {
        name: 'Super Hell',
        ref: 'super_hell',
        tileList: buildMapSection('super_hell'),
        inDimension: MapDimension.super_hell,
        bgColour: {cols: ["#1f0707", "#000000", "#000000", "#1f0707"], dir: 0}
    },

    // End - Final Trials before success
    end: {
        name: 'The End',
        ref: 'end',
        tileList: buildMapSection('end'),
        inDimension: MapDimension.end,
        bgColour: {cols: ["#817182", "#959095", "#a89ea9", "#a78ba8"], dir: 20}
    },

    // All Tiles - For dev purposes
    all_tiles: {
        name: 'All Tiles',
        ref: 'all_tiles',
        tileList: buildMapSection('all_tiles'),
        inDimension: 0,
        bgColour: {cols: ["#444444"], dir: 0}
    },

} satisfies Record<string, MapSectionLayout>

export type MapSectionRef = keyof typeof MAP_SECTIONS

export const MAP_SECTION_WEIGHTS: WeightedItem<MapSectionRef>[] = [
    {item: 'backrooms', w: 7},
    {item: 'casino', w: 12},
    {item: 'desert', w: 10},
    {item: 'glass', w: 3},
    {item: 'twilight', w: 11},

    // THIS IS TEMP SO THAT FIELD CAN SPAWN WHEN NOT SET TO STARTING PLACE
    //{item: 'field', w: 10},

    // THIS IS ALSO TEMP FOR TESTING
    //{item: 'temp', w: 1000},
]