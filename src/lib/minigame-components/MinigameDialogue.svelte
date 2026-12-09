<script lang="ts">
    import { onDestroy } from 'svelte'
    import { playSoundEffect } from '../../helpers/sfx-audio';
    import { randomNumberRange } from '../../helpers/rng';

    // The line to display. Whenever this changes, the typing animation restarts.
    export let text: string = ''
    export let colourScheme: string | { text?: string; border?: string } | undefined = undefined
    export let isTyping: boolean = false

    const CHAR_INTERVAL_MS = 10

    $: resolvedBorder =
        typeof colourScheme === 'string'
            ? colourScheme
            : (colourScheme?.border ?? '#DDDDDD')

    $: resolvedText =
        typeof colourScheme === 'string'
            ? colourScheme
            : (colourScheme?.text ?? '#ffffff')

    let typedCount = 0
    let typingTimer: ReturnType<typeof setInterval> | undefined

    // Split into code points so emoji/symbols aren't cut in half
    $: chars = Array.from(text)
    $: shownText = chars.slice(0, typedCount).join('')
    $: pendingText = chars.slice(typedCount).join('')

    function stopTyping() {
        if (typingTimer !== undefined) {
            clearInterval(typingTimer)
            typingTimer = undefined
        }
        isTyping = false
    }

    function startTyping(line: string) {
        stopTyping()
        typedCount = 0
        const total = Array.from(line).length
        if (total === 0) return

        isTyping = true
        typingTimer = setInterval(() => {
            typedCount++
            playSoundEffect("talk", 0.5, randomNumberRange(0.8, 1.2))
            if (typedCount >= total) stopTyping()
        }, CHAR_INTERVAL_MS)
    }

    // Runs on mount and every time the text changes
    $: startTyping(text)

    onDestroy(stopTyping)
</script>

<div
    class="dialogue-panel"
    style="
        border-color: {resolvedBorder};
        box-shadow: 0 8px 32px rgba(0,0,0,0.45), 0 0 18px color-mix(in srgb, {resolvedBorder} 40%, transparent);
    "
    role="presentation"
>
    <div class="dialogue-text" style="color: {resolvedText};">
        <span>{shownText}</span><span class="pending">{pendingText}</span>
    </div>
</div>

<style>
    .dialogue-panel {
        position: relative;
        display: flex;
        align-items: flex-start;
        width: 100%;
        min-height: 120px;
        padding: 1.4rem 1.4rem 1rem;
        box-sizing: border-box;
        background: linear-gradient(160deg, rgba(30, 30, 40, 0.95), rgba(10, 10, 18, 0.95));
        border: 4px solid #DDDDDD;
        border-radius: 14px;
    }

    .dialogue-text {
        flex: 1;
        color: #ffffff;
        font-family: 'Georgia', serif;
        font-size: 1.1rem;
        line-height: 1.4;
        white-space: pre-wrap;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
        user-select: none;
    }

    /* Keeps the box size stable while text types in */
    .pending {
        visibility: hidden;
    }
</style>