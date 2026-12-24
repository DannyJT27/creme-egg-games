// Functions which handle the modification of certain values based on present effects and other factors

import { DICE_MODIFIERS } from "../../constants/dice"
import { IMMORTAL_MOVEMENT_CAP, MAX_DICE_EQUIPPED } from "../../constants/game-config"
import { tileUnitsToDist } from "../../constants/map-tile-layouts"
import { itemPool_ror2Lunar } from "../../constants/weighted-pools"
import { movementsRemaining } from "../../store/store"
import { MapDimension, type Dice, type GameCharacter, type ShopConfig } from "../../types/types"
import { runAction_alert, runAction_cleanseEffect } from "../actions"
import { getCharAllEffects, getCharFromRef, isCharInDimension, isCharsCurrentTurn } from "../char-utils"
import { getTileGlobalXPos, tileEuclideanDistance } from "../map-utils"
import { coinFlipBoolean, hitChance, nrangeRngValue } from "../rng"
import { playSoundEffect } from "../sfx-audio"
import { accessFullCharList, accessMovementsRemainingReg } from "./action-register-access"
import { waitSeconds } from "./action-utils"

export function computeEffectiveValue_card(init: string, ch: GameCharacter) : string {
    let final = init

    // Check for Eulogy Zero across all characters
    const allCharsItemList = accessFullCharList().flatMap(char => char.items)
    allCharsItemList.forEach(item => {
        if(item.type.ref === "eulogy_zero") {
            let chance = item.type.regs.numRegs?.chance ?? 0

            // Check if this is the holder of the Eulogy Zero
            const itemList = ch.items
            itemList.forEach(item => {
                if(item.type.ref === "eulogy_zero") {
                    chance *= 1 + (item.type.regs.numRegs?.bonus ?? 0)
                }
            })

            if(final == "blessing" && hitChance(computeEffectiveValue_chance(chance, ch))) final = "curse"
        }
    })

    return final
}

export function computeEffectiveValue_chance(init: number, ch: GameCharacter) : number {
    let final = init

    // Check dice - multiplication
    const diceList = ch.dice
    diceList.forEach(dice => {
        if(dice.type.ref === "oops") {
            final *= 2
        }
    })
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "t_luck_modifier") {
            final *= effect.type.regs.numRegs?.mult ?? 1
        }
    })

    // Check effects - overrides
    effectList.forEach(effect => {
        if(effect.type.ref === "havoc_murphys_law") {
            final = 10
        }
    })

    return final
}

export function computeEffectiveValue_damage(init: number, ch: GameCharacter, culprit: GameCharacter) : number {
    let final = init
    // Note that ch is the one taking the damage

    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "t_damage_increase_flat") {
            final += effect.type.regs.numRegs?.damageIncrease ?? 0
        }

        if(effect.type.ref === "t_damage_reduction_flat") {
            final -= effect.type.regs.numRegs?.damageReduction ?? 0
        }
    })

    // Check damage dealer's effects - flat addition/subtraction
    const culpritEffectList = getCharAllEffects(culprit)
    culpritEffectList.forEach(effect => {
        if(effect.type.ref === "t_damage_inflicted_increase_flat") {
            if(isCharsCurrentTurn(culprit) && culprit != ch) final += effect.type.regs.numRegs?.damageIncrease ?? 0
        }
    })

    // Check effects - multiplication
    effectList.forEach(effect => {
        if(effect.type.ref === "dimension_effects_hell") {
            final *= 0.01
        }

        if(effect.type.ref === "t_damage_increase_modifier") {
            final *= 1 + (effect.type.regs.numRegs?.percentDamageIncrease ?? 0)
        }

        if(effect.type.ref === "t_damage_reduction_modifier") {
            final *= 1 - (effect.type.regs.numRegs?.percentDamageReduction ?? 0)
        }
    })

    // Check damage dealer's effects -  multiplication
    culpritEffectList.forEach(effect => {
        if(effect.type.ref === "t_damage_inflicted_increase_modifier") {
            if(isCharsCurrentTurn(culprit) && culprit != ch) final *= 1 + (effect.type.regs.numRegs?.percentDamageIncrease ?? 0)
        }
    })

    // Check items - multiplication
    const itemList = ch.items
    itemList.forEach(item => {
        if(item.type.ref === "mercurial_rachis") {
            final *= 1 + (item.type.regs.numRegs?.bonus ?? 0) // This is the bonus damage for corruption balancing :)
        }

        if(item.type.ref === "spinel_tonic") {
            final *= 1 - (item.type.regs.numRegs?.damageReduction ?? 0)
        }

        if(item.type.ref === "shaped_glass" && !isCharsCurrentTurn(ch)) { // Holder taking extra damage during other turns
            final *= 1 + (item.type.regs.numRegs?.bonus ?? 0)
        }
    })

    // Check for Mercurial Rachis and Shaped Glass across all characters
    const allCharsItemList = accessFullCharList().flatMap(char => char.items)
    allCharsItemList.forEach(item => {
        if(item.type.ref === "mercurial_rachis") {
            final *= 1 + (item.type.regs.numRegs?.damageIncrease ?? 0)
        }

        if(item.type.ref === "shaped_glass" && item.owner && item.owner !== ch && isCharsCurrentTurn(item.owner)) {
            final *= 1 + (item.type.regs.numRegs?.otherBonus ?? 0)
        }
    })

    // Damage hardMins at 1, with the exception of damage being blocked which is handled elsewhere
    return final > 1 ? Math.ceil(final) : 1
}

