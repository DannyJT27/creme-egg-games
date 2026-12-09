<script lang="ts">
    import { dimensionalMapSectionList, characterList, mapScrollPosition, currentCharIdTurn, fireDimensionUpdate } from '../store/store'
    import type { MapSectionLayout, GameCharacter } from '../types/types'
    import { MapDimension } from '../types/types'
    import { getTileDimension } from '../helpers/map-utils'
    import { getCurrentTurnCharObj } from '../helpers/char-utils'
    import CharacterGameIcon from './CharacterGameIcon.svelte'
    import MapSection from './MapSection.svelte'

    let el: HTMLDivElement

    // The dimension the current turn character is in. The arguments are only there so this re-runs when the
    // turn changes or the characters update (e.g. someone moves through a portal)
    $: shownDimension = $fireDimensionUpdate ? currentTurnDimension($currentCharIdTurn, $characterList) : currentTurnDimension($currentCharIdTurn, $characterList)
    function currentTurnDimension(_turnId: unknown, _characters: GameCharacter[]): MapDimension {
        return getTileDimension(getCurrentTurnCharObj().onTile)
    }

    // Only the shown dimension's sections are displayed
    let sections: MapSectionLayout[]
    $: sections = $dimensionalMapSectionList[shownDimension] ?? []

    // Scroll the element when the store changes externally
    mapScrollPosition.subscribe(x => {
        if (el) el.scrollLeft = x
    })

    function onScroll() {
        mapScrollPosition.set(el.scrollLeft)
    }
</script>

<div
    class="board"
    bind:this={el}
    on:scroll={onScroll}
    on:wheel={(e) => { e.preventDefault(); el.scrollLeft += e.deltaY * 1.2 }}
>
    {#each sections as section, i}
      <MapSection mapContents={section} endOfDimension={i === sections.length - 1} />
    {/each}

    <!-- Every character stays mounted. Ones in another dimension are just hidden -->
    {#each $characterList as character (character.charId)}
        <div class="char-wrap" class:hidden={getTileDimension(character.onTile) !== shownDimension}>
            <CharacterGameIcon characterRef={character} />
        </div>
    {/each}
</div>

<style>
    .board {
        display: flex;
        flex-direction: row;
        overflow-x: auto;
        overflow-y: hidden;
        width: 100vw;
        height: 100vh;
        position: relative;
    }

    /* The wrapper adds no box of its own, so the icon is positioned exactly as before */
    .char-wrap {
        display: contents;
    }

    /* Inherited by the icon, so it's invisible and can't be clicked, but still mounted and measurable */
    .char-wrap.hidden {
        visibility: hidden;
    }
</style>