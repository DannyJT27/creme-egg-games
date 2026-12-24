import { get } from "svelte/store";
import { MapDimension, type Dice, type EventCard, type GameCharacter, type Item, type ItemRarity, type NotificationWrapper, type RegisterValues, type StatusEffect, type WeightedItem } from "../types/types";
import { characterList, currentCharIdTurn, droppedItemTraps, globalStatusEffects, minigameHistory, minigamePlayers } from "../store/store";
import { ALL_CARDS, type EventCardRef } from "../constants/cards";
import { type StatusEffectRef } from "../constants/status-effects";
import { DICE, DICE_MODIFIERS, type DiceModifierRef, type DiceTypeRef } from "../constants/dice";
import { generateCorruptedNumReg, randomNumberRange, rollRandomDiceModifiers, randomSingleElementFromWeightedList } from "./rng";
import { CARD_PULL_HISTORY_LIMIT, DICE_DEFAULT_DURABILITY, MAX_CHARACTERS, MAX_DICE_EQUIPPED, MAX_ITEMS_HELD, TURN_SHOPS_BEFORE_FIRST_MINIGAME } from "../constants/game-config";
import { ALL_ITEMS, type ItemTypeRef } from "../constants/items";
import { runDynamicAction_loadReg_itemInfoForPrecond, runDynamicAction_loadReg_itemUserInfo } from "./actions";
import { getTileDimension, getTileGlobalXPos } from "./map-utils";
import { chList_alive } from "./action-utils/list-filters";
import { computeEffectiveValue_diceEquippedLimit, computeEffectiveValue_itemHeldLimit, computeEffectiveValue_maxHealth } from "./action-utils/action-value-effects";
import { ALL_MINIGAMES, type MinigameRef } from "../constants/minigames";

// Getters
export function getCharFromId(id: number) : GameCharacter {
    const list = get(characterList)
    const ch = list.find(c => c.charId === id)
    if (!ch) {
        console.error("Invalid character ID " + id + " - no character was found. Returning " + list[0].display.displayName + " character as failsafe.")
        return list[0]
    } else {
        return ch
    }
}

export function getCharFromRef(ref: string) : GameCharacter {
    const list = get(characterList)
    const ch = list.find(c => c.display.refName === ref)
    if (!ch) {
        console.error("Invalid character Ref " + ref + " - no character was found. Returning " + list[0].display.displayName + " character as failsafe.")
        return list[0]
    } else {
        return ch
    }
}

// Next-turn action queueing 
export function queueCharNotifications(ch: GameCharacter, notis: NotificationWrapper[], priority: boolean = false, ignoreDeath: boolean = false) {
    if(!isCharAlive(ch) && !ignoreDeath) return; // If a player has died, actions cannot be run on them unless ignoreDeath is true
    
    if(priority) {
        // Put at front of queue
        ch.notificationsForNextTurn = [...notis, ...ch.notificationsForNextTurn]
    }
    else {
        ch.notificationsForNextTurn = [...ch.notificationsForNextTurn, ...notis]
    }
}

// Stat checks

// Returns the full char list sorted by position placement
export function fullCharListByPlacement() : GameCharacter[] {
    const allChars = get(characterList)
    const endPlacements = allChars
        .filter(c => isCharInDimension(c, MapDimension.end))
        .sort((a, b) => getTileGlobalXPos(b.onTile) - getTileGlobalXPos(a.onTile))

    const remainingPlacements = allChars
        .filter(c => !isCharInDimension(c, MapDimension.end))
        .sort((a, b) => {
            const tileA = isCharInDimension(a, MapDimension.overworld) ? a.onTile : (a.overworldReturnTile ?? a.spawnTile)
            const tileB = isCharInDimension(b, MapDimension.overworld) ? b.onTile : (b.overworldReturnTile ?? b.spawnTile)
            return getTileGlobalXPos(tileB) - getTileGlobalXPos(tileA)
        })

    return [...endPlacements, ...remainingPlacements]
}

export function isCharAlive(ch: GameCharacter = getCurrentTurnCharObj()) : boolean {
    return ch.currentHealth > 0
}

export function charMaxHP(ch: GameCharacter = getCurrentTurnCharObj()) : number {
    return computeEffectiveValue_maxHealth(ch.maxHealth, ch)
}

