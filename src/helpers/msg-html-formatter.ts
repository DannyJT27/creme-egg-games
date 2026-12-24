// Used to turn messages into formatted html displays - needed in multiple places hence it is here

import { get } from "svelte/store"
import { characterList, descriptionBoxRegisterContext } from "../store/store"
import type { ColourGradient } from "../types/types"
import { ALL_BOT_CHARS, ALL_DIALOGUE_CHARS } from "../constants/characters"

const tagColours: Record<string, string | ColourGradient> = {
    CHANCE:     {cols: ['#58c5bc', '#35cf87'], dir: 160},
    NRANGE:     {cols: ['#4f0099', '#6c17bb'], dir: 22},
    DIST:       {cols: ['#3b3bbb', '#5b5bbe'], dir: 90},
    TRAP:       {cols: ['#6c7852', '#ff8c45', '#6c7852'], dir: 0},
    DMG:        '#9c0f0f',
    HEAL:       '#44ff44',
    OHEAL:      {cols: ['#23c323', '#c0ffc0', '#44ff44', '#c0ffc0', '#26b026'], dir: 55},
    HEALTH:     '#e63434',
    MONEY:      {cols: ['#ffd700', '#ffe75c', '#ffd700'], dir: 44},
    SHOP:       {cols: ['#3e94d5', '#c0935c', '#c0b15c', '#a57530', '#c0935c', '#3e7fd5'], dir: 60},
    JOB:        {cols: ['#94f454', '#96872e', '#bad544', '#94f454'], dir: 30},
    MOVE:       {cols: ['#a8c8e8', '#488fd6'], dir: 55},
    MOVEMULT:   {cols: ['#ff8b26', '#ffd026', '#beff4d', '#44d55a', '#54f48c'], dir: 30},
    SPAWN:      {cols: ['#0eca53', '#0cddc1'], dir: 90},
    TURN:       '#3d3a3a',
    GTURN:      {cols: ['#95bd39', '#669b85'], dir: 0},
    CHANGE:     {cols: ['#d2f642', '#97d16d', '#34aa77', '#61acee'], dir: 45},
    RESULT:     '#0056f6',
    HAVOC:      {cols: ['#6b1af7', '#b410e6', '#e610e2', '#dc1596', '#dc156b'], dir: -30},
    VOICE:      {cols: ['#1af7f7', '#109fe6', '#105be6', '#152cdc', '#5e15dc'], dir: 30},

    // Item Rarities
    COMMON:     '#888888',
    UNCOMMON:   '#44aa44',
    RARE:       '#4488ff',
    EPIC:       {cols: ['#9944cc', '#b161e0'], dir: -35},
    LEGENDARY:  {cols: ['#cc2222', '#cc4d22'], dir: 35},

    // Minigames
    SOLO:       {cols: ['#22cc2d', '#22ccc4', '#2241cc'], dir: 0},
    TRIVIA:     {cols: ['#a4cc22', '#22cc85', '#22b0cc'], dir: 0},
    DUEL:       {cols: ['#cc2222', '#cc4d22', '#cc9f22'], dir: 0},
    ALLP:       {cols: ['#8b22cc', '#cc22bb', '#cc2263'], dir: 0},

    // Suits
    HEARTS:     '#cc2228',
    DIAMONDS:   '#f88800',
    CLUBS:      '#515a98',
    SPADES:     '#282f2d',
    PENCILS:    '#786966',
    CHIPS:      '#4091f7', // For balatro
    MULT:       '#eb5a4a', // For balatro

    // Some other colours for niche uses
    BATHBOMB:   {cols: ['#4f0099', '#9d5dd8', '#050099', '#3a61a9', '#5d57bd', '#884d98', '#6c2c5d'], dir: -20},
    BOTTLE:     {cols: ['#000000', '#302f2f', '#ca5e5e', '#ff1414', '#b4274a', '#e128ce', '#63255d', '#0c0707', '#2a1313'], dir: 22},
    BLESS:      {cols: ['#ebf298', '#fbfbfb', '#ebf298'], dir: 55},
    BLUE:       {cols: ['#126392', '#123492', '#4c10ff'], dir: 10},
    BRIGHT:     {cols: ['#f3ba5d', '#f2cbef', '#f3ba5d'], dir: -10},
    BROWN:      {cols: ['#b67016', '#865719'], dir: 22},
    BSHRINE:    {cols: ['#874949', '#dd4846', '#4f2e2b', '#3b1717', '#4f302b', '#833123', '#4f3a2b', '#4d3333'], dir: -66},
    CHAOS:      {cols: ['#4f0099', '#9d5dd8', '#4f0099', '#9d5dd8'], dir: 77},
    COLLAPSE:   {cols: ['#7700a6', '#7700a6', '#6c2550', '#bf3b67', '#ff0000', '#bf3b67', '#6c2550', '#7700a6', '#7700a6'], dir: 90},
    COSMIC:     {cols: ['#7840ab','#d09eff', '#7840ab', '#c65dd8', '#99007a', '#d85d74'], dir: 133},
    CORRUPT:    {cols: ['#000000', '#9d5dd8', '#ffffff', '#ff1414', '#000000', '#d6d85d', '#ffffff', '#14f7ff', '#000000', '#9d5dd8', '#ffffff'], dir: 66},
    COMPULS:    {cols: ['#000000', '#944545', '#db2f1f', '#db2f1f', '#db2f1f', '#944545', '#000000'], dir: 90},
    CREME:      {cols: ['#943ee4', '#943ee4', '#ffda33', '#ff0000', '#ff0000'], dir: 140},
    CSGO:       {cols: ['#53549e', '#60539e', '#f0f0f0', '#b6a952', '#b67d52'], dir: 91},
    CSHRINE:    {cols: ['#82624c', '#96801b', '#7f6552', '#7f6a5a', '#705c4e', '#96801b', '#836e5e', '#675a53'], dir: 77},
    DANCE:      {cols: ['#ff8686', '#ffbe86', '#a1ffa1', '#b4b4fe', '#ffc3ff', '#ffc5c5'], dir: -10},
    DECK:       {cols: ['#e32020', '#c59a68', '#676cb3', '#6e6e6f', '#676cb3', '#c59a68', '#e32020'], dir: 52},
    DEEPRED:    {cols: ['#700303', '#793333', '#700303'], dir: 50},
    DEVIL:      {cols: ['#ff0000', '#ff8b8b', '#c44a4a', '#ff8b8b', '#ff0000'], dir: 91},
    DEW:        {cols: ['#C6920A', '#abdc24', '#75e067', '#d4d260', '#e8941e'], dir: 55},
    ENCHANT:    {cols: ['#b67016', '#865719', '#94672d', '#cf87df', '#b67016', '#865719'], dir: 120},
    END:        {cols: ['#c089be', '#b586b3', '#a579ac', '#99759e', '#7f6c82', '#7b667f', '#464246'], dir: 180},
    EVIL:       {cols: ['#990000', '#d85d5d', '#990a00', '#d85d5d'], dir: -66},
    FIRE:       {cols: ['#e42626', '#d27f21', '#ece25b'], dir: -30},
    GAUNTLET:   {cols: ['#eaff4d', '#eaff4d', '#fdad51', '#ff4b4b', '#4d82ff', '#50ff4d', '#50ff4d'], dir: 10},
    GLASS:      {cols: ['#73f3d3', '#fffad8', '#afffeb'], dir: 50},
    GOLDEN:     {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10},
    GRAY:       {cols: ['#8a8a8a', '#575757'], dir: 50},
    HEIRLOOM:   {cols: ['#f7e6d3', '#ca9a31', '#f7e6d3', '#ca9a31', '#f7e6d3'], dir: 75},
    HELL:       {cols: ['#904a12', '#ae1212', '#560b0b'], dir: -66},
    HOLO:       {cols: ['#ffffff', '#dadada', '#bcbcbc', '#a0a0a0', '#8a8a8a'], dir: 180},
    HSHRINE:    {cols: ['#ccf2b5', '#ccf2b5', '#9bedab', '#f0f2f1', '#f0f2f1'], dir: -3},
    ICE:        {cols: ['#73f3d3', '#9bd5ff', '#afffeb', '#afffff'], dir: 50},
    ICESTEEL:   {cols: ['#666666', '#3392ff', '#c4e6f8', '#aaaaaa'], dir: 10},
    LATIN:      {cols: ['#000000', '#a25100', '#8d3800', '#a25100', '#000000', '#000000', '#a23600', '#8d0000', '#a23600', '#000000', '#000000', '#a25100', '#8d3800', '#a25100', '#000000'], dir: -12},
    LIME:       {cols: ['#e0fd37', '#c5ff3d', '#30ff1d'], dir: 50},
    LOKI:       {cols: ['#1a4911', '#30941c', '#41d623', '#36be1b', '#1a4911'], dir: -55},
    LUCK:       {cols: ['#52d338', '#b1d482'], dir: -77},
    LUNAR:      {cols: ['#539bba', '#4830a6', '#4c7dd9', '#2c77c7', '#3a56d5'], dir: -66},
    METAL:      {cols: ['#666666', '#f0f0f0', '#aaaaaa'], dir: -10},
    ORANGE:     {cols: ['#ff9100', '#f49b5a', '#ffaa00'], dir: -88},
    PINK:       '#ff10b7',
    PLAGUE:     {cols: ['#185c0b', '#3a963f', '#0e5211'], dir: -40},
    RAINBOW:    {cols: ['#ff3333', '#ffff33', '#33ff33', '#33ffff', '#3333ff', '#ff33ff', '#ff3333'], dir: 45},
    REDBLUE:    {cols: ['#ff0000', '#0026fe'], dir: -45},
    REDSTEEL:   {cols: ['#666666', '#ff3333', '#f8c4c4', '#aaaaaa'], dir: -10},
    SANDE:      {cols: ['#a20000', '#8d2100', '#19601c', '#00ff0d', '#219723', '#00ff0d', '#19601c', '#8d2100', '#a20000', ], dir: 90},
    SKELE:      {cols: ['#666666', '#f0f0f0', '#ac8eae', '#ce9ceb', '#aaaaaa'], dir: -25},
    SPECTRAL:   {cols: ['#1e30aa', '#88acf3', '#dfe4f9', '#223194'], dir: -55},
    SUPERHELL:  {cols: ['#a23600', '#8d0000', '#6c0000', '#000000', '#000000'], dir: 180},
    TAROT:      {cols: ['#ffe5b4', '#dab772', '#ffe5b4', '#a58547'], dir: 55},
    TRIACTIS:   {cols: ['#E3E2B4', '#d5d34c', '#E3E2B4'], dir: -12},
    UNIQUE:     {cols: ['#fff542', '#98f6ee', '#ee71c8'], dir: -80},
    VIOLET:     {cols: ['#631292', '#ff10b7'], dir: 10},
    WHITE:      '#ffffff',
    YELLOW:     '#f6e93a',
    YOGG:       {cols: ['#871292', '#ff10b7', '#eca6d7', '#d14bd4', '#983a4a', '#fed87d', '#ed633c', '#ea3cb6', '#d14bd4'], dir: 44},
}

