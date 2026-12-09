<script lang="ts">
    import type { Tile } from "../types/types";

    export let from: Tile
    export let to: Tile

    // Centre points of each tile
    $: x1 = from.pos.x + 45
    $: y1 = window.innerHeight - (from.pos.y + 45)
    $: x2 = to.pos.x + 45 
    $: y2 = window.innerHeight - (to.pos.y + 45)

    // Midpoint
    $: mx = (x1 + x2) / 2
    $: my = (y1 + y2) / 2

    // Angle for arrowhead
    $: angle = Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI)
</script>

<svg class="connector">
    {#if to.mapSection == from.mapSection}
        <line {x1} {y1} {x2} {y2} />
        <!-- Arrowhead at midpoint -->
        <polygon
            points="-8,-6 8,0 -8,6"
            transform="translate({mx},{my}) rotate({angle})"
        />
    {/if}
</svg>

<style>
    .connector {
        position: absolute;
        bottom: 0;
        left: 0;
        opacity: 40%;
        width: 100%;
        height: 100%;
        pointer-events: none;
    }
</style>