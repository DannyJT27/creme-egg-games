<script lang="ts">
    import { gsap } from 'gsap'
    import { runTransitionOverlay, transitionOverlayDuration } from '../store/store'
    import { get } from 'svelte/store'

    let el: HTMLDivElement

    $: if (el) {
        if ($runTransitionOverlay) {
            gsap.to(el, {
                opacity: 1,
                duration: get(transitionOverlayDuration),
                ease: 'power1.out'
            })
        } else {
            gsap.to(el, {
                opacity: 0,
                duration: get(transitionOverlayDuration),
                ease: 'power1.out'
            })
        }
    }
</script>
<div class="transition-overlay" bind:this={el}></div>

<style>
    .transition-overlay {
        position: fixed;
        inset: 0;
        background: black;
        opacity: 0;
        pointer-events: none;
        z-index: 500;
    }
</style>