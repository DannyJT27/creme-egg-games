<script lang="ts">
    import { onMount } from 'svelte'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import { closeMinigameDisplay, currentMinigame, minigamePlayers, minigameRoundResult } from '../../store/store'
    import { hitChance, randomWholeNumberRange, singleElementFromBalancedList } from '../../helpers/rng';
    import MinigameDialogue from '../minigame-components/MinigameDialogue.svelte';
    import { getSoloMinigamePlayer } from '../../helpers/char-utils';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playSoundEffect } from '../../helpers/sfx-audio';

    // -- Config --
    const MIN_NUMBER = 1
    const MAX_NUMBER = 80
    const MAX_GUESSES = 8

    // -- State --
    type Hint = 'higher' | 'lower'

    type ThisGameState = {
        numberToGuess: number
        falseHintIndex: number
        history: { playerGuess: number; hint: Hint | null }[]
        finished: boolean
        won: boolean
        message: string // current line in the dialogue box
    }

    function createInitialState(): ThisGameState {
        return {
            numberToGuess: randomWholeNumberRange(MIN_NUMBER, MAX_NUMBER),
            falseHintIndex: hitChance(0.1) ? 
                MAX_GUESSES - 2 : // Much rarer for second last guess to be a lie because its easier to tell at that point
                randomWholeNumberRange(0, MAX_GUESSES - 3), 
            history: [],
            finished: false,
            won: false,
            message: `I have chosen a number from ${MIN_NUMBER} to ${MAX_NUMBER}. You have ${MAX_GUESSES} guesses.`
        }
    }

    let state: ThisGameState = createInitialState()
    let inputValue: number | null = null
    let inputEl: HTMLInputElement

    $: guessesLeft = MAX_GUESSES - state.history.length
    $: isFinalGuess = !state.finished && state.history.length === MAX_GUESSES - 1

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    // -- Init --
    function init() {
        state = createInitialState()
        inputValue = null
        inputEl?.focus()

        // Music
        addMusic("thinker", 20)
    }

    // ---- Game loop ------------------------------------------------------
    function submitGuess() {
        if (state.finished) return

        playSoundEffect("ding", 0.5, 0.5)

        const guess = Number(inputValue)
        if (guess === null || !Number.isInteger(guess) || guess < MIN_NUMBER || guess > MAX_NUMBER) {
            state.message = singleElementFromBalancedList([
                `Give me a whole number from ${MIN_NUMBER} to ${MAX_NUMBER}.`,
                `Do not joke around with me. A whole number ${MIN_NUMBER} to ${MAX_NUMBER}.`,
                `I do not have time for these squabbles. Give me a whole number ${MIN_NUMBER} to ${MAX_NUMBER}.`,
                `Think again. I need a whole number ${MIN_NUMBER} to ${MAX_NUMBER}.`,
            ].filter(m => m != state.message)) // Filter ensures new message 
            return
        }
        inputValue = null

        const guessNumber = state.history.length + 1

        // Correct guess: always a win, never a lie
        if (guess === state.numberToGuess) {
            state.history = [...state.history, { playerGuess: guess, hint: null }]
            finish(true)
            return
        }

        // 8th guess has no hint: wrong means loss
        if (guessNumber >= MAX_GUESSES) {
            state.history = [...state.history, { playerGuess: guess, hint: null }]
            finish(false)
            return
        }

        // Guesses 1-7: give a hint, flipped if this is the lie
        const truth: Hint = state.numberToGuess > guess ? 'higher' : 'lower'
        const isLie = guessNumber - 1 === state.falseHintIndex
        const hint: Hint = isLie ? (truth === 'higher' ? 'lower' : 'higher') : truth

        state.history = [...state.history, { playerGuess: guess, hint }]
        state.message = singleElementFromBalancedList([
            `My number is ${hint} than ${guess}... or is it?`,
            `My number is ${hint} than ${guess}... but whether you trust that is up to you.`,
            `My number is ${hint} than ${guess}... only if you choose to believe me.`,
            `My number is ${hint} than ${guess}... don't you agree?`,
            `My number is ${hint} than ${guess}... but what do you think?`,
        ].filter(m => m != state.message)) // Filter ensures new message 
        if (guessNumber === MAX_GUESSES - 1) {
            state.message += ' Your next guess is your final answer.'
        }
        inputEl?.focus()
    }

    // -- Finished --
    function finish(won: boolean) {
        state.finished = true
        state.won = won

        const lieEntry = state.history[state.falseHintIndex]
        const lieHappened = lieEntry !== undefined && lieEntry.hint !== null
        const lieText = lieHappened
            ? ` I lied on guess ${state.falseHintIndex + 1}.`
            : ` I was going to lie on guess ${state.falseHintIndex + 1}.`

        state.message = won
            ? `Commendable. My number was ${state.numberToGuess}.${lieText}`
            : `Wrong. My number was ${state.numberToGuess}.${lieText}`
    }

    // Call when the player is done: upload results to the store here.
    function end() {
        removeMusic("thinker")
        minigameRoundResult.set([
            {char: getSoloMinigamePlayer(), score: state.won ? 1 : 0, moneyChange: 0}
        ])
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />
 
    <div class="history-wrap">
        <button type="button" class="history-icon" aria-label="Guess history">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
            </svg>
        </button>
 
        <div class="history-panel">
            <div class="history-title">Guess history</div>
            {#if state.history.length === 0}
                <div class="history-empty">No guesses yet</div>
            {:else}
                <ul>
                    {#each state.history as entry, i}
                        <li>
                            #{i + 1}: {entry.playerGuess}
                            {#if entry.hint}→ {entry.hint}{:else if entry.playerGuess === state.numberToGuess}→ correct{/if}
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
    </div>
 
    <div class="sprite">
        <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
        <svg viewBox="0 0 90 90" overflow="visible">
            <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["the_thinker"]} id="the_thinkers_challenge_sprite" />
        </svg>
    </div>
 
    <div class="ui">
        <MinigameDialogue text={state.message} />
 
        <div class="status">
            {#if !state.finished}
                Guesses left: {guessesLeft}{isFinalGuess ? ' (final answer, no hint)' : ''}
            {/if}
        </div>
 
        {#if !state.finished}
            <!-- novalidate stops the browser's built-in validation popup; validation is handled in submitGuess -->
            <form class="guess-form" novalidate on:submit|preventDefault={submitGuess}>
                <input
                    bind:this={inputEl}
                    bind:value={inputValue}
                    type="number"
                    inputmode="numeric"
                    min={MIN_NUMBER}
                    max={MAX_NUMBER}
                    placeholder="Your guess"
                    autocomplete="off"
                />
                <button type="submit">Guess</button>
            </form>
        {:else}
            <button class="finish" on:click={end}>Continue</button>
        {/if}
    </div>
</div>
 
<style>
    .minigame {
        position: absolute;
        inset: 0;
        overflow: hidden;
        color: white;
    }
 
    .sprite {
        position: absolute;
        z-index: 1;
        left: 50%;
        top: 36%;
        transform: translate(-50%, -50%);
        /* Explicit width AND height so the sprite always has room to render */
        width: clamp(96px, 16vw, 180px);
        aspect-ratio: 1;
    }
 
    .sprite svg {
        display: block;
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));
    }
 
    .ui {
        position: absolute;
        z-index: 1;
        left: 50%;
        top: 48%;
        transform: translateX(-50%);
        width: min(92vw, 560px);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
    }
 
    .status {
        min-height: 1.25rem;
        font-size: 0.9rem;
        opacity: 0.8;
    }
 
    .guess-form {
        display: flex;
        gap: 0.5rem;
    }
 
    input {
        width: 9rem;
        padding: 0.5rem 0.75rem;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: 2px solid rgba(255, 255, 255, 0.5);
        background: rgba(0, 0, 0, 0.4);
        color: white;
    }
 
    button {
        padding: 0.5rem 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }
 
    /* -- Guess history (top right, shown on hover/focus) -- */
    .history-wrap {
        position: absolute;
        z-index: 2;
        top: 1rem;
        right: 1rem;
    }
 
    .history-icon {
        display: flex;
        padding: 0.5rem;
        border-radius: 50%;
        background: rgba(0, 0, 0, 0.45);
        color: white;
    }
 
    .history-panel {
        display: none;
        position: absolute;
        top: calc(100% + 0.5rem);
        right: 0;
        min-width: 11rem;
        padding: 0.75rem 1rem;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.75);
        border: 2px solid rgba(255, 255, 255, 0.4);
        border-radius: 0.75rem;
        font-size: 0.9rem;
    }
 
    .history-wrap:hover .history-panel,
    .history-wrap:focus-within .history-panel {
        display: block;
    }
 
    .history-title {
        margin-bottom: 0.4rem;
        font-weight: bold;
        opacity: 0.9;
    }
 
    .history-empty {
        opacity: 0.7;
    }
 
    .history-panel ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
    }
</style>