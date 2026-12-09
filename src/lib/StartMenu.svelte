<script lang="ts">
    import { get } from 'svelte/store';
    import { loadGame } from '../helpers/autosave';
    import { GAME_VERSION, PLAYER_LIST, SKIP_MENU_INTRO } from '../constants/game-config';
    import { ALL_ITEMS } from '../constants/items'; // Adjust path if needed
    import { DICE } from '../constants/dice'; // Adjust path if needed
    import { characterList } from '../store/store';
    import type { GameCharacter } from '../types/types';
    import CharacterSprite from './CharacterSprite.svelte';
    import { hitChance, randomNumberRange, randomWholeNumberRange, singleElementFromBalancedList } from '../helpers/rng';
    import { formatMessage } from '../helpers/msg-html-formatter';
    import DiscordPrompt from './minigame-components/DiscordPrompt.svelte';

    export let onStart: (fromSave: boolean) => Promise<void> | void;

    type MenuStage = 'menu' | 'discord' | 'disclaimer';
    let stage: MenuStage = 'menu';

    let isLoading = false;
    let isTransitioning = false;
    let errorMessage = '';

    // Edit your disclaimer lines here (supports your formatMessage colour tags)
    const DISCLAIMER_TEXT = 
        "Welcome to the ?CREME[Creme Egg Games]! Here are some brief notices about what you are about to play:" + "\n" +
        "\n" +
        "?CREME[CremeEggBot] ?ORANGE[- As you've just seen, a Discord Bot is used to communicate with the game secretly. You will be informed when to respond to it.]" + "\n" +
        "\n" +
        "?CHANCE[RNG Factors] ?PINK[- All written] ?CHANCE[Chance-Based Effects] ?PINK[are fair, accurate, and aren't biased in any non-transparent manners.]" + "\n" +
        "?PINK[Any occurances that feel scripted, targetted or highly unlikely are] ?CHANCE[purely coincendental] ?VIOLET[(with the exception of unintended bugs).]" + "\n" +
        "\n" +
        "?BLUE[Balancing] ?MOVE[- Whilst playing, please remember that game balancing was not the primary focus...]" + "\n" +
        "\n" +
        "?LIME[Time] ?UNCOMMON[- This game will take a while. Although there is a save system, it relies on the exact same group being present.]" + "\n" +
        "?UNCOMMON[Please ensure you can stay for the entirety of the game's process for the sake of everyone playing.]" + "\n" +
        "\n" +
        "?LEGENDARY[It's a game] - ?DMG[There will likely be conflicts caused by this session. Ensure that you keep them to this session alone. It's all fun and games in the end :)]"

    $: formattedDisclaimer = formatMessage(DISCLAIMER_TEXT);

    let spriteEls: (SVGSVGElement | null)[] = [];

    $: menuCharacters = $characterList

    // Scale character sprites larger at 4 players (148px) down to 12 players (84px)
    $: clampedPlayerCount = Math.min(12, Math.max(4, menuCharacters.length || 4));
    $: spriteSize = Math.round(148 - ((clampedPlayerCount - 4) / 8) * (148 - 84));

    interface RainingSprite {
        id: number;
        src: string;
        leftPercent: number;
        sizePx: number;
        durationSec: number;
        delaySec: number;
        driftPx: number;
        rotateStart: number;
        rotateEnd: number;
        opacity: number;
    }

    const eligibleItems = Object.values(ALL_ITEMS).filter(
        (item) => item.weightModifier !== 0
    );
    const eligibleDice = Object.values(DICE).filter(
        (dice) => dice.weight !== 0
    );
    const RAIN_COUNT = 40;

    const rainingSprites: RainingSprite[] =
        eligibleItems.length === 0 && eligibleDice.length === 0
            ? []
            : Array.from({ length: RAIN_COUNT }, (_, i) => {
                  const useDice =
                      eligibleDice.length > 0 &&
                      (eligibleItems.length === 0 || hitChance(0.3));

                  let src = '';
                  if (useDice) {
                      const pickedDice = singleElementFromBalancedList(eligibleDice);
                      const diceFile = /\.[a-zA-Z0-9]+$/.test(pickedDice.imgUrl)
                          ? pickedDice.imgUrl
                          : `${pickedDice.imgUrl}.png`;
                      src = `/src/assets/dice/${diceFile}`;
                  } else {
                      const picked = singleElementFromBalancedList(eligibleItems);
                      const imageKey =
                          'imgOverride' in picked && picked.imgOverride
                              ? picked.imgOverride
                              : picked.ref;
                      src = `/src/assets/items/${imageKey}.png`;
                  }

                  const bandWidth = 100 / RAIN_COUNT;
                  const leftPercent = Math.min(
                      97,
                      Math.max(1, i * bandWidth + Math.random() * bandWidth)
                  );
                  const durationSec = randomNumberRange(14, 24);

                  return {
                      id: i,
                      src,
                      leftPercent,
                      sizePx: randomWholeNumberRange(28, 42),
                      durationSec,
                      delaySec: randomNumberRange(-1, 0) * durationSec,
                      driftPx: randomNumberRange(18, -18),
                      rotateStart: randomNumberRange(15, -15),
                      rotateEnd: randomNumberRange(25, -25),
                      opacity: randomNumberRange(0.45, 0.7),
                  };
              });

    async function handleNewGame() {
        if (isLoading || isTransitioning) return;
        errorMessage = '';

        if (SKIP_MENU_INTRO) {
            isTransitioning = true;
            await onStart(false);
        } else {
            stage = 'discord';
        }
    }

    async function handleLoadAutosave() {
        if (isLoading || isTransitioning) return;
        isLoading = true;
        errorMessage = '';

        try {
            await loadGame('autosave');
            isTransitioning = true;
            await onStart(true);
        } catch (err) {
            errorMessage = err instanceof Error ? err.message : String(err);
            isLoading = false;
        }
    }

    function handleDiscordReadyComplete() {
        // Advance from Discord ready-up to the black-background disclaimer screen
        stage = 'disclaimer';
    }

    async function handleBeginGame() {
        if (isTransitioning) return;
        isTransitioning = true;
        await onStart(false);
    }

    function handleBrokenSpriteImg(event: Event) {
        const img = event.currentTarget as HTMLImageElement | null;
        if (img) img.style.display = 'none';
    }
