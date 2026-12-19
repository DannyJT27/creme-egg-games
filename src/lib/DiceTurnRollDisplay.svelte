<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { gsap } from 'gsap'
    import { getCharFromId } from '../helpers/char-utils'
    import { actionQueue, currentCharIdTurn, diceRolledNumberOverride, diceRollValueReg, movementMultiplier, movementsRemaining, rollingDiceDisplay } from '../store/store'
    import { playSoundEffect } from '../helpers/sfx-audio';
    import { waitSeconds } from '../helpers/action-utils/action-utils';
    import { hitChance, rollDice } from '../helpers/rng';
    import { get } from 'svelte/store';
    import { computeEffectiveValue_chance, computeEffectiveValue_diceLuck, computeEffectiveValue_movement, computeEffectiveValue_movementMultiplier, computeEffectiveValue_movementPostMultAlerts} from '../helpers/action-utils/action-value-effects';
    import { runAction_alert, runAction_overlay, runDynamicAction_loadReg_diceInfo } from '../helpers/actions';
    import { DICE_MODIFIERS } from '../constants/dice';
    import type { GameAction } from '../types/types';
    import { queue } from '../helpers/store-queue-utils';
    import { runQueuedActions } from '../helpers/gameloop';
    import { accessCurrentTurnChar } from '../helpers/action-utils/action-register-access';
    import DiceSingular from './DiceSingular.svelte';

    let overlayEl: HTMLElement
    let containerEl: HTMLElement
    let diceWrapperEls: HTMLElement[] = []
    let numberEls: HTMLElement[] = []
    let multiplierWrapperEl: HTMLElement
    let multiplierEl: HTMLElement

    let char = getCharFromId($currentCharIdTurn)
    let dice = char.dice ?? []

    let displayNumbers: {num: number, col: string}[] = []
    let allRolledValues: (number | null)[] = []
    let currentDiceIndex = 0

    let shuffleTimeout: ReturnType<typeof setTimeout> | null = null
    let shuffleActive = false

    $: multiplierValue = $movementMultiplier
    let prevMultiplier = get(movementMultiplier)

    $: if (multiplierEl && multiplierValue !== prevMultiplier) {
        gsap.fromTo(multiplierEl,
            { color: 'white', y: -4 },
            { color: '#fa9d23', y: 0, duration: 0.08, ease: 'power1.out' }
        )
        prevMultiplier = multiplierValue
    }

    function getSlideOffsetPx(): number {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
        return (Math.abs(get(movementsRemaining)) > 9 ? 7.5 : 8) * rem
    }

    function expectedValue(nums: number[]) : number{
        return Math.round(10 * (nums.reduce((a, b) => a + b) / nums.length)) / 10
    }

    function startShuffle(diceIndex: number) {
        let interval = 25
        shuffleActive = true

        const tick = () => {
            if (!shuffleActive) return
            playSoundEffect("roll", 0.6, 1.8)
            displayNumbers[diceIndex] = {num: rollDice(dice[diceIndex], char), col: "#eeeeee"}
            displayNumbers = [...displayNumbers]
            const el = numberEls[diceIndex]
            if (el) {
                gsap.fromTo(el, { scale: 1.25 }, { scale: 1, duration: 0.08, ease: 'power2.out' })
            }
            interval = Math.round(interval * 1.4)
            shuffleTimeout = setTimeout(tick, interval)
        }

        tick()
    }

    function stopShuffle(diceIndex: number, finalValue: number) {
        shuffleActive = false
        if (shuffleTimeout) {
            clearTimeout(shuffleTimeout)
            shuffleTimeout = null
        }
        displayNumbers[diceIndex] = {num: finalValue, col: finalValue == 0 ? '#737373' : finalValue > 0 ? '#ffd700' : '#b83b3b'}
        displayNumbers = [...displayNumbers]
        if(finalValue > 0) playSoundEffect("dicehit", 0.6, Math.min(1.2 + (diceIndex * 0.2), 3.6))
        else playSoundEffect("dicehitneg", 0.2, 0.8)

        // Stats
        char.stats.diceRolls += 1
    }

    async function rollDiceAnimation(index: number): Promise<void> {
        return new Promise((resolve) => {
            diceRolledNumberOverride.set(undefined)
            const diceEl = diceWrapperEls[index]
            const rolledValue = rollDice(dice[index], char)
            diceRollValueReg.set(rolledValue)

            startShuffle(index)

            gsap.to(diceEl, {
                rotation: '+=720',
                duration: Math.max(0.9 - (dice.length / 10), 0.3),
                ease: 'power3.out',
                onComplete: () => {
                    stopShuffle(index, rolledValue)
                    allRolledValues[index] = rolledValue
                    allRolledValues = [...allRolledValues]
                    resolve()
                }
            })
        })
    }

    async function scrollToNext(index: number): Promise<void> {
        return new Promise((resolve) => {
            const diceWidth = 400
            gsap.to(containerEl, {
                x: -index * diceWidth,
                duration: Math.max(0.55 - (dice.length / 20), 0.2),
                ease: 'power2.inOut',
                onComplete: resolve
            })
        })
    }

    async function runSequence() {
        displayNumbers = dice.map(() => ({num: 0, col: "#eeeeee"}))
        allRolledValues = dice.map(() => null)
        prevMultiplier = 1
        movementMultiplier.set(1)

        // Start tucked over MovementDisplay and slide up as overlay fades in
        gsap.set(multiplierWrapperEl, { y: getSlideOffsetPx(), opacity: 0, scale: 0.85 })
        await Promise.all([
            new Promise<void>((resolve) => {
                gsap.fromTo(overlayEl,
                    { opacity: 0 },
                    { opacity: 1, duration: 0.15, ease: 'power2.out', onComplete: resolve }
                )
            }),
            new Promise<void>((resolve) => {
                gsap.to(multiplierWrapperEl, {
                    y: 0,
                    opacity: 1,
                    scale: 1,
                    duration: 0.35,
                    ease: 'power2.out',
                    onComplete: resolve
                })
            })
        ])

        for (let i = 0; i < dice.length; i++) {
            currentDiceIndex = i
            if (i > 0) {
                await scrollToNext(i)
            }
            await waitSeconds(0.2)
            let rerollCount = 0
            let keepRolling = true

            while (keepRolling) {
                const ev = expectedValue(dice[i].values) // Calc'd before actions incase of value changes on roll (e.g. D{e})
                await rollDiceAnimation(i)

                const diceActions: GameAction[] = []
                dice[i].modifiers.forEach(m => diceActions.push(...DICE_MODIFIERS[m].actionsOnRoll))
                diceActions.push(...dice[i].type.actionsOnRoll)
                if (diceActions.length > 0) {
                    queue(actionQueue, [
                        () => runDynamicAction_loadReg_diceInfo(dice[i]),
                        ...diceActions,
                    ])
                    await runQueuedActions()
                }

                const rolledValue = allRolledValues[i] ?? 0
                movementsRemaining.update(m => m + rolledValue)
                diceRollValueReg.set(rolledValue)

                if (dice[i].modifiers.some(m => m === "limitless") && rolledValue > ev) {
                    rerollCount += 1
                    runAction_overlay("limitless", "#ffffff", 0.1, 10, 10, 100)
                    playSoundEffect("limitless", 0.6, Math.min(0.9 + rerollCount * 0.1, 2))
                } else {
                    keepRolling = false
                }
            }

            // Dice Durability decrement
            if (
                dice[i].turnsLeft >= 0 && 
                !dice[i].modifiers.some(mRef => mRef === "eternal" || mRef === "heirloom") &&
                !(dice[i].modifiers.some(mRef => mRef === "sturdy") && hitChance(computeEffectiveValue_chance(0.3, char)))
            ) {
                dice[i].turnsLeft -= 1
                if (dice[i].turnsLeft === 0) playSoundEffect("dicegone", 1, 0.6)
                dice = [...dice]
            }

            await waitSeconds(0.4)
        }

        let effectsApplied = false

        const effectiveMultiplier = computeEffectiveValue_movementMultiplier(get(movementMultiplier), char)
        if (get(movementMultiplier) != effectiveMultiplier) {
            movementMultiplier.set(effectiveMultiplier)
            effectsApplied = true
        }

        const effectiveMovement = computeEffectiveValue_movement(get(movementsRemaining), char)
        if (get(movementsRemaining) != effectiveMovement) {
            movementsRemaining.set(effectiveMovement)
            effectsApplied = true
        }

        if (effectsApplied) {
            playSoundEffect("movementfx", 0.6, 1.2)
            await runAction_alert("Effects applied!", {cols: ['#facf57', '#fa9d23'], dir: 90})
            await waitSeconds(0.05)
        }

        const finalMultiplier = get(movementMultiplier)

        if (finalMultiplier === 1 && Number.isInteger(get(movementsRemaining))) {
            // Fade out in place alongside the overlay (no sound, no multiply)
            gsap.to(multiplierWrapperEl, {
                opacity: 0,
                duration: 0.1,
                ease: 'power2.in'
            })
        } else {
            await waitSeconds(0.15)
            // Slide multiplier down into MovementDisplay with ease-in
            await new Promise<void>((resolve) => {
                gsap.to(multiplierWrapperEl, {
                    y: getSlideOffsetPx(),
                    opacity: 0,
                    scale: 0.85,
                    duration: 0.15,
                    ease: 'power2.in',
                    onComplete: resolve
                })
            })

            playSoundEffect("movementfx", 0.7, 1.5)
            playSoundEffect("muffled_boom", 0.2, 2.5)
            movementsRemaining.update(m => Math.round(m * get(movementMultiplier)))
            runAction_overlay("movementmult", "#ff8c45", 0.3, 0, 0, 200),
            await waitSeconds(0.15)
        }

        // Final effects to be applied - does nothing if there's no valid alerts
        await waitSeconds(0.1)
        await computeEffectiveValue_movementPostMultAlerts(char)

        gsap.to(overlayEl, {
            opacity: 0,
            duration: 0.3,
            ease: 'power2.in',
            onComplete: () => rollingDiceDisplay.set(false)
        })
    }

    onMount(() => {
        runSequence()
    })

    onDestroy(() => {
        shuffleActive = false
        if (shuffleTimeout) clearTimeout(shuffleTimeout)
        gsap.killTweensOf([overlayEl, multiplierWrapperEl, multiplierEl, ...diceWrapperEls].filter(Boolean))
        unsubscribe()
    })

    const unsubscribe = diceRolledNumberOverride.subscribe(val => {
        if (val !== undefined) {
            allRolledValues[currentDiceIndex] = val.num
            displayNumbers[currentDiceIndex] = val
            displayNumbers = [...displayNumbers]
        }
    })
