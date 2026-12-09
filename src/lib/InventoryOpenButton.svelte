<script lang="ts">
    import { currentCharIsBlind, getCharFromId, getCurrentTurnCharObj } from "../helpers/char-utils";
    import { awaitingDiceButton, currentCharIdTurn, characterInItemPhase, characterList, showingInventory, turnNum, currentlyExecutingActions} from "../store/store";

    $: displayCharRef = $turnNum > 0 ? $characterList && getCharFromId($currentCharIdTurn) : $characterList && getCharFromId($currentCharIdTurn)
    $: itemCount = displayCharRef.items.length

    $: disabled = currentCharIsBlind() || !$awaitingDiceButton || itemCount == 0 || $showingInventory || $currentlyExecutingActions || !getCurrentTurnCharObj().player

    async function clickInventoryButton() {
        showingInventory.set(true)
    }
</script>

{#if $characterInItemPhase}
    <div class="button-wrapper">
        <button class="corner-button" on:click={clickInventoryButton} disabled={disabled}>
            <img src="src/assets/other/inventory-icon.png" alt="button" />
        </button>
        {#if itemCount > 0}
            <div class="item-badge">{itemCount}</div>
        {/if}
    </div>
{/if}

<style>
    .button-wrapper {
        position: fixed;
        bottom: 210px;
        right: 40px;
        width: 150px;
        height: 150px;
        z-index: 50;
    }

    .corner-button {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 150px;
        background: linear-gradient(65deg, #645429, #b18758);
        border: none;
        border-radius: 12px;
        cursor: pointer;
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

    .item-badge {
        position: absolute;
        top: -15px;
        right: -15px;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        border: 2px solid black;
        background: #6b524e;
        color: #ffffff;
        font-size: 1.3rem;
        font-weight: bold;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
    }
</style>