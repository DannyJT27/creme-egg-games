<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import { fly, fade } from 'svelte/transition'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import MinigameDialogue from '../minigame-components/MinigameDialogue.svelte';
    import DiscordPrompt from '../minigame-components/DiscordPrompt.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, practiceModeOn, minigameCurrentRoundNum } from '../../store/store'
    import { randomNumberRange, randomWholeNumberRange } from '../../helpers/rng';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import type { GameCharacter, DiscordPromptResponses, Position } from '../../types/types';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { DISCORD_SECTION_LINE_BREAK } from '../../helpers/discord/discord-utils';

    // -- Config --
    const GRID_SIZE = 100               // X and Y both run from 1 to GRID_SIZE
    const Y_INCREASES_UPWARD = true     // true: Y = 1 is the bottom row (like a graph). false: Y = 1 is the top row
    const POINTS_PER_TURN_SURVIVED = 2
    const POINTS_FOR_LAST_ONE = 3

    const SCAN_STEP_MS = 600            // Between each position being revealed by the sonar
    const PAUSE_AFTER_SCAN_MS = 1800    // After everyone is on the grid, before the helldiver picks targets
    const TARGET_HOLD_MS = 2400         // Reticles shown (and the helldiver talking) before the strike
    const STRIKE_MS = 1500              // The strike itself, before the targets are removed
    const BETWEEN_TURNS_MS = 900

    // Any two numbers from 1 to 100, X first. Brackets and the separator (comma, space or slash) are flexible
    const COORD_REGEX = /^\(?\s*(100|[1-9]\d?)\s*[,\s/]\s*(100|[1-9]\d?)\s*\)?$/

    // -- Dialogue --
    // All of the helldiver's lines, so they're easy to find and change
    const LINES = {
        intro: [
            `Reporting in. Intel states that this area is being used as a hideout for suspicious personnel.`,
            `For the sake of Super Earth, I intend to take them down to ensure they cannot threaten our ambitions any longer.`,
        ],
        turnStart: (turn: number) => `Commencing scan #${turn}. Let's see where they're hiding...`,
        scanning: `Coordinates received.`,
        scanDone: `Now then, where to strike?`,
        pair: (a: string, b: string, dist: number) =>
            `Listen up, Eagle. ${a} and ${b} are the closest, only ${dist} units apart. Give them hell.`,
        tie: (names: string, dist: number) =>
            `That's a big cluster... ${names} - all ${dist} units apart. Looks like it's time to up the firepower!`,
        struck: (names: string, eliminated: number, remaining: number) =>
            `${names} ${eliminated === 1 ? 'has' : 'have'} been destroyed. ${remaining} target${remaining === 1 ? '' : 's'} remain${remaining === 1 ? 's' : ''}.`,
        titan: [
            `Hm?`,
            `The scans picked up a new target?`,
            `... Bile Titan. One of them must've triggered a breach.`,
            `I guess I wouldn't mind elimating one of those in the process.`,
        ],
        outOfWeapons: `Huh? A resupply right now!? But there's still things to kill!`,
        winner: (name: string) => `Keep an eye on ${name} then... we'll just have to get 'em next time.`,
        titanWins: `Well, I guess it's just a titan. Another squadron will have them neutralized any moment now.`,
        nobody: `3 birds with one bomb... I love this job.`,
        soloStart: `Only one target? Is our intel wrong? Let's retreat for now, something's up here.`,
    }

    // -- State --
    type Phase = 'running' | 'prompting' | 'finished'
    type Sprite = GameCharacter['display'] | (typeof ALL_DIALOGUE_CHARS)[keyof typeof ALL_DIALOGUE_CHARS]

    // Everything that can be on the grid: the players (and bots), and later the Bile Titan
    type Participant = {
        id: string
        name: string
        colour: string
        sprite: Sprite
        char: GameCharacter | null // Null for the Bile Titan
    }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]               // Everyone playing, bots included
        participants: Participant[]            // Players and the Bile Titan, whether or not they're still alive
        alive: Participant[]                   // Remaining targets
        turn: number
        positions: Record<string, Position>       // Where everyone picked this turn, by id
        revealed: string[]                     // Ids of the positions the sonar has revealed so far this turn
        targetIds: string[]                    // Who is being targeted this turn
        pairs: [string, string][]              // The closest pair(s), drawn as lines
        striking: boolean
        strikeCount: number                    // Bumped for each strike, to replay the flash
        titanJoined: boolean
        points: Record<string, number>         // Score of each real player, by id
        message: string                        // Current line in the dialogue box
    }

    function playerParticipant(char: GameCharacter): Participant {
        return { id: String(char.charId), name: char.display.displayName, colour: char.display.iconColour, sprite: char.display, char }
    }

    function createInitialState(): ThisGameState {
        const players = [...get(minigamePlayers)]
        const participants = players.map(playerParticipant)
        const titan: Participant = {
            id: 'bile_titan',
            name: 'Bile Titan',
            colour: ALL_DIALOGUE_CHARS["bile_titan"].iconColour,
            sprite: ALL_DIALOGUE_CHARS["bile_titan"],
            char: null
        }
        return {
            phase: 'running',
            players,
            participants: [...participants, titan],
            alive: participants,
            turn: 0,
            positions: {},
            revealed: [],
            targetIds: [],
            pairs: [],
            striking: false,
            strikeCount: 0,
            titanJoined: false,
            points: Object.fromEntries(participants.map(p => [p.id, 0])),
            message: ''
        }
    }

    let state: ThisGameState = createInitialState()
    let closing = false // Stops end() being called twice
    let destroyed = false // Stops the game sequence once the minigame is gone
    let resolvePrompt: ((responses: DiscordPromptResponses) => void) | undefined

    $: byId = Object.fromEntries(state.participants.map(p => [p.id, p])) as Record<string, Participant>
    // Bots can't answer a Discord prompt, so only the humans still alive are asked
    $: promptChars = state.alive.filter(p => p.char?.player == true).map(p => p.char as GameCharacter)
    $: promptConfig = buildPromptConfig(state.turn, state.alive.length, state.titanJoined)

    function buildPromptConfig(turn: number, aliveCount: number, titanJoined: boolean) {
        return {
            prompt: `Message CremeEggBot your coordinates: X, Y (both 1-${GRID_SIZE})`,
            initialMessage: 
                (turn === 1 ? DISCORD_SECTION_LINE_BREAK + `Playing __Incoordination: Round **${get(practiceModeOn) ? "0 (Practice)" : get(minigameCurrentRoundNum)}**__\n\n` : '') + 
                `**Scan ${turn}:** ${aliveCount} targets remain. *Send the coordinates of where you will stand.*`,
            expectedMessageRegex: COORD_REGEX,
            expectedMessageDesc: `**Send two numbers from 1 to ${GRID_SIZE}: X, then Y** (for example \`42, 17\`).`,
        }
    }

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        destroyed = true
    })

    // -- Init --
    function init() {
        state = createInitialState()
        closing = false
        destroyed = false
        addMusic("coordinates_theme", 20)

        if (state.players.length === 0) {
            end() // Nobody to play
            return
        }
        run().catch(err => {
            if (!(err instanceof Cancelled)) console.error('[Coordinates] Game sequence failed:', err)
        })
    }

    // ---- Helpers --------------------------------------------------------
    // Thrown by wait() when the minigame has been closed, which unwinds the whole sequence in one go
    class Cancelled extends Error {}

    async function wait(ms: number): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, ms))
        if (destroyed) throw new Cancelled()
    }

    // Shows a line, then waits long enough to read it
    function readMs(text: string): number {
        return Math.min(5000, Math.max(2200, text.length * 40 + 700))
    }
    async function say(text: string, ms: number = readMs(text)) {
        state.message = text
        await wait(ms)
    }

    function shuffle<T>(list: T[]): T[] {
        const result = [...list]
        for (let i = result.length - 1; i > 0; i--) {
            const j = randomWholeNumberRange(0, i)
            ;[result[i], result[j]] = [result[j], result[i]]
        }
        return result
    }

    function getParticipant(id: string): Participant {
        return state.participants.find(p => p.id === id) as Participant
    }

    function randomPoint(): Position {
        return { x: randomWholeNumberRange(1, GRID_SIZE), y: randomWholeNumberRange(1, GRID_SIZE) }
    }

    function parseCoords(raw: string | undefined): Position | null {
        const match = String(raw ?? '').trim().match(COORD_REGEX)
        return match ? { x: Number(match[1]), y: Number(match[2]) } : null
    }

    // "A", "A and B", "A, B and C"
    function joinNames(names: string[]): string {
        if (names.length <= 1) return names[0] ?? ''
        return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    }

    // ---- Game loop ------------------------------------------------------
    async function run() {
        if (state.alive.length === 1) {
            await say(LINES.soloStart)
        } else {
            for (const line of LINES.intro) await say(line)
        }

        // Normal turns until two or fewer are left
        while (state.alive.length > 2) await playTurn()

        // Two left: a Bile Titan joins to make sure there's at most one winner (and fewer ties)
        if (state.alive.length === 2) {
            await titanJoins()
            await playTurn()
        }

        await finale()
    }

    async function titanJoins() {
        for (let i = 0; i < LINES.titan.length; i++) {
            await say(LINES.titan[i])
            if (i === 1) {
                // It appears in the remaining targets list as the second line is said
                state.titanJoined = true
                state.alive = [...state.alive, getParticipant('bile_titan')]
            }
        }
    }

    // Asks the humans still alive for their coordinates, and waits for the Discord prompt to finish
    function askHumans(): Promise<DiscordPromptResponses> {
        return new Promise(resolve => {
            resolvePrompt = resolve
            state.phase = 'prompting'
        })
    }

    // Called by the Discord prompt once everyone has answered (or it was skipped)
    function handleResponses(responses: DiscordPromptResponses) {
        if (state.phase !== 'prompting') return
        state.phase = 'running'
        resolvePrompt?.(responses)
        resolvePrompt = undefined
    }

    async function playTurn() {
        state.turn += 1
        state.positions = {}
        state.revealed = []
        state.targetIds = []
        state.pairs = []
        state.striking = false

        // 1. Everyone picks. Bots, and humans who didn't give a valid answer, get random coordinates
        await say(LINES.turnStart(state.turn), 1800)
        const responses = promptChars.length > 0 ? await askHumans() : {}
        if (destroyed) throw new Cancelled()

        const positions: Record<string, Position> = {}
        for (const p of state.alive) {
            const given = p.char ? parseCoords(responses[p.char.charId]) : null
            positions[p.id] = given ?? randomPoint()
        }
        state.positions = positions

        // 2. A sonar scan reveals everyone's position, one by one
        state.message = LINES.scanning
        await wait(900)
        const order = shuffle(state.alive)
        for (let i = 0; i < order.length; i++) {
            state.revealed = [...state.revealed, order[i].id]
            playSoundEffect("sonar_ping", 0.5, 0.9 + 0.04 * i)
            await wait(SCAN_STEP_MS)
        }
        state.message = LINES.scanDone
        await wait(PAUSE_AFTER_SCAN_MS)

        // 3. The helldiver picks the closest two. Everyone in a tie is targeted
        const { distance, pairs } = findClosest(state.alive, positions)
        const targetIds = [...new Set(pairs.flat())]
        const targets = targetIds.map(getParticipant)
        state.pairs = pairs
        state.targetIds = targetIds
        playSoundEffect("scope", 1, 0.7)

        const shownDistance = Number(distance.toFixed(1))
        const targetLine = pairs.length === 1
            ? LINES.pair(targets[0].name, targets[1].name, shownDistance)
            : LINES.tie(joinNames(targets.map(t => t.name)), shownDistance)
        await say(targetLine, Math.max(TARGET_HOLD_MS, readMs(targetLine)))

        // 4. The strike
        state.striking = true
        state.strikeCount += 1
        playSoundEffect("muffled_boom", 1.2, randomNumberRange(0.6, 0.8))
        await wait(STRIKE_MS)

        // 5. Targets are removed. Everyone left earns points for surviving the turn
        state.alive = state.alive.filter(p => !targetIds.includes(p.id))
        for (const p of state.alive) {
            if (p.char) state.points[p.id] += POINTS_PER_TURN_SURVIVED
        }
        state.points = state.points
        state.positions = {}
        state.revealed = []
        state.targetIds = []
        state.pairs = []
        state.striking = false

        await say(LINES.struck(joinNames(targets.map(t => t.name)), targets.length, state.alive.length))
        await wait(BETWEEN_TURNS_MS)
    }

    // The closest pair(s) by straight-line distance. Compared as squared whole numbers, so ties are exact
    function findClosest(list: Participant[], positions: Record<string, Position>) {
        let best = Infinity
        let pairs: [string, string][] = []
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = positions[list[i].id]
                const b = positions[list[j].id]
                const d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2
                if (d2 < best) {
                    best = d2
                    pairs = [[list[i].id, list[j].id]]
                } else if (d2 === best) {
                    pairs.push([list[i].id, list[j].id])
                }
            }
        }
        return { distance: Math.sqrt(best), pairs }
    }

    async function finale() {
        await say(LINES.outOfWeapons)

        const winner = state.alive.find(p => p.char)
        if (winner) {
            state.points[winner.id] += POINTS_FOR_LAST_ONE
            state.points = state.points
            state.message = LINES.winner(winner.name)
            playSoundEffect('win', 0.5)
        } else {
            state.message = state.alive.length > 0 ? LINES.titanWins : LINES.nobody
        }
        state.phase = 'finished'
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (closing) return
        if (state.players.length > 0 && state.phase !== 'finished') return
        closing = true
        removeMusic("coordinates_theme")
        minigameRoundResult.set(
            state.players.map(char => ({ char, score: state.points[String(char.charId)] ?? 0, moneyChange: 0 }))
        )
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }

    // ---- Grid helpers (used by the markup) -----------------------------
    // The centre of a cell, in the grid's 0-100 drawing space
    const cellX = (x: number) => x - 0.5
    const cellY = (y: number) => Y_INCREASES_UPWARD ? GRID_SIZE - (y - 0.5) : y - 0.5

    const TICKS = [1, ...Array.from({ length: GRID_SIZE / 10 }, (_, i) => (i + 1) * 10)]
    const LINES_AT = Array.from({ length: GRID_SIZE / 10 - 1 }, (_, i) => (i + 1) * 10)
