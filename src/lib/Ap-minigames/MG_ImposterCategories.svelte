<script lang="ts">
    import { onMount, onDestroy, tick } from 'svelte'
    import { get } from 'svelte/store'
    import { fly, fade } from 'svelte/transition'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import DiscordPrompt from '../minigame-components/DiscordPrompt.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, minigameCurrentTurnChar, practiceModeOn, minigameCurrentRoundNum } from '../../store/store'
    import { randomWholeNumberRange } from '../../helpers/rng';
    import { sendUserMessage, DISCORD_SECTION_LINE_BREAK } from '../../helpers/discord/discord-utils';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import type { GameCharacter, DiscordPromptResponses, MinigameAwaitingDiscordMessageConfig } from '../../types/types';
    import { addMusic, removeMusic } from '../../helpers/music';

    // -- Config --
    const CYCLES = 2                        // Everyone gets this many turns
    const IMPOSTER_MAX_POINTS = 15          // Scaled by the share of other players who didn't vote for the imposter
    const CAUGHT_POINTS = 3                 // Everyone else, if the imposter was the most voted
    const CORRECT_VOTE_POINTS = 5           // Personally, for voting for the imposter
    const TIE_COUNTS_AS_CAUGHT = false      // If the imposter ties with someone else for the most votes, are they caught?

    const REVEAL_THEME_MS = 1800            // Theme shown, then the votes
    const REVEAL_VOTE_MS = 900              // Between each vote
    const REVEAL_IMPOSTER_MS = 2200         // Last vote shown, then the imposter
    const REVEAL_SCORES_MS = 2200           // Imposter shown, then the points

    // -- Themes --
    // 4 pools of themes, each with one generic clue (the imposter only gets the clue). The round number picks the pool
    // (round 1 uses pool 1 and so on, wrapping round), so a theme doesn't repeat between rounds without anything being
    // stored. Practice mode picks at random from pools 2, 3 and 4
    type ThemeOption = { theme: string; clue: string }

    const THEME_POOLS: ThemeOption[][] = [
        // Pool 1
        [
            { theme: 'Pizza', clue: 'Cheese' },
            { theme: 'The Beach', clue: 'Sand' },
            { theme: 'Christmas', clue: 'Santa' },
            { theme: 'Pharmacy', clue: 'Medicine' },
            { theme: 'Football', clue: 'Goal' },
            { theme: 'The Cinema', clue: 'Popcorn' },
            { theme: 'School', clue: 'Teacher' },
            { theme: 'Camping', clue: 'Tent' },
            { theme: 'The Zoo', clue: 'Animals' },
            { theme: 'Wedding', clue: 'Bride' },
            { theme: 'Instagram', clue: 'Photos' },
            { theme: 'A Toolbox', clue: 'Hammer' },
            { theme: 'Marvel', clue: 'Shield' },
            { theme: 'CSGO', clue: 'Gun' },
            { theme: 'Super Battle Golf', clue: 'Field' },
        ],
        // Pool 2
        [
            { theme: 'Dinosaurs', clue: 'T-Rex' },
            { theme: 'Outer Space', clue: 'Stars' },
            { theme: 'Pirates', clue: 'Treasure' },
            { theme: 'The Circus', clue: 'Clowns' },
            { theme: 'The Supermarket', clue: 'Apple' },
            { theme: 'An Airport', clue: 'Planes' },
            { theme: 'The Farm', clue: 'Cows' },
            { theme: 'The Library', clue: 'Books' },
            { theme: 'Winter', clue: 'Snow' },
            { theme: 'YouTube', clue: 'Videos' },
            { theme: 'Cars', clue: 'Wheel' },
            { theme: 'Fast Food', clue: 'Burger' },
            { theme: 'A Candy Shop', clue: 'Sweets' },
            { theme: 'Video Games', clue: 'Controller' },
        ],
        // Pool 3
        [
            { theme: 'Superheroes', clue: 'Capes' },
            { theme: 'A Birthday Party', clue: 'Cake' },
            { theme: 'The Gym', clue: 'Weights' },
            { theme: 'A Bakery', clue: 'Bread' },
            { theme: 'A Volcano', clue: 'Lava' },
            { theme: 'The Museum', clue: 'Exhibits' },
            { theme: 'Theme Park', clue: 'Rollercoaster' },
            { theme: 'A Castle', clue: 'Knights' },
            { theme: 'A Police Station', clue: 'Officers' },
            { theme: 'The Creme Egg Games', clue: 'Dice' },
            { theme: 'A Magic Show', clue: 'Hat' },
            { theme: 'A Jungle', clue: 'Jungle' },
            { theme: 'A Swimming Pool', clue: 'Water' },
            { theme: 'A Train Station', clue: 'Trains' },
        ],
    ]

    function pickTheme(): ThemeOption {
        const poolIndex = get(practiceModeOn)
            ? randomWholeNumberRange(1, THEME_POOLS.length - 1) // Pools 2 or 3
            : (Math.max(1, get(minigameCurrentRoundNum)) - 1) % THEME_POOLS.length
        const pool = THEME_POOLS[poolIndex]
        return pool[randomWholeNumberRange(0, pool.length - 1)]
    }

    // -- State --
    type Phase = 'loading' | 'playing' | 'voting' | 'results' | 'finished'

    type Turn = { turn: number; playerIndex: number; word: string }

    // Everything after the vote is worked out
    type Outcome = {
        votes: (number | null)[]        // Who each player voted for (an index into players), or null for no valid vote
        counts: number[]                // Votes received by each player. The imposter's own vote isn't counted
        caught: boolean                 // Was the imposter the most voted?
        scores: number[]
    }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]        // The human players (bots are left out)
        startOffset: number             // Which player goes first
        imposter: number                // Index into players. NEVER show this (or the theme) before the results
        theme: ThemeOption
        turn: number                    // 0-based. There are players * CYCLES turns
        history: Turn[]
        dmFailed: string[]              // Names of players who couldn't be messaged their role
        outcome: Outcome | null
        // Results reveal
        showImposter: boolean
        votesShown: number
        showScores: boolean
    }

    function createInitialState(): ThisGameState {
        const players = get(minigamePlayers).filter(c => c.player == true) // no bots

        // Round 1 starts with the first player, round 2 with the second, and so on (wrapping round).
        // Practice mode always starts with the first player
        const round = get(practiceModeOn) ? 1 : get(minigameCurrentRoundNum)
        const startOffset = players.length > 0 ? Math.max(0, round - 1) % players.length : 0

        return {
            phase: 'loading',
            players,
            startOffset,
            imposter: players.length > 0 ? randomWholeNumberRange(0, players.length - 1) : 0,
            theme: pickTheme(),
            turn: 0,
            history: [],
            dmFailed: [],
            outcome: null,
            showImposter: false,
            votesShown: 0,
            showScores: false
        }
    }

    let state: ThisGameState = createInitialState()
    let inputValue = ''
    let inputEl: HTMLInputElement | undefined
    let historyEl: HTMLElement | undefined
    let errorMessage = ''
    let voteConfig: MinigameAwaitingDiscordMessageConfig | undefined
    let closing = false // Stops a double-click from calling end() twice
    let destroyed = false // Stops the results reveal once the minigame is gone

    $: totalTurns = state.players.length * CYCLES
    // Which player (an index into state.players) takes a given turn
    const playerIndexAt = (turn: number) => (state.startOffset + turn) % state.players.length
    $: currentIndex = state.phase === 'playing' ? playerIndexAt(state.turn) : -1
    $: nextIndex = state.phase === 'playing' && state.turn < totalTurns - 1 ? playerIndexAt(state.turn + 1) : -1
    $: showResults = state.phase === 'results' || state.phase === 'finished'

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        destroyed = true
        minigameCurrentTurnChar.set(undefined)
    })

    // -- Init --
    async function init() {
        state = createInitialState()
        inputValue = ''
        errorMessage = ''
        closing = false
        destroyed = false
        minigameCurrentTurnChar.set(undefined)
        addMusic("imposter_theme", 20)

        if (state.players.length === 0) {
            end() // Nobody to play
            return
        }

        await sendRoles()
        if (destroyed) return

        minigameCurrentTurnChar.set(state.players[playerIndexAt(0)])
        state.phase = 'playing'
        await tick()
        inputEl?.focus()
    }

    // Tells everyone their role over Discord: the theme, or (for the imposter) only the clue
    async function sendRoles() {
        const failed: string[] = []

        await Promise.all(state.players.map(async (player, i) => {
            const isImposter = i === state.imposter
            const message = DISCORD_SECTION_LINE_BREAK +
                `__Playing Imposter - Categories: Round **${get(practiceModeOn) ? "0 (Practice)" : get(minigameCurrentRoundNum)}**__\n\n` +
                (isImposter
                    ? `You are the **IMPOSTER**!!!!!!!!!!!!! Here is your clue: *${state.theme.clue}*\n` +
                      `Use this clue and the other player's words to determine the theme.`
                    : `The theme is: **${state.theme.theme}**\n\n` +
                      `Say a word related to the theme on your turn. Make sure the others can link it to the theme.` + 
                      `**Keep in mind that the imposter has been given a very generic clue for this theme.**`) + 
                `\n\n*You don't need to respond to this message. You will say your word out loud on your turn.*`

            if (!player.playerDiscordUID) {
                failed.push(player.display.displayName)
                return
            }
            try {
                await sendUserMessage(player.playerDiscordUID, message)
            } catch (err) {
                console.error(`[Imposter] Failed to DM ${player.playerDiscordUID}:`, err)
                failed.push(player.display.displayName)
            }
        }))

        state.dmFailed = failed
    }

    // ---- Turns ----------------------------------------------------------
    const normalise = (word: string) => word.trim().toLowerCase()

    // The only check: a word can't be said twice (by anyone). Everything else is up to the gamemaster
    function submitWord() {
        if (state.phase !== 'playing') return
        const word = inputValue.trim()
        if (word === '') return // Nothing to submit

        if (state.history.some(h => normalise(h.word) === normalise(word))) {
            errorMessage = `"${word}" has already been said. Try another word.`
            return
        }

        errorMessage = ''
        inputValue = ''
        playSoundEffect("select", 0.5, 1)
        state.history = [...state.history, { turn: state.turn, playerIndex: currentIndex, word }]
        scrollHistory()

        if (state.turn >= totalTurns - 1) {
            startVoting()
            return
        }
        state.turn += 1
        minigameCurrentTurnChar.set(state.players[playerIndexAt(state.turn)])
        focusInput()
    }

    async function focusInput() {
        await tick()
        inputEl?.focus()
    }

    async function scrollHistory() {
        await tick()
        if (historyEl) historyEl.scrollTop = historyEl.scrollHeight
    }

    // ---- Voting ---------------------------------------------------------
    const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

    function buildVoteConfig(): MinigameAwaitingDiscordMessageConfig {
        const names = state.players.map(p => p.display.refName)
        const nameList = names.map(n => `\`${n}\``).join(', ')
        // One line per player (in the order they played), with all of their words together
        const wordsSaid = state.players
            .map((_, k) => (state.startOffset + k) % state.players.length)
            .map(idx => {
                const words = state.history.filter(h => h.playerIndex === idx).map(h => `**${h.word}**`)
                return `${state.players[idx].display.displayName}: ${words.join(', ')}`
            })
            .join('\n')

        return {
            prompt: 'Message CremeEggBot who you think the imposter is',
            initialMessage:
                `**Who do you think is the imposter? Feel free to discuss with others before answering.**\n\n` +
                `__Words said:__\n${wordsSaid}\n\n` +
                `__Valid answers:__ ${nameList}` +
                `Reply with **exactly one name** (not case sensitive).\n\n` +
                `***If you are the imposter, just type any name in a non-suspicious manner. Your vote won't be counted anyway.***`,
            // One of the players' ref names, nothing else. Not case sensitive
            expectedMessageRegex: new RegExp(`^(?:${names.map(escapeRegExp).join('|')})$`, 'i'),
            expectedMessageDesc: `**Reply with exactly one of these names:** ${nameList} (not case sensitive).`,
        }
    }

    function startVoting() {
        minigameCurrentTurnChar.set(undefined)
        voteConfig = buildVoteConfig()
        state.phase = 'voting'
    }

    // Called by the Discord prompt once everyone has answered (or it was skipped)
    function handleResponses(responses: DiscordPromptResponses) {
        if (state.phase !== 'voting') return

        const votes = state.players.map(char => {
            const typed = String(responses[char.charId] ?? '').trim().toLowerCase()
            const index = state.players.findIndex(p => p.display.refName.toLowerCase() === typed)
            return index === -1 ? null : index
        })
        state.outcome = computeOutcome(votes)
        state.phase = 'results'
        revealResults()
    }

    // The imposter scores by how many of the others didn't vote for them. The others score for catching the imposter.
    // The imposter's own vote doesn't count for anything
    function computeOutcome(votes: (number | null)[]): Outcome {
        const imp = state.imposter
        const counted = votes.map((v, i) => i === imp ? null : v)
        const counts = state.players.map((_, idx) => counted.filter(v => v === idx).length)

        const others = state.players.length - 1
        const notVotedForImposter = others - counts[imp]
        const imposterPoints = others > 0 ? Math.round(IMPOSTER_MAX_POINTS * notVotedForImposter / others) : 0

        const mostVotesOfAnyoneElse = Math.max(0, ...counts.filter((_, i) => i !== imp))
        const caught = TIE_COUNTS_AS_CAUGHT
            ? counts[imp] > 0 && counts[imp] >= mostVotesOfAnyoneElse
            : counts[imp] > mostVotesOfAnyoneElse

        const scores = state.players.map((_, i) => {
            if (i === imp) return imposterPoints
            return (caught ? CAUGHT_POINTS : 0) + (counted[i] === imp ? CORRECT_VOTE_POINTS : 0)
        })

        return { votes, counts, caught, scores }
    }

    // ---- Results --------------------------------------------------------
    async function pause(ms: number): Promise<boolean> {
        await new Promise(resolve => setTimeout(resolve, ms))
        return !destroyed
    }

    // The theme is already on screen. Then: each vote one by one, the imposter, and finally the points
    async function revealResults() {
        if (!(await pause(REVEAL_THEME_MS))) return

        for (let i = 0; i < state.players.length; i++) {
            state.votesShown = i + 1
            playSoundEffect("ding", 0.5, 1 + 0.03 * i)
            if (!(await pause(REVEAL_VOTE_MS))) return
        }

        if (!(await pause(REVEAL_IMPOSTER_MS - REVEAL_VOTE_MS))) return
        state.showImposter = true
        playSoundEffect("ding", 0.6, 0.8)
        if (!(await pause(REVEAL_SCORES_MS))) return

        state.showScores = true
        playSoundEffect(state.outcome?.caught ? 'win' : 'fail', 0.5)
        state.phase = 'finished'
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (closing) return
        if (state.players.length > 0 && state.phase !== 'finished') return
        removeMusic("imposter_theme")
        closing = true
        minigameRoundResult.set(
            state.players.map((char, i) => ({ char, score: state.outcome?.scores[i] ?? 0, moneyChange: 0 }))
        )
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />

    {#if state.dmFailed.length > 0 && !showResults}
        <div class="warning">Couldn't message: {state.dmFailed.join(', ')}</div>
    {/if}

    <!-- Everything said so far. Always visible -->
    <div class="history">
        <div class="panel-title">Words so far</div>
        <div class="history-list" bind:this={historyEl}>
            {#if state.history.length === 0}
                <div class="empty">Nothing yet</div>
            {/if}
            {#each state.history as entry, i}
                {@const who = state.players[entry.playerIndex]}
                <div class="entry">
                    <span class="entry-name" style="color: {who.display.iconColour};">{who.display.displayName}</span>
                    <span class="entry-word">{entry.word}</span>
                </div>
            {/each}
        </div>
    </div>

    {#if state.phase === 'loading'}
        <div class="loading">Sending everyone their secret role...</div>
    {/if}

    <!-- The player whose turn it is, with the box the gamemaster types their word into -->
    {#if state.phase === 'playing' && currentIndex >= 0}
        {@const current = state.players[currentIndex]}
        {#key state.turn}
            <div class="current" in:fly={{ x: 60, duration: 350 }}>
                <div class="turn-label">
                    Cycle {Math.floor(state.turn / state.players.length) + 1} of {CYCLES} · Turn {state.turn + 1} of {totalTurns}
                </div>
                <svg class="current-sprite" viewBox="0 0 90 90" overflow="visible">
                    <CharacterSprite charInfo={current.display} id={`imposter_cur_${current.charId}`} />
                </svg>
                <div class="current-name" style="color: {current.display.iconColour};">{current.display.displayName}</div>

                <form class="word-form" novalidate on:submit|preventDefault={submitWord}>
                    <input
                        bind:this={inputEl}
                        bind:value={inputValue}
                        on:input={() => (errorMessage = '')}
                        type="text"
                        placeholder="Their word"
                        autocomplete="off"
                    />
                    <button type="submit">Submit</button>
                </form>
                <div class="error">{errorMessage}</div>
            </div>
        {/key}
    {/if}

    <!-- Who is next (not shown on the last turn) -->
    {#if nextIndex >= 0}
        {@const next = state.players[nextIndex]}
        <div class="next">
            <div class="next-label">Up next</div>
            <svg class="next-sprite" viewBox="0 0 90 90" overflow="visible">
                <CharacterSprite charInfo={next.display} id={`imposter_next_${next.charId}`} />
            </svg>
            <div class="next-name" style="color: {next.display.iconColour};">{next.display.displayName}</div>
        </div>
    {/if}

    <!-- Results: the theme, the imposter, then who voted for who -->
    {#if showResults && state.outcome}
        {@const outcome = state.outcome}
        {@const imposter = state.players[state.imposter]}
        <div class="results">
            <div class="theme" in:fade={{ duration: 400 }}>
                The theme was <span class="theme-name">{state.theme.theme}</span>
            </div>

            <div class="votes">
                {#each state.players as voter, i}
                    {#if i < state.votesShown}
                        {@const targetIndex = outcome.votes[i]}
                        {@const isImposter = i === state.imposter}
                        {@const correct = state.showImposter && !isImposter && targetIndex === state.imposter}
                        <div class="vote" class:correct class:muted={isImposter && state.showImposter} in:fly={{ x: -40, duration: 350 }}>
                            <svg class="vote-sprite" viewBox="0 0 90 90" overflow="visible">
                                <CharacterSprite charInfo={voter.display} id={`imposter_voter_${voter.charId}`} />
                            </svg>
                            <span class="vote-name" style="color: {voter.display.iconColour};">{voter.display.displayName}</span>
                            <span class="arrow">voted for</span>
                            {#if targetIndex !== null}
                                {@const target = state.players[targetIndex]}
                                <svg class="vote-sprite" viewBox="0 0 90 90" overflow="visible">
                                    <CharacterSprite charInfo={target.display} id={`imposter_target_${voter.charId}`} />
                                </svg>
                                <span class="vote-name" style="color: {target.display.iconColour};">{target.display.displayName}</span>
                            {:else}
                                <span class="vote-name none">nobody</span>
                            {/if}
                            {#if isImposter && state.showImposter}
                                <span class="note">(not counted)</span>
                            {:else if state.showScores && !isImposter}
                                <span class="mark">{correct ? '✓' : '✗'}</span>
                            {/if}
                            {#if state.showScores}
                                <span class="points" in:fade={{ duration: 300 }}>+{outcome.scores[i]}</span>
                            {/if}
                        </div>
                    {/if}
                {/each}
            </div>

            {#if state.showImposter}
                <div class="imposter-reveal" in:fly={{ y: 20, duration: 400 }}>
                    <svg class="reveal-sprite" viewBox="0 0 90 90" overflow="visible">
                        <CharacterSprite charInfo={imposter.display} id={`imposter_reveal_${imposter.charId}`} />
                    </svg>
                    <div>
                        <div>The imposter was <span style="color: {imposter.display.iconColour};" class="imposter-name">{imposter.display.displayName}</span></div>
                        <div class="clue">Their clue was: {state.theme.clue}</div>
                    </div>
                </div>
            {/if}

            {#if state.showScores}
                <div class="verdict" in:fade={{ duration: 300 }}>
                    {imposter.display.displayName} received {outcome.counts[state.imposter]} vote{outcome.counts[state.imposter] === 1 ? '' : 's'}:
                    {outcome.caught ? 'the imposter was caught!' : 'the imposter got away with it!'}
                </div>
            {/if}

            {#if state.phase === 'finished'}
                <button class="continue" on:click={end}>Continue</button>
            {/if}
        </div>
    {/if}

    <!-- Asks every player who they think the imposter was over Discord, and calls handleResponses with what they said -->
    {#if state.phase === 'voting' && voteConfig}
        <DiscordPrompt
            chars={state.players}
            config={voteConfig}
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
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    button {
        padding: 0.5rem 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    .warning {
        position: absolute;
        z-index: 3;
        top: 1rem;
        left: 50%;
        transform: translateX(-50%);
        padding: 0.3rem 0.9rem;
        font-size: 0.9rem;
        font-weight: bold;
        color: #ffcf5c;
        background: rgba(0, 0, 0, 0.6);
        border-radius: 0.5rem;
    }

    .loading {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.8rem;
        font-weight: bold;
    }

    /* -- History -- */
    .history {
        position: absolute;
        z-index: 2;
        left: 1.5vw;
        top: 3%;
        bottom: 3%;
        width: min(26vw, 20rem);
        display: flex;
        flex-direction: column;
        padding: 0.8rem 1rem;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.55);
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-radius: 0.75rem;
    }

    .panel-title {
        margin-bottom: 0.6rem;
        font-weight: bold;
        font-size: 1.4rem;
        opacity: 0.9;
    }

    .history-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto; /* Scrolls when the list gets too long */
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
    }

    .empty {
        font-size: 1.3rem;
        opacity: 0.6;
    }

    /* Each entry is the name with their word underneath */
    .entry {
        display: flex;
        flex-direction: column;
        gap: 0.05rem;
    }

    .entry-name {
        font-size: 1.35rem;
        font-weight: bold;
        line-height: 1.15;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .entry-word {
        font-size: 1.8rem;
        line-height: 1.15;
        overflow-wrap: anywhere;
    }

    /* -- Current turn -- */
    .current {
        position: absolute;
        z-index: 1;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: min(30vw, 24rem);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
    }

    .turn-label {
        font-size: 0.95rem;
        opacity: 0.8;
    }

    .current-sprite {
        display: block;
        width: min(11rem, 26vh);
        aspect-ratio: 1;
        filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));
    }

    .current-name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 2rem;
        font-weight: bold;
    }

    .word-form {
        display: flex;
        gap: 0.5rem;
    }

    input {
        width: 12rem;
        padding: 0.5rem 0.75rem;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: 2px solid rgba(255, 255, 255, 0.5);
        background: rgba(0, 0, 0, 0.4);
        color: white;
    }

    .error {
        min-height: 1.3rem;
        font-size: 0.95rem;
        font-weight: bold;
        color: #ff6b6b;
        text-align: center;
    }

    /* -- Next turn -- */
    .next {
        position: absolute;
        z-index: 1;
        right: 3vw;
        top: 50%;
        transform: translateY(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.3rem;
        opacity: 0.8;
    }

    .next-label {
        font-size: 1rem;
        font-weight: bold;
        opacity: 0.85;
    }

    .next-sprite {
        display: block;
        width: min(6.5rem, 15vh);
        aspect-ratio: 1;
        filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
    }

    .next-name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.2rem;
        font-weight: bold;
    }

    /* -- Results -- */
    .results {
        position: absolute;
        z-index: 2;
        left: calc(1.5vw + min(26vw, 20rem) + 2vw);
        right: 2vw;
        top: 3%;
        bottom: 3%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.8rem;
        overflow-y: auto;
    }

    .theme {
        font-size: 1.8rem;
        font-weight: bold;
    }

    .theme-name {
        color: #ffd35c;
    }

    .imposter-reveal {
        display: flex;
        align-items: center;
        gap: 1rem;
        font-size: 1.4rem;
        font-weight: bold;
    }

    .imposter-name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
    }

    .reveal-sprite {
        display: block;
        width: min(6rem, 14vh);
        aspect-ratio: 1;
    }

    .clue {
        font-size: 0.95rem;
        font-weight: normal;
        opacity: 0.8;
    }

    .votes {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        width: min(100%, 38rem);
    }

    .vote {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.2rem 0.7rem;
        background: rgba(0, 0, 0, 0.5);
        border: 2px solid rgba(255, 255, 255, 0.25);
        border-radius: 0.5rem;
    }

    .vote.correct {
        border-color: #5fd07a;
        background: rgba(20, 90, 40, 0.5);
    }

    .vote.muted {
        opacity: 0.7;
    }

    .vote-sprite {
        display: block;
        flex-shrink: 0;
        width: min(2.6rem, 5vh);
        aspect-ratio: 1;
    }

    .vote-name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: bold;
    }

    .vote-name.none {
        opacity: 0.6;
        font-weight: normal;
    }

    .arrow {
        font-size: 0.9rem;
        opacity: 0.8;
    }

    .note {
        font-size: 0.8rem;
        opacity: 0.8;
    }

    .mark {
        font-weight: bold;
    }

    .points {
        margin-left: auto;
        font-weight: bold;
        color: #ffd35c;
    }

    .verdict {
        font-size: 1.2rem;
        font-weight: bold;
        text-align: center;
    }

    .continue {
        margin-top: 0.3rem;
    }
</style>