</script>

<div class="menu-backdrop">
    <!-- Layer 1: Spinning pastel pinwheel -->
    <div class="pinwheel-layer" aria-hidden="true">
        <div class="pinwheel"></div>
    </div>

    <!-- Layer 2: Slowly raining random item & dice sprites -->
    <div class="item-rain-layer" aria-hidden="true">
        {#each rainingSprites as sprite (sprite.id)}
            <img
                src={sprite.src}
                alt=""
                class="raining-item"
                on:error={handleBrokenSpriteImg}
                style="
                    left: {sprite.leftPercent}%;
                    width: {sprite.sizePx}px;
                    height: {sprite.sizePx}px;
                    opacity: {sprite.opacity};
                    animation-duration: {sprite.durationSec}s;
                    animation-delay: {sprite.delaySec}s;
                    --drift: {sprite.driftPx}px;
                    --rot-start: {sprite.rotateStart}deg;
                    --rot-end: {sprite.rotateEnd}deg;
                "
            />
        {/each}
    </div>

    <!-- Layer 3: Black vignette around all viewport edges -->
    <div class="vignette-layer" aria-hidden="true"></div>

    <!-- Layer 4: Logo + Pill Buttons (shown on main menu stage) -->
    {#if stage === 'menu'}
        <div class="menu-foreground">
            <div class="logo-wrapper">
                <img
                    src="/src/assets/other/logo.png"
                    alt="Game Logo"
                    class="game-logo"
                />
                <div class="logo-shine" aria-hidden="true"></div>
            </div>

            <div class="button-anchor">
                <div class="menu-buttons">
                    <button
                        class="pill-btn new-game-btn"
                        on:click={handleNewGame}
                        disabled={isLoading || isTransitioning}
                    >
                        New Game
                    </button>
                    <button
                        class="pill-btn load-save-btn"
                        on:click={handleLoadAutosave}
                        disabled={isLoading || isTransitioning}
                    >
                        {isLoading ? 'Loading...' : 'Load Autosave'}
                    </button>
                </div>

                {#if errorMessage}
                    <pre class="error-msg">{errorMessage}</pre>
                {/if}
            </div>
        </div>

        <span class="version-label" aria-hidden="true">{GAME_VERSION + " - Produced by DannyJT"}</span>

        <!-- Layer 5: Synchronized dancing characters along the bottom -->
        <div class="character-parade" aria-hidden="true">
            {#each menuCharacters as charInfo, i (charInfo.charId)}
                <div class="dancer-slot">
                    <svg
                        bind:this={spriteEls[i]}
                        width={spriteSize}
                        height={spriteSize}
                        viewBox={'0 0 ' + spriteSize * 1.1 + ' ' + spriteSize * 1.1}
                        class="character"
                        style="filter: drop-shadow(2px 4px 6px rgba(0,0,0,0.3));"
                        pointer-events="none"
                    >
                        <CharacterSprite
                            charInfo={charInfo.display}
                            id={'menu_' + charInfo.charId}
                            size={spriteSize}
                        />
                    </svg>
                </div>
            {/each}
        </div>
    {/if}

    <!-- Stage 2: Discord Ready-Up Prompt -->
    {#if stage === 'discord'}
        <div class="discord-stage">
            <DiscordPrompt
                chars={get(characterList)}
                config={{
                    prompt: "Message 'ready' to CremeEggBot.",
                    initialMessage: "Greetings, **Creme Egg Games Participant**.\n\n" + 
                    "This channel will be used for communicating with the game in a secret manner.\n" + 
                    "More context will be given during individual use cases.\n\n" +
                    "*For now, respond with anything to confirm that you are ready:*",
                    expectedMessageRegex: /.*/,
                    expectedMessageDesc: '',
                }}
                onClose={handleDiscordReadyComplete}
            />
        </div>
    {/if}

    <!-- Stage 3: Black Fade + Disclaimer Page -->
    <div
        class="disclaimer-backdrop"
        class:active={stage === 'disclaimer'}
        aria-hidden={stage !== 'disclaimer'}
    >
        {#if stage === 'disclaimer'}
            <div class="disclaimer-content">
                <div class="disclaimer-text">
                    {@html formattedDisclaimer}
                </div>

                <button
                    class="pill-btn begin-btn"
                    on:click={handleBeginGame}
                    disabled={isTransitioning}
                >
                    Begin
                </button>
            </div>
        {/if}
    </div>
</div>

<style>
    .menu-backdrop {
        position: fixed;
        inset: 0;
        z-index: 499;
        overflow: hidden;
        background-color: #fbf9fd;
        user-select: none;
    }

    /* =========================================
       1. Spinning Pinwheel Background
       ========================================= */
    .pinwheel-layer {
        position: absolute;
        inset: 0;
        z-index: 1;
        overflow: hidden;
        pointer-events: none;
    }

    .pinwheel {
        position: absolute;
        top: 50%;
        left: 50%;
        width: 220vmax;
        height: 220vmax;
        transform: translate(-50%, -50%) rotate(0deg);
        background: repeating-conic-gradient(
            from 0deg,
            rgba(186, 148, 238, 0.25) 0deg 29.6deg,
            rgba(244, 138, 148, 0.23) 30deg 59.6deg,
            rgba(248, 222, 126, 0.28) 60deg 89.6deg
        );
        animation: spin-pinwheel 52s linear infinite;
    }

    @keyframes spin-pinwheel {
        from {
            transform: translate(-50%, -50%) rotate(0deg);
        }
        to {
            transform: translate(-50%, -50%) rotate(360deg);
        }
    }

    /* =========================================
       2. Raining Background Item & Dice Sprites
       ========================================= */
    .item-rain-layer {
        position: absolute;
        inset: 0;
        z-index: 2;
        overflow: hidden;
        pointer-events: none;
    }

    .raining-item {
        position: absolute;
        top: -56px;
        object-fit: contain;
        image-rendering: auto;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.12));
        animation-name: item-fall;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
        will-change: transform;
    }

    @keyframes item-fall {
        0% {
            transform: translate3d(0, -10vh, 0) rotate(var(--rot-start));
        }
        50% {
            transform: translate3d(var(--drift), 52vh, 0)
                rotate(calc((var(--rot-start) + var(--rot-end)) * 0.5));
        }
        100% {
            transform: translate3d(0, 114vh, 0) rotate(var(--rot-end));
        }
    }

    /* =========================================
       3. Black Viewport Edge Vignette
       ========================================= */
    .vignette-layer {
        position: absolute;
        inset: 0;
        z-index: 3;
        pointer-events: none;
        background: radial-gradient(
            ellipse at center,
            rgba(0, 0, 0, 0) 46%,
            rgba(0, 0, 0, 0.36) 78%,
            rgba(0, 0, 0, 0.72) 100%
        );
        box-shadow: inset 0 0 95px rgba(0, 0, 0, 0.55);
    }

    /* =========================================
       4. Logo + Pill Buttons (2/3rds down screen)
       ========================================= */
    .menu-foreground {
        position: relative;
        z-index: 4;
        width: 100%;
        height: 100%;
        pointer-events: none;
    }

    .logo-wrapper {
        position: absolute;
        top: 28%;
        left: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        align-items: center;
        justify-content: center;
        width: min(620px, 80vw);
        max-height: 36vh;
        animation: logo-float 4.5s ease-in-out infinite;
    }

    .game-logo {
        display: block;
        width: 100%;
        height: auto;
        max-height: 36vh;
        object-fit: contain;
        filter: brightness(1.2) saturate(1.08) drop-shadow(0 0 14px rgba(255, 255, 255, 0.45)) drop-shadow(0 8px 18px rgba(45, 25, 70, 0.22));
    }

    .logo-shine {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background: linear-gradient(
            115deg,
            transparent 32%,
            rgba(255, 255, 255, 0.48) 48%,
            rgba(255, 250, 220, 0.5) 50%,
            rgba(255, 255, 255, 0.38) 52%,
            transparent 68%
        );
        background-size: 250% 100%;
        background-position: 140% 0;
        -webkit-mask-image: url('/src/assets/other/logo.png');
        -webkit-mask-size: contain;
        -webkit-mask-repeat: no-repeat;
        -webkit-mask-position: center;
        mask-image: url('/src/assets/other/logo.png');
        mask-size: contain;
        mask-repeat: no-repeat;
        mask-position: center;
        animation: logo-gleam 8s ease-in-out infinite;
    }

    @keyframes logo-gleam {
        0%,
        55% {
            background-position: 140% 0;
        }
        100% {
            background-position: -60% 0;
        }
    }

    @keyframes logo-float {
        0%,
        100% {
            transform: translate(-50%, -50%) translateY(0px);
        }
        50% {
            transform: translate(-50%, -50%) translateY(-6px);
        }
    }

    .button-anchor {
        position: absolute;
        top: 65%;
        left: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        pointer-events: auto;
    }

    .menu-buttons {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 1.75rem;
    }

    .pill-btn {
        min-width: 225px;
        padding: 1.05rem 2.75rem;
        border: 3px solid rgba(255, 255, 255, 0.75);
        border-radius: 9999px;
        font-size: 1.3rem;
        font-weight: 800;
        letter-spacing: 0.03em;
        color: #ffffff;
        text-shadow: 0 2px 4px rgba(0, 0, 0, 0.25);
        cursor: pointer;
        box-shadow:
            0 8px 20px rgba(40, 20, 60, 0.2),
            inset 0 2px 4px rgba(255, 255, 255, 0.45);
        filter: brightness(1);
        transition:
            filter 0.24s ease,
            transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
            box-shadow 0.24s ease;
    }

    .new-game-btn {
        background: linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%);
    }

    .load-save-btn {
        background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
    }

    .begin-btn {
        background: linear-gradient(135deg, #10b981 0%, #059669 100%); 
        flex-shrink: 0;
    }

    .pill-btn:hover:not(:disabled) {
        filter: brightness(1.22);
        transform: translateY(-3px) scale(1.03);
        box-shadow:
            0 12px 26px rgba(40, 20, 60, 0.28),
            0 0 18px rgba(255, 255, 255, 0.55),
            inset 0 2px 6px rgba(255, 255, 255, 0.65);
    }

    .pill-btn:active:not(:disabled) {
        filter: brightness(1.08);
        transform: translateY(1px) scale(0.99);
    }

    .pill-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .error-msg {
        max-width: 540px;
        padding: 0.75rem 1rem;
        border-radius: 12px;
        background: rgba(185, 28, 28, 0.9);
        border: 1px solid #fecaca;
        color: #fff;
        font-size: 0.85rem;
        text-align: left;
        white-space: pre-wrap;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.2);
    }

    /* =========================================
       5. Synchronized Dancing Characters
       ========================================= */
    .character-parade {
        position: absolute;
        bottom: 18px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 5;
        display: flex;
        flex-direction: row;
        align-items: flex-end;
        justify-content: center;
        gap: clamp(0.15rem, 0.75vw, 0.65rem);
        pointer-events: none;
    }

    .dancer-slot {
        transform-origin: 50% 90%;
        animation: foot-bounce-dance 1.6901s infinite;
        will-change: transform;
    }

    @keyframes foot-bounce-dance {
        0% {
            transform: translate3d(-10px, -13px, 0) rotate(-7deg);
            animation-timing-function: cubic-bezier(0.55, 0.05, 0.85, 0.45);
        }
        25% {
            transform: translate3d(-5px, 0px, 0) rotate(-3.5deg) scaleY(0.95) scaleX(1.03);
            animation-timing-function: cubic-bezier(0.15, 0.55, 0.45, 0.95);
        }
        50% {
            transform: translate3d(10px, -13px, 0) rotate(7deg);
            animation-timing-function: cubic-bezier(0.55, 0.05, 0.85, 0.45);
        }
        75% {
            transform: translate3d(5px, 0px, 0) rotate(3.5deg) scaleY(0.95) scaleX(1.03);
            animation-timing-function: cubic-bezier(0.15, 0.55, 0.45, 0.95);
        }
        100% {
            transform: translate3d(-10px, -13px, 0) rotate(-7deg);
        }
    }

    /* =========================================
       6. Discord Prompt Stage
       ========================================= */
    .discord-stage {
        position: absolute;
        inset: 0;
        z-index: 6;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.45);
        animation: stage-fade-in 0.35s ease forwards;
    }

    /* =========================================
       7. Black Fade + Disclaimer Screen
       ========================================= */
    .disclaimer-backdrop {
        position: absolute;
        inset: 0;
        z-index: 7;
        background: #000000;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.7s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 3rem 2rem;
    }

    .disclaimer-backdrop.active {
        opacity: 1;
        pointer-events: auto;
    }

    .disclaimer-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: min(1300px, 92vw);
        min-height: 70vh;
        max-height: 88vh;
        gap: 2rem;
        animation: disclaimer-text-in 0.75s ease 0.25s both;
    }

    .disclaimer-text {
        width: 100%;
        margin: auto 0;
        text-align: center;
        color: #f3f4f6;
        font-size: clamp(1.05rem, 2vw, 1.5rem);
        line-height: 1.75;
        white-space: pre-line;
    }

    @keyframes stage-fade-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    @keyframes disclaimer-text-in {
        from {
            opacity: 0;
            transform: translateY(10px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .version-label {
        position: absolute;
        bottom: 12px;
        left: 16px;
        z-index: 5;
        font-size: 0.8rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        color: rgba(255, 255, 255, 0.72);
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.75);
        pointer-events: none;
    }
</style>