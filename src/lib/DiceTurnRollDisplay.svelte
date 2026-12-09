<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { gsap } from 'gsap'
    import { getCharFromId } from '../helpers/char-utils'
    import { actionQueue, currentCharIdTurn, diceRolledNumberOverride, diceRollValueReg, movementsRemaining, rollingDiceDisplay } from '../store/store'
    import { playSoundEffect } from '../helpers/sfx-audio';
    import { waitSeconds } from '../helpers/action-utils/action-utils';
    import { rollDice } from '../helpers/rng';
    import { get } from 'svelte/store';
    import { computeEffectiveValue_diceLuck, computeEffectiveValue_movement } from '../helpers/action-utils/action-value-effects';
    import { runAction_alert, runDynamicAction_loadReg_diceInfo } from '../helpers/actions';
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

    let char = getCharFromId($currentCharIdTurn)
    let dice = char.dice ?? []

    let displayNumbers: {num: number, col: string}[] = []
    let allRolledValues: (number | null)[] = []
    let currentDiceIndex = 0

    let shuffleTimeout: ReturnType<typeof setTimeout> | null = null
    let shuffleActive = false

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
                rotation: 720,
                duration: Math.max(0.9 - (dice.length / 10), 0.3),
                ease: 'power3.out',
                onComplete: () => {
                    stopShuffle(index, rolledValue)
                    allRolledValues[index] = rolledValue
                    allRolledValues = [...allRolledValues]

                    // Dice Durability
                    if (dice[index].turnsLeft >= 0 && !dice[index].modifiers.some(mRef => mRef === "eternal" || mRef === "heirloom")) {
                        dice[index].turnsLeft -= 1
                        if(dice[index].turnsLeft === 0) playSoundEffect("dicegone", 1, 0.6)
                        dice = [...dice]
                    }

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

        await new Promise<void>((resolve) => {
            gsap.fromTo(overlayEl,
                { opacity: 0 },
                { opacity: 1, duration: 0.3, ease: 'power2.out', onComplete: resolve }
            )
        })

        for (let i = 0; i < dice.length; i++) {
            currentDiceIndex = i
            if (i > 0) {
                await scrollToNext(i)
            }
            await waitSeconds(0.2)
            await rollDiceAnimation(i)

            const diceActions: GameAction[] = []
            dice[i].modifiers.forEach(m => diceActions.push(...DICE_MODIFIERS[m].actionsOnRoll))
            diceActions.push(...dice[i].type.actionsOnRoll)
            if(diceActions.length > 0) {
                queue(actionQueue, [
                    () => runDynamicAction_loadReg_diceInfo(dice[i]),
                    ...diceActions,
                ])
                await runQueuedActions()
            }

            movementsRemaining.update(m => m + (allRolledValues[i] ?? 0))
            diceRollValueReg.set(allRolledValues[i] ?? 0)

            await waitSeconds(0.4)
        }

        if(get(movementsRemaining) != computeEffectiveValue_movement(get(movementsRemaining), char)) {
            movementsRemaining.update(m => computeEffectiveValue_movement(m, char))
            playSoundEffect("movementfx", 0.6, 1.2)
            await runAction_alert("Effects applied!", {cols: ['#facf57', '#fa9d23'], dir: 90})
            await waitSeconds(0.1)
        }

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
</style>