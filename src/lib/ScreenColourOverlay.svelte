<script lang="ts">
    import { gsap } from 'gsap'
    import type { ScreenOverlay } from '../types/types'
    import { screenOverlays } from '../store/store';

    export let overlay: ScreenOverlay

    function removeOverlay(ref: string) {
        screenOverlays.update(overlays => overlays.filter(o => o.ref !== ref))
    }

    function animateIn(node: HTMLDivElement) {
        const restOpacity = overlay.restOpacity ?? 1
        const tl = gsap.timeline({ onComplete: () => { if (!overlay.persistUntilNextTurn) removeOverlay(overlay.ref) } })

        if (overlay.fadeInTime) {
            tl.fromTo(node,
                { opacity: 0 },
                { opacity: restOpacity, duration: overlay.fadeInTime / 1000, ease: 'power1.out' }
            )
        } else {
            tl.set(node, { opacity: restOpacity })
        }

        if(!overlay.persistUntilNextTurn) {
            if (overlay.restTime) {
                tl.to(node, { opacity: restOpacity, duration: overlay.restTime / 1000, ease: 'none' })
            }

            if (overlay.fadeOutTime) {
                tl.to(node, { opacity: 0, duration: overlay.fadeOutTime / 1000, ease: 'power1.out' })
            } else if (!overlay.restTime && !overlay.fadeInTime) {
                // No lifespan defined at all.
                tl.kill()
            }
        }
    }
</script>

<div 
    class="overlay" 
    use:animateIn 
    style="background: {overlay.colour};"
></div>

<style>
    .overlay {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 50;
    }
</style>