import { get } from "svelte/store";
import { characterList, characterMoveAnimation, currentCharId, currentCharIdTurn, destroyedTileIds, droppedItemTraps, endTurnEarly, feedMessages, gameWinnerId, globalStatusEffects, itemPriceInflationMult, minigameHistory, modifiedTiles, playerTurnQueueCycleTemplate, playerTurnsUntilNextMinigame, playingCardDeck, screenOverlays, turnNum, turnQueue, turnStartEventHistory, voiceRuleExtraDuration,} from "../store/store";
import type { Dice, GameCharacter, Item, NotificationWrapper, PlayingCard, RegisterValues, ScreenOverlay, StatusEffect, StatusEffectType, Tile, Trap, } from "../types/types";
import type { EventRef } from "../constants/events";
import type { MinigameRef } from "../constants/minigames";
import { DICE, type DiceTypeRef } from "../constants/dice";
import { ALL_ITEMS, type ItemTypeRef } from "../constants/items";
import { getAllTiles, getTileFromId } from "./map-utils";
import { TRAP_TYPES, type TrapTypeRef } from "../constants/traps";
import { ALL_JOBS, type JobRef } from "../constants/jobs";
import { TILE_TYPES, type TileTypeRef } from "../constants/tiles";
import { DYNAMIC_MAP_STRUCTURE, PLAYER_LIST } from "../constants/game-config";
import { STATUS_EFFECT_TYPES, type StatusEffectRef } from "../constants/status-effects";
import { runAction_deleteTile } from "./actions";

export const SAVE_FORMAT_VERSION = 1;

// ==========================================
// 1. JSON-Safe Serialized Types
// ==========================================

export type SavedDice = Omit<Dice, "type"> & {
    type: {
        ref: Dice["type"]["ref"];
    };
};

export type SavedItem = Omit<Item, "type" | "diceRef" | "owner"> & {
    type: Pick<Item["type"], "ref" | "regs" | "info" | "cost">;
    diceRef?: SavedDice;
    ownerId?: number;
};

export type SavedTrap = Omit<Trap, "type" | "onTile" | "sourcePlayer" | "itemRef"> & {
    type: {
        ref: Trap["type"]["ref"];
        regs: RegisterValues;
    };
    onTileId: number;
    sourcePlayerId?: number;
    itemRef?: SavedItem;
};

export type SavedTile = Omit<Tile, "type" | "nextTiles" | "prevTiles" | "traps"> & {
    type: {
        ref: Tile["type"]["ref"];
        baseRegs: RegisterValues;
    };
    nextTileIds: number[];
    prevTileIds: number[];
    traps: SavedTrap[];
};

// Automatically strips any property typed as GameAction[] (including future ones like actionsOnDamage)
type ActionArrayKeys<T> = {
    [K in keyof T]-?: NonNullable<T[K]> extends ((...args: any[]) => any)[] ? K : never;
}[keyof T];

export type SavedStatusEffectType = Omit<
    StatusEffectType,
    ActionArrayKeys<StatusEffectType>
>;

export type SavedStatusEffect = Omit<StatusEffect, "type"> & {
    type: SavedStatusEffectType;
};

export type SavedNotificationWrapper = Omit<NotificationWrapper, "itemDisplay"> & {
    itemDisplay?: SavedItem;
};

export type SavedCharacter = Omit<
    GameCharacter,
    | "onTile"
    | "spawnTile"
    | "overworldReturnTile"
    | "job"
    | "items"
    | "dice"
    | "statusEffects"
    | "notificationsForNextTurn"
> & {
    onTileId: number;
    spawnTileId: number;
    overworldReturnTileId?: number;
    job: {
        ref: GameCharacter["job"]["ref"];
    };
    items: SavedItem[];
    dice: SavedDice[];
    statusEffects: SavedStatusEffect[];
    notificationsForNextTurn: SavedNotificationWrapper[];
};

