<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import { fade, fly } from 'svelte/transition'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import PlayingCardDisplay from '../minigame-components/PlayingCardDisplay.svelte';
    import DeckDisplay from '../minigame-components/DeckDisplay.svelte';
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, playingCardDeck } from '../../store/store'
    import { randomShuffleList } from '../../helpers/rng';
    import { formatMessage } from '../../helpers/msg-html-formatter';
    import { playingCardToBase64 } from '../../helpers/minigame-utils';
    import { compareHandResults, findBestHandFromLargerCardSet, POKER_HANDS, type HandResult, type PokerHandRef } from '../../helpers/play-card-utils'; // Adjust the path if these live elsewhere
    import { sendUserMessage, DISCORD_SECTION_LINE_BREAK } from '../../helpers/discord/discord-utils';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import type { GameCharacter, PlayingCard, PokerHand } from '../../types/types';
    import { addMusic, removeMusic } from '../../helpers/music';

    // -- Config --
    const STARTING_POINTS = 100
    const SMALL_BLIND = 2
    const BIG_BLIND = 4
    const HANDS_PER_PLAYER = 2          // Everyone is the small blind this many times, so there are players * 2 hands in total
    const BUST_REFILL = 50              // Given to a player who runs out of points...
    const STRIKE_PENALTY = 100          // ...and each strike takes this many points off their final score
    const SUBTRACT_STARTING_POINTS = false // true: the final score is the change from the starting 100 (so it can be negative)

    const HOLE_CARD_IMAGE_SIZE = 75     // Card width in the Discord images

    const FLIP_STEP_MS = 450            // Between each card of the flop flipping
    const STREET_PAUSE_MS = 900         // After community cards are flipped
    const SHOWDOWN_STEP_MS = 1100       // Between each player's cards being revealed
    const AFTER_SHOWDOWN_MS = 1200      // Last cards revealed, then the winners

    // Hand types the players can see, strongest first. Rainbow hands only show when the deck has more than 4 suits
    const handList = Object.values(POKER_HANDS) as PokerHand[]
    const handByRef = POKER_HANDS as Record<string, PokerHand>
    const isRainbowHand = (hand: PokerHand) => /rainbow/i.test(hand.ref) || /rainbow/i.test(hand.info.name)
    $: suitCount = new Set($playingCardDeck.map(c => c.suit)).size
    $: visibleHands = [...(suitCount > 4 ? handList : handList.filter(h => !isRainbowHand(h)))].reverse()

    // The hand name with any formatting stripped, for Discord
    const plainHandName = (ref: PokerHandRef) => String(handByRef[ref]?.info.name ?? ref).replace(/<[^>]*>/g, '')

    // -- State --
    // 'loading' while cards are being dealt and sent out, 'revealing' while the game is flipping cards (no input),
    // 'betting' while the gamemaster enters the current player's action, 'handOver' once a hand has been settled
    type Phase = 'loading' | 'betting' | 'revealing' | 'handOver' | 'finished'
    type Street = 'preflop' | 'flop' | 'turn' | 'river'
    type Evaluation = HandResult

    type Seat = {
        char: GameCharacter
        stack: number           // Points left to bet
        strikes: number         // Times they've run out of points
        hole: PlayingCard[]
        folded: boolean
        bet: number             // Put in during this betting round
        committed: number       // Put in during this hand (the pot is the total of these)
        acted: boolean          // Acted since the last raise
        showCards: boolean      // Cards turned face up (at showdown)
        handRef: PokerHandRef | null // Their final hand, shown at showdown
        won: number             // Points won from the last hand
    }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]    // The human players (bots are left out)
        seats: Seat[]
        handIndex: number           // 0-based. Which hand of players * HANDS_PER_PLAYER this is
        totalHands: number
        smallBlind: number          // Seat index. Moves one seat on each hand
        street: Street
        community: PlayingCard[]    // All five are dealt at the start, and flipped over as the hand goes on
        revealed: number            // How many community cards are face up
        currentBet: number          // The bet everyone needs to match this round
        lastRaise: number           // Size of the last raise, which is also the smallest raise allowed
        actor: number               // Seat index of whose action it is
        message: string
        summary: string[]           // What happened in the last hand
        dmFailed: string[]          // Players who couldn't be sent their cards
    }

    function createInitialState(): ThisGameState {
        const players = get(minigamePlayers).filter(c => c.player == true) // no bots
        return {
            phase: 'loading',
            players,
            seats: players.map(char => ({
                char, stack: STARTING_POINTS, strikes: 0, hole: [], folded: false, bet: 0, committed: 0,
                acted: false, showCards: false, handRef: null, won: 0
            })),
            handIndex: 0,
            totalHands: players.length * HANDS_PER_PLAYER,
            smallBlind: 0,
            street: 'preflop',
            community: [],
            revealed: 0,
            currentBet: 0,
            lastRaise: BIG_BLIND,
            actor: 0,
            message: '',
            summary: [],
            dmFailed: []
        }
    }

    let state: ThisGameState = createInitialState()
    let raiseValue = BIG_BLIND * 2
    let closing = false // Stops a double-click on Continue from calling end() twice
    let destroyed = false // Stops the game sequence once the minigame is gone

    // The seat whose turn it is, and what they can do
    $: seat = state.phase === 'betting' ? state.seats[state.actor] : undefined
    $: toCall = seat ? Math.max(0, state.currentBet - seat.bet) : 0
    $: allInTo = seat ? seat.bet + seat.stack : 0
    $: othersCanRespond = state.seats.some((s, i) => i !== state.actor && !s.folded && s.stack > 0)
    $: canRaise = !!seat && othersCanRespond && allInTo > state.currentBet
    $: raiseMin = Math.min(state.currentBet + state.lastRaise, allInTo)
    $: raiseMax = allInTo
    // The dial goes back to the smallest raise whenever it's a new player's turn or the bet changes
    $: raiseKey = `${state.handIndex}:${state.street}:${state.actor}:${state.currentBet}`
    $: if (raiseKey) raiseValue = raiseMin

    $: pot = state.seats.reduce((sum, s) => sum + s.committed, 0)
    $: cardSize = state.seats.length <= 6 ? 50 : state.seats.length <= 8 ? 44 : 38
    $: standings = state.phase === 'finished'
        ? state.seats
            .map(s => ({ seat: s, final: finalScore(s) }))
            .sort((a, b) => b.final - a.final)
        : []

    const finalScore = (s: Seat) => s.stack - s.strikes * STRIKE_PENALTY - (SUBTRACT_STARTING_POINTS ? STARTING_POINTS : 0)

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
        addMusic("poker_theme", 20)

        if (state.players.length < 2) {
            // Poker needs at least two players
            state.phase = 'finished'
            end()
            return
        }
        run(startHand)
    }

    // ---- Helpers --------------------------------------------------------
    // Thrown by wait() when the minigame has been closed, which unwinds the whole sequence in one go
    class Cancelled extends Error {}

    async function wait(ms: number): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, ms))
        if (destroyed) throw new Cancelled()
    }

    // Runs one of the async steps, ignoring the cancellation when the minigame is closed
    function run(step: () => Promise<void>) {
        step().catch(err => {
            if (!(err instanceof Cancelled)) console.error('[Poker] Game sequence failed:', err)
        })
    }

    const nameOf = (i: number) => state.seats[i].char.display.displayName
    const ordinalSeat = (i: number) => (i + state.seats.length) % state.seats.length

    // Positions seats evenly round an oval, starting at the top and going clockwise
    function seatPosition(i: number, count: number) {
        const angle = -Math.PI / 2 + (2 * Math.PI * i) / count
        return { x: 50 + 43 * Math.cos(angle), y: 50 + 38 * Math.sin(angle) }
    }

    // ---- Dealing --------------------------------------------------------
    async function startHand() {
        state.phase = 'loading'
        const n = state.seats.length
        state.smallBlind = state.handIndex % n // Over the whole game everyone is the small blind twice
        const bigBlind = (state.smallBlind + 1) % n

        // Shuffle the shared deck (copied, so it's never changed) and deal two cards to each player, then the five community cards
        const needed = n * 2 + 5
        let deck: PlayingCard[] = randomShuffleList(get(playingCardDeck))
        while (deck.length < needed) deck = [...deck, ...randomShuffleList(get(playingCardDeck))]

        state.seats = state.seats.map(s => ({
            ...s, hole: [deck.pop() as PlayingCard, deck.pop() as PlayingCard],
            folded: false, bet: 0, committed: 0, acted: false, showCards: false, handRef: null, won: 0
        }))
        state.community = Array.from({ length: 5 }, () => deck.pop() as PlayingCard)
        state.revealed = 0
        state.street = 'preflop'
        state.summary = []
        state.message = 'Dealing cards...'

        // Blinds
        state.currentBet = BIG_BLIND
        state.lastRaise = BIG_BLIND
        pay(state.smallBlind, SMALL_BLIND)
        pay(bigBlind, BIG_BLIND)
        state.seats = state.seats
        playSoundEffect("card_shuffle", 1, 1)

        await sendHoleCards()
        if (destroyed) throw new Cancelled()

        // The first to act is the player after the big blind
        state.actor = bigBlind
        await advance()
    }

    // Both of each player's cards go in one Discord message
    async function sendHoleCards() {
        const failed: string[] = []
        const n = state.seats.length
        const bigBlind = (state.smallBlind + 1) % n

        await Promise.all(state.seats.map(async (s, i) => {
            const uid = s.char.playerDiscordUID
            if (!uid) {
                failed.push(s.char.display.displayName)
                return
            }
            try {
                const [a, b] = await Promise.all(s.hole.map(card => playingCardToBase64(card, HOLE_CARD_IMAGE_SIZE)))
                const role = i === state.smallBlind ? `You are the **small blind** (${SMALL_BLIND}).\n`
                    : i === bigBlind ? `You are the **big blind** (${BIG_BLIND}).\n`
                    : ''
                await sendUserMessage(
                    uid,
                    DISCORD_SECTION_LINE_BREAK +
                    `__Dealing for Poker: Hand **${state.handIndex + 1}** of ${state.totalHands}__\n\n` +
                    role + `Your current points: **${s.stack + s.bet}**\nYour cards for this hand:`,
                    [{ name: 'card1.png', base64: a }, { name: 'card2.png', base64: b }]
                )
            } catch (err) {
                console.error(`[Poker] Failed to send cards to ${uid}:`, err)
                failed.push(s.char.display.displayName)
            }
        }))

        state.dmFailed = failed
    }

    // After community cards are flipped, everyone still in the hand is told their best hand: the exact one that will be
    // used at showdown
    async function sendBestHands(label: string) {
        await Promise.all(state.seats.map(async s => {
            const uid = s.char.playerDiscordUID
            if (!uid || s.folded) return
            try {
                const best = bestHandFor(s)
                await sendUserMessage(
                    uid,
                    `---\n` + 
                    `**Hand ${state.handIndex + 1}, ${label} (${state.revealed} cards):**\n\n` +
                    `Your best hand right now: **${plainHandName(best.hand)}**`
                )
            } catch (err) {
                console.error(`[Poker] Failed to send best hand to ${uid}:`, err)
            }
        }))
    }

    // A player's hole cards and the community cards that are face up
    function bestHandFor(s: Seat): Evaluation {
        return findBestHandFromLargerCardSet([...s.hole, ...state.community.slice(0, state.revealed)])
    }

    // ---- Betting --------------------------------------------------------
    // Moves points from a player's stack into the pot (never more than they have)
    function pay(i: number, amount: number) {
        const s = state.seats[i]
        const paid = Math.max(0, Math.min(amount, s.stack))
        s.stack -= paid
        s.bet += paid
        s.committed += paid
    }

    // The next player (after the current one) who still has to act: they haven't acted since the last raise, or haven't
    // matched the bet. Returns -1 once the betting round is over
    function findNextActor(): number {
        const n = state.seats.length
        const canAct = state.seats.filter(s => !s.folded && s.stack > 0)
        if (canAct.length === 0) return -1
        // Only one player can still bet, so there's nobody to bet against once they've matched
        if (canAct.length === 1 && canAct[0].bet >= state.currentBet) return -1

        for (let k = 1; k <= n; k++) {
            const i = (state.actor + k) % n
            const s = state.seats[i]
            if (!s.folded && s.stack > 0 && (!s.acted || s.bet < state.currentBet)) return i
        }
        return -1
    }

    // Called after every action: moves on to the next player, the next card(s), or the end of the hand
    async function advance() {
        if (state.seats.filter(s => !s.folded).length === 1) {
            await settleHand(false)
            return
        }

        const next = findNextActor()
        if (next !== -1) {
            state.actor = next
            state.message = `${nameOf(next)} to act`
            state.phase = 'betting'
            return
        }
        await endStreet()
    }

    // Betting for this round is done: flip the next cards (or go to showdown)
    async function endStreet() {
        state.phase = 'revealing'
        state.seats.forEach(s => { s.bet = 0; s.acted = false })
        state.seats = state.seats
        state.currentBet = 0
        state.lastRaise = BIG_BLIND

        if (state.street === 'river') {
            await settleHand(true)
            return
        }
        await revealStreet()

        // If everyone left is all-in (or all but one is), there's no more betting: the rest of the cards just flip over
        if (state.seats.filter(s => !s.folded && s.stack > 0).length < 2) {
            await endStreet()
            return
        }

        // After the first round, the player after the dealer (the small blind) starts each round
        state.actor = ordinalSeat(state.smallBlind - 1)
        await advance()
    }

    async function revealStreet() {
        if (state.street === 'preflop') {
            state.street = 'flop'
            for (let i = 1; i <= 3; i++) {
                state.revealed = i
                playSoundEffect("card_flip", 0.5, 0.9 + 0.08 * i)
                await wait(FLIP_STEP_MS)
            }
            state.message = 'The flop'
        } else if (state.street === 'flop') {
            state.street = 'turn'
            state.revealed = 4
            playSoundEffect("card_flip", 0.5, 1.2)
            state.message = 'The turn'
        } else {
            state.street = 'river'
            state.revealed = 5
            playSoundEffect("card_flip", 0.5, 1.2)
            state.message = 'The river'
        }

        const label = state.street === 'flop' ? 'the flop' : state.street === 'turn' ? 'the turn' : 'the river'
        await Promise.all([sendBestHands(label), wait(STREET_PAUSE_MS)])
        if (destroyed) throw new Cancelled()
    }

    // Button handlers (the gamemaster enters what the current player does)
    function actFold() {
        if (state.phase !== 'betting') return
        const i = state.actor
        state.seats[i].folded = true
        state.seats[i].acted = true
        state.message = `${nameOf(i)} folds.`
        playSoundEffect("char_died", 0.4, 1.1)
        finishAction()
    }

    // Check if there's nothing to match, otherwise call (all-in if they don't have enough)
    function actCheckOrCall() {
        if (state.phase !== 'betting') return
        const i = state.actor
        const s = state.seats[i]
        const owed = Math.max(0, state.currentBet - s.bet)
        pay(i, owed)
        s.acted = true
        state.message = owed === 0 ? `${nameOf(i)} checks.`
            : s.stack === 0 ? `${nameOf(i)} calls and is all-in (${owed}).`
            : `${nameOf(i)} calls ${owed}.`
        playSoundEffect("select", 0.5, owed === 0 ? 0.8 : 1)
        finishAction()
    }

    function clampRaise() {
        const typed = Number(raiseValue)
        raiseValue = Math.round(Math.min(raiseMax, Math.max(raiseMin, Number.isFinite(typed) ? typed : raiseMin)))
    }

    function actRaise() {
        if (state.phase !== 'betting' || !canRaise) return
        clampRaise()
        const i = state.actor
        const s = state.seats[i]
        const target = raiseValue
        pay(i, target - s.bet)

        // A raise of less than the minimum (only possible all-in) doesn't change the minimum raise
        const increase = s.bet - state.currentBet
        if (increase >= state.lastRaise) state.lastRaise = increase
        state.currentBet = s.bet

        // Everyone else now has to respond to the raise
        state.seats.forEach((other, j) => { if (j !== i) other.acted = false })
        s.acted = true
        state.message = s.stack === 0
            ? `${nameOf(i)} raises to ${s.bet} and is all-in!`
            : `${nameOf(i)} raises to ${s.bet}.`
        playSoundEffect("select", 0.6, 1.3)
        finishAction()
    }

    function finishAction() {
        state.seats = state.seats
        state.phase = 'revealing' // No more input until the next player is up
        run(advance)
    }

    // ---- Settling a hand ------------------------------------------------
    // Works out who wins what. With a showdown the cards are turned over one by one first. Otherwise everyone else folded
    async function settleHand(showdown: boolean) {
        state.phase = 'revealing'
        const n = state.seats.length
        const live = state.seats.map((s, i) => i).filter(i => !state.seats[i].folded)
        const evals: Record<number, Evaluation> = {}
        const winnings = state.seats.map(() => 0)

        if (!showdown) {
            winnings[live[0]] = state.seats.reduce((sum, s) => sum + s.committed, 0) // (the `pot` value above may not have updated yet)
        } else {
            state.message = 'Showdown!'
            for (const i of live) evals[i] = bestHandFor(state.seats[i])

            for (const i of live) {
                state.seats[i].showCards = true
                state.seats[i].handRef = evals[i].hand
                state.seats = state.seats
                playSoundEffect("balatrohit", 0.5, 1)
                await wait(SHOWDOWN_STEP_MS)
            }
            await wait(AFTER_SHOWDOWN_MS)

            distributePots(evals).forEach((amount, i) => { winnings[i] = amount })
        }

        // Pay out
        const summary: string[] = []
        state.seats.forEach((s, i) => {
            s.stack += winnings[i]
            s.won = winnings[i]
        })
        const winners = winnings.map((w, i) => i).filter(i => winnings[i] > 0)
        if (!showdown) {
            summary.push(`${nameOf(live[0])} wins ${winnings[live[0]]}. Everyone else folded.`)
        } else {
            for (const i of winners) {
                summary.push(`${nameOf(i)} wins ${winnings[i]} with ${plainHandName(evals[i].hand)}.`)
            }
        }

        // Anyone who ran out of points gets 50 more, and a strike that costs them 50 at the end
        state.seats.forEach((s, i) => {
            if (s.stack <= 0) {
                s.stack = BUST_REFILL
                s.strikes += 1
                summary.push(`${nameOf(i)} ran out of points! +${BUST_REFILL} points, and a strike (-${STRIKE_PENALTY} at the end).`)
            }
        })

        state.seats = state.seats
        state.summary = summary
        state.message = ''
        playSoundEffect("win", 0.4, 1.2)
        state.phase = 'handOver'
    }

    // Splits the pot into layers, so a player who's all-in for less can only win what they were able to match.
    // Each layer goes to the best hand among the players still in it. A tie splits the layer evenly
    function distributePots(evals: Record<number, Evaluation>): number[] {
        const n = state.seats.length
        const winnings = state.seats.map(() => 0)
        const contributions = state.seats.map(s => s.committed)
        const levels = [...new Set(state.seats.filter(s => !s.folded && s.committed > 0).map(s => s.committed))]
            .sort((a, b) => a - b)

        let previous = 0
        levels.forEach((level, k) => {
            // The top layer also takes anything above it (e.g. a folded player's extra bet)
            const cap = k === levels.length - 1 ? Infinity : level
            const layer = contributions.reduce((sum, c) => sum + Math.max(0, Math.min(c, cap) - previous), 0)
            previous = level

            const eligible = state.seats.map((s, i) => i).filter(i => !state.seats[i].folded && contributions[i] >= level)
            if (eligible.length === 0 || layer === 0) return

            // Better hand type wins. The same type is decided by comparing the ranks one at a time (see compareHandResults)
            let best = eligible[0]
            for (const i of eligible) if (compareHandResults(evals[i], evals[best]) > 0) best = i
            const winners = eligible
                .filter(i => compareHandResults(evals[i], evals[best]) === 0)
                .sort((a, b) => ((a - state.smallBlind + n) % n) - ((b - state.smallBlind + n) % n))

            // Points are whole numbers: any left over go to the winners in seat order, starting from the small blind
            const share = Math.floor(layer / winners.length)
            const remainder = layer % winners.length
            winners.forEach((w, j) => { winnings[w] += share + (j < remainder ? 1 : 0) })
        })
        return winnings
    }

    // The gamemaster moves on from the summary of a hand
    function nextHand() {
        if (state.phase !== 'handOver') return
        if (state.handIndex + 1 >= state.totalHands) {
            state.phase = 'finished'
            state.message = ''
            return
        }
        state.handIndex += 1
        run(startHand)
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (closing) return
        if (state.players.length >= 2 && state.phase !== 'finished') return
        closing = true
        removeMusic("poker_theme")
        minigameRoundResult.set(
            state.seats.map(s => ({ char: s.char, score: finalScore(s), moneyChange: 0 }))
        )
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />

    <!-- Top left: which hand this is -->
    <div class="hand-counter">
        <div class="hand-number">Hand {Math.min(state.handIndex + 1, state.totalHands)} / {state.totalHands}</div>
        {#if state.seats.length > 0}
            <div class="blinds">Small blind: {nameOf(state.smallBlind)}</div>
        {/if}
    </div>

    <!-- Top right: the deck button -->
    <div class="top-right">
        <DeckDisplay />
    </div>

    <!-- Left: what beats what, strongest first -->
    <div class="rankings">
        <div class="rankings-title">Hand rankings</div>
        <div class="rankings-list">
            {#each visibleHands as hand}
                <div class="ranking-row">
                    <div class="ranking-name">{@html formatMessage(hand.info.name)}</div>
                    <div class="ranking-desc">{@html formatMessage(hand.info.description)}</div>
                </div>
            {/each}
        </div>
    </div>

    {#if state.dmFailed.length > 0}
        <div class="warning">⚠ Couldn't message: {state.dmFailed.join(', ')}</div>
    {/if}

    <!-- The table: players in a circle, the pot and community cards in the middle -->
    <div class="table">
        <div class="centre">
            <div class="pot">Pot: {pot}</div>
            <div class="community">
                {#each Array(5) as _, i}
                    {@const card = state.community[i]}
                    <div class="community-slot">
                        {#if card}
                            {#key state.revealed > i}
                                <div class:flip-in={state.revealed > i}>
                                    <PlayingCardDisplay {card} flipped={state.revealed <= i} size={78} rotation={0} />
                                </div>
                            {/key}
                        {/if}
                    </div>
                {/each}
            </div>

            {#if state.phase === 'handOver'}
                <div class="summary" in:fade={{ duration: 250 }}>
                    {#each state.summary as line}
                        <div>{line}</div>
                    {/each}
                    <button class="btn" on:click={nextHand}>
                        {state.handIndex + 1 >= state.totalHands ? 'Final results' : 'Next hand'}
                    </button>
                </div>
            {:else}
                <div class="message">{@html formatMessage(state.message)}</div>
            {/if}
        </div>

        {#each state.seats as s, i (s.char.charId)}
            {@const pos = seatPosition(i, state.seats.length)}
            <div
                class="seat"
                class:active={state.phase === 'betting' && state.actor === i}
                class:folded={s.folded}
                style="left: {pos.x}%; top: {pos.y}%;"
            >
                <div class="badges">
                    {#if i === state.smallBlind}<span class="badge sb">SB</span>{/if}
                    {#if i === (state.smallBlind + 1) % state.seats.length}<span class="badge bb">BB</span>{/if}
                </div>
                <svg class="seat-sprite" viewBox="0 0 90 90" overflow="visible">
                    <CharacterSprite charInfo={s.char.display} id={`poker_seat_${s.char.charId}`} />
                </svg>
                <div class="seat-name" style="color: {s.char.display.iconColour};">{s.char.display.displayName}</div>
                <div class="seat-stack">
                    {s.stack} pts
                    {#if s.strikes > 0}
                        <span class="strikes" title="-{STRIKE_PENALTY} points each at the end">{'✗'.repeat(s.strikes)}</span>
                    {/if}
                </div>
                <div class="seat-bet">{s.bet > 0 ? `Bet ${s.bet}` : ''}</div>

                <div class="seat-cards">
                    {#each s.hole as card}
                        <PlayingCardDisplay {card} flipped={!s.showCards} size={cardSize} rotation={0} />
                    {/each}
                </div>

                <div class="seat-extra">
                    {#if s.handRef}
                        <span class="seat-hand">{@html formatMessage(handByRef[s.handRef]?.info.name ?? s.handRef)}</span>
                    {/if}
                    {#if state.phase === 'handOver' && s.won > 0}
                        <span class="won" in:fly={{ y: 10, duration: 300 }}>+{s.won}</span>
                    {/if}
                </div>
            </div>
        {/each}
    </div>

    <!-- The gamemaster enters what the current player does -->
    {#if state.phase === 'betting' && seat}
        <div class="controls">
            <div class="controls-title">
                <span style="color: {seat.char.display.iconColour};">{seat.char.display.displayName}</span>'s action
                <span class="controls-info">· {seat.stack} pts left · {toCall > 0 ? `${Math.min(toCall, seat.stack)} to call` : 'nothing to call'}</span>
            </div>

            <div class="control-row">
                <button class="btn fold" on:click={actFold}>Fold</button>

                <button class="btn check" on:click={actCheckOrCall}>
                    {#if toCall === 0}Check
                    {:else if toCall >= seat.stack}All-in ({seat.stack})
                    {:else}Call {toCall}{/if}
                </button>

                <div class="raise-column">
                    <button class="btn raise" disabled={!canRaise} on:click={actRaise}>
                        Raise to {canRaise ? raiseValue : '-'}
                    </button>
                    <div class="dial-row">
                        <input
                            class="dial"
                            type="range"
                            min={raiseMin}
                            max={raiseMax}
                            step="1"
                            disabled={!canRaise || raiseMin >= raiseMax}
                            bind:value={raiseValue}
                        />
                        <input
                            class="amount"
                            step="1"
                            type="number"
                            min={raiseMin}
                            max={raiseMax}
                            disabled={!canRaise}
                            bind:value={raiseValue}
                            on:change={clampRaise}
                        />
                        <button class="btn small" disabled={!canRaise} on:click={() => (raiseValue = raiseMax)}>All-in</button>
                    </div>
                </div>
            </div>
        </div>
    {/if}

    <!-- Final standings -->
    {#if state.phase === 'finished' && state.seats.length >= 2}
        <div class="backdrop" in:fade={{ duration: 300 }}>
            <div class="final">
                <div class="final-title">Final scores</div>
                {#each standings as row, rank}
                    <div class="final-row">
                        <span class="final-rank">{rank + 1}.</span>
                        <span class="final-name" style="color: {row.seat.char.display.iconColour};">{row.seat.char.display.displayName}</span>
                        <span class="final-detail">
                            {row.seat.stack} pts{row.seat.strikes > 0 ? ` - ${row.seat.strikes * STRIKE_PENALTY} (${row.seat.strikes} strike${row.seat.strikes === 1 ? '' : 's'})` : ''}
                        </span>
                        <span class="final-score">{row.final}</span>
                    </div>
                {/each}
                <button class="btn" on:click={end}>Continue</button>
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
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .btn {
        padding: 0.5rem 1.1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.15rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    .btn:disabled {
        opacity: 0.45;
        cursor: default;
    }

    .btn.small {
        padding: 0.25rem 0.6rem;
        font-size: 0.9rem;
    }

    /* -- Top corners -- */
    .hand-counter {
        position: absolute;
        z-index: 3;
        top: 1rem;
        left: 1.5vw;
    }

    .hand-number {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.8rem;
        font-weight: bold;
    }

    .blinds {
        font-size: 0.95rem;
        opacity: 0.85;
    }

    .top-right {
        position: absolute;
        z-index: 3;
        top: 1rem;
        right: 1rem;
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

    /* -- Hand rankings -- */
    .rankings {
        position: absolute;
        z-index: 2;
        left: 1.5vw;
        top: 9%;
        width: min(14vw, 14rem);
        display: flex;
        flex-direction: column;
        padding: 0.6rem 0.8rem;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.5);
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-radius: 0.75rem;
    }

    .rankings-title {
        margin-bottom: 0.4rem;
        font-weight: bold;
        font-size: 1.05rem;
    }

    .rankings-list {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }

    .ranking-name {
        font-weight: bold;
        font-size: 0.9rem;
        line-height: 1.1;
    }

    .ranking-desc {
        font-size: 0.7rem;
        line-height: 1.15;
        opacity: 0.75;
    }

    /* -- Table -- */
    .table {
        position: absolute;
        z-index: 1;
        left: 60%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: min(60vw, 150vh);
        height: 76vh;
    }

    .centre {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.6rem;
        width: min(36vw, 30rem);
    }

    .pot {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.8rem;
        font-weight: bold;
        color: #ffd35c;
    }

    .community {
        display: flex;
        gap: 0.4rem;
    }

    .community-slot {
        text-shadow: none; /* The card display inherits the text shadow otherwise */
        width: 78px;
        height: calc(78px * 1.4);
        border: 2px dashed rgba(255, 255, 255, 0.2);
        border-radius: 8px;
        box-sizing: border-box;
    }

    /* A community card flipping over */
    .flip-in {
        animation: flip-in 0.45s ease-out;
    }

    @keyframes flip-in {
        from { transform: rotateY(90deg); }
        to { transform: rotateY(0deg); }
    }

    .message {
        min-height: 1.5rem;
        font-size: 1.2rem;
        font-weight: bold;
        text-align: center;
    }

    .summary {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.3rem;
        text-align: center;
        font-size: 1.05rem;
        font-weight: bold;
    }

    .summary .btn {
        margin-top: 0.4rem;
        background: #ffd35c;
    }

    /* -- Seats -- */
    .seat {
        position: absolute;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.1rem;
        min-width: 7rem;
        padding: 0.3rem 0.5rem;
        border: 2px solid transparent;
        border-radius: 0.7rem;
        transition: border-color 0.3s ease, box-shadow 0.3s ease, opacity 0.3s ease;
    }

    .seat.active {
        border-color: #ffd35c;
        box-shadow: 0 0 16px rgba(255, 211, 92, 0.7);
        background: rgba(0, 0, 0, 0.35);
    }

    .seat.folded {
        opacity: 0.4;
    }

    .badges {
        position: absolute;
        top: -0.2rem;
        right: 0.2rem;
        display: flex;
        gap: 0.2rem;
    }

    .badge {
        padding: 0 0.35rem;
        font-size: 0.75rem;
        font-weight: bold;
        border-radius: 0.6rem;
        color: black;
        text-shadow: none;
    }

    .badge.sb {
        background: #8fd3ff;
    }

    .badge.bb {
        background: #ffb36b;
    }

    .seat-sprite {
        display: block;
        width: clamp(34px, 6.5vh, 64px);
        aspect-ratio: 1;
        filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
    }

    .seat-name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: bold;
        font-size: 1rem;
        white-space: nowrap;
    }

    .seat-stack {
        font-size: 0.9rem;
        font-weight: bold;
    }

    .strikes {
        margin-left: 0.2rem;
        font-size: 1rem;
        color: #ff3b3b;
        letter-spacing: 0.05em;
    }

    .seat-bet {
        min-height: 1.1rem;
        font-size: 0.85rem;
        color: #8fd3ff;
    }

    .seat-cards {
        text-shadow: none; /* The card display inherits the text shadow otherwise */
        display: flex;
        gap: 4px;
        min-height: 3rem;
    }

    .seat-extra {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-height: 1.3rem;
        font-size: 0.8rem;
        font-weight: bold;
    }

    .seat-hand {
        color: #ffd35c;
    }

    .won {
        font-size: 1.1rem;
        color: #7dff9a;
    }

    /* -- Controls -- */
    .controls {
        position: absolute;
        z-index: 3;
        left: 1.5vw;
        bottom: 1.5%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        padding: 0.7rem 1.2rem;
        background: rgba(0, 0, 0, 0.55);
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-radius: 0.8rem;
    }

    .controls-title {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.2rem;
        font-weight: bold;
    }

    .controls-info {
        font-family: sans-serif;
        font-size: 0.9rem;
        font-weight: normal;
        opacity: 0.85;
    }

    .control-row {
        display: flex;
        align-items: flex-start;
        gap: 0.8rem;
    }

    .btn.fold {
        background: #ff6b6b;
    }

    .btn.check {
        background: #7dd3a0;
    }

    .btn.raise {
        background: #ffd35c;
        width: 100%;
    }

    .raise-column {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }

    .dial-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .dial {
        width: 9rem;
    }

    .amount {
        width: 4.5rem;
        padding: 0.25rem 0.4rem;
        font-size: 1rem;
        border-radius: 0.4rem;
        border: 2px solid rgba(255, 255, 255, 0.5);
        background: rgba(0, 0, 0, 0.4);
        color: white;
    }

    /* -- Final standings -- */
    .backdrop {
        position: absolute;
        inset: 0;
        z-index: 10;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.65);
    }

    .final {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0.5rem;
        width: min(92vw, 36rem);
        padding: 1.4rem 1.8rem;
        box-sizing: border-box;
        background: linear-gradient(160deg, rgba(30, 30, 40, 0.97), rgba(10, 10, 18, 0.97));
        border: 4px solid #dddddd;
        border-radius: 14px;
    }

    .final-title {
        text-align: center;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.8rem;
        font-weight: bold;
    }

    .final-row {
        display: flex;
        align-items: baseline;
        gap: 0.6rem;
        font-size: 1.1rem;
    }

    .final-name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: bold;
    }

    .final-detail {
        flex: 1;
        font-size: 0.85rem;
        opacity: 0.8;
    }

    .final-score {
        font-weight: bold;
        font-size: 1.3rem;
        color: #ffd35c;
    }

    .final .btn {
        align-self: center;
        margin-top: 0.5rem;
    }
</style>