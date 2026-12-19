<script lang="ts">
    import { type DiceModifierRef } from '../constants/dice'
    import type { Dice, DiceType } from '../types/types'

    export let dice: Dice
    export let size: number = 200

    const modifierFilters: Record<string, string> = {
        contract: 'sepia(1) saturate(8) hue-rotate(285deg) brightness(0.4) contrast(2)',
        cosmic: 'sepia(1) saturate(10) hue-rotate(250deg) brightness(1.5)',
        counterfeit: 'sepia(0.6) saturate(0.8) hue-rotate(330deg) brightness(0.85)',
        evil: 'sepia(1) saturate(8) hue-rotate(295deg) brightness(0.4) contrast(2)',
        foil: 'sepia(0.4) saturate(3) hue-rotate(175deg) brightness(1.15) contrast(1.1)',
        fragmented: 'url(#fragmented) contrast(1.3) brightness(0.85)',
        glass: 'saturate(1.3) hue-rotate(185deg) brightness(1.2) opacity(0.1)',
        heirloom: 'sepia(1) saturate(3) hue-rotate(340deg) brightness(0.9)',
        holographic: 'sepia(1) saturate(0.2) hue-rotate(140deg) brightness(0.85) contrast(1.2)',
        limitless: 'hue-rotate(240deg)',
        lucky: 'sepia(0.3) saturate(2) hue-rotate(90deg)',
        sacred: 'saturate(5) brightness(2) contrast(1.5)',
        sturdy: 'saturate(1.1) hue-rotate(330deg) brightness(1.05)',
        tungsten: 'url(#tungsten)',
        unstable: 'sepia(0.6) saturate(2.5) hue-rotate(235deg) brightness(0.95)',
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

<div 
    class="dice-wrapper" 
    class:cosmic={dice.modifiers.includes('cosmic')}
    class:negative={dice.modifiers.includes('negative')} 
    style="width: {size}px; height: {size}px;"
>
    <div
        class="dice-inner"
        class:limitless={dice.modifiers.includes('limitless')}
    >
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
        {#if dice.modifiers.includes('holographic')}
            <div
                class="dice-overlay holographic"
                style="mask-image: url('{imgSrc}'); -webkit-mask-image: url('{imgSrc}');"
            ></div>
        {/if}
    </div>
</div>

<style>
    .dice-wrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        will-change: transform, filter;
        position: relative;
        isolation: isolate;
    }

    .dice-wrapper.negative {
        --invert: invert(1);
        filter: var(--invert);
    }

    .dice-wrapper.cosmic {
        animation: cosmic-shimmer 1.4s ease-in-out infinite;
    }

    @keyframes cosmic-shimmer {
        0%, 100% {
            filter:
                drop-shadow(0 0 3px #c084fc)
                drop-shadow(0 0 8px #9333ea)
                drop-shadow(0 0 18px #7e22ce)
                drop-shadow(0 0 30px #581c87)
                var(--invert, invert(0));
        }
        28% {
            filter:
                drop-shadow(0 0 3px #ef4444)
                drop-shadow(0 0 6px #9333ea)
                drop-shadow(0 0 13px #6b21a8)
                drop-shadow(0 0 24px #7f1d1d)
                var(--invert, invert(0));
        }
        50% {
            filter:
                drop-shadow(0 0 6px #f5d0fe)
                drop-shadow(0 0 16px #d946ef)
                drop-shadow(0 0 34px #a855f7)
                drop-shadow(0 0 42px #7e22ce)
                var(--invert, invert(0));
        }
        74% {
            filter:
                drop-shadow(0 0 4px #e879f9)
                drop-shadow(0 0 12px #e11d48)
                drop-shadow(0 0 26px #9333ea)
                drop-shadow(0 0 38px #7f1d1d)
                var(--invert, invert(0));
        }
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

    .dice-overlay.holographic {
        mix-blend-mode: screen;
        background:
            repeating-linear-gradient(
                45deg,
                rgba(255, 255, 255, 0) 0%,
                rgba(255, 255, 255, 0) 1%,
                rgba(255, 255, 255, 0.08) 3.5%,
                rgba(255, 255, 255, 0.22) 6%,
                rgba(255, 255, 255, 0.35) 8.333%,
                rgba(255, 255, 255, 0.22) 10.667%,
                rgba(255, 255, 255, 0.08) 13.167%,
                rgba(255, 255, 255, 0) 15.667%,
                rgba(255, 255, 255, 0) 16.667%
            ),
            repeating-linear-gradient(
                -45deg,
                rgba(255, 255, 255, 0) 0%,
                rgba(255, 255, 255, 0) 1%,
                rgba(255, 255, 255, 0.08) 3.5%,
                rgba(255, 255, 255, 0.22) 6%,
                rgba(255, 255, 255, 0.35) 8.333%,
                rgba(255, 255, 255, 0.22) 10.667%,
                rgba(255, 255, 255, 0.08) 13.167%,
                rgba(255, 255, 255, 0) 15.667%,
                rgba(255, 255, 255, 0) 16.667%
            );
    }

    .dice-img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        image-rendering: pixelated;
    }

    .dice-inner {
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        width: 100%;
        height: 100%;
        isolation: isolate;
    }

    .dice-inner.limitless {
        will-change: filter;
        animation: limitless-glow 1.5s linear infinite;
    }

    @keyframes limitless-glow {
        0%, 100% {
            filter:
                drop-shadow(0 0 3px #ffffff)
                drop-shadow(0 0 9px rgba(255, 255, 255, 0.9))
                drop-shadow(0 0 20px rgba(248, 250, 252, 0.75))
                drop-shadow(0 0 36px rgba(241, 245, 249, 0.55));
        }
        33.33% {
            filter:
                drop-shadow(0 0 3px #f0f9ff)
                drop-shadow(0 0 9px rgba(186, 230, 253, 0.9))
                drop-shadow(0 0 20px rgba(186, 230, 253, 0.75))
                drop-shadow(0 0 36px rgba(147, 197, 253, 0.55));
        }
        66.66% {
            filter:
                drop-shadow(0 0 3px #faf5ff)
                drop-shadow(0 0 9px rgba(233, 213, 255, 0.9))
                drop-shadow(0 0 20px rgba(221, 214, 254, 0.75))
                drop-shadow(0 0 36px rgba(216, 180, 254, 0.55));
        }
    }
</style>