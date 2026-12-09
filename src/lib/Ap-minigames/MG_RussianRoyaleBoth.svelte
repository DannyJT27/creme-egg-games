<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import { gsap } from 'gsap'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, minigameCurrentTurnChar, musicVolumeModifier } from '../../store/store'
    import { hitChance, randomNumberRange, randomWholeNumberRange } from '../../helpers/rng';
    import type { DiscordPromptResponses, GameCharacter } from '../../types/types';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import DiscordPrompt from '../minigame-components/DiscordPrompt.svelte';

    // THIS IS USED FOR BOTH RNG AND LOADED

    // -- Config --
    const CHARGES = 6                 // Charges in each revolver. One of them is the live round

    // Scoring: a player who is shot gets 1 point for each player who was already out before them. The last player
    // standing outlived everyone, plus this bonus so that they win
    const WINNER_BONUS = 10

    // Layout (all measured from the middle of the screen, in vh)
    const TABLE_SIZE = 70             // The table's diameter
    const R_PLAYER = 42               // The ring of players, just outside the table
    const R_REVOLVER = 30             // The ring of revolvers, on the edge of the table
    const R_PIPS = 21                 // The ring of charge indicators, just inside the revolvers
    const PLAYER_SIZE = 11            // A player's icon
    const REVOLVER_LENGTH = 9         // A revolver's length
    const REVOLVER_IMAGE = './src/assets/other/revolver.png'
    // Which way the image points when it isn't rotated, as degrees clockwise from pointing right.
    // 0 = barrel points right, 90 = down, 180 = left, 270 (or -90) = up. Adjust this if the guns point the wrong way
    const REVOLVER_IMAGE_ANGLE = 180

    // Timings (ms)
    const BOT_DELAY_MIN_MS = 900      // A bot waits this long (plus some random extra) before choosing a revolver
    const BOT_DELAY_EXTRA_MS = 900
    const AIM_MS = 700                // A revolver turning to point at the player (and back again)
    const PRE_SHOT_MS = 700           // Pause with the gun pointing, before it fires
    const BLANK_PAUSE_MS = 500        // Pause after a blank, before the gun turns back
    const BLACKOUT_IN_S = 0.02        // The screen going black when a live round fires (seconds)
    const BLACKOUT_HOLD_MS = 400      // Time spent black
    const FADE_BACK_MS = 1800         // Slowly fading back into the scene
    const DEATH_ANIM_MS = 400         // The shot player turning sideways and red
    const AFTER_DEATH_MS = 900        // Pause after the fade, before the gun turns back

    export let discordBulletChoice = true // THIS DETERMINES WHETHER ITS RNG OR LOADED MODE

    const PROMPT_CONFIG = {
        prompt: 'Message your answer to CremeEggBot. Type a number from 1-6 to choose a chamber.',
        initialMessage: 'Choose which chamber to load your bullet. **Respond with a number from 1 to 6 to choose (chamber 1 is the first shot).**',
        expectedMessageRegex: /^[1-6]$/,
        expectedMessageDesc: '**Respond with a number from 1 to 6 to choose.**',
    }

    // -- State --
    type Phase = 'loadingBullets' | 'choosing' | 'firing' | 'finished'
    // A revolver's live round is its shot number `liveIndex` (0-based). It has been fired once shotsFired > liveIndex
    type Revolver = { shotsFired: number; liveIndex: number }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]      // Everyone at the table, bots included, in turn order
        revolvers: Revolver[]         // One per player, in the same order. Anyone can fire any revolver
        rotations: number[]           // Each revolver's current rotation in degrees (kept as a running total, so it always turns the short way)
        alive: boolean[]
        scores: number[]
        turnIndex: number             // Whose turn it is
        statusText: string            // The line under the current player's name in the middle of the table
        winnerIndex: number | null
    }

    function createInitialState(): ThisGameState {
        const players = [...get(minigamePlayers)]
        return {
            phase: 'choosing',
            players,
            revolvers: players.map(() => ({ shotsFired: 0, liveIndex: randomWholeNumberRange(0, CHARGES - 1) })),
            rotations: players.map((_, i) => restRotation(i, players.length)),
            alive: players.map(() => true),
            scores: players.map(() => 0),
            turnIndex: 0,
            statusText: '',
            winnerIndex: null
        }
    }

    let state: ThisGameState = createInitialState()
    let closing = false // Stops a double-click on Continue from calling end() twice

    let spriteEls: HTMLElement[] = []   // Each player's sprite, so it can be turned sideways
    let blackoutEl: HTMLElement

    // Bumped on init and on destroy, so a turn still waiting on a timer or animation stops quietly
    let session = 0
    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

    // Runs a tween and resolves when it ends
    function tween(target: gsap.TweenTarget, vars: gsap.TweenVars): Promise<void> {
        return new Promise(resolve => {
            gsap.to(target, { ...vars, onComplete: () => resolve() })
        })
    }

    // ---- Geometry -------------------------------------------------------
    // Players sit evenly round a circle, starting at the top and going clockwise
    function angleOf(i: number, n: number): number {
        return ((-90 + (360 * i) / n) * Math.PI) / 180
    }

    function posAt(i: number, n: number, radius: number): { x: number; y: number } {
        return { x: Math.cos(angleOf(i, n)) * radius, y: Math.sin(angleOf(i, n)) * radius }
    }

    function toDegrees(rad: number): number {
        return (rad * 180) / Math.PI
    }

    // A revolver rests pointing at the middle of the table. These rotations are for a gun pointing right; the image's
    // own direction (REVOLVER_IMAGE_ANGLE) is corrected for where it's drawn
    function restRotation(i: number, n: number): number {
        return toDegrees(angleOf(i, n)) + 180
    }

    // The rotation that points revolver `r` at player `target`
    function aimRotation(r: number, target: number, n: number): number {
        const from = posAt(r, n, R_REVOLVER)
        const to = posAt(target, n, R_PLAYER)
        return toDegrees(Math.atan2(to.y - from.y, to.x - from.x))
    }

    // `current` turned the shortest way to face `wanted`, as a new running total
    function shortestTurn(current: number, wanted: number): number {
        const delta = ((wanted - current + 540) % 360) - 180
        return current + delta
    }

    const chargesLeft = (rev: Revolver) => CHARGES - rev.shotsFired

    // ---- Reactive display values ----------------------------------------
    $: turnIsBot = state.players[state.turnIndex] ? !state.players[state.turnIndex].player : false

    // A player can be clicked while a person is choosing, if the revolver beside them has charges left
    $: selectable = state.players.map((_, i) => state.phase === 'choosing' && !turnIsBot && chargesLeft(state.revolvers[i]) > 0)

    $: currentPlayer = state.players[state.turnIndex]

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        session++
        minigameCurrentTurnChar.set(undefined)
        gsap.killTweensOf(blackoutEl)
        gsap.killTweensOf(spriteEls.filter(Boolean))
    })

    // -- Init --
    function init() {
        session++
        state = createInitialState()
        closing = false
        addMusic("russian_roulette_theme", 20)
        minigameCurrentTurnChar.set(undefined)

        if (state.players.length < 2) { // Nobody to play against
            finishGame(0)
            return
        }
        if (discordBulletChoice && state.players.some(p => p.player)) {
            state.phase = 'loadingBullets' // handleResponses starts the first turn once the answers are in
            return
        }
        startTurn(0)
    }

    // ---- Game loop ------------------------------------------------------
    // Hands the turn to a player. A bot picks a revolver by itself after a short delay. For a person, the gamemaster
    // clicks a player to fire the revolver beside them
    async function startTurn(index: number) {
        const mine = session
        state.turnIndex = index
        minigameCurrentTurnChar.set(state.players[index])
        state.phase = 'choosing'

        const isBot = !state.players[index].player
        state.statusText = isBot ? 'is thinking...' : 'pick a revolver'
        if (!isBot) return

        await wait(BOT_DELAY_MIN_MS + Math.random() * BOT_DELAY_EXTRA_MS)
        if (mine !== session || state.phase !== 'choosing') return

        // Completely random, from the revolvers that still have charges
        const options = state.revolvers.flatMap((rev, i) => chargesLeft(rev) > 0 ? [i] : [])
        if (options.length > 0) fire(options[randomWholeNumberRange(0, options.length - 1)])
    }

    // Chamber 1 is the first shot, so the answer n becomes liveIndex n - 1. Bots keep their random chamber, and so does
    // anyone who didn't give a valid answer
    function handleResponses(responses: DiscordPromptResponses) {
        if (state.phase !== 'loadingBullets') return

        state.revolvers = state.revolvers.map((rev, i) => {
            const player = state.players[i]
            if (!player.player) return rev
            const n = Number(String(responses[player.charId] ?? '').trim())
            return Number.isInteger(n) && n >= 1 && n <= CHARGES ? { ...rev, liveIndex: n - 1 } : rev
        })

        startTurn(0)
    }

    // Clicking a player chooses the revolver beside them
    function chooseRevolver(r: number) {
        if (!selectable[r]) return
        fire(r)
    }

    // The next player still in the game, going round the table
    function nextAliveAfter(index: number): number {
        const n = state.players.length
        for (let step = 1; step <= n; step++) {
            const i = (index + step) % n
            if (state.alive[i]) return i
        }
        return index
    }

    function setRotation(r: number, wanted: number) {
        state.rotations = state.rotations.map((rot, i) => i === r ? shortestTurn(rot, wanted) : rot)
    }

    // The current player fires revolver `r` at themselves
    async function fire(r: number) {
        const mine = session
        const shooter = state.turnIndex
        const n = state.players.length
        state.phase = 'firing'
        state.statusText = '...'

        // The gun turns to point at the player, and a moment of suspense
        setRotation(r, aimRotation(r, shooter, n))
        playSoundEffect("gun_turn", 0.5, randomNumberRange(0.6, 0.7))
        await wait(AIM_MS + PRE_SHOT_MS)
        if (mine !== session) return

        const rev = state.revolvers[r]
        const isLive = rev.shotsFired === rev.liveIndex
        state.revolvers = state.revolvers.map((v, i) => i === r ? { ...v, shotsFired: v.shotsFired + 1 } : v)

        if (!isLive) {
            playSoundEffect("gun_click", 1, randomNumberRange(1, 1.2))
            await wait(BLANK_PAUSE_MS)
            if (mine !== session) return

            setRotation(r, restRotation(r, n))
            playSoundEffect("gun_turn", 0.3, randomNumberRange(0.9, 1))
            await wait(AIM_MS)
            if (mine !== session) return

            startTurn(nextAliveAfter(shooter))
            return
        }

        playSoundEffect("gun", 0.8, randomNumberRange(0.9, 1.1))
        playSoundEffect("damage_taken", 0.4, randomNumberRange(0.9, 1.1))
        if(hitChance(0.4)) playSoundEffect("headshot", 0.5, randomNumberRange(0.9, 1.1))

        // The screen goes black, and after a pause slowly fades back in
        await tween(blackoutEl, { opacity: 1, duration: BLACKOUT_IN_S, ease: 'none' })
        musicVolumeModifier.set(0)
        if (mine !== session) return
        playDeathAnimation(shooter)
        await wait(BLACKOUT_HOLD_MS)
        if (mine !== session) return

        // The player who was shot is out. They outlived everyone who was already out
        const outBefore = state.alive.filter(a => !a).length
        state.alive = state.alive.map((a, i) => i === shooter ? false : a)
        state.scores = state.scores.map((s, i) => i === shooter ? outBefore : s)
        state.statusText = 'did not make it.'

        await tween(blackoutEl, { opacity: 0, duration: FADE_BACK_MS / 1000, ease: 'power1.inOut' })
        if (mine !== session) return
        await wait(AFTER_DEATH_MS)
        if (mine !== session) return

        setRotation(r, restRotation(r, n))
        musicVolumeModifier.set(100)
        playSoundEffect("gun_turn", 0.3, randomNumberRange(0.9, 1))
        await wait(AIM_MS)
        if (mine !== session) return

        const stillIn = state.alive.flatMap((a, i) => a ? [i] : [])
        if (stillIn.length === 1) finishGame(stillIn[0])
        else startTurn(nextAliveAfter(shooter))
    }

    // Turned sideways with a red tint
    function playDeathAnimation(i: number) {
        const el = spriteEls[i]
        if (!el) return
        gsap.to(el, {
            filter: 'drop-shadow(2px 4px 6px rgba(0,0,0,0.3)) sepia(1) saturate(5) hue-rotate(-50deg) brightness(0.8)', // Red Tint
            rotation: -90,
            transformOrigin: 'center',
            duration: DEATH_ANIM_MS / 1000,
            ease: 'none',
        })
    }

    // One player is left, whatever charges the revolvers have left
    function finishGame(winnerIndex: number) {
        state.winnerIndex = winnerIndex
        state.scores = state.scores.map((s, i) => i === winnerIndex ? state.players.length - 1 + WINNER_BONUS : s)
        state.turnIndex = winnerIndex
        playSoundEffect("win", 0.6, 0.4)
        state.statusText = 'lived.'
        state.phase = 'finished'
        minigameCurrentTurnChar.set(undefined)
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (state.phase !== 'finished' || closing) return
        closing = true
        removeMusic("russian_roulette_theme")
        minigameRoundResult.set(
            state.players.map((char, i) => ({ char, score: state.scores[i], moneyChange: 0 }))
        )
        minigameCurrentTurnChar.set(undefined)
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div
    class="minigame"
    style="--player-size: {PLAYER_SIZE}vh; --revolver-length: {REVOLVER_LENGTH}vh; --aim-ms: {AIM_MS}ms; --table-size: {TABLE_SIZE}vh;"
>
    <MinigameBG />

    <div class="table"></div>

    <!-- Whose turn it is, and what's happening -->
    {#if currentPlayer}
        <div class="status">
            <div class="status-name" style="color: {currentPlayer.display.iconColour};">{currentPlayer.display.displayName}</div>
            <div class="status-text">{state.statusText}</div>
        </div>
    {/if}

    {#each state.players as player, i (i)}
        {@const n = state.players.length}
        {@const rev = state.revolvers[i]}
        {@const gunPos = posAt(i, n, R_REVOLVER)}
        {@const pipPos = posAt(i, n, R_PIPS)}
        {@const seatPos = posAt(i, n, R_PLAYER)}

        <!-- The revolver: it rests pointing at the middle of the table, and turns to point at whoever fires it -->
        <div
            class="revolver"
            class:empty={chargesLeft(rev) === 0}
            style="left: calc(50% + {gunPos.x}vh); top: calc(50% + {gunPos.y}vh); transform: translate(-50%, -50%) rotate({state.rotations[i] - REVOLVER_IMAGE_ANGLE}deg);"
        >
            <img src={REVOLVER_IMAGE} alt="" draggable="false" />
        </div>

        <!-- Charges. One pip per shot: white = still to fire, grey = fired, red = the live round, once it has been fired -->
        <div class="pips" style="left: calc(50% + {pipPos.x}vh); top: calc(50% + {pipPos.y}vh);">
            {#each Array(CHARGES) as _, k}
                <span class="pip" class:used={k < rev.shotsFired} class:live={k < rev.shotsFired && k === rev.liveIndex}></span>
            {/each}
        </div>

        <!-- The player. Clicking them fires the revolver beside them -->
        <button
            class="player"
            class:selectable={selectable[i]}
            class:turn={state.turnIndex === i && state.alive[i] && state.phase !== 'finished' && state.phase !== 'loadingBullets' || state.winnerIndex === i}
            style="left: calc(50% + {seatPos.x}vh); top: calc(50% + {seatPos.y}vh); --glow: {player.display.iconColour};"
            on:click={() => chooseRevolver(i)}
        >
            <!-- This inner element is the one turned sideways when the player is shot -->
            <div class="sprite" bind:this={spriteEls[i]}>
                <svg viewBox="0 0 90 90" overflow="visible">
                    <CharacterSprite charInfo={player.display} id={`russian_royale_rng_${i}`} />
                </svg>
            </div>
            <span class="hover-name" style="color: {player.display.iconColour};">{player.display.displayName}</span>
        </button>
    {/each}

    {#if state.phase === 'finished'}
        <button class="continue" on:click={end}>Continue</button>
    {/if}

    {#if state.phase === 'loadingBullets'}
        <DiscordPrompt
            chars={state.players.filter(p => p.player)}
            config={PROMPT_CONFIG}
            onClose={handleResponses}
        />
    {/if}

    <!-- Goes black when a live round is fired -->
    <div class="blackout" bind:this={blackoutEl}></div>
</div>

<style>
    .minigame {
        position: absolute;
        inset: 0;
        overflow: hidden;
        color: white;
    }

    /* -- The table -- */
    .table {
        position: absolute;
        left: 50%;
        top: 50%;
        width: var(--table-size);
        height: var(--table-size);
        transform: translate(-50%, -50%);
        border-radius: 50%;
        background: radial-gradient(circle at 32% 26%, #89623d 0%, #634022 28%, #392211 62%, #361f0e 100%);
        box-shadow:
            inset 0 0 0 1.1vh #27160a,
            inset 0 0 6vh rgba(0, 0, 0, 0.55),
            0 2vh 5vh rgba(0, 0, 0, 0.6);
    }

    .table::after {
        content: '';
        position: absolute;
        inset: 7% 20% 55% 12%;
        border-radius: 50%;
        background: radial-gradient(ellipse at center, rgba(73, 73, 73, 0.3), rgba(255, 255, 255, 0) 70%);
        transform: rotate(-26deg);
    }

    .status {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        text-align: center;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        text-shadow: 2px 2px 6px rgba(0, 0, 0, 0.8);
        pointer-events: none;
    }

    .status-name {
        font-size: 2.2rem;
        font-weight: bold;
    }

    .status-text {
        font-size: 1.6rem;
    }

    /* -- Revolvers -- */
    .revolver {
        position: absolute;
        z-index: 2;
        width: var(--revolver-length);
        transition: transform var(--aim-ms) ease-in-out, opacity 0.4s ease;
        pointer-events: none;
        filter: drop-shadow(0 0.4vh 0.5vh rgba(0, 0, 0, 0.6));
    }

    .revolver img {
        display: block;
        width: 100%;
        height: auto;
        user-select: none;
    }

    /* No charges left */
    .revolver.empty {
        opacity: 0.35;
    }

    .pips {
        position: absolute;
        z-index: 2;
        transform: translate(-50%, -50%);
        display: flex;
        gap: 0.25vh;
        pointer-events: none;
    }

    .pip {
        width: 0.95vh;
        height: 0.95vh;
        border-radius: 50%;
        background: #f2f2f2;
        box-shadow: 0 0 3px rgba(255, 255, 255, 0.6);
    }

    .pip.used {
        background: rgba(255, 255, 255, 0.18);
        box-shadow: none;
    }

    .pip.live {
        background: #e5383b;
        box-shadow: 0 0 5px #e5383b;
    }

    /* -- Players -- */
    .player {
        all: unset;
        position: absolute;
        z-index: 3;
        width: var(--player-size);
        transform: translate(-50%, -50%);
        cursor: default;
    }

    .sprite svg {
        display: block;
        width: 100%;
        aspect-ratio: 1;
        filter: drop-shadow(2px 4px 6px rgba(0, 0, 0, 0.3));
    }

    /* Whoever's turn it is, and the winner */
    .player.turn {
        filter: drop-shadow(0 0 0.6vh var(--glow)) drop-shadow(0 0 1.4vh var(--glow));
    }

    .player.selectable {
        cursor: pointer;
    }

    .player.selectable:hover,
    .player.selectable:focus-visible {
        filter: drop-shadow(0 0 0.8vh #ffffff) drop-shadow(0 0 2vh var(--glow)) brightness(1.4);
    }

    .hover-name {
        position: absolute;
        left: 50%;
        bottom: 100%;
        transform: translateX(-50%);
        padding: 0.1rem 0.5rem;
        background: rgba(0, 0, 0, 0.7);
        border-radius: 6px;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 0.9rem;
        font-weight: bold;
        white-space: nowrap;
        opacity: 0;
        transition: opacity 0.12s ease;
        pointer-events: none;
    }

    .player:hover .hover-name,
    .player:focus-visible .hover-name {
        opacity: 1;
    }

    /* -- Continue and the blackout -- */
    .continue {
        position: absolute;
        z-index: 6;
        left: 50%;
        bottom: 1.5rem;
        transform: translateX(-50%);
        padding: 0.6rem 2.4rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.5rem;
        border-radius: 0.6rem;
        border: none;
        cursor: pointer;
        background: white;
        color: black;
    }

    .blackout {
        position: absolute;
        inset: 0;
        z-index: 20;
        background: black;
        opacity: 0;
        pointer-events: none;
    }
</style>