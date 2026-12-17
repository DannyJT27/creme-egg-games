<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import { get } from 'svelte/store'
    import { fade } from 'svelte/transition'
    import { ALL_DIALOGUE_CHARS } from '../../constants/characters'
    import CharacterSprite from '../CharacterSprite.svelte';
    import MinigameBG from '../minigame-components/MinigameBG.svelte';
    import MinigameDialogue from '../minigame-components/MinigameDialogue.svelte';
    import { fly } from 'svelte/transition'
    import { closeMinigameDisplay, minigameRoundResult, minigamePlayers, practiceModeOn, minigameCurrentRoundNum } from '../../store/store'
    import { sendUserMessage, getRecentUserMessages, DISCORD_SECTION_LINE_BREAK } from '../../helpers/discord/discord-utils'
    import { randomWholeNumberRange, randomSingleElementFromWeightedList, randomSingleElementFromBalancedList, randomNumberRange } from '../../helpers/rng';
    import type { GameCharacter, WeightedItem } from '../../types/types';
    import { addMusic, removeMusic } from '../../helpers/music';
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import { isDictionaryWord } from '../../helpers/minigame-packages';

    // -- Config --
    const TOTAL_LETTERS = 9
    const TIME_LIMIT_S = 60
    const LOW_TIME_S = 10 // Timer turns red at or below this
    const START_DELAY_MS = 1200 // After the ninth letter is chosen, before the letters are revealed
    const TARGET_FADE_MS = 500 // How long the letters take to fade in
    const TARGET_PAUSE_MS = 1500 // Extra time after the fade finishes, before the clock starts
    const ANSWER_COUNT = 5 // How many of each player's most recent messages are read when the timer ends
    const INTRO_PAUSE_MS = 2500 // Time's-up line, before the players slide up
    const SLIDE_PAUSE_MS = 1500 // After the players have slid up, before answers are collected
    const PLAYER_INTRO_MS = 2000 // Pause after announcing whose turn it is
    const WORD_PAUSE_MS = 2200 // How long Jimmy "thinks" about each word
    const PLAYER_DONE_MS = 2500 // How long a finished player's summary is held before the next player

    const VOWELS = ['A', 'E', 'I', 'O', 'U']

    // How common each consonant is: 3 = common, 2 = fairly common, 1 = rare. Change these to tweak the odds
    const CONSONANTS: WeightedItem<string>[] = [
        { item: 'B', w: 2 },
        { item: 'C', w: 2 },
        { item: 'D', w: 3 },
        { item: 'F', w: 2 },
        { item: 'G', w: 2 },
        { item: 'H', w: 2 },
        { item: 'J', w: 1 },
        { item: 'K', w: 1 },
        { item: 'L', w: 3 },
        { item: 'M', w: 2 },
        { item: 'N', w: 3 },
        { item: 'P', w: 2 },
        { item: 'Q', w: 1 },
        { item: 'R', w: 3 },
        { item: 'S', w: 3 },
        { item: 'T', w: 3 },
        { item: 'V', w: 1 },
        { item: 'W', w: 1 },
        { item: 'X', w: 1 },
        { item: 'Y', w: 1 },
        { item: 'Z', w: 1 },
    ]

    // -- State --
    type Phase = 'picking' | 'revealing' | 'solving' | 'collecting' | 'judging' | 'finished'
    type LetterKind = 'vowel' | 'consonant'
    // The letter is picked as soon as the kind is chosen, but stays hidden until the reveal
    type Slot = { kind: LetterKind; letter: string }

    type WordEntry = { word: string; points: number | null } // points is null until the word has been evaluated
    type PlayerResult = {
        char: GameCharacter
        words: WordEntry[]          // Oldest first. Only the first word of each message is kept
        score: number               // The points of their best word (like the show, only the best word counts)
        bestWord: string | null
    }

    type ThisGameState = {
        phase: Phase
        players: GameCharacter[]    // The human players (bots are left out)
        pickers: GameCharacter[]    // Who chooses each letter, in order. One entry per letter
        slots: Slot[]               // The letters chosen so far
        timeLeft: number
        message: string             // Current line in the dialogue box
        results: PlayerResult[]     // One per player, filled in when the timer ends
        activeIndex: number         // Whose words are being evaluated (-1 for nobody)
        currentWord: number         // Which of their words is being evaluated (-1 for none)
        doneCount: number           // Players before this index are finished (their score is shown)
    }

    function createInitialState(): ThisGameState {
        const players = get(minigamePlayers).filter(c => c.player == true) // no bots
        // Each pick is an independent, uniformly random player: the same player can pick several times, or not at all
        const pickers = players.length > 0
            ? Array.from({ length: TOTAL_LETTERS }, () => players[randomWholeNumberRange(0, players.length - 1)])
            : []
        return {
            phase: 'picking',
            players,
            pickers,
            slots: [],
            timeLeft: TIME_LIMIT_S,
            message: pickers.length > 0
                ? `It's time for another letters round... ${pickers[0].display.displayName}, would you like a vowel or a consonant?`
                : '',
            results: [],
            activeIndex: -1,
            currentWord: -1,
            doneCount: 0
        }
    }

    let state: ThisGameState = createInitialState()

    // The dialogue box is hidden while the letters are revealed and solved, to leave room for the bigger letters
    $: showDialogue = state.phase === 'picking' || state.phase === 'collecting' || state.phase === 'judging' || state.phase === 'finished'
    $: lettersShown = state.phase !== 'picking'
    $: currentPicker = state.phase === 'picking' ? state.pickers[state.slots.length] : undefined

    let closing = false // Stops end() being called twice
    let destroyed = false // Stops the results sequence once the minigame is gone
    let showPlayers = false // The players slide up along the bottom when the timer ends
    let roundStartTime = 0 // Only messages sent after the letters were revealed count as answers

    // -- Lifecycle --
    onMount(() => {
        init()
    })

    onDestroy(() => {
        destroyed = true
        stopTimer()
    })

    // -- Init --
    function init() {
        stopTimer()
        state = createInitialState()
        closing = false
        destroyed = false
        showPlayers = false
        addMusic("countdown_theme", 20)

        if (state.players.length === 0) end() // Nobody to play
    }

    // -- Timer --
    let timerId: ReturnType<typeof setInterval> | undefined
    let revealTimeout: ReturnType<typeof setTimeout> | undefined // Delay between the letters appearing and the clock starting
    let startTimeout: ReturnType<typeof setTimeout> | undefined  // Delay between the last pick and the letters appearing
    let endTime = 0 // Timestamp based, so the countdown stays accurate even if a tick is delayed

    function startTimer() {
        addMusic("countdown_clock", 30)
        stopTimer()
        endTime = Date.now() + TIME_LIMIT_S * 1000
        state.timeLeft = TIME_LIMIT_S
        timerId = setInterval(() => {
            const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000))
            state.timeLeft = remaining
            if (remaining <= 0) finishSolving()
        }, 100)
    }

    function stopTimer() {
        clearTimeout(startTimeout)
        startTimeout = undefined
        clearTimeout(revealTimeout)
        revealTimeout = undefined
        if (timerId !== undefined) {
            clearInterval(timerId)
            timerId = undefined
        }
    }

    // ---- Game loop ------------------------------------------------------
    // Vowels are all equally likely. Consonants are weighted (see CONSONANTS). Letters can repeat
    function pickLetter(kind: LetterKind): string {
        return kind === 'vowel'
            ? VOWELS[randomWholeNumberRange(0, VOWELS.length - 1)]
            : randomSingleElementFromWeightedList(CONSONANTS)
    }

    // The current picker chooses a vowel or a consonant. The letter itself stays hidden until all nine are in
    function chooseKind(kind: LetterKind) {
        if (state.phase !== 'picking') return

        playSoundEffect("select", 0.6, randomNumberRange(0.7, 0.9))
        state.slots = [...state.slots, { kind, letter: pickLetter(kind) }]

        if (state.slots.length < TOTAL_LETTERS) {
            const name = state.pickers[state.slots.length].display.displayName
            state.message = randomSingleElementFromBalancedList([
                `${name}, would you like to add a vowel or a consonant?`,
                `... and then ${name}, a vowel or a consonant?`,
                `Now, ${name}, would you like a vowel or a consonant?`,
                `Tell me ${name}... vowel or consonant?`,
            ].filter(m => m !== state.message))
            return
        }

        // All nine are in. No confirmation needed: after a short delay the letters are revealed and the clock starts
        state.message = "That's all nine letters! Here we go..."
        startTimeout = setTimeout(() => {
            startTimeout = undefined
            revealLetters()
        }, START_DELAY_MS)
    }

    // Reveals the letters (they fade in), then starts the clock once the fade and a short pause are done
    function revealLetters() {
        if (state.phase !== 'picking') return
        state.phase = 'revealing'
        roundStartTime = Date.now()
        state.players.forEach(p => {
            if (p.playerDiscordUID) sendUserMessage(p.playerDiscordUID,
                DISCORD_SECTION_LINE_BREAK +
                `Playing __Countdown - Words: Round **${get(practiceModeOn) ? "0 (Practice)" : get(minigameCurrentRoundNum)}**__\n\n` +
                `**${state.slots.map(s => s.letter).join(" ")}**\n\n` +
                `Send your answers here. I will only read your **${ANSWER_COUNT} most recent messages** when the timer ends.`
            ).catch(err => console.error(`[Countdown Words] Failed to DM ${p.playerDiscordUID}:`, err))
        })
        revealTimeout = setTimeout(() => {
            revealTimeout = undefined
            state.phase = 'solving'
            startTimer()
        }, TARGET_FADE_MS + TARGET_PAUSE_MS)
    }

    // Called when the time runs out
    function finishSolving() {
        if (state.phase !== 'solving') return
        playSoundEffect("bomb_beep", 1, 1.2)
        removeMusic("countdown_clock")
        stopTimer()
        state.phase = 'collecting'
        state.message = "Time's up! Pens down, everyone. Let's see what you've come up with..."
        runResults()
    }

    // ---- Results --------------------------------------------------------
    // Returns false if the minigame was closed while waiting, so callers can stop: `if (!(await wait(ms))) return`
    async function wait(ms: number): Promise<boolean> {
        await new Promise(resolve => setTimeout(resolve, ms))
        return !destroyed
    }

    // The first full word of a message, in capitals. Null if the message has no letters in it (e.g. only an image)
    function firstWord(text: string): string | null {
        const match = (text ?? '').match(/[A-Za-z]+/)
        return match ? match[0].toUpperCase() : null
    }

    // Reads the player's most recent messages sent since the letters were revealed. Players without a linked Discord
    // account, or whose messages can't be fetched, just have no words
    async function collectWords(char: GameCharacter): Promise<WordEntry[]> {
        if (!char.playerDiscordUID) return []
        try {
            const messages = await getRecentUserMessages(char.playerDiscordUID, ANSWER_COUNT, roundStartTime)
            return [...messages] // Newest first, so reverse to show them in the order they were sent
                .reverse()
                .map(m => firstWord(m.content))
                .filter((w): w is string => w !== null)
                .map(word => ({ word, points: null }))
        } catch (err) {
            console.error(`[Countdown Words] Failed to read messages from ${char.display.displayName}:`, err)
            return []
        }
    }

    async function runResults() {
        // Collect everyone's answers ASAP
        const results: PlayerResult[] = []
        for (const char of state.players) {
            results.push({ char, words: await collectWords(char), score: 0, bestWord: null })
            if (destroyed) return
        }
        state.results = results

        // Players slide up along the bottom, Jimmy sets the scene
        if (!(await wait(INTRO_PAUSE_MS))) return
        showPlayers = true
        state.message = "Now, it's time to see the results!"
        if (!(await wait(SLIDE_PAUSE_MS))) return

        // Then go through each player in turn
        state.phase = 'judging'
        for (let i = 0; i < results.length; i++) {
            const name = results[i].char.display.displayName
            state.activeIndex = i
            state.currentWord = -1
            state.message = `Let's see what ${name} has for us...`
            if (!(await wait(PLAYER_INTRO_MS))) return

            if (state.results[i].words.length === 0) {
                state.message = randomSingleElementFromBalancedList([
                    `${name} didn't send me a single word!`,
                    `${name}? Hello? You there?`,
                    `${name}... what? Nothing? You got nothing!?`,
                ])
                if (!(await wait(WORD_PAUSE_MS))) return
            }
            for (let w = 0; w < state.results[i].words.length; w++) {
                state.currentWord = w
                playSoundEffect("card_flip", 0.5, 1.5)
                await evaluateWord(i, w)
                if (destroyed) return
            }

            state.currentWord = -1
            state.doneCount = i + 1 // Their score and best word appear above their head
            const r = state.results[i]
            state.message = r.bestWord
                ? `${name}'s best word was ${r.bestWord}, for ${r.score} points.`
                : `${name} finishes with ${r.score} points.`
            if (!(await wait(PLAYER_DONE_MS))) return
        }

        state.activeIndex = -1
        state.phase = 'finished'
        state.message = "And that's everyone! See you again after the break."
    }

    // Evaluates one of a player's words: Jimmy reacts to it, then it may add to their score.
    async function evaluateWord(playerIndex: number, wordIndex: number) {
        const word = state.results[playerIndex].words[wordIndex].word
        const name = state.results[playerIndex].char.display.displayName
        let acceptWord = false

        if (state.results[playerIndex].words.slice(0, wordIndex).some(w => w.word === word)) {
            // Check for repeat
            state.message = [
                `${word}? You said that already, ${name}.`,
                `${word}... again? Didn't you just say that, ${name}?`,
            ][wordIndex % 2] // ensures non-repeat
        } else if (word.length > 9) {
            state.message = randomSingleElementFromBalancedList([
                `${word}? I'm already seeing a bit too many letters there...`,
                `${word}? You've made a ${word.length} letter word with the 9 given letters?`,
                `${word} is a bit too long, don't you think?`,
                `${word} seems to have too many letters to be valid.`,
            ])
        } else if (!canMakeWord(word)) {
            state.message = randomSingleElementFromBalancedList([
                `${word}? Some of those letters aren't available!`,
                `${word}? Did you even read the available letters?`,
                `${word} isn't actually possible to spell with only the given letters...`,
                `${word}? Maybe check the given letters again...`,
            ])
        } else if (!isDictionaryWord(word)) {
            state.message = randomSingleElementFromBalancedList([
                `${word}... the dictionary doesn't seem to have that one.`,
                `${word}. Dictionary corner, do we have that? No? Well then...`,
                `${word}? Never heard of that before... must not be an actual word.`,
                `${word}. Not sure about that one. It's not in our dictionary.`,
            ])
        } else {
            acceptWord = true

            // These cases all accept it
            if (word.length === 1) {
                state.message = randomSingleElementFromBalancedList([
                    `${word}? Just ${word}? That's it?`,
                    `${word}... a singular letter. Alright then.`,
                ])
            } else if (word.length < 4) {
                state.message = randomSingleElementFromBalancedList([
                    `${word}? Well I guess it's good to have a safety.`,
                    `${word}... surely there's better than that but alright.`,
                ])
            } else if (word.length === 9) {
                state.message = randomSingleElementFromBalancedList([
                    `${word}! Phenomenal! That'll be double points for the 9 letter.`,
                    `${word}... unbelievable. It's accepted, too. That's 18 points right there.`,
                ])
            } else {
                // Average words
                state.message = randomSingleElementFromBalancedList([
                    `${word}. Great stuff.`,
                    `${word}. That's a good one.`,
                    `${word}. I got that one too, so it must be right.`,
                    `${word}. Dictionary corner says it's good, well done.`,
                    `${word}! Amazing stuff.`,
                    `${word}... not sure I've heard that one but dictionary corner allows it.`,
                ])
            }
        }

        await wait(WORD_PAUSE_MS)
        if (destroyed) return

        // For now: the word must be made from the nine letters, and is worth one point per letter
        const points = acceptWord ? (word.length === 9 ? 18 : word.length) : 0
        awardWord(playerIndex, wordIndex, points)
    }

    // Each letter can only be used as many times as it appears among the nine
    function canMakeWord(word: string): boolean {
        const available = state.slots.map(s => s.letter)
        for (const ch of word) {
            const idx = available.indexOf(ch)
            if (idx === -1) return false
            available.splice(idx, 1)
        }
        return true
    }

    // Records a word's points. The player's score is their best word's points
    function awardWord(playerIndex: number, wordIndex: number, points: number) {
        const r = state.results[playerIndex]
        r.words[wordIndex].points = points
        if (r.bestWord === null || points > r.score) {
            r.score = points
            r.bestWord = r.words[wordIndex].word
        }
        state.results = state.results
    }

    // Call when the players are done: upload results to the store here.
    function end() {
        if (closing) return
        removeMusic("countdown_theme")
        closing = true
        minigameRoundResult.set(
            state.players.map(char => ({
                char,
                score: state.results.find(r => r.char.charId === char.charId)?.score ?? 0,
                moneyChange: 0
            }))
        )
        closeMinigameDisplay.set(true) // Fire close minigame trigger
    }
