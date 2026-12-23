// Templates for Players and Bots

import { get } from "svelte/store";
import { currentCharId, dimensionalMapSectionList } from "../store/store";
import type { GameCharacter, GameCharDisplay, GameCharStats, Tile } from "../types/types";
import { DEFAULT_BASE_MAX_HP, DISCORD_DM_ONLY_GM, GAMEMASTER_REF, STARTING_MONEY } from "./game-config";
import { DICE } from "./dice";
import { ALL_JOBS } from "./jobs";
import { getStartingSpawnTile } from "../helpers/map-utils";
import { getPlayerDetails } from "./players";

// Display fetch based on char ref
export function getCharDisplaySprite(ref: string) : GameCharDisplay | undefined {
    // Player
    if(getPlayerDetails(ref).name !== "Unknown Player") return {
        refName: ref,
        displayName: getPlayerDetails(ref).name,
        iconColour: getPlayerDetails(ref).col,
    }

    // Bot
    if(ALL_BOT_CHARS[ref as BotCharsRef]) return ALL_BOT_CHARS[ref as BotCharsRef].display

    // Dialogue NPC
    if(ALL_DIALOGUE_CHARS[ref as DialogueCharsRef]) return ALL_DIALOGUE_CHARS[ref as DialogueCharsRef]

    console.error("getCharDisplaySprite called with unknown ref " + ref)
}

// -- PLAYERS --

// To avoid leaking personal information regarding people involved, the players' information
// is within a seperate file that isn't filled in on Git.

export function createNewPlayer(ref: string, overrideName?: string, overrideColour?: string) : GameCharacter {
    // This function uses base stats decided in game-config TBC
    currentCharId.update(id => id + 1)
    return {
        charId: get(currentCharId),
        display: {
            refName: ref,
            displayName: overrideName ?? getPlayerDetails(ref).name,
            iconColour: overrideColour ?? getPlayerDetails(ref).col,
        },
        moveSpeed: 100,
        moveSound: "walk",
        player: true,
        playerDiscordUID: DISCORD_DM_ONLY_GM ? getPlayerDetails(GAMEMASTER_REF).uuid : getPlayerDetails(ref).uuid,
        notificationsForNextTurn: [],
        onTile: getStartingSpawnTile(),
        spawnTile: getStartingSpawnTile(),
        currentHealth: DEFAULT_BASE_MAX_HP,
        maxHealth: DEFAULT_BASE_MAX_HP,
        deathMsg: overrideName ?? getPlayerDetails(ref).name + " died to something so niche it doesn't even have a coded description.",
        diedOnLastTurn: false,
        money: STARTING_MONEY,
        job: ALL_JOBS["unemployed"],
        jobNumReg: 0,
        items: [],
        dice: [{
            type: DICE["d6"],
            values: [1, 2, 3, 4, 5, 6],
            turnsLeft: -1,
            modifiers: ["eternal"],
        }],
        statusEffects: [],
        currentVoiceRule: undefined,
        voiceRuleStrikes: 0,
        voiceRuleTurns: 0,
        varianceFactor: 0,
        cardHistory: [],
        voiceRuleHistory: [],
        stats: {...ZEROED_STATS}
    }
}

const ZEROED_STATS = { // All of these are computed in actions.ts unless stated otherwise
    deaths: 0,
    damageTaken: 0,
    healed: 0,
    directDamageDealt: 0,
    directDamageTaken: 0,
    directKills: 0,
    directPlayerKills: 0,
    directDeaths: 0,
    tilesTravelled: 0,
    minigameAllPlayerWins: 0,
    moneyEarned: 0,
    moneyLost: 0,
    moneySpent: 0, // Computed in the shop component
    itemsUsed: 0, // Used in both itemUse and randomItemUse
    diceUsed: 0, 
    diceRolls: 0, // Computed in the dice roll component
    blessingCards: 0,
    cataCards: 0,
    curseCards: 0,
} as GameCharStats

// -- BOTS --

// Contains any non-player character that appears through some means of gameplay.
export function createBot(ref: BotCharsRef, startingTile: Tile) : GameCharacter {
    // This function uses base stats decided in game-config TBC
    const template = ALL_BOT_CHARS[ref]
    currentCharId.update(id => id + 1)
    return {
        ...template,
        charId: get(currentCharId),
        player: false,
        // Note: items, effects, and dice must be given to bots after creation to ensure consistent behaviour with players
        items: [],
        statusEffects: [],
        dice: [],
        notificationsForNextTurn: [],
        cardHistory: [],
        onTile: startingTile,
        deathMsg: template.display.displayName + " died.",
        spawnTile: get(dimensionalMapSectionList)[0][0].tileList[0],
        diedOnLastTurn: false,
        job: ALL_JOBS["bot"], 
        jobNumReg: 0,
        voiceRuleHistory: [],
        voiceRuleStrikes: 0,
        voiceRuleTurns: 0,
        currentVoiceRule: undefined,
        stats: {...ZEROED_STATS}
    }
}

