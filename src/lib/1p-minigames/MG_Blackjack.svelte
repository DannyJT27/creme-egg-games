<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import MinigameDialogue from '../minigame-components/MinigameDialogue.svelte';
    import PlayingCardDisplay from '../minigame-components/PlayingCardDisplay.svelte';
    import DeckDisplay from '../minigame-components/DeckDisplay.svelte';
    import { closeMinigameDisplay, minigameRoundResult, playingCardDeck } from '../../store/store'
    import { getSoloMinigamePlayer } from '../../helpers/char-utils';
    import { randomNumberRange, randomShuffleList, randomWholeNumberRange } from '../../helpers/rng';
    import type { GameCharDisplay, PlayingCard } from '../../types/types';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import MinigameBuyIn from '../minigame-components/MinigameBuyIn.svelte';
    import { getPlayingCardName } from '../../helpers/play-card-utils';


    // -- Config --
    const TARGET = 21         // Anything above this is a bust
    const HOUSE_STANDS_AT = 17 // The house keeps drawing until it reaches this or higher
    const DEAL_DELAY_MS = 450
    const HOUSE_DELAY_MS = 1100
    // The minimum buy-in is 10, or 10% of the player's money if that's higher
    const BUY_IN_MIN = 10
    const BUY_IN_MIN_FRACTION = 0.1

    // -- State --
    type Phase = 'buyIn' | 'dealing' | 'playerTurn' | 'houseTurn' | 'finished'

    type ThisGameState = {
        phase: Phase
        deck: PlayingCard[]             // A shuffled copy of the shared deck. The shared deck itself is never changed
        playerHand: PlayingCard[]
        houseHand: PlayingCard[]
        holeHidden: boolean             // houseHand[0] is the face-down card until this is false
        won: boolean
        message: string                 // current line in the dialogue box
        playerDisplay: GameCharDisplay  // Shown in the buy-in popup
        playerMoney: number             // Read when the game opens
        buyIn: number                   // 0 in practice mode, and until the player has chosen
    }

    function createInitialState(): ThisGameState {
        const player = getSoloMinigamePlayer()
        return {
            phase: 'buyIn',
            deck: randomShuffleList(get(playingCardDeck)),
            playerHand: [],
            houseHand: [],
            holeHidden: true,
            won: false,
            message: ``, // Buy-in popup blocks first message
            playerDisplay: player.display,
            playerMoney: player.money,
            buyIn: 0,
        }
    }

    let state: ThisGameState = createInitialState()
    let closing = false // Stops a double-click on Continue from calling end() twice

    // Bumped on init and on destroy, so a deal or house turn still waiting on a timer stops quietly
    let session = 0
    const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

    // -- Values --
    // Every card has one or two values (e.g. an ace can be 1 or 11). A hand counts each multi-value card at its
    // highest value, and drops to the lower value only when that's needed to stay at or under 21.
    // That's the same as taking the highest total that doesn't bust, or the lowest total if every option busts.
    const round6 = (n: number) => Math.round(n * 1e6) / 1e6

    function handValue(cards: PlayingCard[]): number {
        let totals = new Set<number>([0])
        for (const card of cards) {
            const options = card.values.length > 0 ? [...new Set(card.values)] : [0]
            const next = new Set<number>()
            for (const total of totals) {
                for (const v of options) next.add(round6(total + v))
            }
            totals = next
        }
        const safe = [...totals].filter(t => t <= TARGET)
        return safe.length > 0 ? Math.max(...safe) : Math.min(...totals)
    }

    // Values can be negative or fractional, so round for display (and avoid showing "-0")
    function fmt(n: number): string {
        const r = Math.round(n * 100) / 100
        return String(Object.is(r, -0) ? 0 : r)
    }

    // -- Display --
    $: playerValue = handValue(state.playerHand)
    // While the hole card is face down, the house total only counts the card that's showing
    $: houseShownValue = handValue(state.holeHidden ? state.houseHand.slice(1) : state.houseHand)

    // Shrink the cards as a hand grows (with negative cards, hands can get long)
    function cardSizeFor(count: number): number {
        return count <= 5 ? 100 : count <= 8 ? 78 : 60
    }
    $: playerCardSize = cardSizeFor(state.playerHand.length)
    $: houseCardSize = cardSizeFor(state.houseHand.length)

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        session++
    })

    // -- Init --
    function init() {
        session++
        state = createInitialState()
        closing = false

        // Music
        addMusic("blackjack", 20)
    }

    // ---- Game loop ------------------------------------------------------
    // Deals one card after a short pause. Returns false if the game was closed in the meantime, or the deck is empty
    async function deal(to: 'player' | 'house', mine: number): Promise<boolean> {
        await wait(DEAL_DELAY_MS)
        playSoundEffect("card_flip", 0.6, randomNumberRange(0.7, 1.3))
        if (mine !== session) return false
        const card = state.deck.pop()
        if (!card) return false
        if (to === 'player') state.playerHand = [...state.playerHand, card]
        else state.houseHand = [...state.houseHand, card]
        return true
    }

    $: minBuyIn = Math.max(BUY_IN_MIN, Math.ceil(state.playerMoney * BUY_IN_MIN_FRACTION))

    async function confirmBuyIn(amount: number) {
        if (state.phase !== 'buyIn') return
        const mine = session

        state.buyIn = amount

        state.phase = 'dealing'
        state.message = `Let's see what the deck has in store today.`

        // Player, house (face down), player, house (face up)
        if (!(await deal('player', mine))) return
        if (!(await deal('house', mine))) return
        if (!(await deal('player', mine))) return
        if (!(await deal('house', mine))) return

        const p = handValue(state.playerHand)
        if (p > TARGET) {
            finish(false, `You were dealt ${fmt(p)}. You busted before we could even start!`)
            return
        }

        state.phase = 'playerTurn'
        state.message = `You have ${fmt(p)}. I'm showing ${fmt(handValue(state.houseHand.slice(1)))}. What's your move?`
    }

    async function hit() {
        if (state.phase !== 'playerTurn') return

        const card = state.deck.pop()
        if (!card) {
            state.message = `Looks like we're out of cards. You'll have to stand.`
            await wait(HOUSE_DELAY_MS)
            await stand()
            return
        }
        playSoundEffect("card_flip", 0.6, randomNumberRange(0.7, 1.3))

        state.playerHand = [...state.playerHand, card]
        const p = handValue(state.playerHand)
        if (p > TARGET) {
            finish(false, `Busted! You drew the ${getPlayingCardName(card)}, which takes you to ${fmt(p)}. The house wins.`)
        } else {
            state.message = `You drew the ${getPlayingCardName(card)}. That's ${fmt(p)} now. Hit or stand?`
        }
    }

    async function stand() {
        if (state.phase !== 'playerTurn') return
        const mine = session
        playSoundEffect("retrigger", 1, randomNumberRange(0.7, 1.3))

        state.phase = 'houseTurn'
        state.holeHidden = false
        state.message = `You stand on ${fmt(handValue(state.playerHand))}. My hidden card is the ${getPlayingCardName(state.houseHand[0])}, so I have ${fmt(handValue(state.houseHand))}.`
        await wait(HOUSE_DELAY_MS)

        // The house keeps drawing until it reaches 17 or higher
        while (mine === session && handValue(state.houseHand) < HOUSE_STANDS_AT) {
            const card = state.deck.pop()
            playSoundEffect("card_flip", 0.6, randomNumberRange(0.7, 1.3))
            if (!card) break
            state.houseHand = [...state.houseHand, card]
            state.message = `I draw the ${getPlayingCardName(card)}. That makes ${fmt(handValue(state.houseHand))}.`
            await wait(HOUSE_DELAY_MS)
        }
        if (mine !== session) return

        const p = handValue(state.playerHand)
        const h = handValue(state.houseHand)
        if (h > TARGET) {
            playSoundEffect("win", 0.8, 2),
            finish(true, `${fmt(h)}... Looks like I busted! You win this hand.`)
        } else if (p > h) {
            playSoundEffect("win", 0.8, 2),
            finish(true, `You have ${fmt(p)} to my ${fmt(h)}. You win this hand.`)
        } else if (p === h) {
            playSoundEffect("fail", 0.5, 0.9),
            finish(false, `We both have ${fmt(h)}, and a tie goes to the house. Better luck next time.`)
        } else {
            playSoundEffect("fail", 0.5, 0.9),
            finish(false, `I have ${fmt(h)} to your ${fmt(p)}. The house wins.`)
        }
    }

    // -- Finished --
    function finish(won: boolean, message: string) {
        state.phase = 'finished'
        state.holeHidden = false
        state.won = won
        state.message = message
    }

    // Call when the player is done: upload results to the store here.
    function end() {
        if (state.phase !== 'finished' || closing) return
        removeMusic("blackjack")
        closing = true
        minigameRoundResult.set([
            {char: getSoloMinigamePlayer(), score: state.won ? 10 : -10, moneyChange: (state.won ? state.buyIn : -state.buyIn) || 0}
        ])
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />
 
    <div class="deck-corner">
        <DeckDisplay />
    </div>
 
    <!-- The house's hand, along the top of the screen -->
    {#if state.houseHand.length > 0}
        <div class="hand house-hand">
            <div class="hand-label">
                House: {state.holeHidden ? `showing ${fmt(houseShownValue)}` : fmt(houseShownValue)}
                {#if !state.holeHidden && houseShownValue > TARGET}<span class="bust">BUST</span>{/if}
            </div>
            <div class="cards">
                {#each state.houseHand as card, i}
                    <PlayingCardDisplay {card} size={houseCardSize} rotation={0} flipped={i === 0 && state.holeHidden} />
                {/each}
            </div>
        </div>
    {/if}
 
    <div class="sprite">
        <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
        <svg viewBox="0 0 90 90" overflow="visible">
            <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["jimbo"]} id="minigame_sprite" />
        </svg>
    </div>
 
    <div class="ui">
        <div class="dialogue-wrap">
            <MinigameDialogue text={state.message} />
        </div>
 
        {#if state.phase !== 'buyIn'}
            {#if state.playerHand.length > 0}
                <div class="hand">
                    <div class="hand-label">
                        You: {fmt(playerValue)}
                        {#if playerValue > TARGET}<span class="bust">BUST</span>{/if}
                    </div>
                    <div class="cards">
                        {#each state.playerHand as card}
                            <PlayingCardDisplay {card} size={playerCardSize} rotation={0} />
                        {/each}
                    </div>
                </div>
            {/if}
 
            {#if state.phase === 'finished'}
                <button on:click={end}>Continue</button>
            {:else}
                <div class="row">
                    <button class="action hit" disabled={state.phase !== 'playerTurn'} on:click={hit}>Hit</button>
                    <button class="action stand" disabled={state.phase !== 'playerTurn'} on:click={stand}>Stand</button>
                </div>
            {/if}
        {/if}
    </div>
 
    {#if state.phase === 'buyIn'}
        <MinigameBuyIn
            charInfo={state.playerDisplay}
            maxMoney={state.playerMoney}
            {minBuyIn}
            onConfirm={confirmBuyIn}
        />
    {:else}
        <div class="buy-in-display">Buy-in: ${state.buyIn}</div>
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
        width: min(94vw, 900px);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
    }
 
    .dialogue-wrap {
        width: min(100%, 560px);
    }
 
    .hand {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.4rem;
    }
 
    .house-hand {
        position: absolute;
        z-index: 1;
        top: 2%;
        left: 50%;
        transform: translateX(-50%);
        width: min(94vw, 900px);
    }
 
    .hand-label {
        font-size: 1.1rem;
        font-weight: bold;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }
 
    .bust {
        margin-left: 0.5rem;
        color: #ff4d4d;
    }
 
    .cards {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.4rem;
    }
 
    /* Bottom right, showing what the player put in */
    .buy-in-display {
        position: absolute;
        z-index: 2;
        right: 1.5rem;
        bottom: 1rem;
        font-size: 1.6rem;
        font-weight: bold;
        text-shadow: 2px 2px 6px rgba(0, 0, 0, 0.7);
        pointer-events: none;
    }
 
    .row {
        display: flex;
        gap: 0.5rem;
    }
 
    button {
        padding: 0.5rem 1.4rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }
 
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
 
    /* Hit and Stand: larger, and the same fixed width so they always match */
    .action {
        width: 9rem;
        padding: 0.7rem 0;
        font-size: 1.4rem;
        color: white;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5);
    }
 
    .hit {
        background: #2f6fdb;
    }
 
    .stand {
        background: #d33a3a;
    }
 
    /* Top right, above the minigame's other content */
    .deck-corner {
        position: absolute;
        z-index: 2;
        top: 1rem;
        right: 1rem;
    }
</style>