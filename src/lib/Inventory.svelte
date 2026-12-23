<script lang="ts">
    import { tick } from 'svelte'
    import { gsap } from 'gsap'
    import { charHasEffect, getCharFromId, isItemUsable } from '../helpers/char-utils'
    import { actionQueue, botCloseInventoryRequest, characterInputOnTurn, characterList, currentCharIdTurn, showingInventory } from '../store/store'
    import ItemDisplay from './ItemDisplay.svelte'
    import type { Item } from '../types/types';
    import { queue } from '../helpers/store-queue-utils';
    import { runAction_itemDrop, runAction_itemUse, runAction_message, runDynamicAction_loadReg_itemUserInfo } from '../helpers/actions';
    import { accessCurrentTurnChar } from '../helpers/action-utils/action-register-access';
    import { generateDiceItemFrame } from '../helpers/action-utils/action-utils';
    import { computeEffectiveValue_diceEquippedLimit, computeEffectiveValue_diceLuck, computeEffectiveValue_itemHeldLimit } from '../helpers/action-utils/action-value-effects';
    import { playSoundEffect } from '../helpers/sfx-audio';
    import { randomNumberRange } from '../helpers/rng';
    import { MAX_DICE_EQUIPPED, MAX_ITEMS_HELD } from '../constants/game-config';

    let el: HTMLElement
    let isClosing = false
    let showDice = false // false: items, true: equipped dice

    $: char = $characterList ? getCharFromId($currentCharIdTurn) : getCharFromId($currentCharIdTurn)
    $: items = char.items ?? []
    $: diceList = (char.dice ?? []).map(d => ({ dice: d, item: generateDiceItemFrame(d) }))

    $: itemLimit = computeEffectiveValue_itemHeldLimit(MAX_ITEMS_HELD, char)
    $: diceLimit = computeEffectiveValue_diceEquippedLimit(MAX_DICE_EQUIPPED, char)

    let itemUsable: boolean[] = []

    async function evaluateConditions() {
        itemUsable = await Promise.all(items.map(isItemUsable))
    }

    $: if (items) evaluateConditions()

    function canDrop(item: Item) {
        return !item.type.regs.boolRegs?.cannotDrop
    }

    function dropItem(item: Item) {
        if (isClosing) return
        queue(actionQueue, [
            () => runAction_message("You dropped your " + item.type.info.name + "."),
            () => runAction_itemDrop(item),
        ])
        animateOut()
    }

    function useItem(item: Item) {
        if (isClosing) return
        queue(actionQueue, [
            () => runDynamicAction_loadReg_itemUserInfo(accessCurrentTurnChar()),
            () => runAction_itemUse(item),
        ])
        animateOut()
    }

    function animateOut() {
        if (isClosing) return
        gsap.killTweensOf(el)
        isClosing = true
        gsap.to(el, {
            y: -40,
            opacity: 0,
            duration: 0.25,
            ease: 'power2.in',
            onComplete: () => {
                showingInventory.set(false)
                characterInputOnTurn.set(true)
            }
        })
    }

    $: if ($showingInventory) {
        isClosing = false
        showDice = false // always open on items
        tick().then(() => gsap.fromTo(el,
            { y: -40, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' }
        ))
        evaluateConditions()
    }

    $: if ($botCloseInventoryRequest) {
        botCloseInventoryRequest.set(false)
        if ($showingInventory) animateOut()
    }
</script>

<div class="overlay" class:hidden={!$showingInventory} on:click|self={animateOut} role="presentation">
    <div class="panel-wrap" bind:this={el}>
        <div class="inventory" class:dice={showDice}>
            <div class="inventory-header" class:dice={showDice}>
                <span class="title" class:dice={showDice}>
                    {showDice 
                        ? ('Dice (' + char.dice.length + '/' + diceLimit + ' Equipped)')  
                        : ('Inventory (' + char.items.length + '/' + itemLimit + ')') }
                </span>
                <button class="close-btn" class:dice={showDice} on:click={animateOut}>X</button>
            </div>
            {#if showDice}
            <div class="inventory-grid">
                {#each diceList as { dice: d, item }}
                    {@const luck = computeEffectiveValue_diceLuck(d, accessCurrentTurnChar())}
                    <div class="item-slot">
                        <ItemDisplay item={item} size={200}/>
                        <div class="dice-meta" style="width: 200px;">
                            <span style="color: {luck === 0 ? '#aaaaaa' : luck > 0 ? '#44ff44' : '#4a6fa5'};">🍀 {luck}</span>
                            {#if d.turnsLeft >= 0 && !d.modifiers.some(m => m == "eternal")}
                                <span style="color: {d.turnsLeft === 0 ? '#111111' : d.turnsLeft <= 1 ? '#ff4444' : d.turnsLeft <= 3 ? '#ff9944' : '#aaaaaa'};">
                                    {d.modifiers.some(m => m === "heirloom") ? '💛' : '⏳'} {d.turnsLeft}
                                </span>
                            {/if}
                        </div>
                    </div>
                {/each}
            </div>
            {:else}
            <div class="inventory-grid">
                {#each items as item, i}
                    <div class="item-slot">
                        <ItemDisplay item={item} size={200}/>
                        <div class="item-buttons" style="width: 200px;">
                            <button
                                class="use-btn"
                                on:click={() => useItem(item)}
                                disabled={isClosing || !itemUsable[i] || charHasEffect("global", "havoc_silence") || charHasEffect(char, "t_silence")}
                            >
                                Use
                            </button>
                            <button
                                class="drop-btn"
                                on:click={() => dropItem(item)}
                                disabled={isClosing || !canDrop(item)}
                            >
                                Drop
                            </button>
                        </div>
                    </div>
                {/each}
            </div>
            {/if}
        </div>
        <button class="toggle-btn" class:dice={showDice} on:click={() => {showDice = !showDice; playSoundEffect("select", 0.5, randomNumberRange(0.9, 1.1))}}>
            {showDice ? 'Return to Items' : 'View Equipped Dice'}
        </button>
    </div>
</div>

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.45);
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding-top: 15vh;
        z-index: 35;
    }

    .overlay.hidden {
        display: none;
    }

    .panel-wrap {
        position: relative;
    }

    .toggle-btn {
        position: absolute;
        top: calc(100% + 0.75rem);
        left: 50%;
        transform: translateX(-50%);
        padding: 0.4rem 1.4rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.2rem;
        font-weight: bold;
        color: #f5d08a;
        background: linear-gradient(160deg, #6b3e1e, #3e1f08);
        border: 3px solid #a0622a;
        border-radius: 10px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
        text-shadow: 1px 1px 3px rgba(0,0,0,0.8);
        cursor: pointer;
    }

    .toggle-btn:hover {
        background: linear-gradient(160deg, #82491f, #4e2810);
    }

    .dice-meta {
        display: flex;
        justify-content: center;
        gap: 1.2rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.3rem;
        font-weight: bold;
        text-shadow: 1px 1px 3px rgba(0,0,0,0.9);
    }

    .inventory {
        background: linear-gradient(160deg, #6b3e1e, #3e1f08);
        border: 3px solid #a0622a;
        border-radius: 14px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255,255,255,0.07);
        width: 1025px;
        height: 67vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .inventory {
        transition: background 0.3s ease, border-color 0.3s ease;
    }

    .inventory.dice {
        background: linear-gradient(160deg, #7e5e35, #8a4a05);
        border-color: #ffc94d;
    }

    .inventory-header.dice {
        border-bottom-color: #ffc94d;
    }

    .title.dice, .close-btn.dice, .toggle-btn.dice {
        color: #fff1c2;
    }

    .toggle-btn.dice {
        background: linear-gradient(160deg, #7e5e35, #8a4a05);
        border-color: #ffc94d;
    }

    .toggle-btn.dice:hover {
        background: linear-gradient(160deg, #7e5e35, #8a4a05);
    }

    .inventory-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.75rem 1rem;
        border-bottom: 2px solid #a0622a;
        flex-shrink: 0;
    }

    .title {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.3rem;
        font-weight: bold;
        color: #f5d08a;
        text-shadow: 1px 1px 3px rgba(0,0,0,0.8);
    }

    .close-btn {
        background: none;
        border: none;
        color: #f5d08a;
        font-size: 1.1rem;
        cursor: pointer;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        padding: 0 0.25rem;
        opacity: 0.8;
    }

    .close-btn:hover {
        opacity: 1;
    }

    .inventory-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 3.8rem;
        padding: 1rem;
        overflow-y: auto;
        align-content: flex-start;
        padding-bottom: 19rem;
    }

    .inventory-grid::-webkit-scrollbar {
        width: 2px;
    }

    .inventory-grid::-webkit-scrollbar-track {
        background: rgba(0,0,0,0.2);
        border-radius: 3px;
    }

    .inventory.dice .inventory-grid::-webkit-scrollbar-thumb {
        background: #ffc94d;
    }

    .inventory-grid::-webkit-scrollbar-thumb {
        background: #a0622a;
        border-radius: 3px;
    }

    .item-slot {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.4rem;
    }

    .item-slot .item-buttons {
        display: flex;
        gap: 0.4rem;
        opacity: 0;
        transition: opacity 0.15s ease;
    }

    .item-slot:hover .item-buttons {
        opacity: 1;
    }

    .use-btn, .drop-btn {
        flex: 1;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.2rem;
        font-weight: bold;
        border: none;
        border-radius: 6px;
        padding: 0.25rem 0;
        cursor: pointer;
    }

    .use-btn {
        background: #2a7a2a;
        color: white;
    }

    .use-btn:hover:not(:disabled) {
        background: #3aaa3a;
    }

    .use-btn:disabled {
        background: #1a4a1a;
        opacity: 0.5;
        cursor: not-allowed;
    }

    .drop-btn {
        background: #8a2222;
        color: white;
    }

    .drop-btn:hover {
        background: #bb3333;
    }

    .drop-btn:disabled {
        background: #4a1a1a;
        opacity: 0.5;
        cursor: not-allowed;
    }
</style>