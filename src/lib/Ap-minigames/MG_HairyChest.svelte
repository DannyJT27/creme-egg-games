<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import { fly } from 'svelte/transition'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import MinigameDialogue from '../minigame-components/MinigameDialogue.svelte';
    import DiscordPrompt from '../minigame-components/DiscordPrompt.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, practiceModeOn, minigameCurrentRoundNum } from '../../store/store'
    import { randomMultipleElementsFromBalancedList, randomWholeNumberRange, randomSingleElementFromBalancedList } from '../../helpers/rng';
    import { DISCORD_SECTION_LINE_BREAK, sendUserMessage } from '../../helpers/discord/discord-utils';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import type { GameCharacter, DiscordPromptResponses } from '../../types/types';
    import { waitSeconds } from '../../helpers/action-utils/action-utils';
    import { addMusic, removeMusic } from '../../helpers/music';

    // -- Config --
    const MIN_NUMBER = 1
    const MAX_NUMBER = 10000
    const TOTAL_TURNS = 4

    const THIRD_PLACE_POINTS = 35
    const SECOND_FOURTH_POINTS = 16 // 5th place and below halve this each place, rounding down

    const REVEAL_FAST_MS = 650      // Between the first reveals, from last place up to 5th
    const REVEAL_SLOW_MS = 2200     // Between 1st, 4th and 2nd
    const REVEAL_FINAL_MS = 1000    // Before third place, the one that matters
    const SLIDE_MS = 650            // How long a player takes to slide up

    // Whole numbers only: no leading zeros, no decimals, no commas
    const NUMBER_REGEX = /^(?:10000|[1-9]\d{0,3})$/

    // -- State --
    type Phase = 'intro' | 'prompting' | 'info' | 'results' | 'finished'

    type Ranked = {
        char: GameCharacter
        number: number
        points: number // Only meaningful for the final ranking
    }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]               // The human players (bots are left out)
        turn: number                           // 0-based
        numbers: Record<number, number>        // Each player's latest number, by charId
        infoLog: { turn: number; line: string }[] // Everything The Thinker has revealed so far (public information)
        ranking: Ranked[]                      // Final ranking, highest number first. Filled in for the results
        shown: boolean[]                       // Which places have slid up so far (by 0-based place)
        message: string                        // Current line in the dialogue box
    }

    function createInitialState(): ThisGameState {
        return {
            phase: 'intro',
            players: get(minigamePlayers).filter(c => c.player == true), // no bots
            turn: 0,
            numbers: {},
            infoLog: [],
            ranking: [],
            shown: [],
            message: `You all know why you're here. Let us begin the test rounds. I wonder who will emerge victorious?`,
        }
    }

    let state: ThisGameState = createInitialState()
    let closing = false // Stops end() being called twice
    let destroyed = false // Stops the results sequence once the minigame is gone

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
        addMusic("thinker", 20)

        if (state.players.length === 0) end() // Nobody to play
    }

    // Returns false if the minigame was closed while waiting, so callers can stop: `if (!(await wait(ms))) return`
    async function wait(ms: number): Promise<boolean> {
        await new Promise(resolve => setTimeout(resolve, ms))
        return !destroyed
    }

    // ---- Rankings -------------------------------------------------------
    function ordinal(n: number): string { // 1-based
        if (n === 1) return '1st'
        if (n === 2) return '2nd'
        if (n === 3) return '3rd'
        return `${n}th`
    }

    // Highest number first. If two players picked the same number, who goes first is decided at random (their points are
    // evened out below, so it doesn't change what they score)
    function rankPlayers(): Ranked[] {
        return state.players
            .map(char => ({ char, number: state.numbers[char.charId], tie: Math.random(), points: 0 }))
            .sort((a, b) => b.number - a.number || a.tie - b.tie)
            .map(({ char, number }, i, all) => ({ char, number, points: pointsForPlace(i, all.length) }))
            .map((entry, _, all) => ({
                // Ties: everyone who gave the same number gets the highest reward that number earned
                ...entry,
                points: Math.max(...all.filter(o => o.number === entry.number).map(o => o.points))
            }))
    }

    // Points for a place (0-based) out of `count` players. 1st and last always get nothing. 3rd gets the most, 2nd and
    // 4th less, then each place below that halves (8, 4, 2, 1 ...) until it reaches 0
    function pointsForPlace(place: number, count: number): number {
        if (place === 0 || place === count - 1) return 0
        if (place === 2) return THIRD_PLACE_POINTS
        if (place === 1 || place === 3) return SECOND_FOURTH_POINTS
        return Math.floor(SECOND_FOURTH_POINTS / 2 ** (place - 3))
    }

    // ---- Revealed information -------------------------------------------
    // After each of the first three turns, The Thinker reveals something about the standings. Each turn has its own
    // pool of possible reveals: the first pool is the vaguest and the last the most useful. One is picked at random
    // from the ones that work for the number of players.
    //
    // `say` is what The Thinker says on screen, `line` is the short version kept in the panel and included in the
    // Discord prompt of later turns. `privateMessage` makes it a secret instead: each player is messaged their own
    // placement and nothing is shown to everyone (`line` still says that it happened).
    type Reveal = {
        say: string
        line: string
        privateMessage?: (place: number, count: number) => string // place is 0-based
    }
    type RevealOption = { minPlayers: number; build: (r: Ranked[]) => Reveal }

    const REVEAL_POOLS: RevealOption[][] = [
        // Pool 1 (after turn 1): vague
        [
            { minPlayers: 3, build: r => {
                const topThree = randomMultipleElementsFromBalancedList([r[0], r[1], r[2]].map(r => r.char.display.displayName), 3)
                return {
                    say: `The top three players from those numbers in no particular order were ${topThree[0]}, ${topThree[1]}, and ${topThree[2]}.`,
                    line: `The top three players in no particular order were ${topThree[0]}, ${topThree[1]}, and ${topThree[2]}.`
                }
            } },
            { minPlayers: 3, build: r => {
                const avgThreeApprox = Math.round((r[0].number + r[1].number + r[2].number) / 1500) * 500
                return { 
                    say: `Hmmm... if I were to average the top three numbers and round it to the nearest 500, I'd get ${avgThreeApprox}.`, 
                    line: `The average of the top three numbers rounded to the nearest 500 was ${avgThreeApprox}` 
                }
            } },
            { minPlayers: 3, build: r => {
                return { 
                    say: `Let's see... the difference between first place and third place was precisely ${r[0].number - r[2].number}.`, 
                    line: `The difference between first place and third place was ${r[0].number - r[2].number}` 
                }
            } },
            { minPlayers: 1, build: r => {
                return { 
                    say: `Curious... the highest number I received was ${r[0].number}.`, 
                    line: `The highest number was ${r[0].number}.` 
                }
            } },
            { minPlayers: 1, build: r => {
                const high = r.filter(x => x.number > MAX_NUMBER / 2).length
                return {
                    say: `${high} of you chose a number above ${MAX_NUMBER / 2}. Predictable.`,
                    line: `${high} of ${r.length} players chose a number above ${MAX_NUMBER / 2}`
                }
            } },
        ],
        // Pool 2 (after turn 2): a little better
        [
            { minPlayers: 4, build: r => ({
                say: `Let's see... the number in second place was ${r[1].number}, meanwhile fourth place was ${r[3].number}.`,
                line: `2nd place was ${r[1].number}, 4th place was ${r[3].number}`
            }) },
            { minPlayers: 2, build: r => ({
                say: `This time, the highest number was ${r[0].number}. Second place, however, was ${r[1].number}.`,
                line: `1st place was ${r[0].number}, 2nd place was ${r[1].number}`
            }) },
            { minPlayers: 3, build: r => ({
                say: `Just now, third place's number began with a ${String(r[2].number)[0]}.`,
                line: `The first digit of 3rd place was ${String(r[2].number)[0]}`
            }) },
            { minPlayers: 5, build: () => ({
                say: `Curious. Let me deliver you each a message. Please watch and think.`,
                line: `Players were privately messaged whether they are below 3rd place or not`,
                privateMessage: (place) => place < 3
                    ? `"In the second test, you placed **within the top 3**."`
                    : `"In the second test, you placed **below 3rd place**."`
            }) },
        ],
        // Pool 3 (after turn 3): the most useful
        [
            { minPlayers: 3, build: r => ({
                say: `Let's make it simple. Third place's number was precisely ${r[2].number}.`,
                line: `3rd place was ${r[2].number}`
            }) },
            { minPlayers: 4, build: r => ({
                say: `It's heating up now. First, second, and third place were ${r[0].number}, ${r[1].number} and ${r[2].number}.`,
                line: `1st, 2nd and 3rd place were ${r[0].number}, ${r[1].number} and ${r[2].number}`
            }) },
            { minPlayers: 4, build: r => ({
                say: `A storm is brewing. Second, third, and fourth place were ${r[1].number}, ${r[2].number} and ${r[3].number}.`,
                line: `2nd, 3rd and 4th place were ${r[1].number}, ${r[2].number} and ${r[3].number}`
            }) },
            { minPlayers: 1, build: () => ({
                say: `The final test commences. I've delivered you all the exact ranking you obtained.`,
                line: `Players were privately messaged their exact position`,
                privateMessage: (place, count) => `"You were in **${ordinal(place + 1)} place** out of ${count}."`
            }) },
        ],
    ]

    function pickReveal(turn: number, ranked: Ranked[]): Reveal {
        const options = REVEAL_POOLS[turn].filter(o => ranked.length >= o.minPlayers)
        return options[randomWholeNumberRange(0, options.length - 1)].build(ranked)
    }

    // ---- Discord prompt -------------------------------------------------
    // A different message each turn. From turn 2, it includes everything revealed so far, since the prompt popup
    // covers the screen
    $: promptConfig = buildPromptConfig(state.turn, state.infoLog)
    function buildPromptConfig(turn: number, infoLog: ThisGameState['infoLog']) {
        const range = `from ${MIN_NUMBER} to ${MAX_NUMBER}`
        const intros = [
            DISCORD_SECTION_LINE_BREAK + 
            `Playing __The Hairy Chest: Round **${get(practiceModeOn) ? "0 (Practice)" : get(minigameCurrentRoundNum)}**__\n\n` + 
            `**Turn 1/${TOTAL_TURNS}.** Choose your first test number ${range}. Reply with just the number.`,
            `**Turn 2/${TOTAL_TURNS}.** Choose your second test number ${range}.`,
            `**Turn 3/${TOTAL_TURNS}.** Choose your third test number ${range}. The next turn will be the real deal.`,
            `**The time has come.** Choose your final number ${range}. You are aiming to place third... to become the one with the *Hairy Chest*.`,
        ]
        const revealed = infoLog.length > 0
            ? `\n\n__What The Thinker has revealed so far:__\n` + infoLog.map(i => `• Turn ${i.turn + 1}: ${i.line}`).join('\n')
            : ''
        return {
            prompt: `Message CremeEggBot your number for turn ${turn + 1} (${MIN_NUMBER}-${MAX_NUMBER})`,
            initialMessage: intros[turn] + revealed,
            expectedMessageRegex: NUMBER_REGEX,
            expectedMessageDesc: `**Reply with a whole number ${range}**, using digits only.`,
        }
    }

    function parseNumber(raw: string | undefined): number | null {
        const text = String(raw ?? '').trim()
        return NUMBER_REGEX.test(text) ? Number(text) : null
    }

    // ---- Game loop ------------------------------------------------------
    function begin() {
        if (state.phase !== 'intro') return
        state.phase = 'prompting'
    }

    // Called by the Discord prompt once everyone has answered (or it was skipped). A player with no valid answer keeps
    // the number they had before, or gets a random one on the first turn
    async function handleResponses(responses: DiscordPromptResponses) {
        if (state.phase !== 'prompting') return

        const numbers = { ...state.numbers }
        for (const char of state.players) {
            const given = parseNumber(responses[char.charId])
            numbers[char.charId] = given ?? numbers[char.charId] ?? randomWholeNumberRange(MIN_NUMBER, MAX_NUMBER)
        }
        state.numbers = numbers

        if (state.turn === TOTAL_TURNS - 1) {
            runResults()
            return
        }

        // Reveal something about the standings
        const reveal = pickReveal(state.turn, rankPlayers())
        state.infoLog = [...state.infoLog, { turn: state.turn, line: reveal.line }]
        state.phase = 'info'
        /*state.message = randomSingleElementFromBalancedList([
            "Let's take a look...",
            "Let me think... just for a moment.",
            "Hmm...",
            "A fascinating selection of numbers...",
            "Interesting choices...",
        ])
        await waitSeconds(1)*/
        state.message = reveal.say
        playSoundEffect("ding", 0.6, 1)

        if (reveal.privateMessage) {
            const ranked = rankPlayers()
            await Promise.all(ranked.map((r, place) => {
                const uid = r.char.playerDiscordUID
                if (!uid) return Promise.resolve()
                return sendUserMessage(uid, "***Receiving message from The Thinker . . .***\n" + reveal.privateMessage!(place, ranked.length), 
                    [{name: "thinker.png", filePath: "./src/assets/chars/the_thinker.png"}])
                    .catch(err => console.error(`[Third Highest] Failed to DM ${uid}:`, err))
            }))
        }
    }

    function nextTurn() {
        if (state.phase !== 'info') return
        state.turn += 1
        state.phase = 'prompting' // A fresh prompt is mounted
    }

    // The final ranking, revealed slowly from the bottom up. Players slide up already in their final places
    async function runResults() {
        state.ranking = rankPlayers()
        state.shown = state.ranking.map(() => false)
        state.phase = 'results'
        state.message = "That's all four turns. Now, let's see where everybody ended up..."
        if (!(await wait(2500))) return

        const count = state.ranking.length
        // From last place up to 5th (if there are that many), then 1st, 4th, 2nd and finally 3rd
        const order: number[] = []
        for (let place = count - 1; place >= 4; place--) order.push(place)
        for (const place of [0, 3, 1, 2]) if (place < count) order.push(place)

        for (const place of order) {
            state.message =
                place === 2 ? `And finally, in third place...`
                : place === 0 ? `First place...`
                : place === 1 ? `Second place...`
                : place === 3 ? `Fourth place...`
                : `${ordinal(place + 1)} place...`

            state.shown[place] = true
            playSoundEffect("ding", 0.6, 0.8 + 0.05 * (count - place))

            const pause = place >= 4 ? REVEAL_FAST_MS
                : place === 1 ? REVEAL_FINAL_MS
                : REVEAL_SLOW_MS
            if (!(await wait(pause))) return
        }

        playSoundEffect("win", 0.5)
        const third = state.ranking[2]
        state.message = third
            ? `${third.char.display.displayName} had the third highest number, making them the one with the Hairy Chest. Well played.`
            : `And that's the final ranking.`
        state.phase = 'finished'
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (closing) return
        if (state.players.length > 0 && state.phase !== 'finished') return
        removeMusic("thinker")
        closing = true
        minigameRoundResult.set(
            state.ranking.length > 0
                ? state.ranking.map(r => ({ char: r.char, score: r.points, moneyChange: 0 }))
                : state.players.map(char => ({ char, score: 0, moneyChange: 0 }))
        )
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />

    <!-- Everything The Thinker has revealed so far -->
    {#if state.infoLog.length > 0}
        <div class="info-panel">
            <div class="info-title">Revealed so far</div>
            {#each state.infoLog as info}
                <div class="info-line"><span class="info-turn">Turn {info.turn + 1}</span> {info.line}</div>
            {/each}
        </div>
    {/if}

    <div class="sprite">
        <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
        <svg viewBox="0 0 90 90" overflow="visible">
            <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["the_thinker"]} id="third_highest_sprite" />
        </svg>
    </div>

    <div class="ui">
        <MinigameDialogue text={state.message} />

        {#if state.phase === 'intro'}
            <button on:click={begin}>Begin</button>
        {:else if state.phase === 'info'}
            <button on:click={nextTurn}>Next turn</button>
        {:else if state.phase === 'finished'}
            <button on:click={end}>Continue</button>
        {/if}
    </div>

    <!-- The final ranking: a slot for every place, 1st on the left. Players slide up into their slot when revealed -->
    {#if state.phase === 'results' || state.phase === 'finished'}
        <div class="ranking" style="--n: {state.ranking.length};">
            {#each state.ranking as entry, place (entry.char.charId)}
                <div class="slot">
                    {#if state.shown[place]}
                        <div class="card" class:third={place === 2} in:fly={{ y: 400, duration: SLIDE_MS }}>
                            <div class="place">{ordinal(place + 1)}</div>
                            <svg class="card-sprite" viewBox="0 0 90 90" overflow="visible">
                                <CharacterSprite charInfo={entry.char.display} id={`third_highest_${entry.char.charId}`} />
                            </svg>
                            <div class="card-name" style="color: {entry.char.display.iconColour};">{entry.char.display.displayName}</div>
                            <div class="card-number">{entry.number}</div>
                            {#if state.phase === 'finished'}
                                <div class="card-points" in:fly={{ y: 10, duration: 300 }}>{entry.points} pts</div>
                            {/if}
                        </div>
                    {/if}
                </div>
            {/each}
        </div>
    {/if}

    <!-- Asks every player for their number over Discord, and calls handleResponses with what they said -->
    {#if state.phase === 'prompting'}
        <DiscordPrompt
            chars={state.players}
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

    button {
        padding: 0.5rem 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    .info-panel {
        position: absolute;
        z-index: 2;
        top: 1rem;
        left: 1rem;
        max-width: min(32vw, 22rem);
        padding: 0.7rem 1rem;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.6);
        border: 2px solid rgba(255, 255, 255, 0.35);
        border-radius: 0.75rem;
        font-size: 0.9rem;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    }

    .info-title {
        margin-bottom: 0.3rem;
        font-weight: bold;
        opacity: 0.9;
    }

    .info-line {
        margin-top: 0.2rem;
    }

    .info-turn {
        font-weight: bold;
        color: #ffd35c;
    }

    .ranking {
        position: absolute;
        z-index: 1;
        left: 50%;
        bottom: 2%;
        transform: translateX(-50%);
        width: min(96vw, 1100px);
        display: flex;
        justify-content: center;
        gap: 0.5rem;
    }

    .slot {
        flex: 1 1 0;
        min-width: 0;
        max-width: 8.5rem;
        min-height: min(24vh, 13rem); /* Keeps the places in order before anyone has slid up */
    }

    .card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.15rem;
        padding: 0.4rem 0.2rem;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.5);
        border: 2px solid rgba(255, 255, 255, 0.4);
        border-radius: 0.6rem;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
    }

    .card.third {
        border-color: #ffd35c;
        box-shadow: 0 0 14px rgba(255, 211, 92, 0.7);
    }

    .place {
        font-weight: bold;
        font-size: 0.95rem;
        opacity: 0.85;
    }

    .card-sprite {
        display: block;
        width: min(4.5rem, 7vw);
        aspect-ratio: 1;
    }

    .card-name {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: bold;
        font-size: 0.9rem;
    }

    .card-number {
        font-size: 1.4rem;
        font-weight: bold;
    }

    .card-points {
        font-size: 0.85rem;
        color: #ffd35c;
    }
</style>