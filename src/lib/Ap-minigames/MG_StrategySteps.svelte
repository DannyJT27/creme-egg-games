<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import { fade } from 'svelte/transition'
    import { gsap } from 'gsap'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import DiscordPrompt from '../minigame-components/DiscordPrompt.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, minigameCurrentRoundNum, practiceModeOn } from '../../store/store'
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import type { GameCharacter, DiscordPromptResponses } from '../../types/types';
    import { randomNumberRange } from '../../helpers/rng';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { DISCORD_SECTION_LINE_BREAK, sendUserMessage } from '../../helpers/discord/discord-utils';

    // -- Config --
    const BASE_MOVES = [1, 3, 5]
    const BASE_TRACK_LENGTH = 35
    const MOVES_PER_PROMPT = 3      // Each Discord prompt asks for this many moves
    const WINNER_BONUS = 10

    // Extra moves and a longer track for bigger games. The highest tier that the player count reaches (and every tier
    // below it) applies
    const TIERS = [
        { minPlayers: 5, extraMove: 7, trackLength: 40 },
        { minPlayers: 7, extraMove: 9, trackLength: 45 },
    ]

    const RULES_POPUP_MS = 50000    // The rules popup closes itself after this, or sooner if it's clicked
    const REVEAL_MS = 1000          // Everyone's number shown (neutral), before the colours
    const JUDGE_MS = 1000           // Red and green shown, before anyone moves
    const HOP_S = 0.20              // How long each one-metre hop takes, so a move of 5 takes 5 hops
    const HOP_HEIGHT_PCT = 35       // How high a hop goes, as a percentage of the icon's height
    const MOVE_PAUSE_MS = 300       // After the last hop lands, before the next move
    const GAP_MS = 500              // Between one move and the next

    // -- State --
    type Phase = 'rules' | 'starting' | 'prompting' | 'resolving' | 'finished'
    // neutral = just revealed, repeat = someone else said it too (red), unique = nobody else did (green), none = no answer
    type ChipState = 'neutral' | 'repeat' | 'unique' | 'none'

    type Racer = {
        char: GameCharacter
        pos: number                 // Metres travelled
        chip: number | null         // The number they said for the move being shown. Null while nothing is shown
        chipState: ChipState
        score: number               // Filled in when the game ends
        winner: boolean
    }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]    // The human players (bots are left out)
        racers: Racer[]
        moves: number[]             // The distances players can choose between
        trackLength: number
        promptNum: number           // How many times the players have been asked for moves (1-based once asking begins)
        step: number                // Which of the moves from the last prompt is being shown (0-based)
        showingMoves: boolean       // True while a move is being revealed and resolved
    }

    function createInitialState(): ThisGameState {
        const players = get(minigamePlayers).filter(c => c.player == true) // no bots
        const tiers = TIERS.filter(t => players.length >= t.minPlayers)
        return {
            phase: tiers.length > 0 ? 'rules' : 'starting',
            players,
            racers: players.map(char => ({ char, pos: 0, chip: null, chipState: 'neutral', score: 0, winner: false })),
            moves: [...BASE_MOVES, ...tiers.map(t => t.extraMove)],
            trackLength: tiers.length > 0 ? tiers[tiers.length - 1].trackLength : BASE_TRACK_LENGTH,
            promptNum: 1,
            step: 0,
            showingMoves: false
        }
    }

    let state: ThisGameState = createInitialState()
    let closing = false // Stops a double-click on Continue from calling end() twice
    let destroyed = false // Stops the move sequence once the minigame is gone
    let rulesTimer: ReturnType<typeof setTimeout> | undefined

    let introSent: Promise<unknown> = Promise.resolve() // Resolves once the intro DMs have been sent
    let startingPrompts = false // Stops closeRules running twice (timer + click)

    function sendIntroMessages(): Promise<unknown> {
        const uids = [...new Set(state.players.map(p => p.playerDiscordUID).filter(Boolean))] as string[]
        return Promise.all(uids.map(uid =>
            sendUserMessage(uid,
                DISCORD_SECTION_LINE_BREAK +
                `Playing __Strategy Steps: Round **${get(practiceModeOn) ? "0 (Practice)" : get(minigameCurrentRoundNum)}**__`
            ).catch(err => console.error(`[Strategy Steps] Failed to DM ${uid}:`, err))
        ))
    }