export const ALL_BOT_CHARS = {

    beetle_guard: {
        display: {
            refName: "beetle_guard",
            displayName: "Beetle Guard",
            iconColour: "#7f7b1d",
            voicePitchModifier: 0.5,
        },
        moveSpeed: 120,
        moveSound: "heavywalk",
        currentHealth: 80,
        maxHealth: 80,
        money: 0, 
        varianceFactor: 0,
    },

    gihun: {
        display: {
            refName: "gihun",
            displayName: "Seong Gi-hun",
            iconColour: "#0c5966",
            voicePitchModifier: 0,
        },
        moveSpeed: 110,
        moveSound: "walk",
        currentHealth: 10,
        maxHealth: 10,
        money: 33950000, 
        varianceFactor: 10,
    },

    golden_freddy: {
        display: {
            refName: "golden_freddy",
            displayName: "Golden Freddy",
            iconColour: "#f2eb07",
            voicePitchModifier: -0.6,
        },
        moveSpeed: 50,
        moveSound: "heavywalk",
        currentHealth: 500,
        maxHealth: 500,
        money: 0, 
        varianceFactor: 0,
    },

    john_wick: {
        display: {
            refName: "john_wick",
            displayName: "John Wick",
            iconColour: "#444e6f",
            voicePitchModifier: -0.4,
        },
        moveSpeed: 80,
        moveSound: "walk",
        currentHealth: 25,
        maxHealth: 25,
        money: 5050, 
        varianceFactor: 5
    },

    pigeon: {
        display: {
            refName: "pigeon",
            displayName: "Pigeon",
            iconColour: "#79797d",
            voicePitchModifier: 1.2,
        },
        moveSpeed: 75,
        moveSound: "flap",
        currentHealth: 5,
        maxHealth: 5,
        money: 0, 
        varianceFactor: 0,
    },

    scavenger: {
        display: {
            refName: "scavenger",
            displayName: "Scavenger",
            iconColour: "#0f2866",
            voicePitchModifier: 0.8,
        },
        moveSpeed: 120,
        moveSound: "heavywalk",
        currentHealth: 25,
        maxHealth: 25,
        money: 0, 
        varianceFactor: 0,
    },

    something: {
        display: {
            refName: "something",
            displayName: "Somϵthing", // Common word so ϵ is used
            iconColour: "#000000",
            voicePitchModifier: 2,
        },
        moveSpeed: 25,
        moveSound: "none",
        currentHealth: 600000,
        maxHealth: 600000,
        money: 0, 
        varianceFactor: 241, // 24.1 hours to beat Omori
    },

    wood_wall: {
        display: {
            refName: "wood_wall",
            displayName: "Wooden Wall",
            iconColour: "#b19878",
            voicePitchModifier: 1,
        },
        moveSpeed: 1, // Immobile
        moveSound: "walk",
        currentHealth: 3,
        maxHealth: 3,
        money: 0, 
        varianceFactor: 0,
    },

} satisfies Record<string, Omit<GameCharacter, 
    // Omitted entries so that I don't need to put the same filler content for every bot definition
    'charId' | 'player' | 'notificationsForNextTurn' | 'items' | 'dice' | 'statusEffects' | 'onTile' | 
    'spawnTile' | 'deathMsg' | 'diedOnLastTurn' | 'job' | 'jobNumReg' | 'cardHistory' | 'currentVoiceRule' |
    'voiceRuleTurns' | 'voiceRuleStrikes' | 'voiceRuleHistory' | 'stats'
>>

export type BotCharsRef = keyof typeof ALL_BOT_CHARS

// -- DIALOGUE ONLY --

