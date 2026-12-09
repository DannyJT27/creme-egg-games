<script lang="ts">
    import { onMount, onDestroy, tick } from 'svelte'
    import { get } from 'svelte/store'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import MinigameDialogue from '../minigame-components/MinigameDialogue.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, minigameCurrentTurnChar } from '../../store/store'
    import { randomWholeNumberRange } from '../../helpers/rng';
    import type { GameCharacter, Precondition } from '../../types/types';
    import { addMusic, removeMusic } from '../../helpers/music';

    // -- Config --
    const POINTS_PER_REMAINING_PLAYER = 10 // A player who passes earns this x the number of players still to pass (themselves included)
    const MAX_GUESS_LENGTH = 40

    const MOVE_MS = 700        // A sprite sliding between the grid, the guard and the finished area
    const RESULT_PAUSE_MS = 1500 // Time to read the guard's verdict before the sprite moves again

    const ACCEPT_LINES = ['Hm. That may pass.', 'Fine. Go through.', 'Acceptable. Move along.']
    const REJECT_LINES = ['Nope.', 'Denied.', 'Not allowed.', 'Nice try.']

    // -- Rules --
    // A rule is shown to the players only at the very end (`text`), and `precondition` decides whether an object follows it.
    // A Precondition takes no arguments, so it reads the guess being judged from `guessBeingChecked`, which is set
    // (lower case and trimmed) just before it runs
    type Rule = { text: string; condition: Precondition }

    let guessBeingChecked = ''

    // RULES DEFINITION
    const RULES: Rule[] = [
        { text: "the object's first letter is the first letter of the owner's name", 
        condition: async () => {
            const owner = get(minigameCurrentTurnChar)?.display.displayName ?? ''
            const initial = owner.trim().charAt(0).toLowerCase()
            return initial !== '' && guessBeingChecked.startsWith(initial)
        } },

        { text: "the object's first letter is the last letter of the owner's name", 
        condition: async () => {
            const owner = get(minigameCurrentTurnChar)?.display.displayName.trim().toLowerCase() ?? ''
            const ownerLast = owner.charAt(owner.length - 1)
            return ownerLast !== '' && guessBeingChecked.startsWith(ownerLast)
        } },

        { text: "the object's last letter is the last letter of the owner's name", 
        condition: async () => {
            const owner = get(minigameCurrentTurnChar)?.display.displayName.trim().toLowerCase() ?? ''
            const ownerLast = owner.charAt(owner.length - 1)
            return ownerLast !== '' && guessBeingChecked.endsWith(ownerLast)
        } },

        { text: "the object's name contains the letters N and T", 
        condition: async () => guessBeingChecked.includes('n') && guessBeingChecked.includes('t')},

        { text: "the object's name contains the letters X and U", 
        condition: async () => guessBeingChecked.includes('x') && guessBeingChecked.includes('u')},

        /*{ text: "the object's name contains the letters M, I, L, A, and N.", 
        condition: async () => 
            guessBeingChecked.includes('m') && 
            guessBeingChecked.includes('i') && 
            guessBeingChecked.includes('l') && 
            guessBeingChecked.includes('a') && 
            guessBeingChecked.includes('n')
        },*/

        { text: "the object's name contains the letters A, B and C", 
        condition: async () => guessBeingChecked.includes('a') && guessBeingChecked.includes('b') && guessBeingChecked.includes('c')},

        { text: "the object's name contains exactly 3 words", 
        condition: async () => guessBeingChecked.split(" ").length == 3},

        { text: "the object's name contains at least 2 words of only prime length", 
        condition: async () => guessBeingChecked.split(" ").length > 1 && 
        guessBeingChecked.split(" ").every(w => [2, 3, 5, 7, 11, 13, 17, 19].includes(w.length))},

        { text: "the object's name contains a word with at least 8 characters", 
        condition: async () => guessBeingChecked.split(" ").some(w => w.length >= 8)},

        { text: "the object's name is the exact same length as the owners's name", 
        condition: async () => {
            const owner = get(minigameCurrentTurnChar)?.display.displayName.trim().toLowerCase() ?? ''
            return owner.length == guessBeingChecked.length
        }},

        /*{ text: "the object's name has more vowels than consonants", 
        condition: async () => {
            const letters = guessBeingChecked.replace(/[^a-z]/g, '') // Ignores spaces, digits and punctuation
            const vowels = letters.replace(/[^aeiou]/g, '').length
            const consonants = letters.length - vowels
            return vowels > consonants
        }},*/
    ]

    // -- State --
    type Phase = 'intro' | 'moving' | 'guessing' | 'resolving' | 'finished'
    type HistoryEntry = { playerIndex: number; guess: string; correct: boolean }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]        // The human players (bots are left out)
        rule: Rule
        scores: number[]                // Per player
        doneOrder: (number | null)[]    // Per player: the order they passed in (0 = first), or null while still guessing
        doneCount: number
        turnIndex: number | null        // The player standing next to the guard
        history: HistoryEntry[]
        message: string                 // Current line in the dialogue box
    }

    function createInitialState(): ThisGameState {
        const players = get(minigamePlayers).filter(c => c.player == true)
        return {
            phase: 'intro',
            players,
            rule: RULES[randomWholeNumberRange(0, RULES.length - 1)],
            scores: players.map(() => 0),
            doneOrder: players.map(() => null),
            doneCount: 0,
            turnIndex: null,
            history: [],
            message: "Bag check, show me what you're hiding. Don't expect me to be forgiving."
        }
    }

    let state: ThisGameState = createInitialState()
    let inputValue = ''
    let inputEl: HTMLInputElement
    let closing = false // Stops a double-click on Continue from calling end() twice

    // Bumped on init and on destroy, so a turn still waiting on a timer stops quietly
    let session = 0
    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
    const pick = <T,>(objects: T[]): T => objects[randomWholeNumberRange(0, objects.length - 1)]

    // The input is focused whenever it's someone's turn to answer
    $: if (state.phase === 'guessing') tick().then(() => inputEl?.focus())

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        session++
        minigameCurrentTurnChar.set(undefined)
    })

    // -- Init --
    function init() {
        session++
        state = createInitialState()
        addMusic("luggage_theme", 20)
        console.log('Click the (...) to reveal the rule:', { get reveal() { return state.rule.text } })
        inputValue = ''
        closing = false
        minigameCurrentTurnChar.set(undefined)

        if (state.players.length === 0) { // Nobody to play
            state.phase = 'finished'
            state.message = 'There is no one here to inspect.'
        }
    }

    // -- Sprite positions (the centre of each sprite, as a % of the screen) --
    type Pos = { x: number; y: number }

    const TURN_SPOT: Pos = { x: 44, y: 36 } // Left of the guard, at the same height

    // Sprite sizes. The most a sprite can be is just under the guard's size (the guard is clamp(96px, 16vw, 180px))
    const MAX_SPRITE = 'min(11.5vw, 135px)'

    // Waiting players: a grid on the left. Up to 4 rows, adding columns after that (so 12 players = 3 columns of 4)
    function waitingLayout(n: number) {
        const cols = Math.ceil(n / 4)
        const rows = Math.ceil(n / cols)
        const step = Math.min(24, 86 / rows) // Vertical gap between rows, as a % of the screen height
        return { cols, rows, step }
    }

    function waitingSlot(i: number, n: number): Pos {
        const { cols, rows, step } = waitingLayout(n)
        const c = i % cols
        const r = Math.floor(i / cols)
        return { x: 19 - (cols - 1) * 6 + c * 12, y: 48 + (r - (rows - 1) / 2) * step }
    }

    // Sprites shrink as needed so a full grid still fits on screen (leaving room for the name underneath)
    function waitingSize(n: number): string {
        return `max(44px, min(${MAX_SPRITE}, calc(${waitingLayout(n).step}vh - 1.8rem)))`
    }

    // Players who have passed: one vertical line on the right, 1st at the top, in the order they passed
    function doneStep(n: number): number {
        return Math.min(24, 86 / n)
    }

    function doneSlot(order: number, n: number): Pos {
        return { x: 90, y: 50 + (order - (n - 1) / 2) * doneStep(n) }
    }

    // The name sits beside the sprite here rather than underneath, so the sprite can use almost the whole step
    function doneSize(n: number): string {
        return `max(36px, min(${MAX_SPRITE}, calc(${doneStep(n)}vh - 0.4rem)))`
    }

    function positionOf(i: number, n: number, turnIndex: number | null, doneOrder: (number | null)[]): Pos {
        const done = doneOrder[i]
        if (done !== null) return doneSlot(done, n)
        if (turnIndex === i) return TURN_SPOT
        return waitingSlot(i, n)
    }

    // ---- Game loop ------------------------------------------------------
    // The next player after `after` (wrapping round) who hasn't passed yet. null when everyone has
    function nextPlayerIndex(after: number): number | null {
        const n = state.players.length
        for (let step = 1; step <= n; step++) {
            const i = (after + step) % n
            if (state.doneOrder[i] === null) return i
        }
        return null
    }

    function start() {
        if (state.phase !== 'intro') return
        const first = nextPlayerIndex(-1)
        if (first === null) return
        takeTurn(first)
    }

    // The player walks up to the guard, then is asked for an object
    async function takeTurn(index: number) {
        const mine = session
        const player = state.players[index]
        state.turnIndex = index
        minigameCurrentTurnChar.set(player)
        state.phase = 'moving'
        state.message = `${player.display.displayName}, step forward. What are you packing?`

        await wait(MOVE_MS)
        if (mine !== session) return
        state.phase = 'guessing'
    }

    async function submitGuess() {
        if (state.phase !== 'guessing' || state.turnIndex === null) return

        const guess = inputValue.trim().replace(/\s+/g, ' ')
        if (guess === '') {
            state.message = 'Speak up.'
            return
        }
        // Anything already said (right or wrong) can't be said again, so no one can copy an accepted answer
        if (state.history.some(h => h.guess.toLowerCase() === guess.toLowerCase())) {
            state.message = `"${guess}"? Someone already tried that, pal.`
            inputValue = ''
            return
        }

        const mine = session
        const index = state.turnIndex
        inputValue = ''
        state.phase = 'resolving'

        guessBeingChecked = guess.toLowerCase()
        const correct = await state.rule.condition()
        if (mine !== session) return

        state.history = [...state.history, { playerIndex: index, guess, correct }]

        if (correct) {
            const remaining = state.doneOrder.filter(d => d === null).length // Including this player
            const points = POINTS_PER_REMAINING_PLAYER * remaining
            state.scores = state.scores.map((s, i) => i === index ? s + points : s)
            state.message = `"${guess}"... ${pick(ACCEPT_LINES)}`

            await wait(RESULT_PAUSE_MS)
            if (mine !== session) return
            state.doneOrder = state.doneOrder.map((d, i) => i === index ? state.doneCount : d) // Slides to the right
            state.doneCount++
        } else {
            state.message = `"${guess}"... ${pick(REJECT_LINES)}`

            await wait(RESULT_PAUSE_MS)
            if (mine !== session) return
            state.turnIndex = null // Slides back to their place in the grid
            minigameCurrentTurnChar.set(undefined)
        }

        await wait(MOVE_MS)
        if (mine !== session) return

        const next = nextPlayerIndex(index)
        if (next === null) finishGame()
        else takeTurn(next)
    }

    // Everyone has passed: the guard reveals the rule
    function finishGame() {
        state.turnIndex = null
        minigameCurrentTurnChar.set(undefined)
        state.phase = 'finished'
        state.message = `...what a chore. What's so hard to understand about "${state.rule.text}" anyway?`
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (state.phase !== 'finished' || closing) return
        closing = true
        removeMusic("luggage_theme")
        minigameRoundResult.set(
            state.players.map((char, i) => ({ char, score: state.scores[i], moneyChange: 0 }))
        )
        minigameCurrentTurnChar.set(undefined)
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame" style="--move-ms: {MOVE_MS}ms;">
    <MinigameBG />

    <!-- Guess history (top right, shown on hover/focus) -->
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
                    {#each state.history as entry}
                        <li class="entry" class:right={entry.correct} class:wrong={!entry.correct}>
                            <span class="who" style="color: {state.players[entry.playerIndex].display.iconColour};">{state.players[entry.playerIndex].display.displayName}</span>: {entry.guess}
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
    </div>

    <!-- The players. Each one slides between the grid, the guard and the finished area -->
    {#each state.players as player, i (i)}
        {@const pos = positionOf(i, state.players.length, state.turnIndex, state.doneOrder)}
        {@const isDone = state.doneOrder[i] !== null}
        <div
            class="player"
            class:turn={state.turnIndex === i && !isDone}
            class:done={isDone}
            style="left: {pos.x}%; top: {pos.y}%; --size: {isDone ? doneSize(state.players.length) : waitingSize(state.players.length)}; --glow: {player.display.iconColour};"
        >
            <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
            <svg viewBox="0 0 90 90" overflow="visible">
                <CharacterSprite charInfo={player.display} id={`luggage_player_${i}`} />
            </svg>
            <div class="name" style="color: {player.display.iconColour};">{player.display.displayName}</div>
        </div>
    {/each}

    <div class="guard">
        <svg viewBox="0 0 90 90" overflow="visible">
            <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["security_guard"]} id="luggage_restrictions_guard" />
        </svg>
    </div>

    <div class="ui">
        <MinigameDialogue text={state.message} />

        {#if state.phase === 'intro'}
            <button on:click={start}>Start</button>
        {:else if state.phase === 'finished'}
            <button on:click={end}>Continue</button>
        {:else}
            <!-- novalidate stops the browser's built-in validation popup -->
            <form class="guess-form" novalidate on:submit|preventDefault={submitGuess}>
                <input
                    bind:this={inputEl}
                    bind:value={inputValue}
                    type="text"
                    maxlength={MAX_GUESS_LENGTH}
                    placeholder="Name an object"
                    autocomplete="off"
                    disabled={state.phase !== 'guessing'}
                />
                <button type="submit" disabled={state.phase !== 'guessing'}>Check</button>
            </form>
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

    .guard {
        position: absolute;
        z-index: 1;
        left: 58%;
        top: 36%;
        transform: translate(-50%, -50%);
        /* Explicit width AND height so the sprite always has room to render */
        width: clamp(96px, 16vw, 180px);
        aspect-ratio: 1;
    }

    .guard svg {
        display: block;
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));
    }

    .ui {
        position: absolute;
        z-index: 1;
        left: 58%;
        top: 48%;
        transform: translateX(-50%);
        width: clamp(300px, 38vw, 520px);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
    }

    /* -- Players -- */
    .player {
        position: absolute;
        z-index: 2;
        width: var(--size);
        transform: translate(-50%, -50%);
        transition: left var(--move-ms) ease-in-out, top var(--move-ms) ease-in-out, width var(--move-ms) ease-in-out;
    }

    .player.turn {
        z-index: 3;
    }

    .player svg {
        display: block;
        width: 100%;
        aspect-ratio: 1;
        filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
        transition: filter 0.3s ease;
    }

    .player.turn svg {
        filter: drop-shadow(0 0 8px var(--glow)) drop-shadow(0 0 16px var(--glow));
    }

    .name {
        position: absolute;
        top: 100%;
        left: 50%;
        transform: translateX(-50%);
        font-size: 0.9rem;
        font-weight: bold;
        white-space: nowrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.9);
        pointer-events: none;
    }

    /* Players who have passed: the name goes beside the sprite (on the side facing the middle of the screen) */
    .player.done .name {
        top: 50%;
        left: auto;
        right: calc(100% + 0.4rem);
        transform: translateY(-50%);
    }

    /* -- Answer input -- */
    .guess-form {
        display: flex;
        gap: 0.5rem;
    }

    input {
        width: 14rem;
        padding: 0.5rem 0.75rem;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: 2px solid rgba(255, 255, 255, 0.5);
        background: rgba(0, 0, 0, 0.4);
        color: white;
    }

    input:disabled {
        opacity: 0.6;
    }

    button {
        padding: 0.5rem 1rem;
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

    /* -- Guess history (top right, shown on hover/focus) -- */
    .history-wrap {
        position: absolute;
        z-index: 4;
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
        min-width: 13rem;
        max-width: 18rem;
        max-height: 60vh;
        overflow-y: auto;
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
        gap: 0.3rem;
    }

    .entry {
        padding: 0.25rem 0.6rem;
        border-radius: 0.4rem;
        word-break: break-word;
    }

    .entry.right {
        background: rgba(47, 174, 85, 0.85);
    }

    .entry.wrong {
        background: rgba(214, 69, 69, 0.3); /* Faded red */
    }

    .who {
        font-weight: bold;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    }
</style>