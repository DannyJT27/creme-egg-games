<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import DiscordPrompt from '../minigame-components/DiscordPrompt.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers } from '../../store/store'
    import { randomWholeNumberRange } from '../../helpers/rng';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import type { GameCharacter, DiscordPromptResponses } from '../../types/types';

    // -- Config --
    const BASE_POINTS_FOR_CORRECT = 5
    const BONUS_POINTS_TO_SHARE = 16
    const KEY_IMAGE = '/src/assets/other/limbo_key.png'
    const KEY_COUNT = 8
    const COLUMNS = 4                // 4 across, 2 down

    const SHUFFLE_INTERVAL_MS = 300  // Time between shuffles (200bpm)
    const MOVE_MS = 270              // How long a key takes to slide. Keep this at or below the interval
    const SHUFFLE_COUNT = 9300 / SHUFFLE_INTERVAL_MS // 31 for 300ms syncs with music
    const MOVE_EASING = 'cubic-bezier(0.45, 0, 0.25, 1)' // Very subtle ease in and out

    const BG_FADE_MS = 800           // Background fading to black and back
    const PAUSE_MS = 300             // Short pauses around the shuffling
    const FLASH_IN_MS = 120          // Keys flashing white
    const FLASH_HOLD_MS = 150
    const COLOUR_FADE_MS = 800       // White fading out to the keys' colours

    type ShufflePattern = {
        pattern: string
        slots: 1 | 2 // 1 = 300ms (1 period), 2 = 600ms (2 periods)
    }

    // Shuffle patterns. A pattern has 8 digits: the key currently in slot n moves to the slot given by digit n.
    // Slots:
    // 1 2 3 4
    // 5 6 7 8
    const SHUFFLE_PATTERNS: ShufflePattern[] = [
        // 2s - fast movements (at least 2 slot movements for one key) that are twice as slow
        { pattern: '87654321', slots: 2 }, // Reverse everything
        { pattern: '43218765', slots: 2 }, // Reverse each row
        { pattern: '34127856', slots: 2 }, // Flip squares
        { pattern: '34781256', slots: 2 }, // Single square rotation as pairs (clockwise)
        { pattern: '56127834', slots: 2 }, // Single square rotation as pairs (anti-clockwise)
        { pattern: '41238567', slots: 2 }, // Shuffle left column to right
        { pattern: '23416785', slots: 2 }, // Shuffle right column to left
        { pattern: '85674123', slots: 2 }, // Zigzag shuffle left
        { pattern: '67852341', slots: 2 }, // Zigzag shuffle right

        // 1s - normal movements
        { pattern: '21436587', slots: 1 }, // Swap neighbours
        { pattern: '56781234', slots: 1 }, // Swap the two rows
        { pattern: '23481567', slots: 1 }, // Rotate clockwise around the edge
        { pattern: '51236784', slots: 1 }, // Rotate anticlockwise around the edge
        { pattern: '26481537', slots: 1 }, // Rotate squares clockwise
        { pattern: '51736284', slots: 1 }, // Rotate squares anticlockwise
        { pattern: '51486237', slots: 1 }, // Rotate squares up-middle
        { pattern: '26731584', slots: 1 }, // Rotate squares down-middle
        { pattern: '65872143', slots: 1 }, // X-shuffle squares
        { pattern: '17645328', slots: 1 }, // X-shuffle inner square only
        { pattern: '15672348', slots: 1 }, // Z-shuffle left
        { pattern: '67845123', slots: 1 }, // Z-shuffle right
        { pattern: '52741638', slots: 1 }, // Flip columns 1 and 3
        { pattern: '16385274', slots: 1 }, // Flip columns 2 and 4
        { pattern: '13246587', slots: 1 }, // Flip ^ pairs
        { pattern: '21435768', slots: 1 }, // Flip v pairs
        { pattern: '16742583', slots: 1 }, // Trapezium inwards
        { pattern: '15846237', slots: 1 }, // Trapezium outwards
        { pattern: '61475238', slots: 1 }, // Flipped Trapezium inwards
        { pattern: '26735148', slots: 1 }, // Flipped Trapezium outwards
        { pattern: '72543618', slots: 1 }, // Column 1 and 3 X
        { pattern: '18365472', slots: 1 }, // Column 2 and 4 X
    ]

    // Catches typos when adding patterns, and ignores any that are invalid
    const VALID_PATTERNS = SHUFFLE_PATTERNS.filter(p => {
        const ok = /^[1-8]{8}$/.test(p.pattern) && new Set(p.pattern).size === KEY_COUNT
        if (!ok) console.error(`Limbo Keys: ignoring invalid shuffle pattern "${p.pattern}"`)
        return ok
    })

    // What players are asked over Discord once the keys have stopped. Answers are slot numbers 1-8, counted across the
    // top row then the bottom row, the same as the slot numbering above
    const PROMPT_CONFIG = {
        prompt: 'Message your answer to CremeEggBot. Type a number from 1-8 to choose the key.',
        initialMessage: 'Which key do you think it is? **Respond with a number from 1 to 8 to choose.**',
        msgAttachmentUrl: './src/assets/other/all_keys.png',
        expectedMessageRegex: /^[1-8]$/,
        expectedMessageDesc: '**Respond with a number from 1 to 8 to choose (based on the attachment above).**',
    }

    // Keys are coloured by their final slot, so the colour says nothing about which key was the target
    const SLOT_COLOURS = Array.from({ length: KEY_COUNT }, (_, i) => `hsl(${(i * 45) - 20}, 75%, 55%)`)

    // -- State --
    type Phase = 'showing' | 'fadingOut' | 'shuffling' | 'revealing' | 'choosing' | 'finished'
    type Reveal = 'none' | 'flash' | 'coloured'
    type Key = { id: number; slot: number } // Both 0-based. `id` never changes, `slot` is where the key is now

    // A player's answer. `slot` is 0-based (answer 1 = slot 0), or null if they gave no valid answer
    type Answer = { char: GameCharacter; slot: number | null; correct: boolean }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]   // The human players (bots are left out)
        keys: Key[]
        targetId: number
        bgDark: boolean
        reveal: Reveal
        answers: Answer[]          // Filled in once the players have answered
    }

    function createInitialState(): ThisGameState {
        return {
            phase: 'showing',
            players: get(minigamePlayers).filter(c => c.player == true),
            keys: Array.from({ length: KEY_COUNT }, (_, i) => ({ id: i, slot: i })),
            targetId: randomWholeNumberRange(0, KEY_COUNT - 1),
            bgDark: false,
            reveal: 'none',
            answers: []
        }
    }

    let state: ThisGameState = createInitialState()
    let closing = false // Stops a double-click on Continue from calling end() twice

    // Bumped on init and on destroy, so a shuffle still waiting on a timer stops quietly
    let session = 0
    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

    // Where the target key ended up (0-based), so the number that was the right answer is this + 1
    $: targetSlot = state.keys.find(k => k.id === state.targetId)?.slot ?? 0

    $: headline =
        state.phase === 'showing' ? 'Remember the glowing key (and swap stream to 60FPS).'
        : state.phase === 'choosing' ? 'Which key was it?'
        : state.phase === 'finished' ? `The correct answer is key ${targetSlot + 1}.`
        : ''

    // The answers grouped by the slot they chose, for the little icons around each key
    $: answersBySlot = Array.from({ length: KEY_COUNT }, (_, slot) => state.answers.filter(a => a.slot === slot))

    // The slot numbers are shown on the keys while players are answering, and afterwards
    $: showSlotNumbers = state.phase === 'choosing' || state.phase === 'finished'

    let currentMoveMs = MOVE_MS

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        session++
    })

    // -- Init --
    function init() {
        addMusic("limbo_theme", 20)
        session++
        state = createInitialState()
        closing = false
    }

    // ---- Game loop ------------------------------------------------------
    // Random pattern, never the same one twice in a row
    function pickPattern(previousPattern: string, remainingSlots: number): ShufflePattern {
        // 1. Filter patterns that fit in the remaining slot count
        const validFit = VALID_PATTERNS.filter(p => p.slots <= remainingSlots)
        const options = validFit.length > 1 ? validFit.filter(p => p.pattern !== previousPattern) : validFit
        const selectionPool = options.length > 0 ? options : validFit

        // 2. Define weights: 1-slot patterns get weight 10, 2-slot patterns get weight 1
        const getWeight = (p: ShufflePattern) => (p.slots === 2 ? 1 : 10)
        const totalWeight = selectionPool.reduce((sum, p) => sum + getWeight(p), 0)

        // 3. Roll a weighted random selection
        let randomRoll = Math.random() * totalWeight
        for (const pattern of selectionPool) {
            randomRoll -= getWeight(pattern)
            if (randomRoll <= 0) {
                return pattern
            }
        }

        // Fallback
        return selectionPool[selectionPool.length - 1]
    }

    // Moves every key to its new slot. The keys just change slot, and CSS slides them there.
    // (A pattern could get its own animation here later.)
    function applyPattern(pattern: string) {
        state.keys = state.keys.map(k => ({ ...k, slot: Number(pattern[k.slot]) - 1 }))
    }

    async function ready() {
        if (state.phase !== 'showing' || VALID_PATTERNS.length === 0) return
        const mine = session

        state.phase = 'fadingOut'
        state.bgDark = true
        addMusic("limbo_keys", 30)
        await wait(BG_FADE_MS + PAUSE_MS)
        await wait(500)
        if (mine !== session) return

        state.phase = 'shuffling'
        let elapsedPeriods = 0
        let previous = ''

        while (elapsedPeriods < SHUFFLE_COUNT) {
            const remaining = SHUFFLE_COUNT - elapsedPeriods
            const chosen = pickPattern(previous, remaining)

            // Set transition time: 270ms for 1-slot, 570ms for 2-slot
            currentMoveMs = chosen.slots === 2 ? (SHUFFLE_INTERVAL_MS * 2) - 30 : MOVE_MS

            previous = chosen.pattern
            applyPattern(chosen.pattern)

            // Wait standard interval multiplied by pattern slot count
            await wait(SHUFFLE_INTERVAL_MS * chosen.slots)
            if (mine !== session) return

            elapsedPeriods += chosen.slots
        }

        await wait(PAUSE_MS)
        if (mine !== session) return

        state.phase = 'revealing'
        state.bgDark = false
        await wait(BG_FADE_MS)
        if (mine !== session) return

        state.reveal = 'flash'
        await wait(FLASH_IN_MS + FLASH_HOLD_MS)
        if (mine !== session) return

        state.reveal = 'coloured'
        await wait(COLOUR_FADE_MS)
        if (mine !== session) return

        state.phase = 'choosing'
        await wait(1500)
        removeMusic("limbo_keys")
    }

    // Called by the Discord prompt once everyone has answered (or it was skipped).
    // A player with no valid answer simply scores nothing
    function handleResponses(responses: DiscordPromptResponses) {
        if (state.phase !== 'choosing') return

        state.answers = state.players.map(char => {
            const raw = responses[char.charId]
            const n = raw === undefined ? NaN : Number(String(raw).trim())
            const slot = Number.isInteger(n) && n >= 1 && n <= KEY_COUNT ? n - 1 : null
            return { char, slot, correct: slot === targetSlot }
        })

        if (state.answers.some(a => a.correct)) playSoundEffect("win", 0.5)
        else playSoundEffect("fail", 0.5, 1.2)

        state.phase = 'finished' // The correct key glows (as before), and the players' icons appear around the keys they chose
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (state.phase !== 'finished' || closing) return
        removeMusic("limbo_theme")
        closing = true
        minigameRoundResult.set(
            state.answers.map(a => ({ char: a.char, score: a.correct ? (
                BASE_POINTS_FOR_CORRECT + (Math.floor(BONUS_POINTS_TO_SHARE / state.answers.filter(a => a.correct).length))
            ) : 0, moneyChange: 0 }))
        )
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div
    class="minigame"
    style="--move-ms: {currentMoveMs}ms; --move-ease: {MOVE_EASING}; --bg-fade-ms: {BG_FADE_MS}ms; --flash-in-ms: {FLASH_IN_MS}ms; --colour-fade-ms: {COLOUR_FADE_MS}ms;"
>
    <!-- Wrapped so the background can fade to black (the minigame itself is black underneath) -->
    <div class="bg" class:dark={state.bgDark}>
        <MinigameBG />
    </div>

    <div class="stage">
        <div class="headline">{headline}</div>

        <div class="board" style="--key-img: url('{KEY_IMAGE}');">
            {#each state.keys as key (key.id)}
                <div
                    class="key"
                    class:glow={(state.phase === 'showing' || state.phase === 'finished') && key.id === state.targetId}
                    class:flash={state.reveal === 'flash'}
                    class:coloured={state.reveal === 'coloured'}
                    style="--tint: {SLOT_COLOURS[key.slot]}; transform: translate({(key.slot % COLUMNS) * 100}%, {Math.floor(key.slot / COLUMNS) * 100}%);"
                >
                    <span class="key-inner">
                        <img src={KEY_IMAGE} alt="" draggable="false" />
                        <span class="tint"></span>
                        <span class="flash-layer"></span>
                    </span>
                    <!--{#if showSlotNumbers}
                        <span class="slot-number">{key.slot + 1}</span>
                    {/if}-->
                </div>
            {/each}

            <!-- Once everyone has answered: a small icon for each player, in the cell of the key they chose. These
                 sit in their own layer, so they never move the keys -->
            {#if state.phase === 'finished'}
                {#each answersBySlot as group, slot}
                    {#if group.length > 0}
                        <div class="slot-markers" style="left: {(slot % COLUMNS) * 100 / COLUMNS}%; top: {Math.floor(slot / COLUMNS) * 100 / 2}%;">
                            {#each group as answer (answer.char.charId)}
                                <svg class="answer-icon" class:correct={answer.correct} viewBox="0 0 90 90" overflow="visible">
                                    <title>{answer.char.display.displayName}</title>
                                    <CharacterSprite charInfo={answer.char.display} id={`limbo_answer_${answer.char.charId}`} />
                                </svg>
                            {/each}
                        </div>
                    {/if}
                {/each}
            {/if}
        </div>

        <div class="controls">
            {#if state.phase === 'showing'}
                <button class="action" on:click={ready}>Ready</button>
            {:else if state.phase === 'finished'}
                <button class="action" on:click={end}>Continue</button>
            {/if}
        </div>
    </div>

    <!-- Asks every player for their answer over Discord, and calls handleResponses with what they said -->
    {#if state.phase === 'choosing'}
        <DiscordPrompt
            chars={state.players}
            config={PROMPT_CONFIG}
            onClose={handleResponses}
        />
    {/if}
</div>

<style>
    .minigame {
        position: absolute;
        inset: 0;
        overflow: hidden;
        color: white;
        background: black;
    }

    .bg {
        position: absolute;
        inset: 0;
        transition: opacity var(--bg-fade-ms) ease;
    }

    .bg.dark {
        opacity: 0;
    }

    .stage {
        position: absolute;
        inset: 0;
        z-index: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1.5rem;
    }

    .headline {
        min-height: 2.8rem; /* Reserved, so the board doesn't jump as the text comes and goes */
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 2rem;
        font-weight: bold;
        text-shadow: 2px 2px 6px rgba(0, 0, 0, 0.7);
    }

    /* 4 columns by 2 rows of square cells. Each key is one cell, moved around with transforms */
    .board {
        position: relative;
        width: min(92vw, 860px);
        aspect-ratio: 2 / 1;
    }

    .key {
        all: unset;
        position: absolute;
        left: 0;
        top: 0;
        width: 25%;
        height: 50%;
        cursor: default;
        transition: transform var(--move-ms) var(--move-ease);
    }

    /* The slot number (1-8) shown on each key while answering */
    /*.slot-number {
        position: absolute;
        left: 50%;
        bottom: 6%;
        transform: translateX(-50%);
        min-width: 1.6rem;
        padding: 0.05rem 0.4rem;
        box-sizing: border-box;
        text-align: center;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        font-weight: bold;
        background: rgba(0, 0, 0, 0.6);
        border-radius: 999px;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
        pointer-events: none;
    }*/

    /* One per slot that was chosen: covers that key's cell, with the icons along its bottom edge */
    .slot-markers {
        position: absolute;
        width: 25%;
        height: 50%;
        box-sizing: border-box;
        padding: 0 4% 3%;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-content: flex-end;
        gap: 0.15rem;
        pointer-events: none;
    }

    .answer-icon {
        width: clamp(30px, 3.4vw, 44px);
        aspect-ratio: 1;
        pointer-events: auto; /* So hovering an icon shows the player's name */
        filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.8));
    }

    /* Players who got it right glow green */
    .answer-icon.correct {
        filter: drop-shadow(0 0 4px #5fd07a) drop-shadow(0 0 8px #5fd07a);
    }

    .key-inner {
        position: absolute;
        inset: 8%;
        display: block;
        isolation: isolate; /* The colour blend below only affects the key, not what's behind it */
    }

    .key-inner img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        transition: filter var(--colour-fade-ms) ease;
    }

    /* The key's colour. Painted only where the key image is, blended over a greyscale copy so the
       image's shading is kept */
    .tint,
    .flash-layer {
        position: absolute;
        inset: 0;
        opacity: 0;
        -webkit-mask: var(--key-img) center / contain no-repeat;
        mask: var(--key-img) center / contain no-repeat;
        transition: opacity var(--colour-fade-ms) ease;
    }

    .tint {
        background: var(--tint);
        mix-blend-mode: color;
    }

    .flash-layer {
        background: white;
    }

    .key.coloured .key-inner img {
        filter: grayscale(1);
    }

    .key.coloured .tint {
        opacity: 1;
    }

    .key.flash .flash-layer {
        opacity: 1;
        transition-duration: var(--flash-in-ms); /* Flashes on quickly, then fades out slowly */
    }

    /* The target glows until Ready is clicked */
    .key.glow .key-inner {
        animation: pulse 0.9s ease-in-out infinite alternate;
    }

    @keyframes pulse {
        from { filter: drop-shadow(0 0 6px #ffd35c); }
        to   { filter: drop-shadow(0 0 22px #ffd35c) drop-shadow(0 0 8px #ffffff); }
    }

    .controls {
        min-height: 3.2rem;
        display: flex;
        align-items: center;
    }

    .action {
        padding: 0.5rem 1.6rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.2rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
        background: white;
        color: black;
    }
</style>