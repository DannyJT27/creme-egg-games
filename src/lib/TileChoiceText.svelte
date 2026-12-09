<script lang="ts">
    import { gsap } from 'gsap'
    import { tileIdsToChoose, choicePrompt } from '../store/store'
    import { formatMessage } from '../helpers/msg-html-formatter'
    import { tick } from 'svelte';

    let el: HTMLElement
    let visible = false

    $: if ($tileIdsToChoose.length > 0 && !visible) {
        visible = true
        tick().then(() => gsap.fromTo(el, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }))
    } else if ($tileIdsToChoose.length === 0 && visible) {
        gsap.to(el, { opacity: 0, y: -10, duration: 0.2, ease: 'power2.in', onComplete: () => visible = false })
    }
</script>

{#if visible}
    <div class="prompt" bind:this={el} // The stuff below doesnt acc do anything cuz of pointer-events: none;
        on:mouseenter={() => gsap.to(el, { opacity: 0, duration: 0.2, ease: 'power2.in' })}
        on:mouseleave={() => gsap.to(el, { opacity: 1, duration: 0.2, ease: 'power2.out' })}
        role="button"
        tabindex="0"
        on:keydown={() => {}}>
        <p>{@html formatMessage($choicePrompt)}</p>
    </div>
{/if}

<style>
    .prompt {
        position: fixed;
        top: 20%;
        left: 50%;
        transform: translateX(-50%);
        z-index: 60;
        text-align: center;
        filter: drop-shadow(0px 4px 12px rgba(0, 0, 0, 0.9));
        pointer-events: none;
    }

    p {
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 2.5rem;
        font-weight: bold;
        color: white;
        margin: 0;
        max-width: 600px;
        word-wrap: break-word;
        white-space: normal;
    }
</style>