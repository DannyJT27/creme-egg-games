<script lang="ts">
    // Wrapper component that builds the main board (when not in a minigame)

    import Map from './Map.svelte'
    import MessagePopup from './MessageDisplay.svelte';
    import ChoicePopup from './ChoicePopup.svelte';
    import RollDiceButton from './RollDiceButton.svelte';
    import { rollingDiceDisplay, runningMinigame, screenOverlays } from '../store/store';
    import ScreenColourOverlay from './ScreenColourOverlay.svelte';
    import TurnPlayerStats from './TurnPlayerStats.svelte';
    import StatusEffects from './StatusEffects.svelte';
    import DescriptionBox from './DescriptionBox.svelte';
    import InventoryOpenButton from './InventoryOpenButton.svelte';
    import CardDisplay from './CardDisplay.svelte';
    import MovementDisplay from './MovementDisplay.svelte';
    import AlertDisplay from './AlertDisplay.svelte';
    import DiceRollDisplay from './DiceTurnRollDisplay.svelte';
    import TileChoiceText from './TileChoiceText.svelte';
    import InventoryItems from './InventoryItems.svelte';
    import ItemChoice from './ItemChoice.svelte';
    import Killfeed from './Killfeed.svelte';
    import MinigameHandler from './MinigameHandler.svelte';
    import Shop from './Shop.svelte';
    import EventDialogue from './EventDialogue.svelte';
    import OpenStatsButton from './OpenStatsButton.svelte';
    import PlayingCardChoice from './PlayingCardChoice.svelte';
    import AutosaveIndicator from './AutosaveIndicator.svelte';
    import FinalCutscene from './FinalCutscene.svelte';


    function temp() {
        console.log('All characters ready! Starting minigame...')
    }
</script>

<!-- Main Layers -->
<Map />
{#if $runningMinigame}
    <MinigameHandler />
{/if}
<FinalCutscene />

<!-- Constant UI Elements -->
<AutosaveIndicator />
<TurnPlayerStats />
<Killfeed />
<MovementDisplay />
<StatusEffects />
<OpenStatsButton />
<InventoryOpenButton />
<RollDiceButton />

<!-- Inventory -->
<InventoryItems />

<!-- Dice -->
{#if $rollingDiceDisplay}
    <DiceRollDisplay />
{/if}

<!-- Temporary Elements -->
<DescriptionBox />
<TileChoiceText />
<CardDisplay />
<MessagePopup />
<EventDialogue />
<ItemChoice />
<PlayingCardChoice />
<ChoicePopup />
<AlertDisplay />
<Shop />

<!-- Overlays -->
{#each $screenOverlays as overlay (overlay.ref)}
    <ScreenColourOverlay {overlay} />
{/each}

<!-- Use the class below to display a component in order to debug its appearence -->
<div class="debug-display-compononent">

</div>

<style>
    .debug-display-compononent {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        z-index: 99999;
    }
</style>