// Determines whether incoming damage should be entirely blocked
export function computeEffectiveBoolean_damageBlock(ch: GameCharacter) : boolean {
    let final = false

    // Check effects - chances and guarantees
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "immortality") {
            final = true
        }

        if(effect.type.ref === "t_chance_to_block_damage") {
            if(hitChance(computeEffectiveValue_chance(effect.type.regs.numRegs?.chance ?? 0, ch))) final = true
        }
    })

    // Check effects - special one-off block that only gets consumed if needed
    effectList.forEach(effect => {
        if(effect.type.ref === "t_block_next_damage") {
            if(!final) runAction_cleanseEffect(ch, effect.type.ref, true) // Cleanse a charge of the block
            final = true
        }
    })

    return final
}

export function computeEffectiveValue_diceEquippedLimit(init: number, ch: GameCharacter) : number {
    let final = init

    // Check dice - flat addition/subtraction
    const diceList = ch.dice
    diceList.forEach(dice => {
        if(dice.modifiers.includes("negative")) {
            final += 1
        }
    })
    
    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "voucher_antimatter") {
            final += effect.type.regs.numRegs?.increase ?? 1
        }
    })

    return final
}

export function computeEffectiveValue_diceLuck(dice: Dice, ch: GameCharacter) : number {
    let final = dice.type.luck
    
    // Check dice modifiers - flat addition/subtraction
    const modifierList = dice.modifiers.map(mRef => DICE_MODIFIERS[mRef])
    modifierList.forEach(m => {
        final += m.extraLuck // 0 for non-effecting modifiers
    })

    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "t_luck_increase") {
            final += effect.type.regs.numRegs?.luck ?? 0
        }
    })

    // Check items - flat addition/subtraction
    const itemList = ch.items
    itemList.forEach(item => {
        if(item.type.ref === "purity") {
            final -= item.type.regs.numRegs?.luckDecrease ?? 0
        }
    })

    // Check dice modifiers - limitless force set to 0
    modifierList.forEach(m => {
        if(m.ref === "limitless") {
            final = 0
        }
    })

    return final
}

export function computeEffectiveValue_diceValueModifier(dice: Dice, ch: GameCharacter) : number {
    let final = 1
    
    // Check dice modifiers - multiplication
    const modifierList = dice.modifiers.map(mRef => DICE_MODIFIERS[mRef])
    modifierList.forEach(m => {
        final *= m.valueModifier // 1 for non-effecting modifiers
    })

    return final
}

