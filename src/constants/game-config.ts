// CONFIG
// Constant used for game setup dependent on how the group wants to play

import { getThisSessionPlayerList } from "./players"

// Players
export const PLAYER_LIST = getThisSessionPlayerList() // seperated to hide personal info

// Map
export const DYNAMIC_MAP_STRUCTURE = ["desert", "casino", "backrooms", "twilight", "glass"]

// Saves
export const TURNS_BETWEEN_SAVES = 1 // 1 = every turn autosave.

// Turn Cycle
export const PLAYER_TURN_CYCLES_PER_MINIGAME = 3 // Actually tracks [this * PLAYER_LIST.length] turns

// Player Base Stats
export const DEFAULT_BASE_MAX_HP = 10
export const STARTING_MONEY = 20

// Gameplay Settings
export const DICE_DEFAULT_DURABILITY = 3
export const MAX_CHARACTERS = 12 // Prevents bots from being spawned if this limit is reached
export const IMMORTAL_MOVEMENT_CAP = 50 // The limit on how much movement can be achieved with Immortality active
export const VOICE_RULE_DEFAULT_DURATION = 3
export const NON_GLOBAL_EVENT_WEIGHT_MODIFIER = 5 // How much more likely non-global events are to occur due to being location limited
export const TWILIGHT_TILE_EMPTY_CHANCE = 0.3 // Rough % of Twilight Forest RNG Tiles being blank
export const CARD_HISTORY_LIMIT = 20 // Max amount of cards in a player's card history
export const DECK_CARD_MINIMUM = 30 // Minimum number of cards needed to be present in the deck
export const DECK_RANK_TOTAL_MINIMUM = 60 // Minimum total rank of cards in the deck.

// Game Ver
export const GAME_VERSION = 'v1.1.0';

// Debug Settings
export const GAMEMASTER_REF = "danny"
export const DISCORD_DM_ONLY_GM = true
export const SKIP_MENU_INTRO = true
export const START_MUSIC_VOLUME = 20