export interface SaveFile {
    version: number;
    savedAt: string;

    config: {
        playerList: string[];
        mapStructure: string[];
    };

    // Graph-linked & slimmed entities
    modifiedTiles: SavedTile[];
    characters: SavedCharacter[];
    droppedItemTraps: SavedTrap[];

    // Plain-data stores
    stores: {
        destroyedTileIds: number[];
        turnQueue: number[];
        currentCharId: number;
        turnNum: number;
        currentCharIdTurn: number;
        playerTurnQueueCycleTemplate: number[];
        playerTurnsUntilNextMinigame: number;
        endTurnEarly: boolean;
        globalStatusEffects: SavedStatusEffect[];
        voiceRuleExtraDuration: number;
        itemPriceInflationMult: number;
        playingCardDeck: PlayingCard[];
        feedMessages: { msg: string; turn: number }[];
        turnStartEventHistory: EventRef[];
        screenOverlays: ScreenOverlay[];
        minigameHistory: Partial<Record<MinigameRef, number>>;
        gameWinnerId: number;
    };
}

// ==========================================
// 2. Object -> ID & Slim Serializers
// ==========================================

export function serializeDice(dice: Dice): SavedDice {
    const { type, ...rest } = dice;
    return {
        ...rest,
        type: {
            ref: type.ref,
        },
    };
}

export function serializeItem(item: Item): SavedItem {
    const { type, diceRef, owner, ...rest } = item;
    return {
        ...rest,
        type: {
            ref: type.ref,
            regs: type.regs,
            info: type.info,
            cost: type.cost,
        },
        diceRef: diceRef ? serializeDice(diceRef) : undefined,
        ownerId: owner?.charId,
    };
}

export function serializeTrap(trap: Trap): SavedTrap {
    const { type, onTile, sourcePlayer, itemRef, ...rest } = trap;
    return {
        ...rest,
        type: {
            ref: type.ref,
            regs: type.regs,
        },
        onTileId: onTile.tileId,
        sourcePlayerId: sourcePlayer?.charId,
        itemRef: itemRef ? serializeItem(itemRef) : undefined,
    };
}

export function serializeTile(tile: Tile): SavedTile {
    const { type, nextTiles, prevTiles, traps, ...rest } = tile;
    return {
        ...rest,
        type: {
            ref: type.ref,
            baseRegs: type.baseRegs,
        },
        nextTileIds: nextTiles.map((t) => t.tileId),
        prevTileIds: prevTiles.map((t) => t.tileId),
        traps: traps.map(serializeTrap),
    };
}

export function serializeStatusEffect(effect: StatusEffect): SavedStatusEffect {
    const {
        actionsOnEffectGain,
        actionsOnEffectEnd,
        actionsOnLastTurnWithEffect,
        actionsOnBeforeTurnStartTransition,
        actionsOnTurnStart,
        actionsOnTurnEnd,
        actionsOnCardPull,
        actionsOnItemUse,
        actionsOnMovement,
        ...serializableType
    } = effect.type;

    return {
        turnsLeft: effect.turnsLeft,
        type: serializableType,
    };
}

export function serializeNotificationWrapper(
    notification: NotificationWrapper
): SavedNotificationWrapper {
    const { itemDisplay, ...rest } = notification;
    return {
        ...rest,
        itemDisplay: itemDisplay ? serializeItem(itemDisplay) : undefined,
    };
}

export function serializeCharacter(char: GameCharacter): SavedCharacter {
    const {
        onTile,
        spawnTile,
        overworldReturnTile,
        job,
        items,
        dice,
        statusEffects,
        notificationsForNextTurn,
        ...rest
    } = char;

    return {
        ...rest,
        onTileId: onTile.tileId,
        spawnTileId: spawnTile.tileId,
        overworldReturnTileId: overworldReturnTile?.tileId,
        job: {
            ref: job.ref,
        },
        items: items.map(serializeItem),
        dice: dice.map(serializeDice),
        statusEffects: statusEffects.map(serializeStatusEffect),
        notificationsForNextTurn: notificationsForNextTurn.map(
            serializeNotificationWrapper
        ),
    };
}

