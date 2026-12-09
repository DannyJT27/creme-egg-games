<script lang="ts">
    import { onMount } from 'svelte'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import { closeMinigameDisplay,minigameRoundResult } from '../../store/store'
    import { getSoloMinigamePlayer } from '../../helpers/char-utils';
 
    // THIS ISN'T AN ACTUAL COMPONENT. IT CONTAINS THE TEMPLATE FOR MINIGAMES TO BE BUILT FROM

    // -- Config --


    // -- State --
    type ThisGameState = {

    }

    function createInitialState(): ThisGameState {
        return {

        }
    }

    let state: ThisGameState = createInitialState()

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    // -- Init --
    function init() {
        state = createInitialState()
    }

    // ---- Game loop ------------------------------------------------------
    // tbc


    // Call when the player is done: upload results to the store here.
    function end() {
        minigameRoundResult.set([
            {char: getSoloMinigamePlayer(), score: /*state.won ? 1 : 0*/ 1, moneyChange: 0}
        ])
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />

 
    <div class="sprite">
        <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
        <svg viewBox="0 0 90 90" overflow="visible">
            <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["jimbo"]} id="minigame_sprite" />
        </svg>
    </div>
 

</div>
 
<style>
    .minigame {
        position: absolute;
        inset: 0;
        overflow: hidden;
        color: white;
    }
 
    .sprite {
        position: absolute;
        z-index: 1;
        left: 50%;
        top: 36%;
        transform: translate(-50%, -50%);
        /* Explicit width AND height so the sprite always has room to render */
        width: clamp(96px, 16vw, 180px);
        aspect-ratio: 1;
    }
 
    .sprite svg {
        display: block;
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));
    }
</style>