<script lang="ts">
    import { tick } from 'svelte'
    import { gsap } from 'gsap'
    import { feedMessages } from '../store/store'
    import { formatMessage } from '../helpers/msg-html-formatter'

    let messageEls: Record<number, HTMLElement> = {}
    let prevLength = 0

    $: parsedMessages = $feedMessages.map((m, i) => ({
        ...m,
        parsed: formatMessage(m.msg),
        key: i
    }))

    // Runs whenever the number of messages changes
    $: animateNewMessage($feedMessages.length)

    async function animateNewMessage(length: number) {
        if (length > prevLength) {
            await tick() // wait for the new message to be in the DOM
            const el = messageEls[length - 1]
            if (el) {
                gsap.fromTo(el,
                    { opacity: 0, y: 10 },
                    { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }
                )
            }
        }
        prevLength = length
    }
</script>

<div class="feed-container">
    <div class="feed">
        {#each parsedMessages as m, i (m.key)}
            <div class="message" bind:this={messageEls[i]}>
                <span class="turn-num">{m.turn}</span>
                <span class="msg-text">{@html m.parsed}</span>
            </div>
        {/each}
    </div>
</div>

<style>
    .feed-container {
        position: fixed;
        bottom: 0;
        left: 0;
        width: 400px;
        max-height: 300px;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        pointer-events: none;
        z-index: 20;

        /* Gradient mask: visible at bottom, fades to invisible at top */
        -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 35%);
        mask-image: linear-gradient(to bottom, transparent 0%, black 35%);
    }

    .feed {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        padding: 1rem 1rem 1.5rem 1rem;
        background: linear-gradient(to top, rgba(60,60,60,0.75) 0%, rgba(40,40,40,0) 100%);
        border-radius: 12px 12px 0 0;
    }

    .message {
        display: flex;
        gap: 0.5rem;
        align-items: flex-start;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 0.95rem;
        line-height: 1.4;
        word-wrap: break-word;
        text-shadow: 1px 1px 2px rgba(0,0,0,0.9);
    }

    .turn-num {
        color: #aaaaaa;
        font-size: 1rem;
        flex-shrink: 0;
        padding-top: 0.1rem;
    }

    .msg-text {
        color: #eeeeee;
        flex: 1;
        min-width: 0;
    }
</style>