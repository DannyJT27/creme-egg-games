<script lang="ts">
    import { charMaxHP, currentCharIsBlind, fullCharListByPlacement, getCurrentTurnCharObj, isCharAlive, isCharInDimension} from "../helpers/char-utils";
    import { formatMessage } from "../helpers/msg-html-formatter";
    import { MAP_SECTIONS } from "../constants/map";
    import { getTileGlobalXPos, getWidthOfMapSection,} from "../helpers/map-utils";
    import { characterInItemPhase, characterList, showingInventory, currentlyExecutingActions, dimensionalMapSectionList} from "../store/store";
    import { MapDimension, type ColourGradient, type GameCharacter, type MapSectionLayout} from "../types/types";
    import CharacterSprite from "./CharacterSprite.svelte";
    import { playSoundEffect } from "../helpers/sfx-audio";
    import { randomNumberRange } from "../helpers/rng";
    import { runAction_scrollToCharacter } from "../helpers/actions";
    import DeckDisplay from "./minigame-components/DeckDisplay.svelte";

    const PORTRAIT_SIZE = 180;

    // Ordered top-to-bottom visually (End at the top, followed by Overworld, Hell, Super Hell)
    const DIMENSION_DISPLAY_ORDER: MapDimension[] = [
        MapDimension.end,
        MapDimension.overworld,
        MapDimension.hell,
        MapDimension.super_hell
    ];

    let open = false;
    let selectedCharId: GameCharacter["charId"] | undefined = undefined;

    $: disabled = $showingInventory || $currentlyExecutingActions || currentCharIsBlind();

    // Currently viewed character in the popup
    $: selectedChar =
        $characterList.find((c) => c.charId === selectedCharId) ??
        getCurrentTurnCharObj() ??
        $characterList[0];

    // Current map section metadata for the selected character
    $: sectionKey = selectedChar?.onTile?.mapSection;
    $: currentSection = sectionKey ? MAP_SECTIONS[sectionKey] : undefined;

    // Placement ranking
    function formatOrdinal(rank: number): string {
        const mod100 = rank % 100;
        if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
        switch (rank % 10) {
            case 1: return `${rank}st`;
            case 2: return `${rank}nd`;
            case 3: return `${rank}rd`;
            default: return `${rank}th`;
        }
    }

    $: rankedChars = $characterList ? fullCharListByPlacement() : [];
    $: placementIndex = selectedChar
        ? rankedChars.findIndex((c) => c.charId === selectedChar.charId)
        : -1;
    $: placementLabel = placementIndex >= 0 ? `${formatOrdinal(placementIndex + 1)} Place` : "—";

    // -- Top-Section Dimensional Map Data --
    function gradientCss(grad?: ColourGradient, fallback = "#5b718a"): string {
        if (!grad || grad.cols.length === 0) return fallback;
        if (grad.cols.length === 1) return grad.cols[0];
        return `linear-gradient(${grad.dir}deg, ${grad.cols.join(", ")})`;
    }

    function sectionTextGradientStyle(grad?: ColourGradient): string {
        if (!grad || grad.cols.length === 0) return "color: #cfd8e3;";
        if (grad.cols.length === 1) return `color: ${grad.cols[0]};`;
        return `background: linear-gradient(${grad.dir}deg, ${grad.cols.join(", ")}); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;`;
    }

    $: overworldSections = $dimensionalMapSectionList[MapDimension.overworld] ?? [];
    $: overworldTotalWidth = Math.max(
        1,
        overworldSections.reduce((sum, sec) => sum + getWidthOfMapSection(sec), 0)
    );

    $: visibleDimensionTracks = DIMENSION_DISPLAY_ORDER.map((dim) => {
        const sections: MapSectionLayout[] = $dimensionalMapSectionList[dim] ?? [];
        const charsInDim = $characterList.filter((c) => isCharInDimension(c, dim));
        const sectionWidths = sections.map((sec) => ({
            section: sec,
            width: getWidthOfMapSection(sec)
        }));
        const totalWidth = sectionWidths.reduce((sum, entry) => sum + entry.width, 0);

        return {
            dim,
            chars: charsInDim,
            sections: sectionWidths,
            totalWidth,
            widthPct: (totalWidth / overworldTotalWidth) * 100
        };
    }).filter((track) => track.dim === MapDimension.overworld || track.chars.length > 0);

    $: mapSpriteSize = visibleDimensionTracks.length >= 4 ? 38 : 46;

    function getCharXPercent(char: GameCharacter, dimTotalWidth: number): number {
        if (dimTotalWidth <= 0 || !char.onTile) return 0;
        const raw = (getTileGlobalXPos(char.onTile) / dimTotalWidth) * 100;
        return Math.min(100, Math.max(0, raw));
    }

    function selectCharacter(char: GameCharacter) {
        if (char.charId === selectedChar?.charId) return;
        playSoundEffect("select", 0.5, randomNumberRange(0.9, 1.1))
        selectedCharId = char.charId;
    }

    function clickStatsButton() {
        if (disabled) return;
        const currentTurnChar = getCurrentTurnCharObj();
        selectedCharId = currentTurnChar?.charId ?? $characterList[0]?.charId;
        open = true;
    }

    function closeStats() {
        open = false;
    }
    
    $: currentTurnChar = open ? getCurrentTurnCharObj() : undefined;
    $: sameDimensionAsTurnChar =
        !!selectedChar &&
        !!currentTurnChar &&
        DIMENSION_DISPLAY_ORDER.some(
            (dim) => isCharInDimension(selectedChar, dim) && isCharInDimension(currentTurnChar, dim)
        );

    function jumpToCharacter() {
        if (!selectedChar || !sameDimensionAsTurnChar) return;
        const target = selectedChar;
        closeStats();
        runAction_scrollToCharacter(target);
    }

    // Moves the overlay to <body> so parent transforms/z-indexes cannot trap it
    function portal(node: HTMLElement) {
        document.body.appendChild(node);
        return {
            destroy() {
                node.remove();
            }
        };
    }

    function onKeydown(e: KeyboardEvent) {
        if (open && e.key === "Escape") closeStats();
    }