export function computeEffectiveValue_heal(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "t_healing_decrease_modifier") {
            final *= 1 - (effect.type.regs.numRegs?.percentDecrease ?? 0)
        }

        if(effect.type.ref === "t_healing_increase_modifier") {
            final *= 1 + (effect.type.regs.numRegs?.percentIncrease ?? 0)
        }

        if(effect.type.ref === "antiheal") {
            final = 0
        }
    })

    // Check items - multiplication
    const itemList = ch.items
    itemList.forEach(item => {
        if(item.type.ref === "neutronium_weight") {
            final *= 0.5
        }
    })

    return Math.round(final)
}

export function computeEffectiveValue_income(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "t_income_increase_modifier") {
            final *= 1 + (effect.type.regs.numRegs?.percentIncrease ?? 0)
        }

        if(effect.type.ref === "voucher_money_tree") {
            final *= 1 + (effect.type.regs.numRegs?.increase ?? 0)
        }
    })

    return Math.round(final * 100) / 100
}

export function computeEffectiveValue_itemHeldLimit(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "voucher_palette") {
            final += effect.type.regs.numRegs?.increase ?? 1
        }
    })

    return final
}

export function computeEffectiveValue_maxHealth(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "t_max_health_decrease") {
            final -= effect.type.regs.numRegs?.decrease ?? 1
        }

        if(effect.type.ref === "t_max_health_increase") {
            final += effect.type.regs.numRegs?.increase ?? 1
        }
    })

    // Check items - flat addition/subtraction
    const itemList = ch.items
    itemList.forEach(item => {
        if(item.type.ref === "stone_flux") {
            final += item.type.regs.numRegs?.health ?? 0
        }
    })

    // Check effects - multiplication
    effectList.forEach(effect => {
        if(effect.type.ref === "aegis") {
            final *= 2
        }
    })

    return Math.max(1, Math.round(final))
}

export function computeEffectiveValue_modifierOdds(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "voucher_hone") {
            final *= 0.5
        }
    })

    return Math.round(final)
}

export function computeEffectiveValue_money(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "havoc_hidden_fees") {
            if(init < 0) final *= 1 + (0.01 * nrangeRngValue(ch, 10, 20, 5))
        }

        if(effect.type.ref === "reborn") {
            if(init > 0) final *= 1.5
        }
    })

    return Math.round(final * 100) / 100
}

export function computeEffectiveValue_movement(init: number, ch: GameCharacter) : number {
    let final = init

    // Check dice - flat addition/subtraction
    const diceList = ch.dice
    diceList.forEach(dice => {
        if(dice.modifiers.includes("foil")) {
            final += 1
        }
    })

    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "t_movement_increase_flat") {
            final += effect.type.regs.numRegs?.increase ?? 0
        }

        if(effect.type.ref === "t_movement_reduction_flat") {
            final -= effect.type.regs.numRegs?.decrease ?? 0
        }
    })

    // Check items - flat addition/subtraction
    const itemList = ch.items
    itemList.forEach(item => {
        if(item.type.ref === "prayer_beads") {
            final -= 1 // Flat -1, not corruptable
        }
    })

    // Check effects - multiplication
    effectList.forEach(effect => {
        if(effect.type.ref === "b_something") {
            final *= 1 + (0.2 * getCharFromRef(effect.type.regs.strRegs?.target ?? "something").stats.directKills)
        }

        if(effect.type.ref === "dimension_effects_hell") {
            final *= 1.33
        }

        if(effect.type.ref === "evolution") {
            final *= 1 + (effect.type.regs.numRegs?.increase ?? 0)
        }

        if(effect.type.ref === "reborn") {
            final *= 1.5
        }

        if(effect.type.ref === "t_movement_increase_modifier") {
            final *= 1 + (effect.type.regs.numRegs?.percentIncrease ?? 0)
        }

        if(effect.type.ref === "t_movement_reduction_modifier") {
            final *= 1 - (effect.type.regs.numRegs?.percentDecrease ?? 0)
        }
    })

    // Check items - multiplication
    itemList.forEach(item => {
        if(item.type.ref === "heart_fragment") {
            final *= 0.9
        }

        if(item.type.ref === "pebble_anti") {
            final *= 1 + (item.type.regs.numRegs?.movementIncrease ?? 0)
        }

        if(item.type.ref === "purity") {
            final *= 1 + (item.type.regs.numRegs?.movementIncrease ?? 0)
        }

        if(item.type.ref === "neutronium_weight") {
            final *= 0.5
        }

        if(item.type.ref === "sand") {
            final *= 1 - (item.type.regs.numRegs?.movementDecrease ?? 0)
        }

        if(item.type.ref === "stone_flux") {
            final *= 1 - (item.type.regs.numRegs?.movementDecrease ?? 0)
        }
    })

    // Check for Effigy Of Grief across all characters
    const allCharsItemList = accessFullCharList().flatMap(char => char.items)
    allCharsItemList.forEach(item => {
        if(item.type.ref === "effigy_of_grief") {
            if(item.owner && tileEuclideanDistance(item.owner?.onTile, ch.onTile) <= (tileUnitsToDist(item.type.regs.numRegs?.radius ?? 0) + 10)) {
                final *= 1 - (item.type.regs.numRegs?.movementDecrease ?? 0)
            }
        }
    })

    // Check job - multiplication
    if(ch.job.ref === "discord_mod") {
        final *= 0.9
    }

    return Math.round(final * 10) / 10 // This is pre-movement mult, so okay to be decimal
}

