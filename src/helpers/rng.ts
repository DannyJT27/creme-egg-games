// ALL RNG RELATED METHODS
import { get } from "svelte/store";
import type { Dice, GameCharacter, Item, WeightedItem } from "../types/types";
import { characterList, currentShopConfig } from "../store/store";
import { computeEffectiveValue_diceLuck, computeEffectiveValue_diceValueModifier, computeEffectiveValue_modifierOdds, computeEffectiveValue_numRangeOutput, computeEffectiveValue_shopBonusItems } from "./action-utils/action-value-effects";
import { DICE_MODIFIERS, type DiceModifierRef } from "../constants/dice";
import { DICE_DEFAULT_DURABILITY } from "../constants/game-config";
import { ALL_ITEMS, type ItemTypeRef } from "../constants/items";
import { generateNewItem, getCurrentTurnCharObj, isItemCorruptable, isUniqueItemPresent } from "./char-utils";
import { getFullItemPoolWithRarityWeightings } from "../constants/weighted-pools";
import { accessCurrentTurnChar } from "./action-utils/action-register-access";

// Returns true at a 50% rate
export function coinFlipBoolean(): boolean {
    return hitChance(0.5)
}

export function hitChance(chance: number): boolean {
    if(chance > 1) return true
    return Math.random() < chance
}

export function randomWholeNumberRange(min: number, max: number): number {
    if(min === max) return min
    return Math.floor(Math.random() * (max - min + 1)) + min
}

export function randomNumberRange(min: number, max: number): number {
    return min + Math.random() * (max - min)
}

export function nrangeRngValue(    
    target: GameCharacter, // Uses their variance and effects
    baseMin: number = 0,
    baseMax: number = 1,
    hardMin: number | null = null,
    hardMax: number | null = null,
) : number {
    const rolledValue = randomWholeNumberRange(baseMin - target.varianceFactor, baseMax + target.varianceFactor)
    let finalValue = computeEffectiveValue_numRangeOutput(rolledValue, target)

    if(hardMax && finalValue > hardMax) finalValue = hardMax
    else if(hardMin && finalValue < hardMin) finalValue = hardMin

    return finalValue
}

export function randomWholeNumberRangeWithLuck(min: number, max: number, luck: number): number {
    const results: number[] = []
    for(let i = 0; i < Math.abs(luck) + 1; i++) {
        results.push(randomWholeNumberRange(min, max))
    }
    if(luck == 0) return results[0] // Luck 0 is a normal roll

    // If luck is positive, return highest. Else, return lowest
    if(luck > 0) return Math.max(...results)
    else return Math.min(...results)
}

export function randomNumberFromListWithLuck(numbers: number[], luck: number): number {
    const results: number[] = []
    for(let i = 0; i < Math.abs(luck) + 1; i++) {
        results.push(singleElementFromBalancedList(numbers))
    }
    if(luck == 0) return results[0] // Luck 0 is a normal roll

    // If luck is positive, return highest. Else, return lowest
    if(luck > 0) return Math.max(...results)
    else return Math.min(...results)
}

export function randomCharacter(onlyPlayers?: boolean) {
    const charList = get(characterList)
    return singleElementFromBalancedList(onlyPlayers ? charList.filter(ch => ch.player) : charList)
}

export function singleElementFromBalancedList<T>(items: T[]) : T {
    if(items.length == 1) return items[0]
    return items[Math.floor(Math.random() * items.length)]
}

export function multipleElementsFromBalancedList<T>(items: T[], count: number) : T[] {
    const remaining = [...items] // copy so we don't mutate the original
    const results: T[] = []
    count = Math.min(count, items.length) // in case I mistype a count higher than number of options

    for (let i = 0; i < count; i++) {
        const index = Math.floor(Math.random() * remaining.length)
        results.push(remaining[index])
        remaining.splice(index, 1)
    }

    return results
}

export function singleElementFromWeightedList<T>(items: WeightedItem<T>[]) : T {
    const total = items.reduce((sum, item) => sum + item.w, 0)
    let roll = Math.random() * total

    for (const item of items) {
        roll -= item.w
        if (roll <= 0) return item.item
    }

    return items[items.length - 1].item // just in case
}

export function multipleElementsFromWeightedList<T>(items: WeightedItem<T>[], count: number): T[] {
    const remaining = [...items] // copy so we don't mutate the original
    const results: T[] = []
    count = Math.min(count, items.length) // in case I mistype a count higher than number of options

    for (let i = 0; i < count; i++) {
        const total = remaining.reduce((sum, item) => sum + item.w, 0)
        let roll = Math.random() * total

        for (let j = 0; j < remaining.length; j++) {
            roll -= remaining[j].w
            if (roll <= 0) {
                results.push(remaining[j].item)
                remaining.splice(j, 1) // remove picked item so it can't be picked again
                break
            }
        }
    }

    return results
}

