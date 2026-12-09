<script lang="ts">
    import { playingCardDeck } from '../../store/store'
    import type { PlayingCard } from '../../types/types'
    import PlayingCardDisplay from './PlayingCardDisplay.svelte'

    export let overrideDeckToShow: PlayingCard[] | undefined = undefined

    // -- Config --
    const CARD_SIZE = 70       // Card width in px at rest
    const CARD_HEIGHT = CARD_SIZE * 1.4
    const HOVER_SCALE = 1.7
    const CARD_SPACING = 6     // Horizontal gap between cards while there's room (px)
    const ROW_SPACING = 20     // Vertical gap between suit rows while there's room (px)
    const MAX_ROWS_BEFORE_OVERLAP = 4 // With more suits than this, the rows start to overlap

    let open = false

    // -- Rows --
    // One row per suit (in order of first appearance in the deck), each sorted by its lowest poker value.
    // Built from the deck itself, so custom suits appear automatically and destroyed suits disappear.
    function lowestPokerValue(card: PlayingCard): number {
        return card.pokerValues.length > 0 ? Math.min(...card.pokerValues) : Number.MAX_SAFE_INTEGER
    }

    function buildRows(deck: PlayingCard[]) {
        const bySuit = new Map<string, PlayingCard[]>()
        for (const card of deck) {
            const list = bySuit.get(card.suit)
            if (list) list.push(card)
            else bySuit.set(card.suit, [card])
        }
        return [...bySuit.entries()].map(([suit, cards]) => ({
            suit,
            cards: [...cards].sort((a, b) => lowestPokerValue(a) - lowestPokerValue(b))
        }))
    }

    $: deckToShow = overrideDeckToShow ?? $playingCardDeck
    $: totalCards = deckToShow.length
    $: rows = buildRows(deckToShow)

    // -- Portal --
    // Moves the overlay to <body>, so a parent with a transform/filter/overflow can't trap it or its z-index
    function portal(node: HTMLElement) {
        document.body.appendChild(node)
        return {
            destroy() {
                node.remove()
            }
        }
    }

    function onKeydown(e: KeyboardEvent) {
        if (open && e.key === 'Escape') open = false
    }
</script>

<svelte:window on:keydown={onKeydown} />

<button type="button" class="metal-btn" on:click={() => (open = true)}>Show Deck</button>

{#if open}
    <div class="overlay" use:portal role="dialog" aria-modal="true" aria-label="Deck">
        <div
            class="window"
            style="
                --card-w: {CARD_SIZE}px;
                --card-h: {CARD_HEIGHT}px;
                --card-spacing: {CARD_SPACING}px;
                --row-spacing: {ROW_SPACING}px;
                --hover-scale: {HOVER_SCALE};
                --rows-max-h: {MAX_ROWS_BEFORE_OVERLAP * CARD_HEIGHT + (MAX_ROWS_BEFORE_OVERLAP - 1) * ROW_SPACING}px;
            "
        >
            <div class="header">Deck ({totalCards} cards)</div>

            <!-- Padding leaves room for enlarged cards at the edges. The window never grows or scrolls: when there
                 are too many cards or suits, the cards overlap instead (later ones on top). -->
            <div class="rows-wrap">
                <div class="rows">
                    {#each rows as row (row.suit)}
                        <div class="row">
                            {#each row.cards as card}
                                <!-- The slot takes the hover. The card inside has pointer-events: none, so it can
                                     enlarge without changing the hitbox. When cards overlap, each card's hitbox is
                                     the part of it that's still visible. -->
                                <div class="slot">
                                    <div class="slot-card">
                                        <PlayingCardDisplay {card} size={CARD_SIZE} rotation={0} />
                                    </div>
                                </div>
                            {/each}
                        </div>
                    {:else}
                        <div class="empty">Where have the cards gone?</div>
                    {/each}
                </div>
            </div>

            <div class="footer">
                <button type="button" class="metal-btn" on:click={() => (open = false)}>Close</button>
            </div>
        </div>
    </div>
{/if}

<style>
    /* Dark green metallic, shared by both buttons */
    .metal-btn {
        padding: 0.5rem 1.4rem;
        font-size: 1.05rem;
        font-weight: bold;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        color: #e4f4e9;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
        background: linear-gradient(180deg, #4a8a62 0%, #25583a 45%, #143822 55%, #21513a 100%);
        border: 1px solid #0a2214;
        border-radius: 8px;
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.35),
            inset 0 -2px 3px rgba(0, 0, 0, 0.4),
            0 2px 5px rgba(0, 0, 0, 0.45);
        cursor: pointer;
    }

    .metal-btn:hover {
        filter: brightness(1.2);
    }

    .metal-btn:active {
        filter: brightness(0.9);
        box-shadow:
            inset 0 2px 4px rgba(0, 0, 0, 0.55),
            0 1px 2px rgba(0, 0, 0, 0.4);
    }

    /* Covers the whole screen and swallows pointer events, so nothing behind the window can be clicked */
    .overlay {
        position: fixed;
        inset: 0;
        z-index: 100000;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.7);
    }

    .window {
        display: flex;
        flex-direction: column;
        width: min(96vw, 1200px);
        box-sizing: border-box;
        background: linear-gradient(160deg, #1d2d24, #0c1410);
        border: 3px solid #3f7a55;
        border-radius: 14px;
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.7);
        color: white;
    }

    .header {
        padding: 0.8rem 1.2rem 0.4rem;
        font-size: 1.3rem;
        font-weight: bold;
        text-align: center;
    }

    .rows-wrap {
        padding: 2.4rem 3rem;
    }

    /* Column of suit rows. Its height grows with the number of suits up to the max for 4 rows, then the rows
       shrink their height (flex-shrink) so they overlap instead. The last row never shrinks, so it stays whole. */
    .rows {
        display: flex;
        flex-direction: column;
        gap: var(--row-spacing);
        max-height: var(--rows-max-h);
    }

    .row {
        display: flex;
        align-items: flex-start;
        justify-content: center;
        flex: 0 1 var(--card-h);
        min-height: 0;
        min-width: 0;
    }

    .row:last-child {
        flex: 0 0 var(--card-h);
    }

    .empty {
        text-align: center;
        opacity: 0.7;
    }

    /* Slots start at the card's width (plus a little spacing) and shrink once the row runs out of room. The card
       inside keeps its full size and spills over the next slot, which paints on top of it, so the rightmost
       card wins. The last slot never shrinks, so the final card is fully visible. */
    .slot {
        position: relative;
        flex: 0 1 calc(var(--card-w) + var(--card-spacing));
        min-width: 0;
        height: var(--card-h);
    }

    .slot:last-child {
        flex: 0 0 var(--card-w);
    }

    .slot-card {
        position: relative;
        width: var(--card-w);
        pointer-events: none; /* The slot alone decides the hitbox */
        transform-origin: center;
        transition: transform 0.15s ease;
    }

    /* Only the card's drawing is raised, not the slot, so the hover hitboxes keep their normal order */
    .slot:hover .slot-card {
        z-index: 5;
        transform: scale(var(--hover-scale));
    }

    .footer {
        display: flex;
        justify-content: center;
        padding: 0.8rem 1rem 1rem;
    }
</style>