</script>

<div class="minigame">
    <MinigameBG />

    <div class="sprite">
        <!-- CharacterSprite renders SVG <g> content, so it must live inside an <svg> -->
        <svg viewBox="0 0 90 90" overflow="visible">
            <CharacterSprite charInfo={ALL_DIALOGUE_CHARS["jimmy_carr"]} id="countdown_words_sprite" />
        </svg>
    </div>

    <div class="ui" class:compact={showDialogue}>
        {#if showDialogue}
            <div class="dialogue-wrap">
                <MinigameDialogue text={state.message} />
            </div>
        {/if}

        <!-- Who is choosing, and what they can choose -->
        {#if currentPicker}
            <div class="picker" style="color: {currentPicker.display.iconColour};">{currentPicker.display.displayName}</div>
            <div class="row">
                <button class="choice" on:click={() => chooseKind('vowel')}>Vowel</button>
                <button class="choice" on:click={() => chooseKind('consonant')}>Consonant</button>
            </div>
        {/if}

        <!-- The nine letters. While they're being chosen only V or C is shown, then the letters are revealed -->
        <div class="row tiles">
            {#each Array(TOTAL_LETTERS) as _, i}
                {@const slot = state.slots[i]}
                <div class="tile" class:empty={!slot}>
                    {#if slot}
                        {#if lettersShown}
                            <span in:fade={{ duration: TARGET_FADE_MS }}>{slot.letter}</span>
                        {:else}
                            {slot.kind === 'vowel' ? 'V' : 'C'}
                        {/if}
                    {/if}
                </div>
            {/each}
        </div>

        {#if state.phase === 'revealing' || state.phase === 'solving'}
            <div class="timer" class:low={state.timeLeft <= LOW_TIME_S}>{state.timeLeft}</div>
        {/if}

        <!-- The words of the player being evaluated -->
        {#if state.phase === 'judging' && state.activeIndex >= 0}
            {@const active = state.results[state.activeIndex]}
            <div class="row words">
                <!-- Only the word being evaluated is shown. The key makes each new word fly in fresh -->
                {#key state.currentWord}
                    {#if state.currentWord >= 0}
                        {@const entry = active.words[state.currentWord]}
                        <div class="word current" class:bad={entry.points === 0} in:fly={{ y: 20, duration: 300 }}>
                            {entry.word}
                            {#if entry.points !== null}<span class="pts">{entry.points}</span>{/if}
                        </div>
                    {/if}
                {/key}
            </div>
        {/if}

        {#if state.phase === 'finished'}
            <button on:click={end}>Continue</button>
        {/if}
    </div>

    <!-- The players slide up along the bottom when the timer ends -->
    {#if showPlayers}
        <div class="players" style="--n: {state.players.length};" in:fly={{ y: 300, duration: 800 }}>
            {#each state.players as char, i (char.charId)}
                {@const done = i < state.doneCount}
                {@const result = state.results[i]}
                <div class="player" class:active={i === state.activeIndex}>
                    {#if done && result}
                        <div class="tag">
                            <span class="tag-score">{result.score}</span>
                            {#if result.bestWord}<span class="tag-word">{result.bestWord}</span>{/if}
                        </div>
                    {/if}
                    <svg class="player-sprite" viewBox="0 0 90 90" overflow="visible">
                        <CharacterSprite charInfo={char.display} id={`countdown_words_player_${char.charId}`} />
                    </svg>
                    <span class="player-name" style="color: {char.display.iconColour};">{char.display.displayName}</span>
                </div>
            {/each}
        </div>
    {/if}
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

    .ui {
        position: absolute;
        z-index: 1;
        left: 50%;
        top: 48%;
        transform: translateX(-50%);
        width: min(94vw, 900px);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.75rem;
    }

    .dialogue-wrap {
        width: min(100%, 560px);
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.5rem;
    }

    .row.tiles {
        flex-wrap: nowrap;
    }

    button {
        padding: 0.5rem 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
    }

    .picker {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.6rem;
        font-weight: bold;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .choice {
        min-width: 9rem;
        font-size: 1.4rem;
    }

    .tile {
        display: flex;
        align-items: center;
        justify-content: center;
        width: min(5.6rem, 9.5vw); /* Sized so all nine always fit in one row */
        height: min(5.6rem, 9.5vw);
        box-sizing: border-box;
        font-size: 2.8rem;
        font-weight: bold;
        background: rgba(0, 0, 0, 0.45);
        border: 2px solid rgba(255, 255, 255, 0.5);
        border-radius: 0.6rem;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    /* A letter that hasn't been chosen yet */
    .tile.empty {
        background: rgba(0, 0, 0, 0.2);
        border: 2px dashed rgba(255, 255, 255, 0.25);
    }

    .timer {
        font-size: 4.5rem;
        font-weight: bold;
        line-height: 1;
        text-shadow: 2px 2px 6px rgba(0, 0, 0, 0.7);
    }

    .timer.low {
        color: #ff4d4d;
    }

    .words {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
    }

    .word {
        padding: 0.3rem 0.8rem;
        font-size: 1.3rem;
        font-weight: bold;
        background: rgba(0, 0, 0, 0.35);
        border: 2px solid rgba(255, 255, 255, 0.25);
        border-radius: 0.5rem;
        opacity: 0.6;
        transition: opacity 0.3s ease, transform 0.3s ease;
    }

    .word.current {
        opacity: 1;
        border-color: #ffd35c;
        transform: scale(1.12);
    }

    .word.bad {
        color: #ff8080;
        text-decoration: line-through;
    }

    .pts {
        margin-left: 0.4rem;
        font-size: 0.9rem;
        color: #ffd35c;
    }

    .players {
        position: absolute;
        z-index: 2;
        left: 0;
        right: 0;
        bottom: 1rem;
        display: flex;
        justify-content: center;
        gap: 1.2rem;
    }

    .player {
        --ps: clamp(56px, min(10vw, calc(80vw / var(--n))), 120px);
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        width: calc(var(--ps) + 1rem);
        transition: transform 0.4s ease;
    }

    /* Rises slightly when it's their turn */
    .player.active {
        transform: translateY(-1.8rem);
    }

    .player-sprite {
        display: block;
        width: var(--ps);
        aspect-ratio: 1;
        filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
    }

    .player-name {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1rem;
        font-weight: bold;
        white-space: nowrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    /* Score and best word, floating above the head */
    .tag {
        position: absolute;
        bottom: 100%;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        white-space: nowrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
        animation: tag-in 0.4s ease;
    }

    .tag-score {
        font-size: 1.8rem;
        font-weight: bold;
        line-height: 1;
    }

    .tag-word {
        font-size: 0.9rem;
        opacity: 0.85;
    }

    @keyframes tag-in {
        from { opacity: 0; transform: translate(-50%, 0.6rem); }
        to { opacity: 1; transform: translate(-50%, 0); }
    }

    /* While the dialogue box is showing there's less room, so the tiles shrink */
    .compact .tile {
        width: min(3.5rem, 9.5vw);
        height: min(3.5rem, 9.5vw);
        font-size: 1.5rem;
    }
</style>