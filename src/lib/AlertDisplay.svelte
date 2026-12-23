<script lang="ts">
    import { gsap } from 'gsap'
    import { showingAlert, alertDisplayDetails, alertItemDisplay } from '../store/store'
    import { formatMessage, stripMessageColours } from '../helpers/msg-html-formatter';
    import ItemDisplay from './ItemDisplay.svelte';

    $: message = formatMessage($alertDisplayDetails.message ?? "!")
    $: gradient = $alertDisplayDetails.colour
        ? `linear-gradient(${$alertDisplayDetails.colour.dir}deg, ${$alertDisplayDetails.colour.cols.join(", ")})`
        : 'white'
    $: fontSize = Math.max(2.5, 15 / (Math.sqrt(stripMessageColours($alertDisplayDetails.message).length) ?? 6))

    function animateIn(node: HTMLDivElement) {
        gsap.timeline()
        .fromTo(node,
            { y: '40vh', rotation: -30, opacity: 1 },
            { y: 0, rotation: 0, opacity: 1, duration: 0.4, ease: 'power2.out' }
        )
        .to(node, {
            opacity: 0,
            duration: 0.2 + (0.02 * Math.min(message.length, 40)),
            onComplete: () => showingAlert.set(false)
        })
    }
</script>

{#if $showingAlert}
    <div class="overlay">
        <div class="alert" use:animateIn>
            <p style="background: {gradient}; -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; filter: drop-shadow(2px 3px 2px rgba(0,0,0,1)); font-size: {fontSize}rem;">
                {@html message}
            </p>
            {#if $alertItemDisplay}
                <div class="item-display-wrapper">
                    <ItemDisplay item={$alertItemDisplay} size={120} />
                </div>
            {/if}
        </div>
    </div>
{/if}

<style>
    .overlay {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        z-index: 400;
    }

    .alert {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-weight: 700;
        text-align: center;
        max-width: 700px;
        padding: 1rem 2rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
    }

    .item-display-wrapper {
        filter: drop-shadow(2px 3px 6px rgba(0,0,0,0.8));
    }
</style>