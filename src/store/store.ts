import { writable} from 'svelte/store'
import { type StatusEffect, type GameAction, type GameCharacter, type MapSectionLayout, type ScreenOverlay, type Information, type Trap, type EventCard, type RegisterValues, type ColourGradient, type Dice, type Item, type Tile, type GameCharDisplay, type ShopConfig, type MinigameResult, type PlayingCard } from '../types/types'
import type { CharacterMoveAnims } from '../helpers/char-animations'
import type { MinigameRef } from '../constants/minigames'
import type { EventRef } from '../constants/events'
import { START_MUSIC_VOLUME } from '../constants/game-config'

// Main Queues
export const actionQueue = writable<GameAction[]>([])
export const turnQueue = writable<number[]>([]) // Stores CharIds

// Save-related
export const saveLoaded = writable<boolean>(false) // Flag for whether the game is running from loading a save, bypasses some gameloop actions
export const autosavingIcon = writable<boolean>(false) // Shows autosave icon

// For debug
export const debugModeActionQueue = writable<boolean>(false)
export const debugModeNextAction = writable<boolean>(false)

// Characters
export const currentCharId = writable<number>(0)
export const characterList = writable<GameCharacter[]>([]) // Players and Bots

// Tile Reactivity
export const fireTileUpdate = writable<boolean>(false) // On update, Tiles will react and change if needed
export const fireDimensionUpdate = writable<boolean>(false) // On update, the Map will react and change to the new dimension

// Map Details
export const dimensionalMapSectionList = writable<MapSectionLayout[][]>([]) // [DimensionID][TileID] - also used for full list of tiles (just flatten it)
export const droppedItemTraps = writable<Trap[]>([]) // Caches all dropped items. Used for easier access to dropped Items without needing to scan all Tiles.
export const modifiedTiles = writable<Tile[]>([]) // Tracks all tiles changed from the deterministic map - used for autosave
export const destroyedTileIds = writable<number[]>([])

// Song Stack
export const songStack = writable<{song: string, prio: number}[]>([])
export const musicVolumeModifier = writable<number>(START_MUSIC_VOLUME)

// Turn
export const turnNum = writable<number>(0)
export const currentCharIdTurn = writable<number>(1)
export const playerTurnQueueCycleTemplate = writable<number[]>([]) // Stores the current order of turns to be repeated in turn queue
export const playerTurnsUntilNextMinigame = writable<number>(0)
export const endTurnEarly = writable<boolean>(false)
export const movementsRemaining = writable<number>(0) // Used to tell tiles to queue another movement when a player passes it
export const movementMultiplier = writable<number>(1)

// Status Checks
export const characterInItemPhase = writable<boolean>(false) // Sets to true at start of turn, then false after dice button is clicked
export const characterInputOnTurn = writable<boolean>(false) // Sets to true to fire a listener for either item usage or button click
export const showingInventory = writable<boolean>(false)
export const awaitingDiceButton = writable<boolean>(false)
export const rollingDiceDisplay = writable<boolean>(false)
export const currentlyExecutingActions = writable<boolean>(false) // Cannot be derived as it needs to be set to false AFTER the final action executes.

// Status Checks (bots special)
export const botHasItemsToUse = writable<boolean>(false) // Disables the dice button whilst a bot has items to go through
export const botCloseInventoryRequest = writable<boolean>(false) // Only used to trigger automatic inventory closing for bots

// Global Status Effects
export const globalStatusEffects = writable<StatusEffect[]>([])
export const fireEffectDurationUpdate = writable<boolean>(false) // Forces status effects to react to uniqueStacking duration updates

// Other Global Stats to lower effect bloating
export const voiceRuleExtraDuration = writable<number>(0)
export const itemPriceInflationMult = writable<number>(1)

// Game finish cutscene
export const turnCharReachedEnding = writable<boolean>(false)
export const playEndingCutsceneForCharacter = writable<GameCharacter | undefined>(undefined)
export const gameWinnerId = writable<number>(0)

// Event Card Display
export const showCardDisplay = writable<boolean>(false)
export const cardDisplayReference = writable<EventCard>(undefined)

// Playing Card Deck
export const playingCardDeck = writable<PlayingCard[]>([])

// Description Box Display
export const showDescriptionBox = writable<boolean>(false)
export const descriptionBoxContents = writable<Information>({name: "No title set.", description: "No description set."})
export const descriptionBoxRegisterContext = writable<RegisterValues>(undefined)
export const descriptionBoxExtraLines = writable<string[]>([]) // Extra smaller contexts, usually for dice modifiers.

// Killfeed
export const feedMessages = writable<{msg: string, turn: number}[]>([])

// Message Display
export const showingMessage = writable<boolean>(false)
export const messageToDisplay = writable<string>("No message has been set.")
export const messageCharacterToDisplay = writable<GameCharDisplay | undefined>(undefined)
export const messageItemToDisplay = writable<Item | undefined>(undefined)

// Alert Display
export const showingAlert = writable<boolean>(false)
export const alertDisplayDetails = writable<{
    message: string,
    colour: ColourGradient,
}>({message: "!", colour: {cols: ['#FFFFFF'], dir: 0}})
export const alertItemDisplay = writable<Item | undefined>(undefined)

