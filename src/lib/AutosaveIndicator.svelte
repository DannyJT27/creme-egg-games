<script lang="ts">
    import { onDestroy } from 'svelte'
    import { fade } from 'svelte/transition'
    import { autosavingIcon } from '../store/store' // Adjust the path to wherever this component lives

    // -- Config --
    const SUCCESS_HOLD_MS = 1200 // How long "Autosave Successful :)" stays fully visible before it starts fading
    const FADE_MS = 400        // How slowly it then fades out

    // -- State --
    type Stage = 'hidden' | 'saving' | 'done'
    let stage: Stage = 'hidden'
    let fading = false
    let wasSaving = false // So the success message only appears after an actual save, not on first load
    let startTime = 0     // When the store turned true
    let timeTakenMs = 0   // How long the save took, shown in the success message
    let holdTimer: ReturnType<typeof setTimeout> | undefined
    let hideTimer: ReturnType<typeof setTimeout> | undefined

    $: update($autosavingIcon)

    function clearTimers() {
        clearTimeout(holdTimer)
        clearTimeout(hideTimer)
        holdTimer = undefined
        hideTimer = undefined
    }

    function update(saving: boolean) {
        clearTimers() // A new save starting mid-fade cancels the fade and goes straight back to "Autosaving..."

        if (saving) {
            if (!wasSaving) startTime = performance.now()
            wasSaving = true
            stage = 'saving'
            fading = false
        } else if (wasSaving) {
            // The save has finished: say so, hold for a moment, then fade out slowly
            wasSaving = false
            timeTakenMs = Math.round(performance.now() - startTime)
            stage = 'done'
            fading = false
            holdTimer = setTimeout(() => {
                fading = true
                hideTimer = setTimeout(() => {
                    stage = 'hidden'
                    fading = false
                }, FADE_MS)
            }, SUCCESS_HOLD_MS)
        }
    }

    onDestroy(clearTimers)
</script>

{#if stage !== 'hidden'}
    <div class="autosave" class:fading style="--fade-ms: {FADE_MS}ms;" in:fade={{ duration: 200 }} role="status" aria-live="polite">
        {#if stage === 'saving'}
            <span class="spinner"></span>
            <span>Autosaving<span class="dots"><span>.</span><span>.</span><span>.</span></span></span>
        {:else}
            <span>Saved ({timeTakenMs}ms)</span>
        {/if}
    </div>
{/if}

<style>
    .autosave {
        position: fixed;
        z-index: 9999;
        left: 50%;
        bottom: 1.2rem;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 0.6rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1rem;
        color: white;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.9), 0 0 6px rgba(0, 0, 0, 0.6); /* Keeps the text readable with no background */
        pointer-events: none; /* Never gets in the way of clicks */
        opacity: 1;
    }

    .autosave.fading {
        opacity: 0;
        transition: opacity var(--fade-ms) ease-in;
    }

    .spinner {
        width: 0.9rem;
        height: 0.9rem;
        box-sizing: border-box;
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-top-color: white;
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
    }

    /* The three dots light up one after another */
    .dots span {
        opacity: 0.2;
        animation: dot 1.2s infinite;
    }

    .dots span:nth-child(2) {
        animation-delay: 0.2s;
    }

    .dots span:nth-child(3) {
        animation-delay: 0.4s;
    }

    @keyframes spin {
        to { transform: rotate(360deg); }
    }

    @keyframes dot {
        0%, 60%, 100% { opacity: 0.2; }
        30% { opacity: 1; }
    }
</style>