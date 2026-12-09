<script lang="ts">
    import { getCharFromId } from '../helpers/char-utils'
    import { choicePrompt, currentCharIdTurn, itemChoice, itemsToChoose } from '../store/store'
    import ItemDisplay from './ItemDisplay.svelte'
    import type { Item } from '../types/types'
    import { tick } from 'svelte';
    import { gsap } from 'gsap'
    import { formatMessage } from '../helpers/msg-html-formatter';

    $: colourScheme = getCharFromId($currentCharIdTurn).display.iconColour ?? '#DDDDDD'
    let el: HTMLElement

    $: if ($itemsToChoose.length > 0) {
        tick().then(() => gsap.fromTo(el,
            { opacity: 0 },
            { opacity: 1, duration: 0.3, ease: 'power2.out' }
        ))
    }

    function selectItem(item: Item) {
        gsap.to(el, {
            opacity: 0,
            duration: 0.2,
            ease: 'power2.in',
            onComplete: () => itemChoice.set(item)
        })
    }
</script>

{#if $itemsToChoose.length > 0}
    <div class="overlay" bind:this={el} style="opacity: 0;">
        <div class="prompt">
            <p>{@html formatMessage($choicePrompt)}</p>
        </div>
        <div class="choice-panel" style="background: {colourScheme}80; border-color: {colourScheme};">
            <div class="item-grid" style={$itemsToChoose.length > 4 ? 'padding-bottom: 19rem;' : ''}>
                {#each $itemsToChoose as item}
                    <div class="item-slot">
                        <ItemDisplay {item} size={200} />
                        <div class="item-buttons" style="width: 200px;">
                            <button class="select-btn" on:click={() => selectItem(item)}>Select</button>
                        </div>
                    </div>
                {/each}
            </div>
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

    .choice-panel {
        border: 3px solid;
        border-radius: 14px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
        width: 60vw;
        max-height: 67vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .item-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 3rem;
        padding: 2rem;
        overflow-y: auto;
        justify-content: center;
        align-content: flex-start;
    }

    .item-grid::-webkit-scrollbar {
        width: 2px;
    }

    .item-grid::-webkit-scrollbar-track {
        background: rgba(0,0,0,0.2);
        border-radius: 3px;
    }

    .item-grid::-webkit-scrollbar-thumb {
        background: rgba(255,255,255,0.3);
        border-radius: 3px;
    }

    .item-slot {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.4rem;
    }

    .item-buttons {
        display: flex;
    }

    .select-btn {
        flex: 1;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.2rem;
        font-weight: bold;
        border: none;
        border-radius: 6px;
        padding: 0.25rem 0;
        cursor: pointer;
        background: #4a7aaa;
        color: white;
    }

    .select-btn:hover {
        background: #6a9acc;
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