export function randomShuffleList<T>(list: T[]) : T[] {
    if (list.length <= 1) return [...list]
    
    let result: T[]
    do result = [...list].sort(() => Math.random() - 0.5)
    while (result.every((item, i) => item === list[i])) // Guarantees that at least 2 elements are shuffled
    
    return result
}

// Similar to above, but guarantees every element is in a different position
export function randomDerangementShuffleList<T>(list: T[]) : T[] {
    if (list.length <= 1) return [...list]
    const result = [...list]

    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * i);
        [result[i], result[j]] = [result[j], result[i]]
    }

    return result
}

// ITEM RELATED

// Generates a single item with coherence to unique item rules.
export function randomSingleItemRefFromWeightedPool(pool: WeightedItem<string>[]) : ItemTypeRef {
    return singleElementFromWeightedList(pool.filter(wi => !isUniqueItemPresent(wi.item as ItemTypeRef))) as ItemTypeRef
}

export function randomSingleItemRefFromWeightedPool_ACYCLIC(pool: WeightedItem<string>[]) : string {
    return singleElementFromWeightedList(pool.filter(wi => !isUniqueItemPresent(wi.item as ItemTypeRef)))
}

export function randomSingleItemFromWeightedPool(pool: WeightedItem<string>[]) : Item {
    return generateNewItem(randomSingleItemRefFromWeightedPool(pool))
}

// Generates a list of random items for the user to choose from.
export function randomItemSelectionFromWeightedPool(pool: WeightedItem<string>[], itemCount: number, corruptFrequency: number = 0) : Item[] {
    return multipleElementsFromWeightedList(pool.filter(wi => !isUniqueItemPresent(wi.item as ItemTypeRef)), itemCount).map(i => generateNewItem(i as ItemTypeRef, {}, hitChance(corruptFrequency)))
}

// Corrupt numReg roller
export function generateCorruptedNumReg(range: {min: number, max: number, luck?: number, dec?: number}): number {
    const factor = Math.pow(10, range.dec ?? 0)
    const results = Array.from({length: Math.abs(range.luck ?? 0) + 1}, () => {
        return randomWholeNumberRange(range.min * factor, range.max * factor) / factor
    })
    return (range.luck ?? 0) >= 0 ? Math.max(...results) : Math.min(...results)
}

// Shop Selection Generator
export function generateShopSelection() : Item[] {
    // Load config from store
    const cfg = get(currentShopConfig)

    // Dice and Items
    const totalShopItems = computeEffectiveValue_shopBonusItems(
        Math.round(cfg.totalItemsMult * (1 + randomWholeNumberRange(2, 5) + randomWholeNumberRange(2, 5) + randomWholeNumberRange(2, 5))), 
        getCurrentTurnCharObj() // Checks overstock count
    )

    // Dice
    let totalDice = 0
    for(let i = 0; i < totalShopItems; i++) {if(hitChance(cfg.diceFrequency)) totalDice++}
    const diceList = Array.from({length: totalDice}, () => generateNewItem("dice_random"))

    // Items
    const itemPool = getFullItemPoolWithRarityWeightings()
        .filter(wi => cfg.whitelistRarities.includes(ALL_ITEMS[wi.item as ItemTypeRef].rarity)) // Rarity Whitelist
        .filter(wi => cfg.corruptFrequency < 1 || isItemCorruptable(wi.item as ItemTypeRef)) // Blacklist non-corrupt items if corruptFrequency == 1
        .map(wi => ({item: wi.item, w: Math.pow(wi.w, (1 / cfg.streamlineFactor))})) // Streamlining
    const itemList = randomItemSelectionFromWeightedPool(itemPool, totalShopItems - totalDice, cfg.corruptFrequency)

    return randomShuffleList([...diceList, ...itemList])
}

// DICE RELATED

// Dice Roll - Needs character parameter to check their effects
export function rollDice(dice: Dice, ch: GameCharacter) : number {
    // This function applies all luck aspects of a singular dice, including its luck value, its value mult, and its modifier list
    // Effective stats are handled in action-value-effects.ts
    return randomNumberFromListWithLuck(dice.values.map(x => Math.round(x * computeEffectiveValue_diceValueModifier(dice, ch) * 10) / 10), computeEffectiveValue_diceLuck(dice, ch))
}

// Dice Modifier Gen
export function rollRandomDiceModifiers(blacklist: DiceModifierRef[]) : DiceModifierRef[] {
    const chance = computeEffectiveValue_modifierOdds(10000, accessCurrentTurnChar()) // Based on current turn char
    let hasMaterial = false
    return Object.values(DICE_MODIFIERS)
        .filter(m => {
            if (!hitChance(m.chanceInTenThousand / chance)) return false
            if (blacklist.includes(m.ref as DiceModifierRef)) return false
            if (m.material) {
                if (hasMaterial) return false
                hasMaterial = true
            }
            return true
        })
        .map(e => e.ref) as DiceModifierRef[]
}