<script lang="ts">
    import { getCharFromId } from '../helpers/char-utils';
    import { hideDescription, showDescription } from '../helpers/map-utils';
    import { characterList, currentCharIdTurn, fireEffectDurationUpdate, globalStatusEffects, turnNum } from '../store/store';
    import type { StatusEffect } from '../types/types'

    $: displayCharRef = $turnNum > 0 ? $characterList && getCharFromId($currentCharIdTurn) : $characterList && getCharFromId($currentCharIdTurn)
    $: charEffects = (displayCharRef?.statusEffects ?? []).slice().reverse()
    $: globalEffects = $globalStatusEffects.slice().reverse()

    const categoryColours: Record<string, string> = {
        positive: '#4caf7d',
        negative: '#c0392b',
        global: '#8e44ad',
        other: '#7f8c8d'
    }

    function getColour(effect: StatusEffect, isGlobal: boolean = false): string {
        return effect.type.colourOverride ?? (isGlobal ? categoryColours.global : categoryColours[effect.type.category])
    }
</script>

<div class="effects-tray">
    {#each charEffects.filter(e => !e.type.hidden) as effect}
        <div
            class="effect-tile"
            style="background-color: {getColour(effect)};"
            title={effect.type.info.name}
            role="button"
            tabindex="0"
            on:keydown={() => {}}
            on:mouseenter={() => {showDescription({
                name: effect.type.info.name + 
                    (effect.turnsLeft > 0 ? (" (?TURN[" + effect.turnsLeft + " Turn" + (effect.turnsLeft == 1 ? "" : "s") + "])") : 
                    (effect.type.persistThroughDeath ? " (?DEEPRED[Permanent])" : " (?DMG[Until next Death])")),
                description: effect.type.info.description,
                quip: effect.type.info.quip,
            }, effect.type.regs)}}
            on:mouseleave={() => {hideDescription()}}
        >
            <img src="/src/assets/effects/{effect.type.imgOverride ?? effect.type.ref}.png" alt={effect.type.info.name} />
            {#if effect.turnsLeft > 0}
                <div class="turns-badge" style="background: {effect.turnsLeft === 1 ? '#ff4444' : '#c03737;'};">
                    {$fireEffectDurationUpdate ? effect.turnsLeft : effect.turnsLeft}
                </div>
            {/if}
        </div>
    {/each}

    {#each globalEffects.filter(e => !e.type.hidden) as effect}
        <div
            class="effect-tile"
            style="background-color: {getColour(effect, true)}; border-color: {effect.type.ref.startsWith("havoc") ? "#dc1596" : "#f5d790"};"
            title={effect.type.info.name}
            role="button"
            tabindex="0"
            on:keydown={() => {}}
            on:mouseenter={() => {showDescription({
                name: effect.type.info.name + 
                    (effect.type.ref.startsWith("havoc") ? " (?HAVOC[Havoc Modifier])" : 
                    (effect.turnsLeft > 0 ? (" (?GTURN[" + effect.turnsLeft + " Global Turn" + (effect.turnsLeft == 1 ? "" : "s") + "])") : " (?DEEPRED[Permanent])")), 
                description: effect.type.info.description,
                quip: effect.type.info.quip,
            }, effect.type.regs)}}
            on:mouseleave={() => {hideDescription()}}
        >
            <img src="/src/assets/effects/{effect.type.imgOverride ?? effect.type.ref}.png" alt={effect.type.info.name} />
            {#if effect.turnsLeft > 0}
                <div class="turns-badge" style="background: {effect.turnsLeft === 1 ? '#ff4444' : '#b5923f;'};">{effect.turnsLeft}</div>
            {/if}
        </div>
    {/each}
</div>

<style>
    .effects-tray {
        position: fixed;
        top: 0;
        right: 0;
        width: 60vw;

        display: flex;
        flex-direction: row;
        flex-wrap: wrap;
        justify-content: flex-end; /* tiles anchor to the right */

        padding: 20px;
        gap: 15px;

        pointer-events: none;
        z-index: 100;
    }

    .effect-tile {
        width: 54px;
        height: 54px;
        border-radius: 4px;
        flex-shrink: 0;
        pointer-events: all;

        display: flex;
        align-items: center;
        justify-content: center;

        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.4);
        border: 4px solid black;
        position: relative;
    }

    .effect-tile:hover {
        filter: brightness(1.3);
    }

    .effect-tile img {
        width: 38px;
        height: 38px;
        object-fit: contain;
        filter: drop-shadow(0 1px 2px rgba(0,0,0,0.5));
    }

    .turns-badge {
        position: absolute;
        top: -11px;
        left: -11px;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 2px solid black;
        color: white;
        font-size: 0.9rem;
        font-weight: bold;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
    }
</style>