// ==========================================
// 3. Save Builder & Local Disk Writer
// ==========================================

export function buildSaveFile(): SaveFile {
    // Deduplicate modifiedTiles by tileId in case the same tile was modified multiple times
    const uniqueModifiedTiles = Array.from(
        new Map(get(modifiedTiles).map((tile) => [tile.tileId, tile])).values()
    );

    return {
        version: SAVE_FORMAT_VERSION,
        savedAt: new Date().toISOString(),
        config: {
            playerList: [...PLAYER_LIST],
            mapStructure: [...DYNAMIC_MAP_STRUCTURE],
        },
        modifiedTiles: uniqueModifiedTiles.map(serializeTile),
        characters: get(characterList).map(serializeCharacter),
        droppedItemTraps: get(droppedItemTraps).map(serializeTrap),
        stores: {
            destroyedTileIds: get(destroyedTileIds),
            turnQueue: get(turnQueue),
            currentCharId: get(currentCharId),
            turnNum: get(turnNum),
            currentCharIdTurn: get(currentCharIdTurn),
            playerTurnQueueCycleTemplate: get(playerTurnQueueCycleTemplate),
            playerTurnsUntilNextMinigame: get(playerTurnsUntilNextMinigame),
            endTurnEarly: get(endTurnEarly),
            globalStatusEffects: get(globalStatusEffects).map(serializeStatusEffect),
            voiceRuleExtraDuration: get(voiceRuleExtraDuration),
            itemPriceInflationMult: get(itemPriceInflationMult),
            playingCardDeck: get(playingCardDeck),
            feedMessages: get(feedMessages),
            turnStartEventHistory: get(turnStartEventHistory),
            screenOverlays: get(screenOverlays),
            minigameHistory: get(minigameHistory),
            gameWinnerId: get(gameWinnerId),
        },
    };
}

export async function saveGame(fileName: string = "autosave"): Promise<void> {
    const saveData = buildSaveFile();

    const response = await fetch("/__save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            fileName,
            data: saveData,
        }),
    });

    if (!response.ok) {
        throw new Error(`Failed to write save file "${fileName}": ${await response.text()}`);
    }
}

// ==========================================
// 4. ID & Slim -> Object Deserializers (Rehydration)
// ==========================================

export function deserializeDice(saved: SavedDice): Dice {
    const { type, ...rest } = saved;
    return {
        ...rest,
        type: {
            ...DICE[type.ref as DiceTypeRef],
        },
    };
}

export function deserializeItem(
    saved: SavedItem,
    charById: Map<number, GameCharacter>
): Item {
    const { type, diceRef, ownerId, ...rest } = saved;
    return {
        ...rest,
        type: {
            ...ALL_ITEMS[type.ref as ItemTypeRef],
            regs: structuredClone(type.regs),
            info: structuredClone(type.info),
            cost: type.cost,
        },
        diceRef: diceRef ? deserializeDice(diceRef) : undefined,
        owner: ownerId !== undefined ? charById.get(ownerId) : undefined,
    };
}

export function deserializeTrap(
    saved: SavedTrap,
    charById: Map<number, GameCharacter>
): Trap {
    const { type, onTileId, sourcePlayerId, itemRef, ...rest } = saved;
    const onTile = getTileFromId(onTileId);
    if (!onTile) {
        throw new Error(`Save file corrupted: missing tileId ${onTileId} for trap`);
    }

    return {
        ...rest,
        type: {
            ...TRAP_TYPES[type.ref as TrapTypeRef],
            regs: structuredClone(type.regs),
        },
        onTile,
        sourcePlayer:
            sourcePlayerId !== undefined ? charById.get(sourcePlayerId) : undefined,
        itemRef: itemRef ? deserializeItem(itemRef, charById) : undefined,
    };
}

