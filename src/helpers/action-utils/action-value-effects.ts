// Functions which handle the modification of certain values based on present effects and other factors

import { DICE_MODIFIERS } from "../../constants/dice"
import { IMMORTAL_MOVEMENT_CAP } from "../../constants/game-config"
import { tileUnitsToDist } from "../../constants/map-tile-layouts"
import { MapDimension, type Dice, type GameCharacter } from "../../types/types"
import { runAction_cleanseEffect } from "../actions"
import { getCharAllEffects, getCharFromRef, isCharInDimension, isCharsCurrentTurn } from "../char-utils"
import { getTileGlobalXPos, tileEuclideanDistance } from "../map-utils"
import { coinFlipBoolean, hitChance, nrangeRngValue } from "../rng"
import { accessFullCharList } from "./action-register-access"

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

    return Math.round(final)
}

export function computeEffectiveValue_modifierOdds(init: number, ch: GameCharacter) : number {
    let final = init
    
    // Check effects - multiplication
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "voucher_hone") {
            final *= 0.25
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

    // Check effects - flat addition/subtraction
    const effectList = getCharAllEffects(ch)
    effectList.forEach(effect => {
        if(effect.type.ref === "dimension_effects_end") {
            final += 7
        }

        if(effect.type.ref === "evolution") {
            final += effect.type.regs.numRegs?.increase ?? 0
        }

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

        if(effect.type.ref === "growth_nectar") {
            //console.log("adding growth nectar effect with count: " + effectList.filter(e => e.type.category === "positive" && !e.type.hidden).length)
            final *= 1 + ((effect.type.regs.numRegs?.percentIncrease ?? 0) * effectList.filter(e => e.type.category === "positive" && !e.type.hidden).length)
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

        if(item.type.ref === "sand") {
            final *= 1 - (item.type.regs.numRegs?.movementDecrease ?? 0)
        }

        if(item.type.ref === "spinel_tonic") {
            final *= 1 + (item.type.regs.numRegs?.movementIncrease ?? 0)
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

    // Check effects - multiplication AFTER others
    effectList.forEach(effect => {
        if(effect.type.ref === "directionally_challenged") {
            if(effect.type.regs.numRegs?.divisor && Math.round(final) % effect.type.regs.numRegs?.divisor == 0) final *= -1
        }
    })

    // Check effects - lower limits
    effectList.forEach(effect => {
        if(effect.type.ref === "dimension_effects_end") {
            final = Math.max(final, 1)
        }

        if(effect.type.ref === "dimension_effects_super_hell") {
            final = Math.max(final, 1)
        }
    })


    // Check effects - upper limits (prioritised over lower limits)
    effectList.forEach(effect => {
        if(effect.type.ref === "dimension_effects_super_hell") {
            final = Math.min(final, 6)
        }

        if(effect.type.ref === "immortality") {
            final = Math.min(final, IMMORTAL_MOVEMENT_CAP)
        }

        if(effect.type.ref === "t_chance_to_block_damage") {
            final = Math.min(final, IMMORTAL_MOVEMENT_CAP)
        }

        if(effect.type.ref === "t_movement_cap") {
            if(effect.type.regs.numRegs?.cap) final = Math.min(final, effect.type.regs.numRegs.cap)
        }
    })

    // Check special effects - bot targets
    effectList.forEach(effect => {
        if(effect.type.ref === "b_john_wick") {
            if(getTileGlobalXPos(ch.onTile) > getTileGlobalXPos(getCharFromRef(effect.type.regs.strRegs?.target ?? "john_wick").onTile) && final > 0) final *= -1
            if(getTileGlobalXPos(ch.onTile) < getTileGlobalXPos(getCharFromRef(effect.type.regs.strRegs?.target ?? "john_wick").onTile) && final < 0) final *= -1
        }

        if(effect.type.ref === "b_something") {
            if (isCharInDimension(getCharFromRef(effect.type.regs.strRegs?.target ?? "something"), MapDimension.super_hell)) final *= coinFlipBoolean() ? 1 : -1
            else if(getTileGlobalXPos(ch.onTile) > getTileGlobalXPos(getCharFromRef(effect.type.regs.strRegs?.target ?? "something").onTile) && final > 0) final *= -1
            else if(getTileGlobalXPos(ch.onTile) < getTileGlobalXPos(getCharFromRef(effect.type.regs.strRegs?.target ?? "something").onTile) && final < 0) final *= -1
        }
    })

    // Check special effects - modulus and immobile takes full priority over everything else
    effectList.forEach(effect => {
        if(effect.type.ref === "modulus") {
            if(final < 0) final *= -1
        }

        if(effect.type.ref === "t_immobile") {
            final *= 0
        }
    })

    return Math.round(final) // Final movement must be whole number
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