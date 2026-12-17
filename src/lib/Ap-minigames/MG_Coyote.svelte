<script lang="ts">
    import { onMount, onDestroy, tick } from 'svelte'
    import { get } from 'svelte/store'
    import { fly } from 'svelte/transition'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, minigameCurrentTurnChar, practiceModeOn, minigameCurrentRoundNum } from '../../store/store'
    import { randomMultipleElementsFromBalancedList } from '../../helpers/rng';
    import type { GameCharacter, PlayingCard } from '../../types/types';
    import DeckDisplay from '../minigame-components/DeckDisplay.svelte';
    import PlayingCardDisplay from '../minigame-components/PlayingCardDisplay.svelte';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playingCardToBase64 } from '../../helpers/minigame-utils';
    import { DISCORD_SECTION_LINE_BREAK, sendUserMessage } from '../../helpers/discord/discord-utils';
    import { playSoundEffect } from '../../helpers/sfx-audio';

    // -- Config --
    const SLIDE_MS = 700 // Players sliding between positions

    // Scoring
    const POINTS_BIG_RAISE = 2        // For adding BIG_RAISE_AMOUNT or more to the number
    const BIG_RAISE_AMOUNT = 4
    const POINTS_ACCUSER_RIGHT = 10 
    const POINTS_BLUFFER_CAUGHT = -6
    const POINTS_ACCUSER_WRONG = -10
    const POINTS_ACCUSED_SAFE = 4   

    // Coyote reveal timings (ms)
    const REVEAL_FLY_MS = 600         // A card flying up from the bottom
    const REVEAL_STAGGER_MS = 150     // Delay between one card starting and the next
    const AFTER_REVEAL_MS = 900       // Pause once all the cards are showing
    const CARD_SLIDE_MS = 600         // The ? card sliding down (and the spare card coming back up)
    const BEFORE_TOTAL_MS = 700       // Pause before the total is revealed
    const TOTAL_REVEAL_MS = 1000      // The counter sliding aside as the total appears
    const AFTER_TOTAL_MS = 900        // Pause on the total before offering Continue

    // Where a player stands (as a % of the screen width), going by their turn relative to the current one.
    // -2: already offscreen to the left, -1: the previous player, 0: the current player, 1: waiting offscreen to the right
    const ACTOR_X: Record<number, number> = { [-2]: -25, [-1]: 20, 0: 50, 1: 125 }

    // The special deck this minigame uses. Each player is dealt one card from it.
    
    function coyoteCardOfRank(rank: number) : PlayingCard {
        return {suit: "circles", values: [rank], pokerValues: [rank], charOverride: String(rank), largeLetter: true}
    }
    const COYOTE_DECK: PlayingCard[] = [
        // Two of each single digit card
        coyoteCardOfRank(0), coyoteCardOfRank(0),
        coyoteCardOfRank(1), coyoteCardOfRank(1),
        coyoteCardOfRank(2), coyoteCardOfRank(2),
        coyoteCardOfRank(3), coyoteCardOfRank(3),
        coyoteCardOfRank(4), coyoteCardOfRank(4),
        coyoteCardOfRank(5), coyoteCardOfRank(5),
        // Larger cards
        coyoteCardOfRank(10),
        coyoteCardOfRank(15),
        coyoteCardOfRank(20),
        // Negatives
        coyoteCardOfRank(-5),
        coyoteCardOfRank(-10),
        // Special Cards
        {suit: "hexagons", values: [0], pokerValues: [0], charOverride: 'x2', largeLetter: true},
        {suit: "hexagons", values: [0], pokerValues: [0], charOverride: '?', largeLetter: true},
        {suit: "hexagons", values: [-1], pokerValues: [-1], charOverride: '-Mx', largeLetter: true},
    ]

    // The special card symbols explained in the top right. Add a line here for any new one
    const CARD_LEGEND = [
        { symbol: '-Mx', colour: '#ff6b6b', text: 'Negates the highest card.' },
        { symbol: '?',   colour: '#b9b9c6', text: 'Hidden until Coyote.' },
        { symbol: 'x2',  colour: '#ffd35c', text: 'Doubles the final total.' },
    ]

    // -- State --
    // 'revealing' is everything from Coyote being called until the results are in
    type Phase = 'loading' | 'playing' | 'sliding' | 'revealing' | 'finished'

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]    // The human players, in turn order (bots are left out)
        startOffset: number         // Which player goes first this round (0 = the first player, 1 = the second, ...)
        playerCards: PlayingCard[]  // Each player's own card, in the same order as `players`
        spareCard: PlayingCard      // If a player draws the ? card, this card will be used
        turn: number                // How many turns have been taken. The current player is players[(startOffset + turn) % players.length]
        counter: number             // The big number in the middle
        scores: number[]            // Each player's points this round, in the same order as `players`
        cardsRevealed: boolean      // The full deck is showing along the bottom
        accuserIndex: number | null // The player who called Coyote (an index into players)
        shownCards: PlayingCard[]   // What's shown in the reveal: playerCards, with the ? card swapped for the spare card
        slidingDown: number[]       // Indexes of cards currently sliding off the bottom of the screen (the ? card)
        finalTotal: number | null   // The real total, once it's been revealed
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
            playerCards: [],
            spareCard: coyoteCardOfRank(0), // temp
            turn: 0,
            counter: 0,
            scores: players.map(() => 0),
            cardsRevealed: false,
            accuserIndex: null,
            shownCards: [],
            slidingDown: [],
            finalTotal: null
        }
    }

    let state: ThisGameState = createInitialState()
    let inputValue = ''
    let inputEl: HTMLInputElement
    let closing = false // Stops a double-click from calling end() twice

    // Bumped on init and on destroy, so a slide still waiting on a timer stops quietly
    let session = 0
    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

    // Which player (an index into state.players) takes a given turn. The starting offset moves the start player each round
    const playerIndexAt = (turn: number) => (state.startOffset + turn) % state.players.length

    // The size of the cards in the reveal along the bottom, smaller when there are lots of players
    const REVEAL_GAP = 12 // px between the revealed cards
    let viewportWidth = 1280
    // The biggest size (up to 120) at which every card fits in a single row, using about 92% of the screen width
    $: revealCardSize = state.players.length === 0 ? 120 : Math.max(
        36,
        Math.min(120, Math.floor((viewportWidth * 0.92 - (state.players.length - 1) * REVEAL_GAP) / state.players.length))
    )
    $: revealOrder = state.accuserIndex === null
        ? state.players.map((_, i) => i)
        : [state.accuserIndex, ...state.players.map((_, i) => i).filter(i => i !== state.accuserIndex)]

    // The players on screen: two turns back (just offscreen), the previous player, the current player, and the next
    // player waiting offscreen. Each turn keeps its own element, so changing the turn slides everyone along
    $: visibleTurns = state.players.length === 0
        ? []
        : [state.turn - 2, state.turn - 1, state.turn, state.turn + 1].filter(t => t >= 0)

    // The input is focused whenever it's someone's turn to answer
    $: if (state.phase === 'playing') tick().then(() => inputEl?.focus())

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
        addMusic("coyote_theme", 20)
        inputValue = ''
        closing = false
        minigameCurrentTurnChar.set(undefined)
        setupGame()
    }

    // ---- Game loop ------------------------------------------------------
    // Deals each player a card, sends the cards out, and only then lets the game start
    async function setupGame() {
        const mine = session
        if (state.players.length === 0) return

        // One card per player (the balanced list shares the deck out evenly, so cards only repeat once all have been used)
        const drawnCards = randomMultipleElementsFromBalancedList(COYOTE_DECK, state.players.length + 1)
        state.playerCards = drawnCards.slice(1)
        state.spareCard = drawnCards[0] // The spare card is used when the ? card is drawn

        try {
            await sendPlayersCards()
        } catch (err) {
            // Don't leave everyone stuck on the loading screen if sending fails
            console.error('Coyote: sendPlayersCards failed:', err)
        }
        if (mine !== session) return

        minigameCurrentTurnChar.set(state.players[playerIndexAt(state.turn)])
        state.phase = 'playing'
    }

    // Send players everyone else's cards
    // Maybe in a future update this can generate a singular image, but for now it sends one message for each card.
    async function sendPlayersCards(): Promise<void> {
        // Generate Base64 images for each card in play
        const cardImages = await Promise.all(state.playerCards.map(card => playingCardToBase64(card, 75)))

        // For each player, send them everyone else's cards
        await Promise.all(
            state.players.map(async (recipient, recipientIdx) => {
                if (!recipient.playerDiscordUID) return // shouldn't happen but just in case

                const visibleCards = state.playerCards.filter((c, i) => i !== recipientIdx)
                await sendUserMessage(recipient.playerDiscordUID, 
                    DISCORD_SECTION_LINE_BREAK +
                    `Playing __COYOTE: Round **${get(practiceModeOn) ? "0 (Practice)" : get(minigameCurrentRoundNum)}**__\n\n*-- Your Visible Total*: ${coyoteTotal(visibleCards)} --`
                )

                // Collect all other players' cards and images in order
                const otherCards = state.players
                    .map((owner, ownerIdx) => ({ owner, cardBase64: cardImages[ownerIdx] }))
                    .filter((entry, ownerIdx): entry is { owner: typeof entry.owner; cardBase64: string } =>
                        ownerIdx !== recipientIdx && Boolean(entry.cardBase64)
                    )

                // Send in pairs, with any odd remaining card sent by itself
                for (let i = 0; i < otherCards.length; i += 2) {
                    const first = otherCards[i]
                    const second = otherCards[i + 1]

                    if (second) {
                        await sendUserMessage(
                            recipient.playerDiscordUID,
                            `**${first.owner.display.displayName}'s** card: --- | --- **${second.owner.display.displayName}'s** card:`,
                            [
                                { name: 'card1.png', base64: first.cardBase64 },
                                { name: 'card2.png', base64: second.cardBase64 }
                            ]
                        )
                    } else {
                        await sendUserMessage(
                            recipient.playerDiscordUID,
                            `**${first.owner.display.displayName}'s** card:`,
                            [{ name: 'card.png', base64: first.cardBase64 }]
                        )
                    }
                }
            })
        )
    }

    // Determine Coyote total from a set of cards
    function coyoteTotal(cards: PlayingCard[]) : number {
        let total = 0
        let highest: number | undefined = undefined

        let doubleResult = false
        let removeMax = false

        cards.forEach(c => {
            switch(c.charOverride) {
                case "x2":
                    doubleResult = true
                    break
                case "?":
                    break // Do nothing with this card for now
                case "-Mx":
                    removeMax = true
                    break
                default:
                    total += c.values[0] // always 1 value
                    // (Compared with undefined, not just "!highest": a highest of 0 is falsy, so a later negative card would wrongly replace it)
                    if(highest === undefined || c.values[0] > highest) highest = c.values[0]
            }
        })

        // Apply special cases
        if(removeMax) total -= highest ?? 0
        if(doubleResult) total *= 2

        return total
    }

    // The current player adds to the number, then play moves on to the next player
    async function submitRaise() {
        if (state.phase !== 'playing') return

        // A positive whole number is needed. Anything else is ignored
        const raw = inputValue.trim()
        if (!/^\d+$/.test(raw)) return
        const amount = Number(raw)
        if (!Number.isSafeInteger(amount) || amount <= state.counter) return

        const mine = session
        inputValue = ''
        const increase = amount - state.counter
        state.counter = amount
        if(increase >= BIG_RAISE_AMOUNT) {
            playSoundEffect("mult", 0.8, Math.min(2.5, 0.85 + (increase / 20) + (state.counter / 200)))
            // +2 points to the player who made the big raise (the turn hasn't moved on yet)
            const raiser = playerIndexAt(state.turn)
            state.scores = state.scores.map((s, i) => i === raiser ? s + POINTS_BIG_RAISE : s)
        }
        playSoundEffect("plusmult", 0.7, Math.min(2, 1 + (state.counter / 100)))
        state.phase = 'sliding'
        state.turn += 1 // Everyone slides along (the visibleTurns window shifts)
        minigameCurrentTurnChar.set(state.players[playerIndexAt(state.turn)])

        await wait(SLIDE_MS)
        if (mine !== session) return
        state.phase = 'playing'
    }

    // The current player calls Coyote on the previous player: the cards are revealed and the real total decides who was right
    async function callCoyote() {
        if (state.phase !== 'playing' || state.turn < 1) return
        const mine = session

        const accuser = playerIndexAt(state.turn)      // The player who called Coyote
        const accused = playerIndexAt(state.turn - 1)  // The player who set the number
        state.accuserIndex = accuser

        // The input and buttons fade away (the counter stays)
        state.phase = 'revealing'
        state.shownCards = [...state.playerCards]

        playSoundEffect("arc_hit", 0.8, 1.3)
        addMusic("suspense", 30)
        await wait(1000)
        if (mine !== session) return

        // Every player's card flies up along the bottom
        state.cardsRevealed = true
        await wait(REVEAL_FLY_MS + (state.players.length - 1) * REVEAL_STAGGER_MS + AFTER_REVEAL_MS)
        if (mine !== session) return

        // The ? card slides down, and comes back up as the spare card
        const hidden = state.shownCards.flatMap((c, i) => c.charOverride === '?' ? [i] : [])
        if (hidden.length > 0) {
            state.slidingDown = hidden
            await wait(CARD_SLIDE_MS)
            if (mine !== session) return

            state.shownCards = state.shownCards.map((c, i) => hidden.includes(i) ? state.spareCard : c) // Swapped while offscreen
            state.slidingDown = []
            await wait(CARD_SLIDE_MS + AFTER_REVEAL_MS)
            if (mine !== session) return
        }

        await wait(BEFORE_TOTAL_MS)
        if (mine !== session) return

        // The real total (with the ? card already replaced). The counter slides aside and the total appears beside it
        const total = coyoteTotal(state.shownCards)
        playSoundEffect("dimension", 0.5, 2.5)
        playSoundEffect("whoosh", 1, 0.8)
        state.finalTotal = total
        await wait(TOTAL_REVEAL_MS + AFTER_TOTAL_MS)
        if (mine !== session) return

        // Scoring. Coyote is right when the number reached or went past the real total (counter >= total)
        const coyoteWasRight = state.counter >= total
        if (coyoteWasRight) playSoundEffect("win", 0.5)
        else playSoundEffect("fail", 0.5, 1.2)
        removeMusic("suspense")
        state.scores = state.scores.map((s, i) => {
            if (i === accuser) return s + (coyoteWasRight ? POINTS_ACCUSER_RIGHT : POINTS_ACCUSER_WRONG)
            if (i === accused) return s + (coyoteWasRight ? POINTS_BLUFFER_CAUGHT : POINTS_ACCUSED_SAFE)
            return s
        })

        state.phase = 'finished' // Shows the Continue button
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (state.phase !== 'finished' || closing) return
        closing = true
        removeMusic("coyote_theme")
        minigameRoundResult.set(
            state.players.map((char, i) => ({ char, score: state.scores[i], moneyChange: 0 }))
        )
        minigameCurrentTurnChar.set(undefined)
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<svelte:window bind:innerWidth={viewportWidth} />
<div class="minigame" style="--slide-ms: {SLIDE_MS}ms; --card-slide-ms: {CARD_SLIDE_MS}ms; --total-ms: {TOTAL_REVEAL_MS}ms; --reveal-gap: {REVEAL_GAP};">
    <MinigameBG />

    <div class="top-right">
        <DeckDisplay overrideDeckToShow={COYOTE_DECK} />
        <ul class="legend">
            {#each CARD_LEGEND as item}
                <li style="--c: {item.colour};">
                    <span class="symbol">{item.symbol}</span>
                    <span class="text">{item.text}</span>
                </li>
            {/each}
        </ul>
    </div>

    <!-- The players: the previous player on the left, the current player in the middle, the next sliding in from the right -->
    {#each visibleTurns as t (t)}
        {@const rel = t - state.turn}
        {@const player = state.players[(state.startOffset + t) % state.players.length]}
        <div
            class="actor"
            class:current={rel === 0}
            class:previous={rel < 0}
            style="left: {ACTOR_X[rel]}%; --glow: {player.display.iconColour};"
        >
            <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
            <svg viewBox="0 0 90 90" overflow="visible">
                <CharacterSprite charInfo={player.display} id={`coyote_actor_${t}`} />
            </svg>
            <div class="name" style="color: {player.display.iconColour};">{player.display.displayName}</div>
        </div>
    {/each}

    {#if state.phase !== 'loading'}
        <div class="centre-ui">
            <div class="numbers">
                <!-- A new element for each value, so the pop animation replays every time the number changes -->
                {#key state.counter}
                    <div class="counter">{state.counter}</div>
                {/key}

                <!-- Starts with no width. When the total is revealed it grows, which pushes the counter to the side -->
                <div
                    class="total"
                    class:shown={state.finalTotal !== null}
                    class:ok={state.finalTotal !== null && state.counter >= state.finalTotal}
                    class:bad={state.finalTotal !== null && state.counter < state.finalTotal}
                >
                    {#if state.finalTotal !== null}
                        <span class="total-value">{state.finalTotal}</span>
                    {/if}
                </div>
            </div>

            <!-- Fades away once Coyote is called (but keeps its space, so the counter doesn't move) -->
            <div class="actions" class:hidden={state.phase === 'revealing'}>
                {#if state.phase === 'finished'}
                    <button class="continue" on:click={end}>Continue</button>
                {:else}
                    <!-- novalidate stops the browser's built-in validation popup -->
                    <form class="controls" novalidate on:submit|preventDefault={submitRaise}>
                        <input
                            bind:this={inputEl}
                            bind:value={inputValue}
                            type="text"
                            inputmode="numeric"
                            autocomplete="off"
                            placeholder="Add how much?"
                            disabled={state.phase !== 'playing'}
                        />
                        <button type="submit" disabled={state.phase !== 'playing'}>Confirm</button>
                    </form>

                    <!-- The first player has nothing to call Coyote on yet -->
                    {#if state.turn > 0}
                        <button class="coyote" disabled={state.phase !== 'playing'} on:click={callCoyote}>Coyote</button>
                    {/if}
                {/if}
            </div>
        </div>
    {/if}

    <!-- Coyote: everyone's card, face up along the bottom, with the owner's name above each -->
    {#if state.cardsRevealed}
        <div class="reveal-row">
            {#each revealOrder as playerIdx, pos (playerIdx)}
                <div class="reveal-slot" style="width: {revealCardSize}px;" in:fly|global={{ y: 320, duration: REVEAL_FLY_MS, delay: pos * REVEAL_STAGGER_MS }}>
                    <!-- Every slot has this line (hidden for everyone but the accuser), so all the names and cards line up -->
                    <div class="role" class:invisible={playerIdx !== state.accuserIndex}>(Accuser)</div>
                    <div class="owner" style="color: {state.players[playerIdx].display.iconColour};">{state.players[playerIdx].display.displayName}</div>
                    <div class="reveal-card" class:down={state.slidingDown.includes(playerIdx)}>
                        <PlayingCardDisplay card={state.shownCards[playerIdx]} size={revealCardSize} />
                    </div>
                </div>
            {/each}
        </div>
    {/if}

    <!-- Shown while the cards are being dealt and sent -->
    {#if state.phase === 'loading'}
        <div class="loading">
            <div class="spinner"></div>
            <div class="loading-text">Dealing cards...</div>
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

    .top-right {
        position: absolute;
        z-index: 3;
        top: 1rem;
        right: 1rem;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 0.6rem;
    }

    .legend {
        list-style: none;
        margin: 0;
        padding: 0.6rem 0.8rem;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        max-width: 20rem;
        background: rgba(0, 0, 0, 0.45);
        border: 2px solid rgba(255, 255, 255, 0.25);
        border-radius: 10px;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 0.95rem;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
        pointer-events: none; /* Never gets in the way of clicks */
    }

    .legend li {
        display: grid;
        grid-template-columns: 3.2rem 1fr; /* Symbols share one column width, so the descriptions line up */
        align-items: center;
        gap: 0.6rem;
    }

    .symbol {
        padding: 0.1rem 0.3rem;
        text-align: center;
        font-weight: bold;
        color: var(--c);
        background: rgba(0, 0, 0, 0.35);
        border: 2px solid var(--c);
        border-radius: 6px;
    }

    /* -- Players -- */
    .actor {
        position: absolute;
        z-index: 1;
        top: 27%;
        width: clamp(80px, 14vw, 170px);
        transform: translate(-50%, -50%);
        opacity: 0.55;
        transition: left var(--slide-ms) ease-in-out, opacity var(--slide-ms) ease-in-out;
    }

    .actor.current {
        opacity: 1;
        z-index: 2;
    }

    .actor svg {
        display: block;
        width: 100%;
        aspect-ratio: 1;
        filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));
        transition: filter 0.4s ease;
    }

    .actor.current svg {
        filter: drop-shadow(0 0 10px var(--glow)) drop-shadow(0 0 22px var(--glow));
    }

    .name {
        position: absolute;
        top: 100%;
        left: 50%;
        transform: translateX(-50%);
        margin-top: 0.2rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.3rem;
        font-weight: bold;
        white-space: nowrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.9);
    }

    /* -- The number and the controls -- */
    .centre-ui {
        position: absolute;
        z-index: 1;
        left: 50%;
        top: 58%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.2rem;
    }

    /* The counter and, once Coyote has been called, the real total beside it */
    .numbers {
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .counter,
    .total {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: clamp(5rem, 19vh, 12rem);
        font-weight: bold;
        line-height: 1;
        text-shadow: 4px 4px 12px rgba(0, 0, 0, 0.7);
    }

    .counter {
        animation: pop 0.4s ease-out;
    }

    .total {
        max-width: 0;
        margin-left: 0;
        padding: 0;
        box-sizing: content-box;
        overflow: hidden;
        white-space: nowrap;
        opacity: 0;
        transition: max-width var(--total-ms) ease-in-out, margin-left var(--total-ms) ease-in-out,
                    padding var(--total-ms) ease-in-out, opacity var(--total-ms) ease-in-out;
    }

    .total.shown {
        max-width: 3.6em;
        margin-left: 0.5em;
        padding: 0 0.15em; /* Keeps the text shadow from being clipped */
        opacity: 1;
    }

    /* Green when the number reached the real total, faded red when it fell short */
    .total.ok {
        color: #5fd07a;
    }

    .total.bad {
        color: rgba(255, 99, 99, 0.6);
    }

    .total-value {
        display: inline-block;
        animation: pop 0.5s ease-out;
    }

    .actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.2rem;
        min-height: 9rem; /* Keeps the same space whether it holds the input, the Coyote button or Continue */
        transition: opacity 0.4s ease;
    }

    .actions.hidden {
        visibility: hidden;
        opacity: 0;
    }

    .continue {
        padding: 0.8rem 3rem;
        font-size: 1.8rem;
        font-weight: bold;
        border-radius: 0.8rem;
        background: white;
        color: black;
    }

    /* -- The reveal -- */
    .reveal-row {
        position: absolute;
        z-index: 3;
        left: 50%;
        bottom: 2.5%;
        transform: translateX(-50%);
        display: flex;
        flex-wrap: nowrap; /* Always one row */
        justify-content: center;
        gap: calc(var(--reveal-gap) * 1px);
    }

    .reveal-slot {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.3rem;
    }

    /* Long names are cut off rather than widening the slot */
    .owner,
    .role {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        text-align: center;
    }

    .role {
        margin-bottom: -0.3rem; /* Sits tight against the name below it */
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 0.8rem;
        color: #ff9d8a;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.9);
    }

    .role.invisible {
        visibility: hidden;
    }

    .owner {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1rem;
        font-weight: bold;
        white-space: nowrap;
        text-shadow: 1px 1px 1px rgba(0, 0, 0, 0.9);
    }

    .reveal-card {
        transition: transform var(--card-slide-ms) ease-in-out;
    }

    /* Far enough to be off the bottom of the screen */
    .reveal-card.down {
        transform: translateY(70vh);
    }

    @keyframes pop {
        0%   { transform: scale(1.35); }
        100% { transform: scale(1); }
    }

    .controls {
        display: flex;
        gap: 0.5rem;
    }

    input {
        width: 14rem;
        padding: 0.5rem 0.75rem;
        font-size: 1.3rem;
        text-align: center;
        border-radius: 0.5rem;
        border: 2px solid rgba(255, 255, 255, 0.5);
        background: rgba(0, 0, 0, 0.4);
        color: white;
    }

    input:disabled {
        opacity: 0.6;
    }

    button {
        padding: 0.5rem 1.2rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.2rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .coyote {
        padding: 0.8rem 3rem;
        font-size: 2rem;
        font-weight: bold;
        border-radius: 0.8rem;
        background: #d6453d;
        color: white;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
    }

    /* -- Loading screen -- */
    .loading {
        position: absolute;
        inset: 0;
        z-index: 10;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1.2rem;
        background: rgba(0, 0, 0, 0.8);
    }

    .loading-text {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 2rem;
        font-weight: bold;
    }

    .spinner {
        width: 3.5rem;
        height: 3.5rem;
        border: 5px solid rgba(255, 255, 255, 0.25);
        border-top-color: white;
        border-radius: 50%;
        animation: spin 0.9s linear infinite;
    }

    @keyframes spin {
        to { transform: rotate(360deg); }
    }
</style>