export const ALL_TAG_COLOURS_STRING = Object.entries(tagColours).map(([k]) => `?${k}[${k}]`).join(' | ') // For debug

function darkenHex(hex: string, amount: number = 0.7): string {
    const clean = hex.replace('#', '')
    const r = Math.round(parseInt(clean.slice(0, 2), 16) * amount)
    const g = Math.round(parseInt(clean.slice(2, 4), 16) * amount)
    const b = Math.round(parseInt(clean.slice(4, 6), 16) * amount)
    return `rgb(${r}, ${g}, ${b})`
}

function insertRegs(msg: string): string {
    const regs = get(descriptionBoxRegisterContext)
    if(!regs) return msg

    let result = msg
    
    // Strings - handled first so that string reg values can insert other reg values
    result = result.replace(/\$sreg_(\w+)/g, (_, key) => {
        if(regs.strRegs) return regs.strRegs[key] ?? "???"
        else return "???"
    })    
    
    // Nums - handles % automatically by multiplying the number by 100
    result = result.replace(/\$nreg_(\w+)(%)?/g, (_, key, percent) => {
        if(!regs.numRegs) return "?"
        const value = regs.numRegs[key]
        if (value === undefined) return "?"
        return percent ? String(Math.round(value * 100)) + '%' : String(value)
    })

    // I don't think I need to display booleans?

    return result
}

