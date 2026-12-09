<script lang="ts">
    import { onMount } from "svelte";
    import { getTileGlobalXPos } from "../helpers/map-utils";
    import type { GameCharacter, Tile } from "../types/types";
    import { gsap } from 'gsap';
    import { animateBigJumpToTile, animateDeath, animateTeleportToTile, animateEndSceneWalkOffScreen, animateWalkToTile, revertAnimateDeath} from "../helpers/char-animations";
    import CharacterSprite from './CharacterSprite.svelte'
    import { isCharsCurrentTurn } from "../helpers/char-utils";
    import {
        characterMoveAnimation,
        playEndingCutsceneForCharacter,
        turnCharReachedEnding,
        turnNum
    } from "../store/store";
    import { get } from "svelte/store";

    export let characterRef: GameCharacter
    export let size: number = 90
    $: charInfo = characterRef
    $: myTurn = $turnNum >= 0 && isCharsCurrentTurn(charInfo)

    function xPosOffset() : number {
        return 5
    }
    function yPosOffset() : number {
        return 0
    }

    // GSAP Animations:
    let el: SVGElement
    let currentTile = characterRef.onTile
    let isWalkingOffScreen = false
    let hasPlayedEndingCutscene = false
    let wasCutsceneOverlayOpen = false

    $: isCutsceneActive = isWalkingOffScreen || Boolean($playEndingCutsceneForCharacter)

    function syncToCurrentTile() {
        if (!el) return
        currentTile = charInfo.onTile
        animateTeleportToTile(
            el,
            getTileGlobalXPos(charInfo.onTile) + xPosOffset(),
            charInfo.onTile.pos.y + yPosOffset()
        )
    }

    onMount(() => {
        gsap.set(el, {
            left: getTileGlobalXPos(charInfo.onTile) + xPosOffset(),
            bottom: charInfo.onTile.pos.y + yPosOffset(),
            zIndex: 1,
        })
    })

    // Bring to front when it's my turn or during the ending sequence
    $: if (el && (myTurn || isCutsceneActive)) {
        gsap.set(el, { zIndex: 10 })
    }

    $: if (el && !myTurn && !isCutsceneActive) {
        gsap.set(el, { zIndex: 1 })
    }

    // Ending Cutscene Walk-Off Trigger
    $: if (el && myTurn && $turnCharReachedEnding && !isWalkingOffScreen && !hasPlayedEndingCutscene) {
        triggerEndingCutscene()
    }

    $: if (!$turnCharReachedEnding) {
        hasPlayedEndingCutscene = false
    }

    // Re-sync position to charInfo.onTile as soon as the ending cutscene closes
    $: if ($playEndingCutsceneForCharacter) {
        wasCutsceneOverlayOpen = true
    } else if (wasCutsceneOverlayOpen) {
        wasCutsceneOverlayOpen = false
        syncToCurrentTile()
    }

    async function triggerEndingCutscene() {
        isWalkingOffScreen = true
        hasPlayedEndingCutscene = true

        const startX = getTileGlobalXPos(charInfo.onTile) + xPosOffset()
        const startY = charInfo.onTile.pos.y + yPosOffset()

        await animateEndSceneWalkOffScreen(
            el,
            startX,
            startY,
            () => ({
                x: getTileGlobalXPos(charInfo.onTile) + xPosOffset(),
                y: charInfo.onTile.pos.y + yPosOffset(),
            })
        )

        isWalkingOffScreen = false
        syncToCurrentTile()
    }

    // Normal Tile Movement
    $: if (el && !isCutsceneActive && charInfo.onTile !== currentTile) {
        const fromX = getTileGlobalXPos(currentTile) + xPosOffset()
        const fromY = currentTile.pos.y + yPosOffset()
        const toX = getTileGlobalXPos(charInfo.onTile) + xPosOffset()
        const toY = charInfo.onTile.pos.y + yPosOffset()
        currentTile = charInfo.onTile

        const anim = get(characterMoveAnimation)
        if (anim === "jump") animateBigJumpToTile(el, fromX, fromY, toX, toY, charInfo.moveSpeed / 500)
        else if (anim === "walk") animateWalkToTile(el, fromX, fromY, toX, toY, charInfo.moveSpeed / 1000)
        else animateTeleportToTile(el, toX, toY)
    }

    // Fatal Damage
    $: if (el && charInfo.currentHealth <= 0) {
        animateDeath(el, 0.2)
    }
    $: if (el && charInfo.currentHealth > 0) {
        revertAnimateDeath(el)
    }
</script>

<svg
    bind:this={el}
    width={size}
    height={size}
    viewBox={'0 0 ' + (size * 1.1) + ' ' + (size * 1.1)}
    class="character"
    style="filter: drop-shadow(2px 4px 6px rgba(0,0,0,0.3));"
    pointer-events="none"
>
    <CharacterSprite
        charInfo={charInfo.display}
        id={"board_" + charInfo.charId}
        size={size}
    />
</svg>

<style>
    .character {
        display: block;
        position: absolute;
        z-index: 1;
    }
</style>