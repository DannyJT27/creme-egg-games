<script lang="ts">
    import { fade } from 'svelte/transition'
    import { charHasEffect, getCurrentTurnCharObj } from '../helpers/char-utils'
    import { formatMessage } from '../helpers/msg-html-formatter'
    import CharacterSprite from './CharacterSprite.svelte'
    import {awaitingChoice, choicePrompt, choiceList, lastChoiceSelectionIndex, currentCharIdTurn, showingDialogue, dialogueText, characterList, choiceIgnoreStupidity} from '../store/store'
    import { randomWholeNumberRange, singleElementFromBalancedList } from '../helpers/rng';
    import { get } from 'svelte/store';

    $: displayInfo = $currentCharIdTurn ? getCurrentTurnCharObj().display : getCurrentTurnCharObj().display
    $: ingoreStupidity = $choiceIgnoreStupidity
    $: colourScheme = displayInfo.iconColour ?? '#DDDDDD'
    const CHOICE_COLOURS = ['#888888', '#999999']

    function select(index: number) {
        lastChoiceSelectionIndex.set(index + 1)
        awaitingChoice.set(false)
    }

    let dialogueLine: string = '' // Empty string = no dialogue box shown
    let randomChoice = 0 // 0 = no random choice

    $: if ($awaitingChoice) dialogueLine = checkForRandomChoice()
    function checkForRandomChoice(): string {
        // The random choice visual dialogue triggers if:
        // - The character has 'stupidity' OR
        // - The character is a Bot

        if(!ingoreStupidity && (!getCurrentTurnCharObj().player || charHasEffect(getCurrentTurnCharObj(), "stupidity"))) {
            randomChoice = randomWholeNumberRange(1, $choiceList.length)
            
            // The dialogue to display is then chosen based on context of the choice
            if(!getCurrentTurnCharObj().player) {
                // Bot Dialogues
                if(get(characterList).map(c => c.display.displayName).includes($choiceList[0])) {
                    // Character choices are names for slightly different dialogues
                    return singleElementFromBalancedList([
                        "You.",
                        "I choose " + $choiceList[randomChoice - 1] + ".",
                        $choiceList[randomChoice - 1] + ".",
                    ])
                } else {
                    return singleElementFromBalancedList([
                        "I choose Option " + randomChoice + ".",
                        "Option " + randomChoice + ".",
                        "This one.",
                        "I have decided."
                    ])
                }
            } 
            else {
                // Stupidity Dialogues
                return singleElementFromBalancedList([
                    "uhhhh... this one?",
                    "I guess I'll go with this...",
                    "Yeah that.",
                    "Idk lowkey..",
                    "uhmmmmmm..",
                    "That's a great question...",
                    "Eeny meeny miny moe...",
                ])
            }
        } else {
            randomChoice = 0
            return '' // No dialogue and choice is unrestricted
        }
    }
</script>

{#if $awaitingChoice}
    <div class="overlay">
        <div class="stack">
            {#if dialogueLine}
                <div
                    class="dialogue-box"
                    style="border-color: {colourScheme}; box-shadow: 0 8px 32px rgba(0,0,0,0.6), 0 0 14px {colourScheme}66;"
                >
                    <svg width="100" height="100" viewBox="0 0 130 130" pointer-events="none">
                        <CharacterSprite
                            charInfo={displayInfo}
                            id="choice_dialogue_sprite"
                            size={120}
                            onClickRect={() => {}}
                        />
                    </svg>
                    <div class="dialogue-text" in:fade|global={{ duration: 400 }}>
                        {dialogueLine}
                    </div>
                </div>
            {/if}

            <div class="popup" style="background-color: color-mix(in srgb, {colourScheme} 50%, transparent);">
                <p class="prompt">{@html formatMessage($choicePrompt)}</p>
                <div class="choices">
                    {#each $choiceList as choice, i}
                        <button
                            class="choice"
                            class:dimmed={randomChoice !== 0 && randomChoice !== i + 1}
                            style="background: {CHOICE_COLOURS[i % CHOICE_COLOURS.length]};"
                            disabled={randomChoice !== 0 && randomChoice !== i + 1}
                            on:click={() => select(i)}
                        >
                            {@html formatMessage(choice)}
                        </button>
                    {/each}
                </div>
            </div>
        </div>
    </div>
{/if}

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100;
    }

    .stack {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.5rem;
        width: 100%;
        max-width: 700px;
        max-height: 92vh;
    }

    .dialogue-box {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 1rem;
        width: 100%;
        min-height: 110px;
        padding: 0.8rem 1.2rem;
        box-sizing: border-box;
        flex-shrink: 0;
        background: linear-gradient(160deg, rgba(30, 30, 40, 0.95), rgba(10, 10, 18, 0.95));
        border: 4px solid #DDDDDD;
        border-radius: 14px;
        pointer-events: none;
    }

    .dialogue-box svg {
        flex-shrink: 0;
    }

    .dialogue-text {
        flex: 1;
        color: #ffffff;
        font-family: 'Georgia', serif;
        font-size: 1.3rem;
        line-height: 1.4;
        white-space: pre-wrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
        user-select: none;
    }

    .popup {
        border-radius: 12px;
        padding: 2rem;
        min-width: 400px;
        max-width: 700px;
        width: 100%;
        box-sizing: border-box;
        flex: 0 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
    }

    .prompt {
        font-size: 1.8rem;
        font-weight: 500;
        text-align: center;
        margin: 0;
        color: white;
        text-shadow: 1px 1px rgba(0, 0, 0, 0.4);
        flex-shrink: 0;
    }

    .choices {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        padding: 0 0.75rem;
    }

    .choices::-webkit-scrollbar {
        width: 6px;
    }

    .choices::-webkit-scrollbar-track {
        background: rgba(0, 0, 0, 0.2);
        border-radius: 3px;
    }

    .choices::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.4);
        border-radius: 3px;
    }

    .choice {
        width: 100%;
        padding: 0.75rem 1rem;
        border-radius: 8px;
        border: none;
        color: white;
        font-size: 1.4rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        cursor: pointer;
        text-align: left;
        text-shadow: 1px 1px rgba(0, 0, 0, 0.3);
        transition: filter 0.15s ease, transform 0.1s ease;
    }

    .choice:hover {
        filter: brightness(1.15);
        transform: scaleX(1.02);
    }

    .choice:hover:not(:disabled) {
        filter: brightness(1.15);
        transform: scaleX(1.02);
    }

    .choice:disabled {
        cursor: not-allowed;
    }

    .choice.dimmed {
        filter: brightness(0.35);
    }
</style>