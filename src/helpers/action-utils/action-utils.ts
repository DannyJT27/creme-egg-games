// Extra helper functions for actionparser.ts, mainly for computing parameter inputs
import { get, type Readable } from "svelte/store";
import { actionQueue,screenOverlays } from "../../store/store";
import type { Dice, GameCharacter, Item} from "../../types/types";
import { dequeueMultiple, removeSegmentOfQueue } from "../store-queue-utils";
import { ALL_ITEMS } from "../../constants/items";
import { getFullDiceName } from "../char-utils";
import { stripMessageColours } from "../msg-html-formatter";

// Pauses action execution until a condition is met. USE WITH CARE SINCE IT CAN CAUSE SOFTLOCKS.
// Use applyNot = true for when waiting for a store value to instead swap off a specific value
export function waitForStoreValue<T>(store: Readable<T>, targetValue: T, applyNot: boolean = false): Promise<void> {
    return new Promise(resolve => {
        const unsubscribe = store.subscribe(value => {
            if (applyNot === !(value === targetValue)) {
                unsubscribe()
                resolve()
            }
        })
    })
}

// Simple delay function
export const waitSeconds = (seconds: number): Promise<void> => new Promise(resolve => setTimeout(resolve, seconds * 1000))

// Async wrapper for up-to-date precondition boolean calc
export async function preconditionEval(input: boolean) : Promise<boolean> {return input}

// Used by dmg
export function getFormattedDeathMessage(rawMsg: string, victim: GameCharacter, culprit?: GameCharacter) : string {
    return rawMsg.replaceAll("$name", victim.display.displayName).replaceAll("$culprit", culprit?.display.displayName ?? "Someone")
}

// If-else condition handling
export function ifElseActionBlockRemoval(condition: boolean, trueBlockLength: number = 1, falseBlockLength: number = 0) {
    if(condition) { // Remove falseBlock
        // Remove the actions based on falseBlockLength, starting at trueBlockLength
        removeSegmentOfQueue(actionQueue, trueBlockLength, falseBlockLength)
    } else { // Remove trueBlock
        // Remove the next few actions based on trueBlockLength
        dequeueMultiple(actionQueue, trueBlockLength) // Don't do anything with dequeued values
    }
}

// Overlay clearance
export function clearAllOverlays() {
    screenOverlays.set([])
}

// Dummy Item frame for displaying dice that did not originate from an item in a message
export function generateDiceItemFrame(dice: Dice) : Item {
    const itemFrame: Item = {
        type: {...ALL_ITEMS["dice_random"]},
        durability: 1,
        sellValue: 0,
        diceRef: dice,
    }

    // Update type details
    itemFrame.type.info = { ...dice.type.info }
    itemFrame.type.info.name = getFullDiceName(dice)
    return itemFrame
}

export function startsWithVowel(str: string) : boolean {
    return ["a", "e", "i", "o", "u"].includes(stripMessageColours(str)[0].toLowerCase())
}