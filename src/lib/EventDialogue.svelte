<script lang="ts">
    import { onDestroy, tick } from 'svelte'
    import { gsap } from 'gsap'
    import { showingDialogue, proceedFromDialogue, dialogueCharacterToDisplay, dialogueText, dialogueInstantClose } from '../store/store'
    import CharacterSprite from './CharacterSprite.svelte'
    import { playSoundEffect } from '../helpers/sfx-audio';
    import { randomNumberRange } from '../helpers/rng';

    const CHAR_INTERVAL_MS = 30

    let el: HTMLElement
    let visible = false // Keeps the overlay mounted while the exit animation plays

    let typedCount = 0
    let typedFor = ''
    let typingTimer: ReturnType<typeof setInterval> | undefined

    $: colour = $dialogueCharacterToDisplay?.iconColour ?? '#DDDDDD'
    $: isNarration = $dialogueCharacterToDisplay === undefined

    // Split into code points so emoji/symbols aren't cut in half
    $: chars = Array.from($dialogueText)
    $: visibleCount = typedFor === $dialogueText ? typedCount : 0
    $: shownText = chars.slice(0, visibleCount).join('')
    $: pendingText = chars.slice(visibleCount).join('')

    function stopTyping() {
        if (typingTimer !== undefined) {
            clearInterval(typingTimer)
            typingTimer = undefined
        }
    }

    function proceed() {
        proceedFromDialogue.set(true)
        setTimeout(() => proceedFromDialogue.set(false), 50)
    }

    // Called the moment a line finishes typing (naturally, or via click-to-skip)
    function onLineFinished() {
        if (!$dialogueInstantClose) return
        gsap.killTweensOf(el)
        visible = false // Skips the fade-out animation entirely
        proceed()
    }

    function startTyping(text: string) {
        stopTyping()
        typedFor = text
        typedCount = 0
        const total = Array.from(text).length
        if (total === 0) return
        typingTimer = setInterval(() => {
            typedCount++
            playSoundEffect("talk", 0.5, randomNumberRange(0.8, 1.2) + ($dialogueCharacterToDisplay?.voicePitchModifier ?? 0))
            if (typedCount >= total) {
                stopTyping()
                onLineFinished()
            }
        }, CHAR_INTERVAL_MS)
    }

    $: if (visible) startTyping($dialogueText) // Reactive text display

    // After an instant close, bring the box back when a new line arrives.
    // This must stay ABOVE the typing statement below: it sets `visible`, which the typing statement needs to see in the same update
    $: showForNewLine($dialogueText)
    function showForNewLine(text: string) {
        if (text !== '' && $showingDialogue && !visible) animateIn()
    }

    $: if (visible) startTyping($dialogueText) // Reactive text display

    // Char Sprite anim
    let portraitEl: HTMLElement | undefined
    let hopTween: gsap.core.Tween | undefined
    $: isTyping = typingTimer !== undefined
    $: updateHop(isTyping, portraitEl)

    function updateHop(typing: boolean, el: HTMLElement | undefined) {
        if (!el) return // No portrait (narration line)

        if (typing) {
            if (hopTween?.isActive()) return // Already hopping, e.g. one line straight into the next
            hopTween = gsap.to(el, { y: -8, duration: 0.06, ease: 'sine.inOut', yoyo: true, repeat: -1 })
        } else {
            hopTween?.kill()
            hopTween = undefined
            gsap.to(el, { y: 0, duration: 0.06, ease: 'power2.out' }) // Settle back down
        }
    }

    function animateIn() {
        visible = true
        tick().then(() => {
            gsap.killTweensOf(el)
            gsap.fromTo(el,
                { y: 40, opacity: 0 },
                { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' }
            )
        })
    }

    function animateOut() {
        if (!visible) return
        gsap.killTweensOf(el)
        gsap.to(el, {
            y: 40,
            opacity: 0,
            duration: 0.4,
            ease: 'power2.in',
            onComplete: () => {
                visible = false
                stopTyping()
            }
        })
    }

    $: if ($showingDialogue) animateIn()
    $: if (!$showingDialogue) animateOut()

    function onClick() {
        // Still typing: first click just completes the line
        if (typingTimer !== undefined) {
            stopTyping()
            typedCount = chars.length
            onLineFinished()
            return
        }

        // Line already fully shown: proceed
        proceed()
    }

    onDestroy(() => {
        stopTyping()
        hopTween?.kill()
        if (portraitEl) gsap.killTweensOf(portraitEl)
        if (el) gsap.killTweensOf(el)
    })
</script>

<div class="overlay" class:hidden={!visible} on:click={onClick} role="presentation">
    <div class="dialogue-panel" bind:this={el} style="border-color: {colour}; box-shadow: 0 8px 32px rgba(0,0,0,0.6), 0 0 18px {colour}66;">
        {#if $dialogueCharacterToDisplay}
            <div class="name-tag" style="color: {colour}; border-color: {colour};">
                {$dialogueCharacterToDisplay.displayName}
            </div>
            <div class="portrait" bind:this={portraitEl}>
                <svg width="140" height="140" viewBox="0 0 130 130" pointer-events="none">
                    <CharacterSprite
                        charInfo={$dialogueCharacterToDisplay}
                        id="dialogue_sprite"
                        size={120}
                        onClickRect={() => {}}
                    />
                </svg>
            </div>
        {/if}
        <div class="dialogue-text" class:narration={isNarration}>
            <span>{shownText}</span><span class="pending">{pendingText}</span>
        </div>
    </div>
</div>

<style>
    .overlay {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 60;
        cursor: pointer;
    }

    .overlay.hidden {
        display: none;
    }

    .dialogue-panel {
        position: relative;
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 1.2rem;
        width: min(860px, 80vw);
        min-height: 170px;
        padding: 1.4rem 1.4rem 1rem;
        box-sizing: border-box;
        background: linear-gradient(160deg, rgba(30, 30, 40, 0.95), rgba(10, 10, 18, 0.95));
        border: 4px solid #DDDDDD;
        border-radius: 14px;
    }

    .portrait {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .name-tag {
        position: absolute;
        top: 0;
        left: 1.8rem;
        transform: translateY(-50%);
        padding: 0.15rem 1rem;
        background: rgba(10, 10, 18, 0.98);
        border: 3px solid #DDDDDD;
        border-radius: 10px;
        font-family: 'Georgia', serif;
        font-size: 1.2rem;
        font-weight: bold;
        white-space: nowrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
        user-select: none;
    }

    .dialogue-text {
        flex: 1;
        color: #ffffff;
        font-family: 'Georgia', serif;
        font-size: 1.4rem;
        line-height: 1.4;
        white-space: pre-wrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
        user-select: none;
    }

    .dialogue-text.narration {
        font-style: italic;
    }

    .pending {
        visibility: hidden;
    }
</style>