function messageColours(msg: string): string {
    const allCharDisplays = [...get(characterList).map(c => c.display), ...Object.values(ALL_BOT_CHARS).map(b => b.display), ...Object.values(ALL_DIALOGUE_CHARS)]

    let result = msg
    for (const char of allCharDisplays) {
        const escaped = char.displayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const iconColour = darkenHex(char.iconColour, 0.9)
        result = result.replace(
            new RegExp(`\\b${escaped}\\b`, 'g'),
            `<span style="color: ${iconColour}; font-weight: bold; filter: drop-shadow(1px 1px 1px rgba(0,0,0,0.5));">${char.displayName}</span>`
        )
    }

    return result
        .replace(/\?(\w+)\[([^\]]*)\]/g, (_, tag, text) => {
            const colour = tagColours[tag]
            if (!colour) return `<span style="color: black; font-weight: bold;">${text}</span>`

            const spanStyle = typeof colour === 'string'
                    ? `color: ${colour}; filter: drop-shadow(1px 1px 1px rgba(0,0,0,0.5));`
                    : `background: linear-gradient(${colour.dir}deg, ${colour.cols.join(', ')}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; filter: drop-shadow(1px 1px 1px rgba(0,0,0,0.5));`

            return `<span style="${spanStyle} font-weight: bold;">${text}</span>`
        })
        .replaceAll("\n", "<br>")
}

export function formatMessage(msg: string, customBg?: ColourGradient): string {
    const text = messageColours(insertRegs(msg))
    if(customBg) {
        return `<span style="background: linear-gradient(${customBg.dir}deg, ${customBg.cols.join(', ')}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; filter: drop-shadow(1px 1px 1px rgba(0,0,0,0.5)); font-weight: bold;">${text}</span>`
    }
    return text // No customBg
}

export function stripMessageColours(msg: string): string { // For cases where strings are not fed through formatMessage
    return msg.replace(/\?(\w+)\[([^\]]*)\]/g, '$2')
}