// This only considers characters in the same dimension, returning true if no one in that dimension is ahead of him.
export function isCharInFirst(ch: GameCharacter = getCurrentTurnCharObj()) : boolean {
    const furthestXpos = Math.max(...get(characterList)
        .filter(c => getTileDimension(c.onTile) === getTileDimension(ch.onTile))
        .map(c => getTileGlobalXPos(c.onTile)))
    return getTileGlobalXPos(ch.onTile) == furthestXpos
}

// This only considers characters in the same dimension, returning true if no one in that dimension is behind him.
export function isCharInLast(ch: GameCharacter = getCurrentTurnCharObj()) : boolean {
    const lastXpos = Math.min(...get(characterList)
        .filter(c => getTileDimension(c.onTile) === getTileDimension(ch.onTile))
        .map(c => getTileGlobalXPos(c.onTile)))
    return getTileGlobalXPos(ch.onTile) == lastXpos
}

export function charCorruptableItems(ch: GameCharacter = getCurrentTurnCharObj()) : number {
    return ch.items.filter(i => isItemCorruptable(i.type.ref, true)).length
}

export function charCanGetItems(ch: GameCharacter = getCurrentTurnCharObj()) : boolean {
    return ch.items.length < computeEffectiveValue_itemHeldLimit(MAX_ITEMS_HELD, ch)
}

export function charRemainingItemSlots(ch: GameCharacter = getCurrentTurnCharObj()) : number {
    return computeEffectiveValue_itemHeldLimit(MAX_ITEMS_HELD, ch) - ch.items.length
}

export function charCanEquipDice(ch: GameCharacter = getCurrentTurnCharObj()) : boolean {
    return ch.dice.length < computeEffectiveValue_diceEquippedLimit(MAX_DICE_EQUIPPED, ch)
}

export function charCanOpenTurnShop(ch: GameCharacter = getCurrentTurnCharObj()) : boolean {
    return ch.player && !charHasEffect(ch, "blindness") && (totalTurnCycleMinigamesPlayed() > 0 || TURN_SHOPS_BEFORE_FIRST_MINIGAME)
}

// Turn check
export function getCurrentTurnCharObj() : GameCharacter {
    return getCharFromId(get(currentCharIdTurn))
}

export function isCharsCurrentTurn(ch: GameCharacter) : boolean {
    return getCurrentTurnCharObj() == ch
}

export function isCharInDimension(ch: GameCharacter, dimension: MapDimension) : boolean {
    return getTileDimension(ch.onTile) === dimension
}

// Some cards shouldn't be called when this is true
export function anyPlayersInEnd() : boolean {
    return get(characterList).filter(p => p.player && isCharInDimension(p, MapDimension.end)).length > 0
}

// Wrapper function for all general conditions needed for a bot to spawn
export function botSpawnConditions(ch: GameCharacter) : boolean {
    return chList_alive().length < MAX_CHARACTERS && 
        !isCharInDimension(ch, MapDimension.super_hell) && 
        !isCharInDimension(ch, MapDimension.end)
}

// Item

