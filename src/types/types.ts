// All type definitions

import type { DiceModifierRef } from "../constants/dice"
import type { MapSectionRef } from "../constants/map"
import type { StatusEffectRef } from "../constants/status-effects"

// Primary data payload to use in a list of weighted items, which the RNG will take into account
export type WeightedItem<T> = {
    item: T,
    w: number
}

// Global board position type
// Important to note that tiles use position relative to their MapSection, whilst players use the entire Map
// Will need to add horizontal offset for each MapSection past
export type Position = {
    x: number
    y: number

    // For dynamic position updates
    dir?: number
    dist?: number
}

// Description card type format
export type Information = {
    name: string,
    description: string,
    quip?: string,
}

// Multi-purpose register value storage for interfaces with customisable instances
export type RegisterValues = {
    boolRegs?: Record<string, boolean>
    numRegs?: Record<string, number>
    strRegs?: Record<string, string>
}

// For Corrupted Items with randomised number values.
// min + max: inclusive number range
// luck: same system as dice rolling to favour higher or lower values
// dec: decimal places for when the number rolled doesn't need to be whole
export type NumRegCorruptionRange = Record<string, {min: number, max: number, luck?: number, dec?: number}>

// Game actions are stored as actual functions that are queued to run sequentially
export type GameAction = () => Promise<void>

// Preconditions are boolean checks for certain actions being able to be run
export type Precondition = () => Promise<boolean>

export type ColourGradient = {
    cols: string[]
    dir: number
}

export enum MapDimension {
    overworld = 0,
    hell = 1,
    super_hell = 2,
    end = 3,
}

// A map section
export interface MapSectionLayout {
    name: string
    ref: string
    tileList: Tile[] // Technically a doubly linked list, with paths being defined by the tiles themselves
    inDimension: MapDimension

    // Atmos
    bgColour: ColourGradient

    // Behaviour
    // weather
    // events
}

// A singular map tile
export interface Tile {
    tileId: number

    // - Type - 
    type: TileType

    // - Positioning -
    mapSection: MapSectionRef
    pos: Position // Relative to MapSection, used for visual display only
    nextTiles: Tile[]
    prevTiles: Tile[]
    
    // - Modifications - 
    locked: boolean // If true, prevents the tile from being rerolled and silenced
    regs: RegisterValues // Used to give Tiles their own memory
    traps: Trap[]
    hidden?: boolean // If true, shows a question mark and hides the tile type until it is passed
}

// Stores template data for the tile type. Note that some behaviors can be altered by external factors
export type TileType = {
    // - Appearance -
    ref: string
    colour: ColourGradient
    info: Information
    imageUrl?: string
    displayText?: string // will be overwritten by an image

    // - Behaviour - 
    baseRegs: RegisterValues // Used to give Tiles their own memory
    actionsOnPassing?: GameAction[] // Compute passing behaviour first if it exists
    actionsOnLand: GameAction[]
}

export interface Trap {
    type: TrapType
    onTile: Tile
    durability: number // Remaining uses
    sourcePlayer?: GameCharacter // Optional due to natural traps
    itemRef?: Item // For traps that involve giving a dropped item
}

export type TrapType = {
    // - Data -
    ref: string
    displayName: string // For when the trap is shown in some way
    notDangerous?: boolean // Doesn't show for trap detectors - used for hidden events

    // - Behaviour - 
    regs: RegisterValues
    startingDurability: number // Set to 1 for single-use traps. Set to -1 for unbreakable traps.
    actionsOnPassing?: GameAction[] // Compute passing behaviour first if it exists
    actionsOnLand?: GameAction[]
}

export interface NotificationWrapper {
    text: string,
    persistThroughDeath: boolean,
    charDisplay?: GameCharDisplay,
    itemDisplay?: Item,
    specialEventActions?: string // Some strings that add extra actions to be queued after a notification, such as 'respawn'
}

// Primary wrapper interface for a Character
export interface GameCharacter {
    // SETUP:
    // - Apperance -
    display: GameCharDisplay
    moveSpeed: number // Milliseconds between movements
    moveSound?: string // Silent if undefined

    // - Config -
    charId: number
    player: boolean // Set true for characters being controlled by Players. If false, the program will make choices for them
    playerDiscordUID?: string

    // GAMESTATE:
    // - Notifications for Next Turn -
    notificationsForNextTurn: NotificationWrapper[] 
    // Used to be actions, but that couldn't be read by the autosaving system.

    // - Position -
    onTile: Tile // Dimension can be inferred from the tile
    spawnTile: Tile
    overworldReturnTile?: Tile // Tile to return to after escaping a seperate dimension

