<script lang="ts">
    import { currentCharIsBlind, getCurrentTurnCharObj } from "../helpers/char-utils";
    import { actionQueue, awaitingDiceButton, botHasItemsToUse, characterInItemPhase, characterInputOnTurn, currentlyExecutingActions, movementsRemaining, rollingDiceDisplay, showingInventory, turnNum } from "../store/store";

    async function clickDiceButton() {
        characterInputOnTurn.set(true)
        rollingDiceDisplay.set(true)
        awaitingDiceButton.set(false)
    }
</script>

{#if $characterInItemPhase}
    <button class="corner-button" 
        style:z-index={currentCharIsBlind() ? 60 : 50}
        on:click={clickDiceButton} 
        disabled={
            !$awaitingDiceButton ||         // Doing something other than waiting to be pressed
            $showingInventory ||            // Inside inventory
            $currentlyExecutingActions ||   // Doing something
            $botHasItemsToUse               // Waiting for a bot to finish using its items
        }>
        <img src="src/assets/other/dice-icon.png" alt="button" />
    </button>
{/if}

<style>
    .corner-button {
        position: fixed;
        bottom: 40px;
        right: 40px;
        width: 150px;
        height: 150px;
        background: linear-gradient(135deg, #a8a8a8, #e8e8e8);
        border: none;
        border-radius: 12px;
        cursor: pointer;
        z-index: 50;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
        transition: filter 0.15s ease, transform 0.1s ease;
        padding: 0;
        overflow: hidden;
    }

    img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    .corner-button:disabled {
        filter: brightness(0.6);
        cursor: not-allowed;
        pointer-events: none;
    }

    .corner-button:hover {
        filter: brightness(1.15);
        transform: scale(1.05);
    }

    .corner-button:active {
        transform: scale(0.97);
    }
</style>