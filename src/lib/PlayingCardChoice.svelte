<script lang="ts">
    import { getCharFromId } from '../helpers/char-utils'
    import { choicePrompt, currentCharIdTurn, playingCardChoice, playingCardsToChoose } from '../store/store'
    import PlayingCardDisplay from './minigame-components/PlayingCardDisplay.svelte';
    import type { PlayingCard } from '../types/types'
    import { hideDescription, showDescription } from '../helpers/map-utils'
    import { tick } from 'svelte';
    import { gsap } from 'gsap'
    import { formatMessage } from '../helpers/msg-html-formatter';
    import { playSoundEffect } from '../helpers/sfx-audio';
    import { randomNumberRange } from '../helpers/rng';
    import { getPlayingCardName } from '../helpers/play-card-utils';

    // -- Config --
    const CARD_SIZE = 150     // Card width in px
    const CARDS_PER_ROW = 5   // There are never more than 10 cards, so this gives at most 2 rows

    // The glow on hover uses the current player's colour
    $: colourScheme = getCharFromId($currentCharIdTurn).display.iconColour ?? '#DDDDDD'
    let el: HTMLElement

    // Rows of 5. With 6-10 cards, the second row holds the rest, centred
    function chunk<T>(items: T[], size: number): T[][] {
        const rows: T[][] = []
        for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size))
        return rows
    }
    $: rows = chunk($playingCardsToChoose, CARDS_PER_ROW)

    $: if ($playingCardsToChoose.length > 0) {
        tick().then(() => gsap.fromTo(el,
            { opacity: 0 },
            { opacity: 1, duration: 0.3, ease: 'power2.out' }
        ))
    }

    // -- Hover description --

    // Cards with a charOverride show something other than their number, so the description spells out their real values
    function cardValuesText(card: PlayingCard): string {
        if (!card.charOverride) return ''
        return `${card.values.length > 1 ? 'Values' : 'Value'}: ${card.values.join(' or ')}`
    }

    function onHover(card: PlayingCard) {
        playSoundEffect("balatrohit", 0.4, randomNumberRange(1.7, 1.9)),
        showDescription({ name: getPlayingCardName(card), description: cardValuesText(card) })
    }

    function selectCard(card: PlayingCard) {
        hideDescription() // The cards are about to disappear, so mouseleave won't fire
        gsap.to(el, {
            opacity: 0,
            duration: 0.2,
            ease: 'power2.in',
            onComplete: () => playingCardChoice.set(card)
        })
    }
</script>

{#if $playingCardsToChoose.length > 0}
    <div class="overlay" bind:this={el} style="opacity: 0;">
        <div class="prompt">
            <p>{@html formatMessage($choicePrompt)}</p>
        </div>
        <div class="card-rows" style="--glow: {colourScheme};">
            {#each rows as row}
                <div class="card-row">
                    {#each row as card}
                        <button
                            class="card-slot"
                            on:click={() => selectCard(card)}
                            on:mouseenter={() => onHover(card)}
                            on:mouseleave={() => hideDescription()}
                            on:focus={() => onHover(card)}
                            on:blur={() => hideDescription()}
                        >
                            <PlayingCardDisplay {card} size={CARD_SIZE} rotation={0} />
                        </button>
                    {/each}
                </div>
            {/each}
        </div>
    </div>
{/if}

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.45);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2rem;
        z-index: 70;
        padding-top: 8vh;
    }

    .card-rows {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2rem;
    }

    .card-row {
        display: flex;
        justify-content: center;
        gap: 2rem;
    }

    .card-slot {
        all: unset;
        display: block;
        cursor: pointer;
        border-radius: 12px;
        transition: filter 0.15s ease;
    }

    .card-slot:hover,
    .card-slot:focus-visible {
        filter: drop-shadow(0 0 10px var(--glow)) drop-shadow(0 0 22px var(--glow));
    }

    .prompt {
        text-align: center;
        filter: drop-shadow(0px 4px 12px rgba(0, 0, 0, 0.9));
        pointer-events: none;
        margin-bottom: 1.5rem;
    }

    p {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 2.5rem;
        font-weight: bold;
        color: white;
        margin: 0;
        max-width: 600px;
        word-wrap: break-word;
        white-space: normal;
    }
</style>