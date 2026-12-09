<script lang="ts">
    import { getCharFromId } from '../helpers/char-utils';
    import { characterInItemPhase, currentCharIdTurn, characterList, movementsRemaining } from '../store/store'
    import { gsap } from 'gsap'

    $: value = $movementsRemaining

    let numberEl: HTMLDivElement
    let prevValue = value

    $: displayCharRef = $characterList ? getCharFromId($currentCharIdTurn) : getCharFromId($currentCharIdTurn)
    $: colourScheme = displayCharRef.display.iconColour ?? '#DDDDDD';

    $: colour = value >= 0 ? '#a8c8e8' : '#ed7474'
    $: fontSize = Math.abs(value) > 9 ? '9rem' : '10rem'

    $: if (numberEl && value !== prevValue) {
        gsap.fromTo(numberEl,
            { color: 'white', y: -4 },
            { color: colour, y: 0, duration: 0.05, ease: 'power1.out' }
        )
        prevValue = value
    }
</script>

<div class="movement-stats">
    <!-- Corner triangles -->
    <div class="triangle" style="border-color: transparent transparent {colourScheme} transparent; border-width: 0 0 200px 450px;"></div>
    <div class="triangle" style="border-color: transparent transparent {colourScheme} transparent; border-width: 0 0 300px 250px;"></div>

    <!-- Number -->
    {#if !$characterInItemPhase}
        <div class="stats-content">
            <div
                class="number"
                bind:this={numberEl}
                style="color: {colour}; font-size: {fontSize};"
            >
                {Math.round(value * 10) / 10}
            </div>
        </div>
    {/if}
</div>

<style>
    .movement-stats {
        position: fixed;
        bottom: 0;
        right: 0;
        width: 220px;
        height: 220px;
        pointer-events: none;
        z-index: 45;
    }

    .triangle {
        position: absolute;
        bottom: 0;
        right: 0;
        width: 0;
        height: 0;
        border-style: solid;
        opacity: 0.4;
        pointer-events: none;
    }

    .stats-content {
        position: absolute;
        bottom: 3rem;
        right: 5rem;
        display: flex;
        align-items: flex-end;
        justify-content: flex-end;
    }

    .number {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: bold;
        font-style: italic;
        text-shadow: 8px 8px rgba(0, 0, 0, 0.4);
        line-height: 1;
        transition: font-size 0.2s ease;
    }
</style>