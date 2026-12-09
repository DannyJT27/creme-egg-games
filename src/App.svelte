<script lang="ts">
    import { initGame } from './helpers/init';
    import { runGameLoop } from './helpers/gameloop';
    import MainGameBoard from './lib/MainGameBoard.svelte';
    import StartMenu from './lib/StartMenu.svelte';
    import { addMusic, removeMusic } from './helpers/music';
    import TransitionOverlay from './lib/TransitionOverlay.svelte';
    import { runAction_transitionIn } from './helpers/actions';

    console.log("--- GAME LOADING... ---");
    initGame();

    let showStartMenu = true;
    addMusic("menu", 1)

    async function startGame(fromSave: boolean) {
        removeMusic("menu")
        await runAction_transitionIn(0.5); // Transitions out inside gameloop
        showStartMenu = false;
        await runGameLoop(fromSave);
    }
</script>

<TransitionOverlay />
<MainGameBoard />

{#if showStartMenu}
    <StartMenu onStart={startGame} />
{/if}

<style>
    :global(*, *::before, *::after) {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
    }

    :global(body) {
        overflow: hidden;
    }
</style>