<script lang="ts">
    import { tick } from 'svelte'
    import { gsap } from 'gsap'
    import { charCanGetItems, getCharFromId } from '../helpers/char-utils'
    import { characterList, currentCharIdTurn, showingShop, shopRerolls, currentShopConfig, itemPriceInflationMult } from '../store/store'
    import ItemDisplay from './ItemDisplay.svelte'
    import type { Item } from '../types/types';
    import { generateShopSelection, randomNumberRange } from '../helpers/rng'
    import { runAction_editCharItems, runAction_money, runAction_sound } from '../helpers/actions';
    import { playSoundEffect } from '../helpers/sfx-audio';
    import { computeEffectiveValue_shopPrices } from '../helpers/action-utils/action-value-effects';

    let el: HTMLElement

    $: char = $characterList ? getCharFromId($currentCharIdTurn) : getCharFromId($currentCharIdTurn)
    $: colourScheme = char.display.iconColour ?? '#DDDDDD'

    let shopItems: (Item | null)[] = []

    let isSellMode: boolean = false

    $: inventoryItemsToSell = char.items.filter(c => !c.type.regs.boolRegs?.cannotSell)

    function canAfford(item: Item): boolean {
        return char.money >= effectiveCost(item.type.cost)
    }

    function effectiveCost(init: number): number {
        return computeEffectiveValue_shopPrices((Math.round(init * $currentShopConfig.priceMult * $itemPriceInflationMult * 100) / 100), char)
    }

    function effectiveSellValue(init: number): number {
        return Math.round(init * $currentShopConfig.sellMult * 100) / 100
    }

    function buyItem(item: Item, index: number) {
        shopItems[index] = null
        shopItems = shopItems // reactivity

        // Actions
        runAction_money(char, 0 - effectiveCost(item.type.cost))
        runAction_editCharItems(char, item, false, true)
        runAction_sound("money", 0.6, randomNumberRange(1.1, 1.4))

        // Stats
        char.stats.moneySpent += effectiveCost(item.type.cost)
    }

    function sellItem(item: Item) {
        // Actions
        runAction_money(char, effectiveSellValue(item.sellValue))
        runAction_editCharItems(char, item, true)
        runAction_sound("money", 0.6, randomNumberRange(1.1, 1.4))
    }

    function toggleSellMode() {
        isSellMode = !isSellMode
    }

    function rerollShop() {
        if ($shopRerolls <= 0 || char.money < $currentShopConfig.rerollCost) return
        isSellMode = false
        runAction_money(char, 0 - $currentShopConfig.rerollCost)
        shopRerolls.update(n => n - 1)
        shopItems = generateShopSelection()
        playSoundEffect("bell", 0.7, 1.2)
    }

    function animateOut() {
        gsap.to(el, {
            y: -600,
            opacity: 0,
            duration: 0.4,
            ease: 'power2.in',
            onComplete: () => {
                showingShop.set(false)
            }
        })
    }

    $: if ($showingShop) {
        shopItems = generateShopSelection()
        tick().then(() => gsap.fromTo(el,
            { y: -600, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.7, ease: 'bounce.out' }
        ))
    }
</script>