</script>

<div class="overlay" bind:this={overlayEl}>
    <div class="stage">
        <div class="dice-track" bind:this={containerEl}>
            {#each dice as d, i}
                <div class="dice-slot" style="opacity: {i === currentDiceIndex ? 1 : d.turnsLeft === 0 ? 0.1 : (d.modifiers.includes('glass') ? 0.35 : 0.5)}; transition: opacity 0.4s ease;">
                    <div bind:this={diceWrapperEls[i]}>
                        <DiceSingular dice={d} size={200} />
                    </div>
                    <div class="dice-number" bind:this={numberEls[i]}
                        style="color: {displayNumbers[i]?.col ?? '#eeeeee'}; {allRolledValues[i] !== null ? `text-shadow: 0 0 12px ${displayNumbers[i]?.col ?? '#eeeeee'}80, 2px 3px 4px rgba(0,0,0,0.9);` : ''}">
                        {displayNumbers[i]?.num ?? 0}
                    </div>
                    <div class="dice-meta">
                        <span style="color: {computeEffectiveValue_diceLuck(d, accessCurrentTurnChar()) === 0 ? '#aaaaaa' : computeEffectiveValue_diceLuck(d, accessCurrentTurnChar()) > 0 ? '#44ff44' : '#4a6fa5'};">🍀 {computeEffectiveValue_diceLuck(d, accessCurrentTurnChar())}</span>
                        {#if d.turnsLeft >= 0 && !d.modifiers.some(m => m == "eternal")}
                            <span style="color: {d.turnsLeft === 0 ? '#111111' : d.turnsLeft <= 1 ? '#ff4444' : d.turnsLeft <= 3 ? '#ff9944' : '#aaaaaa'};">
                                {d.modifiers.some(m => m === "heirloom") ? '💛' : '⏳'} {d.turnsLeft}
                            </span>
                        {/if}
                    </div>
                </div>
            {/each}
        </div>
    </div>
</div>

<!-- Outside .overlay so it renders above MovementDisplay (z-index: 45) -->
Svelte
<div
    class="movement-multiplier-anchor"
    bind:this={multiplierWrapperEl}
>
    <div class="movement-multiplier" bind:this={multiplierEl}>
        {multiplierValue.toFixed(2)}x
    </div>
</div>

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 35;
        opacity: 0;
    }

    .stage {
        width: 400px;
        overflow: visible;
        display: flex;
        align-items: center;
        justify-content: flex-start;
    }

    .dice-track {
        display: flex;
        flex-direction: row;
        gap: 0;
        will-change: transform;
    }

    .dice-slot {
        width: 400px;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
    }

    .dice-number {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 6rem;
        font-weight: bold;
        color: #fff;
        text-shadow: 2px 3px 4px rgba(0, 0, 0, 0.9);
        min-width: 3rem;
        text-align: center;
        transition: color 0.2s;
    }

    .dice-meta {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.6rem;
        color: #ccc;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    }

    .movement-multiplier-anchor {
        position: fixed;
        right: 5rem;
        z-index: 46;
        pointer-events: none;
        opacity: 0;
        transition: bottom 0.2s ease;
        bottom: 12.5rem;
    }

    .movement-multiplier {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 4rem;
        font-weight: bold;
        font-style: italic;
        color: #fa9d23;
        text-shadow: 6px 6px rgba(0, 0, 0, 0.4);
        line-height: 1;
        white-space: nowrap;
    }
</style>