// Event History
export const turnStartEventHistory = writable<EventRef[]>([])

// Dialogue Display
export const showingDialogue = writable<boolean>(false)
export const proceedFromDialogue = writable<boolean>(false)
export const dialogueInstantClose = writable<boolean>(false) // Causes the element to disappear the moment a line stops typing
export const dialogueCharacterToDisplay = writable<GameCharDisplay | undefined>(undefined)
export const dialogueText = writable<string>("Hello World.") 

// Choice Display
export const choicePrompt = writable<string>("No choice prompt has been set.")
export const choiceList = writable<string[]>([])
export const choiceIgnoreStupidity = writable<boolean>(false) // For special cases where stupidity shouldn't be applied
export const awaitingChoice = writable<boolean>(false)
export const tileChoiceId = writable<number | null>(null)
export const tileIdsToChoose = writable<number[]>([]) // Contains all IDs to highlight and allow to be clicked
export const itemChoice = writable<Item | null>(null)
export const itemsToChoose = writable<Item[]>([])
export const playingCardChoice = writable<PlayingCard | null>(null)
export const playingCardsToChoose = writable<PlayingCard[]>([])

// Shop Display
export const showingShop = writable<boolean>(false)
export const currentShopConfig = writable<ShopConfig>({
    whitelistRarities: ["common", "uncommon", "rare", "epic", "legendary"],
    whitelistItems: [], 
    diceFrequency: 0.2,
    corruptFrequency: 0,
    priceMult: 1,
    totalItems: 3,
    sellMult: 1,
    streamlineFactor: 1,
    rerollCost: 20,
})
export const shopRerolls = writable<number>(1)

// Game Action Memory - Registers for values updated and used by actions
export const lastChoiceSelectionIndex = writable<number>(0)
export const numValueReg = writable<number>(0) // For misc use cases that need stored number values
export const rngRangeValueReg1 = writable<number>(0)
export const rngRangeValueReg2 = writable<number>(0)
export const tileReg = writable<Tile>(undefined)
export const tileListReg = writable<Tile[]>([]) // For storing a specific tileList needed multiple times
export const tileListLoopReg = writable<Tile>(undefined) // For use with tlLists and loop systems to run similar actions on multiple tiles
export const charReg = writable<GameCharacter>(undefined)
export const charListReg = writable<GameCharacter[]>([]) // For storing a specific charList needed multiple times
export const charListLoopReg = writable<GameCharacter>(undefined) // For use with chLists and loop systems to run similar actions on multiple characters
export const botCharReg = writable<GameCharacter>(undefined) // Stores the last bot created
export const effectReg = writable<StatusEffect>(undefined)
export const effectOwnerReg = writable<GameCharacter>(undefined)
export const itemReg = writable<Item>(undefined)
export const itemListReg = writable<Item[]>([])
export const itemPrecondCheckReg = writable<Item>(undefined) // Special register for storing an item to be used by the usage precondition checker
export const itemUserReg = writable<GameCharacter>(undefined) // Can't use item.owner since it is erased on final use
export const trapReg = writable<Trap>(undefined)
export const diceReg = writable<Dice>(undefined)
export const diceRollValueReg = writable<number>(0) // Singular dice roll value
export const lastCardPulledReg = writable<EventCard>(undefined) // Stores the last card which was pulled
export const playingCardListReg = writable<PlayingCard[]>([]) // Usually actions need the full list after a choice is made
export const playingCardListLoopReg = writable<PlayingCard>(undefined)
export const damageDealtReg = writable<{ // Stores the last damage dealt for specific uses
    value: number,
    healthLost: number, // Caps at the receiver's health prior to taking damage
    culprit: GameCharacter,
    target: GameCharacter,
    specialCase: string, // Used for certain outcomes of damage such as "blocked" or "parried"
}>(undefined)

// VFX Related
export const mapScrollPosition = writable<number>(0)
export const characterMoveAnimation = writable<CharacterMoveAnims>("walk") // Defines the displayed animation for movement between tiles
export const runTransitionOverlay = writable<boolean>(false)
export const transitionOverlayDuration = writable<number>(1) // Seconds
export const screenOverlays = writable<ScreenOverlay[]>([])
export const diceRolledNumberOverride = writable<{num: number, col: string} | undefined>(undefined)

// Minigames
export const runningMinigame = writable<boolean>(false)
export const minigamePlayers = writable<GameCharacter[]>([])
export const minigameCurrentTurnChar = writable<GameCharacter | undefined>(undefined)
export const minigameGameChooser = writable<GameCharacter>(undefined)
export const minigameHistory = writable<Partial<Record<MinigameRef, number>>>({})
export const minigameChoices = writable<MinigameRef[]>([])
export const currentMinigame = writable<MinigameRef | undefined>(undefined)
export const practiceModeOn = writable<boolean>(false)
export const minigameCurrentRoundNum = writable<number>(0)
export const minigameRoundCountOverride = writable<number | undefined>(undefined)
export const closeMinigameDisplay = writable<boolean>(false)
export const minigameRoundResult = writable<MinigameResult[]>([])
export const minigameTotalResults = writable<MinigameResult[]>([])
export const turnCycleMinigamePlayerRankings = writable<GameCharacter[]>([])