// Create an item using an already decided itemRef
export function generateNewItem(ref: ItemTypeRef, regOverrides: RegisterValues = {}, corrupt: boolean = false, diceOverride?: Dice) : Item {
    const baseRegs = ALL_ITEMS[ref].regs as RegisterValues | undefined
    const genCorruptNumRegs = (corrupt || charHasEffect("global", "havoc_glitch")) && isItemCorruptable(ref)
    const item: Item = {
        type: { // Reg overrides
            ...ALL_ITEMS[ref],
            info: {
                ...ALL_ITEMS[ref].info,
                name: ALL_ITEMS[ref].info.name + (genCorruptNumRegs ? " ?CORRUPT[(CORRUPTED)]" : "")
            },
            regs: { // Overrides per-attribute so that default values can be maintained
                boolRegs: { ...baseRegs?.boolRegs, ...regOverrides.boolRegs },
                numRegs: { ...baseRegs?.numRegs, ...regOverrides.numRegs },
                strRegs: { ...baseRegs?.strRegs, ...regOverrides.strRegs },
            }
        },
        durability: regOverrides.numRegs?.startDurability ?? (ALL_ITEMS[ref].startDurability > 0 ? ALL_ITEMS[ref].startDurability : 1),
        sellValue: ALL_ITEMS[ref].cost * 0.5,
    }

    if (genCorruptNumRegs) {
        const corruptedNumRegs: Record<string, number> = {}
        for (const [key, range] of Object.entries(ALL_ITEMS[ref].numRegRngs)) {
            corruptedNumRegs[key] = generateCorruptedNumReg(range)
        }
        item.type.regs.numRegs = {
            ...item.type.regs.numRegs,
            ...corruptedNumRegs,
            ...regOverrides.numRegs, // Just in case something needs to be overrided
        }
        item.type.cost = Math.round(item.type.cost * randomNumberRange(0.10, 2) * 100) / 100 // 10% -> 200% price

        if (item.type.numRegRngs.startDurability) {
            item.durability = generateCorruptedNumReg(item.type.numRegRngs.startDurability)
        }
    }

    // If the item is a dice, roll a random dice to assign to it
    if(ref === "dice_random") {
        // Update item details with this
        const itemDice = diceOverride ?? generateNewDice(randomSingleElementFromWeightedList(getDiceTypeWeightedList()), "random")
        item.diceRef = itemDice
        item.type.info = { ...itemDice.type.info }
        item.type.info.name = getFullDiceName(itemDice)
        item.type.cost = Math.round(itemDice.type.cost * getDiceCostModifier(itemDice) * 100) / 100
        item.sellValue = itemDice.type.cost * getDiceCostModifier(itemDice) * 0.5
    }

    return item
}

// Checks whether a unique item is currently present and hence invalid to generate again
export function isUniqueItemPresent(ref: ItemTypeRef) : boolean {
    if (!ALL_ITEMS[ref].unique) return false // Default false for non-unique items

    // As shops and item choice events are independent and cannot overlap, only two places need to be checked:
    // 1. All player inventories
    let present = get(characterList).some(c => c.items.some(i => i.type.ref === ref))
    // 2. All item traps on the ground (in case a unique item was Dropped)
    present = present || get(droppedItemTraps).some(tr => tr.itemRef?.type.ref === ref)

    //if (present) console.log(ALL_ITEMS[ref].info.name + " (unique) is already present and will not be shown.")
    return present
}

export function isUniqueItemPresent_ACYCLIC(ref: string) : boolean {
    return isUniqueItemPresent(ref as ItemTypeRef)
}

export function isItemCorruptable(ref: string, ignoreStartDurability: boolean = false) : boolean {
    return ignoreStartDurability 
        ? Object.keys(ALL_ITEMS[ref as ItemTypeRef].numRegRngs).filter(k => k !== 'startDurability').length > 0 
        : Object.keys(ALL_ITEMS[ref as ItemTypeRef].numRegRngs).length > 0
}

// Checks whether an item can currently be used. Loads the registers the item's condition reads from first.
export async function isItemUsable(item: Item): Promise<boolean> {
    runDynamicAction_loadReg_itemInfoForPrecond(item)
    if (!item.owner) return true
    runDynamicAction_loadReg_itemUserInfo(item.owner)
    if (!item.type.useCondition) return true
    return item.type.useCondition()
}

export async function filterUsableItems(items: Item[]): Promise<Item[]> {
    const flags = await Promise.all(items.map(isItemUsable))
    return items.filter((_, idx) => flags[idx])
}

export async function charHasUsableItem(char: GameCharacter): Promise<boolean> {
    // Returns true if the char has at least one Item that they can use
    return (await filterUsableItems(char.items)).length > 0
}

// Generate an exact copy of an Item for cases like Cryptid
export function cloneItem(item: Item) : Item {
    const t = item.type
    return {
        ...item,
        type: {
            ...t,
            info: {...t.info},
            regs: {
                numRegs: {...t.regs.numRegs},
                strRegs: {...t.regs.strRegs},
                boolRegs: {...t.regs.boolRegs}
            },
        },
        // Also clones the Dice
        diceRef: item.diceRef ? cloneDice(item.diceRef) : undefined
    }
}

// Dice

