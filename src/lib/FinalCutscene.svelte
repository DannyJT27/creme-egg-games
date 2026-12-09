<script lang="ts">
    import { tick } from 'svelte';
    import { gsap } from 'gsap';
    import { playEndingCutsceneForCharacter, turnCharReachedEnding } from '../store/store';
    import { ALL_DIALOGUE_CHARS } from '../constants/characters'; // Adjust import path if needed
    import type { GameCharacter } from '../types/types';
    import CharacterSprite from './CharacterSprite.svelte';
    import { waitSeconds } from '../helpers/action-utils/action-utils';
    import MinigameDialogue from './minigame-components/MinigameDialogue.svelte';
    import { addMusic, removeMusic } from '../helpers/music';

    export let onComplete: (() => void) | undefined = undefined;

    const CREME_EGG_DEFAULT_COLOUR = { text: '#fff700', border: '#fff700' };
    const PLAYER_DEFAULT_COLOUR = { text: '#ffffff', border: '#ffffff' };

    interface CharacterPlacement {
        visible: boolean;
        /** Horizontal position in % of viewport width (0 = left, 50 = center, 100 = right) */
        x: number;
        /** Vertical position of character's feet in % from bottom of viewport */
        y: number;
        /** Sprite size in px */
        size: number;
        /** Horizontally mirrors the sprite when true */
        flipped?: boolean;
        /** Optional target position/size to smoothly slide toward during the scene */
        slideTo?: {
            x?: number;
            y?: number;
            size?: number;
            /** Slide duration in seconds (defaults to total duration of the scene's lines) */
            duration?: number;
        };
    }

    interface CutsceneLine {
        /** 'creme_egg' places dialogue on the left; 'player' places it on the right; 'none' hides the box */
        speaker: 'creme_egg' | 'player' | 'none';
        text: string;
        /** Total duration in seconds this line stays active before advancing */
        duration: number;
        /** Optional per-line text/border colour override */
        colourScheme?: string | { text?: string; border?: string };
    }

    interface CutsceneScene {
        id?: string;
        cremeEgg: CharacterPlacement;
        player: CharacterPlacement;
        lines: CutsceneLine[];
        /** Optional extra pause (seconds) after the scene's final line */
        pauseAfter?: number;
    }

    const SCENES: CutsceneScene[] = [
        {
            id: 'fadein',
            cremeEgg: {
                visible: true,
                x: 25,
                y: 18,
                size: 120,
                flipped: false,
                slideTo: { x: 22, y: 19, duration: 5, size: 125 },
            },
            player: {
                visible: true,
                x: 75,
                y: 18,
                size: 120,
                flipped: false,
                slideTo: { x: 78, y: 19, duration: 5, size: 125 },
            },
            lines: [
                {
                    speaker: 'none', text: '', duration: 6,
                },
                {
                    speaker: 'player',
                    text: 'What\'s going on...?',
                    duration: 3.5,
                },
            ],
        },
        {
            id: 'firstIntro',
            cremeEgg: {
                visible: true,
                x: 30,
                y: 20,
                size: 800,
                flipped: true,
                slideTo: { x: 29, duration: 3 },
            },
            player: {
                visible: true,
                x: 75,
                y: 50,
                size: 160,
                flipped: false,
                slideTo: { x: 79, duration: 3 },
            },
            lines: [
                {
                    speaker: 'creme_egg',
                    text: 'Stand proud, $name.',
                    duration: 2.5,
                },
                {
                    speaker: 'creme_egg',
                    text: 'You\'re strong.',
                    duration: 1.5,
                },
            ],
        },
        {
            id: 'isThisTheEnd',
            cremeEgg: {
                visible: true,
                x: 25,
                y: 50,
                size: 160,
                flipped: false,
                slideTo: { x: 21, duration: 4 },
            },
            player: {
                visible: true,
                x: 70,
                y: 20,
                size: 800,
                flipped: true,
                slideTo: { x: 71, duration: 4 },
            },
            lines: [
                {
                    speaker: 'none', text: '', duration: 1,
                },
                {
                    speaker: 'player',
                    text: 'Where am I? Why is it just white?',
                    duration: 2.5,
                },
                {
                    speaker: 'creme_egg',
                    text: 'Oh, we ran out of budget for this cutscene.',
                    duration: 3,
                },
            ],
        },
        {
            id: 'outOfBudget',
            cremeEgg: {
                visible: true,
                x: 30,
                y: 20,
                size: 800,
                flipped: true,
                slideTo: { x: 29, duration: 3 },
            },
            player: {
                visible: true,
                x: 75,
                y: 50,
                size: 160,
                flipped: false,
                slideTo: { x: 79, duration: 3 },
            },
            lines: [
                {
                    speaker: 'creme_egg',
                    text: 'We\'ve had to cut a lot of corners to even have something like this...',
                    duration: 3.5,
                },
            ],
        },
        {
            id: 'notThePoint',
            cremeEgg: {
                visible: true,
                x: 50,
                y: 40,
                size: 200,
                flipped: false,
            },
            player: {
                visible: false,
                x: 50,
                y: 50,
                size: 100,
            },
            lines: [
                {
                    speaker: 'creme_egg',
                    text: 'But that\'s not the focus right now.',
                    duration: 4,
                },
            ],
        },
        {
            id: 'youWon',
            cremeEgg: {
                visible: false,
                x: 50,
                y: 50,
                size: 100,
            },
            player: {
                visible: true,
                x: 50,
                y: 45,
                size: 150,
                flipped: false,
                slideTo: { y: 42, size: 160, duration: 9 },
            },
            lines: [
                {
                    speaker: 'creme_egg',
                    text: 'You won, $name. You completed the Trials.',
                    duration: 3.5,
                },
                {
                    speaker: 'creme_egg',
                    text: '$deaths Deaths... $tiles Tiles Travelled... yet you persevered',
                    duration: 5.5,
                },
            ],
        },
        {
            id: 'walkOff',
            cremeEgg: {
                visible: true,
                x: 80,
                y: 48,
                size: 150,
                flipped: false,
            },
            player: {
                visible: true,
                x: 26,
                y: 23,
                size: 700,
                flipped: true,
                slideTo: { x: 25, duration: 2 },
            },
            lines: [
                {
                    speaker: 'creme_egg',
                    text: 'What you do next...',
                    duration: 3,
                },
            ],
        },
        {
            id: 'walkOff2',
            cremeEgg: {
                visible: true,
                x: 80,
                y: 48,
                size: 150,
                flipped: true,
                slideTo: { x: 88, y: 53, size: 140, duration: 3 },
            },
            player: {
                visible: true,
                x: 25,
                y: 23,
                size: 700,
                flipped: true,
            },
            lines: [
                {
                    speaker: 'creme_egg',
                    text: '...is up for you to decide.',
                    duration: 3,
                },
            ],
        },
        {
            id: 'wait',
            cremeEgg: {
                visible: true,
                x: 40,
                y: 48,
                size: 600,
                flipped: true,
                slideTo: { x: 46, y: 52, size: 560, duration: 2.5 },
            },
            player: {
                visible: false,
                x: 0,
                y: 0,
                size: 100
            },
            lines: [
                {
                    speaker: 'none', text: '', duration: 1.5,
                },
                {
                    speaker: 'player',
                    text: 'Wait!',
                    duration: 3,
                },
                {
                    speaker: 'player',
                    text: 'If I have just one question left, tell me... who are you?',
                    duration: 3.5,
                },
            ],
        },
        {
            id: 'myName',
            cremeEgg: {
                visible: true,
                x: 70,
                y: 20,
                size: 800,
                flipped: false,
                slideTo: { x: 72, duration: 4 },
            },
            player: {
                visible: true,
                x: 25,
                y: 50,
                size: 160,
                flipped: false,
            },
            lines: [
                {
                    speaker: 'none', text: '', duration: 1,
                },
                {
                    speaker: 'creme_egg',
                    text: 'My name?',
                    duration: 3,
                },
            ],
        },
        {
            id: 'itsGames',
            cremeEgg: {
                visible: false,
                x: 50,
                y: 50,
                size: 100,
            },
            player: {
                visible: true,
                x: 50,
                y: 45,
                size: 200,
                flipped: false,
            },
            lines: [
                {
                    speaker: 'creme_egg',
                    text: 'It\'s \"Games\"...',
                    duration: 2.5,
                },
                {
                    speaker: 'none', text: '', duration: 1,
                },
                {
                    speaker: 'player',
                    text: '\"Games\"?',
                    duration: 2.5,
                },
            ],
        },
        {
            id: 'ending',
            cremeEgg: {
                visible: false,
                x: 50,
                y: 50,
                size: 100,
            },
            player: {
                visible: true,
                x: 30,
                y: 20,
                size: 150,
                flipped: true,
                slideTo: { x: 28, y: 19, duration: 5, size: 155 },
            },
            lines: [
                {
                    speaker: 'none', text: '', duration: 1,
                },
                {
                    speaker: 'player',
                    text: 'Heh... what is this...',
                    duration: 2.5,
                },
                {
                    speaker: 'player',
                    text: 'Some kind off... \"Creme Egg Games\"?',
                    duration: 1.7,
                },
            ],
        },
    ];

    let activeChar: GameCharacter | undefined = undefined;
    let isRunning = false;
    let showFin = false;

    let currentSceneIndex = 0;
    let currentLineIndex = 0;
    let activeLine: CutsceneLine | null = null;
    let isLineTyping = false;

    let cremeEggEl: HTMLDivElement | undefined;
    let playerEl: HTMLDivElement | undefined;

    // Separate reactive primitives so GSAP size tweens can never overwrite `flipped` or `visible`
    let cremeEggVisible = false;
    let cremeEggSize = 160;
    let cremeEggFlipped = false;

    let playerVisible = false;
    let playerSize = 160;
    let playerFlipped = false;

    // Dedicated GSAP proxy objects for size tweens
    const cremeEggSizeTween = { size: 160 };
    const playerSizeTween = { size: 160 };

    $: cremeEggDisplay = ALL_DIALOGUE_CHARS['creme_egg'];
    $: currentSpeaker = activeLine?.speaker ?? 'none';
    $: isCremeEggTalking = isLineTyping && currentSpeaker === 'creme_egg';
    $: isPlayerTalking = isLineTyping && currentSpeaker === 'player';

    $: resolvedDialogueColour =
        activeLine?.colourScheme ??
        (currentSpeaker === 'creme_egg'
            ? CREME_EGG_DEFAULT_COLOUR
            : PLAYER_DEFAULT_COLOUR);

    $: if ($playEndingCutsceneForCharacter && !isRunning) {
        addMusic("final_cutscene", 50)
        startCutscene($playEndingCutsceneForCharacter);
    }

    function applyCharacterPlacement(
        target: 'creme_egg' | 'player',
        placement: CharacterPlacement,
        defaultSlideDuration: number
    ) {
        const el = target === 'creme_egg' ? cremeEggEl : playerEl;
        const sizeProxy = target === 'creme_egg' ? cremeEggSizeTween : playerSizeTween;

        if (el) gsap.killTweensOf(el);
        gsap.killTweensOf(sizeProxy);

        // Instant camera-cut update for visibility, size, and back-turned state
        sizeProxy.size = placement.size;
        if (target === 'creme_egg') {
            cremeEggVisible = placement.visible;
            cremeEggSize = placement.size;
            cremeEggFlipped = Boolean(placement.flipped);
        } else {
            playerVisible = placement.visible;
            playerSize = placement.size;
            playerFlipped = Boolean(placement.flipped);
        }

        const startLeft = `${placement.x}%`;
        const startBottom = `${placement.y}%`;

        if (placement.visible && placement.slideTo) {
            const slideDuration = placement.slideTo.duration ?? defaultSlideDuration;

            if (el) {
                gsap.fromTo(
                    el,
                    { left: startLeft, bottom: startBottom },
                    {
                        left: `${placement.slideTo.x ?? placement.x}%`,
                        bottom: `${placement.slideTo.y ?? placement.y}%`,
                        duration: slideDuration,
                        immediateRender: true,
                    }
                );
            }

            if (placement.slideTo.size !== undefined) {
                gsap.fromTo(
                    sizeProxy,
                    { size: placement.size },
                    {
                        size: placement.slideTo.size,
                        duration: slideDuration,
                        immediateRender: true,
                        onUpdate: () => {
                            if (target === 'creme_egg') cremeEggSize = sizeProxy.size;
                            else playerSize = sizeProxy.size;
                        },
                    }
                );
            }
        } else if (el) {
            gsap.set(el, { left: startLeft, bottom: startBottom });
        }
    }
    
