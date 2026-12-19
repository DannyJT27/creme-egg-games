<script lang="ts">
    import { playSoundEffect } from '../helpers/sfx-audio';
    import { formatMessage } from '../helpers/msg-html-formatter'
    import { showCardDisplay, cardDisplayReference } from '../store/store'
    import { gsap } from 'gsap'

    const CATEGORY_COLOURS: Record<string, { bg: string, border: string, label: string }> = {
        blessing:   { bg: 'linear-gradient(160deg, #ade88b, #4cc995)', border: '#a07820', label: '✦ Blessing Card ✦' },
        curse:      { bg: 'linear-gradient(60deg, #e45a5a, #964f5e)', border: '#4a1040', label: '✦ Curse Card ✦' },
        cataclysm:  { bg: 'linear-gradient(120deg, #c47d3a, #8a3920)', border: '#3a0800', label: '✦ Cataclysm Card ✦' },
        havoc:      { bg: 'linear-gradient(150deg, #b847c9, #dc156b)', border: '#37104c', label: '𖤓 Havoc Modifier 𖤓' },
        voice:      { bg: 'linear-gradient(80deg, #5d92d7, #3e62b6)', border: '#0c124a', label: '🎤︎︎ Voice Rule' },
    }

    $: card = $cardDisplayReference
    $: scheme = card ? CATEGORY_COLOURS[card.category] : CATEGORY_COLOURS.blessing
    $: parsedTitle = card ? formatMessage(card.info.name) : ''
    $: parsedDescription = card ? formatMessage(card.info.description) : ''
    $: parsedQuip = card ? formatMessage(card.info.quip ?? '') : ''

    let cardEl: HTMLDivElement
    let contentVisible = false
    let canDismiss = false

    function animateIn(node: HTMLDivElement) {
        cardEl = node
        contentVisible = false // Hide content before flipping
        canDismiss = false

        // Runs synchronously before the timeline starts ticking
        gsap.set(node, { y: '60vh', scaleX: 1, autoAlpha: 0 })

        const tl = gsap.timeline()
            // Slide up with bounce
            .to(node, {
                y: 0,
                autoAlpha: 1,
                duration: 0.5,
                ease: 'back.out(1.8)',
                onStart: () => playSoundEffect("whoosh_small", 0.5, 1.5)
            })
            // Brief pause
            .to(node, { duration: 0.1 })
            // Flip out (squish to zero)
            .to(node, {
                scaleX: 0,
                duration: 0.1,
                ease: 'power2.in',
                onComplete: () => contentVisible = true
            })
            // Flip in (expand with content)
            .to(node, {
                onStart: () => playSoundEffect("card_flip", 1, 1),
                scaleX: 1,
                duration: 0.1,
                ease: 'power2.out',
            })
            // Brief pause before allowing click out
            .to(node, { duration: 0.3, onComplete: () => canDismiss = true })

        return {
            destroy() {
                tl.kill()
            }
        }
    }

    function dismiss() {
        if (!canDismiss) return
        canDismiss = false
        gsap.timeline()
            .to(cardEl, { y: '60vh', autoAlpha: 0, duration: 0.4, ease: 'power2.in' })
            .then(() => showCardDisplay.set(false))
    }
</script>

{#if $showCardDisplay && card}
    <div class="overlay">
        <div class="card" use:animateIn role="button" tabindex="0" on:click={dismiss} on:keydown={() => {}} style="background: {scheme.bg}; border-color: {scheme.border};">
        {#if contentVisible}
            <div class="category-label" style="color: {scheme.border};">{scheme.label}</div>
            <div class="divider" style="background: {scheme.border};"></div>
            <div class="title">{@html parsedTitle}</div>
            <div class="divider" style="background: {scheme.border};"></div>
            <div class="description">{@html parsedDescription}</div>
            {#if parsedQuip}
            <div class="quip">{@html parsedQuip}</div>
            {/if}
        {/if}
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

    .card {
        width: 450px;
        min-height: 600px;
        max-height: 800px;
        border: 3px solid black;
        border-radius: 16px;
        padding: 1.5rem 1.25rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        box-shadow: 0 12px 48px rgba(0, 0, 0, 0.5);
        transition: background 0.1s ease, border-color 0.1s ease;
        visibility: hidden;
    }

    .category-label {
        font-size: 0.9rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        opacity: 0.8;
    }

    .divider {
        width: 80%;
        height: 2px;
        border-radius: 1px;
        opacity: 0.4;
    }

    .title {
        font-size: 2rem;
        font-weight: 700;
        text-align: center;
        color: rgb(0, 0, 0);
        text-shadow: 1px 2px rgba(0, 0, 0, 0.3);
        line-height: 1.3;
    }

    .description {
        font-size: 1.5rem;
        text-align: center;
        color: rgb(0, 0, 0);
        text-shadow: 1px 1px rgba(0, 0, 0, 0.2);
        line-height: 1.6;
        flex: 1;
    }

    .quip {
        font-size: 1.3rem;
        text-align: center;
        color: rgba(0, 0, 0, 0.7);
        font-style: italic;
        text-shadow: 1px 1px rgba(0, 0, 0, 0.2);
        line-height: 1.5;
        padding-top: 0.5rem;
        border-top: 1px solid rgba(255,255,255,0.2);
        width: 100%;
    }
</style>