export function getDiceRarity(diceType: DiceTypeRef) : ItemRarity {
    const dice = DICE[diceType]
    if ('overrideRarity' in dice && dice.overrideRarity) return dice.overrideRarity as ItemRarity
    if (dice.weight < 18) return "legendary"
    if (dice.weight < 45) return "epic"
    if (dice.weight < 90) return "rare"
    if (dice.weight < 180) return"uncommon"
    return "common"
}

// Create a dice. Split from the give dice action since half the time the dice pre-exists in an item sitting in the shop
export function generateNewDice(type: DiceTypeRef, modifierList: "random" | DiceModifierRef[], durabilityOverride?: number) : Dice {
    const modifiers = modifierList === "random" ? rollRandomDiceModifiers([
        ...DICE[type].incompatibleModifiers,
        // If there is a custom durability, blacklist all modifiers that would affect it:
        ...(durabilityOverride ? ["refined", "counterfeit", "heirloom", "eternal", "loaded"] as DiceModifierRef[] : [])
    ]) : modifierList

    // Calculate starting durability
    let turnsLeft = durabilityOverride ?? DICE_DEFAULT_DURABILITY
    modifiers.forEach(m => {
        turnsLeft += DICE_MODIFIERS[m].extraTurnsLeft // 0 for non-effecting modifiers
    })
    turnsLeft = Math.max(turnsLeft, 1)

    return ({
        type: DICE[type],
        values: DICE[type].values,
        modifiers,
        turnsLeft,
    })
}

// Create a list of dice items for selection
export function randomDiceSelection(diceCount: number) : Item[] {
    return Array.from({ length: diceCount }, () => generateNewItem("dice_random"))
}

// Returns a dice's name with its modifiers
export function getFullDiceName(dice: Dice) : string {
    const sorted = dice.modifiers
        .map(d => DICE_MODIFIERS[d])
        .sort((a, b) => {
            if (a.material !== b.material) return a.material ? 1 : -1
            return a.chanceInTenThousand - b.chanceInTenThousand
        })
        .map(d => d.info.name)
        .join(" ")

    return sorted + " " + dice.type.info.name
}

// Default weights
export function getDiceTypeWeightedList(blacklist: DiceTypeRef[] = []) : WeightedItem<DiceTypeRef>[] {
    return Object.entries(DICE)
        .filter(([ref, dice]) => !blacklist.includes(dice.ref as DiceTypeRef))
        .map(([ref, _]) => ref as DiceTypeRef)
        .map(ref => ({
            item: ref,
            w: DICE[ref].weight,
        }))
}

// Sqrts each weight to make rarer ones more frequent. Better for random dice events to make things interesting.
export function getDiceTypeStreamlinedWeightedList(blacklist: DiceTypeRef[] = []) : WeightedItem<DiceTypeRef>[] {
    return Object.entries(DICE)
        .filter(([ref, dice]) => !blacklist.includes(dice.ref as DiceTypeRef))
        .map(([ref, _]) => ref as DiceTypeRef)
        .map(ref => ({
            item: ref,
            w: Math.sqrt(DICE[ref].weight),
        }))
}

// Returns the odds of a Dice's appearance
export function getDicePercentChanceOfAppearing(dice: Dice) : number {
    const diceTypeChance = dice.type.weight / Object.values(DICE).reduce((sum, d) => sum + d.weight, 0)
    const modifiersChance = dice.modifiers.reduce((prod, m) => prod * (DICE_MODIFIERS[m].chanceInTenThousand / 10000), 1)
    return Math.round(diceTypeChance * modifiersChance * 1000000) / 10000
}

// Returns count of modifiers on a dice
export function getDiceModifierCount(dice: Dice, modifier: DiceModifierRef) : number {
    return dice.modifiers.filter(m => m == modifier).length
}

// Returns whether a modifier can be added to a dice
export function canDiceHaveModifier(dice: Dice, modifier: DiceModifierRef) : boolean {
    if(dice.type.incompatibleModifiers.includes(modifier)) return false // Blacklisted
    if(dice.modifiers.includes(modifier)) return false // Already present
    if(DICE_MODIFIERS[modifier].material && dice.modifiers.some(m => DICE_MODIFIERS[m].material)) return false // Material present
    // If all those checks are okay, then it's fine
    return true
}

