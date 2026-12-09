<script lang="ts">
    import { practiceModeOn } from '../../store/store'
    import CharacterSprite from '../CharacterSprite.svelte'
    import type { GameCharDisplay } from '../../types/types'
    import { playSoundEffect } from '../../helpers/sfx-audio';

    // Who is choosing. Their sprite and name are shown in the popup (each player chooses in multiplayer minigames)
    export let charInfo: GameCharDisplay
    // The most money the player has (e.g. characterObj.money). This is the top of the slider
    export let maxMoney: number
    // The smallest buy-in the game allows. Each game works this out its own way. This is the bottom of the slider
    export let minBuyIn: number
    export let confirmLabel: string = 'Confirm'
    // Called with the chosen amount when the player confirms. This component only chooses: it doesn't take the money.
    // In practice mode no money is affected, so it confirms with 0. A player who can't afford the minimum is loaned it,
    // so it confirms with the minimum
    export let onConfirm: (amount: number) => void

    // Whole amounts only
    $: low = Math.ceil(minBuyIn)
    $: high = Math.floor(maxMoney)
    $: canAfford = high >= low

    let amount = Math.ceil(minBuyIn)
    let typed = String(amount)

    const clamp = (n: number) => Math.min(Math.max(n, low), canAfford ? high : low)

    // Keeps the amount inside the range if the range changes (written out in full so Svelte sees low/high/canAfford
    // as dependencies), and keeps the input box showing the slider's value
    $: amount = Math.min(Math.max(amount, low), canAfford ? high : low)
    $: typed = String(amount)

    // What's currently typed in the box, and whether it's a whole number inside the slider's range
    $: typedNumber = Number(typed)
    $: typedValid = typed.trim() !== '' && Number.isInteger(typedNumber) && typedNumber >= low && typedNumber <= high

    // While typing, the slider follows any valid value. Invalid values (e.g. a half-typed number) are left alone
    function onTyping(e: Event) {
        typed = (e.currentTarget as HTMLInputElement).value
        if (typedValid) amount = typedNumber
    }

    // When the box is left (or Enter is pressed), tidy up: clamp it into the range, or go back to the slider's value
    function commitTyped() {
        const n = Math.round(Number(typed))
        if (typed.trim() !== '' && Number.isFinite(n)) amount = clamp(n)
        typed = String(amount)
    }

    function confirm() {
        if ($practiceModeOn) {
            onConfirm(0)
            return
        }
        playSoundEffect("money", 0.8, 1)
        if (!canAfford) {
            onConfirm(low) // Loaned the minimum
            return
        }
        commitTyped()
        onConfirm(amount)
    }
</script>

<div class="backdrop">
    <div class="panel">
        <svg class="sprite" width="100" height="93" viewBox="7.5 15 75 70" pointer-events="none">
            <CharacterSprite {charInfo} id={`buy_in_${charInfo.refName}`} />
        </svg>

        <div class="title">
            <span style="color: {charInfo.iconColour};">{charInfo.displayName}</span>{#if $practiceModeOn}, you're in Practice Mode:{:else if !canAfford}, your ahh broke:{:else}, choose your buy-in:{/if}
        </div>

        {#if $practiceModeOn}
            <div class="note">No money is affected in Practice Mode, so your buy-in is $0.</div>
        {:else if !canAfford}
            <div class="note">
                You have ${high}, but the minimum buy-in is ${low}. You'll be loaned ${low} to play, and you
                keep only the results: win and you gain ${low}, lose and you lose ${low}.
            </div>
        {:else}
            <div class="note">You have ${high}</div>

            <div class="amount-row">
                <span class="dollar">$</span>
                <input
                    type="number"
                    class:invalid={!typedValid}
                    value={typed}
                    min={low}
                    max={high}
                    step="1"
                    on:input={onTyping}
                    on:change={commitTyped}
                    on:blur={commitTyped}
                    on:keydown={(e) => e.key === 'Enter' && confirm()}
                />
            </div>

            <div class="slider">
                <input type="range" min={low} max={high} step="1" bind:value={amount} disabled={low === high} />
                <div class="slider-labels">
                    <span>${low}</span>
                    <span>${high}</span>
                </div>
            </div>
        {/if}

        <div class="actions">
            <button on:click={confirm}>{confirmLabel}</button>
        </div>
    </div>
</div>

<style>
    /* Fills the minigame screen and swallows clicks, so nothing behind the popup can be used */
    .backdrop {
        position: absolute;
        inset: 0;
        z-index: 10;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.65);
    }

    .panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.9rem;
        width: min(92vw, 420px);
        box-sizing: border-box;
        padding: 1.6rem 2rem;
        background: linear-gradient(160deg, rgba(30, 30, 40, 0.97), rgba(10, 10, 18, 0.97));
        border: 4px solid #dddddd;
        border-radius: 14px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
        color: white;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .title {
        font-size: 1.4rem;
        font-weight: bold;
    }

    .note {
        text-align: center;
        opacity: 0.85;
    }

    .sprite {
        display: block;
        filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
    }

    .amount-row {
        display: flex;
        align-items: center;
        gap: 0.3rem;
    }

    .dollar {
        font-size: 2.2rem;
        font-weight: bold;
    }

    input[type='number'] {
        width: 13rem;
        padding: 0.3rem 0.5rem;
        box-sizing: border-box;
        font-size: 2rem;
        font-weight: bold;
        text-align: center;
        border-radius: 0.5rem;
        border: 2px solid rgba(255, 255, 255, 0.5);
        background: rgba(0, 0, 0, 0.4);
        color: white;
    }

    input[type='number'].invalid {
        border-color: #ff4d4d;
    }

    .slider {
        width: 100%;
    }

    input[type='range'] {
        width: 100%;
        accent-color: #ffd35c;
    }

    .slider-labels {
        display: flex;
        justify-content: space-between;
        font-size: 0.9rem;
        opacity: 0.8;
    }

    .actions {
        display: flex;
        gap: 0.6rem;
        margin-top: 0.3rem;
    }

    button {
        padding: 0.5rem 1.4rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>