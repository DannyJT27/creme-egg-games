<script lang="ts">
    // MAIN MINIGAME TYPES:
    // - Solo -> 1 Player. Gain reward if won, and punishment if lost.
    // - Trivia -> 1 Player. Half of the solo games can be in Trivia form.
    // - Duel -> 2 Player (some with bots, some without). Winner gets reward, loser gets punishment.
    // - Turn Cycle -> All players (some with bots, some without). Rewards scale based on placement, as well as deciding turn order.

    import { onMount } from 'svelte'
    import { gsap } from 'gsap'
    import { runningMinigame, minigamePlayers, minigameGameChooser, minigameChoices, minigameRoundCountOverride, currentMinigame, practiceModeOn, minigameTotalResults, minigameRoundResult, minigameCurrentRoundNum, minigameHistory } from '../store/store'
    import { ALL_MINIGAMES, type MinigameRef } from '../constants/minigames'
    import CharacterSprite from './CharacterSprite.svelte'
    import { formatMessage } from '../helpers/msg-html-formatter'
    import { playSoundEffect } from '../helpers/sfx-audio';
    import type { ColourGradient, MinigameTypes, Precondition } from '../types/types';
    import { preconditionEval, waitForStoreValue } from '../helpers/action-utils/action-utils';
    import { get } from 'svelte/store';
    import { multipleElementsFromBalancedList } from '../helpers/rng';
    import { getCharDisplaySprite } from '../constants/characters';
    import { fade, fly } from 'svelte/transition';
    import MinigameDisplay from './MinigameDisplay.svelte';
    import { runAction_money } from '../helpers/actions';
    import { charRankingsFromMinigameResults } from '../helpers/minigame-utils';

    let topEl: HTMLElement
    let bottomEl: HTMLElement
    let leftEl: HTMLElement
    let rightEl: HTMLElement
    let choiceEl: HTMLElement

    onMount(() => {
        setThreeChoices() // First roll
        minigameTotalResults.set([]) // Clear results

        gsap.set(topEl,    { yPercent: -100 })
        gsap.set(bottomEl, { yPercent: 100 })
        gsap.set(leftEl,   { xPercent: -100 })
        gsap.set(rightEl,  { xPercent: 100 })

        const tl = gsap.timeline({ defaults: { duration: 1.5, ease: 'power3.out' } })
        tl.to(topEl,    { yPercent: 0 }, 0)
          .to(bottomEl, { yPercent: 0 }, 0)
          .to(leftEl,   { xPercent: 0 }, 0)
          .to(rightEl,  { xPercent: 0 }, 0)

        if (choiceEl) {
            gsap.fromTo(choiceEl, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', delay: 1.2 })
        }
    })

    let detailBgEl: HTMLElement | undefined

    function animateOut(): void {
        gsap.killTweensOf([topEl, bottomEl, leftEl, rightEl, choiceEl])
        if (choiceEl) choiceEl.style.pointerEvents = 'none'

        const overlays = [choiceEl, detailBgEl].filter(Boolean)

        gsap.timeline({ onComplete: () => runningMinigame.set(false) })
            .to(overlays, { opacity: 0, duration: 0.3, ease: 'power1.in' }, 0)
            .to(topEl,    { yPercent: -100, duration: 0.4, ease: 'power3.in' }, 0.25)
            .to(bottomEl, { yPercent: 100,  duration: 0.4, ease: 'power3.in' }, 0.25)
            .to(leftEl,   { xPercent: -100, duration: 0.4, ease: 'power3.in' }, 0.25)
            .to(rightEl,  { xPercent: 100,  duration: 0.4, ease: 'power3.in' }, 0.25)
    }

    let choices = [] as MinigameRef[]
    function setThreeChoices() {
        choices = multipleElementsFromBalancedList($minigameChoices, 3)
    }

    let selected: MinigameRef | null = null
    let playedPracticeRound: boolean = false // One max, so boolean
    let playedRounds: number = 0

    $: selectedGame = selected ? ALL_MINIGAMES[selected] : null
    $: maxGameRounds = ($minigameRoundCountOverride ?? (selectedGame?.maxRounds ?? 0))
    $: roundsLeft = maxGameRounds - playedRounds
    $: selectedCharDisplay = selectedGame ? getCharDisplaySprite(selectedGame.character) : null
    $: sortedLeaderboard = [...$minigameTotalResults].sort((a, b) => b.score - a.score)

    function gradientCss(g: ColourGradient): string {
        return `linear-gradient(${g.dir}deg, ${g.cols.join(', ')})`
    }

    function selectMinigame(ref: MinigameRef) {
        playSoundEffect("select", 0.3, 1)
        selected = ref
        playedPracticeRound = false
        playedRounds = 0
    }

    function backToChoices() {
        playSoundEffect("select", 0.3, 0.8)
        selected = null
    }

    function clickStart() {
        playedRounds += 1
        runMinigameRound(false)
    }

    function clickPractice() {
        playedPracticeRound = true
        runMinigameRound(true)
    }

    async function runMinigameRound(practice: boolean) {
        playSoundEffect("spark", 0.3, 2)
        practiceModeOn.set(practice)
        if(!selected) {console.error("ERROR: Tried to run undefined minigame?"); return;}
        minigameCurrentRoundNum.set(practice ? 1 : playedRounds)
        currentMinigame.set(selected)

        if(practice) return // No further action in this method is needed for a practice round

        await waitForStoreValue(currentMinigame, undefined) // Wait for minigame to end

        const roundResults = get(minigameRoundResult)
        // Apply this round's money changes straight away, so the next round's buy-in uses the updated money
        for (const r of roundResults) await runAction_money(r.char, r.moneyChange)

        // Add the results to the minigame session results
        minigameTotalResults.update(total => {
            const updated = total.map(t => ({ ...t })) // Copies, so the old store value isn't mutated
            for (const result of roundResults) {
                const existing = updated.find(t => t.char === result.char)
                if (existing) {
                    existing.score += result.score
                    existing.moneyChange += result.moneyChange
                } else {
                    updated.push({ ...result }) // A player who isn't in the total yet
                }
            }
            return updated
        })
    }

    // Close the minigame tab with the results finalised.
    // The results -> actions conversion will be handled inside the minigame action.
    function clickFinish() {
        const minigamePlayed = selected ?? "thinking_of_a_number" // selected is guaranteed to not be null when this button fires
        minigameHistory.update(history => ({
            ...history,
            [minigamePlayed]: (history[minigamePlayed] ?? 0) + 1
        }))
        // Record win in stats
        if(ALL_MINIGAMES[minigamePlayed].category === "all_players") charRankingsFromMinigameResults()[0].stats.minigameAllPlayerWins += 1
        animateOut()
    }

    const titles: Record<MinigameTypes, {text: string, bgCol: string}> = {
        solo:           {text: '?SOLO[Solo Challenge]',         bgCol: '#76c47b'},
        trivia:         {text: '?TRIVIA[Trivia]',               bgCol: '#afc271'},
        duel:           {text: '?DUEL[1vs1 Duel]',              bgCol: '#cc7a7a'},
        all_players:    {text: '?ALLP[Turn Cycle Minigame]',    bgCol: '#a87ac5'},
    }

    const flagLabels: Record<string, {tag: string, precondition: Precondition}> = {
        //affectsHealth:  {tag: '?HEALTH[Affects Health ❤]',         precondition: () => preconditionEval(true)},
        affectsMoney:       {tag: 'Uses ?MONEY[Money $]',               precondition: () => preconditionEval(true)},
        allowBots:          {tag: 'Allows ?METAL[Bots]',                precondition: () => preconditionEval(get(minigamePlayers).some(c => !c.player))},
        customDice:         {tag: 'Uses ?MOVE[Custom Dice]',            precondition: () => preconditionEval(get(minigamePlayers).some(c => c.dice.length > 1))},
        customDeck:         {tag: 'Uses ?DECK[Custom Deck]',            precondition: () => preconditionEval(true)},
        requiresLibrary:    {tag: 'Uses ?GRAY[Imported Library]',       precondition: () => preconditionEval(true)},
        requiresDiscord:    {tag: 'Uses ?BLUE[Discord]',                precondition: () => preconditionEval(true)},
    }
</script>

<div class="bg-root">
    <div class="triangle top"    style="background: {titles[ALL_MINIGAMES[$minigameChoices[0]].category].bgCol}" bind:this={topEl}></div>
    <div class="triangle bottom" style="background: {titles[ALL_MINIGAMES[$minigameChoices[0]].category].bgCol}" bind:this={bottomEl}></div>
    <div class="triangle left"   style="background: {titles[ALL_MINIGAMES[$minigameChoices[0]].category].bgCol}" bind:this={leftEl}></div>
    <div class="triangle right"  style="background: {titles[ALL_MINIGAMES[$minigameChoices[0]].category].bgCol}" bind:this={rightEl}></div>

    {#if selectedGame}
        <div
            class="detail-bg"
            bind:this={detailBgEl}
            style="background: {gradientCss({ ...selectedGame.colourScheme, cols: [...selectedGame.colourScheme.cols].reverse()})}"
            transition:fade={{ duration: 400 }}
        ></div>
    {/if}

    <div class="content" bind:this={choiceEl}>
        {#if selectedGame && selectedCharDisplay}
            <div class="detail" in:fly={{ y: 30, duration: 350, delay: 200 }} out:fade={{ duration: 180 }}>
                <div class="detail-main">
                    <svg class="detail-sprite" width={120} height={120} viewBox="7.5 15 75 70" pointer-events="none">
                        <CharacterSprite charInfo={selectedCharDisplay} id={"minigame_detail_sprite"} />
                    </svg>

                    <h1 class="detail-title">{@html formatMessage(selectedGame.info.name, selectedGame.colourScheme)}</h1>
                    {#if selectedGame.info.quip}
                        <p class="detail-quip">{@html formatMessage(selectedGame.info.quip)}</p>
                    {/if}

                    <div class="detail-body">
                        <div class="detail-description">
                            {@html formatMessage(selectedGame.info.description)}
                        </div>

                        <div class="detail-leaderboard">
                            <div class="leaderboard-title">Leaderboard</div>

                            <div class="leaderboard-list">
                                {#each sortedLeaderboard as entry (entry.char.charId)}
                                    <div class="leaderboard-row">
                                        <span class="leaderboard-name">
                                            {@html formatMessage(entry.char.display.displayName)}
                                        </span>
                                        <span class="leaderboard-score" class:negative={entry.score < 0}>
                                            {entry.score}
                                        </span>
                                    </div>
                                {:else}
                                    <div class="leaderboard-empty">No scores yet.</div>
                                {/each}
                            </div>
                        </div>
                    </div>
                </div>

                <div class="detail-buttons">
                    <!-- The back button only shows when a minigame hasn't been played yet -->
                    <!-- Once a round of a minigame is played (including practice), the back button changes to collect results -->
                    {#if playedRounds > 0}
                        <button class="detail-btn primary" disabled={selectedGame.enforceAllRounds && playedRounds < maxGameRounds} on:click={clickFinish}>Finish</button>
                    {:else}
                        <button class="detail-btn primary" disabled={playedPracticeRound} on:click={backToChoices}>Back</button>
                    {/if}
                    
                    <button class="detail-btn primary" disabled={
                        playedPracticeRound || 
                        playedRounds > 0 || 
                        ('disablePractice' in selectedGame && selectedGame.disablePractice)
                    } on:click={clickPractice}>Practice</button>
                    <button class="detail-btn primary" disabled={playedRounds === maxGameRounds} on:click={clickStart}>Start ({roundsLeft})</button>
                </div>
            </div>
        {:else}
            <div class="choice-view" in:fly={{ y: 30, duration: 350, delay: 200 }} out:fade={{ duration: 180 }}>
                <p class="title">
                    {@html formatMessage(titles[ALL_MINIGAMES[$minigameChoices[0]].category].text)}
                </p>

                {#if $minigameGameChooser}
                    <div class="chooser-row">
                        <svg width={80} height={80} viewBox="7.5 15 75 70" style="display: block; flex-shrink: 0;">
                            <CharacterSprite charInfo={$minigameGameChooser.display} id={"games_chooser"} />
                        </svg>
                        <p class="chooser-text" style="color: {$minigameGameChooser.display.iconColour};">
                            {$minigameGameChooser.display.displayName}, choose an option below.
                        </p>
                    </div>
                {/if}

                <div class="options-row">
                    {#each choices as ref}
                        {@const games = ALL_MINIGAMES[ref]}
                        {@const charDisplay = getCharDisplaySprite(games.character)}
                        <button class="option-btn" on:mouseenter={() => playSoundEffect("card_flip", 0.3, 1.5)} on:click={() => selectMinigame(ref)}>
                            {#if charDisplay}
                                <svg class="option-sprite" width={110} height={110} viewBox="7.5 15 75 70" pointer-events="none">
                                    <CharacterSprite charInfo={charDisplay} id={"minigame_choice_" + ref} />
                                </svg>
                            {/if}
                            <span class="option-name">{@html formatMessage(games.info.name, games.colourScheme)}</span>
                            {#if games.info.quip}
                                <span class="option-quip">{@html formatMessage(games.info.quip)}</span>
                            {/if}
                            <div class="flags">
                                {#each Object.entries(flagLabels) as [key, value]}
                                    {#await value.precondition() then show}
                                        {#if (games as any)[key] && show}
                                            <span class="flag">{@html formatMessage(value.tag)}</span>
                                        {/if}
                                    {/await}
                                {/each}
                            </div>
                        </button>
                    {/each}
                </div>
            </div>
        {/if}
    </div>

    <!-- The actual minigame logic is handled by the component below, which then calls the minigame's specific component to be run -->
    <MinigameDisplay />
</div>

<style>
    .bg-root {
        position: fixed;
        inset: 0;
        z-index: 200;
        overflow: hidden;
    }

    .triangle {
        position: absolute;
    }

    .top {
        top: 0; left: 0; right: 0;
        height: 60%;
        clip-path: polygon(0% 0%, 100% 0%, 50% 100%);
    }

    .bottom {
        bottom: 0; left: 0; right: 0;
        height: 60%;
        clip-path: polygon(50% 0%, 0% 100%, 100% 100%);
    }

    .left {
        top: 0; bottom: 0; left: 0;
        width: 60%;
        clip-path: polygon(0% 0%, 100% 50%, 0% 100%);
    }

    .right {
        top: 0; bottom: 0; right: 0;
        width: 60%;
        clip-path: polygon(100% 0%, 0% 50%, 100% 100%);
    }

    .content {
        position: absolute;
        inset: 0;
        display: grid;
        grid-template-columns: 100%;
        grid-template-rows: 100%;
        pointer-events: none;
        opacity: 0;
    }

    .title {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 3rem;
        font-weight: bold;
        color: white;
        text-shadow: 2px 3px 6px rgba(0,0,0,0.6);
        margin: 0;
        letter-spacing: 0.15em;
    }

    .chooser-row {
        display: flex;
        align-items: center;
        gap: 1rem;
        pointer-events: none;
    }

    .chooser-text {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.5rem;
        font-weight: bold;
        text-shadow: 1px 2px 4px rgba(0,0,0,0.7);
        margin: 0;
    }

    .options-row {
        display: flex;
        flex-direction: row;
        gap: 1.5rem;
        pointer-events: auto;
    }

    .option-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        width: 450px;
        height: 400px;
        padding: 1.25rem 1rem;
        background: rgba(255,255,255,0.15);
        border: 2px solid rgba(255,255,255,0.4);
        border-radius: 14px;
        cursor: pointer;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        backdrop-filter: blur(4px);
        transition: background 0.15s ease, transform 0.1s ease;
    }

    .option-btn:hover {
        background: rgba(255,255,255,0.28);
        transform: scale(1.04);
    }

    .option-btn:active {
        transform: scale(0.98);
    }

    .option-name {
        font-size: 1.8rem;
        font-weight: bold;
        color: white;
        text-shadow: 1px 2px 4px rgba(0,0,0,0.6);
        text-align: center;
    }

    .option-quip {
        font-size: 1.25rem;
        color: rgba(255,255,255,0.8);
        text-align: center;
        font-style: italic;
    }

    .option-sprite {
        display: block;
        flex-shrink: 0;
    }

    .flags {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
        justify-content: center;
        margin-top: auto;
    }

    .flag {
        font-size: 1rem;
        background: rgba(0,0,0,0.25);
        color: rgba(255,255,255,0.9);
        border-radius: 6px;
        padding: 0.15rem 0.5rem;
    }

    .choice-view {
        grid-area: 1 / 1;
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1.5rem;
    }

    .detail-bg {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .detail {
        grid-area: 1 / 1;
        align-self: stretch;
        justify-self: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        width: min(1440px, 96vw); /* Widened from 1200px to make room for the leaderboard */
        padding: 1.5rem 1rem 2rem;
        box-sizing: border-box;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        pointer-events: none;
    }

    /* Takes all the space above the buttons and centres its contents in it */
    .detail-main {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        width: 100%;
    }

    .detail-sprite {
        display: block;
        flex-shrink: 0;
    }

    .detail-title {
        margin: 0;
        font-size: 2.6rem;
        color: white;
        text-align: center;
        text-shadow: 2px 3px 6px rgba(0,0,0,0.6);
    }

    .detail-quip {
        margin: 0;
        font-size: 1.3rem;
        font-style: italic;
        color: rgba(255,255,255,0.85);
        text-align: center;
        text-shadow: 1px 2px 4px rgba(0,0,0,0.5);
    }

    .detail-body {
        margin-top: 0.5rem;
        display: flex;
        align-items: stretch;
        justify-content: center;
        gap: 1.2rem;
        width: 100%;
    }

    .detail-description {
        flex: 1;
        min-width: 0;
        padding: 1rem 1.5rem;
        box-sizing: border-box;
        background: rgba(0,0,0,0.25);
        border-radius: 14px;
        color: white;
        font-size: 1.2rem;
        line-height: 1.45;
        white-space: pre-line;
        text-shadow: 1px 1px 3px rgba(0,0,0,0.5);
    }

    .detail-buttons {
        display: flex;
        gap: 1rem;
        flex-shrink: 0;
        pointer-events: auto;
    }

    .detail-btn {
        width: 160px;
        padding: 0.6rem 0;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.3rem;
        font-weight: bold;
        color: white;
        background: rgba(255,255,255,0.18);
        border: 2px solid rgba(255,255,255,0.5);
        border-radius: 12px;
        cursor: pointer;
        backdrop-filter: blur(4px);
        transition: background 0.15s ease, transform 0.1s ease;
    }

    .detail-btn:hover {
        background: rgba(255,255,255,0.32);
        transform: scale(1.04);
    }

    .detail-btn:active {
        transform: scale(0.97);
    }

    .detail-btn.primary {
        background: rgba(255,255,255,0.32);
        border-color: white;
    }

    .detail-btn:disabled {
        filter: brightness(0.6);
        cursor: not-allowed;
        pointer-events: none;
    }

    .detail-leaderboard {
        flex: 0 0 210px; /* Thin fixed width */
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        padding: 1rem 1.1rem;
        background: rgba(0,0,0,0.25);
        border-radius: 14px;
        color: white;
        text-shadow: 1px 1px 1px rgba(0,0,0,0.5);
    }

    .leaderboard-title {
        font-size: 1.15rem;
        font-weight: bold;
        text-align: center;
        padding-bottom: 0.45rem;
        margin-bottom: 0.55rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.2);
    }

    .leaderboard-list {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }

    .leaderboard-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.6rem;
        font-size: 1.05rem;
    }

    .leaderboard-name {
        text-align: left;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .leaderboard-score {
        font-weight: bold;
        text-align: right;
        flex-shrink: 0;
    }

    .leaderboard-score.negative {
        color: #ff8a8a;
    }

    .leaderboard-empty {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        opacity: 0.65;
        font-style: italic;
    }
</style>