// Returns a list of dice that have a specific modifier blacklisted to be used as a blacklist. 
// Useful for random dice with set modifier events
export function getListOfDiceWithBlacklistedModifier(modifier: DiceModifierRef): DiceTypeRef[] {
    return Object.entries(DICE)
        .filter(([ref, dice]) => (dice.incompatibleModifiers as string[]).includes(modifier))
        .map(([ref]) => ref) as DiceTypeRef[]
}

// Returns the total cost modifier from a dice's effects
export function getDiceCostModifier(dice: Dice) : number {
    return dice.modifiers.reduce((prod, m) => prod * DICE_MODIFIERS[m].costModifier, 1)
}

// Generate an exact copy of a Dice for cases like Ankh
export function cloneDice(dice: Dice) : Dice {
    return {
        ...dice,
        type: {...dice.type},
        values: [...dice.values],
        modifiers: [...dice.modifiers],
    }
}

// Effects

// Local and Global Effect list
export function getCharAllEffects(ch: GameCharacter) : StatusEffect[] {
    return [...get(globalStatusEffects), ...ch.statusEffects]
}

export function charHasEffect(ch: GameCharacter | "global", effect: StatusEffectRef) : boolean {
    if(ch === "global") return get(globalStatusEffects).some(e => e.type.ref === effect)
    return getCharAllEffects(ch).some(e => e.type.ref === effect)
}

export function charHasEffect_ACYCLIC(ch: GameCharacter | "global", effect: string) : boolean {
    return charHasEffect(ch, effect as StatusEffectRef)
}

export function decrementTurnsOnAllEffects(effectList: StatusEffect[]): StatusEffect[] {
    return effectList
        .map(e => e.turnsLeft < 0 ? e : { ...e, turnsLeft: e.turnsLeft - 1 })
        .filter(e => e.turnsLeft !== 0)
}

export function cleanseAllLocalEffectsOnRespawn(effectList: StatusEffect[]): StatusEffect[] {
    // Avoids persistent ones
    return effectList.filter(e => e.type.persistThroughDeath)
}

export function findEffectByRef(target: GameCharacter | "global", search: string, searchByName: boolean = false) : StatusEffect | undefined {
    const effectList = target === "global" ? get(globalStatusEffects) : target.statusEffects
    const effect = effectList.find(e => e.type.ref === search || (searchByName && e.type.info.name === search))
    return effect
}

export function currentCharIsBlind() : boolean {
    return getCharAllEffects(getCurrentTurnCharObj()).some(e => e.type.ref === "blindness")
}

// Weighted Card List Generation
export function getPersonalWeightedListOfCards(category: string, target: GameCharacter, blacklist: string[] = []) : WeightedItem<EventCardRef>[] {
    const cardList = Object.entries(ALL_CARDS)
        .filter(([ref, card]) => card.category === category && !blacklist.includes(ref)) // Get only non-blacklisted cards with the matching category
        .filter(([ref, card]) => !target.voiceRuleHistory.includes(ref)) // Remove invalid voice rules
        .map(([ref, _]) => ref as EventCardRef)

    if(cardList.length == 0) {
        console.error("Generated a list of 0 " + category + " cards for character " + target.display.displayName + ". Returning 'empty' card.")
        return [{item: "empty", w: 1}]
    }

    return cardList.map(ref => ({
        item: ref,
        w: 100 * ALL_CARDS[ref].weightModifier * cardWeightModifierFromRecency(ref, target.cardHistory)
    }))
}

function cardWeightModifierFromRecency(ref: string, history: EventCard[]) : number {
    const historyRefList = history.map(card => card.ref)
    if(!historyRefList.includes(ref)) return 1
    return historyRefList.indexOf(ref) / (CARD_PULL_HISTORY_LIMIT * 2)
} 

// Minigame Utils

export function getSoloMinigamePlayer() : GameCharacter {
    if(get(minigamePlayers).length > 1) console.error("getSoloMinigamePlayer was called in a minigame with more than 1 player. Returning first element as failsafe.")
    return get(minigamePlayers)[0]
}

export function totalTurnCycleMinigamesPlayed(): number {
    return Object.entries(get(minigameHistory)).reduce((total, [ref, count]) => {
        const minigame = ALL_MINIGAMES[ref as MinigameRef]
        return minigame?.category === "all_players" ? total + (count ?? 0) : total
    }, 0)
}