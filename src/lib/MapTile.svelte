<script lang="ts">
    import { getTileGlobalXPos, getTileLocalId, hideDescription, showDescription } from "../helpers/map-utils";
    import type { ColourGradient, Tile } from "../types/types"
    import TileConnectionArrow from "./TileConnectionArrow.svelte";
    import { descriptionBoxExtraLines, fireTileUpdate, tileChoiceId, tileIdsToChoose } from "../store/store";
    import { charHasEffect, getCurrentTurnCharObj } from "../helpers/char-utils";
    import { SHOW_ALL_TILE_CONNECTIONS } from "../constants/game-config";

    export let tileRef: Tile
    $: tileInfo = $fireTileUpdate ? tileRef : tileRef
    $: isChoosable = $tileIdsToChoose.includes(tileInfo.tileId)
    let hovered = false
    $: tileFilter = $tileIdsToChoose.length == 0 ? (hovered ? 'brightness(1.3)' : '') : (isChoosable ? (hovered ? 'brightness(2)' : 'brightness(1.5)') : (hovered ? 'brightness(0.8)' : 'brightness(0.5)')) 
    
    // Hidden tiles:
    const HIDDEN_IMAGE = 'unknown'
    const HIDDEN_HUE_PER_PX = 0.2 // Higher = more colours
    const HIDDEN_SATURATION = 40

    // Glass tiles:
    const SEE_THROUGH_TILES = ['glassBridge', 'glassBridge_brittle']
    $: seeThrough = !hideTile && SEE_THROUGH_TILES.includes(tileInfo.type.ref)

    // Dangersense
    $: redTint = $fireTileUpdate ? 
        (tileInfo.traps.some(t => !t.type.notDangerous) || tileInfo.type.ref === "glassBridge_brittle") && charHasEffect(getCurrentTurnCharObj(), "dangersense") : 
        (tileInfo.traps.some(t => !t.type.notDangerous) || tileInfo.type.ref === "glassBridge_brittle") && charHasEffect(getCurrentTurnCharObj(), "dangersense")

    function hiddenColour(x: number) : ColourGradient {
        const hue = x * HIDDEN_HUE_PER_PX
        return {
            cols: [`hsl(${hue}, ${HIDDEN_SATURATION}%, 72%)`, `hsl(${hue + 25}, ${HIDDEN_SATURATION}%, 62%)`, `hsl(${hue + 50}, ${HIDDEN_SATURATION}%, 68%)`],
            dir: 135
        }
    }
    $: hideTile = tileInfo.hidden || charHasEffect("global", "havoc_colourblind")
    $: colour = hideTile ? hiddenColour(getTileGlobalXPos(tileInfo)) : tileInfo.type.colour
    $: imageUrl = hideTile ? HIDDEN_IMAGE : tileInfo.type.imageUrl
</script>

<div
    class="tile"
    class:locked={tileInfo.locked}
    role="button"
    tabindex="0"
    style="left: {tileInfo.pos.x}px; bottom: {tileInfo.pos.y}px; filter: {tileFilter};"
    on:mouseenter={() => {
        hovered = true; 
        showDescription(
            hideTile
                ? { name: '?BATHBOMB[Hidden Tile]', description: "<i>This Tile is ?BATHBOMB[Hidden]. It will be revealed when a character steps on it.</i>", quip: undefined }
                : { ...tileInfo.type.info },
            tileInfo.regs
        );
        if(tileInfo.locked) descriptionBoxExtraLines.set(["This Tile is ?DEEPRED[Locked]. It cannot be Rerolled or Silenced."])
    }}
    on:mouseleave={() => {hovered = false; hideDescription()}}
    on:keydown={() => {}}
    on:click={() => {
        console.log(`x: ${getTileGlobalXPos(tileInfo)}, y: ${tileInfo.pos.y}, sec: ${tileInfo.mapSection}, id: ${tileInfo.tileId}, L-x: ${tileInfo.pos.x}, L-id: ${getTileLocalId(tileInfo)}, ref: `
        + tileInfo.type.ref)
        if (isChoosable) tileChoiceId.set(tileInfo.tileId)
    }}
>
    <div
        class="tile-inner"
        class:red-tint={redTint}
        style="background: linear-gradient({colour.dir}deg, {colour.cols.join(', ')}); opacity: {seeThrough ? 0.6 : 1};"
    >
        {#if imageUrl}
            <img src={'/src/assets/tiles/' + imageUrl + '.png'} alt="" class="tile-image" />
        {/if}
    </div>
</div>

{#if (hovered || SHOW_ALL_TILE_CONNECTIONS)}
    {#each tileInfo.nextTiles as next}
        <TileConnectionArrow from={tileInfo} to={next} />
    {/each}
    {#each tileInfo.prevTiles as prev}
        <TileConnectionArrow from={prev} to={tileInfo} />
    {/each}
{/if}

<style>
    .tile {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 90px;
        height: 90px;
        border-radius: 20px;
        position: absolute;
        border: 2px solid rgba(0, 0, 0, 0.8);
        box-shadow: 2px 4px 8px rgba(0, 0, 0, 0.2);
        transition: box-shadow 0.2s ease, filter 0.2s ease;
        cursor: pointer;
    }

    .tile.locked {
        border-color: #c40000;
    }

    .tile:hover {
        box-shadow: 4px 8px 16px rgba(0, 0, 0, 0.35);
        filter: brightness(1.12);
    }

    .tile-image {
        width: 90%;
        height: 90%;
        opacity: 50%;
        object-fit: contain;
        pointer-events: none;
    }

    .tile-inner {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 18px; /* The tile's 20px radius minus its 2px border */
    }

    .tile-inner.red-tint::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: rgba(220, 20, 20, 0.35);
        box-shadow: inset 0 0 12px rgba(255, 0, 0, 0.5);
        pointer-events: none;
    }
</style>