export function deserializeStatusEffect(saved: SavedStatusEffect): StatusEffect {
    return {
        turnsLeft: saved.turnsLeft,
        type: {
            ...STATUS_EFFECT_TYPES[saved.type.ref as StatusEffectRef],
            ...saved.type,
            regs: structuredClone(saved.type.regs),
        },
    };
}

export function deserializeNotificationWrapper(
    saved: SavedNotificationWrapper,
    charById: Map<number, GameCharacter>
): NotificationWrapper {
    const { itemDisplay, ...rest } = saved;
    return {
        ...rest,
        itemDisplay: itemDisplay
            ? deserializeItem(itemDisplay, charById)
            : undefined,
    };
}

function getRequiredTile(tileId: number): Tile {
    const tile = getTileFromId(tileId);
    if (!tile) {
        throw new Error(`Save file corrupted: missing tileId ${tileId}`);
    }
    return tile;
}

function arraysMatchExactly(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((value, index) => value === b[index]);
}

function validateSaveConfig(saveData: SaveFile): void {
    if (!saveData.config) {
        throw new Error(
            "Save file is missing config metadata (PLAYER_LIST / DYNAMIC_MAP_STRUCTURE)."
        );
    }

    if (!arraysMatchExactly(saveData.config.playerList, PLAYER_LIST)) {
        throw new Error(
            `PLAYER_LIST mismatch on save load.\n` +
            `Expected (save): [${saveData.config.playerList.join(", ")}]\n` +
            `Actual (current): [${PLAYER_LIST.join(", ")}]`
        );
    }

    if (!arraysMatchExactly(saveData.config.mapStructure, DYNAMIC_MAP_STRUCTURE)) {
        throw new Error(
            `DYNAMIC_MAP_STRUCTURE mismatch on save load.\n` +
            `Expected (save): [${saveData.config.mapStructure.join(", ")}]\n` +
            `Actual (current): [${DYNAMIC_MAP_STRUCTURE.join(", ")}]`
        );
    }
}

// ==========================================
// 5. Save Loader & Store Restorer
// ==========================================

/**
 * Applies a parsed SaveFile onto the already-generated deterministic base map and Svelte stores.
 */
