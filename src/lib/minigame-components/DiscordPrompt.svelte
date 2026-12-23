<script lang="ts">
    import { onMount, onDestroy } from 'svelte'
    import CharacterSprite from '../CharacterSprite.svelte'
    import type { DiscordPromptResponses, GameCharacter, MinigameAwaitingDiscordMessageConfig } from '../../types/types'
    import { onDiscordDM, sendUserMessage, type IncomingDM } from '../../helpers/discord/discord-utils';
    import { playSoundEffect } from '../../helpers/sfx-audio';

    type CharId = GameCharacter['charId']

    // The characters shown in the popup
    export let chars: GameCharacter[]
    // Discord prompt & validation configuration
    export let config: MinigameAwaitingDiscordMessageConfig = {
        prompt: 'Message CremeEggBot "ready" to confirm.',
        initialMessage: 'Reply "ready" to confirm you are ready!',
        expectedMessageRegex: /^ready$/i,
        expectedMessageDesc: 'Invalid response. Please reply with "ready".',
    }
    // Called once when the popup should close: a short while after everyone has readied up, or straight away if the
    // bypass button is pressed. This component only shows the state: it never removes itself.
    export let onClose: (responses: DiscordPromptResponses) => void

    // -- Config --
    const CLOSE_DELAY_MS = 900 // Pause after the last player readies up, before onClose is called
    const MAX_PER_ROW = 5

    // -- State --
    // Pre-populate AI/bot characters (char.player === false) as ready immediately
    let readyIds: CharId[] = chars.filter(c => !c.player).map(c => c.charId)
    let responses: DiscordPromptResponses = {}
    let closed = false // Makes sure onClose is only ever called once
    let closeTimer: ReturnType<typeof setTimeout> | undefined
    let unsubscribeDM: (() => void) | undefined

    // Keep bot characters marked ready if `chars` updates after mount
    $: {
        const unreadyBotIds = chars
            .filter(c => !c.player && !readyIds.includes(c.charId))
            .map(c => c.charId)
        if (unreadyBotIds.length > 0) {
            readyIds = [...readyIds, ...unreadyBotIds]
        }
    }

    $: readySet = new Set(readyIds)
    $: allReady = chars.length > 0 && chars.every(c => readySet.has(c.charId))

    // Closes shortly after the last character readies up (so the last green O can be seen first)
    $: if (allReady) scheduleClose()

    // Symmetrical grid: as few rows as possible (at most MAX_PER_ROW to a row), with the characters shared out as
    // evenly as possible between them. Each row is centred, so e.g. 7 characters is 4 + 3 and 12 is 4 + 4 + 4
    $: rows = splitIntoRows(chars)
    function splitIntoRows(list: GameCharacter[]): GameCharacter[][] {
        const rowCount = Math.ceil(list.length / MAX_PER_ROW)
        const result: GameCharacter[][] = []
        let start = 0
        for (let r = 0; r < rowCount; r++) {
            const size = Math.floor(list.length / rowCount) + (r < list.length % rowCount ? 1 : 0)
            result.push(list.slice(start, start + size))
            start += size
        }
        return result
    }

    function compileRegex(pattern: RegExp | string): RegExp {
        return pattern instanceof RegExp ? pattern : new RegExp(pattern)
    }

    async function handleIncomingDM(msg: IncomingDM) {
        if (closed) return

        // Only match active human players (char.player === true)
        const char = chars.find(c => c.player && c.playerDiscordUID === msg.userId)
        if (!char || readySet.has(char.charId)) return

        const regex = compileRegex(config.expectedMessageRegex)
        regex.lastIndex = 0

        const trimmed = msg.content.trim()
        if (regex.test(trimmed)) {
            markReady(char.charId, trimmed)
            sendUserMessage(msg.userId, "Response accepted :thumbsup:")
        } else {
            try {
                await sendUserMessage(msg.userId, config.expectedMessageDesc)
            } catch (err) {
                console.error(`[Discord ReadyUp] Failed to send invalid-reply notice to ${msg.userId}:`, err)
            }
        }
    }

    onMount(async () => {
        unsubscribeDM = onDiscordDM(handleIncomingDM)

        // Only message human players with a valid Discord UID
        const humanPlayers = chars.filter(c => c.player && c.playerDiscordUID)

        await Promise.all(
            humanPlayers.map(async char => {
                try {
                    await sendUserMessage(
                        char.playerDiscordUID ?? "", 
                        config.initialMessage, 
                        config.msgAttachmentUrl ? [{name: "context.png", filePath: config.msgAttachmentUrl}] : []
                    )
                } catch (err) {
                    console.error(`[Discord ReadyUp] Failed to DM ${char.playerDiscordUID}:`, err)
                }
            })
        )
    })

    function scheduleClose() {
        if (closed || closeTimer !== undefined) return
        closeTimer = setTimeout(finish, CLOSE_DELAY_MS)
    }

    function finish() {
        if (closed) return
        closed = true
        clearTimeout(closeTimer)
        closeTimer = undefined
        unsubscribeDM?.()
        unsubscribeDM = undefined
        onClose(responses)
    }

    onDestroy(() => {
        clearTimeout(closeTimer)
        unsubscribeDM?.()
    })

    // ---- Readying up ----------------------------------------------------
    // Call this to show that a character is ready (from the parent, via bind:this, or from your own logic in here).
    // Calling it twice for the same character does nothing.
    export function markReady(charId: CharId, response?: string) {
        if (readySet.has(charId)) return
        if (response !== undefined) responses = { ...responses, [charId]: response }
        playSoundEffect("ding", 0.5, 1.8 + (0.02 * charId))
        readyIds = [...readyIds, charId]
    }

    // Manual override fallback (useful for local testing or characters without a Discord UID)
    function onCharClick(char: GameCharacter) {
        markReady(char.charId)
    }