    // - Health -
    currentHealth: number
    maxHealth: number // Default 10 for Players, varies for Bots
    deathMsg: string // Stores the message to display if fatal damage is taken, updated by the last damage source
    diedOnLastTurn: boolean // Sets to true only if a player died during their last turn - tells the gameloop to respawn them before transitionIn runs

    // - Money Related -
    money: number
    job: Job
    jobNumReg: number // Many Job types use an updatable numeric value for their logic

    // - Items and Dice -
    items: Item[]
    dice: Dice[]

    // - Status Effects - 
    statusEffects: StatusEffect[]

    // - Voice Rule -
    currentVoiceRule: Information | undefined // None if undefined. Note that voiceRules are defined in cards.ts
    voiceRuleTurns: number
    voiceRuleStrikes: number // Affects the punishment for breaking a voice rule

    // - Variance -
    varianceFactor: number // For range-based RNG rolls ( x -> y ), the Variance Factor n is applied to each end to get a new range of ( (x-n) -> (y+n) )

    // - Weight Modifiers - 
    cardHistory: EventCard[] // Stores the previous cards pulled, which are used to reduce their weightings when pulling new cards so that they are more unique
    voiceRuleHistory: string[] // Stores the previous voice rules done, preventing a character from getting it twice in a certain period

    // - Game Stats -
    stats: GameCharStats
}

// Seperate display elements so that characters can be created visually without needing lots of game data
export interface GameCharDisplay {
    refName: string // For use with backend stuff such as display image and game interactions. Must be the player's actual first name in lowercase, e.g. "jeff"
    displayName: string
    iconColour: string // Can have a default value fetched from refName
    sizeOverride?: number // For rare gimmicks such as child players, stored as a %
    imageOverride?: string // Usually for non-players with custom characters
    voicePitchModifier?: number // Changes the pitch of dialogue sounds for some characters to sound different
}

// Stat tracker for characters
export interface GameCharStats {
    // General Damage and Health
    deaths: number,
    damageTaken: number,        // All instances of Damage stored only considers 'health lost'
    healed: number,

    // 'Direct' Damage
    directDamageDealt: number,  // Damage to other chars as the culprit
    directDamageTaken: number,  // Damage taken with other chars being the culprit
    directKills: number,        // Char deaths triggered as the culprit
    directPlayerKills: number,  // Same as above but excluding bots
    directDeaths: number,       // Deaths with other chars being the culprit

    // Map
    tilesTravelled: number,     // Total distance, not displacement AKA moving backwards also increases.

    // Minigames
    minigameAllPlayerWins: number, 

    // Items and Money
    moneyEarned: number,        // ONLY when money goes up
    moneyLost: number,          // ONLY when money goes down
    moneySpent: number,         // Subset of above only for Items purchased. Does not include other expenditures such as tiles and events.
    itemsUsed: number,
    diceUsed: number,           // All sources of dice being equipped
    diceRolls: number,          // Goes up for every individual dice roll for movement

    // Cards
    blessingCards: number,      // For all of these, 'extra card' effects are individually counted
    cataCards: number,
    curseCards: number,
    //voiceRules: number, TBC
}

// Job

export type Job = {
    // Appearance
    ref: string,
    info: Information,

    // Behaviour
    startJobNumReg: number, // Sets jobNumReg to this upon gaining the job
    weightModifier: number,
    canRoll: boolean, // If false, this Job cannot be rolled from random Job events
    actionsOnTurnEnd: GameAction[]
    linkedEffect?: StatusEffectRef // For special cases, Job behaviour can be represented through an effect. This hidden effect will be added on Job gain and removed on Job change.
}

// Shop Config

export type ShopConfig = {
    whitelistRarities: ItemRarity[] // Excludes the "dice" value due to seperate functionality
    whitelistItems: string[] // Causes cyclic issues if ItemTypeRef is used. Ignored if []
    streamlineFactor: number // Weightings w are mapped to w^(1/x) to make better rarities more common. Higher numbers = more rare items.
    diceFrequency: number // Rough % of shop items that are dice
    corruptFrequency: number // Rough % of Items that are corrupt
    priceMult: number // Reduces or Increases item costs
    sellMult: number // Reduces or Increases item sell values
    totalItems: number // Number of Items per roll
    rerollCost: number // Cost to reroll shop
}

// Item

export interface Item {
    type: ItemType
    diceRef?: Dice // Stores the Dice Info if the item is a Dice
    durability: number // Number of uses left
    sellValue: number // Can change due to some item mechanics
    owner?: GameCharacter // Undefined if not bought yet
}

