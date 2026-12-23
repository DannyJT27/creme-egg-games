<script lang="ts">
    import { accessCurrentTurnChar } from "../helpers/action-utils/action-register-access";
    import { runAction_overlay, runAction_scrollToCharacter, runAction_sound, runAction_voiceRuleStrike } from "../helpers/actions";
    import { charMaxHP, getCharFromId } from "../helpers/char-utils";
    import { hideDescription, showDescription } from "../helpers/map-utils";
    import { formatMessage } from "../helpers/msg-html-formatter";
    import { putListAtFrontOfQueue } from "../helpers/store-queue-utils";
    import { currentCharIdTurn, characterList, turnNum, turnQueue, showingInventory, currentlyExecutingActions, actionQueue, characterInputOnTurn, playerTurnsUntilNextMinigame } from '../store/store'
    import CharacterSprite from "./CharacterSprite.svelte";

    $: displayCharRef = $characterList ? getCharFromId($currentCharIdTurn) : getCharFromId($currentCharIdTurn)
    $: maxHp = charMaxHP(displayCharRef)
    $: isPlayer = $characterList ? getCharFromId($currentCharIdTurn).player : getCharFromId($currentCharIdTurn).player
    $: colourScheme = displayCharRef.display.iconColour ?? '#DDDDDD';
    $: turnNumber = $turnNum
    $: nextTurnCharRef = getCharFromId($turnQueue[0] ?? 1)

    // Health display
    $: maxDigits = String(maxHp).length
    $: healthStr = String(Math.max(0, displayCharRef.currentHealth))
    $: paddingZeros = '0'.repeat(Math.max(0, maxDigits - healthStr.length))

    // Voice Rule
    const VOICE_GRADIENT = { cols: ['#1af7f7', '#109fe6', '#105be6'], dir: 30 }
    const voiceGradientCss = `linear-gradient(${VOICE_GRADIENT.dir}deg, ${VOICE_GRADIENT.cols.join(', ')})`
    $: strikeDisabled = $showingInventory || $currentlyExecutingActions

    $: displayTBC = $playerTurnsUntilNextMinigame === 1 && nextTurnCharRef.player && $turnNum !== 1

    const HOLD_MS = 1000 // Time to hold strike button to trigger

    let holding = false
    let holdTimer: ReturnType<typeof setTimeout> | undefined

    function startHold() {
        if (strikeDisabled) return
        holding = true
        holdTimer = setTimeout(() => {
            holding = false
            holdTimer = undefined
            
            // Strike actions
            putListAtFrontOfQueue(actionQueue, [
                () => runAction_overlay("voicestrike", "#126392", 0.8, 10, 10, 800),
                () => runAction_sound("voice", 1, 2),
                () => runAction_sound("explosion", 0.5, 3),
                () => runAction_voiceRuleStrike(accessCurrentTurnChar()),
            ])

            characterInputOnTurn.set(true) // Trigger input to run actions
        }, HOLD_MS)
    }

    function cancelHold() {
        holding = false
        if (holdTimer !== undefined) {
            clearTimeout(holdTimer)
            holdTimer = undefined
        }
    }
</script>