</script>

<div class="minigame">
    <MinigameBG />

    {#if state.turn > 0}
        <div class="turn">Turn {state.turn}</div>
    {/if}

    <!-- The grid, taking roughly 60% of the screen's height -->
    <div class="grid-wrap">
        <svg class="grid" viewBox="-7 -2 109 109">
            <rect class="board" x="0" y="0" width={GRID_SIZE} height={GRID_SIZE} />

            {#each LINES_AT as n}
                <line class="gridline" x1={n} y1="0" x2={n} y2={GRID_SIZE} />
                <line class="gridline" x1="0" y1={n} x2={GRID_SIZE} y2={n} />
            {/each}

            {#each TICKS as t}
                <text class="tick" x={cellX(t)} y={GRID_SIZE + 3.6} text-anchor="middle">{t}</text>
                <text class="tick" x="-1.2" y={cellY(t) + 1} text-anchor="end">{t}</text>
            {/each}

            <!-- Lines between the closest pair(s) -->
            {#each state.pairs as [a, b]}
                <line
                    class="pair-line"
                    x1={cellX(state.positions[a].x)} y1={cellY(state.positions[a].y)}
                    x2={cellX(state.positions[b].x)} y2={cellY(state.positions[b].y)}
                />
            {/each}

            <!-- Positions revealed so far. Each one pings like a sonar as it appears -->
            {#each state.revealed as id (id)}
                {@const p = byId[id]}
                {@const pos = state.positions[id]}
                {@const targeted = state.targetIds.includes(id)}
                {@const size = id === 'bile_titan' ? 11 : 7}
                <g transform="translate({cellX(pos.x)} {cellY(pos.y)})" out:fade={{ duration: 300 }}>
                    <circle class="ping" r="1" style="stroke: {p.colour};" />
                    <circle class="ping late" r="1" style="stroke: {p.colour};" />

                    <g class="body" class:struck={targeted && state.striking}>
                        <svg x={-size / 2} y={-size / 2} width={size} height={size} viewBox="0 0 90 90" overflow="visible">
                            <CharacterSprite charInfo={p.sprite} id={`coords_marker_${id}`} />
                        </svg>
                        <circle class="dot" r="0.7" />
                        <text class="marker-name" y={size / 2 + 2.4} text-anchor="middle" style="fill: {p.colour};">{p.name}</text>
                        <text class="marker-coords" y={size / 2 + 4.9} text-anchor="middle">({pos.x}, {pos.y})</text>
                    </g>

                    {#if targeted}
                        <g class="reticle" class:gone={state.striking}>
                            <circle r={size * 0.8} />
                            <line x1={-size} y1="0" x2={-size * 0.45} y2="0" />
                            <line x1={size * 0.45} y1="0" x2={size} y2="0" />
                            <line x1="0" y1={-size} x2="0" y2={-size * 0.45} />
                            <line x1="0" y1={size * 0.45} x2="0" y2={size} />
                        </g>
                    {/if}
                    {#if targeted && state.striking}
                        <circle class="blast" r="1" />
                    {/if}
                </g>
            {/each}
        </svg>
    </div>

    <!-- Everyone still on the field -->
    <div class="remaining" style="--n: {state.participants.length};">
        <div class="remaining-title">REMAINING TARGETS:</div>
        <div class="remaining-list">
            {#each state.alive as p (p.id)}
                <div class="remaining-item" class:targeted={state.targetIds.includes(p.id)} out:fly={{ x: 80, duration: 450 }}>
                    <svg class="remaining-sprite" viewBox="0 0 90 90" overflow="visible">
                        <CharacterSprite charInfo={p.sprite} id={`coords_panel_${p.id}`} />
                    </svg>
                    <span class="remaining-name" style="color: {p.colour};">{p.name}</span>
                </div>
            {/each}
        </div>
    </div>

    <!-- The helldiver and the dialogue, along the bottom -->
    <div class="bottom">
        <div class="sprite">
            <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
            <svg viewBox="0 0 90 90" overflow="visible">
                <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["helldiver"]} id="coordinates_helldiver_sprite" />
            </svg>
        </div>
        <div class="talk">
            <div class="dialogue-wrap">
                <MinigameDialogue text={state.message} />
            </div>
            {#if state.phase === 'finished'}
                <button on:click={end}>Continue</button>
            {/if}
        </div>
    </div>

    <!-- Orbital strike flash -->
    {#key state.strikeCount}
        {#if state.strikeCount > 0}
            <div class="flash"></div>
        {/if}
    {/key}

    <!-- Asks every human still alive for their coordinates over Discord, and calls handleResponses with what they said -->
    {#if state.phase === 'prompting'}
        <DiscordPrompt
            chars={promptChars}
            config={promptConfig}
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
    }

    .turn {
        position: absolute;
        z-index: 2;
        top: 3%;
        left: 2vw;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.6rem;
        font-weight: bold;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    /* -- Grid -- */
    .grid-wrap {
        position: absolute;
        z-index: 1;
        left: 50%;
        top: 3%;
        transform: translateX(-50%);
        height: 60vh;
        aspect-ratio: 1;
    }

    .grid {
        display: block;
        width: 100%;
        height: 100%;
        overflow: visible;
    }

    .board {
        fill: rgba(4, 24, 14, 0.72);
        stroke: rgba(130, 255, 170, 0.6);
        stroke-width: 0.4;
    }

    .gridline {
        stroke: rgba(130, 255, 170, 0.2);
        stroke-width: 0.2;
    }

    .tick {
        font-size: 2.6px;
        fill: rgba(190, 255, 210, 0.85);
    }

    .pair-line {
        stroke: #ff3b3b;
        stroke-width: 0.5;
        stroke-dasharray: 1.6 1;
        animation: dash 0.6s linear infinite;
    }

    @keyframes dash {
        to { stroke-dashoffset: -2.6; }
    }

    /* -- Markers -- */
    .ping {
        fill: none;
        stroke-width: 2px;
        vector-effect: non-scaling-stroke; /* Keeps the ring's line thin as it grows */
        transform-box: fill-box;
        transform-origin: center;
        opacity: 0;
        animation: ping 1.2s ease-out forwards;
    }

    .ping.late {
        animation-delay: 0.3s;
    }

    @keyframes ping {
        0% { transform: scale(1); opacity: 0.95; }
        100% { transform: scale(22); opacity: 0; }
    }

    .body {
        transform-box: fill-box;
        transform-origin: center;
        animation: pop 0.45s ease-out;
    }

    @keyframes pop {
        from { transform: scale(0.2); opacity: 0; }
        to { transform: scale(1); opacity: 1; }
    }

    .body.struck {
        animation: struck 1.3s ease-in forwards;
    }

    @keyframes struck {
        0% { transform: scale(1); opacity: 1; filter: none; }
        25% { transform: scale(1.3); opacity: 1; filter: drop-shadow(0 0 2px #ff2020) brightness(2); }
        100% { transform: scale(0.2); opacity: 0; filter: drop-shadow(0 0 2px #ff2020); }
    }

    .dot {
        fill: white;
        stroke: black;
        stroke-width: 0.25;
    }

    .marker-name {
        font-size: 2.3px;
        font-weight: bold;
        paint-order: stroke;
        stroke: black;
        stroke-width: 0.5px;
    }

    .marker-coords {
        font-size: 2px;
        fill: white;
        paint-order: stroke;
        stroke: black;
        stroke-width: 0.45px;
    }

    .reticle {
        fill: none;
        stroke: #ff2b2b;
        stroke-width: 0.45;
        transform-box: fill-box;
        transform-origin: center;
        animation: reticle 0.9s ease-in-out infinite;
    }

    .reticle.gone {
        opacity: 0;
    }

    @keyframes reticle {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.18); }
    }

    .blast {
        fill: rgba(255, 90, 40, 0.55);
        stroke: #ffd35c;
        stroke-width: 2px;
        vector-effect: non-scaling-stroke;
        transform-box: fill-box;
        transform-origin: center;
        animation: blast 1.1s ease-out forwards;
    }

    @keyframes blast {
        0% { transform: scale(1); opacity: 1; }
        100% { transform: scale(14); opacity: 0; }
    }

    .flash {
        position: absolute;
        inset: 0;
        z-index: 5;
        pointer-events: none;
        background: radial-gradient(circle at 50% 35%, rgba(255, 255, 255, 0.85), rgba(255, 60, 20, 0.55) 60%, rgba(255, 0, 0, 0.3));
        animation: flash 0.9s ease-out forwards;
    }

    @keyframes flash {
        0% { opacity: 0; }
        12% { opacity: 1; }
        100% { opacity: 0; }
    }

    /* -- Remaining targets -- */
    .remaining {
        --sprite: clamp(24px, calc((60vh - 4rem) / var(--n)), 3.4rem);
        position: absolute;
        z-index: 2;
        top: 3%;
        right: 2vw;
        width: min(17vw, 12rem);
        max-height: 60vh;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .remaining-title {
        font-weight: 900;
        font-size: 1.15rem;
        line-height: 1.1;
        letter-spacing: 0.05em;
        color: #ff1a1a;
        text-shadow: 0 0 6px rgba(255, 0, 0, 0.9), 0 0 16px rgba(255, 0, 0, 0.6), 1px 1px 3px black;
    }

    .remaining-list {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }

    .remaining-item {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.15rem 0.4rem;
        background: rgba(0, 0, 0, 0.5);
        border: 2px solid rgba(255, 255, 255, 0.25);
        border-radius: 0.5rem;
        transition: border-color 0.3s ease, background 0.3s ease;
    }

    .remaining-item.targeted {
        border-color: #ff2b2b;
        background: rgba(120, 0, 0, 0.55);
    }

    .remaining-sprite {
        display: block;
        flex-shrink: 0;
        width: var(--sprite);
        aspect-ratio: 1;
    }

    .remaining-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: bold;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    }

    /* -- Helldiver and dialogue -- */
    .bottom {
        position: absolute;
        z-index: 2;
        left: 50%;
        bottom: 15%;
        transform: translateX(-50%);
        width: min(94vw, 900px);
        display: flex;
        align-items: flex-end;
        gap: 1rem;
    }

    .sprite {
        flex: none;
        width: clamp(80px, 22vh, 190px);
        aspect-ratio: 1;
    }

    .sprite svg {
        display: block;
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));
    }

    .talk {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.6rem;
    }

    .dialogue-wrap {
        width: 100%;
    }

    button {        padding: 0.5rem 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }
</style>