export type ItemRarity =  "dice" | "common" | "uncommon" | "rare" | "epic" | "legendary"

export type ItemType = {
    ref: string
    info: Information
    imgOverride?: string

    // Shop details
    rarity: ItemRarity,
    weightModifier: number, // Applied after the weighting of the rarity
    cost: number // Base cost, can be changed by Dice
    unique: boolean // Only one of this item type can exist

    // Behaviour
    startDurability: number // Set to 1 by default for single use items
    regs: RegisterValues
    numRegRngs: NumRegCorruptionRange
    useCondition: Precondition // Must be true to allow item to be used
    actionsOnUse: GameAction[]
    actionsOnTurnStart?: GameAction[] // Runs if Item is in inventory on Turn start.
    actionsOnTurnEnd?: GameAction[] // Runs if Item is in inventory on Turn end.
}

// Dice
export interface Dice {
    // Behaviour
    type: DiceType
    values: number[] // Stored in interface so that it can be dynamically modified by certain dice effects
    modifiers: DiceModifierRef[]

    // Durability
    turnsLeft: number
}

export type DiceType = {
    // Appearance
    ref: string
    info: Information
    imgUrl: string

    // Behaviour
    values: number[]
    luck: number
    incompatibleModifiers: DiceModifierRef[] // Some unique dice behaviours may counteract modifier behaviours
    actionsOnRoll: GameAction[]

    // Stats as an item
    cost: number
    weight: number // Unique to just dice. A 'Dice' item is rolled in the shop, then these weights are used to pick the dice.
    overrideRarity?: ItemRarity
}

export type DiceModifier = {
    // Appearance
    ref: string,
    info: Information,

    // Uniqueness
    material: boolean, // Dice can only have one modifier marked as a material.

    // Effects
    // Modifier = multiplicative, Extra = additive
    costModifier: number // Shop cost is multiplied by this
    valueModifier: number // Rolled values are multiplied by this
    extraTurnsLeft: number // Added to turnsLeft on creation
    extraLuck: number
    actionsOnRoll: GameAction[] // Trigger before the DiceType ones, assuming no types cause (instant) death
    actionsOnEquip: GameAction[] // Queued by editCharacterDiceList upon the Dice being equipped.

    // Rarity
    // Doesn't use weights - Each DiceModifier has a % chance of being on any Dice that doesn't blacklist it.
    // A Dice can have multiple modifiers and hence rolls each chance independently. Due to this, it uses a low % chance to be present instead.
    chanceInTenThousand: number
}

// Status Effects
export interface StatusEffect {
    // Behaviour - defined by type
    type: StatusEffectType // All visuals defaults and actions to run. Includes modified regs inside

    // Lifespan - turnsLeft = -1 means endless/until death (depending on type)
    turnsLeft: number
}

export type StatusEffectType = {
    category: "positive" | "negative" | "other"

    // Display
    ref: string // Used for checking its presence
    info: Information
    colourOverride?: string // Colour uses category mapping by default
    imgOverride?: string // Image uses ref as a url by default

    // Flags
    hidden?: boolean // Does not show on UI if true
    unique?: boolean // Disallows multiple instances of this effect on one player
    uniqueStacking?: boolean // Changes the behaviour of unique effects to add duration to the existing effect instead of just overriding it
    uncurable?: boolean // Only applies for "negative" effects
    persistThroughDeath?: boolean // Effect is not cleansed upon dying
    runEndTurnWhilstDead?: boolean // If a char died on their turn, only run end-of-turn actions if this is true (effects which can run whilst dead such as money)

    // Behaviour
    regs: RegisterValues

    // Many different types of action conditions:

    // Effect gain/removal
    actionsOnEffectGain?: GameAction[] // Runs the moment the effect is given to a player, even if it isn't their turn
    actionsOnEffectEnd?: GameAction[] // Runs when the action expires either through turns or through death. These actions should only be stat changes.
    actionsOnLastTurnWithEffect?: GameAction[] // Runs when the action expires ONLY on its last turn. Used for niche mechanics such as death at end of turn.
    
    // Turn based
    actionsOnBeforeTurnStartTransition?: GameAction[] // actionsOnTurnStart which should run before the turn transition for better visualization
    actionsOnTurnStart?: GameAction[]
    actionsOnTurnEnd?: GameAction[]

    // Triggered from other actions
    //actionsOnDamage?: GameAction[] tbc needs implementation
    actionsOnCardPull?: GameAction[] // Rather niche, usually for effect removal on pulling a card
    actionsOnItemUse?: GameAction[] // Mainly for Bottled Chaos. Only triggers on actual Item use, not random items.
    actionsOnMovement?: GameAction[] // Runs on every movement ONLY on the players turn
}