<div class="overlay" class:hidden={!$showingShop}>
    <div class="shop" bind:this={el} style="--scheme: {colourScheme};">
        <div class="shop-header">
            <span class="title">⚑ Shop</span>
        </div>
        <div class="shop-grid">
            {#if !isSellMode}
                {#each shopItems as item, i}
                    <div class="item-slot" class:empty={item === null}>
                        {#if item !== null}
                            <ItemDisplay item={item} size={140}/>
                            <span class="price-tag">${effectiveCost(item.type.cost)}</span>
                            <button
                                class="buy-btn"
                                on:click={() => buyItem(item, i)}
                                disabled={!canAfford(item) || !charCanGetItems(char)}
                            >
                                Buy
                            </button>
                        {/if}
                    </div>
                {/each}
            {:else}
                {#each inventoryItemsToSell as item, i (item)}
                    <div class="item-slot">
                        <ItemDisplay item={item} size={140}/>
                        <span class="price-tag sell">${effectiveSellValue(item.sellValue)}</span>
                        <button
                            class="sell-btn"
                            on:click={() => sellItem(item)}
                        >
                            Sell
                        </button>
                    </div>
                {/each}
            {/if}
        </div>
        <div class="footer-bar">
            <button class="leave-btn" on:click={animateOut}>Leave Shop</button>
            <button
                class="reroll-btn"
                on:click={rerollShop}
                disabled={$shopRerolls === 0}
            >
                Reroll ({$currentShopConfig.rerollCost === 0 ? 'Free' : ('$' + $currentShopConfig.rerollCost)}) — {$shopRerolls} left
            </button>
            <button class="toggle-btn" on:click={toggleSellMode}>
                {isSellMode ? 'Buy Items' : 'Sell Items'}
            </button>
        </div>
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

    .shop {
        background: linear-gradient(
            160deg,
            color-mix(in srgb, var(--scheme) 26%, #0b0e14),
            color-mix(in srgb, var(--scheme) 11%, #05070a)
        );
        border: 3px solid var(--scheme);
        border-radius: 14px;
        box-shadow:
            0 8px 32px rgba(0, 0, 0, 0.6),
            0 0 24px color-mix(in srgb, var(--scheme) 18%, transparent),
            inset 0 1px 0 color-mix(in srgb, var(--scheme) 25%, transparent);
        width: 1025px;
        min-height: 68vh;
        max-height: 68vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .shop-header {
        display: flex;
        align-items: center;
        gap: 1rem;
        padding: 0.75rem 1rem;
        background: color-mix(in srgb, var(--scheme) 12%, transparent);
        border-bottom: 2px solid color-mix(in srgb, var(--scheme) 65%, transparent);
        flex-shrink: 0;
    }

    .title {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.3rem;
        font-weight: bold;
        color: color-mix(in srgb, var(--scheme) 55%, white);
        text-shadow: 1px 1px 3px rgba(0,0,0,0.8);
    }

    .shop-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 1.8rem;
        padding: 1rem;
        overflow-y: auto;
        align-content: flex-start;
        flex: 1;
        min-height: 0;
    }

    .shop-grid::-webkit-scrollbar {
        width: 2px;
    }

    .shop-grid::-webkit-scrollbar-track {
        background: rgba(0,0,0,0.2);
        border-radius: 3px;
    }

    .shop-grid::-webkit-scrollbar-thumb {
        background: color-mix(in srgb, var(--scheme) 65%, transparent);
        border-radius: 3px;
    }

    .item-slot {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.4rem;
        width: 140px;
        height: 210px;
    }

    .item-slot.empty {
        background: color-mix(in srgb, var(--scheme) 6%, transparent);
        border: 2px dashed color-mix(in srgb, var(--scheme) 30%, transparent);
        border-radius: 10px;
    }

    .price-tag {
        font-family: monospace;
        font-size: 1.3rem;
        font-weight: bold;
        color: #f5d08a;
    }

    .price-tag.sell {
        color: #a8e6a0;
    }

    .buy-btn {
        width: 100%;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1rem;
        font-weight: bold;
        border: none;
        border-radius: 6px;
        padding: 0.2rem 0;
        cursor: pointer;
        background: color-mix(in srgb, var(--scheme) 45%, #0e121a);
        color: white;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.7);
    }

    .buy-btn:hover:not(:disabled) {
        background: color-mix(in srgb, var(--scheme) 60%, #141a24);
    }

    .buy-btn:disabled {
        background: color-mix(in srgb, var(--scheme) 20%, #0a0d12);
        opacity: 0.5;
        cursor: not-allowed;
    }

    .sell-btn {
        width: 100%;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1rem;
        font-weight: bold;
        border: none;
        border-radius: 6px;
        padding: 0.2rem 0;
        cursor: pointer;
        background: #8a6a2a;
        color: white;
    }

    .sell-btn:hover {
        background: #ca9a3a;
    }

    .footer-bar {
        display: flex;
        gap: 1rem;
        margin: 1rem;
        flex-shrink: 0;
    }

    .leave-btn, .reroll-btn, .toggle-btn {
        flex: 1;
        padding: 0.9rem 0;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.4rem;
        font-weight: bold;
        color: white;
        border-radius: 10px;
        cursor: pointer;
        transition: background 0.15s ease, transform 0.1s ease;
    }

    .leave-btn {
        background: linear-gradient(160deg, #8a2222, #5a1414);
        border: 2px solid #c23a3a;
    }

    .leave-btn:hover {
        background: linear-gradient(160deg, #a52c2c, #6e1a1a);
    }

    .reroll-btn {
        background: linear-gradient(160deg, #2a7a2a, #1a4a1a);
        border: 2px solid #4aaa4a;
    }

    .reroll-btn:hover:not(:disabled) {
        background: linear-gradient(160deg, #3aaa3a, #226622);
    }

    .reroll-btn:disabled {
        background: #1a3a1a;
        opacity: 0.5;
        cursor: not-allowed;
    }

    .toggle-btn {
        background: linear-gradient(160deg, #7a5a2a, #4a3a1a);
        border: 2px solid #c2953a;
    }

    .toggle-btn:hover {
        background: linear-gradient(160deg, #9a7a3a, #6a5222);
    }

    .leave-btn:active, .reroll-btn:active, .toggle-btn:active {
        transform: scale(0.98);
    }
</style>