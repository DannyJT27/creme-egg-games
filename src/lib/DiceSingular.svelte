<script lang="ts">
    import { DICE_MODIFIERS, type DiceModifierRef } from '../constants/dice'
    import type { Dice, DiceType } from '../types/types'

    export let dice: Dice
    export let size: number = 200

    const modifierFilters: Record<string, string> = {
        contract: 'sepia(1) saturate(8) hue-rotate(285deg) brightness(0.4) contrast(2)',
        evil: 'sepia(1) saturate(8) hue-rotate(295deg) brightness(0.4) contrast(2)',
        foil: 'sepia(0.4) saturate(3) hue-rotate(175deg) brightness(1.15) contrast(1.1)',
        fragmented: 'url(#fragmented) contrast(1.3) brightness(0.85)',
        glass: 'saturate(1.3) hue-rotate(185deg) brightness(1.2) opacity(0.1)',
        lucky: 'sepia(0.3) saturate(2) hue-rotate(90deg)',
        counterfeit: 'sepia(0.6) saturate(0.8) hue-rotate(330deg) brightness(0.85)',
        heirloom: 'sepia(1) saturate(3) hue-rotate(340deg) brightness(0.9)',
        tungsten: 'url(#tungsten)',
    }

    function getDiceFilterStyle(modifiers: DiceModifierRef[]): string {
        const filters = modifiers.filter(m => m !== 'polychrome').map(m => modifierFilters[m]).filter(Boolean).join(' ')
        return filters ? `filter: ${filters};` : ''
    }

    function getDiceImage(diceType: DiceType): string {
        return "src/assets/dice/" + diceType.imgUrl + ".png"
    }

    $: imgSrc = getDiceImage(dice.type)
</script>

<svg width="0" height="0" style="position:absolute;">
    <defs>
        <filter id="tungsten">
            <feColorMatrix type="saturate" values="0" result="desaturated"/>
            <feConvolveMatrix in="desaturated" order="3" kernelMatrix="-1 -1 -1 -1 12 -1 -1 -1 -1" result="sharpened"/>
            <feComponentTransfer in="sharpened" result="final">
                <feFuncR type="gamma" amplitude="1.4" exponent="0.5" offset="-0.8"/>
                <feFuncG type="gamma" amplitude="1.4" exponent="0.5" offset="-0.8"/>
                <feFuncB type="gamma" amplitude="1.6" exponent="0.4" offset="-1"/>
            </feComponentTransfer>
            <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="expanded"/>
            <feFlood flood-color="#aaaaaa" result="outlineColor"/>
            <feComposite in="outlineColor" in2="expanded" operator="in" result="outline"/>
            <feMerge>
                <feMergeNode in="outline"/>
                <feMergeNode in="final"/>
            </feMerge>
        </filter>

        <filter id="fragmented">
            <feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="3" seed="2" result="noise"/>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="8" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
    </defs>
</svg>

<div class="dice-wrapper" style="width: {size}px; height: {size}px;">
    <img src={imgSrc} alt="dice" class="dice-img" style={getDiceFilterStyle(dice.modifiers)} />
    {#if dice.modifiers.includes('glass')}
        <div class="dice-overlay"
            style="background: linear-gradient(135deg, rgba(255,255,255,0.9) 0%, rgba(200,230,255,0.5) 30%, rgba(255,255,255,0) 50%, rgba(200,230,255,0.3) 80%, rgba(255,255,255,0.6) 100%); mask-image: url('{imgSrc}'); -webkit-mask-image: url('{imgSrc}'); mix-blend-mode: screen;">
        </div>
    {/if}
    {#if dice.modifiers.includes('gilded')}
        <div class="dice-overlay"
            style="mask-image: url('{imgSrc}'); -webkit-mask-image: url('{imgSrc}'); background: linear-gradient(135deg, #FBF5B7, #F9D423, #B8860B, #FFD700, #8B6914); mix-blend-mode: multiply;">
        </div>
    {/if}
    {#if dice.modifiers.includes('polychrome')}
        <div class="dice-overlay"
            style="mask-image: url('{imgSrc}'); -webkit-mask-image: url('{imgSrc}'); background: linear-gradient(135deg, hsl(0,100%,60%), hsl(60,100%,60%), hsl(120,100%,60%), hsl(180,100%,60%), hsl(240,100%,60%), hsl(300,100%,60%), hsl(360,100%,60%));">
        </div>
    {/if}
</div>

<style>
    .dice-wrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        will-change: transform;
        position: relative;
    }

    .dice-overlay {
        position: absolute;
        inset: 0;
        mix-blend-mode: color;
        border-radius: 4px;
        pointer-events: none;
        mask-size: contain;
        mask-repeat: no-repeat;
        mask-position: center;
        -webkit-mask-size: contain;
        -webkit-mask-repeat: no-repeat;
        -webkit-mask-position: center;
    }

    .dice-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        image-rendering: pixelated;
    }
</style>