// The first prompt only appears once the intro message has gone out
async function beginPrompting() {
    await introSent
    if (destroyed) return
    state.phase = 'prompting'
}
    // Each runner and their icon, by charId. GSAP moves these directly
    let runnerEls: Record<number, HTMLElement> = {}
    let spriteEls: Record<number, SVGElement> = {}

    // Lines for the rules popup: only the changes that apply to this player count
    $: rulesLines = TIERS
        .filter(t => state.players.length >= t.minPlayers)
        .map(t => `With ${t.minPlayers} or more players, the ${t.extraMove} metre move is available and the track is ${t.trackLength} metres long.`)

    // What players are asked over Discord. Any message is accepted as long as it contains at least 3 valid digits
    $: promptConfig = buildPromptConfig(state.moves)
    function buildPromptConfig(moves: number[]) {
        const digits = moves.join('')
        const list = moves.join(', ')
        return {
            prompt: `Message your next ${MOVES_PER_PROMPT} moves to CremeEggBot. Valid digits: ${list}`,
            initialMessage: `**Send your NEXT ${MOVES_PER_PROMPT} MOVEMENTS.** Message me a ${MOVES_PER_PROMPT}-digit number made of valid digits (${list}).`,
            expectedMessageRegex: new RegExp(`^(?:[^${digits}]*[${digits}]){${MOVES_PER_PROMPT}}`),
            expectedMessageDesc: `**Send at least ${MOVES_PER_PROMPT} valid digits (${list}).**`,
        }
    }

    $: headline =
        state.phase === 'rules' ? 'Strategy Steps'
        : state.phase === 'prompting' ? "Waiting for everyone's next moves..."
        : state.phase === 'resolving' ? `Move ${state.step + 1} of ${MOVES_PER_PROMPT}`
        : winnerText
    $: subline = `Track: ${state.trackLength} metres · Moves: ${state.moves.join(', ')}`
    $: winnerText = (() => {
        const names = state.racers.filter(r => r.winner).map(r => r.char.display.displayName)
        return names.length === 0 ? 'Game over' : `${names.join(' and ')} ${names.length > 1 ? 'reach' : 'reaches'} the end!`
    })()

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        destroyed = true
        clearTimeout(rulesTimer)
        gsap.killTweensOf(Object.values(runnerEls))
        gsap.killTweensOf(Object.values(spriteEls))
    })

    // -- Init --
    function init() {
        clearTimeout(rulesTimer)
        state = createInitialState()
        closing = false
        destroyed = false
        startingPrompts = false
        addMusic("steps_theme", 20)

        if (state.players.length === 0) {
            end() // Nobody to play
            return
        }
        introSent = sendIntroMessages() // Starts straight away, so it sends while the rules popup is showing
        if (state.phase === 'rules') rulesTimer = setTimeout(closeRules, RULES_POPUP_MS)
        else beginPrompting()
    }

    function closeRules() {
        clearTimeout(rulesTimer)
        rulesTimer = undefined
        if (state.phase !== 'rules' || startingPrompts) return
        startingPrompts = true
        beginPrompting()
    }

    // Returns false if the minigame was closed while waiting, so callers can stop: `if (!(await wait(ms))) return`
    async function wait(ms: number): Promise<boolean> {
        await new Promise(resolve => setTimeout(resolve, ms))
        return !destroyed
    }

    // ---- Game loop ------------------------------------------------------
    // Called by the Discord prompt once everyone has answered (or it was skipped). A player who gave fewer than 3
    // valid digits (or nothing) just doesn't move for the missing ones
    function handleResponses(responses: DiscordPromptResponses) {
        if (state.phase !== 'prompting') return

        const validDigit = new RegExp(`[${state.moves.join('')}]`, 'g')
        const choices: (number | null)[][] = state.racers.map(r => {
            const found = String(responses[r.char.charId] ?? '').match(validDigit) ?? [] // Only the first 3 are used
            return Array.from({ length: MOVES_PER_PROMPT }, (_, i) => i < found.length ? Number(found[i]) : null)
        })

        state.phase = 'resolving'
        runMoves(choices)
    }

    function setRacers(update: (r: Racer, i: number) => Partial<Racer>) {
        state.racers = state.racers.map((r, i) => ({ ...r, ...update(r, i) }))
    }

    // Shows each of the three moves in turn: what everyone said, then repeats in red and unique numbers in green, then
    // the unique numbers move. The game ends the moment anyone reaches the end of the track
    async function runMoves(choices: (number | null)[][]) {
        for (let step = 0; step < MOVES_PER_PROMPT; step++) {
            state.step = step
            const said = choices.map(c => c[step])

            // 1. Everyone's number appears
            setRacers((_, i) => ({ chip: said[i], chipState: said[i] === null ? 'none' : 'neutral' }))
            playSoundEffect("card_flip", 0.4, randomNumberRange(1.3, 1.6))
            if (!(await wait(REVEAL_MS))) return

            // 2. Repeated numbers go red, numbers nobody else said go green
            const counts = new Map<number, number>()
            said.forEach(n => { if (n !== null) counts.set(n, (counts.get(n) ?? 0) + 1) })
            const moves = said.map(n => n !== null && counts.get(n) === 1)
            setRacers((_, i) => ({ chipState: said[i] === null ? 'none' : moves[i] ? 'unique' : 'repeat' }))
            if (moves.some(m => !m)) playSoundEffect("retrigger", 0.8, 1.3)
            if (!(await wait(JUDGE_MS))) return

            // 3. The unique numbers move
            // They all hop at the same time, so a move takes as long as the biggest number that is moving
            const biggest = Math.max(...said.map((n, i) => moves[i] ? (n as number) : 0))
            const soundMover = said.findIndex((n, i) => moves[i] && n === biggest)
            await Promise.all(
                moves.map((moving, i) => moving ? hopForward(i, said[i] as number, i === soundMover) : Promise.resolve())
            )
            if (!(await wait(MOVE_PAUSE_MS))) return

            if (state.racers.some(r => r.pos >= state.trackLength)) {
                finishGame()
                return
            }

            setRacers(() => ({ chip: null, chipState: 'neutral' }))
            if (!(await wait(GAP_MS))) return
        }

        // All three moves are done and nobody has finished: ask for the next three
        state.promptNum += 1
        state.phase = 'prompting' // A fresh prompt is mounted
    }

    // Moves a runner forward one metre at a time. Each metre is a hop: a quick bounce while sliding along. `pos` goes up as
    // each hop lands. Only one runner per move plays the sound, so a crowd of hops isn't deafening
    async function hopForward(index: number, metres: number, makeSound: boolean) {
        const id = state.racers[index].char.charId
        for (let k = 0; k < metres; k++) {
            if (destroyed) return
            const fraction = Math.min(1, (state.racers[index].pos + 1) / state.trackLength)
            if (makeSound) playSoundEffect("walk", 1.2, 0.8 + 0.05 * k)
            await new Promise<void>(resolve => {
                gsap.timeline({ onComplete: () => resolve() })
                    // Along the track (a CSS variable, which .runner uses for its position)
                    .to(runnerEls[id], { '--frac': fraction, duration: HOP_S, ease: 'none' }, 0)
                    // Up and down
                    .to(spriteEls[id], { yPercent: -HOP_HEIGHT_PCT, duration: HOP_S / 2, ease: 'power1.out' }, 0)
                    .to(spriteEls[id], { yPercent: 0, duration: HOP_S / 2, ease: 'power1.in' }, HOP_S / 2)
            })
            setRacers((r, i) => i === index ? { pos: r.pos + 1 } : {})
        }
    }

    // Scores are each player's position (capped at the length of the track), and the winner gets a bonus. If two players
    // cross in the same move, whoever got furthest wins, and a tie shares the win
    function finishGame() {
        const furthest = Math.max(...state.racers.map(r => r.pos))
        setRacers(r => {
            const winner = r.pos === furthest
            return {
                winner,
                chip: null,
                score: Math.min(r.pos, state.trackLength) + (winner ? WINNER_BONUS : 0)
            }
        })
        playSoundEffect("win", 0.5)
        state.phase = 'finished'
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (closing) return
        if (state.players.length > 0 && state.phase !== 'finished') return
        removeMusic("steps_theme")
        closing = true
        minigameRoundResult.set(
            state.racers.map(r => ({ char: r.char, score: r.score, moneyChange: 0 }))
        )
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />

    <div class="hud">
        <div class="headline">{headline}</div>
        <div class="subline">{subline}</div>
        {#if state.phase === 'finished'}
            <button on:click={end}>Continue</button>
        {/if}
    </div>

    <!-- The track: a lane for each player, starting on the left. The finish line is on the right -->
    <div class="track" style="--n: {state.racers.length};">
        <div class="finish"></div>
        {#each state.racers as racer (racer.char.charId)}
            <div class="lane">
                <!-- --frac (0 to 1, how far along the track) is animated by GSAP, so it's deliberately not bound to state -->
                <div class="runner" class:winner={racer.winner} style="--frac: 0;" bind:this={runnerEls[racer.char.charId]}>
                    <svg class="runner-sprite" bind:this={spriteEls[racer.char.charId]} viewBox="0 0 90 90" overflow="visible">
                        <CharacterSprite charInfo={racer.char.display} id={`strategy_steps_${racer.char.charId}`} />
                    </svg>
                    <span class="chip {racer.chipState}" class:hidden={racer.chip === null && racer.chipState !== 'none'}>
                        {racer.chip ?? '–'}
                    </span>
                    <span class="label">
                        <span class="name" style="color: {racer.char.display.iconColour};">{racer.char.display.displayName}</span>
                        <span class="metres">
                            {#if state.phase === 'finished'}
                                {racer.score} pts{racer.winner ? ` (+${WINNER_BONUS})` : ''}
                            {:else}
                                {racer.pos}m
                            {/if}
                        </span>
                    </span>
                </div>
            </div>
        {/each}
    </div>

    <!-- Asks every player for their next moves over Discord, and calls handleResponses with what they said -->
    {#if state.phase === 'prompting'}
        <DiscordPrompt
            chars={state.players}
            config={promptConfig}
            onClose={handleResponses}
        />
    {/if}

    <!-- Only for bigger games: explains the changes to the rules -->
    {#if state.phase === 'rules'}
        <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
        <div class="rules-backdrop" transition:fade={{ duration: 250 }} on:click={closeRules}>
            <div class="rules-panel">
                <div class="rules-title">
                    {rulesLines[rulesLines.length - 1]}
                </div>
                <button on:click|stopPropagation={closeRules}>Got it</button>
            </div>
        </div>
    {/if}
</div>

<style>
    .minigame {
        position: absolute;
        inset: 0;
        overflow: hidden;
        color: white;
    }

    .hud {
        position: absolute;
        z-index: 2;
        top: 2%;
        left: 0;
        right: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.3rem;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .headline {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 2rem;
        font-weight: bold;
    }

    .subline {
        font-size: 1rem;
        opacity: 0.8;
    }

    button {
        padding: 0.5rem 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    .track {
        --sprite: clamp(28px, min(5.5rem, calc(60vh / var(--n))), 5.5rem);
        --chip: calc(var(--sprite) * 0.62);
        --label-w: calc(var(--chip) + 9rem);
        /* How far a runner's left edge can travel. The sprite and the chip and label sit beyond the finish line */
        --travel: calc(100% - var(--sprite) - var(--label-w));
        position: absolute;
        z-index: 1;
        left: 3vw;
        right: 3vw;
        top: 20%;
        bottom: 4%;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 0.3rem;
    }

    .finish {
        position: absolute;
        top: 0;
        bottom: 0;
        left: calc(var(--travel) + var(--sprite));
        width: 14px;
        background: repeating-conic-gradient(#fff 0% 25%, #222 0% 50%) 0 0 / 14px 14px;
        opacity: 0.85;
    }

    .lane {
        position: relative;
        height: var(--sprite);
        border-bottom: 2px dashed rgba(255, 255, 255, 0.18);
    }

    .runner {
        position: absolute;
        top: 0;
        display: flex;
        align-items: center;
        gap: 0.4rem;
        left: calc(var(--travel) * var(--frac));
    }

    .runner-sprite {
        display: block;
        width: var(--sprite);
        aspect-ratio: 1;
        flex-shrink: 0;
        filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
    }

    .runner.winner .runner-sprite {
        filter: drop-shadow(0 0 8px #ffd35c) drop-shadow(0 0 18px #ffd35c);
    }

    .chip {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: var(--chip);
        height: var(--chip);
        box-sizing: border-box;
        font-size: calc(var(--chip) * 0.65);
        font-weight: bold;
        border-radius: 50%;
        border: 3px solid white;
        background: rgba(0, 0, 0, 0.5);
        transition: background 0.3s ease, border-color 0.3s ease;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    }

    .chip.hidden {
        visibility: hidden;
    }

    .chip.repeat {
        background: #c93030;
        border-color: #ff7a7a;
    }

    .chip.unique {
        background: #2f9a4a;
        border-color: #8af0a2;
    }

    .chip.none {
        opacity: 0.5;
    }

    .label {
        display: flex;
        flex-direction: column;
        justify-content: center;
        width: 8rem;
        line-height: 1.15;
        white-space: nowrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: bold;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .metres {
        font-size: 0.85rem;
        opacity: 0.85;
    }

    .rules-backdrop {
        position: absolute;
        inset: 0;
        z-index: 10;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.6);
    }

    .rules-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.6rem;
        width: min(90vw, 560px);
        box-sizing: border-box;
        padding: 1.4rem 1.8rem;
        text-align: center;
        background: linear-gradient(160deg, rgba(30, 30, 40, 0.97), rgba(10, 10, 18, 0.97));
        border: 4px solid #dddddd;
        border-radius: 14px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
    }

    .rules-title {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.8rem;
        font-weight: bold;
    }
</style>