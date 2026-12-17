<script lang="ts">
    import type { Item, ItemRarity } from '../types/types'
    import { showDescriptionBox, descriptionBoxContents, descriptionBoxRegisterContext, descriptionBoxExtraLines } from '../store/store'
    import DiceSingular from './DiceSingular.svelte';
    import { DICE_MODIFIERS } from '../constants/dice';

    export let item: Item
    export let size: number
    let hovered = false

    const rarityColours: Record<string, string> = {
        common: '#888888',
        uncommon: '#44aa44',
        rare: '#4488ff',
        epic: '#9944cc',
        legendary: '#cc2222',
    }
    function getDiceRarityColour(weight: number, rarityOverride?: ItemRarity): string {
        if (rarityOverride) return rarityColours[rarityOverride]
        if (weight < 18) return rarityColours.legendary
        if (weight < 45) return rarityColours.epic
        if (weight < 90) return rarityColours.rare
        if (weight < 180) return rarityColours.uncommon
        return rarityColours.common
    }

    $: borderColour = item.diceRef
        ? getDiceRarityColour(item.diceRef.type.weight, item.diceRef.type.overrideRarity)
        : rarityColours[item.type.rarity] ?? '#888888'
    $: imgSrc = `/src/assets/items/${item.type.imgOverride ?? item.type.ref}.png`

    function onHover() {
        hovered = true
        descriptionBoxContents.set(item.type.info)
        descriptionBoxRegisterContext.set(item.type.regs)
        if(item.diceRef && item.diceRef.modifiers.length > 0) {
            descriptionBoxExtraLines.set(item.diceRef.modifiers.map(m => DICE_MODIFIERS[m].info.name + " -> " + DICE_MODIFIERS[m].info.description + (DICE_MODIFIERS[m].info.quip !== "" ? "\n<i>" + DICE_MODIFIERS[m].info.quip + "</i>" : ""))) 
        } else {
            descriptionBoxExtraLines.set([
                ...(item.type.startDurability > 1 ? [(item.durability == 1 ? "?DEEPRED[1 use left]." : "?TURN[" + item.durability + " uses left].")] : []),
                ...(item.type.unique ? ["This Item is ?UNIQUE[Unique]. Only one instance of it may exist at once."] : []),
                ...(item.type.info.name.includes("CORRUPTED") ? ["?CORRUPT[CORRUPTED] -> Numeric values are randomised where possible."] : []),
                ...(item.type.info.description.includes("ETu") ? ["?DIST[ETu] -> Euclidean Tile units."] : []),
                ...(item.type.info.description.includes("AoE") ? ["?DMG[AoE Damage] -> Area of Effect Damage. Cannot be ?HELL[Parried]."] : []),
                ...(item.type.info.description.includes("TRUE random") ? ["?YOGG[TRUE random] -> The randomised selection process ignores any rarity or weighting, giving an equal chance for any outcome."] : []),
            ])
        }
        showDescriptionBox.set(true)
    }

    function onLeave() {
        hovered = false
        descriptionBoxExtraLines.set([])
        showDescriptionBox.set(false)
    }
</script>

<div class="item-display"
    style="border-color: {borderColour}; width: {size}px; height: {size}px; background: {borderColour}40;"
    on:mouseenter={onHover}
    on:mouseleave={onLeave}
    role="img"
    aria-label={item.type.info.name}>
    {#if item.diceRef}
        <div style="filter: drop-shadow(0 0 {hovered ? '14px' : '6px'} {borderColour}) drop-shadow(0 0 {hovered ? '25px' : '12px'} {borderColour}) {hovered ? 'brightness(1.2)' : ''}; transition: filter 0.2s ease;">
            <DiceSingular dice={item.diceRef} size={size * 0.85} />
        </div>
    {:else}
        <img src={imgSrc} alt={item.type.info.name} class="item-img"
            style="filter: drop-shadow(0 0 {hovered ? '8px' : '3px'} {borderColour}) drop-shadow(0 0 {hovered ? '18px' : '6px'} {borderColour}) {hovered ? 'brightness(1.2)' : ''}; transition: filter 0.2s ease;" />
    {/if}
</div>

<style>
    .item-display {
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        cursor: default;
    }

    .item-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        image-rendering: pixelated;
        pointer-events: none;
    }
</style>