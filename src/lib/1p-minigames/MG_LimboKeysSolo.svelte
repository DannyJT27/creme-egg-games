<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import { closeMinigameDisplay, minigameRoundResult } from '../../store/store'
    import { getSoloMinigamePlayer } from '../../helpers/char-utils';
    import { randomWholeNumberRange } from '../../helpers/rng';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playSoundEffect } from '../../helpers/sfx-audio';

    // -- Config --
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

    // Keys are coloured by their final slot, so the colour says nothing about which key was the target
    const SLOT_COLOURS = Array.from({ length: KEY_COUNT }, (_, i) => `hsl(${(i * 45) - 20}, 75%, 55%)`)

    // -- State --
    type Phase = 'showing' | 'fadingOut' | 'shuffling' | 'revealing' | 'choosing' | 'finished'
    type Reveal = 'none' | 'flash' | 'coloured'
    type Key = { id: number; slot: number } // Both 0-based. `id` never changes, `slot` is where the key is now

    type ThisGameState = {
        phase: Phase
        keys: Key[]
        targetId: number
        bgDark: boolean
        reveal: Reveal
        won: boolean
    }

    function createInitialState(): ThisGameState {
        return {
            phase: 'showing',
            keys: Array.from({ length: KEY_COUNT }, (_, i) => ({ id: i, slot: i })),
            targetId: randomWholeNumberRange(0, KEY_COUNT - 1),
            bgDark: false,
            reveal: 'none',
            won: false
        }
    }

    let state: ThisGameState = createInitialState()
    let closing = false // Stops a double-click on Continue from calling end() twice

    // Bumped on init and on destroy, so a shuffle still waiting on a timer stops quietly
    let session = 0
    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

    $: headline =
        state.phase === 'showing' ? 'Remember the glowing key (and swap stream to 60FPS).'
        : state.phase === 'choosing' ? 'Which key was it?'
        : state.phase === 'finished' ? (state.won ? 'GGEZ.' : 'Focus.')
        : ''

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

    function chooseKey(id: number) {
        if (state.phase !== 'choosing') return
        playSoundEffect("select", 0.5, 1.5)
        state.won = id === state.targetId
        if(state.won) playSoundEffect("win", 0.5)
        else playSoundEffect("fail", 0.5, 1.2)
        state.phase = 'finished'
    }

    // Call when the player is done: upload results to the store here.
    function end() {
        if (state.phase !== 'finished' || closing) return
        removeMusic("limbo_theme")
        closing = true
        minigameRoundResult.set([
            {char: getSoloMinigamePlayer(), score: state.won ? 1 : 0, moneyChange: 0}
        ])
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
                <button
                    class="key"
                    class:glow={(state.phase === 'showing' || state.phase === 'finished') && key.id === state.targetId}
                    class:clickable={state.phase === 'choosing'}
                    class:flash={state.reveal === 'flash'}
                    class:coloured={state.reveal === 'coloured'}
                    disabled={state.phase !== 'choosing'}
                    style="--tint: {SLOT_COLOURS[key.slot]}; transform: translate({(key.slot % COLUMNS) * 100}%, {Math.floor(key.slot / COLUMNS) * 100}%);"
                    aria-label="Key"
                    on:click={() => chooseKey(key.id)}
                >
                    <span class="key-inner">
                        <img src={KEY_IMAGE} alt="" draggable="false" />
                        <span class="tint"></span>
                        <span class="flash-layer"></span>
                    </span>
                </button>
            {/each}
        </div>

        <div class="controls">
            {#if state.phase === 'showing'}
                <button class="action" on:click={ready}>Ready</button>
            {:else if state.phase === 'finished'}
                <button class="action" on:click={end}>Continue</button>
            {/if}
        </div>
    </div>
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

    .key.clickable {
        cursor: pointer;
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

    .key.clickable:hover .key-inner,
    .key.clickable:focus-visible .key-inner {
        filter: drop-shadow(0 0 8px #ffffff) drop-shadow(0 0 20px #ffffff);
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