// For each 1 or -1
export function computeEffectiveValue_movementIndividual(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "wobbly") {
            if(hitChance(computeEffectiveValue_chance(effect.type.regs.numRegs?.chance ?? 0, ch))) final *= -1
        }
    })

    return final
}

// This should only have addition/subtraction, since it multiplies movement itself.
export function computeEffectiveValue_movementMultiplier(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "compulsion") {
            final += effect.type.regs.numRegs?.movementIncrease ?? 0
        }

        if(effect.type.ref === "dice_cutout") {
            final += (effect.type.regs.numRegs?.increase ?? 0) * (computeEffectiveValue_diceEquippedLimit(MAX_DICE_EQUIPPED, ch) - ch.dice.length)
        }

        if(effect.type.ref === "growth_nectar") {
            final += (effect.type.regs.numRegs?.increase ?? 0) * effectList.filter(e => e.type.category === "positive" && !e.type.hidden).length
        }

        if(effect.type.ref === "voucher_observatory") {
            final += (effect.type.regs.numRegs?.increase ?? 0) * ch.items.filter(i => i.type.ref === "dice_random").length
        }

        if(effect.type.ref === "t_movement_multiplier_increase_flat") {
            final += effect.type.regs.numRegs?.increase ?? 0
        }
    })

    // Check items - flat addition/subtraction
    const itemList = ch.items
    itemList.forEach(item => {
        if(item.type.ref === "spinel_tonic") {
            final += item.type.regs.numRegs?.movementIncrease ?? 0
        }
    })

    return Math.round(100 * final) / 100 // Just in case of the accursed 0.1 + 0.2 gimmick
}

