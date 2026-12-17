<script lang="ts">
    import { onDestroy, tick, type Component } from 'svelte'
    import { gsap } from 'gsap'
    import { closeMinigameDisplay, currentMinigame, practiceModeOn } from '../store/store'
    import type { MinigameRef } from '../constants/minigames'
    // Every single minigame component vvv
    import MG_ThinkerChallenge from './1p-minigames/MG_ThinkerChallenge.svelte';
    import MG_CountdownNumberSolo from './1p-minigames/MG_CountdownNumberSolo.svelte';
    import MG_Blackjack from './1p-minigames/MG_Blackjack.svelte';
    import MG_LimboKeysSolo from './1p-minigames/MG_LimboKeysSolo.svelte';
    import MG_Balatro from './1p-minigames/MG_Balatro.svelte';
    import MG_Wordle from './1p-minigames/MG_Wordle.svelte';
    import MG_LimboKeysAll from './Ap-minigames/MG_LimboKeysAll.svelte';
    import MG_LuggageRestrictions from './Ap-minigames/MG_LuggageRestrictions.svelte';
    import MG_Coyote from './Ap-minigames/MG_Coyote.svelte';
    import MG_RussianRoyaleBoth from './Ap-minigames/MG_RussianRoyaleBoth.svelte'
    import MG_CountdownWords from './Ap-minigames/MG_CountdownWords.svelte'
    import MG_StrategySteps from './Ap-minigames/MG_StrategySteps.svelte'
    import MG_HairyChest from './Ap-minigames/MG_HairyChest.svelte'
    import MG_Coordinates from './Ap-minigames/MG_Coordinates.svelte'
    import MG_ImposterCategories from './Ap-minigames/MG_ImposterCategories.svelte'
    import MG_Poker from './Ap-minigames/MG_Poker.svelte'
    import MG_FiveCardPoker from './Ap-minigames/MG_FiveCardPoker.svelte'

    // Register each minigame's component 
    const MINIGAME_COMPONENTS: Partial<Record<MinigameRef, Component>> = {
        // Solo games
        balatro:                        MG_Balatro,
        blackjack:                      MG_Blackjack,
        countdown_numbers_solo:         MG_CountdownNumberSolo,
        limbo_keys_solo:                MG_LimboKeysSolo,
        thinking_of_a_number:           MG_ThinkerChallenge,
        wordle:                         MG_Wordle,
        
        
        // All_Player games
        coordinates:                    MG_Coordinates,
        countdown_words:                MG_CountdownWords,
        coyote:                         MG_Coyote,
        hairy_chest:                    MG_HairyChest,
        imposter_categories:            MG_ImposterCategories,
        limbo_keys_ffa:                 MG_LimboKeysAll,
        luggage_restrictions:           MG_LuggageRestrictions,
        poker:                          MG_Poker,
        poker_five:                     MG_FiveCardPoker,
        russian_royale_rng:             MG_RussianRoyaleBoth, // With config
        russian_royale_loaded:          MG_RussianRoyaleBoth, // With config
        strategy_steps:                 MG_StrategySteps,
    }

    // Extra props for minigames that share components to configure settings.
    const MINIGAME_PROPS: Partial<Record<MinigameRef, Record<string, unknown>>> = {
        russian_royale_rng:         { discordBulletChoice: false },
        russian_royale_loaded:      { discordBulletChoice: true },
    }
 
    let rootEl: HTMLElement
    let coverEl: HTMLElement
 
    let visible = false        // Keeps the wrapper mounted while it's on screen
    let contentReady = false   // Minigame mounts only once the screen is black, so its logic starts unseen
    let activeRef: MinigameRef | undefined = undefined
 
    $: GameComponent = activeRef ? MINIGAME_COMPONENTS[activeRef] : undefined
    $: gameProps = activeRef ? (MINIGAME_PROPS[activeRef] ?? {}) : {}
 
    async function slideIn() {
        visible = true
        await tick()
        gsap.killTweensOf([rootEl, coverEl])
        gsap.set(rootEl, { yPercent: 100 })
        gsap.set(coverEl, { opacity: 1 })
 
        gsap.timeline()
            .to(rootEl, { yPercent: 0, duration: 0.7, ease: 'power3.out' })
            .add(() => { contentReady = true })
            .to(coverEl, { opacity: 0, duration: 0.8, ease: 'power1.inOut' }, '+=0.15')
    }
 
    function slideOut() {
        gsap.killTweensOf([rootEl, coverEl])
        gsap.set(coverEl, { opacity: 1 }) // Hide the game before it leaves
        gsap.to(rootEl, {
            yPercent: 100,
            duration: 0.5,
            ease: 'power3.in',
            onComplete: () => {
                visible = false
                contentReady = false
                activeRef = undefined
            }
        })
    }
 
    function onMinigameChange(ref: MinigameRef | undefined) {
        if (ref === undefined) {
            if (visible) slideOut()
            return
        }
        activeRef = ref
        if (!visible) slideIn()
    }
 
    $: onMinigameChange($currentMinigame)
 
    function onCloseRequested(shouldClose: boolean) {
        if (!shouldClose) return
        closeMinigameDisplay.set(false)
        currentMinigame.set(undefined)
    }
 
    $: onCloseRequested($closeMinigameDisplay)
 
    onDestroy(() => {
        gsap.killTweensOf([rootEl, coverEl])
    })
</script>
 
{#if visible}
    <div class="minigame-root" bind:this={rootEl}>
        <div class="game-layer">
            {#if contentReady}
                {#if GameComponent}
                    <svelte:component this={GameComponent} {...gameProps} />
                {:else}
                    <!-- Placeholder for minigames that aren't registered yet -->
                    <div class="placeholder">
                        <p>Minigame "{activeRef}" isn't implemented yet.</p>
                        <button on:click={() => closeMinigameDisplay.set(true)}>Close</button>
                    </div>
                {/if}

                {#if $practiceModeOn}
                    <div class="practice-watermark" aria-hidden="true">PRACTICE MODE</div>
                {/if}
            {/if}
        </div>
        <div class="cover" bind:this={coverEl}></div>
    </div>
{/if}
 
<style>
    .minigame-root {
        position: fixed;
        inset: 0;
        z-index: 300;
        background: black;
        overflow: hidden;
    }
 
    .game-layer {
        position: absolute;
        inset: 0;
        isolation: isolate; /* For some z index stuff */
    }
 
    .cover {
        position: absolute;
        inset: 0;
        z-index: 1;
        background: black;
        pointer-events: none;
    }
 
    .placeholder {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        color: white;
    }

    .practice-watermark {
        position: absolute;
        z-index: 100;
        left: 1.5rem;
        bottom: 1rem;
        font-size: clamp(2rem, 7vw, 6rem);
        font-weight: 900;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        letter-spacing: 0.08em;
        line-height: 1;
        color: rgba(255, 255, 255, 0.12);
        pointer-events: none;
        user-select: none;
    }
</style>