// These sprites are only used for special dialogue events, minigames, or other niche cases.
// They will never appear as actual bots and hence do not require a GameCharacter structure
export const ALL_DIALOGUE_CHARS = {

    bank: {
        refName: "bank",
        displayName: "The Bank",
        iconColour: "#d19c4d",
        voicePitchModifier: -0.05, 
    },

    bile_titan: {
        refName: "bile_titan",
        displayName: "Bile Titan",
        iconColour: "#d2cc57",
        voicePitchModifier: 2, 
    },

    creeper: {
        refName: "creeper",
        displayName: "Creeper",
        iconColour: "#519a44",
        voicePitchModifier: 1.5, 
    },

    creme_egg: {
        refName: "creme_egg",
        displayName: "Creme Egg",
        iconColour: "#fff700",
        voicePitchModifier: 0.2,
    },

    crow: {
        refName: "crow",
        displayName: "Crow",
        iconColour: "#0a192a",
        voicePitchModifier: 1,
    },

    dude_walking: {
        refName: "dude_walking",
        displayName: "Hood Irony",
        iconColour: "#13ff07",
        voicePitchModifier: 0.3, 
    },

    helldiver: {
        refName: "helldiver",
        displayName: "Helldiver",
        iconColour: "#d5b047",
        voicePitchModifier: -0.1, 
    },

    hulk: {
        refName: "hulk",
        displayName: "Hulk",
        iconColour: "#33a92f",
        voicePitchModifier: -0.7,
    },

    jimbo: {
        refName: "jimbo",
        displayName: "Jimbo",
        iconColour: "#009bfd",
        voicePitchModifier: 0.8, 
    },

    jimmy_carr: {
        refName: "jimmy_carr",
        displayName: "Jimmy Carr",
        iconColour: "#3674de",
        voicePitchModifier: 0.2,
    },

    mongus: {
        refName: "mongus",
        displayName: "Mongus",
        iconColour: "#000000",
        voicePitchModifier: 0.5, 
    },

    mr_beast: {
        refName: "mr_beast",
        displayName: "Mr. Beast",
        iconColour: "#8070cb",
        voicePitchModifier: 0.3, 
    },

    mr_dash: {
        refName: "mr_dash",
        displayName: "Mr. Dash",
        iconColour: "#61fffe",
        voicePitchModifier: 0.4,
    },

    newt: {
        refName: "newt",
        displayName: "Newt",
        iconColour: "#1090c7",
        voicePitchModifier: -0.6, 
    },

    nightcrawler: {
        refName: "nightcrawler",
        displayName: "Nightcrawler",
        iconColour: "#316a93",
        voicePitchModifier: 0.5, 
    },

    number_k: {
        refName: "number_k",
        displayName: "Number K",
        iconColour: "#686463",
        voicePitchModifier: -0.05,
    },

    ohnepixel_disguised: {
        refName: "ohnepixel_disguised",
        displayName: "Unfamiliar(?) Gambler",
        iconColour: "#b18e43",
        voicePitchModifier: 0.2,
    },

    orfevre: {
        refName: "orfevre",
        displayName: "Orfevre",
        iconColour: "#d97542",
        voicePitchModifier: -0.2,
    },

    pencil_guy: {
        refName: "pencil_guy",
        displayName: "Guy Who Dropped His Pencil In Class",
        iconColour: "#786966",
        voicePitchModifier: -0.1, 
    },

    punisher: {
        refName: "punisher",
        displayName: "The Punisher",
        iconColour: "#404852",
        voicePitchModifier: -0.3, 
    },

    security_guard: {
        refName: "security_guard",
        displayName: "Security Guard",
        iconColour: "#222f35",
        voicePitchModifier: -0.2,
    },

    sukuna: {
        refName: "sukuna",
        displayName: "Sukuna",
        iconColour: "#be5021",
        voicePitchModifier: -0.3, 
    },

    ten_thousand_bees: {
        refName: "ten_thousand_bees",
        displayName: "Ten Thousand Bees",
        iconColour: "#e5cc94",
        voicePitchModifier: 1.3, 
    },

    the_thinker: {
        refName: "the_thinker",
        displayName: "The Thinker",
        iconColour: "#fc5b56",
        voicePitchModifier: -0.2,
    },

    thragg: {
        refName: "thragg",
        displayName: "Grand Regent Thragg",
        iconColour: "#a83204",
        voicePitchModifier: -0.5, 
    },

    travel_merchant: {
        refName: "travel_merchant",
        displayName: "Travelling Merchant",
        iconColour: "#375290",
        voicePitchModifier: 0.1, 
    },

    warden: {
        refName: "warden",
        displayName: "The Warden",
        iconColour: "#03a2a6",
        voicePitchModifier: -0.8, 
    },

    white_death: {
        refName: "white_death",
        displayName: "The White Death",
        iconColour: "#6d6d6d",
        voicePitchModifier: -0.4, 
    },

    wordle: {
        refName: "wordle",
        displayName: "Wordle",
        iconColour: "#6aaa64",
        voicePitchModifier: 0,
    },

} satisfies Record<string, GameCharDisplay>

export type DialogueCharsRef = keyof typeof ALL_DIALOGUE_CHARS