</script>

<svelte:window on:keydown={onKeydown} />

{#if $characterInItemPhase}
    <div class="button-wrapper">
        <button class="stats-button" on:click={clickStatsButton} {disabled}>
            Progress
        </button>
    </div>
{/if}

{#if open && selectedChar}
    <div class="overlay" use:portal role="dialog" aria-modal="true" aria-label="Character Progress">
        <div class="window">
            <!-- Top 40%: Proportional Dimensional Map Tracks & Clickable Character Markers -->
            <div class="top-section">
                <div class="tracks-container">
                    {#each visibleDimensionTracks as track (track.dim)}
                        <div class="dimension-row">
                            <div
                                class="dimension-track"
                                style="width: {track.widthPct}%; --sprite-size: {mapSpriteSize}px;"
                            >
                                <!-- Character markers positioned directly above the track line -->
                                {#each track.chars as char (char.charId)}
                                    {@const isSelected = char.charId === selectedChar.charId}
                                    <button
                                        type="button"
                                        class="char-marker"
                                        class:selected={isSelected}
                                        disabled={isSelected}
                                        style="left: {getCharXPercent(char, track.totalWidth)}%;"
                                        title={char.display.displayName}
                                        on:click={() => selectCharacter(char)}
                                    >
                                        <svg
                                            width={mapSpriteSize}
                                            height={mapSpriteSize}
                                            viewBox={'0 0 ' + (mapSpriteSize * 1.1) + ' ' + (mapSpriteSize * 1.1)}
                                            pointer-events="none"
                                        >
                                            <CharacterSprite
                                                charInfo={char.display}
                                                id={'stats_map_' + char.charId}
                                                size={mapSpriteSize}
                                            />
                                        </svg>
                                    </button>
                                {/each}

                                <!-- Proportional section-coloured dimension line -->
                                <div class="dimension-line">
                                    {#each track.sections as entry, idx (entry.section.ref + '_' + idx)}
                                        <div
                                            class="dimension-segment"
                                            style="
                                                width: {track.totalWidth > 0 ? (entry.width / track.totalWidth) * 100 : 0}%;
                                                background: {gradientCss(entry.section.bgColour)};
                                            "
                                            title={entry.section.name}
                                        ></div>
                                    {/each}
                                </div>
                            </div>
                        </div>
                    {/each}
                </div>
            </div>

            <!-- Bottom 60%: Character identity on the left, 2-column stat list on the right -->
            <div class="main-section">
                <div class="left-panel">
                    <div class="sprite-wrap">
                        <svg
                            width={PORTRAIT_SIZE}
                            height={PORTRAIT_SIZE}
                            viewBox={'0 0 ' + (PORTRAIT_SIZE * 1.1) + ' ' + (PORTRAIT_SIZE * 1.1)}
                            pointer-events="none"
                        >
                            <CharacterSprite
                                charInfo={selectedChar.display}
                                id={'stats_portrait_' + selectedChar.charId}
                                size={PORTRAIT_SIZE}
                            />
                        </svg>
                    </div>

                    <div class="char-name">
                        {@html formatMessage(selectedChar.display.displayName)}
                    </div>

                    <div
                        class="char-section"
                        style={sectionTextGradientStyle(currentSection?.bgColour)}
                    >
                        {currentSection?.name ?? sectionKey ?? "Unknown"}
                    </div>

                    <div
                        class="char-placement"
                        class:first={placementIndex === 0}
                        class:second={placementIndex === 1}
                        class:third={placementIndex === 2}
                    >
                        {placementLabel}
                    </div>
                </div>

                <div class="right-panel">
                    <!-- Column 1 -->
                    <div class="stats-col">
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage(selectedChar.player ? "?HEAL[--- PLAYER ---]" : "?METAL[--- BOT ---]")}</span>
                            <span class="stat-value"></span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?HEALTH[Health]")}</span>
                            <span class="stat-value">{@html 
                                formatMessage(
                                    isCharAlive(selectedChar) 
                                    ? "?HEALTH[❤︎ " + selectedChar.currentHealth + "/" + charMaxHP(selectedChar) + "]"
                                    : "?LEGENDARY[Dead]"
                                )}
                            </span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?MONEY[Money]")}</span>
                            <span class="stat-value">{@html formatMessage("?GOLDEN[$" + selectedChar.money + "]")}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?CHAOS[Variance Factor]")}</span>
                            <span class="stat-value">{@html formatMessage("?NRANGE[" + selectedChar.varianceFactor + "]")}</span>
                        </div>
                        <div class="stat-row"><span class="stat-label">—</span><span class="stat-value">—</span></div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?JOB[Job]")}</span>
                            <span class="stat-value"><i>{@html formatMessage(selectedChar.job.info.name)}</i></span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?VOICE[Current Voice Rule]")}</span>
                            <span class="stat-value"><i>{@html formatMessage(selectedChar.currentVoiceRule?.name ?? "?DEEPRED[None]")}</i></span>
                        </div>
                        <div class="stat-row"><span class="stat-label">—</span><span class="stat-value">—</span></div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?RARE[Total Items]")}</span>
                            <span class="stat-value">{@html formatMessage("?RARE[" + selectedChar.items.length + "]")}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?MOVE[Dice Equipped]")}</span>
                            <span class="stat-value">{@html formatMessage("?MOVE[" + (selectedChar.dice.length - 1) + "]")}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?UNCOMMON[Total Status Effects]")}</span>
                            <span class="stat-value">{@html formatMessage("?UNCOMMON[" + (selectedChar.statusEffects.filter(e => !e.type.hidden).length) + "]")}</span>
                        </div>
                    </div>

                    <!-- Column 2 -->
                    <div class="stats-col">
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?DEVIL[Kills]")}</span>
                            <span class="stat-value">{@html formatMessage(
                                selectedChar.stats.directPlayerKills + " ?LEGENDARY[Players] - " + 
                                (selectedChar.stats.directKills - selectedChar.stats.directPlayerKills) + " ?METAL[Bots]")}
                            </span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?DEEPRED[Deaths]")}</span>
                            <span class="stat-value">{selectedChar.stats.deaths}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?DEEPRED[Deaths] from ?LEGENDARY[Players]")}</span>
                            <span class="stat-value">{selectedChar.stats.directDeaths}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?DMG[Damage Taken]")}</span>
                            <span class="stat-value">{selectedChar.stats.damageTaken}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?DMG[Damage Taken] from ?LEGENDARY[Players]")}</span>
                            <span class="stat-value">{selectedChar.stats.directDamageTaken}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?DMG[Damage Dealt] to ?LEGENDARY[Players]")}</span>
                            <span class="stat-value">{selectedChar.stats.directDamageDealt}</span>
                        </div>
                        <div class="stat-row"><span class="stat-label">—</span><span class="stat-value">—</span></div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?MONEY[$ Flow]")}</span>
                            <span class="stat-value">{@html formatMessage(
                                "?GOLDEN[+$" + Math.round(selectedChar.stats.moneyEarned) + "] - ?CSHRINE[-$" + 
                                Math.round(selectedChar.stats.moneyLost - selectedChar.stats.moneySpent) + "]")}
                            </span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?RARE[Items Used]")}</span>
                            <span class="stat-value">{selectedChar.stats.itemsUsed}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?MOVE[Tiles Travelled]")}</span>
                            <span class="stat-value">{selectedChar.stats.tilesTravelled}</span>
                        </div>
                        <div class="stat-row">
                            <span class="stat-label">{@html formatMessage("?BLESS[Dice Rolls]")}</span>
                            <span class="stat-value">{selectedChar.stats.diceRolls}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div class="footer">
                <DeckDisplay />
                <span class="footer-divider" aria-hidden="true"></span>
                <button
                    type="button"
                    class="jump-btn"
                    disabled={!sameDimensionAsTurnChar}
                    on:click={jumpToCharacter}
                >
                    Jump To Character
                </button>
                <button type="button" class="close-btn" on:click={closeStats}>Close</button>
            </div>
        </div>
    </div>
{/if}

<style>
    .button-wrapper {
        position: fixed;
        bottom: 380px;
        right: 40px;
        width: 150px;
        height: 60px;
        z-index: 50;
    }

    .stats-button {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(65deg, #3b4f66, #7f9ab5);
        border: 2px solid #3b4f66;
        border-radius: 10px;
        color: #000000;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        font-size: 1.7rem;
        font-weight: bold;
        font-style: italic;
        text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5);
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.25);
        cursor: pointer;
        padding: 0;
        transition: filter 0.15s ease, transform 0.1s ease;
    }

    .stats-button:disabled {
        filter: brightness(0.6);
        cursor: not-allowed;
        pointer-events: none;
    }

    .stats-button:hover {
        filter: brightness(1.15);
        transform: scale(1.05);
    }

    .stats-button:active {
        transform: scale(0.97);
    }

    /* Full-screen backdrop blocking pointer events behind the popup */
    .overlay {
        position: fixed;
        inset: 0;
        z-index: 50000;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.7);
    }

    .window {
        display: flex;
        flex-direction: column;
        width: min(96vw, 1180px);
        height: min(90vh, 800px);
        box-sizing: border-box;
        background: linear-gradient(160deg, #1e2936, #0d131a);
        border: 3px solid #4d6885;
        border-radius: 14px;
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.75);
        color: white;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        overflow: hidden;
    }

    /* Top 40%: Dimensional map progress overview */
    .top-section {
        flex: 0 0 40%;
        width: 100%;
        padding: 0.85rem 2.5rem 0.65rem;
        box-sizing: border-box;
        border-bottom: 2px solid rgba(127, 154, 181, 0.25);
        display: flex;
        flex-direction: column;
    }

    .tracks-container {
        flex: 1;
        width: 100%;
        display: flex;
        flex-direction: column;
        justify-content: space-evenly;
    }

    .dimension-row {
        width: 100%;
        display: flex;
        justify-content: center;
        /* Reserves vertical space above the line so sprites never clip into the row above */
        padding-top: calc(var(--sprite-size, 46px) + 4px);
    }

    .dimension-track {
        position: relative;
        min-width: 16px;
    }

    .dimension-line {
        display: flex;
        width: 100%;
        height: 12px;
        border-radius: 6px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.3);
        box-shadow:
            0 2px 6px rgba(0, 0, 0, 0.6),
            inset 0 1px 0 rgba(255, 255, 255, 0.2);
    }

    .dimension-segment {
        height: 100%;
        flex-shrink: 0;
    }

    .char-marker {
        position: absolute;
        bottom: calc(100% + 2px);
        transform: translateX(-50%);
        padding: 0;
        background: none;
        border: none;
        cursor: pointer;
        z-index: 10;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.75));
        transition: transform 0.14s ease, filter 0.14s ease;
    }

    .char-marker:hover:not(:disabled) {
        z-index: 25;
        transform: translateX(-50%) scale(1.18);
        filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.85));
    }

    .char-marker:active:not(:disabled) {
        transform: translateX(-50%) scale(1.05);
    }

    /* Currently selected character ignores pointer events so overlapping sprites behind it remain clickable */
    .char-marker.selected {
        z-index: 5;
        cursor: default;
        pointer-events: none;
        filter:
            drop-shadow(0 0 5px rgba(255, 230, 120, 0.95))
            drop-shadow(0 2px 4px rgba(0, 0, 0, 0.8));
    }

    /* Remaining 60% */
    .main-section {
        flex: 1;
        min-height: 0;
        display: flex;
        align-items: stretch;
        gap: 2rem;
        padding: 1.15rem 2rem 0.65rem;
        box-sizing: border-box;
    }

    .left-panel {
        flex: 0 0 260px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        padding: 0.9rem 1rem;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.25);
        border-radius: 12px;
        text-align: center;
    }

    .sprite-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
        padding-left: 1.2rem;
        filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.55));
    }

    .char-name {
        font-size: 2.3rem;
        font-weight: bold;
        line-height: 1.15;
        text-shadow: 1px 2px 4px rgba(0, 0, 0, 0.7);
    }

    .char-section {
        font-size: 1.25rem;
        font-weight: bold;
        filter: drop-shadow(1px 2px 3px rgba(0, 0, 0, 0.85));
    }

    .char-placement {
        margin-top: 0.2rem;
        padding: 0.2rem 0.85rem;
        font-size: 1.1rem;
        font-weight: bold;
        color: #d0dfef;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 999px;
        text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.75);
    }

    .char-placement.first {
        color: #ffe066;
        background: rgba(255, 215, 0, 0.14);
        border-color: rgba(255, 215, 0, 0.45);
    }

    .char-placement.second {
        color: #e2e8f0;
        background: rgba(203, 213, 225, 0.14);
        border-color: rgba(203, 213, 225, 0.45);
    }

    .char-placement.third {
        color: #f0b27a;
        background: rgba(205, 127, 50, 0.14);
        border-color: rgba(205, 127, 50, 0.45);
    }

    .right-panel {
        flex: 1;
        min-width: 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1.4rem;
    }

    .stats-col {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 0.85rem 1.1rem;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.25);
        border-radius: 12px;
    }

    .stat-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        font-size: 1.05rem;
        padding-bottom: 0.2rem;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    .stat-row:last-child {
        border-bottom: none;
        padding-bottom: 0;
    }

    .stat-label {
        color: #b7c9dc;
        text-align: left;
    }

    .stat-value {
        font-weight: bold;
        color: #ffffff;
        text-align: right;
    }

    .footer {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        padding: 0.6rem 1rem 1rem;
        flex-shrink: 0;
    }

    .footer-divider {
        width: 1px;
        height: 1.8rem;
        margin: 0 1rem;
        background: rgba(255, 255, 255, 0.2);
        flex-shrink: 0;
    }

    .jump-btn,
    .close-btn {
        padding: 0.5rem 1.4rem;
        font-size: 1.05rem;
        font-weight: bold;
        font-family: 'Comic Sans MS', 'Comic Sans', cursive;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
        border-radius: 8px;
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.35),
            inset 0 -2px 3px rgba(0, 0, 0, 0.4),
            0 2px 5px rgba(0, 0, 0, 0.45);
        cursor: pointer;
    }

    .jump-btn {
        color: #e8f1fa;
        background: linear-gradient(180deg, #567394 0%, #3b4f66 45%, #263547 55%, #324459 100%);
        border: 1px solid #16202b;
    }

    .jump-btn:hover:not(:disabled) {
        filter: brightness(1.2);
    }

    .jump-btn:active:not(:disabled) {
        filter: brightness(0.9);
    }

    .jump-btn:disabled {
        filter: brightness(0.55);
        opacity: 0.65;
        cursor: not-allowed;
        pointer-events: none;
    }

    .close-btn {
        color: #fde8e8;
        background: linear-gradient(180deg, #a83838 0%, #7a2020 45%, #521111 55%, #6e1b1b 100%);
        border: 1px solid #2b0808;
    }

    .close-btn:hover {
        filter: brightness(1.2);
    }

    .close-btn:active {
        filter: brightness(0.9);
    }
</style>