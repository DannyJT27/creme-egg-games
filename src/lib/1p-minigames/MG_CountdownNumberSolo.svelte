<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { fade } from 'svelte/transition'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import { closeMinigameDisplay, minigameRoundResult } from '../../store/store'
    import { randomMultipleElementsFromBalancedList, randomWholeNumberRange } from '../../helpers/rng';
    import MinigameDialogue from '../minigame-components/MinigameDialogue.svelte';
    import { getCurrentTurnCharObj, getSoloMinigamePlayer } from '../../helpers/char-utils';
    import { randomResultFromCountdownNumbers } from '../../helpers/minigame-utils';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playSoundEffect } from '../../helpers/sfx-audio';

    // -- Config --
    const BIG_NUMBERS = [25, 50, 75, 100]
    const MIN_BIG = 1
    const MAX_BIG = 3 
    const TOTAL_NUMBERS = 6
    const MIN_SMALL = 1
    const MAX_SMALL = 9
    const TIME_LIMIT_S = 60
    const LOW_TIME_S = 10 // Timer turns red at or below this
    const TARGET_FADE_MS = 500 // How long the target takes to fade in
    const TARGET_PAUSE_MS = 1500 // Extra time after the fade finishes, before the clock starts

    const BIG_CHOICES = Array.from({ length: MAX_BIG - MIN_BIG + 1 }, (_, i) => MIN_BIG + i)

    // -- State --
    type Phase = 'choosing' | 'showingNumbers' | 'revealing' | 'solving' | 'judging' | 'finished'

    type ThisGameState = {
        phase: Phase
        numbers: number[]
        target: number | null
        timeLeft: number
        won: boolean
        message: string // current line in the dialogue box
    }

    $: playerName = getCurrentTurnCharObj().display.displayName

    function createInitialState(): ThisGameState {
        return {
            phase: 'choosing',
            numbers: [],
            target: null,
            timeLeft: TIME_LIMIT_S,
            won: false,
            message: `Welcome to the numbers round! Alright ${playerName}, choose how many big numbers you want (25, 50, 75, or 100). The rest of them will be small (1-9).`
        }
    }

    let state: ThisGameState = createInitialState()

    // The dialogue box is hidden while the target is revealed and solved, to leave room for bigger numbers
    $: showDialogue = state.phase !== 'revealing' && state.phase !== 'solving'

    let closing = false // Stops a double-click on Continue from calling end() twice

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        stopTimer()
    })

    // -- Init --
    function init() {
        addMusic("countdown_theme", 20)
        stopTimer()
        state = createInitialState()
        closing = false
    }

    // -- Timer --
    let timerId: ReturnType<typeof setInterval> | undefined
    let revealTimeout: ReturnType<typeof setTimeout> | undefined // Delay between the target appearing and the clock starting
    let endTime = 0 // Timestamp based, so the countdown stays accurate even if a tick is delayed

    function startTimer() {
        addMusic("countdown_clock", 30)
        stopTimer()
        endTime = Date.now() + TIME_LIMIT_S * 1000
        state.timeLeft = TIME_LIMIT_S
        timerId = setInterval(() => {
            const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000))
            state.timeLeft = remaining
            if (remaining <= 0) finishSolving(true)
        }, 100)
    }

    function stopTimer() {
        clearTimeout(revealTimeout)
        revealTimeout = undefined
        if (timerId !== undefined) {
            clearInterval(timerId)
            timerId = undefined
        }
    }

    // -- Game loop --

    function chooseBig(count: number) {
        if (state.phase !== 'choosing') return

        const big = randomMultipleElementsFromBalancedList(BIG_NUMBERS, count)
        // Small numbers can repeat
        const small = Array.from({ length: TOTAL_NUMBERS - count }, () => randomWholeNumberRange(MIN_SMALL, MAX_SMALL))

        state.numbers = [...big, ...small]
        state.phase = 'showingNumbers'
        state.message = `Here are your numbers. When you're ready, you'll get your target, and a 60 second timer will begin.`
    }

    // Reveals the target and starts the clock once the fade and a short pause are done
    function ready() {
        if (state.phase !== 'showingNumbers') return
        state.target = randomResultFromCountdownNumbers([...state.numbers])
        state.phase = 'revealing'
        revealTimeout = setTimeout(() => {
            revealTimeout = undefined
            state.phase = 'solving'
            startTimer()
        }, TARGET_FADE_MS + TARGET_PAUSE_MS)
    }

    // Called when the time runs out, or when the player ends the timer early
    function finishSolving(timeUp: boolean) {
        if (state.phase !== 'solving') return
        stopTimer()
        playSoundEffect("bomb_beep", 1, 1.2)
        removeMusic("countdown_clock")
        state.phase = 'judging'
        state.message = `${timeUp ? "Time's up! " : ''}Tell me, ${playerName}, did you achieve the target of ${state.target}?`
    }

    // The gamemaster listens to the player's answer and decides
    function judge(achieved: boolean) {
        if (state.phase !== 'judging') return
        state.won = achieved
        state.phase = 'finished'
        state.message = achieved
            ? `Unbelievable! That'll be 10 points for ${playerName}'s team.`
            : `Well, I guess we all expected that. No points for ${playerName}'s team.`
    }

    // Call when the player is done: upload results to the store here.
    function end() {
        if (state.phase !== 'finished' || closing) return
        closing = true
        removeMusic("countdown_theme")
        minigameRoundResult.set([
            {char: getSoloMinigamePlayer(), score: state.won ? 10 : 0, moneyChange: 0}
        ])
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />

    <div class="sprite">
        <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
        <svg viewBox="0 0 90 90" overflow="visible">
            <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["jimmy_carr"]} id="countdown_sprite" />
        </svg>
    </div>

    <div class="ui" class:compact={showDialogue}>
        {#if showDialogue}
            <div class="dialogue-wrap">
                <MinigameDialogue text={state.message} />
            </div>
        {/if}

        {#if state.phase === 'choosing'}
            <div class="row">
                {#each BIG_CHOICES as count}
                    <button class="choice" on:click={() => chooseBig(count)}>
                        {count} big
                        <span class="sub">{TOTAL_NUMBERS - count} small</span>
                    </button>
                {/each}
            </div>
        {/if}

        {#if state.target !== null}
            <div class="target" in:fade={{ duration: TARGET_FADE_MS }}>
                Target: <span class="target-value">{state.target}</span>
            </div>
        {/if}

        {#if state.numbers.length > 0}
            <div class="row">
                {#each state.numbers as n}
                    <div class="number" class:big={BIG_NUMBERS.includes(n)}>{n}</div>
                {/each}
            </div>
        {/if}

        {#if state.phase === 'showingNumbers'}
            <button on:click={ready}>Ready</button>
        {:else if state.phase === 'revealing' || state.phase === 'solving'}
            <div class="timer" class:low={state.timeLeft <= LOW_TIME_S}>{state.timeLeft}</div>
            <button disabled={state.phase === 'revealing'} on:click={() => finishSolving(false)}>End timer early</button>
        {:else if state.phase === 'judging'}
            <div class="row">
                <button class="yes" on:click={() => judge(true)}>Yes</button>
                <button class="no" on:click={() => judge(false)}>No</button>
            </div>
        {:else if state.phase === 'finished'}
            <button on:click={end}>Continue</button>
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
        width: min(94vw, 900px); /* Wide enough for the big numbers; the dialogue box has its own max width */
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
    }

    .dialogue-wrap {
        width: min(100%, 560px);
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.5rem;
    }

    button {
        padding: 0.5rem 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    .choice {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: 7rem;
        font-size: 1.3rem;
    }

    .sub {
        font-size: 0.8rem;
        opacity: 0.7;
    }

    .target {
        font-size: 1.6rem;
        opacity: 0.9;
    }

    .target-value {
        font-size: 4.5rem;
        font-weight: bold;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .number {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 6rem;
        height: 6rem;
        box-sizing: border-box;
        font-size: 3rem;
        font-weight: bold;
        background: rgba(0, 0, 0, 0.45);
        border: 2px solid rgba(255, 255, 255, 0.5);
        border-radius: 0.6rem;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .number.big {
        border-color: #ffd35c;
        color: #ffd35c;
    }

    .timer {
        font-size: 4.5rem;
        font-weight: bold;
        line-height: 1;
        text-shadow: 2px 2px 6px rgba(0, 0, 0, 0.7);
    }

    .timer.low {
        color: #ff4d4d;
    }

    .compact .target {
        font-size: 1.1rem;
    }

    .compact .target-value {
        font-size: 2rem;
    }

    .compact .number {
        width: 3.5rem;
        height: 3.5rem;
        font-size: 1.5rem;
    }
</style>