<script lang="ts">
    import { charHasEffect, currentCharIsBlind } from '../helpers/char-utils';
    import { formatMessage } from '../helpers/msg-html-formatter';
    import { showDescriptionBox, descriptionBoxContents, descriptionBoxExtraLines } from '../store/store'

    $: parsedTitle = formatMessage($descriptionBoxContents.name)
    $: parsedDescription = formatMessage($descriptionBoxContents.description)
    $: parsedQuip = formatMessage($descriptionBoxContents.quip ?? "")
    $: parsedExtraLines = $descriptionBoxExtraLines.map(l => formatMessage(l))

    $: latinTitle = $descriptionBoxContents.name.includes('LATIN')
</script>

{#if $showDescriptionBox && !currentCharIsBlind() && !charHasEffect("global", "havoc_incomprehension")}
    <div class="description-box">
        <div class="title" class:latin={latinTitle}>{@html parsedTitle}</div>
        <div class="content">{@html parsedDescription}</div>
        {#if parsedQuip != ""}
            <div class="content" style="font-style: italic; color: #333333; font-size: 1.4rem;">{@html parsedQuip}</div>
        {/if}
        {#if parsedExtraLines.length > 0}
            <div class="extra-lines">
                <hr class="divider" />
                {#each parsedExtraLines as line, i}
                    {#if i > 0}<hr class="divider thin" />{/if}
                    <div class="extra-line">{@html line}</div>
                {/each}
            </div>
        {/if}
    </div>
{/if}

<style>
    .description-box {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);

        background: linear-gradient(#c9c9c9, #979797);
        border: 2px solid black;
        border-radius: 12px;
        padding: 1.25rem 2rem;
        min-width: 300px;
        max-width: 1000px;

        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;

        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        pointer-events: none;
        z-index: 110;
    }

    .title {
        font-size: 2rem;
        font-weight: 700;
        text-align: center;
        text-shadow: 1px 1px rgba(0, 0, 0, 0.3);
    }

    @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400&display=swap');

    /* Thin, mysterious lettering for LATIN titles only */
    .title.latin {
        font-family: 'Cinzel', 'Trajan Pro', 'Palatino Linotype', 'Book Antiqua', serif;
        font-weight: 400;
        letter-spacing: 0.12em;
        text-shadow: 0 0 6px rgba(0, 0, 0, 0.35);
    }

    .content {
        font-size: 1.6rem;
        text-align: center;
        text-shadow: 1px 1px rgba(0, 0, 0, 0.3);
        line-height: 1.5;
    }

    .extra-lines {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.4rem;
        width: 100%;
    }

    .extra-line {
        font-size: 1.1rem;
        text-align: center;
        text-shadow: 1px 1px rgba(0, 0, 0, 0.3);
        color: #222222;
        line-height: 1.2;
    }

    .divider {
        width: 100%;
        border: none;
        border-top: 1px solid rgba(0, 0, 0, 0.25);
        margin: 0;
    }

    .divider.thin {
        border-top: 1px solid rgba(0, 0, 0, 0.12);
        width: 60%;
    }
</style>