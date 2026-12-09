<script lang="ts">
    import { getCharFromId } from '../helpers/char-utils';
    import { formatMessage } from '../helpers/msg-html-formatter';
    import { showingMessage, messageToDisplay, messageCharacterToDisplay, currentCharIdTurn, characterInputOnTurn, messageItemToDisplay } from '../store/store'
    import { gsap } from 'gsap'
    import CharacterSprite from './CharacterSprite.svelte';
    import ItemDisplay from './ItemDisplay.svelte';
    import { hideDescription } from '../helpers/map-utils';

    let el: HTMLElement
    
    $: colourScheme = getCharFromId($currentCharIdTurn).display.iconColour ?? '#DDDDDD'
    $: parsedMessage = formatMessage($messageToDisplay)
    $: displayCharRef = $messageCharacterToDisplay
    $: displayItemRef = $messageItemToDisplay

    function animateIn(node: HTMLElement) {
        el = node
        gsap.fromTo(node,
            { y: 60, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.3, ease: 'power2.out' }
        )
    }

    function animateOut() {
        gsap.to(el, {
            y: 60,
            opacity: 0,
            duration: 0.2,
            ease: 'power2.in',
            onComplete: () => {hideDescription(), showingMessage.set(false)} // Resume action execution once the message closes
        })
    }
</script>

{#if $showingMessage}
    <div class="overlay">
        <div class="popup" use:animateIn style="border: 8px solid {colourScheme};">
            {#if displayCharRef || displayItemRef}
                <div class="media-row">
                    {#if displayCharRef}
                        <svg width={120} height={120} viewBox="7.5 15 75 70" style="display: block; margin: 0 auto;">
                            <CharacterSprite charInfo={displayCharRef} id={"msg_" + displayCharRef.refName}/>
                        </svg>
                    {/if}
                    {#if displayItemRef}
                        <ItemDisplay item={displayItemRef} size={120} />
                    {/if}
                </div>
            {/if}
            <p>{@html parsedMessage}</p>
            <button on:click={animateOut} style="background: {colourScheme};">
                Understood.
            </button>
        </div>
    </div>
{/if}

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.3);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100;
    }

    .popup {
        background: linear-gradient(#c9c9c9, #979797);
        border-radius: 12px;
        padding: 2rem;
        min-width: 300px;
        max-width: 700px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
    }

    .media-row {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 1.5rem;
    }

    p {
        font-size: 1.3rem;
        text-align: center;
        margin: 0;
    }

    button {
        padding: 0.5rem 2rem;
        border-radius: 8px;
        border: none;
        background: #4a7c4e;
        color: black;
        font-size: 1rem;
        font-weight: bold;
        cursor: pointer;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
    }

    button:hover {
        background: #3a6c3e;
    }
</style>