// Used to customise specific instances of effects, allowing the constant types to be used as templates rather than precise effect definitions
export type StatusEffectTypeOverrides = {
    name?: string;
    description?: string;
    quip?: string;
    colourOverride?: string
    imgOverride?: string
    hidden?: boolean
    unique?: boolean
    uniqueStacking?: boolean
    uncurable?: boolean
    persistThroughDeath?: boolean
    runEndTurnWhilstDead?: boolean
}

// Cards
export type EventCard = {
    category: "blessing" | "curse" | "cataclysm" | "havoc" | "voice"

    // Display
    ref: string
    info: Information // Uses same info object as description box, but with a different UI design

    // Behaviour
    pullCondition: Precondition // If present, must equal true for the card to be rolled. Otherwise card will just be rerolled.
    actionsOnPull: GameAction[]
    preventDoubling: boolean // Some card actions can't be triggered multiple times (or would have no difference if done so).
    weightModifier: number // Multiplied to default weight when calculating card weights, makes a card more or less common. This system is better for cards due to more balanced weights.
}

// Events
export type TurnStartEvent = {
    ref: string // No info, all details are based on actionsOnPull

    // Pull Conditions
    mapSection: "global" | MapSectionRef
    weightModifier: number
    repeatable: boolean // If false, event can only occur once in an entire game across all characters
    allowBots: boolean // If false, event can't be pulled by bots
    pullCondition: Precondition // Any extra requirements for the specific event

    // Behaviour
    actionsOnPull: GameAction[]
}

// Diagnosis
export type Diagnosis = {
    category: "good" | "bad" | "extreme" // Uses category for weighting

    // Display
    ref: string,
    msgText: string, // Just uses the Message feature for display

    // Behaviour
    actionsOnPull: GameAction[]
}

// Visual wrapper for ScreenColourOverlay objects, used for vfx such as damage flashes and weather
export interface ScreenOverlay {
    // Used for deletion
    ref: string
    
    // Time
    creationTime: number

    // Visual
    colour: string
    restOpacity?: number
    fadeInTime?: number
    restTime?: number
    fadeOutTime?: number
    persistUntilNextTurn?: boolean
}

// Minigame metadata. Does not define the workings of the minigame, as that is controlled within its respective .svelte Component
export type Minigame = {
    // Meta
    ref: string
    info: Information // Uses display name and a long description
    colourScheme: ColourGradient
    category: MinigameTypes
    character: string // Ref to the character to display

    // Rounds
    maxRounds: number // Some games allow multiple rounds to be played, sometimes for gambling games to make/lose more money, others to get a running score
    enforceAllRounds: boolean // Some games don't require all rounds available to be played

    // Flags
    affectsMoney?: boolean,
    allowBots?: boolean,
    customDice?: boolean, // Makes use of special dice taken from what the player currently has equipped
    customDeck?: boolean, // Makes use of the game's Card Deck which is altered overtime
    requiresDiscord?: boolean, // The game uses discord DMs with the bot for progression. It will check that this is functional before running.
    requiresLibrary?: boolean, // The game makes use of an external library. It will check that the library is functional before running.

    disablePractice?: boolean
}

export type MinigameTypes = "solo" | "trivia" | "duel" | "all_players"

export type MinigameResult = {
    char: GameCharacter // Assigns the results to a specific character
    score: number // Should vary in terms of expected value but for all minigames higher = better
    moneyChange: number // Some minigames affect money, so this denotes how much the char should gain/lose
}

export type MinigameAwaitingDiscordMessageConfig = {
    prompt: string // Message at top of component
    initialMessage: string // First message DM'd to players by bot
    msgAttachmentUrl?: string // If an image is to be sent with the initial message
    expectedMessageRegex: RegExp | string
    expectedMessageDesc: string // Response to invalid messages
}

export type DiscordPromptResponses = Partial<Record<GameCharacter['charId'], string>> // Stores discord responses

export interface PlayingCard {
    suit: string
    values: number[] // Array to allow multiple value functionality, such as Ace be 1 and 11. values[0] will be used for display
    pokerValues: number[] // A different hidden value set for calculating hierarchy of cards in poker-based gamemodes (King is 13, for example)
    charOverride: string
    largeLetter: boolean // If true, displays charOverride instead of the pips
    name?: string // Custom name for some cards
}

export interface PokerHand {
    ref: string
    info: Information
    baseBalatroChips: number
    baseBalatroMult: number
}