async function startCutscene(character: GameCharacter) {
        isRunning = true;
        showFin = false;
        activeChar = character;
        activeLine = null;
        isLineTyping = false;

        // Wait one tick so the cutscene overlay and character elements mount
        await tick();

        for (let sIdx = 0; sIdx < SCENES.length; sIdx++) {
            if (!$playEndingCutsceneForCharacter) break;

            const scene = SCENES[sIdx];
            currentSceneIndex = sIdx;

            const totalSceneDuration = scene.lines.reduce(
                (sum, line) => sum + line.duration,
                0
            );

            applyCharacterPlacement('creme_egg', scene.cremeEgg, totalSceneDuration);
            applyCharacterPlacement('player', scene.player, totalSceneDuration);

            for (let lIdx = 0; lIdx < scene.lines.length; lIdx++) {
                if (!$playEndingCutsceneForCharacter) break;

                currentLineIndex = lIdx;
                isLineTyping = false;
                activeLine = scene.lines[lIdx];
                activeLine.text = activeLine.text
                    .replaceAll("$name", character.display.displayName)
                    .replaceAll("$deaths", String(character.stats.deaths))
                    .replaceAll("$tiles", String(character.stats.tilesTravelled))
                await waitSeconds(activeLine.duration);
            }

            if (scene.pauseAfter && scene.pauseAfter > 0) {
                activeLine = null;
                isLineTyping = false;
                await waitSeconds(scene.pauseAfter);
            }
        }

        // Instant cut to black 'fin' screen after the last scene
        if ($playEndingCutsceneForCharacter) {
            activeLine = null;
            isLineTyping = false;
            showFin = true;

            await waitSeconds(8);
        }

        showFin = false;
        activeLine = null;
        isLineTyping = false;
        isRunning = false;
        activeChar = undefined;
        playEndingCutsceneForCharacter.set(undefined);
        turnCharReachedEnding.set(false)
        removeMusic("final_cutscene")
        onComplete?.();
    }