export function applySaveFile(saveData: SaveFile): void {
    // Since the save file doesn't store the whole map, but stores tiles with traps on them, it needs to
    // clean the to-be-overridden map of traps that are newly generated but not in the save
    getAllTiles().forEach(t => t.traps = [])

    validateSaveConfig(saveData);

    // PASS 1: Instantiate GameCharacter shells and index by charId so Traps and Items can link to them
const charById = new Map<number, GameCharacter>();
    const rebuiltCharacters: GameCharacter[] = saveData.characters.map((saved) => {
        const {
            onTileId,
            spawnTileId,
            overworldReturnTileId,
            job,
            items,
            dice,
            statusEffects,
            notificationsForNextTurn,
            ...rest
        } = saved;

        const char: GameCharacter = {
            ...rest,
            onTile: undefined!,
            spawnTile: undefined!,
            overworldReturnTile: undefined,
            job: {
                ...ALL_JOBS[job.ref as JobRef],
            },
            items: [],
            dice: dice.map(deserializeDice),
            statusEffects: statusEffects.map(deserializeStatusEffect),
            notificationsForNextTurn: [],
        };

        charById.set(char.charId, char);
        return char;
    });

    // PASS 2A: Patch modified tiles on the deterministic base map in-place
    const rebuiltModifiedTiles: Tile[] = saveData.modifiedTiles.map((saved) => {
        const tile = getRequiredTile(saved.tileId);
        const { type, nextTileIds, prevTileIds, traps, ...rest } = saved;

        Object.assign(tile, rest);
        tile.type = {
            ...TILE_TYPES[type.ref as TileTypeRef],
            baseRegs: structuredClone(type.baseRegs),
        };
        tile.nextTiles = nextTileIds.map(getRequiredTile);
        tile.prevTiles = prevTileIds.map(getRequiredTile);
        tile.traps = traps.map((t) => deserializeTrap(t, charById));

        return tile;
    });

    // PASS 2B: Wire up character tile pointers and inventories
    characterMoveAnimation.set("teleport") // Makes them move straight to tile without animation
    for (let i = 0; i < saveData.characters.length; i++) {
        const saved = saveData.characters[i];
        const char = rebuiltCharacters[i];

        char.onTile = getRequiredTile(saved.onTileId);
        char.spawnTile = getRequiredTile(saved.spawnTileId);
        char.overworldReturnTile =
            saved.overworldReturnTileId !== undefined
                ? getRequiredTile(saved.overworldReturnTileId)
                : undefined;
        char.items = saved.items.map((item) => deserializeItem(item, charById));
        char.notificationsForNextTurn = saved.notificationsForNextTurn.map((n) =>
            deserializeNotificationWrapper(n, charById)
        );
    }

    // PASS 2C: Rebuild droppedItemTraps, reusing the exact Trap instance already placed on the tile
    const claimedTileTraps = new Set<Trap>();
    const rebuiltDroppedItemTraps: Trap[] = saveData.droppedItemTraps.map((saved) => {
        const tile = getRequiredTile(saved.onTileId);
        const matchingTrapOnTile = tile.traps.find(
            (trap) =>
                !claimedTileTraps.has(trap) &&
                trap.type.ref === saved.type.ref &&
                trap.durability === saved.durability &&
                trap.itemRef?.type.ref === saved.itemRef?.type.ref
        );

        if (matchingTrapOnTile) {
            claimedTileTraps.add(matchingTrapOnTile);
            return matchingTrapOnTile;
        }

        return deserializeTrap(saved, charById);
    });

    // PASS 2D: Destroy all tiles necessary
    const tilesToDestroy = saveData.stores.destroyedTileIds.map(id => getTileFromId(id))
    tilesToDestroy.forEach(t => runAction_deleteTile(t))

    // PASS 3: Commit all restored values to Svelte stores
    modifiedTiles.set(rebuiltModifiedTiles);
    characterList.set(rebuiltCharacters);
    droppedItemTraps.set(rebuiltDroppedItemTraps);

    const { stores } = saveData;
    turnQueue.set(stores.turnQueue);
    currentCharId.set(stores.currentCharId);
    turnNum.set(stores.turnNum);
    currentCharIdTurn.set(stores.currentCharIdTurn);
    playerTurnQueueCycleTemplate.set(stores.playerTurnQueueCycleTemplate);
    playerTurnsUntilNextMinigame.set(stores.playerTurnsUntilNextMinigame);
    endTurnEarly.set(stores.endTurnEarly);
    globalStatusEffects.set(
        stores.globalStatusEffects.map(deserializeStatusEffect)
    );
    voiceRuleExtraDuration.set(stores.voiceRuleExtraDuration);
    itemPriceInflationMult.set(stores.itemPriceInflationMult);
    playingCardDeck.set(stores.playingCardDeck);
    feedMessages.set(stores.feedMessages);
    turnStartEventHistory.set(stores.turnStartEventHistory);
    screenOverlays.set(stores.screenOverlays);
    minigameHistory.set(stores.minigameHistory);
    gameWinnerId.set(stores.gameWinnerId)
}

/**
 * Fetches a save file from /saves and restores the game state.
 */
export async function loadGame(fileName: string = "autosave"): Promise<void> {
    const response = await fetch(`/__load?fileName=${encodeURIComponent(fileName)}`);

    if (!response.ok) {
        throw new Error(`Failed to load save file "${fileName}": ${await response.text()}`);
    }

    const saveData = (await response.json()) as SaveFile;
    applySaveFile(saveData);
}