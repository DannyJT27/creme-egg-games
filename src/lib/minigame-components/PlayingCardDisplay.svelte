<script lang="ts">
    import type { PlayingCard } from '../../types/types'

    // The card to display:
    //  - suit:         which suit icon and colour to use
    //  - value:        any number (whole, decimal, zero or negative). Decides how many pips are drawn.
    //                  Negative values invert the card.
    //  - charOverride: if not empty, replaces the number in the corner labels (e.g. "π" or "K")
    //  - largeLetter:  if true, shows charOverride as one large character instead of the pips
    export let card: PlayingCard
    // When true the card is plain white, hiding everything
    export let flipped: boolean = false
    // Card width in px. Height is always width * 1.4
    export let size: number = 140
    // Degrees, clockwise
    export let rotation: number = 0

    // -- Config --
    const CARD_ASPECT = 1.4
    const DEFAULT_COLOUR = '#0e1110' // For a suit string that isn't one of the four below
    const SUIT_COLOURS: Record<string, string> = {
        hearts: '#cc2228',
        diamonds: '#f88800',
        clubs: '#515a98',
        spades: '#0e1110',
        pencils: '#aa786f',

        // For Coyote
        circles: '#333333',
        hexagons: '#b97a57',
    }
    // The area the pips are laid out in, as a fraction of the card's width and height
    // (kept clear of the corner indices)
    const PIP_AREA_W = 0.66
    const PIP_AREA_H = 0.70
    const PIP_FILL = 0.85 // How much of its grid cell each pip fills
    const PIP_MAX_RATIO = 0.187 // Largest a pip can be, as a fraction of the card width (matches a 10 today)

    // -- Derived values --
    $: suitUrl = `/src/assets/other/suits/${card.suit}.png`
    $: colour = SUIT_COLOURS[card.suit] ?? DEFAULT_COLOUR
    $: isLetter = card.largeLetter
    $: negative = card.values[0] < 0 // Negative cards keep their sign in the label, and are inverted
    $: value = Math.abs(card.values[0]) // Pip count ignores the sign
    // Corner text (and the large letter): the override if there is one, otherwise the number itself
    $: label = card.charOverride || String(Math.round(card.values[0] * 100) / 100)
    $: labelScale = Math.min(1, 2 / Array.from(label).length) // Long labels like "100" or "12.5" shrink to fit the corner

    // Whole pips, plus one cropped pip for any decimal part
    $: whole = Math.floor(value)
    $: fraction = Math.round((value - whole) * 100) / 100
    $: pipCount = isLetter ? 0 : whole + (fraction > 0 ? 1 : 0)

    $: areaW = size * PIP_AREA_W
    $: areaH = size * CARD_ASPECT * PIP_AREA_H
    $: layout = computeLayout(pipCount, areaW, areaH, size * PIP_MAX_RATIO)

    // Picks the column count that lets the pips be as big as possible, then spreads them evenly across the rows.
    // Extra columns are only used if they make the pips noticeably bigger (5%+), so small counts stay tidy columns.
    function computeLayout(n: number, w: number, h: number, maxPip: number) {
        if (n <= 0) return { rows: [] as number[], cellW: 0, cellH: 0, pipSize: 0 }

        let bestCols = 1
        let bestCell = 0
        for (let cols = 1; cols <= n; cols++) {
            const rowCount = Math.ceil(n / cols)
            const cell = Math.min(w / cols, h / rowCount)
            if (cell > bestCell * 1.05 + 1e-9) {
                bestCell = cell
                bestCols = cols
            }
        }

        const rowCount = Math.ceil(n / bestCols)
        const rows = Array.from({ length: rowCount }, (_, i) =>
            Math.floor(((i + 1) * n) / rowCount) - Math.floor((i * n) / rowCount)
        )
        return { 
            rows, 
            cellW: w / bestCols, 
            cellH: h / rowCount, 
            pipSize: Math.min(bestCell * PIP_FILL, maxPip * ( /* override size maximum for Ace -> */ card.charOverride === "A" ? 100 : 1))
        } 
    }
</script>

<div class="card" style="--w: {size}px; --label-scale: {labelScale};" style:transform="rotate({rotation}deg)">
    <div class="face" class:inverted={negative && !flipped}>
        {#if !flipped}
            <div class="corner top-left" style="color: {colour};">
                <span class="corner-rank">{label}</span>
                <img class="corner-suit" src={suitUrl} alt="" draggable="false" />
            </div>
            <div class="corner bottom-right" style="color: {colour};">
                <span class="corner-rank">{label}</span>
                <img class="corner-suit" src={suitUrl} alt="" draggable="false" />
            </div>

            {#if isLetter}
                <div class="face-letter" style="color: {colour};">{label}</div>
            {:else}
                <div class="pips" style="width: {areaW}px; height: {areaH}px;">
                    {#each layout.rows as count, r}
                        <div class="pip-row" style="height: {layout.cellH}px;">
                            {#each Array(count) as _, c}
                                <!-- The very last pip is the one that gets cropped for a decimal rank -->
                                {@const partial = fraction > 0 && r === layout.rows.length - 1 && c === count - 1}
                                <div class="pip-cell" style="width: {layout.cellW}px;">
                                    <img
                                        src={suitUrl}
                                        alt=""
                                        draggable="false"
                                        style:width="{layout.pipSize}px"
                                        style:height="{layout.pipSize}px"
                                        style:clip-path={partial ? `inset(0 ${(1 - fraction) * 100}% 0 0)` : null}
                                    />
                                </div>
                            {/each}
                        </div>
                    {/each}
                </div>
            {/if}
        {/if}
    </div>
</div>

<style>
    .card {
        width: var(--w);
        height: calc(var(--w) * 1.4);
        border-radius: calc(var(--w) * 0.07);
        box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
        flex-shrink: 0;
        user-select: none;
    }

    .face {
        position: relative;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        background: white;
        border: 1px solid rgba(0, 0, 0, 0.2);
        border-radius: inherit;
        overflow: hidden;
    }

    /* Negative cards: the whole face (card, text and suits) has its colours inverted */
    .face.inverted {
        filter: invert(1);
    }

    .corner {
        position: absolute;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: calc(var(--w) * 0.01);
        line-height: 1;
    }

    .corner.top-left {
        top: 3%;
        left: 4%;
    }

    .corner.bottom-right {
        bottom: 3%;
        right: 4%;
        transform: rotate(180deg);
    }

    .corner-rank {
        font-family: 'Georgia', serif;
        font-weight: bold;
        font-size: calc(var(--w) * 0.13 * var(--label-scale));
    }

    .corner-suit {
        display: block;
        width: calc(var(--w) * 0.1);
        height: calc(var(--w) * 0.1);
    }

    .face-letter {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: 'Georgia', serif;
        font-weight: bold;
        font-size: calc(var(--w) * 0.45);
    }

    .pips {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
    }

    .pip-row {
        display: flex;
        justify-content: center;
        align-items: center;
    }

    .pip-cell {
        display: flex;
        justify-content: center;
        align-items: center;
        height: 100%;
    }

    .pip-cell img {
        display: block;
    }
</style>