// This one works slightly differently, running each change individually with alerts to show the players whats happening
// It's used for special movement effects AFTER multiplier is applied
// It doesn't use 'final' or 'init', instead updating the register directly.
// Honestly its only here because it's a similar logical process to the others
export async function computeEffectiveValue_movementPostMultAlerts(ch: GameCharacter) {
    const effectList = getCharAllEffects(ch)
    const ALERT_DELAY = 0.3

    // Check effects - directionally challenged
    for (const effect of effectList) {
        if (effect.type.ref === "directionally_challenged") {
            if (effect.type.regs.numRegs?.divisor && (Math.round(accessMovementsRemainingReg()) % effect.type.regs.numRegs?.divisor == 0)) {
                movementsRemaining.update(m => m * -1)
                playSoundEffect("fail", 0.3, 0.8)
                await runAction_alert("Uhhh... which way?", {cols: [effect.type.colourOverride ?? "#62a3a3"], dir: 0}, true)
                await waitSeconds(ALERT_DELAY)
            }
        }
    }

    // Check effects - dimensional lower limits
    if (effectList.some(e => e.type.ref === "dimension_effects_end")) {
        if (accessMovementsRemainingReg() < 1) {
            movementsRemaining.update(m => 1)
        } else {
            movementsRemaining.update(m => Math.round(Math.cbrt(m) ** 2)) // ^2/3
        }
        playSoundEffect("blessing", 0.2, 0.6)
        playSoundEffect("mult", 0.3, 0.7)
        await runAction_alert("Persevere.", {cols: ['#c089be', '#b586b3', '#a579ac', '#99759e', '#7f6c82', '#7b667f', '#464246'], dir: 180}, true)
        await waitSeconds(ALERT_DELAY)
    }

    if (effectList.some(e => e.type.ref === "dimension_effects_super_hell")) {
        if (accessMovementsRemainingReg() < 1) {
            movementsRemaining.update(m => 1)
            playSoundEffect("damage_taken", 0.2, 0.5)
            await runAction_alert("wrong way.", {cols: ["#6e4b4b", "#4a1414", "#432121"], dir: 66}, true)
            await waitSeconds(ALERT_DELAY)
        }
    }

    // Check effects - upper limits (prioritised over lower limits)
    for (const effect of effectList) {
        if (effect.type.ref === "t_movement_cap") {
            if (effect.type.regs.numRegs?.cap && (accessMovementsRemainingReg() > effect.type.regs.numRegs?.cap)) {
                movementsRemaining.update(m => effect.type.regs.numRegs?.cap ?? m)
                playSoundEffect("whoosh", 0.3, 1.3)
                await runAction_alert("Capped!", {cols: ['#a8c8e8', '#488fd6'], dir: 55}, true)
                await waitSeconds(ALERT_DELAY)
            }
        }
    }

    if (effectList.some(e => e.type.ref === "dimension_effects_super_hell")) {
        if (accessMovementsRemainingReg() > 6) {
            movementsRemaining.update(m => 6)
            playSoundEffect("damage_taken", 0.2, 0.5)
            await runAction_alert("not so fast.", {cols: ["#6e4b4b", "#4a1414", "#432121"], dir: 66}, true)
            await waitSeconds(ALERT_DELAY)
        }
    }

    if (effectList.some(e => e.type.ref === "immortality" || e.type.ref === "t_chance_to_block_damage")) {
        if (accessMovementsRemainingReg() > IMMORTAL_MOVEMENT_CAP) {
            movementsRemaining.update(m => IMMORTAL_MOVEMENT_CAP)
            playSoundEffect("whoosh", 0.3, 1.3)
            await runAction_alert("Capped!", {cols: ['#e0fd37', '#c5ff3d', '#30ff1d'], dir: 50}, true)
            await waitSeconds(ALERT_DELAY)
        }
    }

    // Check special effects - bot targets
    if (effectList.some(e => e.type.ref === "b_john_wick")) {
        const target = effectList.filter(e => e.type.ref === "b_john_wick")[0].type.regs.strRegs?.target ?? "john_wick"
        if (
            (getTileGlobalXPos(ch.onTile) > getTileGlobalXPos(getCharFromRef(target).onTile) && accessMovementsRemainingReg() > 0) ||
            (getTileGlobalXPos(ch.onTile) < getTileGlobalXPos(getCharFromRef(target).onTile) && accessMovementsRemainingReg() < 0)
        ) {
            movementsRemaining.update(m => m * -1)
            playSoundEffect("whoosh", 0.2, 1.8)
            await runAction_alert("This way.", {cols: ['#342a2a'], dir: 0}, true)
            await waitSeconds(ALERT_DELAY)
        }
    }

    if (effectList.some(e => e.type.ref === "b_something")) {
        const target = effectList.filter(e => e.type.ref === "b_something")[0].type.regs.strRegs?.target ?? "something"
        if(isCharInDimension(getCharFromRef(target), MapDimension.super_hell)) {
            movementsRemaining.update(m => m * (coinFlipBoolean() ? -1 : 1))
        } else if (
            (getTileGlobalXPos(ch.onTile) > getTileGlobalXPos(getCharFromRef(target).onTile) && accessMovementsRemainingReg() > 0) ||
            (getTileGlobalXPos(ch.onTile) < getTileGlobalXPos(getCharFromRef(target).onTile) && accessMovementsRemainingReg() < 0)
        ) {
            movementsRemaining.update(m => m * -1)
        }
        playSoundEffect("bone_crack", 0.8, 0.3)
        await runAction_alert("👁", {cols: ['#ffb9b9', '#ffffff', '#ffb9b9'], dir: 0}, true)
        await waitSeconds(ALERT_DELAY)
    }

    if (effectList.some(e => e.type.ref === "modulus")) {
        if (accessMovementsRemainingReg() < 0) {
            movementsRemaining.update(m => m * -1)
            playSoundEffect("movementfx", 0.3, 0.8)
            await runAction_alert("Tatakae.", {cols: ['#e42626', '#d27f21', '#ece25b'], dir: -30}, true)
            await waitSeconds(ALERT_DELAY)
        }
    }

    if (
        effectList.some(e => e.type.ref === "t_immobile") && 
        !effectList.some(e => e.type.ref === "dimension_effects_super_hell") &&
        !effectList.some(e => e.type.ref === "dimension_effects_end")
    ) {
        console.log("hello world")
        if (accessMovementsRemainingReg() !== 0) {
            movementsRemaining.update(m => 0)
            playSoundEffect("spark", 0.2, 1.8)
            await runAction_alert("...but you can't move.", {cols: ['#73f3d3', '#9bd5ff', '#afffeb', '#afffff'], dir: 50}, true)
            await waitSeconds(ALERT_DELAY)
        }
    }
}

