<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import type { ColourGradient } from '../../types/types';
    import { get } from 'svelte/store';
    import { currentMinigame } from '../../store/store';
    import { ALL_MINIGAMES } from '../../constants/minigames';

    export let colScheme: ColourGradient = ALL_MINIGAMES[get(currentMinigame) ?? "thinking_of_a_number"].colourScheme
    export let speed: number = 4 // How fast the colours flow, in % of one full colour cycle per second (4 = one cycle every 25s)

    let offset = 0
    let rafId: number

    function frame(t: number) {
        offset = ((t / 1000) * speed) % 100
        rafId = requestAnimationFrame(frame)
    }

    // Colours repeat seamlessly: the first colour is appended at the end, and the whole
    // set of stops slides along the gradient line, wrapping around via repeating-linear-gradient.
    $: stops = [...colScheme.cols, colScheme.cols[0]]
        .map((c, i) => `${c} ${offset + (i * 100) / colScheme.cols.length}%`)
        .join(', ')

    $: background = colScheme.cols.length > 0 ? `repeating-linear-gradient(${colScheme.dir}deg, ${stops})` : 'black'

    onMount(() => {
        rafId = requestAnimationFrame(frame)
    })

    onDestroy(() => {
        cancelAnimationFrame(rafId)
    })
</script>

<div class="bg" style:background></div>

<style>
    .bg {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }
</style>