</script>

<div class="backdrop">
    <div class="panel">
        <div class="prompt">{config.prompt}</div>

        <div class="grid" style="--rows: {rows.length};">
            {#each rows as row}
                <div class="row">
                    {#each row as char (char.charId)}
                        {@const ready = readySet.has(char.charId)}
                        <button class="cell" class:ready style="--glow: {char.display.iconColour};" on:click={() => onCharClick(char)}>
                            <svg class="sprite" viewBox="0 0 90 90" overflow="visible" pointer-events="none">
                                <CharacterSprite charInfo={char.display} id={`ready_up_${char.charId}`} />
                            </svg>
                            <span class="name" style="color: {char.display.iconColour};">{char.display.displayName}</span>

                            <!-- Both symbols are always there, and fade between each other -->
                            <span class="status">
                                <svg class="mark cross" viewBox="0 0 24 24" aria-label="Not ready">
                                    <path d="M5 5 L19 19 M19 5 L5 19" />
                                </svg>
                                <svg class="mark circle" viewBox="0 0 24 24" aria-label="Ready">
                                    <circle cx="12" cy="12" r="8" />
                                </svg>
                            </span>
                        </button>
                    {/each}
                </div>
            {/each}
        </div>

        <!-- Lets the popup be closed without waiting for everyone -->
        <button class="bypass" on:click={finish}>Skip</button>
    </div>
</div>

<style>
    /* Fills the minigame screen and swallows clicks, so nothing behind the popup can be used */
    .backdrop {
        position: absolute;
        inset: 0;
        z-index: 10;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.65);
    }

    .panel {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.2rem;
        width: 80vw;
        height: 80vh;
        box-sizing: border-box;
        padding: 1.6rem 2rem 3.6rem; /* Extra at the bottom for the bypass button */
        background: linear-gradient(160deg, rgba(30, 30, 40, 0.97), rgba(10, 10, 18, 0.97));
        border: 4px solid #dddddd;
        border-radius: 14px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
        color: white;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8);
    }

    .prompt {
        font-size: 2rem;
        font-weight: bold;
        text-align: center;
    }

    .grid {
        flex: 1;
        min-height: 0;
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1.4rem;
    }

    .row {
        display: flex;
        justify-content: center;
        gap: 2.4rem;
    }

    .cell {
        /* The sprites shrink as rows are added, so a full grid still fits inside the popup */
        --sprite-size: clamp(48px, min(12vw, calc((80vh - 12rem) / var(--rows) - 4.5rem)), 150px);
        all: unset;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.3rem;
        width: calc(var(--sprite-size) + 1.5rem);
        cursor: pointer;
    }

    .sprite {
        display: block;
        width: var(--sprite-size);
        aspect-ratio: 1;
        filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
        transition: filter 0.4s ease;
    }

    /* A ready character glows in their own colour */
    .cell.ready .sprite {
        filter: drop-shadow(0 0 10px var(--glow)) drop-shadow(0 0 22px var(--glow));
    }

    .name {
        font-size: 1.1rem;
        font-weight: bold;
        white-space: nowrap;
    }

    .status {
        position: relative;
        width: 1.6rem;
        height: 1.6rem;
    }

    .mark {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        fill: none;
        stroke-width: 3;
        stroke-linecap: round;
        transition: opacity 0.4s ease;
    }

    .cross {
        stroke: #ff4d4d;
        opacity: 1;
    }

    .circle {
        stroke: #5fd07a;
        opacity: 0;
    }

    .cell.ready .cross {
        opacity: 0;
    }

    .cell.ready .circle {
        opacity: 0.6; /* Faded green */
    }

    .bypass {
        position: absolute;
        left: 1rem;
        bottom: 1rem;
        padding: 0.3rem 0.9rem;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 0.9rem;
        border-radius: 0.5rem;
        border: none;
        cursor: pointer;
        opacity: 0.7;
    }

    .bypass:hover {
        opacity: 1;
    }
</style>