</script>

{#if activeChar}
    <div class="ending-cutscene-backdrop">
        <!-- Faint black vignette over plain white background -->
        <div class="white-vignette" aria-hidden="true"></div>

        {#if showFin}
            <div class="fin-screen">
                <span class="fin-text">fin</span>
            </div>
        {/if}
        
        <!-- Stage Layer -->
        <div class="cutscene-stage">
            <!-- Left / Creme Egg Character -->
            <div
                bind:this={cremeEggEl}
                class="character-anchor"
                class:hidden={!cremeEggVisible}
            >
                <div
                    class="character-shadow"
                    style="
                        width: {cremeEggSize * 0.72}px;
                        height: {Math.max(12, cremeEggSize * 0.16)}px;
                    "
                ></div>

                <div class="character-bounce" class:talking={isCremeEggTalking}>
                    <svg
                        width={cremeEggSize}
                        height={cremeEggSize}
                        viewBox={'-5 -15 ' + cremeEggSize * 1.1 + ' ' + cremeEggSize * 1.1}
                        class="character-svg"
                        pointer-events="none"
                    >
                        <CharacterSprite
                            charInfo={cremeEggDisplay}
                            id="ending_creme_egg"
                            size={cremeEggSize}
                            flipped={cremeEggFlipped}
                        />
                    </svg>
                </div>
            </div>

            <!-- Right / Winning Player Character -->
            <div
                bind:this={playerEl}
                class="character-anchor"
                class:hidden={!playerVisible}
            >
                <div
                    class="character-shadow"
                    style="
                        width: {playerSize * 0.72}px;
                        height: {Math.max(12, playerSize * 0.16)}px;
                    "
                ></div>

                <div class="character-bounce" class:talking={isPlayerTalking}>
                    <svg
                        width={playerSize}
                        height={playerSize}
                        viewBox={'-5 -15 ' + playerSize * 1.1 + ' ' + playerSize * 1.1}
                        class="character-svg"
                        pointer-events="none"
                    >
                        <CharacterSprite
                            charInfo={activeChar.display}
                            id={'ending_player_' + activeChar.charId}
                            size={playerSize}
                            flipped={playerFlipped}
                        />
                    </svg>
                </div>
            </div>
        </div>

        <!-- Dialogue Box Layer (Left for Creme Egg, Right for Custom Character) -->
        {#if activeLine && activeLine.speaker !== 'none'}
            <div
                class="dialogue-slot"
                class:left={activeLine.speaker === 'creme_egg'}
                class:right={activeLine.speaker === 'player'}
            >
                {#key `${currentSceneIndex}-${currentLineIndex}`}
                    <MinigameDialogue
                        text={activeLine.text}
                        colourScheme={resolvedDialogueColour}
                        bind:isTyping={isLineTyping}
                    />
                {/key}
            </div>
        {/if}
    </div>
{/if}

<style>
    .ending-cutscene-backdrop {
        position: fixed;
        inset: 0;
        z-index: 800;
        background-color: #ffffff;
        overflow: hidden;
        animation: cutscene-fade-in 0.55s ease forwards;
    }

    .white-vignette {
        position: absolute;
        inset: 0;
        z-index: 1;
        pointer-events: none;
        background: radial-gradient(
            ellipse at center,
            rgba(0, 0, 0, 0) 56%,
            rgba(0, 0, 0, 0.08) 82%,
            rgba(0, 0, 0, 0.18) 100%
        );
        box-shadow: inset 0 0 85px rgba(0, 0, 0, 0.1);
    }

    .cutscene-stage {
        position: relative;
        z-index: 2;
        width: 100%;
        height: 100%;
        pointer-events: none;
    }

    .character-anchor {
        position: absolute;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        will-change: left, bottom;
    }

    .character-anchor.hidden {
        display: none;
    }

    .character-shadow {
        position: absolute;
        bottom: -2px;
        left: 50%;
        transform: translateX(-50%);
        border-radius: 50%;
        background: radial-gradient(
            ellipse at center,
            rgba(0, 0, 0, 0.32) 0%,
            rgba(0, 0, 0, 0.14) 55%,
            rgba(0, 0, 0, 0) 78%
        );
        pointer-events: none;
    }

    .character-bounce {
        will-change: transform;
    }

    .character-bounce.talking {
        animation: talk-bounce 0.26s ease-in-out infinite;
    }

    .character-svg {
        display: block;
    }

    .dialogue-slot {
        position: absolute;
        bottom: 5%;
        z-index: 3;
        width: min(44vw, 560px);
    }

    .dialogue-slot.left {
        left: 4%;
    }

    .dialogue-slot.right {
        right: 4%;
    }

    @keyframes talk-bounce {
        0%,
        100% {
            transform: translateY(0px);
        }
        50% {
            transform: translateY(-7px);
        }
    }

    @keyframes cutscene-fade-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    .fin-screen {
        position: absolute;
        inset: 0;
        z-index: 10;
        background-color: #000000;
        display: flex;
        align-items: center;
        justify-content: center;
        user-select: none;
    }

    .fin-text {
        color: #ffffff;
        font-family: 'Georgia', serif;
        font-size: clamp(2rem, 4vw, 3.25rem);
        letter-spacing: 0.12em;
    }
</style>