// Number range OUTPUT modifier, meaning it effects the number after the roll has already been done
export function computeEffectiveValue_numRangeOutput(init: number, ch: GameCharacter) : number {
    let final = init

    // Check effects - overrides
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "havoc_let_it_ride") {
            final = (final >= 0) ? 7 : -7
        }
    })
    
    // Check effects - multiplication
    effectList.forEach(effect => {
        // In the super rare case that havoc_let_it_ride and havoc_off_the_scales are both active, this needs
        // to be done after to ensure havoc_off_the_scales isn't just ignored
        if(effect.type.ref === "havoc_off_the_scales") { 
            final *= 1 + (0.05 * ch.varianceFactor)
        }
    })

    return Math.round(final)
}

export function computeEffectiveValue_respawnHealth(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "genetic_fragility") {
            final *= effect.type.regs.numRegs?.healthModifier ?? 1
        }
    })

    return final
}

export function computeEffectiveValue_shopBonusItems(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "voucher_overstock") {
            final += effect.type.regs.numRegs?.increase ?? 0
        }
    })

    return final
}

export function computeEffectiveValue_shopPrices(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "voucher_liquidation") {
            final *= 1 - (effect.type.regs.numRegs?.percentDecrease ?? 0)
        }
    })

    return Math.round(final * 100) / 100
}

export function computeEffectiveValue_shopRerolls(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "voucher_reroll") {
            final += effect.type.regs.numRegs?.increase ?? 0
        }
    })

    return final
}

// Changes to base settings for the turn shop
export function computeEffectiveValue_shopTurnStartConfig(init: ShopConfig, ch: GameCharacter) : ShopConfig {
    let final = init
    
    // Check effects - setting adjustments
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "shop_d6_tag") {
            final.diceFrequency = final.diceFrequency * 3
        }

        if(effect.type.ref === "t_turn_shop_less_items") {
            final.totalItems -= effect.type.regs.numRegs?.decrease ?? 0
            if(final.totalItems < 1) final.totalItems = 1
        }

        if(effect.type.ref === "t_turn_shop_streamline_factor_increase") {
            final.streamlineFactor += effect.type.regs.numRegs?.increase ?? 0
        }
    })

    // Check job - setting adjustments
    if(ch.job.ref === "dropshipper") {
        final.sellMult *= 2.2
    }

    // Check effects - setting overrides
    effectList.forEach(effect => {
        if(effect.type.ref === "chaos_the_clown") {
            final.rerollCost = 0
        }

        if(effect.type.ref === "pirate_token") {
            final.priceMult = 0
        }

        if(effect.type.ref === "shop_override_corrupt") {
            final.corruptFrequency = 1
        }

        if(effect.type.ref === "shop_override_newt") {
            final.whitelistItems = itemPool_ror2Lunar.map(wi => wi.item)
        }
    })

    return final
}
