<script lang="ts">
  import type { MapSectionLayout } from '../types/types';
  import MapTile from './MapTile.svelte'
  import { getWidthOfMapSection } from '../helpers/map-utils';

  export let mapContents: MapSectionLayout
  export let endOfDimension: boolean
</script>

<div class="map-section" style="width: {getWidthOfMapSection(mapContents, endOfDimension)}px; background: linear-gradient({mapContents.bgColour.dir}deg, {mapContents.bgColour.cols.join(', ')});">
    {#each mapContents.tileList as tile}
        <MapTile tileRef={tile} />
    {/each}
</div>

<style>
    .map-section {
        height: 100vh;
        flex-shrink: 0;
        position: relative;
    }

    .map-section::before,
    .map-section::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        width: 8px;
        pointer-events: none;
        z-index: 1;
    }

    .map-section::before {
        left: 0;
        background: linear-gradient(to right, rgba(0, 0, 0, 1), transparent);
    }

    .map-section::after {
        right: 0;
        background: linear-gradient(to left, rgba(0, 0, 0, 1), transparent);
    }

</style>