<div class="player-stats">
    <!-- Corner triangles -->
    <div class="triangle" style="border-color: {colourScheme} transparent transparent transparent; border-width: 200px 450px 0 0;"></div>
    <div class="triangle" style="border-color: {colourScheme} transparent transparent transparent; border-width: 300px 250px 0 0;"></div>
    <div class="triangle" style="border-color: white transparent transparent transparent; border-width: 450px 700px 0 0; opacity: 0.1;"></div>
    
    <!-- Text overlay -->
    <div class="stats-content">
        <!-- First line: icon + primary label -->
        <div class="stat-row primary" style="color: {colourScheme}">
            <svg
                width=150
                height=150
                viewBox='0 0 130 130'
                class="character"
                pointer-events="none"
            >
                <CharacterSprite
                    charInfo={displayCharRef.display}
                    id={"turnStats_" + displayCharRef.charId}
                    size={120}
                    onClickRect={() => runAction_scrollToCharacter()}
                />
            </svg>
            <span>
                {displayCharRef.display.displayName}
            </span>
            <div class="turn-display">
                <div>
                    <span>&nbspTurn: </span>
                    <span style="color: white">{turnNumber}</span>
                </div>
                <div>
                    <span>Next: </span>
                    <span style="color: {displayTBC ? "#dddddd" : nextTurnCharRef.display.iconColour}">
                        {displayTBC ? "TBC" : nextTurnCharRef.display.displayName}
                    </span>
                </div>
                <br>
            </div>
        </div>
    
        <!-- Health -->
        <div class="stat-row secondary" style="background: linear-gradient(150deg, #de5f5d, #a62321); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">
            <span>❤︎</span>
            {#if displayCharRef.currentHealth <= 0}
                <span style="background: #222222; -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">{'0'.repeat(maxDigits)}</span>
            {:else}
                {#if paddingZeros}
                    <span style="background: #222222; -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">{paddingZeros}</span>
                {/if}
                <span>{healthStr}</span>
            {/if}
            <span>/{maxHp}</span>
        </div>
    
        <!-- Money -->
        <div class="stat-row secondary" style="font-style: italic; background: linear-gradient(150deg, {displayCharRef.money > 0 ? '#edea37' : '#82671b'}, #ffffff); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">
            <span>${displayCharRef.money}</span>
        </div>

        <!-- Job / Bot indicator -->
        {#if isPlayer}
            <div class="stat-row job" style="cursor: default;">
                <span
                    role="button"
                    tabindex="0"
                    style="pointer-events: auto;"
                    on:mouseenter={() => showDescription({
                        ...displayCharRef.job.info, 
                        // Slot jobNumReg into the designated position
                        description: displayCharRef.job.info.description.replaceAll("$nreg_job", displayCharRef.jobNumReg + "")
                    })}
                    on:mouseleave={() => hideDescription()}
                >💼&nbsp;</span>
                <span> {@html formatMessage(displayCharRef.job.info.name)}</span>
            </div>
        {:else}
            <div class="stat-row job" style="cursor: default;">
                <span>{@html formatMessage("?METAL[BOT]")}</span>
            </div>
        {/if}

        <!-- Voice rule indicator and strike button -->
        {#if displayCharRef.currentVoiceRule}
            <div class="voice-rule">
                <span
                    class="voice-rule-name"
                    style="background-image: {voiceGradientCss};"
                    role="button"
                    tabindex="0"
                    on:mouseenter={() => showDescription({name: displayCharRef.currentVoiceRule?.name ?? "None", description: displayCharRef.currentVoiceRule?.description ?? "No voice rule."})}
                    on:mouseleave={() => hideDescription()}
                >🎤︎&nbsp;{@html formatMessage(displayCharRef.currentVoiceRule.name)}</span>
                <div class="voice-rule-sub">
                    <button
                        class="strike-btn"
                        class:holding
                        style="--hold-ms: {HOLD_MS}ms;"
                        disabled={strikeDisabled}
                        on:pointerdown={startHold}
                        on:pointerup={cancelHold}
                        on:pointerleave={cancelHold}
                        on:pointercancel={cancelHold}
                        on:contextmenu|preventDefault
                    >
                        <span class="strike-fill"></span>
                        <span class="strike-label">Strike</span>
                    </button>
                    <span class="voice-rule-turns">
                        {displayCharRef.voiceRuleTurns} {displayCharRef.voiceRuleTurns === 1 ? 'turn' : 'turns'} left
                    </span>
                </div>
            </div>
        {/if}
    </div>
</div>
 
<style>
    .player-stats {
        position: fixed;
        top: 0;
        left: 0;
        width: 220px;
        height: 220px;
        pointer-events: none;
        z-index: 100;
    }
    
    /* Right-angled triangle: right angle at top-left corner.
        Uses the CSS border trick: a zero-width/height element with
        a coloured bottom border and transparent right border forms
        a triangle with the right angle at the top-left. */
    .triangle {
        position: absolute;
        top: 0;
        left: 0;
        width: 0;
        height: 0;
        border-style: solid;
        opacity: 0.6;
        pointer-events: none;
        /* border-color and border-width are set inline via colourScheme */
    }
    
    .stats-content {
        position: absolute;
        top: 10px;
        left: 10px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        pointer-events: none;
    }
    
    .stat-row {
        display: flex;
        align-items: center;
        color: #fff;
        font-family: 'Georgia', serif;
        font-size: 4rem;
        font-weight: 600;
        padding-left: 10px;
        white-space: nowrap;
        line-height: 1.2;
        filter: drop-shadow(4px 4px 4px rgba(0,0,0,0.3))
                drop-shadow(-4px 4px 4px rgba(0,0,0,0.3))
                drop-shadow(4px -4px 4px rgba(0,0,0,0.3))
                drop-shadow(-4px -4px 4px rgba(0,0,0,0.3));
    }
    
    .stat-row.primary {
        font-size: 6rem;
        gap: 6px;
    }

    .stat-row.secondary {
        font-size: 4rem;
        font-family: monospace;
        letter-spacing: 0.1em;
    }

    .stat-row.job {
        font-size: 1.6rem;
        color: #c5c5c5;
        font-weight: bold;
        font-style: italic;
    }

    .turn-display {
        flex: 1; 
        flex-direction: column;
        font-size: 1.5rem;
        font-style: italic;
        color: #c5c5c5;
        padding-left: 20px;
    }

    .voice-rule {
        position: fixed;
        bottom: 40px;
        right: 220px;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 0.8rem;
        font-family: 'Georgia', serif;
        white-space: nowrap;
        pointer-events: none;
        z-index: 100;
        filter: drop-shadow(1px 0 0 #000)
                drop-shadow(-1px 0 0 #000)
                drop-shadow(0 1px 0 #000)
                drop-shadow(0 -1px 0 #000)
                drop-shadow(0 0 8px rgba(26, 200, 247, 0.45))
                drop-shadow(2px 2px 3px rgba(0, 0, 0, 0.6));
    }

    .voice-rule-name {
        display: inline-block;
        font-size: 2.1rem;
        font-weight: bold;
        pointer-events: auto;
        cursor: default;
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    /* Formatted colour tags set an inline colour. Without this, the transparent fill inherited from the name would hide it and show the gradient instead. */
    .voice-rule-name :global(span[style*="color"]) {
        -webkit-text-fill-color: currentColor;
    }

    .voice-rule-turns {
        font-size: 1.4rem;
        font-style: italic;
        color: #a8a8a8;
    }

    .voice-rule-sub {
        display: flex;
        align-items: center;
        gap: 1.5rem;
    }

    .strike-btn {
        pointer-events: auto;
        padding: 0.15rem 0.7rem;
        background: linear-gradient(65deg, #0f1f4d, #1c3a8a);
        border: 2px solid #0a1433;
        border-radius: 8px;
        color: #ff4a4a;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.1rem;
        font-weight: bold;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.6);
        cursor: pointer;
        transition: filter 0.15s ease, transform 0.1s ease;
        position: relative;
        overflow: hidden;
        user-select: none;
        touch-action: none;
    }

    .strike-btn:disabled {
        filter: brightness(0.6);
        cursor: not-allowed;
        pointer-events: none;
    }

    .strike-btn:hover {
        filter: brightness(1.2);
        transform: scale(1.05);
    }

    .strike-btn:active {
        transform: scale(0.96);
    }

    .strike-fill {
        position: absolute;
        inset: 0;
        background: rgba(255, 74, 74, 0.55);
        transform: scaleX(0);
        transform-origin: left;
        pointer-events: none;
    }

    .strike-btn.holding .strike-fill {
        animation: strike-hold var(--hold-ms) linear forwards;
    }

    .strike-label {
        position: relative; /* keeps the text above the fill */
    }

    @keyframes strike-hold {
        from { transform: scaleX(0); }
        to   { transform: scaleX(1); }
    }
</style>