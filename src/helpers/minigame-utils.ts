// Various helper functions specific to minigames, usually those which are used in multiple

import { mount, tick, unmount } from "svelte";
import { randomMultipleElementsFromBalancedList, randomWholeNumberRange, randomSingleElementFromBalancedList } from "./rng";
import PlayingCardDisplay from "../lib/minigame-components/PlayingCardDisplay.svelte";
import type { GameCharacter, Minigame, MinigameResult, MinigameTypes, PlayingCard } from "../types/types";
import { toPng } from "html-to-image";
import { ALL_MINIGAMES, type MinigameRef } from "../constants/minigames";
import { minigameHistory, minigameTotalResults } from "../store/store";
import { get } from "svelte/store";
import { fullCharListByPlacement } from "./char-utils";

// If you're looking for poker/balatro-based content, look inside play-card-utils

export function minigamePoolGenFromHistory(type: MinigameTypes) : MinigameRef[] {
    // This function is used to avoid repeats in Turn Cycle Minigames unless absolutely necessary
    // By tracking how many times a minigame is played, it prioritises adding less played minigames to the pool first
    const fullHistory = get(minigameHistory)
    const allPlayerEntries = (Object.entries(ALL_MINIGAMES) as [MinigameRef, Minigame][])
        .filter(([, minigame]) => minigame.category === type)
        .map(([ref]) => [ref, fullHistory[ref] ?? 0] as const)

    const pool: MinigameRef[] = []
    let i = 0

    while (pool.length < 3) {
        const targets = allPlayerEntries
            .filter(([, count]) => count === i)
            .map(([ref]) => ref)

        if (targets.length > 0) {
            pool.push(...randomMultipleElementsFromBalancedList(targets, 3 - pool.length))
        }
        i += 1
    }

    return pool
}

export function charRankingsFromMinigameResults(
    results: MinigameResult[] = get(minigameTotalResults)
): GameCharacter[] {
    const placements = fullCharListByPlacement()
    const placementIndexById = new Map(
        placements.map((char, index) => [char.charId, index])
    )

    return results
        .map(result => ({
            result,
            placementIndex: placementIndexById.get(result.char.charId) ?? -1,
            randomTieBreaker: Math.random(),
        }))
        .sort((a, b) => {
            // 1. Highest minigame score first
            if (b.result.score !== a.result.score) {
                return b.result.score - a.result.score
            }

            // 2. If on the exact same tile, break the tie randomly
            if (a.result.char.onTile && a.result.char.onTile === b.result.char.onTile) {
                return a.randomTieBreaker - b.randomTieBreaker
            }

            // 3. Otherwise, further behind on the board (higher placement index) ranks higher
            return b.placementIndex - a.placementIndex
        })
        .map(entry => entry.result.char)
}

// For number countdown games, this function takes a list of numbers and produces an outcome
// Does NOT enforce 100-999 requirement. This function will be run over and over
export function randomResultFromCountdownNumbers(numbersUnordered: number[]) : number {
    let attempts = 0
    let result = 0
    while(attempts < 100 && (result < 100 || result > 999)) {
        let nums = numbersUnordered

        // With the numbers, it repeatedly merges two of them together with an operation until a single value remains.
        // The system attempts to get within 100-999 by prioritising increases when below 100 and vice versa for 999.
        
        while(nums.length > 1) {
            const idxs = randomMultipleElementsFromBalancedList([...Array(nums.length).keys()], 2)
            
            // Check operations - tweak these nums for better randomness if needed
            const ops = ["+"]
            if(Math.max(...nums) < 300) ops.push("*")
            if(Math.max(...nums) > 200) ops.push("-")
            if(Math.max(...nums) > 400 && (
                Math.max(nums[idxs[0]], nums[idxs[1]]) % Math.min(nums[idxs[0]], nums[idxs[1]]) == 0
            )) ops.push("/") // Divide only if divisible

            const thisOp = randomSingleElementFromBalancedList(ops)
            switch (thisOp) {
                case ("+"): 
                    nums.push(nums[idxs[0]] + nums[idxs[1]])
                    break
                case ("-"): 
                    nums.push(Math.max(nums[idxs[0]], nums[idxs[1]]) - Math.min(nums[idxs[0]], nums[idxs[1]]))
                    break
                case ("*"): 
                    nums.push(nums[idxs[0]] * nums[idxs[1]])
                    break
                case ("/"): 
                    nums.push(Math.max(nums[idxs[0]], nums[idxs[1]]) / Math.min(nums[idxs[0]], nums[idxs[1]]))
                    break
            }

            nums = nums.filter((_, index) => index !== idxs[0] && index !== idxs[1]) // Remove used numbers
        }

        const pureSum = numbersUnordered.reduce((a,b)=>a+b)
        result = nums[0] == pureSum ? 0 : nums[0]
    }

    if((result < 100 || result > 999)) return randomWholeNumberRange(100, 999)
    return result
}

// Playing card component to B64 for image generation:
async function waitForImages(container: HTMLElement): Promise<void> {
const images = Array.from(container.querySelectorAll('img'))
    await Promise.all(
        images.map(async (img) => {
            if (!img.complete) {
                await new Promise<void>((resolve) => {
                    img.addEventListener('load', () => resolve(), { once: true })
                    img.addEventListener('error', () => resolve(), { once: true })
                })
            }
            if (typeof img.decode === 'function') {
                await img.decode().catch(() => {})
            }
        })
    )
}

// Mounts a PlayingCard component off-screen, waits for its suit PNGs and fonts to finish rendering, 
// converts it to a base64 PNG data URL, and cleans up.
export async function playingCardToBase64(
    card: PlayingCard,
    size: number = 200,
): Promise<string> {
    // Outer wrapper hides the card on screen without shifting `container` out of the SVG clone
    const wrapper = document.createElement('div')
    Object.assign(wrapper.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        opacity: '0',
        pointerEvents: 'none',
        zIndex: '-9999',
    })

    const container = document.createElement('div')
    Object.assign(container.style, {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        padding: `12px`,
        background: 'transparent',
        width: `${Math.round(size * 1.4) + 24}px`, 
        height: `${Math.round(size * 1.4) + 24}px`,
    })

    wrapper.appendChild(container)
    document.body.appendChild(wrapper)

    const instance = mount(PlayingCardDisplay, {
        target: container,
        props: {
            card,
            size,
            flipped: false,
            rotation: 0,
        },
    })

    try {
        await tick()
        await document.fonts?.ready
        await waitForImages(container)

        // Allow two animation frames so decoded PNGs, clip-paths, and invert filters paint cleanly
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

        return await toPng(container, {pixelRatio: 2})
    } finally {
        await unmount(instance)
        wrapper.remove()
    }
}
